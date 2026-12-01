-- Additive Errand manual handover and agent withdrawal support.
-- Existing agent, delivery and payout rows are retained.
create table if not exists public.delivery_agent_payout_accounts (
  agent_id uuid primary key references public.delivery_agents(id) on delete restrict,
  user_id uuid not null unique references auth.users(id) on delete restrict,
  bank_name text not null,
  account_name text not null,
  account_number text not null check (account_number ~ '^[0-9]{10}$'),
  updated_at timestamptz not null default now()
);
alter table public.delivery_agent_payout_accounts enable row level security;
revoke all on public.delivery_agent_payout_accounts from public, anon, authenticated;
grant select, insert, update on public.delivery_agent_payout_accounts to authenticated;
drop policy if exists delivery_agent_payout_account_owner_admin on public.delivery_agent_payout_accounts;
create policy delivery_agent_payout_account_owner_admin on public.delivery_agent_payout_accounts
for all to authenticated using (
  user_id = auth.uid() or (select private.is_admin())
) with check (
  user_id = auth.uid() or (select private.is_admin())
);

create table if not exists public.delivery_agent_withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.delivery_agents(id) on delete restrict,
  profile_id uuid not null references auth.users(id) on delete restrict,
  amount_kobo bigint not null check (amount_kobo > 0),
  bank_name text not null,
  account_name text not null,
  account_number text not null check (account_number ~ '^[0-9]{10}$'),
  status text not null default 'requested' check (status in ('requested','approved','paid','rejected','cancelled')),
  transfer_reference text,
  admin_note text,
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  paid_at timestamptz,
  paid_by uuid references auth.users(id),
  last_reminder_at timestamptz,
  reminder_count integer not null default 0 check (reminder_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.delivery_agent_payouts add column if not exists withdrawal_request_id uuid;
alter table public.delivery_agent_payouts drop constraint if exists delivery_agent_payouts_withdrawal_request_id_fkey;
alter table public.delivery_agent_payouts add constraint delivery_agent_payouts_withdrawal_request_id_fkey foreign key (withdrawal_request_id) references public.delivery_agent_withdrawal_requests(id) on delete set null;

create index if not exists delivery_agent_withdrawal_status_idx
  on public.delivery_agent_withdrawal_requests(status, requested_at desc);
create index if not exists delivery_agent_withdrawal_agent_idx
  on public.delivery_agent_withdrawal_requests(agent_id, requested_at desc);
alter table public.delivery_agent_withdrawal_requests enable row level security;
revoke all on public.delivery_agent_withdrawal_requests from public, anon, authenticated;
grant select on public.delivery_agent_withdrawal_requests to authenticated;
grant all on public.delivery_agent_withdrawal_requests to service_role;
drop policy if exists delivery_agent_withdrawal_owner_admin_read on public.delivery_agent_withdrawal_requests;
create policy delivery_agent_withdrawal_owner_admin_read on public.delivery_agent_withdrawal_requests
for select to authenticated using (profile_id = auth.uid() or (select private.is_admin()));

create table if not exists public.whatsapp_agent_withdrawal_alerts (
  id uuid primary key default gen_random_uuid(),
  withdrawal_request_id uuid not null references public.delivery_agent_withdrawal_requests(id) on delete cascade,
  phone_e164 text not null,
  status text not null default 'pending' check (status in ('pending','sending','sent','failed')),
  provider_message_id text,
  error_code text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(withdrawal_request_id, phone_e164)
);
alter table public.whatsapp_agent_withdrawal_alerts enable row level security;
revoke all on public.whatsapp_agent_withdrawal_alerts from public, anon, authenticated;
grant all on public.whatsapp_agent_withdrawal_alerts to service_role;

-- Manual handover: the agent/seller confirms the in-person name + order-number check.
create or replace function public.agent_confirm_delivery_handover(p_delivery_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_agent public.delivery_agents%rowtype; v_delivery public.deliveries%rowtype; v_order public.orders%rowtype;
begin
  select * into v_agent from public.delivery_agents where user_id=auth.uid() and status='approved' for update;
  if not found then raise exception 'An approved delivery-agent account is required'; end if;
  select * into v_delivery from public.deliveries
    where id=p_delivery_id and assigned_agent_id=v_agent.id for update;
  if not found then raise exception 'This delivery is not assigned to your account'; end if;
  if v_delivery.method <> 'tradr' or v_delivery.status <> 'picked_up' then
    raise exception 'This delivery is not awaiting handover confirmation';
  end if;
  select * into v_order from public.orders where id=v_delivery.order_id for update;
  if v_order.order_status <> 'dispatched' or v_order.payment_status <> 'succeeded' then
    raise exception 'This order is not ready for handover confirmation';
  end if;
  update public.deliveries set status='delivered',delivered_at=now(),updated_at=now() where id=v_delivery.id;
  update public.orders set order_status='delivered',updated_at=now() where id=v_order.id;
  insert into public.order_events(order_id,actor_user_id,actor_type,event_type,from_status,to_status,public_message,metadata)
  values(v_order.id,auth.uid(),'agent','delivery_completed','dispatched','delivered',
    'The delivery agent confirmed the buyer name and order number in person.',
    jsonb_build_object('verification_method','manual_name_and_order_number','agent_name',v_agent.display_name));
  insert into public.notifications(user_id,kind,title,message,entity_type,entity_id)
  values(v_order.buyer_id,'delivery_status','Your order has been handed over',
    'Your agent has confirmed the in-person name and order-number check. Please confirm receipt in My orders.',
    'delivery',v_delivery.id);
  return jsonb_build_object('success',true,'message','Handover recorded. The buyer can now confirm receipt.');
end;
$$;

create or replace function public.seller_confirm_delivery_handover(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_order public.orders%rowtype; v_delivery public.deliveries%rowtype; v_vendor_id uuid; v_shop text;
begin
  select * into v_order from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  select id,shop_name into v_vendor_id,v_shop from public.vendors where id=v_order.vendor_id and profile_id=auth.uid();
  if v_vendor_id is null then raise exception 'You are not allowed to manage this order'; end if;
  if v_order.delivery_method <> 'seller' or v_order.order_status <> 'dispatched' or v_order.payment_status <> 'succeeded' then
    raise exception 'This seller-managed order is not awaiting handover confirmation';
  end if;
  select * into v_delivery from public.deliveries where order_id=v_order.id and method='seller' for update;
  if not found or v_delivery.status <> 'picked_up' then raise exception 'The delivery is not marked as dispatched'; end if;
  update public.deliveries set status='delivered',delivered_at=now(),updated_at=now() where id=v_delivery.id;
  update public.orders set order_status='delivered',updated_at=now() where id=v_order.id;
  insert into public.order_events(order_id,actor_user_id,actor_type,event_type,from_status,to_status,public_message,metadata)
  values(v_order.id,auth.uid(),'seller','delivery_completed','dispatched','delivered',
    'The seller confirmed the buyer name and order number in person.',
    jsonb_build_object('verification_method','manual_name_and_order_number','shop_name',v_shop));
  insert into public.notifications(user_id,kind,title,message,entity_type,entity_id)
  values(v_order.buyer_id,'delivery_status','Your order has been handed over',
    'The seller confirmed the in-person name and order-number check. Please confirm receipt in My orders.',
    'delivery',v_delivery.id);
  return jsonb_build_object('success',true,'message','Handover recorded. The buyer can now confirm receipt.');
end;
$$;
revoke all on function public.agent_confirm_delivery_handover(uuid) from public,anon;
grant execute on function public.agent_confirm_delivery_handover(uuid) to authenticated;
revoke all on function public.seller_confirm_delivery_handover(uuid) from public,anon;
grant execute on function public.seller_confirm_delivery_handover(uuid) to authenticated;

create or replace function public.agent_save_payout_account(p_bank_name text,p_account_name text,p_account_number text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_agent public.delivery_agents%rowtype; v_bank text:=left(trim(coalesce(p_bank_name,'')),100);
  v_name text:=left(trim(coalesce(p_account_name,'')),120); v_number text:=regexp_replace(coalesce(p_account_number,''),'[^0-9]','','g');
begin
  select * into v_agent from public.delivery_agents where user_id=auth.uid() and status='approved' for update;
  if not found then raise exception 'An approved delivery-agent account is required'; end if;
  if length(v_bank)<2 or length(v_name)<2 or v_number !~ '^[0-9]{10}$' then
    raise exception 'Enter a bank name, account name and valid 10-digit account number';
  end if;
  insert into public.delivery_agent_payout_accounts(agent_id,user_id,bank_name,account_name,account_number)
  values(v_agent.id,v_agent.user_id,v_bank,v_name,v_number)
  on conflict(agent_id) do update set bank_name=excluded.bank_name,account_name=excluded.account_name,
    account_number=excluded.account_number,updated_at=now();
  return jsonb_build_object('saved',true,'bank_name',v_bank,'account_name',v_name,'account_last4',right(v_number,4));
end;
$$;

create or replace function public.agent_list_my_earnings()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,auth as $$
declare v_agent public.delivery_agents%rowtype; v_total bigint; v_available bigint; v_reserved bigint;
  v_paid bigint; v_rows jsonb; v_requests jsonb; v_account jsonb;
begin
  select * into v_agent from public.delivery_agents where user_id=auth.uid() and status='approved';
  if not found then raise exception 'An approved delivery-agent account is required'; end if;
  select coalesce(sum(amount_kobo),0),
    coalesce(sum(amount_kobo) filter(where status='requested'),0),
    coalesce(sum(amount_kobo) filter(where status='processing'),0),
    coalesce(sum(amount_kobo) filter(where status='succeeded'),0)
  into v_total,v_available,v_reserved,v_paid from public.delivery_agent_payouts where agent_id=v_agent.id;
  select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'amount_kobo',p.amount_kobo,'status',p.status,
    'requested_at',p.requested_at,'processed_at',p.processed_at,'payout_reference',p.payout_reference)
    order by p.requested_at desc),'[]'::jsonb) into v_rows
  from public.delivery_agent_payouts p where p.agent_id=v_agent.id;
  select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'amount_kobo',w.amount_kobo,'status',w.status,
    'requested_at',w.requested_at,'transfer_reference',w.transfer_reference,'admin_note',w.admin_note,
    'reminder_count',w.reminder_count) order by w.requested_at desc),'[]'::jsonb) into v_requests
  from public.delivery_agent_withdrawal_requests w where w.agent_id=v_agent.id;
  select jsonb_build_object('bank_name',bank_name,'account_name',account_name,'account_last4',right(account_number,4))
  into v_account from public.delivery_agent_payout_accounts where agent_id=v_agent.id;
  return jsonb_build_object('total_earned_kobo',v_total,'available_kobo',v_available,
    'pending_withdrawal_kobo',v_reserved,'paid_kobo',v_paid,'payouts',v_rows,'requests',v_requests,'account',v_account);
end;
$$;

create or replace function public.agent_request_withdrawal()
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_agent public.delivery_agents%rowtype; v_account public.delivery_agent_payout_accounts%rowtype;
  v_amount bigint; v_request public.delivery_agent_withdrawal_requests%rowtype; v_count integer;
begin
  select * into v_agent from public.delivery_agents where user_id=auth.uid() and status='approved' for update;
  if not found then raise exception 'An approved delivery-agent account is required'; end if;
  select * into v_account from public.delivery_agent_payout_accounts where agent_id=v_agent.id and user_id=auth.uid();
  if not found then raise exception 'Add your bank details before requesting a withdrawal'; end if;
  if exists(select 1 from public.delivery_agent_withdrawal_requests where agent_id=v_agent.id and status in ('requested','approved')) then
    raise exception 'You already have a withdrawal request awaiting payment';
  end if;
  perform id from public.delivery_agent_payouts where agent_id=v_agent.id and status='requested' for update;
  select coalesce(sum(amount_kobo),0),count(*) into v_amount,v_count
    from public.delivery_agent_payouts where agent_id=v_agent.id and status='requested';
  if v_amount<=0 or v_count=0 then raise exception 'There are no completed delivery earnings available to withdraw yet'; end if;
  insert into public.delivery_agent_withdrawal_requests(agent_id,profile_id,amount_kobo,bank_name,account_name,account_number)
    values(v_agent.id,v_agent.user_id,v_amount,v_account.bank_name,v_account.account_name,v_account.account_number)
    returning * into v_request;
  update public.delivery_agent_payouts set status='processing',withdrawal_request_id=v_request.id
    where agent_id=v_agent.id and status='requested' and withdrawal_request_id is null;
  insert into public.notifications(user_id,kind,title,message,entity_type,entity_id)
    select a.user_id,'transaction_status','Errand agent withdrawal requested',
      v_agent.display_name || ' requested ₦' || to_char(v_amount/100.0,'FM999,999,990.00') ||
      '. Review the agent withdrawal and arrange the manual bank transfer.','transaction',v_request.id
    from public.admin_users a;
  return jsonb_build_object('id',v_request.id,'amount_kobo',v_amount,'status',v_request.status);
end;
$$;

create or replace function public.agent_cancel_withdrawal(p_request_id uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_req public.delivery_agent_withdrawal_requests%rowtype;
begin
  select * into v_req from public.delivery_agent_withdrawal_requests
    where id=p_request_id and profile_id=auth.uid() for update;
  if not found then raise exception 'Withdrawal request not found'; end if;
  if v_req.status <> 'requested' then raise exception 'Only a pending withdrawal can be cancelled'; end if;
  update public.delivery_agent_payouts set status='requested',withdrawal_request_id=null
    where withdrawal_request_id=v_req.id and status='processing';
  update public.delivery_agent_withdrawal_requests set status='cancelled',updated_at=now() where id=v_req.id;
  return jsonb_build_object('id',v_req.id,'status','cancelled');
end;
$$;

create or replace function public.admin_review_agent_withdrawal(p_request_id uuid,p_status text,p_transfer_reference text default null,p_admin_note text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_req public.delivery_agent_withdrawal_requests%rowtype; v_ref text:=nullif(trim(coalesce(p_transfer_reference,'')),'');
begin
  if not private.is_admin() then raise exception 'Admin access required'; end if;
  if p_status not in ('approved','paid','rejected') then raise exception 'Invalid withdrawal action'; end if;
  select * into v_req from public.delivery_agent_withdrawal_requests where id=p_request_id for update;
  if not found then raise exception 'Agent withdrawal request not found'; end if;
  if v_req.status in ('paid','rejected','cancelled') then raise exception 'This withdrawal request is already closed'; end if;
  if p_status='approved' then
    update public.delivery_agent_withdrawal_requests set status='approved',reviewed_at=coalesce(reviewed_at,now()),
      reviewed_by=auth.uid(),admin_note=nullif(left(trim(coalesce(p_admin_note,'')),1000),''),updated_at=now() where id=v_req.id;
  elsif p_status='rejected' then
    update public.delivery_agent_payouts set status='requested',withdrawal_request_id=null
      where withdrawal_request_id=v_req.id and status='processing';
    update public.delivery_agent_withdrawal_requests set status='rejected',reviewed_at=now(),reviewed_by=auth.uid(),
      admin_note=nullif(left(trim(coalesce(p_admin_note,'')),1000),''),updated_at=now() where id=v_req.id;
  else
    if length(coalesce(v_ref,''))<3 then raise exception 'Enter the bank transfer reference'; end if;
    if (select coalesce(sum(amount_kobo),0) from public.delivery_agent_payouts where withdrawal_request_id=v_req.id and status='processing') < v_req.amount_kobo then
      raise exception 'Reserved agent earnings do not cover this withdrawal';
    end if;
    update public.delivery_agent_payouts p set status='succeeded',payout_reference=v_ref || '-' || left(p.id::text,8),processed_at=now(),failure_reason=null
      where p.withdrawal_request_id=v_req.id and p.status='processing';
    update public.delivery_agent_withdrawal_requests set status='paid',transfer_reference=v_ref,paid_at=now(),paid_by=auth.uid(),
      reviewed_at=coalesce(reviewed_at,now()),reviewed_by=coalesce(reviewed_by,auth.uid()),
      admin_note=nullif(left(trim(coalesce(p_admin_note,'')),1000),''),updated_at=now() where id=v_req.id;
  end if;
  return jsonb_build_object('id',v_req.id,'status',p_status);
end;
$$;
revoke all on function public.agent_save_payout_account(text,text,text) from public,anon;
grant execute on function public.agent_save_payout_account(text,text,text) to authenticated;
revoke all on function public.agent_list_my_earnings() from public,anon;
grant execute on function public.agent_list_my_earnings() to authenticated;
revoke all on function public.agent_request_withdrawal() from public,anon;
grant execute on function public.agent_request_withdrawal() to authenticated;
revoke all on function public.agent_cancel_withdrawal(uuid) from public,anon;
grant execute on function public.agent_cancel_withdrawal(uuid) to authenticated;
revoke all on function public.admin_review_agent_withdrawal(uuid,text,text,text) from public,anon;
grant execute on function public.admin_review_agent_withdrawal(uuid,text,text,text) to authenticated;

-- Extend the existing server-side five-minute reminder job to agent withdrawals too.
create or replace function public.notify_unpaid_seller_withdrawals()
returns integer language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_count integer:=0; v_agent_count integer:=0;
begin
  with due as (
    select r.id,r.vendor_id,r.amount_kobo from public.seller_withdrawal_requests r
    where r.status in ('requested','approved') and (r.last_reminder_at is null or r.last_reminder_at<=now()-interval '5 minutes')
    for update of r skip locked
  ), bumped as (
    update public.seller_withdrawal_requests r set last_reminder_at=now(),reminder_count=reminder_count+1,updated_at=now()
    from due where r.id=due.id returning r.id,r.vendor_id,r.amount_kobo
  ), notices as (
    insert into public.notifications(user_id,kind,title,message,entity_type,entity_id)
    select a.user_id,'transaction_status','Unpaid seller withdrawal reminder',
      v.shop_name || ' has an unpaid withdrawal of ₦' || to_char(b.amount_kobo/100.0,'FM999,999,990.00') ||
      '. Please review and record the bank transfer.','transaction',b.id
    from bumped b join public.vendors v on v.id=b.vendor_id cross join public.admin_users a returning id
  ) select count(*) into v_count from notices;
  with due as (
    select r.id,r.agent_id,r.amount_kobo from public.delivery_agent_withdrawal_requests r
    where r.status in ('requested','approved') and (r.last_reminder_at is null or r.last_reminder_at<=now()-interval '5 minutes')
    for update of r skip locked
  ), bumped as (
    update public.delivery_agent_withdrawal_requests r set last_reminder_at=now(),reminder_count=reminder_count+1,updated_at=now()
    from due where r.id=due.id returning r.id,r.agent_id,r.amount_kobo
  ), notices as (
    insert into public.notifications(user_id,kind,title,message,entity_type,entity_id)
    select a.user_id,'transaction_status','Unpaid Errand agent withdrawal reminder',
      ag.display_name || ' has an unpaid agent withdrawal of ₦' || to_char(b.amount_kobo/100.0,'FM999,999,990.00') ||
      '. Please review and record the bank transfer.','transaction',b.id
    from bumped b join public.delivery_agents ag on ag.id=b.agent_id cross join public.admin_users a returning id
  ) select count(*) into v_agent_count from notices;
  return coalesce(v_count,0)+coalesce(v_agent_count,0);
end;
$$;
revoke all on function public.notify_unpaid_seller_withdrawals() from public,anon,authenticated;
grant execute on function public.notify_unpaid_seller_withdrawals() to service_role;

-- Disable all delivery-code RPCs and remove the code store.
drop function if exists public.buyer_generate_delivery_code(uuid);
drop function if exists public.agent_verify_delivery_code(uuid,text);
drop function if exists public.seller_verify_delivery_code(uuid,text);
drop function if exists public.delivery_code_matches_for_notification(uuid,text,uuid);
drop table if exists public.delivery_verifications;

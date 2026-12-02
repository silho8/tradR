-- Durable, idempotent WhatsApp notifications for marketplace events.
create table if not exists public.whatsapp_transactional_queue (
  id uuid primary key default gen_random_uuid(),
  event_key text not null,
  phone_e164 text not null,
  user_id uuid references auth.users(id) on delete set null,
  template_name text not null,
  language_code text not null default 'en',
  body_parameters jsonb not null default '[]'::jsonb,
  source text not null,
  status text not null default 'pending' check (status in ('pending','processing','sent','failed','blocked')),
  attempt_count integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  provider_message_id text,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whatsapp_transactional_phone_format check (phone_e164 ~ '^\\+[1-9][0-9]{7,14}$'),
  constraint whatsapp_transactional_params_array check (jsonb_typeof(body_parameters) = 'array'),
  constraint whatsapp_transactional_event_recipient_key unique (event_key, phone_e164, template_name)
);
create index if not exists whatsapp_transactional_due_idx
  on public.whatsapp_transactional_queue(status,next_attempt_at,created_at)
  where status in ('pending','failed','processing');
alter table public.whatsapp_transactional_queue enable row level security;
revoke all on public.whatsapp_transactional_queue from public,anon,authenticated;
grant all on public.whatsapp_transactional_queue to service_role;

create or replace function public.enqueue_whatsapp_transaction(
  p_phone text,p_user_id uuid,p_template text,p_parameters jsonb,p_event_key text,p_source text
) returns void
language plpgsql security definer
set search_path=pg_catalog,public,auth
as $$
declare v_digits text; v_phone text;
begin
  if p_phone is null or p_template is null or p_event_key is null then return; end if;
  v_digits:=regexp_replace(p_phone,'\\D','','g');
  if v_digits like '234%' then v_phone:='+'||v_digits;
  elsif v_digits like '0%' then v_phone:='+234'||substr(v_digits,2);
  elsif length(v_digits)=10 then v_phone:='+234'||v_digits;
  else return; end if;
  if v_phone !~ '^\\+234[789][0-9]{9}$' then return; end if;
  perform public.enqueue_whatsapp_intro(v_phone,p_user_id,'transactional_'||coalesce(p_source,'event'),p_event_key);
  insert into public.whatsapp_transactional_queue(event_key,phone_e164,user_id,template_name,language_code,body_parameters,source)
  values(p_event_key,v_phone,p_user_id,p_template,'en',coalesce(p_parameters,'[]'::jsonb),coalesce(p_source,'event'))
  on conflict(event_key,phone_e164,template_name) do nothing;
end;
$$;
revoke all on function public.enqueue_whatsapp_transaction(text,uuid,text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.enqueue_whatsapp_transaction(text,uuid,text,jsonb,text,text) to service_role;

create or replace function private.enqueue_whatsapp_order_event()
returns trigger language plpgsql security definer
set search_path=pg_catalog,public,auth,private
as $$
declare
  v_order public.orders%rowtype;
  v_seller public.vendors%rowtype;
  v_agent public.delivery_agents%rowtype;
  v_status text;
  v_amount text;
begin
  select * into v_order from public.orders where id=new.order_id;
  if not found then return new; end if;
  select * into v_seller from public.vendors where id=v_order.vendor_id;
  v_amount:=to_char(coalesce(v_order.buyer_total_kobo,0)/100.0,'FM999,999,990.00');
  if new.event_type='order_created' then
    perform public.enqueue_whatsapp_transaction(v_order.buyer_contact_snapshot->>'phone',v_order.buyer_id,
      'tradr_order_placed',jsonb_build_array(v_order.public_order_number,v_amount),'order:'||new.id,'order_created');
  elsif new.event_type='payment_succeeded' then
    perform public.enqueue_whatsapp_transaction(v_seller.whatsapp_number,v_seller.profile_id,
      'tradr_seller_new_order',jsonb_build_array(v_order.public_order_number,v_amount),'order:'||new.id,'seller_new_order');
  elsif new.event_type='seller_order_status_updated' then
    v_status:=coalesce(new.to_status,'updated');
    if v_status='accepted' then
      perform public.enqueue_whatsapp_transaction(v_order.buyer_contact_snapshot->>'phone',v_order.buyer_id,
        'tradr_order_accepted',jsonb_build_array(v_order.public_order_number),'order:'||new.id,'order_accepted');
    elsif v_status in ('rejected','cancelled') then
      perform public.enqueue_whatsapp_transaction(v_order.buyer_contact_snapshot->>'phone',v_order.buyer_id,
        'tradr_order_rejected',jsonb_build_array(v_order.public_order_number),'order:'||new.id,'order_rejected');
    else
      perform public.enqueue_whatsapp_transaction(v_order.buyer_contact_snapshot->>'phone',v_order.buyer_id,
        'tradr_order_status',jsonb_build_array(v_order.public_order_number,replace(v_status,'_',' ')),'order:'||new.id,'order_status');
    end if;
  elsif new.event_type in ('agent_accepted_delivery','delivery_dispatched') then
    v_status:=case when new.event_type='agent_accepted_delivery' then 'A delivery agent has accepted your order' else 'Your order is on its way' end;
    perform public.enqueue_whatsapp_transaction(v_order.buyer_contact_snapshot->>'phone',v_order.buyer_id,
      'tradr_order_status',jsonb_build_array(v_order.public_order_number,v_status),'order:'||new.id,'delivery_status');
  elsif new.event_type='delivery_completed' then
    perform public.enqueue_whatsapp_transaction(v_order.buyer_contact_snapshot->>'phone',v_order.buyer_id,
      'tradr_delivery_completed',jsonb_build_array(v_order.public_order_number),'order:'||new.id,'delivery_completed');
  elsif new.event_type='buyer_confirmed_receipt' then
    perform public.enqueue_whatsapp_transaction(v_seller.whatsapp_number,v_seller.profile_id,
      'tradr_seller_order_update',jsonb_build_array(v_order.public_order_number,'Buyer confirmed receipt'),'order:'||new.id,'seller_receipt_confirmed');
  end if;
  return new;
end;
$$;
revoke all on function private.enqueue_whatsapp_order_event() from public,anon,authenticated;
drop trigger if exists order_event_enqueue_whatsapp on public.order_events;
create trigger order_event_enqueue_whatsapp after insert on public.order_events
for each row execute function private.enqueue_whatsapp_order_event();

create or replace function private.enqueue_whatsapp_order_chat()
returns trigger language plpgsql security definer
set search_path=pg_catalog,public,auth,private
as $$
declare
  v_order public.orders%rowtype;
  v_seller public.vendors%rowtype;
  v_agent public.delivery_agents%rowtype;
  v_sender_role text;
  v_recipient record;
  v_label text;
begin
  select * into v_order from public.orders where id=new.order_id;
  if not found then return new; end if;
  select * into v_seller from public.vendors where id=v_order.vendor_id;
  select a.* into v_agent from public.deliveries d join public.delivery_agents a on a.id=d.assigned_agent_id
    where d.order_id=v_order.id and a.status='approved' limit 1;
  if new.sender_id=v_order.buyer_id then v_sender_role:='buyer';
  elsif new.sender_id=v_seller.profile_id then v_sender_role:='seller';
  elsif new.sender_id=v_agent.user_id then v_sender_role:='delivery agent';
  else return new; end if;
  v_label:='New message from '||v_sender_role;
  for v_recipient in
    select v_order.buyer_contact_snapshot->>'phone' as phone,v_order.buyer_id as user_id,'buyer'::text as role
    union all select v_seller.whatsapp_number,v_seller.profile_id,'seller'
    union all select v_agent.phone,v_agent.user_id,'agent'
  loop
    if v_recipient.user_id is not null and v_recipient.user_id<>new.sender_id and v_recipient.phone is not null then
      perform public.enqueue_whatsapp_transaction(v_recipient.phone,v_recipient.user_id,'tradr_order_status',
        jsonb_build_array(v_order.public_order_number,v_label),'chat:'||new.id,'order_chat');
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function private.enqueue_whatsapp_order_chat() from public,anon,authenticated;
drop trigger if exists order_chat_enqueue_whatsapp on public.order_chat_messages;
create trigger order_chat_enqueue_whatsapp after insert on public.order_chat_messages
for each row execute function private.enqueue_whatsapp_order_chat();

create or replace function private.enqueue_whatsapp_seller_withdrawal()
returns trigger language plpgsql security definer
set search_path=pg_catalog,public,auth,private
as $$
declare v_shop text; v_phone text; v_admin record; v_amount text; v_last4 text;
begin
  select shop_name,whatsapp_number into v_shop,v_phone from public.vendors where id=new.vendor_id;
  v_amount:=to_char(new.amount_kobo/100.0,'FM999,999,990.00');
  if tg_op='INSERT' and new.status in ('requested','approved') then
    perform public.enqueue_whatsapp_transaction(v_phone,new.profile_id,'tradr_withdrawal_requested',
      jsonb_build_array(v_amount,left(new.id::text,8)),'seller-withdrawal:'||new.id||':requested','seller_withdrawal_requested');
    for v_admin in select phone_e164,user_id from public.admin_notification_recipients where withdrawal_alerts_enabled=true loop
      perform public.enqueue_whatsapp_transaction(v_admin.phone_e164,v_admin.user_id,'tradr_admin_new_withdrawal',
        jsonb_build_array(coalesce(v_shop,'tradR. seller'),v_amount,coalesce(new.bank_name,'Bank'),'****'||coalesce(new.account_last4,'----'),coalesce(new.account_name,'Account holder')),
        'seller-withdrawal:'||new.id||':admin:'||v_admin.user_id,'seller_withdrawal_admin');
    end loop;
  elsif tg_op='UPDATE' and new.status is distinct from old.status and new.status in ('approved','paid','rejected') then
    perform public.enqueue_whatsapp_transaction(v_phone,new.profile_id,'tradr_withdrawal_status',
      jsonb_build_array(v_amount,new.status),'seller-withdrawal:'||new.id||':status:'||new.status,'seller_withdrawal_status');
  end if;
  return new;
end;
$$;
revoke all on function private.enqueue_whatsapp_seller_withdrawal() from public,anon,authenticated;
drop trigger if exists seller_withdrawal_enqueue_whatsapp on public.seller_withdrawal_requests;
create trigger seller_withdrawal_enqueue_whatsapp after insert or update of status on public.seller_withdrawal_requests
for each row execute function private.enqueue_whatsapp_seller_withdrawal();

create or replace function private.enqueue_whatsapp_agent_withdrawal()
returns trigger language plpgsql security definer
set search_path=pg_catalog,public,auth,private
as $$
declare v_agent public.delivery_agents%rowtype; v_admin record; v_amount text;
begin
  select * into v_agent from public.delivery_agents where id=new.agent_id;
  v_amount:=to_char(new.amount_kobo/100.0,'FM999,999,990.00');
  if tg_op='INSERT' and new.status in ('requested','approved') then
    for v_admin in select phone_e164,user_id from public.admin_notification_recipients where withdrawal_alerts_enabled=true loop
      perform public.enqueue_whatsapp_transaction(v_admin.phone_e164,v_admin.user_id,'tradr_admin_agent_withdrawal',
        jsonb_build_array(coalesce(v_agent.display_name,'Errand agent'),v_amount,coalesce(new.bank_name,'Bank'),new.account_number,coalesce(new.account_name,'Account holder')),
        'agent-withdrawal:'||new.id||':admin:'||v_admin.user_id,'agent_withdrawal_admin');
    end loop;
  end if;
  return new;
end;
$$;
revoke all on function private.enqueue_whatsapp_agent_withdrawal() from public,anon,authenticated;
drop trigger if exists agent_withdrawal_enqueue_whatsapp on public.delivery_agent_withdrawal_requests;
create trigger agent_withdrawal_enqueue_whatsapp after insert on public.delivery_agent_withdrawal_requests
for each row execute function private.enqueue_whatsapp_agent_withdrawal();

create or replace function private.enqueue_whatsapp_agent_application()
returns trigger language plpgsql security definer
set search_path=pg_catalog,public,auth,private
as $$
declare v_admin record;
begin
  if tg_op='INSERT' and new.status='pending' then
    perform public.enqueue_whatsapp_intro(new.phone,new.user_id,'agent_application',new.id::text);
    for v_admin in select phone_e164,user_id from public.admin_notification_recipients where withdrawal_alerts_enabled=true loop
      perform public.enqueue_whatsapp_transaction(v_admin.phone_e164,v_admin.user_id,'tradr_admin_new_agent',
        jsonb_build_array(new.display_name,new.phone),'agent-application:'||new.id||':admin:'||v_admin.user_id,'agent_application_admin');
    end loop;
  elsif tg_op='UPDATE' and new.status is distinct from old.status and new.status in ('approved','suspended') then
    perform public.enqueue_whatsapp_transaction(new.phone,new.user_id,'tradr_agent_application_status',
      jsonb_build_array(new.status),'agent-application:'||new.id||':status:'||new.status,'agent_application_status');
  end if;
  return new;
end;
$$;
revoke all on function private.enqueue_whatsapp_agent_application() from public,anon,authenticated;
drop trigger if exists delivery_agent_enqueue_whatsapp on public.delivery_agents;
create trigger delivery_agent_enqueue_whatsapp after insert or update of status on public.delivery_agents
for each row execute function private.enqueue_whatsapp_agent_application();

-- Delivery assignment and job status alerts for the agent.
create or replace function private.enqueue_whatsapp_agent_delivery()
returns trigger language plpgsql security definer
set search_path=pg_catalog,public,auth,private
as $$
declare v_order public.orders%rowtype; v_agent public.delivery_agents%rowtype; v_shop text; v_ref text;
begin
  if new.assigned_agent_id is null then return new; end if;
  select * into v_order from public.orders where id=new.order_id;
  select * into v_agent from public.delivery_agents where id=new.assigned_agent_id;
  select shop_name into v_shop from public.vendors where id=v_order.vendor_id;
  v_ref:=coalesce(v_order.public_order_number,left(new.id::text,8));
  if tg_op='INSERT' or old.assigned_agent_id is distinct from new.assigned_agent_id then
    perform public.enqueue_whatsapp_transaction(v_agent.phone,v_agent.user_id,'tradr_agent_new_job',
      jsonb_build_array(v_ref,coalesce(v_shop,'Seller pickup')),'delivery:'||new.id||':assigned:'||new.assigned_agent_id,'agent_new_job');
  elsif new.status is distinct from old.status then
    perform public.enqueue_whatsapp_transaction(v_agent.phone,v_agent.user_id,'tradr_agent_job_update',
      jsonb_build_array(v_ref,replace(new.status,'_',' ')),'delivery:'||new.id||':status:'||new.status,'agent_job_update');
  end if;
  return new;
end;
$$;
revoke all on function private.enqueue_whatsapp_agent_delivery() from public,anon,authenticated;
drop trigger if exists delivery_enqueue_whatsapp_agent on public.deliveries;
create trigger delivery_enqueue_whatsapp_agent after insert or update of assigned_agent_id,status on public.deliveries
for each row execute function private.enqueue_whatsapp_agent_delivery();

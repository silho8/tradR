create or replace function public.agent_list_my_earnings()
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,auth as $$
declare v_agent public.delivery_agents%rowtype; v_total bigint; v_available bigint; v_reserved bigint;
  v_paid bigint; v_rows jsonb; v_requests jsonb; v_account jsonb;
begin
  select * into v_agent from public.delivery_agents where user_id=auth.uid() and status='approved';
  if not found then raise exception 'An approved delivery-agent account is required'; end if;
  select coalesce(sum(amount_kobo) filter(where status <> 'cancelled'),0),
    coalesce(sum(amount_kobo) filter(where status in ('requested','failed')),0),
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
  perform id from public.delivery_agent_payouts where agent_id=v_agent.id and status in ('requested','failed') for update;
  select coalesce(sum(amount_kobo),0),count(*) into v_amount,v_count
    from public.delivery_agent_payouts where agent_id=v_agent.id and status in ('requested','failed');
  if v_amount<=0 or v_count=0 then raise exception 'There are no completed delivery earnings available to withdraw yet'; end if;
  insert into public.delivery_agent_withdrawal_requests(agent_id,profile_id,amount_kobo,bank_name,account_name,account_number)
    values(v_agent.id,v_agent.user_id,v_amount,v_account.bank_name,v_account.account_name,v_account.account_number)
    returning * into v_request;
  update public.delivery_agent_payouts set status='processing',withdrawal_request_id=v_request.id,failure_reason=null
    where agent_id=v_agent.id and status in ('requested','failed') and withdrawal_request_id is null;
  insert into public.notifications(user_id,kind,title,message,entity_type,entity_id)
    select a.user_id,'transaction_status','Errand agent withdrawal requested',
      v_agent.display_name || ' requested ₦' || to_char(v_amount/100.0,'FM999,999,990.00') ||
      '. Review the agent withdrawal and arrange the manual bank transfer.','transaction',v_request.id
    from public.admin_users a;
  return jsonb_build_object('id',v_request.id,'amount_kobo',v_amount,'status',v_request.status);
end;
$$;
revoke all on function public.agent_list_my_earnings() from public,anon;
grant execute on function public.agent_list_my_earnings() to authenticated;
revoke all on function public.agent_request_withdrawal() from public,anon;
grant execute on function public.agent_request_withdrawal() to authenticated;

create or replace function public.admin_record_agent_payout(p_payout_id uuid,p_status text,p_reference text default null,p_failure_reason text default null)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,auth
as $$
declare v_payout public.delivery_agent_payouts%rowtype;
begin
  if not private.is_admin() then raise exception 'Admin access required'; end if;
  if p_status not in ('processing','succeeded','failed') then raise exception 'Invalid payout status'; end if;
  select * into v_payout from public.delivery_agent_payouts where id=p_payout_id for update;
  if not found then raise exception 'Agent payout not found'; end if;
  if v_payout.withdrawal_request_id is not null then
    raise exception 'This earning is reserved in an agent withdrawal request. Complete it from Admin → Withdrawals.';
  end if;
  if v_payout.status='succeeded' then raise exception 'Payout already recorded as paid'; end if;
  if p_status='succeeded' and coalesce(length(trim(p_reference)),0)<3 then raise exception 'Enter the bank transfer reference'; end if;
  update public.delivery_agent_payouts set status=p_status,
    payout_reference=case when p_status='succeeded' then p_reference else coalesce(nullif(trim(p_reference),''),payout_reference) end,
    processed_at=case when p_status in ('succeeded','failed') then now() else processed_at end,
    failure_reason=case when p_status='failed' then nullif(left(trim(coalesce(p_failure_reason,'')),500),'') else null end
    where id=v_payout.id;
  return jsonb_build_object('payout_id',v_payout.id,'status',p_status);
end;
$$;
revoke all on function public.admin_record_agent_payout(uuid,text,text,text) from public,anon;
grant execute on function public.admin_record_agent_payout(uuid,text,text,text) to authenticated;

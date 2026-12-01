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
    update public.delivery_agent_payouts p set status='succeeded',
      payout_reference=v_ref || '-' || left(p.id::text,8),processed_at=now(),failure_reason=null
      where p.withdrawal_request_id=v_req.id and p.status='processing';
    update public.delivery_agent_withdrawal_requests set status='paid',transfer_reference=v_ref,paid_at=now(),paid_by=auth.uid(),
      reviewed_at=coalesce(reviewed_at,now()),reviewed_by=coalesce(reviewed_by,auth.uid()),
      admin_note=nullif(left(trim(coalesce(p_admin_note,'')),1000),''),updated_at=now() where id=v_req.id;
  end if;
  insert into public.notifications(user_id,kind,title,message,entity_type,entity_id)
  values(v_req.profile_id,'transaction_status',
    case p_status when 'approved' then 'Your Errand withdrawal was approved' when 'paid' then 'Your Errand withdrawal was paid' else 'Your Errand withdrawal was rejected' end,
    case p_status when 'approved' then 'Your withdrawal request has been approved and is awaiting the manual bank transfer.'
      when 'paid' then 'Your withdrawal of ₦' || to_char(v_req.amount_kobo/100.0,'FM999,999,990.00') || ' has been paid. Transfer reference: ' || v_ref
      else 'Your withdrawal request was rejected. The reserved earnings have been returned to your available balance.' end,
    'transaction',v_req.id);
  return jsonb_build_object('id',v_req.id,'status',p_status);
end;
$$;
revoke all on function public.admin_review_agent_withdrawal(uuid,text,text,text) from public,anon;
grant execute on function public.admin_review_agent_withdrawal(uuid,text,text,text) to authenticated;

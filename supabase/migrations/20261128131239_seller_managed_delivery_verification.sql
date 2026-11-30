create or replace function public.seller_update_order_status(p_order_id uuid,p_next_status text,p_public_message text default null)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','public','auth'
as $function$
declare v_order public.orders%rowtype; v_vendor_id uuid; v_actor uuid:=auth.uid(); v_message text:=nullif(left(trim(coalesce(p_public_message,'')),300),''); v_delivery_id uuid;
begin
  if v_actor is null then raise exception 'Sign in to manage shop orders'; end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  select v.id into v_vendor_id from public.vendors v where v.id=v_order.vendor_id and v.profile_id=v_actor;
  if v_vendor_id is null then raise exception 'You are not allowed to manage this order'; end if;
  if v_order.payment_status<>'succeeded' then raise exception 'Only paid orders can be processed'; end if;
  if not ((v_order.order_status='pending_seller_confirmation' and p_next_status='accepted') or (v_order.order_status='accepted' and p_next_status='preparing') or (v_order.order_status='preparing' and p_next_status='ready_for_handover') or (v_order.order_status='ready_for_handover' and v_order.delivery_method='seller' and p_next_status='dispatched')) then raise exception 'That order update is not allowed from its current status'; end if;
  update public.orders set order_status=p_next_status,accepted_at=case when p_next_status='accepted' then coalesce(accepted_at,now()) else accepted_at end,updated_at=now() where id=v_order.id;
  if p_next_status='ready_for_handover' and v_order.delivery_method='tradr' then
    update public.deliveries set status='ready',updated_at=now() where order_id=v_order.id and method='tradr' and status='pending' returning id into v_delivery_id;
    if v_delivery_id is null then select id into v_delivery_id from public.deliveries where order_id=v_order.id and method='tradr' and status='ready'; end if;
    if v_delivery_id is null then raise exception 'The tradR delivery record is missing'; end if;
    insert into public.notifications(user_id,kind,title,message,entity_type,entity_id) select a.user_id,'delivery_status','New tradR delivery available','Order '||v_order.public_order_number||' is ready for collection. Open Delivery work and accept it. The first approved agent to accept gets the job.','delivery',v_delivery_id from public.delivery_agents a where a.status='approved';
    insert into public.notifications(user_id,kind,title,message,entity_type,entity_id) select a.user_id,'delivery_status','Order ready for delivery','Order '||v_order.public_order_number||' is waiting for an approved agent to accept it.','delivery',v_delivery_id from public.admin_users a;
  elsif p_next_status='dispatched' and v_order.delivery_method='seller' then
    update public.deliveries set status='picked_up',dispatch_at=now(),updated_at=now() where order_id=v_order.id and method='seller' returning id into v_delivery_id;
    if v_delivery_id is null then raise exception 'The seller-managed delivery record is missing'; end if;
    insert into public.notifications(user_id,kind,title,message,entity_type,entity_id) values(v_order.buyer_id,'delivery_status','Your order is on its way','The shop has marked your order as dispatched. Generate your one-time handover code in My orders when the delivery person arrives.','delivery',v_delivery_id);
  end if;
  insert into public.order_events(order_id,actor_user_id,actor_type,event_type,from_status,to_status,public_message,metadata) values(v_order.id,v_actor,'seller','seller_order_status_updated',v_order.order_status,p_next_status,v_message,jsonb_build_object('delivery_method',v_order.delivery_method));
  return jsonb_build_object('order_id',v_order.id,'order_number',v_order.public_order_number,'order_status',p_next_status,'delivery_id',v_delivery_id,'updated_at',now());
end;
$function$;

create or replace function public.buyer_generate_delivery_code(p_delivery_id uuid)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','public','auth'
as $function$
declare v_delivery public.deliveries%rowtype; v_order public.orders%rowtype; v_code text; v_expires timestamptz;
begin
  select d.* into v_delivery from public.deliveries d join public.orders o on o.id=d.order_id where d.id=p_delivery_id and o.buyer_id=auth.uid() for update of d;
  if not found then raise exception 'Delivery not found'; end if;
  select * into v_order from public.orders where id=v_delivery.order_id for update;
  if v_order.payment_status<>'succeeded' then raise exception 'Only paid orders can generate a handover code'; end if;
  if not ((v_delivery.method='tradr' and v_delivery.status in ('assigned','picked_up')) or (v_delivery.method='seller' and v_delivery.status='picked_up' and v_order.order_status='dispatched')) then raise exception 'A handover code is available after the delivery has been assigned or dispatched'; end if;
  update public.delivery_verifications set used_at=now() where delivery_id=v_delivery.id and used_at is null;
  v_code:=upper(substr(encode(extensions.gen_random_bytes(8),'hex'),1,8)); v_expires:=now()+interval '24 hours';
  insert into public.delivery_verifications(delivery_id,code_hash,expires_at) values(v_delivery.id,extensions.crypt(v_code,extensions.gen_salt('bf')),v_expires);
  insert into public.order_events(order_id,actor_user_id,actor_type,event_type,from_status,to_status,public_message,metadata) values(v_order.id,auth.uid(),'buyer','delivery_code_generated',v_order.order_status,v_order.order_status,'A one-time handover code was generated. Share it only when the delivery person is physically with you.',jsonb_build_object('delivery_method',v_delivery.method,'expires_at',v_expires));
  if v_delivery.method='seller' then insert into public.notifications(user_id,kind,title,message,entity_type,entity_id) select v.profile_id,'delivery_status','Buyer generated a handover code','The buyer has generated their one-time handover code for order '||v_order.public_order_number||'. Ask them for the code at handover.','delivery',v_delivery.id from public.vendors v where v.id=v_order.vendor_id; end if;
  return jsonb_build_object('code',v_code,'expires_at',v_expires);
end;
$function$;

create or replace function public.seller_verify_delivery_code(p_order_id uuid,p_code text)
returns jsonb language plpgsql security definer set search_path to 'pg_catalog','public','auth'
as $function$
declare v_order public.orders%rowtype; v_delivery public.deliveries%rowtype; v_verification public.delivery_verifications%rowtype; v_code text:=upper(trim(coalesce(p_code,'')));
begin
  if auth.uid() is null then raise exception 'Sign in to verify the handover'; end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if not exists(select 1 from public.vendors where id=v_order.vendor_id and profile_id=auth.uid()) then raise exception 'Only the shop owner can verify this seller-managed handover'; end if;
  if v_order.delivery_method<>'seller' or v_order.order_status<>'dispatched' or v_order.payment_status<>'succeeded' then raise exception 'This seller-managed order is not awaiting handover verification'; end if;
  select * into v_delivery from public.deliveries where order_id=v_order.id and method='seller' for update;
  if not found or v_delivery.status<>'picked_up' then raise exception 'This delivery is not marked as dispatched'; end if;
  select * into v_verification from public.delivery_verifications where delivery_id=v_delivery.id and used_at is null order by created_at desc limit 1 for update;
  if not found then return jsonb_build_object('success',false,'message','Ask the buyer to generate a fresh handover code'); end if;
  if v_verification.expires_at<=now() then return jsonb_build_object('success',false,'message','That handover code has expired. Ask the buyer for a new one.'); end if;
  if v_verification.attempts>=v_verification.max_attempts then return jsonb_build_object('success',false,'message','Too many attempts. Ask the buyer to generate a new code.'); end if;
  if length(v_code)<>8 or extensions.crypt(v_code,v_verification.code_hash)<>v_verification.code_hash then update public.delivery_verifications set attempts=attempts+1 where id=v_verification.id; return jsonb_build_object('success',false,'message','That code does not match. Check with the buyer and try again.'); end if;
  update public.delivery_verifications set used_at=now() where id=v_verification.id;
  update public.deliveries set status='delivered',delivered_at=now(),updated_at=now() where id=v_delivery.id;
  update public.orders set order_status='delivered',updated_at=now() where id=v_order.id;
  insert into public.order_events(order_id,actor_user_id,actor_type,event_type,from_status,to_status,public_message,metadata) values(v_order.id,auth.uid(),'seller','delivery_completed','dispatched','delivered','The seller confirmed handover using the buyer’s one-time code.',jsonb_build_object('delivery_method','seller','verification_id',v_verification.id));
  insert into public.notifications(user_id,kind,title,message,entity_type,entity_id) values(v_order.buyer_id,'delivery_status','Your order has been handed over','The shop verified your one-time handover code. Open My orders to confirm receipt.','delivery',v_delivery.id);
  return jsonb_build_object('success',true,'message','Handover verified and marked complete.');
end;
$function$;
revoke all on function public.seller_verify_delivery_code(uuid,text) from public,anon;
grant execute on function public.seller_verify_delivery_code(uuid,text) to authenticated;

create or replace function public.seller_update_order_status(p_order_id uuid,p_next_status text,p_public_message text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_order public.orders%rowtype;
  v_vendor_id uuid;
  v_actor uuid := auth.uid();
  v_message text := nullif(left(trim(coalesce(p_public_message,'')),300),'');
  v_delivery_id uuid;
begin
  if v_actor is null then raise exception 'Sign in to manage shop orders'; end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  select v.id into v_vendor_id from public.vendors v where v.id=v_order.vendor_id and v.profile_id=v_actor;
  if v_vendor_id is null then raise exception 'You are not allowed to manage this order'; end if;
  if v_order.payment_status<>'succeeded' then raise exception 'Only paid orders can be processed'; end if;
  if v_order.order_status='pending_seller_confirmation' and p_next_status='accepted' then
    raise exception 'Use seller_accept_order to choose the delivery method when accepting this order';
  end if;
  if not ((v_order.order_status='accepted' and p_next_status='preparing')
    or (v_order.order_status='preparing' and p_next_status='ready_for_handover')
    or (v_order.order_status='ready_for_handover' and v_order.delivery_method='seller' and p_next_status='dispatched')) then
    raise exception 'That order update is not allowed from its current status';
  end if;
  update public.orders set order_status=p_next_status,updated_at=now() where id=v_order.id;
  if p_next_status='ready_for_handover' and v_order.delivery_method='tradr' then
    update public.deliveries set status='ready',updated_at=now()
      where order_id=v_order.id and method='tradr' and status='pending' returning id into v_delivery_id;
    if v_delivery_id is null then
      select id into v_delivery_id from public.deliveries
      where order_id=v_order.id and method='tradr' and status='ready';
    end if;
    if v_delivery_id is null then raise exception 'The tradR delivery record is missing'; end if;
    insert into public.notifications(user_id,kind,title,message,entity_type,entity_id)
      select a.user_id,'delivery_status','New tradR delivery available',
        'Order '||v_order.public_order_number||' is ready for collection. Open Delivery work and accept it. The first approved agent to accept gets the job.',
        'delivery',v_delivery_id from public.delivery_agents a where a.status='approved';
    insert into public.notifications(user_id,kind,title,message,entity_type,entity_id)
      select a.user_id,'delivery_status','Order ready for delivery',
        'Order '||v_order.public_order_number||' is waiting for an approved agent to accept it.',
        'delivery',v_delivery_id from public.admin_users a;
  elsif p_next_status='dispatched' and v_order.delivery_method='seller' then
    update public.deliveries set status='picked_up',dispatch_at=now(),updated_at=now()
      where order_id=v_order.id and method='seller' returning id into v_delivery_id;
    if v_delivery_id is null then raise exception 'The seller-managed delivery record is missing'; end if;
    insert into public.notifications(user_id,kind,title,message,entity_type,entity_id)
      values(v_order.buyer_id,'delivery_status','Your order is on its way',
        'The shop has marked your order as dispatched. Generate your one-time handover code in My orders when the delivery person arrives.',
        'delivery',v_delivery_id);
  end if;
  insert into public.order_events(order_id,actor_user_id,actor_type,event_type,from_status,to_status,public_message,metadata)
    values(v_order.id,v_actor,'seller','seller_order_status_updated',v_order.order_status,p_next_status,v_message,
      jsonb_build_object('delivery_method',v_order.delivery_method));
  return jsonb_build_object('order_id',v_order.id,'order_number',v_order.public_order_number,
    'order_status',p_next_status,'delivery_id',v_delivery_id,'updated_at',now());
end;
$function$;

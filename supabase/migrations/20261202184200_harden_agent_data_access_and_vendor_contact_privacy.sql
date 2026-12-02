-- Restrict direct agent access to sensitive delivery and order fields after handover.
-- The agent dashboard RPC retains history but masks buyer/seller contacts and destination after pickup is complete.

create or replace function private.is_active_assigned_order_agent(p_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1
    from public.deliveries d
    join public.delivery_agents a on a.id = d.assigned_agent_id
    where d.order_id = p_order_id
      and d.status in ('assigned', 'picked_up')
      and a.user_id = auth.uid()
      and a.status = 'approved'
  );
$$;
revoke all on function private.is_active_assigned_order_agent(uuid) from public, anon;
grant execute on function private.is_active_assigned_order_agent(uuid) to authenticated;

drop policy if exists orders_assigned_agent_read on public.orders;
create policy orders_assigned_agent_read on public.orders
for select to authenticated
using (private.is_active_assigned_order_agent(id));

drop policy if exists deliveries_participant_read on public.deliveries;
create policy deliveries_participant_read on public.deliveries
for select to authenticated
using (
  exists (
    select 1
    from public.orders o
    where o.id = deliveries.order_id
      and (
        o.buyer_id = (select auth.uid())
        or exists (
          select 1
          from public.vendors v
          where v.id = o.vendor_id
            and v.profile_id = (select auth.uid())
            and o.payment_status = any (array['succeeded','refund_pending','partially_refunded','refunded','disputed'])
        )
      )
  )
  or private.is_active_assigned_order_agent(deliveries.order_id)
  or (select private.is_admin())
);

create or replace function public.agent_list_my_deliveries()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_agent public.delivery_agents%rowtype;
  v_result jsonb;
begin
  select * into v_agent
  from public.delivery_agents
  where user_id = auth.uid() and status = 'approved';
  if not found then
    raise exception 'An approved delivery-agent account is required';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'delivery_id', d.id,
    'order_id', o.id,
    'order_number', o.public_order_number,
    'delivery_status', d.status,
    'order_status', o.order_status,
    'is_available', d.status = 'ready' and d.assigned_agent_id is null,
    'destination', case when d.assigned_agent_id = v_agent.id and d.status in ('assigned','picked_up') then d.destination_snapshot else null end,
    'buyer_name', case when d.assigned_agent_id = v_agent.id and d.status in ('assigned','picked_up') then coalesce(o.buyer_contact_snapshot->>'name', 'Buyer') else null end,
    'buyer_phone', case when d.assigned_agent_id = v_agent.id and d.status in ('assigned','picked_up') then o.buyer_contact_snapshot->>'phone' else null end,
    'seller_name', v.shop_name,
    'seller_phone', case when d.assigned_agent_id = v_agent.id and d.status in ('assigned','picked_up') then v.whatsapp_number else null end,
    'assigned_at', d.updated_at,
    'dispatch_at', d.dispatch_at,
    'created_at', o.created_at,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object('title', oi.title_snapshot, 'quantity', oi.quantity)), '[]'::jsonb)
      from public.order_items oi where oi.order_id = o.id
    )
  ) order by (d.assigned_agent_id = v_agent.id) desc, o.created_at desc), '[]'::jsonb)
  into v_result
  from public.deliveries d
  join public.orders o on o.id = d.order_id
  join public.vendors v on v.id = o.vendor_id
  where
    (d.status = 'ready' and d.assigned_agent_id is null and o.order_status = 'ready_for_handover' and o.payment_status = 'succeeded')
    or d.assigned_agent_id = v_agent.id;

  return v_result;
end;
$function$;

-- Public shop data never needs a seller's private WhatsApp destination. Keep it
-- available to service-role notification triggers only.
revoke select on table public.vendors from public, anon, authenticated;
grant select (
  id, profile_id, shop_name, bio, verification_status, created_at,
  updated_at, logo_url, accepts_tradr_delivery
) on table public.vendors to anon, authenticated;
comment on column public.vendors.whatsapp_number is
  'Private seller contact used by trusted notification workflows; not exposed to public client SELECT.';

-- This function is trigger-only; it must not be callable through the public RPC API.
revoke all on function public.record_delivered_agent_cost() from public, anon, authenticated;


-- Remove stale delivery-code instructions from order status notifications.
create or replace function public.agent_mark_delivery_picked_up(p_delivery_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_agent public.delivery_agents%rowtype;
  v_delivery public.deliveries%rowtype;
  v_order public.orders%rowtype;
begin
  select * into v_agent from public.delivery_agents
    where user_id = auth.uid() and status = 'approved';
  if not found then raise exception 'An approved delivery-agent account is required'; end if;

  select * into v_delivery from public.deliveries where id = p_delivery_id for update;
  if not found or v_delivery.assigned_agent_id is distinct from v_agent.id then
    raise exception 'This delivery is not assigned to your account';
  end if;
  if v_delivery.status <> 'assigned' then raise exception 'This delivery is not awaiting pickup'; end if;

  select * into v_order from public.orders where id = v_delivery.order_id for update;
  if v_order.order_status <> 'ready_for_handover' or v_order.payment_status <> 'succeeded' then
    raise exception 'The shop has not marked this paid order ready for pickup';
  end if;

  update public.deliveries set status = 'picked_up', dispatch_at = now(), updated_at = now()
    where id = v_delivery.id;
  update public.orders set order_status = 'dispatched', updated_at = now()
    where id = v_order.id;
  insert into public.order_events (
    order_id, actor_user_id, actor_type, event_type, from_status, to_status, public_message
  ) values (
    v_order.id, auth.uid(), 'agent', 'delivery_dispatched',
    v_order.order_status, 'dispatched', 'Your order has been picked up by its tradR delivery agent.'
  );
  insert into public.notifications (user_id, kind, title, message, entity_type, entity_id)
  values (v_order.buyer_id, 'delivery_status', 'Your order is on its way',
    'Your tradR delivery agent has collected your order. When it arrives, confirm the agent’s name and order number in person before accepting it.', 'delivery', v_delivery.id);

  return jsonb_build_object('delivery_id', v_delivery.id, 'status', 'picked_up');
end;
$function$;

create or replace function public.seller_update_order_status(p_order_id uuid, p_next_status text, p_public_message text default null)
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
        'The shop has marked your order as dispatched. When it arrives, confirm the seller or delivery person’s name and order number in person.',
        'delivery',v_delivery_id);
  end if;
  insert into public.order_events(order_id,actor_user_id,actor_type,event_type,from_status,to_status,public_message,metadata)
    values(v_order.id,v_actor,'seller','seller_order_status_updated',v_order.order_status,p_next_status,v_message,
      jsonb_build_object('delivery_method',v_order.delivery_method));
  return jsonb_build_object('order_id',v_order.id,'order_number',v_order.public_order_number,
    'order_status',p_next_status,'delivery_id',v_delivery_id,'updated_at',now());
end;
$function$;

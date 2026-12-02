create or replace function public.agent_list_my_deliveries()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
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
    'destination', case when d.assigned_agent_id = v_agent.id then d.destination_snapshot else null end,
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
$$;

revoke all on function public.agent_list_my_deliveries() from public, anon;
grant execute on function public.agent_list_my_deliveries() to authenticated;
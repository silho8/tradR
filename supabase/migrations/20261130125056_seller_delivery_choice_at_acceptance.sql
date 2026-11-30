-- Make delivery choice a seller decision made when accepting each paid order.
-- Existing orders retain their historical buyer-paid fee accounting.
alter table public.orders
  add column if not exists delivery_fee_payer text not null default 'buyer'
  check (delivery_fee_payer in ('buyer', 'seller'));

alter table public.orders
  alter column delivery_fee_payer set default 'seller';

alter table public.orders drop constraint if exists orders_buyer_total_check;
alter table public.orders add constraint orders_buyer_total_check
  check (
    (delivery_fee_payer = 'buyer' and buyer_total_kobo = items_subtotal_kobo + delivery_fee_kobo)
    or
    (delivery_fee_payer = 'seller' and buyer_total_kobo = items_subtotal_kobo)
  );

alter table public.orders drop constraint if exists orders_seller_net_check;
alter table public.orders add constraint orders_seller_net_check
  check (
    (delivery_fee_payer = 'buyer' and seller_net_kobo = items_subtotal_kobo - marketplace_commission_kobo)
    or
    (delivery_fee_payer = 'seller' and seller_net_kobo = items_subtotal_kobo - marketplace_commission_kobo - delivery_fee_kobo)
  );

create or replace function public.seller_accept_order(
  p_order_id uuid,
  p_delivery_method text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_order public.orders%rowtype;
  v_vendor public.vendors%rowtype;
  v_delivery public.deliveries%rowtype;
  v_address text;
  v_fee bigint := 0;
  v_seller_net bigint;
  v_actor uuid := auth.uid();
begin
  if v_actor is null then raise exception 'Sign in to manage shop orders'; end if;
  if p_delivery_method not in ('seller', 'tradr') then raise exception 'Choose a valid delivery method'; end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  select * into v_vendor from public.vendors
    where id = v_order.vendor_id and profile_id = v_actor;
  if not found then raise exception 'You are not allowed to manage this order'; end if;
  if v_order.payment_status <> 'succeeded' then raise exception 'Only paid orders can be processed'; end if;
  if v_order.order_status <> 'pending_seller_confirmation' then raise exception 'This order has already been accepted or updated'; end if;

  v_address := nullif(left(trim(coalesce(v_order.buyer_contact_snapshot->>'delivery_address', '')), 500), '');
  v_seller_net := v_order.items_subtotal_kobo - v_order.marketplace_commission_kobo;

  if p_delivery_method = 'tradr' then
    if not v_vendor.accepts_tradr_delivery then
      raise exception 'Enable tradR Errand delivery in your shop settings before choosing it for an order';
    end if;
    if length(coalesce(v_address, '')) < 5 then
      raise exception 'The buyer has not provided a delivery address. Choose seller-managed delivery or ask the buyer for their address first';
    end if;
    v_fee := 100000;
    v_seller_net := v_seller_net - v_fee;
    if v_seller_net < 0 then
      raise exception 'This order does not have enough seller proceeds to cover the ₦1,000 tradR Errand fee. Choose seller-managed delivery';
    end if;
  end if;

  select * into v_delivery from public.deliveries where order_id = v_order.id for update;
  if not found then raise exception 'The delivery record for this order is missing'; end if;
  if v_delivery.status <> 'pending' then raise exception 'The delivery record has already been processed'; end if;

  update public.orders
  set delivery_method = p_delivery_method,
      delivery_fee_payer = 'seller',
      delivery_fee_kobo = v_fee,
      buyer_total_kobo = items_subtotal_kobo,
      seller_net_kobo = v_seller_net,
      delivery_address_snapshot = case when v_address is null then null else jsonb_build_object('address', v_address) end,
      order_status = 'accepted',
      accepted_at = coalesce(accepted_at, now()),
      updated_at = now()
  where id = v_order.id;

  update public.deliveries
  set method = p_delivery_method,
      fee_kobo = v_fee,
      destination_snapshot = case when v_address is null then '{}'::jsonb else jsonb_build_object('address', v_address) end,
      updated_at = now()
  where id = v_delivery.id;

  if p_delivery_method = 'tradr' then
    insert into public.seller_ledger_entries(order_id, vendor_id, entry_type, amount_kobo, reference, metadata)
    values (v_order.id, v_order.vendor_id, 'adjustment', -v_fee,
      'seller-tradr-delivery-fee-' || v_order.id::text,
      jsonb_build_object('reason', 'seller_selected_tradr_delivery', 'fee_payer', 'seller'))
    on conflict (reference) do nothing;

    insert into public.marketplace_ledger_entries(order_id, vendor_id, delivery_id, entry_type, amount_kobo, reference, metadata)
    values (v_order.id, v_order.vendor_id, v_delivery.id, 'delivery_revenue', v_fee,
      'seller-tradr-delivery-revenue-' || v_order.id::text,
      jsonb_build_object('reason', 'seller_selected_tradr_delivery', 'fee_payer', 'seller'))
    on conflict (reference) do nothing;
  end if;

  insert into public.order_events(order_id, actor_user_id, actor_type, event_type,
    from_status, to_status, public_message, metadata)
  values (v_order.id, v_actor, 'seller', 'seller_order_status_updated',
    'pending_seller_confirmation', 'accepted',
    case when p_delivery_method = 'tradr'
      then 'The shop accepted your order and selected tradR Errand delivery.'
      else 'The shop accepted your order and will arrange delivery or collection.'
    end,
    jsonb_build_object('delivery_method', p_delivery_method, 'delivery_fee_payer', 'seller', 'delivery_fee_kobo', v_fee));

  insert into public.notifications(user_id, kind, title, message, entity_type, entity_id)
  values (v_order.buyer_id, 'delivery_status', 'Your order has been accepted',
    case when p_delivery_method = 'tradr'
      then 'The shop accepted your order and selected tradR Errand delivery. You will receive delivery updates in the app.'
      else 'The shop accepted your order and will arrange delivery or collection with you.'
    end,
    'delivery', v_delivery.id);

  return jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.public_order_number,
    'order_status', 'accepted',
    'delivery_method', p_delivery_method,
    'delivery_fee_kobo', v_fee,
    'seller_net_kobo', v_seller_net,
    'delivery_id', v_delivery.id,
    'updated_at', now()
  );
end;
$$;

revoke all on function public.seller_accept_order(uuid, text) from public, anon;
grant execute on function public.seller_accept_order(uuid, text) to authenticated;

-- Public shop sales counts must include completed orders from the current checkout system.
-- Keep legacy transaction counts so historical handovers are not discarded.
create or replace function public.get_public_shop_completed_sales(p_vendor_id uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $function$
  select case when exists (
    select 1 from public.vendors v
    where v.id = p_vendor_id and v.verification_status = 'approved'
  ) then
    (
      select count(*)
      from public.transactions t
      where t.seller_id = p_vendor_id and t.status = 'completed'
    ) + (
      select count(*)
      from public.orders o
      where o.vendor_id = p_vendor_id
        and o.payment_status = 'succeeded'
        and o.order_status = 'completed'
    )
  else 0 end;
$function$;

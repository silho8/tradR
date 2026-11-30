alter table public.vendors
  add column if not exists accepts_tradr_delivery boolean not null default true;

create or replace function public.set_shop_delivery_preference(p_accepts_tradr_delivery boolean)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare v_vendor_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to update shop delivery settings'; end if;
  update public.vendors
    set accepts_tradr_delivery = p_accepts_tradr_delivery, updated_at = now()
    where profile_id = auth.uid()
    returning id into v_vendor_id;
  if v_vendor_id is null then raise exception 'No shop is linked to this account'; end if;
  return jsonb_build_object('vendor_id', v_vendor_id, 'accepts_tradr_delivery', p_accepts_tradr_delivery);
end;
$$;

create or replace function public.guard_order_delivery_preference()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_accepts boolean;
begin
  if new.delivery_method = 'tradr' then
    select accepts_tradr_delivery into v_accepts
      from public.vendors where id = new.vendor_id;
    if coalesce(v_accepts, false) is not true then
      raise exception 'This shop does not currently offer tradR agent delivery. Choose seller-managed delivery.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists orders_guard_delivery_preference on public.orders;
create trigger orders_guard_delivery_preference
before insert or update of delivery_method, vendor_id on public.orders
for each row execute function public.guard_order_delivery_preference();

revoke all on function public.set_shop_delivery_preference(boolean) from public, anon;
grant execute on function public.set_shop_delivery_preference(boolean) to authenticated;
revoke all on function public.guard_order_delivery_preference() from public, anon, authenticated;

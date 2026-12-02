-- Anonymous visitors should only have direct table access to public marketplace content.
-- Private app, order, payment, delivery, admin, ledger and notification tables remain
-- accessible to authenticated users under their existing RLS policies or to trusted
-- service-role functions. Public content remains listings, profiles, seller_reviews and vendors.
do $$
declare
  r record;
begin
  for r in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and c.relname not in ('listings', 'profiles', 'seller_reviews', 'vendors')
  loop
    execute format('revoke all on table public.%I from anon', r.relname);
  end loop;
end
$$;

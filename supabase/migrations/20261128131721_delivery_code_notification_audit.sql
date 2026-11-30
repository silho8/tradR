create table if not exists public.delivery_notification_logs (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.deliveries(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  recipient_user_id uuid not null references auth.users(id) on delete restrict,
  channel text not null check (channel in ('email','whatsapp')),
  status text not null check (status in ('sent','failed','skipped')),
  provider_message_id text,
  error_code text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.delivery_notification_logs enable row level security;
revoke all on public.delivery_notification_logs from public,anon,authenticated;
grant all on public.delivery_notification_logs to service_role;
create index if not exists delivery_notification_logs_delivery_created_idx
  on public.delivery_notification_logs(delivery_id,created_at desc);

create or replace function public.delivery_code_matches_for_notification(
  p_delivery_id uuid,p_code text,p_buyer_id uuid
) returns boolean
language sql security definer set search_path to 'pg_catalog','public','auth'
as $function$
  select exists(
    select 1 from public.deliveries d
    join public.orders o on o.id=d.order_id
    join public.delivery_verifications v on v.delivery_id=d.id
    where d.id=p_delivery_id and o.buyer_id=p_buyer_id and o.payment_status='succeeded'
      and ((d.method='tradr' and d.status in ('assigned','picked_up'))
        or (d.method='seller' and d.status='picked_up' and o.order_status='dispatched'))
      and v.used_at is null and v.expires_at>now() and v.attempts<v.max_attempts
      and length(upper(trim(coalesce(p_code,''))))=8
      and extensions.crypt(upper(trim(p_code)),v.code_hash)=v.code_hash
    order by v.created_at desc limit 1
  );
$function$;
revoke all on function public.delivery_code_matches_for_notification(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.delivery_code_matches_for_notification(uuid,text,uuid) to service_role;

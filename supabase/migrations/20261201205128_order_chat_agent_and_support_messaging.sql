-- Extend order conversations to assigned Errand agents and add a reply-capable
-- support thread. Existing orders and messages are preserved.
create or replace function private.is_assigned_order_agent(p_order_id uuid, p_user_id uuid default auth.uid())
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
      and a.user_id = p_user_id
      and a.status = 'approved'
  );
$$;
revoke all on function private.is_assigned_order_agent(uuid,uuid) from public, anon;
grant execute on function private.is_assigned_order_agent(uuid,uuid) to authenticated;

drop policy if exists orders_assigned_agent_read on public.orders;
create policy orders_assigned_agent_read on public.orders
for select to authenticated
using (private.is_assigned_order_agent(id, (select auth.uid())));

drop policy if exists order_events_assigned_agent_read on public.order_events;
create policy order_events_assigned_agent_read on public.order_events
for select to authenticated
using (private.is_assigned_order_agent(order_id, (select auth.uid())));

drop policy if exists order_chat_messages_assigned_agent_read on public.order_chat_messages;
create policy order_chat_messages_assigned_agent_read on public.order_chat_messages
for select to authenticated
using (private.is_assigned_order_agent(order_id, (select auth.uid())));

drop policy if exists order_chat_messages_assigned_agent_insert on public.order_chat_messages;
create policy order_chat_messages_assigned_agent_insert on public.order_chat_messages
for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and private.is_assigned_order_agent(order_id, (select auth.uid()))
);

drop policy if exists order_chat_messages_assigned_agent_mark_read on public.order_chat_messages;
create policy order_chat_messages_assigned_agent_mark_read on public.order_chat_messages
for update to authenticated
using (
  sender_id <> (select auth.uid())
  and recipient_read_at is null
  and private.is_assigned_order_agent(order_id, (select auth.uid()))
)
with check (
  sender_id <> (select auth.uid())
  and recipient_read_at is not null
  and private.is_assigned_order_agent(order_id, (select auth.uid()))
);

create table if not exists public.order_support_messages (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.seller_reports(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  sender_id uuid not null references public.profiles(id) on delete restrict,
  body text not null check (char_length(trim(body)) between 1 and 3000),
  recipient_read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists order_support_messages_report_created_idx
  on public.order_support_messages(report_id, created_at desc);
create index if not exists order_support_messages_order_created_idx
  on public.order_support_messages(order_id, created_at desc);
alter table public.order_support_messages enable row level security;
revoke all on public.order_support_messages from public, anon;
grant select, insert on public.order_support_messages to authenticated;
grant update(recipient_read_at) on public.order_support_messages to authenticated;
grant all on public.order_support_messages to service_role;

create or replace function private.can_access_order_support_thread(
  p_report_id uuid,
  p_order_id uuid,
  p_require_open boolean default false
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
  select exists (
    select 1
    from public.seller_reports r
    join public.orders o on o.id = r.order_id
    left join public.vendors v on v.id = o.vendor_id
    where r.id = p_report_id
      and r.order_id = p_order_id
      and r.reason = 'order_support'
      and (not p_require_open or r.status in ('pending','reviewing'))
      and (
        r.reporter_id = (select auth.uid())
        or o.buyer_id = (select auth.uid())
        or v.profile_id = (select auth.uid())
        or private.is_admin()
      )
  );
$$;
revoke all on function private.can_access_order_support_thread(uuid,uuid,boolean) from public, anon;
grant execute on function private.can_access_order_support_thread(uuid,uuid,boolean) to authenticated;

drop policy if exists order_support_messages_participant_read on public.order_support_messages;
create policy order_support_messages_participant_read on public.order_support_messages
for select to authenticated
using (private.can_access_order_support_thread(report_id, order_id, false));

drop policy if exists order_support_messages_participant_insert on public.order_support_messages;
create policy order_support_messages_participant_insert on public.order_support_messages
for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and private.can_access_order_support_thread(report_id, order_id, true)
);

drop policy if exists order_support_messages_recipient_read on public.order_support_messages;
create policy order_support_messages_recipient_read on public.order_support_messages
for update to authenticated
using (
  sender_id <> (select auth.uid())
  and recipient_read_at is null
  and private.can_access_order_support_thread(report_id, order_id, false)
)
with check (
  sender_id <> (select auth.uid())
  and recipient_read_at is not null
  and private.can_access_order_support_thread(report_id, order_id, false)
);

create or replace function private.notify_order_support_message()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_order public.orders%rowtype;
  v_seller_user_id uuid;
  v_sender_is_admin boolean;
  v_title text;
  v_message text;
begin
  select * into v_order from public.orders where id = new.order_id;
  select profile_id into v_seller_user_id from public.vendors where id = v_order.vendor_id;
  select exists(select 1 from auth.users where id = new.sender_id and raw_app_meta_data->>'role' = 'admin')
    into v_sender_is_admin;

  if v_sender_is_admin then
    v_title := 'New reply from tradR Support';
    v_message := left(new.body, 500);
    insert into public.notifications(user_id, kind, title, message, entity_type, entity_id)
    select recipient_id, 'chat_message', v_title, v_message, 'order', new.order_id
    from unnest(array[v_order.buyer_id, v_seller_user_id]) as recipients(recipient_id)
    where recipient_id is not null and recipient_id <> new.sender_id;
  else
    v_title := 'New message in an order support case';
    v_message := left(new.body, 500);
    insert into public.notifications(user_id, kind, title, message, entity_type, entity_id)
    select id, 'chat_message', v_title, v_message, 'order', new.order_id
    from auth.users
    where raw_app_meta_data->>'role' = 'admin' and id <> new.sender_id;
    insert into public.notifications(user_id, kind, title, message, entity_type, entity_id)
    select recipient_id, 'chat_message', v_title, v_message, 'order', new.order_id
    from unnest(array[v_order.buyer_id, v_seller_user_id]) as recipients(recipient_id)
    where recipient_id is not null and recipient_id <> new.sender_id;
  end if;
  return new;
end;
$$;
revoke all on function private.notify_order_support_message() from public, anon, authenticated;
drop trigger if exists order_support_message_notify on public.order_support_messages;
create trigger order_support_message_notify
after insert on public.order_support_messages
for each row execute function private.notify_order_support_message();

do $$
begin
  if exists(select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='order_support_messages') then
      alter publication supabase_realtime add table public.order_support_messages;
    end if;
  end if;
end;
$$;

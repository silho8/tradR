-- Recovered WhatsApp introduction queue schema from the live tradR. database.
-- The queue is service-role only; end users never read or edit phone queue records.
create table if not exists public.whatsapp_intro_queue (
  id uuid primary key default gen_random_uuid(),
  phone_e164 text not null,
  user_id uuid references auth.users(id) on delete set null,
  source text not null,
  source_ref text,
  status text not null default 'pending' check (status in ('pending','processing','sent','failed','blocked')),
  attempt_count integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  provider_message_id text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whatsapp_intro_queue_phone_format check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  constraint whatsapp_intro_queue_phone_e164_key unique (phone_e164)
);
create index if not exists whatsapp_intro_queue_due_idx
  on public.whatsapp_intro_queue(status,next_attempt_at)
  where status in ('pending','failed','processing');
alter table public.whatsapp_intro_queue enable row level security;
revoke all on public.whatsapp_intro_queue from public,anon,authenticated;
grant all on public.whatsapp_intro_queue to service_role;

-- Base enqueue function; explicit WhatsApp consent enforcement is hardened in
-- 20261128134457_whatsapp_intro_consent_enforcement.sql.
create or replace function public.enqueue_whatsapp_intro(p_phone text,p_user_id uuid,p_source text,p_source_ref text)
returns void language plpgsql security definer
set search_path=public,extensions,auth
as $$
declare digits text; normalized text;
begin
  if p_phone is null or btrim(p_phone)='' then return; end if;
  digits:=regexp_replace(p_phone,'\D','','g');
  if digits like '234%' then normalized:='+'||digits;
  elsif digits like '0%' then normalized:='+234'||substr(digits,2);
  elsif length(digits)=10 then normalized:='+234'||digits;
  else return; end if;
  if normalized !~ '^\+234[789][0-9]{9}$' then return; end if;
  if exists(select 1 from public.whatsapp_contact_introductions where phone_e164=normalized) then return; end if;
  insert into public.whatsapp_intro_queue(phone_e164,user_id,source,source_ref)
  values(normalized,p_user_id,p_source,p_source_ref)
  on conflict(phone_e164) do update
    set user_id=coalesce(whatsapp_intro_queue.user_id,excluded.user_id),
        source_ref=coalesce(whatsapp_intro_queue.source_ref,excluded.source_ref),
        status=case when whatsapp_intro_queue.status='blocked' then 'pending' else whatsapp_intro_queue.status end,
        next_attempt_at=case when whatsapp_intro_queue.status='blocked' then now() else whatsapp_intro_queue.next_attempt_at end,
        updated_at=now()
    where whatsapp_intro_queue.status<>'sent';
end;
$$;
revoke all on function public.enqueue_whatsapp_intro(text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.enqueue_whatsapp_intro(text,uuid,text,text) to service_role;

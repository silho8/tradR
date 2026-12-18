-- Correct WhatsApp consent routing for the community's agreed operational notifications.
-- Existing users have already consented to WhatsApp notifications through the terms
-- explained at onboarding. Transactional sources must not depend on a separate
-- legacy raw_user_meta_data.whatsapp_opt_in flag.
create or replace function public.enqueue_whatsapp_intro(
  p_phone text,p_user_id uuid,p_source text,p_source_ref text
) returns void
language plpgsql security definer
set search_path=public,extensions,auth
as $$
declare
  digits text;
  normalized text;
  opted_in boolean := false;
  explicitly_authorized boolean := false;
begin
  if p_phone is null or btrim(p_phone) = '' then return; end if;
  explicitly_authorized :=
    p_source in ('existing_seller','existing_buyer','seller','agent_application')
    or p_source like 'transactional_%';
  if p_user_id is not null and not explicitly_authorized then
    select coalesce((raw_user_meta_data->>'whatsapp_opt_in')::boolean,false)
      into opted_in from auth.users where id=p_user_id;
    if not coalesce(opted_in,false) then return; end if;
  end if;
  digits := regexp_replace(p_phone,'[^0-9]','','g');
  if digits like '234%' then normalized := '+'||digits;
  elsif digits like '0%' then normalized := '+234'||substr(digits,2);
  elsif length(digits)=10 then normalized := '+234'||digits;
  else return; end if;
  if normalized !~ '^[+]234[789][0-9]{9}$' then return; end if;
  if exists(select 1 from public.whatsapp_contact_introductions where phone_e164=normalized) then return; end if;
  insert into public.whatsapp_intro_queue(phone_e164,user_id,source,source_ref)
  values(normalized,p_user_id,p_source,p_source_ref)
  on conflict(phone_e164) do update
    set user_id=coalesce(whatsapp_intro_queue.user_id,excluded.user_id),
        source=case when excluded.source in ('existing_seller','existing_buyer') then excluded.source else whatsapp_intro_queue.source end,
        source_ref=coalesce(whatsapp_intro_queue.source_ref,excluded.source_ref),
        status=case when whatsapp_intro_queue.status='blocked' then 'pending' else whatsapp_intro_queue.status end,
        next_attempt_at=case when whatsapp_intro_queue.status='blocked' then now() else whatsapp_intro_queue.next_attempt_at end,
        updated_at=now()
    where whatsapp_intro_queue.status<>'sent';
end;
$$;
revoke all on function public.enqueue_whatsapp_intro(text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.enqueue_whatsapp_intro(text,uuid,text,text) to service_role;

create or replace function public.trg_enqueue_vendor_whatsapp_intro()
returns trigger language plpgsql security definer set search_path=public,extensions
as $$
begin
  perform public.enqueue_whatsapp_intro(new.whatsapp_number,new.profile_id,'existing_seller',new.id::text);
  return new;
end;
$$;
revoke all on function public.trg_enqueue_vendor_whatsapp_intro() from public,anon,authenticated;

alter table public.whatsapp_intro_queue
  add column if not exists provider_status text,
  add column if not exists delivered_at timestamptz,
  add column if not exists read_at timestamptz,
  add column if not exists failed_at timestamptz,
  add column if not exists provider_error_code text,
  add column if not exists provider_error_message text;
alter table public.whatsapp_transactional_queue
  add column if not exists provider_status text,
  add column if not exists delivered_at timestamptz,
  add column if not exists read_at timestamptz,
  add column if not exists failed_at timestamptz,
  add column if not exists provider_error_code text,
  add column if not exists provider_error_message text;
create index if not exists whatsapp_intro_provider_message_idx
  on public.whatsapp_intro_queue(provider_message_id) where provider_message_id is not null;
create index if not exists whatsapp_transactional_provider_message_idx
  on public.whatsapp_transactional_queue(provider_message_id) where provider_message_id is not null;

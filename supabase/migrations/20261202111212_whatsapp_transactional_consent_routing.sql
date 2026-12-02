create or replace function public.enqueue_whatsapp_intro(p_phone text,p_user_id uuid,p_source text,p_source_ref text)
returns void language plpgsql security definer
set search_path=public,extensions,auth
as $$
declare digits text; normalized text; opted_in boolean:=false; explicitly_authorized boolean:=false;
begin
 if p_phone is null or btrim(p_phone)='' then return; end if;
 explicitly_authorized := p_source in ('existing_seller','existing_buyer','agent_application')
   or p_source like 'transactional_%_admin'
   or p_source like 'transactional_agent_application%';
 if p_user_id is not null and not explicitly_authorized then
  select coalesce((raw_user_meta_data->>'whatsapp_opt_in')::boolean,false)
    into opted_in from auth.users where id=p_user_id;
  if not coalesce(opted_in,false) then return; end if;
 end if;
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
      source=case when whatsapp_intro_queue.source='existing_buyer' then excluded.source else whatsapp_intro_queue.source end,
      source_ref=coalesce(whatsapp_intro_queue.source_ref,excluded.source_ref),
      status=case when whatsapp_intro_queue.status='blocked' then 'pending' else whatsapp_intro_queue.status end,
      next_attempt_at=case when whatsapp_intro_queue.status='blocked' then now() else whatsapp_intro_queue.next_attempt_at end,
      updated_at=now()
  where whatsapp_intro_queue.status<>'sent';
end;
$$;
revoke all on function public.enqueue_whatsapp_intro(text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.enqueue_whatsapp_intro(text,uuid,text,text) to service_role;
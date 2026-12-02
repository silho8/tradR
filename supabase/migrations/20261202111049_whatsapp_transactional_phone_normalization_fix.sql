alter table public.whatsapp_transactional_queue drop constraint if exists whatsapp_transactional_phone_format;
alter table public.whatsapp_transactional_queue add constraint whatsapp_transactional_phone_format check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$');
create or replace function public.enqueue_whatsapp_transaction(p_phone text,p_user_id uuid,p_template text,p_parameters jsonb,p_event_key text,p_source text)
returns void language plpgsql security definer set search_path=pg_catalog,public,auth as $$
declare v_digits text; v_phone text;
begin
 if p_phone is null or p_template is null or p_event_key is null then return; end if;
 v_digits:=regexp_replace(p_phone,'\D','','g');
 if v_digits like '234%' then v_phone:='+'||v_digits;
 elsif v_digits like '0%' then v_phone:='+234'||substr(v_digits,2);
 elsif length(v_digits)=10 then v_phone:='+234'||v_digits;
 else return; end if;
 if v_phone !~ '^\+234[789][0-9]{9}$' then return; end if;
 perform public.enqueue_whatsapp_intro(v_phone,p_user_id,'transactional_'||coalesce(p_source,'event'),p_event_key);
 insert into public.whatsapp_transactional_queue(event_key,phone_e164,user_id,template_name,language_code,body_parameters,source)
 values(p_event_key,v_phone,p_user_id,p_template,'en',coalesce(p_parameters,'[]'::jsonb),coalesce(p_source,'event'))
 on conflict(event_key,phone_e164,template_name) do nothing;
end; $$;
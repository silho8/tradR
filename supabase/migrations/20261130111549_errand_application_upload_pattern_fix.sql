create or replace function public.apply_as_delivery_agent(
  p_display_name text, p_phone text, p_government_id_path text, p_selfie_path text,
  p_whatsapp_updates_consent boolean
)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, auth, storage
as $$
declare
  v_user uuid := auth.uid(); v_agent public.delivery_agents%rowtype; v_id_mime text; v_selfie_mime text;
begin
  if v_user is null then raise exception 'Sign in to apply as a delivery agent'; end if;
  if length(trim(coalesce(p_display_name,''))) not between 2 and 100 then raise exception 'Enter your full name'; end if;
  if length(regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g')) < 10 then raise exception 'Enter a valid WhatsApp number'; end if;
  if p_whatsapp_updates_consent is not true then raise exception 'Consent to WhatsApp application updates is required'; end if;
  if p_government_id_path !~ ('^' || v_user::text || '/lcu-student-proof-[a-zA-Z0-9_-]+[.](jpg|jpeg|png|pdf)$')
     or p_selfie_path !~ ('^' || v_user::text || '/selfie-[a-zA-Z0-9_-]+[.](jpg|jpeg|png)$') then
    raise exception 'Upload your LCU student proof and a selfie';
  end if;
  select metadata->>'mimetype' into v_id_mime from storage.objects
    where bucket_id='delivery-agent-verification' and name=p_government_id_path and owner_id=v_user::text;
  if not found or v_id_mime not in ('image/jpeg','image/png','application/pdf') then raise exception 'LCU student proof upload could not be verified'; end if;
  select metadata->>'mimetype' into v_selfie_mime from storage.objects
    where bucket_id='delivery-agent-verification' and name=p_selfie_path and owner_id=v_user::text;
  if not found or v_selfie_mime not in ('image/jpeg','image/png') then raise exception 'Selfie upload could not be verified'; end if;
  select * into v_agent from public.delivery_agents where user_id=v_user for update;
  if found then
    if v_agent.status='suspended' then raise exception 'This delivery-agent account is suspended'; end if;
    if v_agent.status='approved' then raise exception 'Approved identity details cannot be changed here'; end if;
    update public.delivery_agents set display_name=left(trim(p_display_name),100),phone=left(trim(p_phone),30),
      government_id_path=p_government_id_path,selfie_path=p_selfie_path,whatsapp_consent_at=now(),
      identity_verified_at=null,updated_at=now() where id=v_agent.id returning * into v_agent;
  else
    insert into public.delivery_agents(user_id,display_name,phone,government_id_path,selfie_path,whatsapp_consent_at)
      values(v_user,left(trim(p_display_name),100),left(trim(p_phone),30),p_government_id_path,p_selfie_path,now()) returning * into v_agent;
  end if;
  insert into public.notifications(user_id,kind,title,message,entity_type,entity_id)
    select a.user_id,'delivery_status','New Errand application received',v_agent.display_name || ' submitted a delivery-agent application. Review the LCU student proof and selfie in Admin.','delivery',v_agent.id
    from public.admin_users a;
  return jsonb_build_object('id',v_agent.id,'status',v_agent.status);
end;
$$;
revoke all on function public.apply_as_delivery_agent(text,text,text,text,boolean) from public,anon;
grant execute on function public.apply_as_delivery_agent(text,text,text,text,boolean) to authenticated;

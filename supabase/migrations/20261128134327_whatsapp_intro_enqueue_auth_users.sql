-- Signup and account metadata changes are the source of truth for consent.
create or replace function public.trg_enqueue_auth_user_whatsapp_intro()
returns trigger language plpgsql security definer set search_path=public,extensions,auth
as $$
begin
  if coalesce((new.raw_user_meta_data->>'whatsapp_opt_in')::boolean,false) then
    perform public.enqueue_whatsapp_intro(new.raw_user_meta_data->>'whatsapp_phone',new.id,'account_signup',new.id::text);
  end if;
  return new;
end;
$$;
revoke all on function public.trg_enqueue_auth_user_whatsapp_intro() from public,anon,authenticated;
drop trigger if exists auth_users_enqueue_whatsapp_intro on auth.users;
create trigger auth_users_enqueue_whatsapp_intro
after insert or update of raw_user_meta_data on auth.users
for each row execute function public.trg_enqueue_auth_user_whatsapp_intro();

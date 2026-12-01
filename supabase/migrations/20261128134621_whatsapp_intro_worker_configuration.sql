-- Runtime configuration and server-side secret for the WhatsApp introduction worker.
-- The random cron secret is generated in the database and is never stored in Git.
create table if not exists public.whatsapp_intro_worker_config (
  id boolean primary key default true check (id=true),
  waba_id text,
  template_name text not null default 'tradr_welcome',
  updated_at timestamptz not null default now()
);
alter table public.whatsapp_intro_worker_config enable row level security;
revoke all on public.whatsapp_intro_worker_config from public,anon,authenticated;
grant all on public.whatsapp_intro_worker_config to service_role;
insert into public.whatsapp_intro_worker_config(id,waba_id,template_name)
values(true,'1778289676585412','tradr_welcome')
on conflict(id) do update set waba_id=coalesce(public.whatsapp_intro_worker_config.waba_id,excluded.waba_id),template_name=excluded.template_name,updated_at=now();

create table if not exists public.whatsapp_worker_secrets_internal (
  name text primary key,
  secret text not null
);
alter table public.whatsapp_worker_secrets_internal enable row level security;
revoke all on public.whatsapp_worker_secrets_internal from public,anon,authenticated;
grant all on public.whatsapp_worker_secrets_internal to service_role;

create table if not exists private.whatsapp_worker_secrets (
  name text primary key,
  secret text not null,
  created_at timestamptz not null default now()
);
insert into private.whatsapp_worker_secrets(name,secret)
values('intro_queue_worker',encode(extensions.gen_random_bytes(32),'hex'))
on conflict(name) do nothing;
insert into public.whatsapp_worker_secrets_internal(name,secret)
select name,secret from private.whatsapp_worker_secrets where name='intro_queue_worker'
on conflict(name) do update set secret=excluded.secret;

do $$
begin
  if not exists(select 1 from cron.job where jobname='whatsapp-intro-queue-worker') then
    perform cron.schedule(
      'whatsapp-intro-queue-worker',
      '*/5 * * * *',
      $job$
        select net.http_post(
          url := 'https://mmwgmgzpxzkhbrabloiq.supabase.co/functions/v1/whatsapp-intro-queue-worker',
          headers := jsonb_build_object(
            'Content-Type','application/json',
            'x-cron-secret',(select secret from private.whatsapp_worker_secrets where name='intro_queue_worker')
          ),
          body := jsonb_build_object('source','pg_cron')
        );
      $job$
    );
  end if;
end;
$$;

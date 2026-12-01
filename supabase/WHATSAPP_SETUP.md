# WhatsApp infrastructure

The WhatsApp introduction queue and worker are part of the Supabase source tree. The production worker is `whatsapp-intro-queue-worker`; it sends the first-contact `tradr_welcome` template before later transactional WhatsApp notifications are sent.

## What is version-controlled

- `functions/whatsapp-intro-queue-worker/index.ts`: production worker source, recovered from the deployed Supabase function.
- `migrations/20261128133915_...sql` through `20261128134621_...sql`: recovered queue, signup/shop/order triggers, consent enforcement, worker configuration, and five-minute schedule.
- `config.toml`: keeps JWT verification disabled for the cron-only worker. The worker authenticates each invocation using its private cron secret.

The migrations are idempotent and use their original production version numbers. They correspond to migrations already applied in the production database. They must not be manually re-applied to production.

## Required Supabase secrets

Set these through Supabase Edge Function Secrets, never in Git:

- `WHATSAPP_ACCESS_TOKEN`
- `WHATSAPP_PHONE_NUMBER_ID`
- `WHATSAPP_API_VERSION` (optional; defaults to `v22.0`)

Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. The WhatsApp Business Account ID and introductory template name are stored in the service-role-only `whatsapp_intro_worker_config` row. The current production values are `1778289676585412` and `tradr_welcome`.

The worker's cron secret is generated once inside Postgres and stored in the private `private.whatsapp_worker_secrets` table and the service-role-only `public.whatsapp_worker_secrets_internal` table. The secret value is intentionally not committed or printed. The scheduled job invokes the worker every five minutes using that secret.

## Deployment

From the repository root, deploy the worker with:

```sh
npx supabase functions deploy whatsapp-intro-queue-worker --project-ref mmwgmgzpxzkhbrabloiq
```

Then verify the function is active and the `whatsapp-intro-queue-worker` cron job is enabled. The worker checks Meta's live template status on every run and leaves the queue untouched unless the configured template is visible and approved.

Do not deploy a transactional WhatsApp template until its exact name, language, body variables, and approval status have been verified in WhatsApp Manager. Never commit Meta access tokens, phone numbers, service-role keys, cron secrets, or user contact data.

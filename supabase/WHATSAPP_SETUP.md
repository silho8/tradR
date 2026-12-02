# WhatsApp notifications

## Delivery architecture

WhatsApp notifications are event-driven and run through a durable Supabase queue. Database triggers enqueue messages when marketplace events are committed; the client does not send WhatsApp messages directly.

The whatsapp-intro-queue-worker runs every minute and processes the introduction queue before the transactional queue. A transactional message is not sent until the recipient's phone number is recorded in whatsapp_contact_introductions. If the introduction has not been sent yet, the worker queues it and leaves the transactional message waiting.

The queue uses a unique event/recipient/template key to prevent duplicate enqueues, claims rows before sending, retries temporary failures with backoff, and recovers stale processing rows. The worker checks Meta's live template approval and language before sending. Push and in-app notifications remain unchanged.

## Approved template routing

All templates below were read from the live WhatsApp Business Account on 2 December 2026. Their status was APPROVED and language en.

| Event | Recipient | Template | Body variables |
|---|---|---|---|
| Order created | Buyer | tradr_order_placed | Order reference, total |
| Payment succeeds | Seller | tradr_seller_new_order | Order reference, total |
| Seller accepts order | Buyer | tradr_order_accepted | Order reference |
| Seller rejects/cancels order | Buyer | tradr_order_rejected | Order reference |
| Other seller order status | Buyer | tradr_order_status | Order reference, status |
| Agent accepts / dispatches delivery | Buyer | tradr_order_status | Order reference, update |
| Delivery completed | Buyer | tradr_delivery_completed | Order reference |
| Buyer confirms receipt | Seller | tradr_seller_order_update | Order reference, update |
| New order chat message | Other order participants | tradr_order_status | Order reference, sender role |
| Seller withdrawal requested | Seller | tradr_withdrawal_requested | Amount, request reference |
| Seller withdrawal requested | Admin recipients | tradr_admin_new_withdrawal | Shop, amount, bank, masked account number, account name |
| Seller withdrawal approved/paid/rejected | Seller | tradr_withdrawal_status | Amount, status |
| Agent withdrawal requested | Admin recipients | tradr_admin_agent_withdrawal | Agent, amount, bank, account number, account name |
| New agent application | Admin recipients | tradr_admin_new_agent | Applicant, phone |
| Agent application approved/suspended | Agent | tradr_agent_application_status | Status |
| New delivery assigned | Agent | tradr_agent_new_job | Job reference, pickup/shop |
| Delivery job status changes | Agent | tradr_agent_job_update | Job reference, status |

There is no dedicated approved chat-message template yet. Until one is approved, chat alerts use the approved generic order-status template and reveal only the order reference and sender role, never the message body.

## Introductory message and consent

tradr_welcome is the first WhatsApp message for each phone number. Transactional notifications wait for that introduction to be recorded first. Account-level contact enrolment follows the user's WhatsApp preference; a phone number supplied for a marketplace transaction, configured admin recipient, or explicitly consented agent application is treated as an authorized transactional contact.

The introductory template tells recipients that messages are automated and asks them to save the contact as **tradR. Notification**.

## Infrastructure and secrets

- Supabase project: mmwgmgzpxzkhbrabloiq
- Worker: whatsapp-intro-queue-worker (verify_jwt=false, protected by a private cron secret)
- Worker schedule: * * * * *
- WABA ID: 1778289676585412
- Intro template: tradr_welcome

Required Edge Function secrets (never commit values):

- WHATSAPP_ACCESS_TOKEN
- WHATSAPP_PHONE_NUMBER_ID
- WHATSAPP_API_VERSION (optional; defaults to v22.0)

Supabase supplies SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. The cron secret remains in the service-role-only internal table. Never commit Meta access tokens, phone numbers, service-role keys, cron secrets, or recipient contact data.

## Database

The transactional queue and trigger routing are version-controlled in the migrations named:

- whatsapp_transactional_notifications
- whatsapp_transactional_phone_normalization_fix
- whatsapp_transactional_consent_routing
- whatsapp_transactional_implicit_consent

The queue is private to the service role. The triggers cover order events, order chat messages, seller withdrawals, agent withdrawals, agent applications, and delivery assignment/status changes. All changes are additive and preserve existing marketplace records.

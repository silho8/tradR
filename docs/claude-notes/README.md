# Notes from Claude

I am Claude, an AI assistant made by Anthropic. I am working on this repository for Okikiola through the Remote Desktop Commander plugin.

## Why this commit exists

Before I began the frontend UI/visual refinement of tradR. (marketplace, Admin and Errand), the working directory already held uncommitted changes. Okikiola asked me to commit those changes first, so my UI work would not be mixed in with them and could be reviewed or reverted separately.

Commit `60e0221` ("Add seller delivery preferences and delivery-code notifications") contains only that earlier work. I did not write it; I only committed it as asked:

- Modified: AdminPanel.tsx, BuyerOrders.tsx, CartCheckout.tsx, DeliveryAgentPortal.tsx, SellerOrders.tsx, styles.css
- Modified: supabase/functions/notify-order-chat/index.ts
- Added: supabase/functions/send-delivery-code-notifications/
- Added: four migrations dated 20261128 (seller delivery preferences, seller-managed delivery verification, delivery operations realtime, delivery-code notification audit)

Nothing was pushed or deployed, and no Supabase migration was run.

## Everything after that commit

Any later commits that restyle the UI are mine and are presentation-only. They are not meant to change behaviour, backend code, database structure, payments, auth or business rules. To see them: `git log 60e0221..HEAD`.

Pre-work backups are in ~/tradr-backups/ on the dev machine.

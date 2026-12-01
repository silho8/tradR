# tradR. ecosystem UI redesign

**Status:** 39-screen FigCraft design workspace. Mobile admin screens have been added and the admin UI implementation has begun in the application source.

## Direction

A modern, campus-native marketplace with a calm editorial surface, confident typography, and strong operational clarity. The three downloaded UI references informed the spacing, product-led composition, restrained surfaces, card geometry, and compact navigation. The design is original to tradR.; it does not copy their layouts or brand identity.

## Visual tokens

| Token | Value | Use |
|---|---|---|
| Campus navy | `#102A43` | Brand anchor, primary text, navigation, strong panels |
| tradR. lime | `#C8F169` | Primary actions, active markers, important status accents |
| Warm paper | `#F7F8F4` | Main page background |
| Ink | `#172B3A` | Body text |
| Muted slate | `#697A85` | Secondary labels and helper text |
| Soft border | `#DCE4DB` | Dividers, outlines and card borders |
| Soft surface | `#EDF2E7` | Quiet status and secondary surfaces |

- Display / headings: **Manrope**, bold or semibold.
- Interface / body: **DM Sans**, regular or medium.
- Use an 8 px spacing rhythm, 20 px mobile gutters, 12–16 px card radii, 44–48 px action heights, and safe-area-aware mobile navigation.
- Keep lime deliberate. It is an action and state colour, not a background for every component.
- Real listing images should replace the neutral illustrative placeholders in the mockups. Product cards should use the actual listing image URLs and existing shop imagery.

## Screen inventory (31 frames)

### Buyer marketplace (10)
1. Mobile Explore / home
2. Mobile search and categories
3. Mobile product detail
4. Mobile cart and checkout
5. Mobile orders, tracking and handover
6. Desktop marketplace Explore
7. Sign in and account creation
8. Public shop storefront
9. Saved items and account
10. Order chat

### Seller studio (7)
11. My Shop overview
12. Listing management
13. Order acceptance and seller-controlled delivery choice
14. Earnings and withdrawals
15. Desktop Seller Studio
16. Create / edit listing
17. Payout details setup

### Errand agent app (5)
18. Agent application
19. Agent dashboard and deliveries
20. Delivery task and manual handover
21. Agent earnings and withdrawals
22. Application status

### Admin console (8)
23. Desktop operations overview
24. Agent applications and verification
25. Delivery operations
26. Finance and withdrawal queue
27. Mobile admin quick view
28. Bank-transfer confirmation and mark-paid modal
29. Orders and listing moderation
30. Support inbox and case detail

### Shared system (1)
31. Visual language, tokens and reusable components

## Existing application implementation map

| Design area | Existing implementation surface |
|---|---|
| Buyer app shell, Explore, account, shop and listing views | `src/App.tsx` |
| Cart and secure checkout | `src/CartCheckout.tsx` |
| Buyer order history, tracking and handover | `src/BuyerOrders.tsx` |
| Buyer / seller order chat | `src/OrderInbox.tsx` |
| Seller order queue and acceptance | `src/SellerOrders.tsx` |
| Seller earnings and withdrawal history | `src/SellerWithdrawals.tsx` |
| Seller bank details | `src/SellerPaymentDetails.tsx` |
| Seller workspace and listing editor | `src/App.tsx` seller dashboard and listing modal |
| Errand application, agent operations, earnings and withdrawals | `src/DeliveryAgentPortal.tsx` |
| Admin overview, agent applications, delivery queue and finance | `src/AdminPanel.tsx` |
| PWA install and update surfaces | `src/InstallGuide.tsx`, `src/PWAUpdatePrompt.tsx`, `src/pwaRegistration.ts` |
| Shared responsive styling and design tokens | `src/styles.css` |

## Functional rules the visual implementation must preserve

1. The seller alone chooses self-delivery or tradR. Errand when accepting the order. Never put this choice in the buyer cart or checkout.
2. Delivery handover is verified in person by confirming each other's name and the order number. Do not reintroduce delivery codes, code fields, code notifications, or code validation.
3. The buyer checkout remains one-shop-per-checkout until multi-shop checkout is deliberately implemented. Do not make the design imply a feature that the backend does not support.
4. Preserve the existing seller-funded Errand delivery fee and the current order / payment rules.
5. Seller and Errand agent earnings remain separate. Each has its own balance, pending withdrawals, withdrawal history and bank details.
6. Admin payouts remain manual and auditable. Show recipient, account details, amount, required transfer reference, and a clear confirmation before marking paid. Never imply an automatic bank transfer.
7. Existing sellers, shops, listings, IDs, images, order records and approval states must be preserved. A UI makeover must not require relisting or a destructive database reset.
8. Keep the three app identities consistent: tradR. buyer marketplace, Seller Studio inside My Shop, Errand agent app, and the admin operations console.
9. Retain the current brand colours and original logo assets. Only typography, layout, spacing, component styling and navigation presentation are being redesigned.
10. The UI should be responsive, touch-friendly and legible on the Redmi A5 class of Android devices, with desktop layouts for the marketplace, seller studio and admin console.

## Implementation sequence

1. Establish shared tokens, typography, buttons, cards, fields, chips, status badges and responsive navigation in `src/styles.css`.
2. Rebuild the buyer shell and Explore / product surfaces in `src/App.tsx`, then align `CartCheckout.tsx`, `BuyerOrders.tsx` and `OrderInbox.tsx` to the same components.
3. Rework the Seller Studio shell and its overview, listings, order acceptance, payment details and withdrawals while retaining existing component logic and RPC calls.
4. Rework `DeliveryAgentPortal.tsx` as a mobile-first agent workspace. Keep application, delivery, handover and earnings flows functional.
5. Rebuild `AdminPanel.tsx` with a responsive desktop sidebar, compact mobile navigation, review queues, delivery operations and the transfer confirmation modal.
6. Test all flows at 390 px mobile width and 1440 px desktop width. Run `npm run typecheck`, `npm run build`, and functional regression tests after each stage.

## FigCraft deliverables

- `tradR-ecosystem-redesign.figcraft` — editable FigCraft design file.
- `tradR-ecosystem-redesign.json` — initial 18-screen command script.
- `tradR-ecosystem-extension.json` — four additional screens (desktop buyer, desktop seller, payout confirmation, design system).
- `tradR-ecosystem-flows.json` — nine additional buyer, seller, Errand and admin flow screens.
- `create_tradr_ecosystem.py` and `extend_tradr_ecosystem.py` — reproducible design generators.
- `tradR-ecosystem-exports/` — exported PNGs for each frame plus overview/contact sheets.


## Mobile admin expansion (December 2026)

Eight mobile admin screens now extend the original workspace: operations overview, active listings, shop approvals, safety reports, order support, delivery operations, withdrawals and payouts, and notification schedule. Exports use the `ADMIN MOBILE` prefix. The editable design file remains `tradR-ecosystem-redesign.figcraft`.

Implementation adds a dedicated overview tab and dynamic section titles to `src/AdminPanel.tsx`, plus mobile-specific navigation, overview cards, spacing, touch targets, safe-area handling and responsive content styling in `src/styles.css`. Existing admin data loading, Supabase queries, review actions, payout records and support audit behaviour remain the source of truth.

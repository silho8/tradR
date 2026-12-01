# FigCraft design workspace

Open `tradR-ecosystem-redesign.figcraft` in FigCraft for the editable **39-frame tradR. ecosystem redesign**.

Start with `TRADR-ECOSYSTEM-REDESIGN.md` for the visual direction, 31-screen inventory, component mapping and implementation plan. Individual PNG exports and contact sheets are in `tradR-ecosystem-exports/`.

The redesign is a visual blueprint only. It does not change application source code, Supabase data, routes, RPCs, or existing business logic.

## Mobile admin expansion

The editable FigCraft file now includes eight dedicated 390 × 844 mobile admin screens: operations overview, active listings, shop approvals, safety reports, order support, delivery operations, withdrawals and payouts, and notification schedule. Matching PNG exports are in `tradR-ecosystem-exports/` with the `ADMIN MOBILE` prefix.

The mobile admin UI is implemented in `src/AdminPanel.tsx` and `src/styles.css`. It adds a real operations overview tab, dynamic page headings, compact horizontal section navigation, mobile-first cards and touch-sized actions while retaining the existing Supabase calls and audit behaviour.

# 49 — Core Website & Frontend Acceptance Report

**Scope:** All public, customer, Admin Control Room (`/control-room`), and Trek Lead Portal (`/trek-lead`) routes, responsive layout, lifecycle/cleanup, accessibility, and browser verification.
**Final Status:** **`COMPLETE` (local)** *(live Vercel Preview check pending owner deploy approval)*.

## Files Changed in Final Sprint
- `src/trekLead/TrekLeadPortal.jsx`: added 5-attempt client lockout cooldown (`60s`) + non-enumerating sign-in error message; UUID-safe evidence upload path; deduped initial `loadPlanDetails` fetch.
- `src/admin/modules/GroupUpdatesView.jsx` & `src/admin/modules/TrekLeadParticipantSheetPanel.jsx`: added pre-read 5 MB spreadsheet size guard before `file.arrayBuffer()`.
- `src/components/Footer.jsx`: added unique sequence suffix to Realtime `social_links` channel topic to prevent StrictMode collisions.
- *(Prior Phase 2/itinerary edits preserved: `TrekItineraryPage.jsx`, `AppRouter.jsx`, 11 modal-caller cleanups, `TrendingSeasonalTreks.jsx`, `HomepageSections.jsx`, `AdminRouter.jsx` 6s health timeout, `ThemeStudioView.jsx` `noopener,noreferrer`, `CatalogueImportView.jsx` 5 MB CSV cap, `CloudAndBackupView.jsx` v2 envelope + pagination.)*

## Route Inventory & Verification Evidence
- **Public routes (`38` routes in `AppRouter.jsx`):** `/`, `/search`, `/experiences`, **`/experiences/:slug` (25 static treks)**, `/destinations`, `/destinations/:placeId`, 4 state tourism sets (`/tamil-nadu`, `/kerala`, `/maharashtra`, `/andhra-pradesh` × 4 routes each = `16`), `/packages`, `/homestays`, `/pricing`, `/gallery`, `/faq`, `/explore`, `/offers`, `/new-year-gokarna-2027`, `/verify-certificate`, `/about`, `/contact`, `/wishlist`, `/privacy-policy`, `/terms-and-conditions`, `/cancellation-refund-policy`, `/booking-policy`, `/cookie-policy`, `/data-protection`, `/subprocessors`, `/unsubscribe`, `/review`, `/login`, `/register`, `*`.
- **Protected customer routes (`3`):** `/profile`, `/my-bookings`, `/account/privacy`.
- **Portals (`2` lazy bundles):** `/control-room` (`AdminRouter`, `109.58 kB` / `33.15 kB` gzip, 43 lazy admin views), `/trek-lead` (`TrekLeadPortal`, `41.69 kB` / `10.34 kB` gzip).
- **Browser evidence:** Chrome E2E `10/10` (`25/25` trek URLs, `0` dialogs, `0` `CampaignPopup`, `0` `pageerror`s, `cols=4` on `/experiences`), Chrome multi-device perf `12/12` (`1440×900`, `768×1024`, `375×812`, `0` overflow, `CLS 0.0000–0.0006`, `0` Prod API hits).
- **Outstanding dependencies:** Live Vercel Preview verification (confirm `VITE_APP_ENV=staging` & `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`), CDN offload for `164.39 MB` `public/` media (deferred infra phase).

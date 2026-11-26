# Architecture and Implementation Plan

**Status:** PROPOSED. Waiting for approval of the technical approach (§1). No implementation has started.
**Depends on:** [01-repository-assessment.md](01-repository-assessment.md)

---

## 1. Key decisions

Items marked **⚑** need owner approval. Everything else is a recommended default that can be overridden.

| # | Decision | Recommendation | Why |
|---|---|---|---|
| D1 | Frontend stack | **Keep React 18 + Vite + Tailwind + Supabase.** Add React Router (lazy routes) and build-time **prerendering** of public pages for SEO. No migration to Next.js. | The current stack works and builds, and the brief says to preserve it unless inspection proves otherwise. Prerendering covers the SEO gap, which is the only real argument for SSR. |
| D2 | Backend shape | **Postgres is the source of truth.** Public reads go through RLS-protected tables and views. Every trusted transaction (quote, hold seats, apply coupon, confirm) is a **Postgres function**, so it gets atomic locking and constraints. **Supabase Edge Functions** handle anything that needs a secret (payment orders, webhooks, refunds, email). | Capacity and coupon rules must be transaction-safe, and Postgres row locks and CHECK constraints give that for free. Edge Functions keep gateway secrets off the browser. |
| D3 | API surface | Stable **`/api/v1/*`** URLs on the site domain, implemented as Vercel rewrites to Supabase REST/RPC/Edge Functions. A single typed client lives in `src/api/v1/`. Contracts are **zod** schemas in `src/contracts/` and are used by both the client and the tests. | Gives the versioned, documented API the brief asks for without running a second backend. |
| D4 ⚑ | Payment gateway | **Razorpay** (INR, UPI, cards, netbanking; test mode for development). Uses order + signature verification + webhooks. | The market standard for Indian adventure operators. Needs a merchant account owned by the business. |
| D5 ⚑ | Customer sign-in | **Email OTP / magic link + Google sign-in** (Supabase Auth, free). Phone OTP is deferred. | Phone OTP in India needs an SMS provider with DLT template registration, which brings cost and lead time. |
| D6 | Maps | **MapLibre GL / Leaflet with OpenStreetMap-based tiles.** Routes stored as GeoJSON LineStrings plus elevation samples. **PostGIS** handles geospatial search. | No per-load fees and no key in the browser for basic tiles. PostGIS is built into Supabase. |
| D7 ⚑ | Existing `bookings` table | **Rename** it to `booking_enquiries` (all rows and policies preserved) and update the two components that use it **in the same release**. The name `bookings` is then free for transactional bookings. | Keeping two "booking" concepts in one table would mix unpaid WhatsApp leads with paid reservations. Renaming deletes no data. |
| D8 ⚑ | Dev/test database | Create a **second Supabase project ("staging")** for migrations and integration tests, because Docker is not installed here. Use the Supabase CLI via `npx` for migrations. | Never test migrations against production. |
| D9 ⚑ | Email provider | **Resend** (or SMTP) for confirmations, vouchers and invoices. WhatsApp Business API comes later. | Low setup. Called from Edge Functions only. |
| D10 | Dependency majors | Patch upgrades now. React 19, Vite 8 and Tailwind 4 are a **separate stage after feature completion**. | Keeps feature regressions and upgrade regressions apart. |
| D11 | Language | Keep JS. Add **JSDoc types and zod** at module boundaries. Convert to TypeScript only if the team asks. | Avoids a big-bang rewrite. Contracts give most of the safety. |
| D12 ⚑ | Repo hygiene | Make the nested repo the only working copy. Archive or delete the outer duplicate and the empty `E:\AT WEBSITE\.git` **only after approval**. Reset local `main` to `origin/main`. Tag `baseline-2026-11-26` before Phase 3. | Two copies will drift. |

## 2. Target architecture

```
┌──────────────────────────── Browser (React SPA, prerendered public routes) ────────────────────────────┐
│  modules/design_team   modules/tracking_maps   modules/booking_payments   modules/offers_promotions   │
│  modules/content_destinations   modules/operations_admin   modules/security_analytics                 │
│                     │  all calls go through ▼  (no module talks to Supabase directly)                  │
│               src/api/v1/*  ── typed client, validates requests/responses with src/contracts (zod)     │
└───────────────────────────────────────────────┬────────────────────────────────────────────────────────┘
                                                │  https://<site>/api/v1/...   (Vercel rewrite)
                ┌───────────────────────────────┼───────────────────────────────────┐
                ▼                               ▼                                   ▼
     Supabase PostgREST (reads)      Postgres RPC  schema `api`            Supabase Edge Functions
     tables/views + RLS              quote_booking, hold_booking,          payments-create-order
     destinations, experiences,      validate_coupon, search_…,            payments-webhook (Razorpay)
     schedules, reviews …            cancel_booking … (SECURITY DEFINER,   refunds, notifications-dispatch
                                     validated, row-locked)                (hold gateway & email secrets)
                └───────────────────────────────┬───────────────────────────────────┘
                                                ▼
                     PostgreSQL + PostGIS (single central model, RLS everywhere)
                     domain_events (outbox) ──► notifications-dispatch ──► email / in-app
                                                ▲
                                     Razorpay ──┘ (verified webhooks only)
```

**Rules that make the workstreams one system, not five apps:**
1. One database and one auth system. Roles are checked with `has_role()` inside RLS and RPCs.
2. Modules depend only on **contracts** (`src/contracts/*`) and the **API client**, never on another module's internals.
3. Stable identifiers everywhere: `experience_id`, `destination_id`, `schedule_id`, `booking_id`, `user_id` (all UUIDs). Slugs exist for URLs only.
4. Cross-module side effects (booking confirmed → email, analytics, coupon redemption) go through **`domain_events`**, written in the same transaction as the state change (the transactional outbox pattern).
5. Every write path has a **contract test**: the zod schema is validated against real RPC/Edge responses on staging.

### Folder layout (additive; existing components move gradually)
```
src/
  app/            router, layouts, providers, error boundaries
  api/v1/         client + one file per resource (destinations.js, bookings.js …)
  contracts/      zod schemas + enums + error codes (shared by client & tests)
  design/         tokens, primitives (Button, Field, Card, Sheet, Tabs, Skeleton…)
  modules/
    design_team/  search panel, home sections, layouts
    content_destinations/ destination & experience pages, guides
    tracking_maps/ RouteMap, ElevationProfile, MeetingPoint, geolocation
    booking_payments/ date/traveller pickers, checkout, confirmation, history
    offers_promotions/ coupon field, offers page
    operations_admin/ admin screens (current src/admin migrates here)
    security_analytics/ analytics wrapper, error reporting, consent
  legacy/         current components until replaced (kept working)
supabase/
  migrations/     timestamped, sequential, applied by CLI (replaces paste-in SQL)
  functions/      edge functions
  tests/          pgTAP tests (RLS, capacity, coupons)
  seed/           demo seed data (clearly flagged as demo)
docs/             assessment, plan, api/v1/*.md, workstreams/*.md, research/*.md
```

## 3. Workstreams

| Chart | Tag | Owns (code) | Owns (data) | Consumes |
|---|---|---|---|---|
| 01 | `DESIGN_TEAM` | `design/`, `app/`, `modules/design_team` | n/a | every contract |
| 02 | `DATABASE` | `supabase/migrations`, `supabase/tests`, `api` schema | all tables, RLS, RPC | n/a |
| 03 | `TRACKING_MAPS` | `modules/tracking_maps` | `trek_routes`, `route_points`, `pois`, `meeting_points` | experiences, schedules |
| 04 | `BOOKING_PAYMENTS` | `modules/booking_payments`, payment edge functions | bookings, booking_items, payments, payment_events, refunds | schedules, coupons (quote) |
| 05 | `OFFERS_PROMOTIONS` | `modules/offers_promotions` | coupons, promotions, coupon_redemptions | experiences, bookings |
| 06 | `CONTENT_DESTINATIONS` | `modules/content_destinations` | locations, experiences, media, guides, itineraries | maps |
| 07 | `OPERATIONS_ADMIN` | `modules/operations_admin` | operators, guides, schedules, support_tickets | all |
| 08 | `SECURITY_ANALYTICS` | `modules/security_analytics` | roles, audit_logs, analytics events | all |

Each tag gets `docs/workstreams/<TAG>.md` with: status, owner, dependencies, outstanding tasks, APIs, DB dependencies, test status, known issues, last update, and completion criteria. The same fields live in a `workstreams` table that feeds the admin workstream view (§9). The table is updated as phases close, and CI writes the test status.

## 4. Shared contracts

- **Money:** integer **paise** (`bigint`) in every new table and API. Currency `INR` by default, ISO 4217. Never floats.
- **Time:** `timestamptz` in UTC. Departure dates are `date` plus a `timezone` on the destination (`Asia/Kolkata` by default).
- **Enums (Postgres enums mirrored in zod):**
  - `difficulty_level`: `EASY | EASY_MODERATE | MODERATE | MODERATE_HARD | DIFFICULT | EXPERT`
  - `booking_status`: `PENDING_PAYMENT | CONFIRMED | FAILED | EXPIRED | CANCELLED | REFUNDED | PARTIALLY_REFUNDED`. `EXPIRED` is added to the brief's list so a lapsed seat hold is never confused with a failed payment.
  - `payment_status`: `CREATED | AUTHORIZED | CAPTURED | FAILED | REFUNDED | PARTIALLY_REFUNDED`
  - `verification_status`: `UNVERIFIED | NEEDS_REVIEW | VERIFIED`, on every factual field group.
- **Error envelope** (all endpoints):
  ```json
  { "error": { "code": "SCHEDULE_FULL", "message": "Only 2 seats left", "details": { "seats_left": 2 }, "request_id": "…" } }
  ```
  The error codes form a closed list in `src/contracts/errors.js`: `VALIDATION_FAILED`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `SCHEDULE_FULL`, `SCHEDULE_CLOSED`, `HOLD_EXPIRED`, `COUPON_INVALID`, `COUPON_EXPIRED`, `COUPON_LIMIT_REACHED`, `AMOUNT_MISMATCH`, `IDEMPOTENCY_CONFLICT`, `RATE_LIMITED`, `INTERNAL`.
- **Idempotency:** every mutating call accepts an `Idempotency-Key` (a UUID per user attempt). The server stores the key, a request hash and the response, and replays the response on retry. The same key with a different body returns `IDEMPOTENCY_CONFLICT`.
- **Events** (`domain_events`): `booking.held`, `booking.confirmed`, `booking.expired`, `booking.cancelled`, `payment.captured`, `payment.failed`, `refund.processed`, `coupon.redeemed`, `review.submitted`.

## 5. Data model

### 5.1 Entities (normalized, FK-constrained, indexed)
**Identity and access:** `auth.users` (users) · `profiles` (*the brief's `user_profiles`*: the existing table is kept and extended with name, phone, emergency contact and preferences) · `roles` · `user_roles` · `audit_logs`.

**Geography** (cascading, all DB-managed): `countries` → `states` (`kind`: state / union_territory / region / province) → `districts` (`kind`: district / city / area; optional for international) → `destinations` (point geometry, `locality`, `timezone`) → `attractions`.
Example: India → Karnataka → Chikkamagaluru → Mullayanagiri → *Mullayanagiri Sunrise Trek*.
International uses Country → Region (`states`) → City (`districts.kind = city`) → Destination.

**Catalogue:** `experience_categories` (hierarchical, replaces `trip_categories` with data migrated) · `experiences` (slug, category, destination, operator, difficulty, fitness, age limits, group min/max, includes/excludes, packing, permits, safety, cancellation policy, `verification_status` per field group) · `experience_media` · `itineraries` (day rows) · `trek_routes` (LineString, distance_m, elevation_gain_m, max_altitude_m, start/end points, plus `route_points` for the elevation profile) · `guides` · `operators` · `accommodation`.

**Inventory:** `schedules` (one departure: experience_id, start/end, `capacity`, `seats_confirmed`, `seats_held`, price override, status, **`CHECK (seats_confirmed + seats_held <= capacity)`**) · `availability` (a view over schedules, so there's no duplicate state to drift).

**Commerce:** `bookings` · `booking_items` (per traveller with price lines) · `booking_travellers` · `payments` · `payment_events` (raw verified webhooks, `UNIQUE (gateway, event_id)`; this is the ledger) · `refunds` · `idempotency_keys`.

**Offers:** `coupons` (every field in the brief) · `coupon_targets` (category / destination / experience scope) · `promotions` · `coupon_redemptions` (`UNIQUE (coupon_id, booking_id)`).

**Engagement:** `reviews` (only for users with a `CONFIRMED` booking whose departure is in the past, hence "verified") · `wishlists` · `recently_viewed` · `notifications` · `support_tickets` · `newsletter_subscribers` · `guides_articles` (travel guides).

**Ops/meta:** `domain_events` · `workstreams` · `workstream_items`.

### 5.2 Roles (RBAC)
`customer`, `content_editor`, `operations`, `finance`, `support`, `operator_partner` (scoped to its own operator's experiences and schedules), `guide` (read-only on assigned departures), `admin`. `is_admin()` is kept as a wrapper so the existing policies keep working.

### 5.3 Migrating existing data (nothing is deleted)
| Existing | Becomes | How |
|---|---|---|
| `treks` (25 rows plus the static JSX content) | `experiences` + `itineraries` + `experience_media` | A one-time script backfills `experiences.slug = treks.id`. The static text from `FeaturedTreks.jsx` is imported. **All numeric facts (altitude, distance, duration) are imported as `NEEDS_REVIEW`** because they were never verified. `treks` is kept, and later becomes a read-only compatibility view. |
| `batches` | `schedules` | Backfilled with `capacity = NULL → NEEDS_REVIEW`. Admin must set capacity before a schedule can take paid bookings. |
| `bookings` (enquiries) | `booking_enquiries` | Renamed (D7). The WhatsApp flow keeps working as a "Request a callback" option. |
| `trip_categories` | `experience_categories` | Copied. The old table stays until the UI is switched over. |
| `profiles` | `profiles` (extended) | Columns added only. |

Migrations become timestamped files under `supabase/migrations/`. The first one is a **baseline** that matches today's production schema exactly (generated with `supabase db dump`), so history starts from the real state.

## 6. API v1 catalogue

Full per-endpoint documentation goes in `docs/api/v1/<resource>.md` during Phase 4: purpose, method, auth, request and response schemas, validation, errors, permissions and rate limits. Summary:

| Endpoint | Method | Auth | Implementation | Notes |
|---|---|---|---|---|
| `/api/v1/categories` | GET | public | view | |
| `/api/v1/destinations` | GET | public | view + filters `country_id, state_id, district_id, q` | powers the cascading selectors |
| `/api/v1/destinations/{id}` | GET | public | view | includes attractions and experiences |
| `/api/v1/search` | POST | public | RPC `api.search_experiences` | category-aware filters, full-text and PostGIS radius search; rate-limited |
| `/api/v1/experiences` · `/{slug}` | GET | public | view | only `VERIFIED` facts are shown as fact. Unverified ones are labelled "to be confirmed" |
| `/api/v1/schedules?experience_id=` | GET | public | view | |
| `/api/v1/availability/{schedule_id}` | GET | public | view | seats left, never raw counts of other users |
| `/api/v1/maps/experiences/{id}` | GET | public | view | GeoJSON route, POIs, meeting point, elevation profile |
| `/api/v1/coupons/validate` | POST | user | RPC `api.quote_booking` | returns the server-computed discount only |
| `/api/v1/bookings/quote` | POST | user | RPC `api.quote_booking` | full price breakdown, no side effects |
| `/api/v1/bookings` | POST | user + Idempotency-Key | RPC `api.hold_booking` | locks the schedule row, reserves seats for 15 min, returns `booking_id` |
| `/api/v1/bookings` · `/{id}` | GET | owner / staff | table + RLS | history, voucher data |
| `/api/v1/bookings/{id}/cancel` | POST | owner / staff | RPC + refund edge fn | policy-based refund amount |
| `/api/v1/payments/orders` | POST | owner + Idempotency-Key | Edge Function | creates the Razorpay order for the **server-side amount** |
| `/api/v1/payments/webhook` | POST | Razorpay HMAC | Edge Function | the only path to `CONFIRMED` |
| `/api/v1/payments/verify` | POST | owner | Edge Function | verifies the checkout signature and only *speeds up* the UI; it is not authoritative |
| `/api/v1/refunds` | POST | finance / admin | Edge Function | |
| `/api/v1/reviews` | GET / POST | public / verified traveller | table + RLS | |
| `/api/v1/notifications` | GET / PATCH | user | table + RLS | |
| `/api/v1/admin/*` | various | role-scoped | RPC + RLS | every mutation writes `audit_logs` |

## 7. Booking and payment flow

```
Search → Experience → pick Schedule → Travellers → quote_booking (price + coupon, server) →
hold_booking ──[SELECT … FOR UPDATE on schedule; seats_held += n; CHECK constraint guards capacity]──►
  booking PENDING_PAYMENT (hold_expires_at = now()+15m) →
payments-create-order (amount read from DB, not client) → Razorpay Checkout →
Razorpay webhook (HMAC verified, event stored once) → api.confirm_payment():
   amount == booking.total ?  seats_held -= n, seats_confirmed += n, booking CONFIRMED,
                              coupon_redemption inserted, domain_event booking.confirmed
   else → AMOUNT_MISMATCH, flagged for finance
→ notifications-dispatch → email voucher + invoice → UI polls/realtime → confirmation page
```

Edge cases handled explicitly:
- **Hold expires before payment.** A scheduled job (`pg_cron`, every minute) releases seats and marks the booking `EXPIRED`. If a capture arrives *after* expiry: confirm the booking if seats are still free, otherwise auto-refund and raise an ops alert.
- **Duplicate webhooks** are absorbed by `UNIQUE (gateway, event_id)`.
- **Double-click or retry** returns the same booking via the `Idempotency-Key`.
- **The frontend success screen never confirms anything.** It shows "Payment received, confirming…" until the server status flips.
- **Cancellation:** the refund is computed from the experience's `cancellation_policy` tiers (days before departure). Partial refunds give `PARTIALLY_REFUNDED`.

## 8. Offers engine (server-only)

Coupon fields match the brief exactly: code (case-insensitive, unique), description, `discount_type` (`PERCENT | FLAT`), value, max discount, min booking amount, valid_from / valid_to, scope (category / destination / experience via `coupon_targets`), eligible groups (`ALL | FIRST_BOOKING | REFERRAL | PARTNER | SEGMENT`), total limit, per-user limit, active flag.
`quote_booking` evaluates the coupon. `confirm_payment` **re-checks the limits under a row lock** on the coupon before inserting the redemption, so two concurrent checkouts can't both use the last redemption. The client only ever *displays* the server number.

## 9. Admin dashboard

The existing admin is preserved and extended inside `modules/operations_admin`. It gains: KPIs (bookings, upcoming departures, revenue, payment status, coupon performance), destination and experience management with a **verification queue** for `NEEDS_REVIEW` facts, schedules and capacity, guides and operators, customers, reviews moderation, support tickets, staff roles, the audit log, and **Workstreams**: one view per tag with every field from §3. Each screen is gated by `has_role()` on the server, not just hidden in the UI.

## 10. Maps and tracking

- Route maps render only **admin-verified** geometry. Unverified routes show only the destination pin and the note "Route map coming soon".
- Elevation profiles come from stored `route_points` (distance and elevation). Where no data exists, nothing is shown; values are never interpolated or invented.
- Distance comes from the stored geometry (PostGIS `ST_Length` on geography).
- **Live location is opt-in only.** It uses the browser Geolocation API after an explicit user action, is used for "share my location with trek leader / emergency", and needs `Permissions-Policy` updated to `geolocation=(self)`. Continuous tracking is **not** claimed. It would need a background-capable app and a tracking service that are out of scope for the web build.
- **Low-connectivity safety:** a downloadable/printable trek sheet (itinerary, meeting point coordinates, emergency contacts, nearest hospital/police where verified) and an "offline essentials" page cached by a small service worker.

## 11. Design direction

The existing logo is reconciled with the brief's proposed palette. The logo uses **sunset orange**, deep navy-charcoal, slate grey, and a teal accent.

| Token | Value | Role |
|---|---|---|
| `forest-900` | `#14251E` (brief) | primary dark surface |
| `charcoal-900` | `#18201D` (brief) | text on light, deep UI |
| `mountain-600` | `#315B43` (brief) | secondary actions, success, nature accents |
| `ember-500` | `#D2772E` (**kept from the current brand and logo**) | primary CTA ("Search Adventures", "Book") |
| `sky-500` | `#279CC5` (brief) | links, focus rings, map accents (used sparingly) |
| `sand-100` | `#F1E9D8` (brief) | warm light surfaces |
| `mist-50` | `#F7F8F5` (brief) | page background (light sections) |

All pairs are checked to WCAG AA contrast before they are adopted.

**Type:** keep Fraunces (editorial display) and Manrope (UI).

**Layout:** the homepage keeps its cinematic hero but leads with the search panel. The category bar shows exactly **TREKKING · ACTIVITIES · SIGHTSEEING · HOMESTAYS · EXPLORE · INTERNATIONAL**, each with its own field set (for example, Homestays shows check-in, check-out, guests and stay type, and hides difficulty). The custom cursor and heavy smooth-scroll become progressive enhancements, disabled for `prefers-reduced-motion` and on touch devices.

**Routes:** `/`, `/explore`, `/destinations/:country/:state?/:district?/:destination?`, `/experiences/:slug`, `/search`, `/offers`, `/about`, `/contact`, `/wishlist`, `/login`, `/account/*`, `/checkout/:bookingId`, `/bookings/:id`, `/guides/:slug`, `/control-room/*` (lazy, noindex).

## 12. Quality strategy

| Layer | Tool | Covers |
|---|---|---|
| Unit / component | Vitest + Testing Library | contracts, price display, field configs per category, cascading selectors |
| Database | pgTAP (`supabase test db` on staging) | RLS per role, capacity under concurrency, coupon limits, status transitions |
| Edge functions | Deno test | webhook signature verification, idempotency, amount checks |
| Contract | Vitest against staging | every `/api/v1` response parses with its zod schema |
| End to end | Playwright (desktop + mobile viewports) | search → detail → checkout → Razorpay **test mode** → confirmation |
| Static | ESLint, Prettier, `npm audit`, Lighthouse CI (performance, a11y, SEO budgets) | |
| CI | GitHub Actions | lint, unit, build on every PR; contract and e2e on main against staging |

## 13. Implementation plan

Each stage is small and testable. It ends with the phase report the brief requires (§16 format) and leaves `main` buildable. Order matters: data and security foundations come before the UI that depends on them.

| Phase | Stages | Exit criteria (evidence required) |
|---|---|---|
| **1 Audit** | ✅ Done (this report) | Assessment doc |
| **2 Requirements and research** | 2.1 Firecrawl research (Montura, operators, MakeMyTrip patterns, Karnataka Forest Dept / Aranya Vihaara permit sources, Razorpay, MapLibre, WCAG docs) → `docs/research/*.md` with URL, observation, adaptable pattern, do-not-copy, reliability. 2.2 Functional requirements and user stories per workstream. | Research log contains only pages actually fetched. Requirements signed off. |
| **3 Foundations** | 3.1 Repo hygiene (D12), baseline tag, ESLint/Prettier/Vitest/CI. 3.2 Patch upgrades, Lenis rename. 3.3 Router with the current homepage moved under `/` unchanged; admin lazy-loaded. 3.4 Design tokens and primitives (Button, Field, Select, Tabs, Card, Sheet, Skeleton, EmptyState, ErrorState). 3.5 Media pipeline: transcode and resize `public/` assets, move them to Storage/CDN. | Site looks and behaves the same, bundle is smaller, tests run in CI. |
| **4 Database and security** | 4.1 Staging project and baseline migration. 4.2 Fix S1/S2. 4.3 RBAC. 4.4 Geography, catalogue, inventory, commerce and offers tables with RLS. 4.5 `api` RPCs. 4.6 pgTAP suite. 4.7 `docs/api/v1/*`. | All pgTAP tests pass on staging, including the concurrency test for overbooking. |
| **5 Destinations and experiences** | 5.1 Migrate the 25 treks (facts flagged `NEEDS_REVIEW`). 5.2 Seed the demo geography (8 states, 7 Karnataka districts), flagged as demo. 5.3 Destination and experience pages, cascading selectors, real `/search` results with filters, loading/empty/error states. 5.4 Admin catalogue editor and verification queue. | A trek added in admin appears publicly. Selectors cascade from the DB. |
| **6 Maps** | 6.1 Route schema and admin GeoJSON/GPX upload. 6.2 RouteMap, POIs, meeting point, difficulty indicator. 6.3 Elevation profile. 6.4 Opt-in location share and offline trek sheet. | Maps render only for verified routes. Distance is computed from geometry. |
| **7 Booking and payments** | 7.1 Schedules with capacity in admin. 7.2 Quote, hold and expiry job. 7.3 Razorpay order, webhook and confirm (test mode). 7.4 Checkout UI, confirmation, booking history, voucher and invoice PDF. 7.5 Cancellation and refunds. 7.6 Email notifications. | E2E passes in Razorpay test mode. Duplicate webhook, expired hold and amount-mismatch tests pass. |
| **8 Offers** | 8.1 Coupons and promotions admin. 8.2 Coupon field in checkout. 8.3 Offers page, first-booking and referral rules. 8.4 Redemption analytics. | Concurrent last-redemption test passes. The client never computes a discount. |
| **9 Admin and partners** | KPIs, operators/guides, customers, reviews moderation, support tickets, staff roles, audit log, workstream views. Operator partner portal scoped by RLS. | Every admin action is role-checked server-side and audited. |
| **10 Integration** | Full flow across the 5 primary workstreams, contract tests green, domain events wired to notifications and analytics. | The end-to-end example flow from the brief runs on staging. |
| **11 QA, security, performance** | Security review, RLS penetration tests per role, Lighthouse budgets, a11y audit (keyboard, screen reader), device matrix, poor-network testing. | Report with findings fixed or documented. |
| **12 Production readiness** | Prod migrations, Razorpay live keys (owner), monitoring/alerts, backups/PITR, runbooks, deferred-major upgrade plan. | Acceptance checklist (brief §15) is fully evidenced. |

The homepage sections the brief lists (trending, popular treks, weekend, international, homestays, activities, offers, recently viewed, reviews, guides, newsletter) are built in Phases 5–8 as their data becomes real. They are not mocked up ahead of time with fake content.

## 14. Risks and open questions

1. **Factual trek data.** No verified source of altitude, distance, permits or capacity exists in the repo. Someone at Anthariksha has to verify each trek in the admin queue, and nothing is shown as fact until then. Who owns this?
2. **Forest permits.** Several Karnataka treks (for example Kudremukh and Netravati) are permit-controlled through the state's online booking portal. Capacity and dates may be set externally, and the booking flow must not promise seats the operator can't secure.
3. **Supabase free tier.** The project pauses after inactivity (see SETUP.md). Paid bookings need the **Pro plan** (no pausing, daily backups, PITR add-on).
4. **Legal and tax.** GST invoicing, refund policy wording and Razorpay KYC are business tasks that sit outside the code.
5. **Scope.** "International" and "Homestays" need partner inventory. Until it exists, those tabs search what's in the DB and offer a planner enquiry fallback instead of empty pages.

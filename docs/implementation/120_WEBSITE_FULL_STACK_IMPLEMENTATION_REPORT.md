# 120 — Website Full-Stack Implementation & Hardening Report

**Date:** 2026-12-25 (IST)  
**Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Branch / HEAD:** `release/anthariksha-dec-2026` @ `9c5dda3350de68f2ec9eac688228a34c51873d4e`  
**Working Tree (post-implementation):** `197` entries (`96` modified tracked, `101` untracked; zero commits/pushes/merges/deploys executed)  
**Environments:** Staging `uygidabjpzbcmmgwnrku` · Production `nyeuhreixmpajemmhhwb` (neither modified; zero hosted SQL executed)

---

## 1. Root-Cause Bug Fixes Implemented

### 1.1 Review Approval & Public Visibility Flow (Priority Bug)
Multiple concrete defects prevented approved customer reviews from appearing publicly or explaining accurately why they remained hidden:

1. **Missing `not_public_reasons` & `trek_name` in `moderate_trek_review()` (SQL Step 104 regression):**
   - `104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql` omitted `not_public_reasons` and `trek_name` from its JSON return value, even though `describeModerationResult()` in `src/lib/reviewModeration.js` depends on them.
   - **Fix:** Authored Staging-only SQL `114_SKANDAGIRI_COMING_SOON_AND_REVIEW_APPROVAL_FIX.sql` restoring `not_public_reasons` (`not_approved`, `reviewer_permission_missing`, `written_permission_not_recorded`, `publish_permission_missing`, `unpublished`), `trek_id`, and `trek_name`, while preserving Step 98/104/110 security gates (`admin_mfa_satisfied()`, `reviews.*` RBAC, `deleted_at is not null` rejection, `source in ('customer', 'guest')` offline-permission refusal, `reason <= 500`, and `unchanged` idempotency).
2. **Same-tab-only public review cache invalidation:**
   - `invalidatePublicReviews()` in `src/lib/reviews.js` only notified an in-memory `Set()`. Approving/publishing in `/control-room` did not refresh open `/` (`Testimonials`) or `/experiences/:slug` (`TrekReviews`) tabs when Supabase Realtime was disconnected, delayed, or disabled.
   - **Fix:** Added cross-tab `BroadcastChannel('anth-reviews-sync')` (with `.unref?.()` for clean Node/SSR teardown) plus `localStorage` `storage` event fallback (`anth:reviews:updated_at`).
3. **Missing cache invalidation on photo & verification updates:**
   - `moderateReviewPhotos()` and `adminVerifyReviewStatus()` in `src/lib/reviews.js` did not invoke `invalidatePublicReviews()`.
   - **Fix:** Wired `invalidatePublicReviews()` into both functions; added `deleted` status entry to `MODERATION_LABELS`.
4. **Misleading admin status messaging & swallowed audit errors (`ReviewModerationView.jsx`):**
   - Unconsented `guest` reviews falsely instructed admins to click *"Record written permission"* (which SQL rejects). Missing `reviews.publish` permission was mislabelled as `unpublished`. `loadDeletedAudit()` swallowed fetch errors silently.
   - **Fix:** Added `canPublish` check, separated `customer`, `guest`, `editorial`, `publish_permission_missing`, and `unpublished` guidance accurately, and rendered a visible `role="alert"` error banner with **Retry** on the Deleted (Audit) tab.

### 1.2 Booking, Ledger & Operations Fixes
- **Synchronous duplicate-submission lock (`src/components/BookingModal.jsx`):** Added `inFlightRef = useRef(false)` alongside `submitBusy` so rapid double-clicks within the same React render tick cannot dispatch duplicate enquiries.
- **Unbookable trek checkout guard (`BookingModal.jsx` + `src/lib/bookingService.js`):** Blocked opening the booking modal or calling any enquiry RPC for `coming_soon`, `closed`, `bookable === false`, `bookingAllowed === false`, or `isOpen === false` treks.
- **Invoice tax ledger mismatch (`src/admin/modules/TicketCreationForm.jsx`):** Step 33 `admin_create_ticket` unconditionally applies configured `business_invoice_settings` tax when `tax_enabled && tax_rate_bps > 0`, whereas the UI defaulted `apply_configured_tax: false` — causing PDF/UI grand totals to disagree with the DB invoice. Aligned preview & PDF math to configured tax (`Applied automatically by ledger`) and preferred server-returned `data.tax_amount_paise` / `data.tax_rate_bps` / `data.tax_label`.
- **Silent receipt-email failure (`src/admin/modules/CollectionMonitoringView.jsx` & `src/admin/modules/TicketCreationForm.jsx`):** Replaced silent `.catch(() => {})` on receipt/confirmation email dispatch with warning toasts naming the failure.
- **SEC-O7 forged refund/cancellation email variables (`supabase/functions/admin-secure-ops/bookingOps.ts`):** Stopped reading `body.cancellation_status`, `body.refund_status`, `body.refund_amount_paise`, and `body.refund_reference` from the HTTP request; now loads the authoritative latest rows from `public.cancellations` and `public.refunds` scoped by `booking_id`.
- **Soft-deleted review filter in customer fallback (`src/lib/reviews.js`):** Filtered `moderation_status !== 'deleted' && !deleted_at` inside `fetchMyReviews()` fallback mode.
- **Offline/slow footer social links (`src/lib/useSocialLinks.js`):** Avoided double-fetching on non-schema network errors (`missingIconCol` check for `42703`/`PGRST204`/`icon_key`) and added a `1.8s` unreachable-backend fallback timer so Instagram, LinkedIn (`https://www.linkedin.com/company/anthariksha-trekkers/`), and Google Business appear reliably while still preserving empty published DB lists once loaded.

---

## 2. Confirmed Business Decisions Applied

| Decision | Status | Exact Implementation |
| --- | --- | --- |
| **Skandagiri → `Coming Soon` / booking & payment disabled** | Implemented (FE + Staging SQL `114_`) | `src/data/trekCatalog.js`: `availabilityStatus: 'coming_soon'`, `isOpen: false`, `bookable: false`, `bestSeason: 'Upcoming — Dates TBA'`. Guarded `BookingModal.jsx`, `bookingService.js`, and `TrekItineraryPage.jsx` (`Opening Soon` disabled button, zero `Book Now`). SQL `114_` updates `public.treks` (and `public.trek_pricing` if column exists) for `skandagiri` / `skandagiri-trek-bangalore`, adds `BEFORE INSERT OR UPDATE OF trek_id` trigger `trg_block_unbookable_trek_enquiries` on `public.booking_enquiries`, and updates `public.svc_payment_prepare_order` to return `ok: false, code: 'trek_not_bookable'`. |
| **Gokarna safety & verified contact** | Implemented | `src/data/trekCatalog.js`: preserved full 3-day itinerary; replaced `'Bonfires + cliff jumping at Half-Moon Beach'` with safe coastal advisory (no cliff-jumping encouragement). `src/data/destinationGuides.js`: tightened coastal advisory (`Stay back from cliff edges, avoid swimming in strong currents or after dark`). `src/data/seasonalCampaignCatalog.js`: replaced unverified `9187876375` with canonical verified contact `9902704361` (`tel:+919902704361`). Historical executed SQL `50_` left untouched. |
| **LinkedIn company URL normalization** | Implemented | Normalized `src/lib/socialLinks.js` and `src/config/complianceConfig.js` from `.../home/?viewAsMember=true` → `https://www.linkedin.com/company/anthariksha-trekkers/` and added it to `index.html` `TravelAgency.sameAs`. |
| **Manali price** | Preserved | Kept existing `₹18,999` static price (`pricingRules.js` untouched). |
| **Other unconfirmed prices** | Preserved | All unconfirmed static/DB prices left unchanged. |
| **"Kathmandu Without Transport: ₹2,999"** | **Flagged — NOT applied** | No `kathmandu` trek package exists in `src/data/trekCatalog.js` or `src/data/seasonalCampaignCatalog.js` (only `np-kathmandu` / `dst-kathmandu-valley` geography reference entries and a search placeholder). Preserved `kyatanamakki` (`₹3,299` static) without guessing whether `"Kathmandu"` meant `"Kyatanamakki"`. Awaiting explicit owner confirmation. |

---

## 3. Files Changed in This Sprint

**Frontend / Config / Data:**
- `src/lib/reviews.js`
- `src/lib/useSocialLinks.js`
- `src/admin/editors/ReviewModerationView.jsx`
- `src/data/trekCatalog.js`
- `src/data/destinationGuides.js`
- `src/data/seasonalCampaignCatalog.js`
- `src/lib/socialLinks.js`
- `src/config/complianceConfig.js`
- `index.html`
- `src/components/BookingModal.jsx`
- `src/lib/bookingService.js`
- `src/admin/modules/TicketCreationForm.jsx`
- `src/admin/modules/CollectionMonitoringView.jsx`
- `supabase/functions/admin-secure-ops/bookingOps.ts`

**Staging-only SQL Package (NOT auto-executed):**
- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/114_SKANDAGIRI_COMING_SOON_AND_REVIEW_APPROVAL_FIX.sql`
- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/114V_SKANDAGIRI_COMING_SOON_AND_REVIEW_VERIFICATION.sql`
- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/114R_SKANDAGIRI_COMING_SOON_AND_REVIEW_ROLLBACK.sql`

**Tests Updated / Added:**
- `scripts/test_phase_final_local.mjs` (new — 8/8 checks incl. `SEC-O7`, soft-delete fallback, email toast, Gokarna guide safety)
- `scripts/test_trending_gokarna_campaign.mjs` (updated `contactPhone` assertion `9187876375` → verified `9902704361`)
- `scripts/test_ny27_static_availability.mjs` (kept exact `explorePlaces.js` git diff check; replaced rigid `trekCatalog.js` diff check with explicit Skandagiri `coming_soon` + Gokarna safety assertions while preserving all NY27 static invariants)
- `scripts/test_seo_sprint_a.mjs` (updated A4 `sameAs` assertion to include verified public LinkedIn company URL)

**Scratch Verification Scripts (outside repo):**
- `scratch/pg-parser/parse_114.mjs` (PG 17.8 WASM SQL + PL/pgSQL syntax check)
- `scratch/pg-sim/sim_114_reviews_skandagiri.mjs` (PGlite PG17 full review approval lifecycle + Skandagiri lockdown + `114V` + `114R`)
- `scratch/pw-qa/e2e_routes_sweep.mjs` (16 core public + portal routes at `1280×800` & `375×812`, LinkedIn footer href, local `<img>` integrity, Gokarna NY27 verified phone)

*(Prior Phase 1, 2, 3A, 3B, and 4 changes — including SQL `112_`/`113_`, RBAC scoping across 20/20 admin files, `logger.js`, `quality_gate.mjs`, `FinanceOperationsPanels`, `SupportAndPermitsView`, Executive KPIs, and SEO 42 — remain intact in the working tree.)*

---

## 4. Verification Results (Exact Commands & Evidence)

| Suite / Command | Result | Key Details |
| --- | --- | --- |
| `node parse_114.mjs` (PG 17.8 WASM) | **PASS (3/3)** | `114_` (16 stmts, plpgsql), `114V_` (1 stmt), `114R_` (12 stmts, plpgsql) — `0` errors |
| `node sim_114_reviews_skandagiri.mjs` (PGlite PG17) | **PASS (5/5)** | Prod 7-marker abort (`rollback` verified zero changes), `114V` `5/5 ok: true`, full review lifecycle (submit → moderate w/o publish → publish → `get_public_trek_reviews` returns row → unconsented guest rejected for offline perm → unpublish hides → soft-deleted rejected → 1-click approve+publish w/ anonymous name mask), Skandagiri enquiry + payment blocked (`trek_not_bookable`) while Kudremukh works & historical enquiry update succeeds, `114R` drops trigger cleanly |
| `node scripts/test_phase_final_local.mjs` | **PASS (8/8)** | Cross-tab broadcast + `deleted` label + photo/verify refresh, moderation UI diagnostics, Skandagiri FE+SQL lock, Gokarna safety/phone, LinkedIn URL/`sameAs`, Kathmandu ambiguity untouched, Ticket tax + Collection/Ticket email errors, `SEC-O7` DB-backed refund email fields + `fetchMyReviews` soft-delete filter |
| `node scripts/test_trending_gokarna_campaign.mjs` | **PASS (9/9)** | Verified `9902704361` contact & all campaign invariants |
| `node scripts/test_reviews_routes_transport.mjs` | **PASS (12/12)** | Review invalidation, direct routes, 25/25 transport options |
| `node scripts/test_review_moderation.mjs` | **PASS (14 pass, 0 fail, 1 opt skip)** | Step 45/46 static & helper checks (`SKIP`: optional PGlite chain test) |
| `SITEMAP_OFFLINE=1 npm.cmd run build:staging` | **PASS (exit 0)** | Built cleanly; prerendered `217/217` routes & sitemap URLs |
| `SITEMAP_OFFLINE=1 npm.cmd run build:production` | **PASS (exit 0)** | `18.86s`, `index-D09KYKAv.js 639.70 kB` (`191.74 kB` gzip), `217/217` static SEO pages & sitemap |
| `npm.cmd run quality:gate` | **PASS (63/63, 0 fail, 0 skip)** | `scan:secrets`, `validate:sql`, `check_rpc_contracts`, `audit_platform_health`, and all `59` `scripts/test_*.mjs` suites green |
| `node e2e_routes_sweep.mjs` (Headless Chrome) | **PASS (16/16)** | `/`, `/experiences`, `/review`, `/my-bookings`, `/about`, `/contact`, `/new-year-gokarna-2027` (`9902704361` verified), `/offers`, `/destinations`, `/explore`, `/search`, `/control-room`, `/trek-lead`, legal pages — `desktopOverflow=0px`, `mobileOverflow=0px`, `pageErrors=0`, clean LinkedIn link verified on `/` |
| `node e2e_78_full.mjs` (Headless Chrome) | **PASS** | `25/25` treks (incl. Skandagiri `Coming Soon` + disabled `Opening Soon`, Gokarna zero `cliff jump`), `4/4` offline unknown-trek checks, `mobileOverflow=0`, `pageErrors=0`, `unverifiedClaims=0` |
| `node verify_seo_42_chrome.mjs` (Headless Chrome) | **PASS (8/8)** | Unknown/valid/SPA/404 robots, canonical, OG image fallback |
| `node verify_n2_n3_final.mjs` (Headless Chrome) | **PASS (12/12)** | Sticky pricing card & CTA visibility across 6 desktop viewports |

### Dependency Security Audit (`npm audit --json`)
- **Production dependencies (`--omit=dev`):** `2` advisories (`react-router` high `6.0.0 - 7.18.2`, `react-router-dom` moderate `6.0.0-alpha.0 - 7.17.0`). **No compatible non-breaking patch exists** (`fixAvailable: react-router-dom@7.18.8`, `isSemVerMajor: true`).
- **All dependencies (incl. dev):** `4` advisories (`vite` critical `<=6.4.5`, `esbuild` moderate `<=0.24.2`, plus the 2 router advisories above). All require SemVer-major upgrades (`vite@8.4.6`, `react-router-dom@7.18.8`), which were intentionally deferred to avoid breaking Vite 5 build plugins and React Router 6 behavior without a dedicated upgrade branch.

---

## 5. Honest Completion Percentage & Remaining Work

| Track | Verified Status | Score |
| --- | --- | --- |
| **Core local codebase fixes (Phases 1–4 + Sprint 114)** | Implemented & verified locally across 63/63 `quality:gate` checks + Chrome E2E | **196/268 baseline+module criteria** (baseline `131/181` = `72.4%`, Phase 3B/4 `65/87` = `74.7%`; current Sprint 114 adds `14/14` local/PGlite checks green — **local engineering work complete pending owner decisions & major-dep branch**) |
| **Remaining local engineering tasks (not yet scheduled)** | Dedicated upgrade branch for SemVer-major `vite` + `react-router-dom` (`SEC-O10`); optional interactive browser QA with live authenticated Supabase sessions (Admin Control Room, Customer Login/OAuth, Trek Lead Portal, live review submit → approve → public render) | **2 local/upgrade tasks** |

---

## 6. External Blockers & Decisions Needed from Owner

1. **Clarify `"Kathmandu Without Transport: ₹2,999"`:** Confirm whether this meant **`Kyatanamakki`** (`kyatanamakki`, currently `₹3,299` static / `₹4,499` DB) or a brand-new Kathmandu package not yet in the catalogue.
2. **Hosted Staging SQL Execution (`uygidabjpzbcmmgwnrku` only — after PITR backup & approval):** Execute pending migrations sequentially (`102A → 102V`, `104 → 104V`, `105 → 105V`, `106 → 106V`, `107 → 107V`, `108 → 108V`, `109 → 109V`, `110 → 110V`, `111 → 111V`, `112 → 112V`, `113 → 113V`, **`114 → 114V`**).
3. **Edge Function & Vercel Config (`C-2`, `SEC-O2`, `SEC-O8`):** Scope Vercel Preview env vars exclusively to Staging; deploy updated Edge Functions (`admin-secure-ops`, `payment-gateway`) with `ALLOWED_ORIGINS` and `APPROVED_SMTP_HOSTS`; enroll MFA (`aal2`) on `operations_manager` Trek Lead accounts before applying Step `112`.
4. **Live Authenticated E2E Acceptance:** After Staging SQL + Preview deployment, verify real Google OAuth, customer booking creation, Razorpay test webhook, live review submission → approval → cross-tab public display, and Trek Lead evidence isolation (`ops-evidence`).
5. **Production Rollout Gate (`nyeuhreixmpajemmhhwb`):** Strictly blocked until Staging acceptance passes and owner supplies explicit Production approval plus `owner_inputs.csv` legal/pricing confirmations (`D-04`, `D-05`, `D-31`, etc.).
6. **Git / Deploy Gate:** Working tree remains uncommitted locally — commit, push, PR, and deploy only on explicit owner instruction.

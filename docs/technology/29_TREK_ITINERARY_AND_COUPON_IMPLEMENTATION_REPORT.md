# 29 — Dedicated Full-Page Trek Itinerary, Responsive 4-Column Grids & Coupon System Implementation Report

**Date:** 2026-12-22
**Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
**Branch / HEAD:** `main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6`
**Scope:** Dedicated standalone `/experiences/:slug` trek itinerary pages, suppression of popup/modal interception, responsive 4-column desktop trek grids, end-to-end coupon system diagnosis & repair (frontend + prepared Staging SQL `108`/`108V`/`108R`), automated regression suite, PGlite simulation, staging/production builds, secret scan, and real headless Chrome E2E verification across all 25 static trek URLs.

---

## 1. Baseline & Safety Preservation

- **Pre-edit working tree backup:** Full non-destructive patch saved outside the repo at `C:\Users\sk903\.gemini\antigravity\brain\a4471444-18a7-4347-ae33-2756932c5a03\scratch\pre_itinerary_coupon_working_tree.patch` (`293,924` bytes) prior to editing.
- **Post-edit Git state:** `branch=main`, `HEAD=0aabbc870d21992ea209b6af5de8d0b00e285cc6`, `MODIFIED=75`, `UNTRACKED=46` (top-level entries). Zero commits, pushes, merges, resets, cleans, or deploys performed.
- **Protected files untouched (`5 files changed, 251 insertions(+), 22 deletions(-)` — identical to pre-edit baseline):**
  - `package.json`
  - `package-lock.json`
  - `src/lib/reviews.js`
  - `src/modules/reviews/ReviewPage.jsx`
  - `src/admin/editors/ReviewModerationView.jsx`
- **Claude SEO worktrees untouched:** `D:/AT/anthariksha-seo-phase2`, `D:/AT/anthariksha-seo-sprint-a`, `.claude/`, `CLAUDE.md`, `docs/seo/`, `docs/digital-growth/`.
- **Database safety:** Zero SQL executed against Staging (`uygidabjpzbcmmgwnrku`) or Production (`nyeuhreixmpajemmhhwb`). Only strictly read-only metadata/catalog queries (`information_schema.columns`, `pg_constraint`, `pg_indexes`, coupon counts) were run against Staging.

---

## 2. Root-Cause Findings

### 2.1 Itinerary Popup / Modal Interception
1. `src/app/AppRouter.jsx` checked `isBackgroundModalActive(location)` and mounted lazy `ExperienceModalOverlay` (`<TrekModal>`) on top of the previous page whenever links passed `state={experienceModalLinkState(location)}`.
2. **11 active link caller components** passed `state={experienceModalLinkState(location)}` on `/experiences/:slug` links, causing clicks from cards, banners, footer, homestays, pricing table, reviews, and campaign sections to open a modal instead of navigating to a standalone page.
3. `<CampaignPopup />` rendered globally in `PublicLayout`, allowing unrelated promotional popups to interrupt trek itinerary pages.

### 2.2 Coupon System (End-to-End Frontend + Database Diagnosis)
**Live Staging read-only verification (`uygidabjpzbcmmgwnrku`):**
- All 20 coupon/booking RPCs are installed, `public.coupons` holds `3` rows (`2` active, unarchived), and `public.coupon_redemptions` already enforces `coupon_redemptions_one_per_booking` (`UNIQUE (booking_id)`), `coupon_redemptions_one_per_enquiry` (`UNIQUE (enquiry_id) WHERE enquiry_id IS NOT NULL`), and non-negative `CHECK` constraints (`>= 0`) on `subtotal_paise`, `discount_paise`, and `final_amount_paise`.

**Confirmed bugs fixed in this task:**
1. **`src/components/BookingModal.jsx` — stale coupon on departure date change:** Changing `departureDate` (either via departure date chips or `<input type="date">`) did not reset `couponState.applied`. *(Note: switching `packageVariant` and `travellerCount` already reset `couponState`.)*
2. **`src/components/BookingModal.jsx` — `coupon_not_needed` mis-display:** When Step `90` returned `valid: true, reason: 'coupon_not_needed'` (campaign price already applies), the modal previously showed `"CODE applied to indicative quote (−₹0)"` and kept `applied` truthy.
3. **`src/components/BookingModal.jsx` — quote breakdown gap:** Client quote logic ignored server-returned `subtotal_paise`, `additional_charges_paise`, `tax_paise`, and `final_amount_paise`.
4. **`src/components/BookingModal.jsx` — input UX:** Editing the coupon field did not clear stale errors/messages; pressing `Enter` in the coupon input submitted the entire booking form instead of applying the coupon; clicking `Remove` left stale text in the input.
5. **`src/lib/couponAdmin.js` — client/server min-value mismatch:** `validateCouponForm()` allowed `0` for `max_discount_inr`, `usage_limit`, and `per_user_limit`, whereas SQL Step `50` enforces `> 0` (`>= 1`).
6. **`src/lib/pricing.js` — syntax & null preservation:** `validateCouponServer()` forwarded malformed codes (e.g., internal spaces) directly to the RPC instead of failing fast with `invalid_format`, and did not explicitly normalize/preserve `null` monetary fields.
7. **Database defense-in-depth gap (prepared, NOT executed):** `public.coupon_redemptions` lacked `CHECK (discount_paise <= subtotal_paise)` and `CHECK (final_amount_paise = greatest(0, subtotal_paise - discount_paise))`, lacked a partial index on `(coupon_id, user_id) WHERE user_id IS NOT NULL AND status IN ('applied', 'reserved')`, and lacked an admin-only diagnostic RPC for inspecting inactive/scheduled/expired/used-up coupon lifecycle states without exposing enumeration to anonymous users.

---

## 3. Architecture & Changes Made

### 3.1 Dedicated Full-Page Trek Itinerary (`/experiences/:slug`)
- **Created:** [TrekItineraryPage.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/TrekItineraryPage.jsx) (lazy chunk: `30.60 kB` / `8.22 kB` gzip)
  - Standalone, shareable page (`data-testid="trek-itinerary-page"`) with zero modal/popup wrapping.
  - Hero banner + breadcrumb (`Home / Experiences / <Trek>`) + sticky section jump navigation.
  - Verified key-facts strip (duration, difficulty, altitude, distance, best season, distance from Bangalore — only populated fields shown).
  - Overview, story paragraphs, trail highlights, honest campaign/pending notices when present.
  - Responsive photo gallery with fullscreen keyboard/swipe `ImageLightbox` (`src/components/ImageLightbox.jsx`, integrated with `scrollLock.js`).
  - Complete day-wise itinerary, inclusions, exclusions, optional extras (`const { extras } = useTripExtras(trek?.id)` — destructured fix verified), pickup points, things to carry, requirements/permits + `<TrekGuidelines>`, cancellation/refund policy links, interactive FAQ accordion.
  - Existing protected `<TrekReviews>` (untouched), `<GroupPicturesGallery>`, and `<NearbyExplore>` (honoring `hideExploreNearby !== true`).
  - Sticky transparent pricing card (base, additional charges, tax, coupon discount, estimated payable), live server-validated coupon widget (clears error on edit, handles `coupon_not_needed`, passes `prefilledCoupon` to `BookingModal`), Book Now / Call Team / WhatsApp CTAs, and clean empty state for unknown slugs.
  - Fixed `DriveImage` hero props (`loading="eager" fetchpriority="high"` instead of non-DOM `priority`).
- **Updated:** [AppRouter.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/app/AppRouter.jsx)
  - Routes `experiences/:slug` directly to lazy `<TrekItineraryPage />`.
  - Removed `ExperienceModalOverlay` / `isBackgroundModalActive` interception so even stale browser history state cannot open a modal overlay on itinerary URLs.
  - Suppresses `<CampaignPopup />` when `isItineraryRoute` matches `/^\/experiences\/[^/]+\/?$/`.
- **Removed `experienceModalLinkState` from all 11 active callers** (verified zero remaining callers in `src/` outside helper file `src/app/experienceNav.js`):
  - [ExperienceCard.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/cards/ExperienceCard.jsx)
  - [DestinationExplorerCards.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/DestinationExplorerCards.jsx)
  - [NewYear2027CampaignSection.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/NewYear2027CampaignSection.jsx)
  - [TrendingSeasonalTreks.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/TrendingSeasonalTreks.jsx)
  - [MainFooter.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/footer/MainFooter.jsx)
  - [HomestaysPage.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/HomestaysPage.jsx)
  - [PublicCmsPages.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/PublicCmsPages.jsx)
  - [DestinationDetailPage.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/destination_discovery/pages/DestinationDetailPage.jsx)
  - [Testimonials.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/Testimonials.jsx)
  - [CampaignPopup.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/CampaignPopup.jsx)
  - [ExperienceCampaignBand.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/themes/ExperienceCampaignBand.jsx)

### 3.2 Responsive 4-Column Desktop Trek Grids
- **Already 4-column:** `src/modules/design_team/pages/ExperiencesPage.jsx:128` (`sm:grid-cols-2 lg:grid-cols-4` — verified `cols=4` in Chrome at `1440×900`).
- **Updated from 3-column to 4-column desktop responsive:**
  - [TrendingSeasonalTreks.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/TrendingSeasonalTreks.jsx): `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4` (skeleton + card grid; skeleton count updated `3 → 4`).
  - [HomepageSections.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/HomepageSections.jsx): `WeekendGetaways` updated to `cols="sm:grid-cols-2 lg:grid-cols-4"` (displays up to 4 cards).
- **Note:** Legacy unused home component `src/components/FeaturedTreks.jsx` was left unchanged; `ExperiencesPage.jsx` remains untouched as the catalogue listing page (note it still contains a legacy `TrekModal` import unused on `/experiences`).

### 3.3 Coupon System Fixes & Prepared Staging SQL
- **Updated:** [BookingModal.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/BookingModal.jsx)
  - Resets `couponState` when `departureDate` changes (both `<input type="date">` and departure chip buttons).
  - Handles `coupon_not_needed` honestly without showing `"applied (−₹0)"`.
  - Uses server-returned `subtotal_paise`, `additional_charges_paise`, `tax_paise`, `discount_paise`, and `final_amount_paise` with non-negative clamping and line-item breakdown.
  - Clears stale errors/messages on edit, intercepts `Enter` key inside the coupon field, and clears `couponInput` on `Remove`.
- **Updated:** [pricing.js](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/pricing.js)
  - Added client syntax pre-check (`^[A-Z0-9_-]{3,32}$`) before RPC call while keeping server validation authoritative.
  - Normalized returned monetary fields while explicitly preserving `null` values (never coercing `null → 0`).
- **Updated:** [couponAdmin.js](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/couponAdmin.js)
  - Enforced `>= 1` validation for `max_discount_inr`, `usage_limit`, and `per_user_limit` (matching SQL Step `50`; `min_booking_inr` remains `>= 0`).
- **Prepared Staging SQL (NOT executed):**
  - [108_COUPON_DIAGNOSTICS_AND_GUARDS.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/108_COUPON_DIAGNOSTICS_AND_GUARDS.sql) — Production 7-marker abort gate, `NOT VALID` + guarded `VALIDATE` checks for `coupon_redemptions_discount_le_subtotal_chk` and `coupon_redemptions_final_math_chk`, partial index `idx_coupon_redemptions_coupon_user_active`, and admin-only `SECURITY DEFINER` RPC `public.admin_diagnose_coupon(text)` pinned to `search_path = pg_catalog, pg_temp` (`REVOKE` from `public, anon`).
  - [108V_COUPON_DIAGNOSTICS_VERIFICATION.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/108V_COUPON_DIAGNOSTICS_VERIFICATION.sql) — 4 read-only checks verifying constraints, index, and RPC security metadata.
  - [108R_COUPON_DIAGNOSTICS_ROLLBACK.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/108R_COUPON_DIAGNOSTICS_ROLLBACK.sql) — Production 7-marker abort gate + clean rollback of Step `108` objects only.

---

## 4. Trek Coverage (25 Static Treks)

All 25 static trek slugs in `src/data/trekCatalog.js` resolve cleanly and passed real headless Chrome rendering at `/experiences/<slug>` with zero modal dialogs and zero runtime `pageerror`s:
`kudremukh`, `kodachadri`, `tadiandamol`, `kumara-parvatha`, `netravati`, `skandagiri`, `kunti-betta`, `ettina-bhuja`, `mullayanagiri`, `narasimha-parvatha`, `gokarna`, `bandaje`, `kurinjal`, `ballalarayana-durga`, `gangadikal`, `valikunja`, `seethabumi`, `baba-budangiri`, `kemmangundi-z-point`, `deviramma-betta`, `kyatanamakki`, `chikmagalur-backpacking`, `coorg`, `wayanad`, `manali`.

*Data honesty note:* Static `trekCatalog.js` entries carry a single cover image unless supplemented by database `trek_images` rows; `TrekItineraryPage` renders single-photo galleries cleanly with a note that additional verified trail photos appear once published.

---

## 5. Verification Results (Exact Outcomes)

| Verification Check | Result | Evidence |
|---|---|---|
| `node scripts/test_itinerary_and_coupon.mjs` | **PASS (15/15)** | New suite covering 25 slugs, routing, `CampaignPopup` suppression, zero modal callers, hook/prop fixes, 4-col grids, `couponAdmin`, `pricing` (mocked RPCs), `BookingModal`, SQL `108`/`108V`/`108R` |
| PGlite SQL Simulation (`sim_108_coupon.mjs`) | **PASS (8/8)** | Embedded Postgres: apply + idempotency, `108V` 4/4 `ok=true`, both `CHECK` rejections, non-manager deny, exact derived statuses & counts, `108R` rollback, Production abort gate |
| `@libpg-query/parser@17.8.0` | **PASS (3/3)** | `108`: 7 stmts, `108V`: 1 stmt, `108R`: 4 stmts parsed cleanly |
| Real Chrome E2E (`e2e_itinerary.mjs`) | **PASS (10/10)** | `cols=4` on `/experiences`, click-through (0 dialogs), direct reload, Back/Forward, gallery lightbox + `Escape`, coupon syntax + error clear, **all 25/25 trek URLs**, empty state, mobile `375×812` zero overflow, 0 `pageerror`s |
| `npm.cmd run build:staging` | **PASS (`exit 0`)** | `217` static SEO pages, `25` treks in `sitemap.xml`, `TrekItineraryPage` `30.60 kB` (`8.22 kB` gzip), `AdminRouter` `109.38 kB` (`33.08 kB` gzip), built in `1m 31s` |
| Offline `build:production` (`SITEMAP_OFFLINE=1`) | **PASS (`exit 0`)** | `217` static SEO pages, built in `1m 7s` |
| `npm.cmd run scan:secrets` | **PASS (`exit 0`)** | Only expected INFO `supabase_publishable_key` in `dist/assets/` |
| `git diff --check` | **PASS (`exit 0`)** | Zero whitespace/conflict marker errors |
| `test_tech_completion_fixes.mjs` | **PASS (13/13)** | Existing CTO/security suite green |
| `test_cto_remediation.mjs` | **PASS (9/9)** | Existing CTO remediation suite green |
| `test_booking_payment_journey.mjs` | **PASS (7/7)** | Booking & payment journey suite green |
| `test_trending_gokarna_campaign.mjs` | **PASS (9/9)** | Gokarna & trending campaign suite green |
| `test_destination_explorer.mjs` | **PASS (22/22)** | Explorer & build isolation suite green |
| `test_ny27_variants_certificates_batches.mjs` | **PASS (9/9)** | NY27 variants/certificates/batches suite green |
| `test_consolidated_remediation.mjs` | **PASS (16/16)** | Consolidated SQL remediation suite green |
| `test_modal_nav_and_catalogue.mjs` | **6/8 (2 intentional legacy fails)** | Failures #2 & #8 assert the removed `isBackgroundModalActive` / `experienceModalLinkState` modal-overlay contract (not weakened) |
| `test_e2e_platform.mjs` | **6/7 (1 intentional legacy fail)** | Failure #2 asserts `experienceModalLinkState` on `/experiences` links (not weakened) |
| `test_ny27_static_availability.mjs` | **13/14 (pre-existing baseline)** | Pre-existing `U-1` drift in `trekCatalog.js` (untouched) |

---

## 6. Deployment, Rollback & Remaining Owner Decisions

1. **Optional Staging SQL Step `108`:** Execute [108_COUPON_DIAGNOSTICS_AND_GUARDS.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/108_COUPON_DIAGNOSTICS_AND_GUARDS.sql) followed by [108V_COUPON_DIAGNOSTICS_VERIFICATION.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/108V_COUPON_DIAGNOSTICS_VERIFICATION.sql) manually on **Staging only** (`uygidabjpzbcmmgwnrku`) after owner review. Revert anytime with [108R_COUPON_DIAGNOSTICS_ROLLBACK.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/108R_COUPON_DIAGNOSTICS_ROLLBACK.sql).
2. **Legacy modal-overlay test updates:** Decide whether to update `scripts/test_modal_nav_and_catalogue.mjs` (#2, #8) and `scripts/test_e2e_platform.mjs` (#2) to assert the new standalone full-page itinerary contract once the owner signs off on the UI change.
3. **Live coupon end-to-end test on Staging:** Automated tests verified client logic, mocked RPC responses, and embedded PGlite SQL invariants. Running a live authenticated coupon redemption test against Staging (creating/voiding a test booking with an active coupon code) remains an owner-approved Staging QA step.
4. **Extra trail photos:** Populate verified multi-photo sets in `trek_images` (DB) for treks that currently show only their single cover image.
5. **Pre-existing `test_ny27_static_availability.mjs` (`U-1`):** Remains unmodified and documented as baseline drift.
6. **Commit / push / deploy:** Not performed. Awaiting explicit owner approval.

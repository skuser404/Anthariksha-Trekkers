# 74 — Reviews, Direct Trek Routes & Universal Transport Pricing Implementation

**Date:** `2026-12-23` · **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6`)
**Supabase Context:** Staging (`uygidabjpzbcmmgwnrku`, read-only verified); Production (`nyeuhreixmpajemmhhwb`, **UNTOUCHED**).
**Change Control:** Zero Git commits/pushes/merges, zero Vercel/Edge deploys, zero Production SQL, zero unapproved hosted Staging SQL, zero edits to Claude SEO worktrees or `docs/digital-growth/`.

---

## A. Customer Review System, Deletion Reason & Audit History

### 1. Confirmed Root Causes
1. **Why approved reviews stayed hidden publicly (live Staging evidence):**
   - `get_public_trek_reviews()` requires **all three flags**: `is_published = true AND moderation_status = 'approved' AND permission_granted = true`.
   - Live Staging guest row `74be9b35-9957-44e7-b54b-c040e44e2194` (`kudremukh`, `rating=5`, `source='guest'`) has **`permission_granted = false`**. Approving it sets `moderation_status = 'approved'` while `is_published = permission_granted and v_can_publish → false`, keeping it hidden without a top-level status warning.
2. **Stale public cache when Realtime drops:** `ReviewModerationView` called `invalidateRatingSummaries()` only; `src/lib/cms.js` (`approvedReviews`) and `TrekReviews.jsx` relied solely on Supabase Realtime events.
3. **Broken `source === 'guest'` filter in Admin:** `ReviewModerationView.jsx` had no `guest` branch (`editorial` also accidentally included `guest` rows).
4. **Hard delete & plain reason box:** Live `admin_delete_trek_review(uuid, text)` performs a hard `DELETE` from `public.testimonials` (requiring MFA `aal2` + 5–500 char reason) with no structured deletion-reason dropdown or in-panel Deletion Audit History tab, and `P0002` errors lacked an auto-refresh / clear message.

### 2. Implemented Fixes
- **[src/lib/reviews.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/reviews.js):** Added `DELETE_REVIEW_REASONS` (`Test review`, `Duplicate review`, `Spam or misleading content`, `Inappropriate content`, `Customer-requested removal`, `Other`), local pub-sub `invalidatePublicReviews()` / `subscribePublicReviewInvalidation()`, automatic invalidation on `moderateReview` / `setReviewTrek` / `adminDeleteReview` / `adminAddEditorialTestimonial` / `setMyReviewPermission` / `deleteMyReview`, `REVIEW_NOT_FOUND` mapping in `adminDeleteReview()`, and `fetchDeletedReviewsAudit()` (prefers Step `110` RPC `admin_get_deleted_reviews()`, falls back to `audit_log` rows).
- **[src/lib/cms.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/cms.js) & [src/components/reviews/TrekReviews.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/reviews/TrekReviews.jsx):** Subscribed both public surfaces to `subscribePublicReviewInvalidation()` for immediate refresh after moderation/deletion even if Realtime lags.
- **[src/admin/editors/ReviewModerationView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/ReviewModerationView.jsx):**
  - Fixed `source === 'guest'` and `source === 'editorial'` filters.
  - Added structured **Deletion Reason dropdown** + optional comment (required for `Other`) composing `"<Reason>: <comment>"` compatible with both current live Staging `admin_delete_trek_review(uuid, text)` and Step `110`.
  - Added **`Deleted (Audit)` tab** showing Review ID, trek, source, admin ID, reason, comment, timestamp, and mode (`soft_deleted` vs `hard_deleted_audit`).
  - Added explicit **`Live Public`** vs **`Approved · Hidden (No Consent)`** status badges on every row.
  - Added `deleted` status filter (hidden from default `All statuses` view) and auto-refresh on `REVIEW_NOT_FOUND` during delete.
- **Prepared Local SQL (NOT executed on hosted DB):**
  - [110_REVIEW_SOFT_DELETE_AND_AUDIT.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/110_REVIEW_SOFT_DELETE_AND_AUDIT.sql) (+ `110V`, `ROLLBACKS/110R`): adds `deleted_at`, `deleted_by`, `deletion_reason`, `deletion_comment`; expands `moderation_status` CHECK to permit `'deleted'`; excludes soft-deleted rows from `get_public_trek_reviews()`, `get_trek_rating_summary()`, and active `admin_get_review_overview()` counts; converts `admin_delete_trek_review(uuid, text)` to accountable soft delete with cooldown clearing & `audit_log`; adds MFA-enforced `admin_get_deleted_reviews()`.
  - **Bug caught & fixed by PGlite:** replaced `pg_catalog.substring(x from y for z)` (SQL grammar `ERROR 42601` inside `$$`) with `pg_catalog.substr(x, y, z)`.

---

## B. Individual Direct Trek Routes (`/experiences/:slug`)

- **[src/components/FeaturedTreks.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/FeaturedTreks.jsx):** Replaced modal opening (`setActive(trek)`) on both Featured cards and `AllTreksModal` with direct React Router navigation (`navigate('/experiences/' + slug)`). Exported `TrekModal` remains intact for backward compatibility with legacy callers.
- **[src/modules/design_team/pages/ExperiencesPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/ExperiencesPage.jsx):** Removed dead `<TrekModal />` import/rendering and updated JSDoc (`AppRouter.jsx` already routes `/experiences/:slug` to `TrekItineraryPage.jsx`).
- **[src/modules/design_team/pages/TrekItineraryPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/TrekItineraryPage.jsx):** Unknown-trek `noindex, follow` guard integrated (strips canonical/`og:url`/`hreflang`/JSON-LD when `!loading && !detail && isLive`). Verified all **`25/25`** static treks resolve clean direct URLs, page refreshes, and mobile layout (`375×812` zero overflow).

---

## C. Universal `With Transport` & `Without Transport` Pricing & Booking

- **New shared model [src/lib/transportOptions.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/transportOptions.js):**
  - `resolveTrekTransportOptions(trek, pricing)` resolves both `with_transport` and `without_transport` for **every active trek** from campaign `variantPricing`, Step `111` `trek_pricing` columns, or existing published price (`with_transport` only).
  - **Zero invented fares:** When `without_transport_price_paise` is unset in Admin/DB, `pricePaise` stays `null` (`priceConfigured: false`, displaying *"Own-travel quote on enquiry"* / *"On enquiry"*).
  - `calculateTransportVariantQuote(...)` performs shared integer-paise math (`unit × travellers + additional + tax - discount`), always deferring to server-authoritative coupon/quote totals when present.
- **[src/modules/design_team/pages/TrekItineraryPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/TrekItineraryPage.jsx):** Added **"Choose Your Package"** selector (`With Transport` vs `Without Transport`) on every trek itinerary page; dynamically updates displayed price, breakdown, coupon preview (`variant`), and `openBooking(...)` payload.
- **[src/components/BookingModal.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/BookingModal.jsx):** Enabled universal package variant selector (`const supportsVariants = true;`) for **every active trek**; updates `unitPaise`, `transportPref` (`group_coach` / `self_arrival`), live quote breakdown, coupon reset, and persists `packageVariant` through `bookingService` → `customer_submit_booking_enquiry_variant` → PDF → `MyBookingsPage` → `TicketBookingManagementView`.
- **[src/admin/editors/PriceEditor.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/PriceEditor.jsx) & [src/admin/editors/useAdminCatalogue.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/useAdminCatalogue.js):** Added Admin **"Transport Package Options"** editor (`With Transport Price`, `Without Transport Price`, availability toggles, `Transport Inclusions / Pickup Summary`, `Self-Arrival Reporting Point`) + table indicator (`No-transport: ₹…` vs `Needs Without-Transport price`), gracefully handling pre-Step-111 databases.
- **Prepared Local SQL (NOT executed on hosted DB):**
  - [111_TREK_TRANSPORT_VARIANT_PRICING.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/111_TREK_TRANSPORT_VARIANT_PRICING.sql) (+ `111V`, `ROLLBACKS/111R`): adds 6 nullable/defaulted columns on `public.trek_pricing` (preserving all `450` existing rows) plus `package_variant` CHECK and `package_price_breakdown jsonb` on `public.bookings` and `public.booking_enquiries`.

---

## D. Automated, Database, Build & Browser QA Results

| Verification | Result |
|---|:---:|
| `scripts/test_reviews_routes_transport.mjs` (new) | **`11 / 11 PASS`** |
| `scripts/test_itinerary_and_coupon.mjs` (updated quote-location regex) | **`15 / 15 PASS`** |
| `scripts/test_phase2_hardening.mjs` (updated universal-variant regex) | **`13 / 13 PASS`** |
| `scripts/test_enterprise_review_system.mjs` | **`6 / 6 PASS`** |
| `scripts/test_modal_nav_and_catalogue.mjs` | **`8 / 8 PASS`** |
| `scripts/test_booking_payment_journey.mjs` | **`7 / 7 PASS`** |
| `scripts/test_seo_sitemap.mjs` | **`16 / 16 PASS`** |
| `scripts/test_seo_content.mjs` | **`12 / 12 PASS`** |
| `scripts/test_e2e_platform.mjs` | **`7 / 7 PASS`** |
| **PG `17.8.0` SQL Parse (`110`, `110V`, `110R`, `111`, `111V`, `111R`)** | **`6 / 6 PARSE OK`** |
| **PGlite Full Lifecycle (`sim_110_111.mjs`: auth deny, soft-delete, leak check, `P0002` repeat, audit row, constraints, rollbacks)** | **`PASS` (`110V` `4/4`, `111V` `3/3`)** |
| **Real Chrome E2E (`e2e_reviews_routes_transport.mjs` on `dist/`)** | **`8 / 8 PASS`** (`kudremukh`, `netravati`, `kyatanamakki`, `kumara-parvatha`, refresh, unknown slug, `375×812` overflow `375/375`, `0` `pageerror`s) |
| **`npm run build:staging` & `npm run build:production` (`SITEMAP_OFFLINE=1`)** | **`PASS`** (`staging=0`, `production=0`, `217` SEO pages) |
| **`npm run scan:secrets`** | **`PASS`** (`1,490` files, `0` blocking) |

---

## E. Change Control & Untouched Boundaries

- **Files changed/added locally:** `src/lib/reviews.js`, `src/lib/cms.js`, `src/components/reviews/TrekReviews.jsx`, `src/admin/editors/ReviewModerationView.jsx`, `src/components/FeaturedTreks.jsx`, `src/modules/design_team/pages/ExperiencesPage.jsx`, `src/modules/design_team/pages/TrekItineraryPage.jsx`, `src/components/BookingModal.jsx`, `src/lib/transportOptions.js` (new), `src/admin/editors/PriceEditor.jsx`, `src/admin/editors/useAdminCatalogue.js`, `scripts/test_reviews_routes_transport.mjs` (new), `scripts/test_itinerary_and_coupon.mjs`, `scripts/test_phase2_hardening.mjs`, SQL `110`/`110V`/`110R` & `111`/`111V`/`111R`.
- **Deliberately untouched:** `package.json`, `package-lock.json`, `src/modules/reviews/ReviewPage.jsx`, Claude SEO worktrees (`anthariksha-seo-phase2`, `anthariksha-seo-sprint-a`), `docs/digital-growth/`, Edge Functions, Auth settings, Production Supabase (`nyeuhreixmpajemmhhwb`), Git history.
- **SQL prepared (NOT executed on hosted DB):** `110_REVIEW_SOFT_DELETE_AND_AUDIT.sql`, `111_TREK_TRANSPORT_VARIANT_PRICING.sql` (plus `*V`/`*R`).
- **Remaining hosted blockers (separate approval needed):**
  1. Hosted Staging SQL execution of `102A`→`109` (still held on backup/PITR choice) + new `110` & `111`.
  2. Live Staging guest review `74be9b35-9957-44e7-b54b-c040e44e2194` has `permission_granted=false` — it can appear publicly **only** if the reviewer grants publication consent (by design/privacy compliance), or be deleted via the new structured `Test review` workflow once signed in as MFA admin.
  3. Admin must enter verified `Without Transport` fares in `PriceEditor` for each trek (none were fabricated).
  4. Server-side booking/pricing RPC wiring for Step `111` `without_transport_price_paise` on live Staging requires reviewing/updating `preview_booking_pricing_variant` and `customer_submit_booking_enquiry_variant` once Step `111` is approved.

---

## F. Final Status Summary

| Workstream | Local Implementation & Testing | Live Hosted DB Status |
|---|:---:|:---:|
| **Reviews approval & public visibility** | **COMPLETE** (`Live Public` vs `Hidden (No Consent)` + instant cache invalidation) | **BLOCKED** (live guest row lacks `permission_granted`; Step `110` pending approval) |
| **Review deletion & audit history** | **COMPLETE** (structured reasons, `Deleted (Audit)` tab, `P0002` refresh, PGlite `110` PASS) | **BLOCKED** (Step `110` soft-delete SQL awaits separate approval; live Staging currently runs hard-delete RPC) |
| **Individual trek routes (`/experiences/:slug`)** | **COMPLETE** (`FeaturedTreks` direct nav, dead modal removed, `25/25` static treks, Chrome `8/8`) | Deploy pending owner release |
| **Transport pricing (`With` / `Without Transport`)** | **COMPLETE** (`src/lib/transportOptions.js`, `TrekItineraryPage`, `BookingModal`, `PriceEditor`, `25/25` treks, zero invented prices) | **BLOCKED** (Step `111` SQL + admin-entered verified fares pending) |
| **Booking integration** | **COMPLETE** (client/payload/PDF/admin display aligned; existing unit/E2E suites pass) | Live payment/enquiry verification pending hosted deploy & Step `111` |
| **Regression testing** | **COMPLETE** (`9/9` suites, `6/6` PG parse, PGlite `110`+`111`, Chrome `8/8`, dual builds, secret scan `0` blocking) | Live Staging QA pending approval |

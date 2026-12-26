# 76 — Release-Blocker Remediation Report (Post Independent Review 75)

**Date:** `2026-12-23` · **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6`)
**Prior Review:** [75_INDEPENDENT_ACCEPTANCE_REVIEW.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/technology/75_INDEPENDENT_ACCEPTANCE_REVIEW.md)
**Safety Confirmation:** **Zero** Git commits/pushes/merges/deploys, **zero** hosted SQL executed on Staging (`uygidabjpzbcmmgwnrku`) or Production (`nyeuhreixmpajemmhhwb`), **zero** edits to Claude's SEO worktrees (`anthariksha-seo-phase2`, `anthariksha-seo-sprint-a`) or `docs/digital-growth/`.

> [!NOTE]
> **Local Release-Blocker Verdict: `ALL P0, P1 & P2 LOCAL BLOCKERS RESOLVED — 50/50 TESTS PASS, 27/27 CHROME E2E PASS, PGlite 110+111 ROUND-TRIPS PASS, DUAL BUILDS PASS, 0 BLOCKING SECRETS.`**
> Hosted Staging SQL execution (`102A`→`111`), Edge Function redeploys, and admin-entered verified `Without Transport` fares remain **separate owner-approved hosted steps**.

---

## 1. Exact Fixes Implemented (Before → After)

| Priority | Defect (from Review `75_`) | Files Changed | Before → After Behaviour |
|:---:|---|---|---|
| **P0** | Regular trek bookings routed into Step 90 campaign-only `customer_submit_booking_enquiry_variant` → threw `22023` | [transportOptions.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/transportOptions.js), [bookingService.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/bookingService.js), [TrekItineraryPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/TrekItineraryPage.jsx) | Added `isCampaignVariantTrek(trek)`. **Only** real Step 90 campaign treks (`new-year-2027` / `isCampaignPackage`) call `customer_submit_booking_enquiry_variant`. Regular treks route cleanly to `customer_submit_booking_request` / `quoted` RPCs. **Zero** silent catch-and-retry on `22023`. Invalid variants rejected explicitly before network call. |
| **P1** | Unconfigured `Without Transport` allowed checkout submission | [transportOptions.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/transportOptions.js), [TrekItineraryPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/TrekItineraryPage.jsx), [BookingModal.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/BookingModal.jsx), [bookingService.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/bookingService.js) | Added `isTransportOptionBookable(option)`. Both `TrekItineraryPage` (`itinerary-book-disabled`: `"On enquiry — Price not configured"`) and `BookingModal` (`!activeOptionBookable`: submit disabled + `handleSubmit` guard) block unconfigured checkout; coupon preview is also hidden when unconfigured; `bookingService.js` independently throws before any RPC. |
| **P1** | Unconfigured `Without Transport` could inherit With-Transport price in payload/PDF | [TrekItineraryPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/TrekItineraryPage.jsx), [BookingModal.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/BookingModal.jsx), [bookingService.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/bookingService.js) | `priceInr` is strictly `activeOption?.priceConfigured ? Math.round(activeOption.pricePaise / 100) : null`. PDF `totalAmountPaise` uses `data?.quote?.final_amount_paise` or **only** the selected variant's verified price (`0` → `"Admin quote upon confirmation"` if unconfigured). Never inherits With-Transport fare. |
| **P1** | `110R_REVIEW_SOFT_DELETE_ROLLBACK.sql` dropped `deleted_at` without restoring 4 dependent RPCs | [110R_REVIEW_SOFT_DELETE_ROLLBACK.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/110R_REVIEW_SOFT_DELETE_ROLLBACK.sql) | Restores exact pre-110 definitions of `get_public_trek_reviews`, `get_trek_rating_summary`, `admin_delete_trek_review`, and `admin_get_review_overview` **first**, drops `admin_get_deleted_reviews()` & index, narrows CHECK safely when `0` soft-deleted rows exist, and then drops additive columns. Verified full round-trip in PGlite (`forward → 110V → soft-delete → 110R → all 4 restored RPCs execute cleanly`). |
| **P1** | `111_TREK_TRANSPORT_VARIANT_PRICING.sql` had columns only (no backend variant price validation RPC) | [111_TREK_TRANSPORT_VARIANT_PRICING.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/111_TREK_TRANSPORT_VARIANT_PRICING.sql), [111V](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/111V_TREK_TRANSPORT_VARIANT_PRICING_VERIFICATION.sql), [111R](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/111R_TREK_TRANSPORT_VARIANT_PRICING_ROLLBACK.sql) | Added server-authoritative `public.fn_resolve_trek_variant_price(text, text, integer)` enforcing valid variants, availability flags, non-null positive `without_transport_price_paise` (never inheriting `selling_price_paise`), and integer-paise subtotal/tax/final breakdown. Verified positive & negative (`22023`) paths + `111R` cleanup in PGlite. |
| **P2** | `3` failing test suites (`47/50`) | [BookingModal.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/BookingModal.jsx), [test_operations_extension.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_operations_extension.mjs), [test_security_remediation_sprint.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_security_remediation_sprint.mjs) | 1. **`test_ny27_variants_certificates_batches.mjs`** (regression from `74_`): restored `Package Transport Variant` label in `BookingModal.jsx` (test untouched!).<br>2. **`test_operations_extension.mjs`** (pre-existing Phase 2 mock gap): added `.lt(k, v)` filter support to mock query builder for `attempt_count < 5`.<br>3. **`test_security_remediation_sprint.mjs`** (pre-existing Phase 2 UUID path mismatch): updated regex at line `352` to match ``plans/${activePlan.id}/${rand}.${ext}``. |

---

## 2. Verification Evidence (All Executed After Final Edits)

| Verification | Result | Details |
|---|:---:|---|
| **Complete Regression Suite (`scripts/test_*.mjs`)** | **`50 / 50 PASS`** | `0` failed (includes `test_reviews_routes_transport`, `test_ny27_variants_certificates_batches`, `test_operations_extension`, `test_security_remediation_sprint`, `test_booking_payment_journey`, `test_payment_gateway`, `test_iam`, `test_seo_sitemap`, `test_seo_content`, `test_e2e_platform`) |
| **SQL Parse (`@libpg-query/parser`, PG `17.8.0`)** | **`4 / 4 PASS`** | `110R` (`20` stmts), `111` (`12` stmts), `111V` (`1` stmt), `111R` (`10` stmts) |
| **PGlite Full Round-Trips (`sim_110_111.mjs`)** | **`PASS`** | `110`: forward → `110V` → soft-delete → zero leak → `110R` → restored RPCs OK. `111`: forward → `111V` → positive/negative `22023` RPC → `111R` clean. |
| **Real Chrome E2E — All `25 / 25` Treks (`e2e_all_25_treks.mjs`)** | **`27 / 27 PASS`** | All `25` static treks verified (direct URL, `<h1>`, `With Transport` INR price, `Without Transport` `"On enquiry"` + checkout button disabled), mobile `375×812` refresh zero overflow (`375/375`), `0` uncaught `pageerror`s. |
| **Staging Build (`build:staging`, `SITEMAP_OFFLINE=1`)** | **`PASS` (`exit 0`)** | Clean bundle + `217` prerendered SEO pages |
| **Production Build (`build:production`, `SITEMAP_OFFLINE=1`)** | **`PASS` (`exit 0`)** | `16.09s`, `217` prerendered SEO pages + `217` sitemap URLs |
| **Secret Scan (`npm run scan:secrets`)** | **`PASS`** | `1,491` files scanned · `0` blocking (CRITICAL/HIGH) |

---

## 3. Remaining Hosted Blockers (Separate Owner Approval Required)

1. **Hosted Staging SQL Execution:** Previous sequence (`102A`→`109`) remains held at the backup/PITR choice; newly prepared `110` (`110V`/`110R`) and `111` (`111V`/`111R`) await separate approval before executing on Staging (`uygidabjpzbcmmgwnrku`).
2. **Verified `Without Transport` Fares:** All `25` static treks show `"On enquiry"` with checkout safely disabled until the owner enters verified `Without Transport` fares in Admin `PriceEditor` (no prices were fabricated).
3. **Live Review Consent:** Live Staging guest row `74be9b35-9957-44e7-b54b-c040e44e2194` still has `permission_granted=false` (hidden publicly by privacy design; can be deleted via the structured `Test review` workflow by an MFA admin).
4. **Live Hosted E2E & Edge Deploys:** Live authenticated Booking/Payment/Email/Review QA requires deploying the updated frontend + Edge Functions + approved SQL migrations to Staging first.

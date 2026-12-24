# 75 — Independent Read-Only Acceptance Review (of Report 74)

**Date:** `2026-12-23` · **Mode:** **STRICT READ-ONLY** — zero source files, SQL files, tests, or prior reports (incl. `74_...`) were modified. Zero SQL executed against any hosted database; zero deployments, commits, pushes, or merges.
**Target Reviewed:** [74_REVIEWS_TREK_ROUTES_AND_TRANSPORT_PRICING_IMPLEMENTATION.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/technology/74_REVIEWS_TREK_ROUTES_AND_TRANSPORT_PRICING_IMPLEMENTATION.md)
**Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6`)

> [!CAUTION]
> **Overall Verdict: `FAIL / DO NOT DEPLOY` (3 real P0/P1 blockers + 1 unsafe rollback + 3 failing suites in the full `50`-script test directory).**
> Report `74_` overstated `Booking integration` and `Regression testing` as `COMPLETE`. Do **not** deploy `BookingModal.jsx` or run `110R` until the findings below are fixed in a separate authorized remediation pass.

---

## 1. Feature-by-Feature Acceptance Status

| Feature | Local Verification | Hosted Verification | Critical Evidence / Discrepancy |
|---|:---:|:---:|---|
| **1. Review approval, consent & public visibility** | **PASS** (code + cache bus) | **BLOCKED** | `cms.js` & `TrekReviews.jsx` subscribe to `subscribePublicReviewInvalidation()`. Admin `Live Public` vs `Approved · Hidden (No Consent)` badge and `guest`/`editorial` filter fixes verified in code. Live Staging row `74be9b35-9957-44e7-b54b-c040e44e2194` still has `permission_granted=false` (hidden by design). Not exercised live in Chrome (no MFA admin session). |
| **2. Review deletion reasons & audit history** | **PASS (UI + `110`) / FAIL (`110R`)** | **BLOCKED** | Structured `DELETE_REVIEW_REASONS` dropdown, comment, `Deleted (Audit)` tab, `REVIEW_NOT_FOUND` auto-refresh, and PGlite `110`/`110V` pass. **Defect:** `110R_REVIEW_SOFT_DELETE_ROLLBACK.sql` drops `deleted_at` **without** restoring the 4 RPCs that reference `deleted_at` — running `110R` would break `get_public_trek_reviews`, `get_trek_rating_summary`, `admin_delete_trek_review`, and `admin_get_review_overview`. Also, `110_` does not add `deleted_at is null` to `testimonials_public_read` RLS policy directly (only inside the RPC). |
| **3. Individual trek routes (25 treks)** | **PASS** (static/dist) / **PARTIAL** (Chrome) | **BLOCKED** (not deployed) | `FeaturedTreks.jsx` navigates directly to `/experiences/:slug`; `ExperiencesPage.jsx` dropped `TrekModal`; all **`25/25`** slugs exist in `dist/experiences/`. Discrepancy vs `74_`: Chrome E2E `e2e_reviews_routes_transport.mjs` tested **4** treks (`kudremukh`, `netravati`, `kyatanamakki`, `kumara-parvatha`), not all 25 post-edit. |
| **4. With/Without Transport selection (25 treks)** | **PASS** | **BLOCKED** | `transportOptions.js` resolves both options for `25/25` static treks; `without_transport` stays `null` / `"On enquiry"` on all `25/25` (zero fabricated prices). `TrekItineraryPage.jsx`, `BookingModal.jsx`, and `PriceEditor.jsx` render the controls cleanly. |
| **5. Price persistence, backend validation & payment initiation** | **FAIL (P0 Blocker)** | **BLOCKED** | **P0 #1 — Breaks ALL 25 regular treks on Step 90+ DBs:** `BookingModal.jsx` now sets `supportsVariants = true` and `defaultVar = 'with_transport'` for **every** trek. `bookingService.js:247-252` calls `customer_submit_booking_enquiry_variant` whenever `variantKey` is non-null. In `90_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_MIGRATION.sql:761-764`, `_campaign_package_for(p_trek_id, p_package_variant)` returns `NULL` for any trek without a `campaign_trek_packages` row and **raises `22023: 'This option is not available for this trip.'`**. `bookingService.js:253` only falls back on `isMissingRpc(error)`, **NOT** `22023`. **P1 #2:** `111_TREK_TRANSPORT_VARIANT_PRICING.sql` adds **columns only** — zero RPC updates to `preview_booking_pricing_variant` or `customer_submit_booking_enquiry_variant`. `payment-gateway/handler.ts` has zero `package_variant` references (reads `prep.amount_paise` from DB RPC — tamper-safe, but not wired to Step `111` columns). |
| **6. Protection against checkout when price is unconfigured** | **FAIL (P1 Blocker)** | **BLOCKED** | `BookingModal.jsx:1068` leaves **`Submit Booking Enquiry` enabled** when `activeOption.priceConfigured === false` (all 25 static treks' `Without Transport` option). `TrekItineraryPage.jsx:262` falls back `priceInr` to `pricing.sellingPaise` (**the With-Transport price**) even when `selectedVariant === 'without_transport'` and unconfigured, and `bookingService.js:327-329` PDF acknowledgement fallback prints `trek.priceInr` when `data?.quote?.final_amount_paise` is null — risking showing a **With-Transport fare on a Without-Transport enquiry PDF**. |
| **7. Existing regression test suites (all 50 scripts)** | **FAIL (`47/50` PASS, `3` FAIL)** | **N/A** | Report `74_` ran only `9` scripts and claimed `COMPLETE`. Running **all `50`** `scripts/test_*.mjs` scripts found **`3` real failures** (details in §2). |
| **8. SQL 110 & 111 (+ `*V` + `*R`)** | **110/111/110V/111V/111R: PASS** · **110R: FAIL** | **BLOCKED** (not executed) | Verified syntax (`6/6` PG `17.8.0`) and PGlite (`sim_110_111.mjs`). `110R` breaks 4 RPCs if executed (see Feature #2); `111` lacks backend RPC wiring (see Feature #5). Neither has been executed on Staging or Production. |
| **9. Hosted DB mutation safety (`execute_sql` audit)** | **PASS** | **PASS (0 mutations)** | Verified verbatim from `transcript_full.jsonl`: **`25/25` `execute_sql` calls targeted Staging `uygidabjpzbcmmgwnrku` ONLY**, **`0` mutating**, **`0` Production calls** (full table in §3). |

---

## 2. Full `50`-Script Regression Test Audit (`47` PASS / `3` FAIL)

| Failing Script | Result | Exact Cause | Attribution |
|---|:---:|---|---|
| `scripts/test_ny27_variants_certificates_batches.mjs` | **FAIL (`8/9`)** | Line `83` expects `/Package Transport Variant/` in `BookingModal.jsx`; renamed to `Choose Your Package *` | **Direct regression from Report `74_` edits** |
| `scripts/test_operations_extension.mjs` | **FAIL (`3/4`)** | `operationsOps.ts:387` — `TypeError: adminClient.from(...).select(...).eq(...).in(...).lt is not a function` | Pre-existing Phase 2 mock mismatch (missed by `74_`) |
| `scripts/test_security_remediation_sprint.mjs` | **FAIL (exit `1`)** | Line `352` expects old `plans/${activePlan.id}/${Date.now()}-${safeName}` in `TrekLeadPortal.jsx` | Pre-existing Phase 2 UUID-safe path refactor mismatch (missed by `74_`) |

*All other `47` scripts in `scripts/test_*.mjs` exited `0`.*

---

## 3. Forensic `supabase_mcp / execute_sql` Call History (`25` Total Calls)

Extracted directly from `transcript_full.jsonl` (`steps 5693–6424`, `2026-12-22 18:48Z`–`20:17Z`).
**Totals:** `25` calls · **`0` mutating** · **`0` Production (`nyeuhreixmpajemmhhwb`)** · `19` `OK` · `6` `ERROR` (read-only typos, zero side effects).

| Step | UTC Timestamp | Project | Mutating? | Result | Query Purpose (Prefix) |
|---:|---|---|:---:|:---:|---|
| `5693` | `18:48:30Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `OK` | Read RPC signatures (`pg_proc`) |
| `5815` | `18:54:59Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `OK` | Read table columns (`information_schema.columns`) |
| `5819` (×3) | `18:55:15Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `OK` ×3 | Read coupon constraints, indexes & counts |
| `6104` | `19:33:32Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `OK` | Prod-marker identity check (`0`) |
| `6110` | `19:34:02Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `ERROR` | `pg_catalog.position(...)` syntax typo |
| `6117` | `19:34:27Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `OK` | Retry using `strpos(..., 'chr(0)')` |
| `6208` | `19:45:41Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `OK` | Table/RLS/function counts & row counts |
| `6260` | `20:00:58Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `ERROR` | `p.nspname` column typo |
| `6267` | `20:01:09Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `OK` | Phase 6 Step 1 schema fingerprint |
| `6284` | `20:01:56Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `OK` | Pre-exec prereq checks for `102A`–`109` |
| `6289` | `20:02:32Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `OK` | Column checks & `get_review_submission_policy()` |
| `6390` (×2) | `20:16:24Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `ERROR` ×2 | `p.nspname` / `approved_at` column typos |
| `6397` | `20:16:36Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `ERROR` | `reviewed_at` column typo |
| `6403` | `20:16:46Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `OK` | Read `public.testimonials` row (`74be9b35-...`) + `get_public_trek_reviews` |
| `6409` (×3) | `20:16:58Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `OK` ×3 | `pg_get_functiondef` for `get_public_trek_reviews`, `admin_delete_trek_review`, `moderate_trek_review` |
| `6416` | `20:17:10Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `ERROR` | `campaign_package_pricing` table-name typo |
| `6424` (×4) | `20:17:24Z` | `uygidabjpzbcmmgwnrku` | No (`SELECT`) | `OK` ×4 | Read `trek_pricing`/`bookings`/`booking_enquiries` cols, `admin_get_review_overview`, `fn_testimonials_audit`, and `trek_pricing` count (`450`) |

**Confirmation:** **Zero hosted database state changed** on either Staging (`uygidabjpzbcmmgwnrku`) or Production (`nyeuhreixmpajemmhhwb`).

---

## 4. Exact Discrepancies Between Report `74_` and Actual Implementation

1. **`74_` claimed `Booking integration: COMPLETE`** — **Discrepancy:** Non-NY27 bookings will **fail with `22023`** against Step `90`'s `customer_submit_booking_enquiry_variant` until `bookingService.js` or SQL `111` adds a non-campaign fallback.
2. **`74_` claimed `Regression testing: COMPLETE`** — **Discrepancy:** Only `9/50` scripts were run; `3/50` scripts currently FAIL (`test_ny27_variants_certificates_batches.mjs` directly broken by `BookingModal.jsx` label rename; `2` pre-existing Phase 2 mock mismatches).
3. **`74_` omitted unconfigured-price checkout guard gap** — `BookingModal.jsx` lets users submit `Without Transport` enquiries even when unconfigured, and `TrekItineraryPage.jsx` + `bookingService.js` PDF fallback can leak the With-Transport price onto a Without-Transport enquiry.
4. **`74_` claimed `110R` is a clean rollback** — **Discrepancy:** `110R` drops `deleted_at` without restoring the 4 review RPC bodies, which would break all 4 RPCs if executed.
5. **`74_` implied broad live Chrome check** — Chrome E2E `e2e_reviews_routes_transport.mjs` tested `4` priority treks (`kudremukh`, `netravati`, `kyatanamakki`, `kumara-parvatha`), not all `25` post-edit (all `25` are prerendered in `dist/`).

---

## 5. Required Fixes Before Approving Deployment (Do NOT Fix During This Review)

1. **P0:** Fix `bookingService.js` (and/or SQL `111`) so non-campaign treks never throw `22023` on `customer_submit_booking_enquiry_variant`, and wire Step `111` `with_transport_price_paise` / `without_transport_price_paise` into server-side quote & booking RPCs.
2. **P1:** Block or explicitly flag unconfigured `without_transport` checkout in `BookingModal.jsx`; stop `TrekItineraryPage.jsx:262` and `bookingService.js:327-329` from falling back to the With-Transport price on an unconfigured Without-Transport selection.
3. **P1:** Fix `110R_REVIEW_SOFT_DELETE_ROLLBACK.sql` to restore the pre-110 bodies of `get_public_trek_reviews`, `get_trek_rating_summary`, `admin_delete_trek_review`, and `admin_get_review_overview` before dropping `deleted_at`, and consider adding `deleted_at is null` to `testimonials_public_read`.
4. **P2:** Resolve all `3` failing test suites (`test_ny27_variants_certificates_batches.mjs`, `test_operations_extension.mjs`, `test_security_remediation_sprint.mjs`) so the full **`50/50`** suite passes.

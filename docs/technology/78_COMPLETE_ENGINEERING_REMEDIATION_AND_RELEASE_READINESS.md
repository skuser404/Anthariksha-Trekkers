# 78 — Complete Engineering Remediation & Release Readiness Report

**Date:** `2026-12-24` (IST) · **Author:** Antigravity (Engineering Remediation Execution) · **Next Step:** Independent acceptance review (Claude)  
**Repository:** [D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers) (`main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6`, uncommitted working tree preserved)  
**Prior Reports Preserved Untouched:** [74_REVIEWS_TREK_ROUTES_AND_TRANSPORT_PRICING_IMPLEMENTATION.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/technology/74_REVIEWS_TREK_ROUTES_AND_TRANSPORT_PRICING_IMPLEMENTATION.md), [75_INDEPENDENT_ACCEPTANCE_REVIEW.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/technology/75_INDEPENDENT_ACCEPTANCE_REVIEW.md), [76_RELEASE_BLOCKER_REMEDIATION_REPORT.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/technology/76_RELEASE_BLOCKER_REMEDIATION_REPORT.md), [77_INDEPENDENT_FINAL_ACCEPTANCE_REPORT.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/technology/77_INDEPENDENT_FINAL_ACCEPTANCE_REPORT.md)  
**Runtime Tooling:** Node.js `v26.15.0` · npm `11.21.3` · Vite `5.4.21` · PostgreSQL parser `17.8` (local WASM) · PGlite (PG `17` engine, local WASM) · Headless Chrome (`playwright-core`)

> [!IMPORTANT]
> ## Release Decision: **CONDITIONAL PASS** (Local Engineering Complete; Hosted & Owner Blockers Remain)
> Every defect identified in **Report 75**, **Report 77 (`B1`–`B7`)**, and **10 additional real bugs** discovered during this remediation has been fixed locally and verified across **51/51 regression scripts**, **13/13 PG 17.8 SQL parses**, **10/10 PGlite end-to-end DB simulations**, **25/25 Chrome E2E trek routes + 4/4 offline unknown-trek `noindex` checks**, **122/122 RPC contract checks**, **Staging & Production builds**, and **secret scanning (0 blocking findings)**.
>
> **Production deployment is NOT yet approved** until the documented hosted/owner gates in **§8** are cleared (Staging PITR/backup decision, hosted SQL `102A`→`111` execution + live `get_trek_rating_summary` check, owner-verified `Without Transport` fares, Edge Function redeploys, live Staging QA across Auth/Razorpay/Email/MFA/Realtime, dependency advisory upgrade decision, and `seo-phase-2` / `seo-sprint-a` worktree merge reconciliation).

> [!NOTE]
> **Safety Boundary Confirmation:** Zero hosted SQL executed against Staging (`uygidabjpzbcmmgwnrku`) or Production (`nyeuhreixmpajemmhhwb`). Zero Vercel deployments, Edge Function deployments, Auth setting changes, Git commits, pushes, merges, resets, or reverts. Both separate SEO worktrees and `docs/digital-growth/` remain completely untouched.

---

## 1. Executive Summary

| Dimension | Status | Evidence Summary |
|---|:---:|---|
| **Local Remediation (Report 75 + Report 77 `B1`–`B7` + 10 new bugs)** | **PASS** | All code, SQL (`110`/`110V`/`110R`, `111`/`111V`/`111R`), and test fixes implemented locally |
| **Regression Suite (`scripts/test_*.mjs`)** | **PASS (local)** | **`51/51` exit `0`**, `0` failures, **`5` internal `SKIP` lines** (listed verbatim in §4; not counted as passes) |
| **SQL Syntax & PGlite Simulation (PG `17`)** | **PASS (local)** | **`13/13`** PG `17.8` parse OK · **`10/10`** PGlite end-to-end assertions incl. repeated `110R`/`111R` rollbacks |
| **Headless Chrome E2E (Local Staging Build, Offline)** | **PASS (local)** | **`25/25`** treks · **`4/4`** offline unknown-trek `noindex` & client-nav checks · **`0px`** mobile overflow · **`0`** pageErrors · **`0`** unverified claim hits |
| **Builds & Secret Scan** | **PASS (local)** | Staging & Production builds exit `0` (`217` prerendered pages, `217` sitemap URLs) · `scan:secrets`: `1,494` files, `0` blocking findings (`1` INFO publishable key) |
| **RPC Contract Integrity** | **PASS (local)** | `check_rpc_contracts.mjs`: `122` unique RPCs called, `413` SQL functions defined (`332` code files, `311` SQL files) |
| **Dependency Audit (`npm audit`)** | **WARN (owner decision)** | Runtime (`--omit=dev`): `2` (`react-router` high, `react-router-dom` moderate) · All deps: `4` (`vite` critical, `esbuild` moderate + 2 above); all require SemVer-major upgrades |
| **Hosted Staging DB / Edge / Auth / Payments / Email** | **BLOCKED (hosted)** | Untested in this run; held on owner backup/SQL/deploy approvals (§6, §8) |
| **Hosted Production (`nyeuhreixmpajemmhhwb`)** | **UNTOUCHED** | Zero reads, writes, deploys, or config changes |

---

## 2. Finding-by-Finding Remediation Table

Covers **all Report 75 findings**, **all Report 77 blockers (`B1`–`B7`)**, and **all 10 newly discovered real defects**.

| ID | Origin | Severity | Finding | Root Cause | Fix Implemented | Local Verification | Hosted Status |
|---|---|---|---|---|---|---|---|
| **R75-P0-1** | 75 §2 / 77 §2 | P0 | Regular treks sent to Step-90 campaign RPC raised `22023` | `isCampaignVariantTrek()` used `id.includes('new-year-2027')` substring matching; campaign RPC rejects non-seeded treks | Removed substring check in [transportOptions.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/transportOptions.js); checks explicit metadata only (`isCampaignVariant === true`, `variantPricing?.isCampaignPackage === true`, non-empty `serverPackages`). [NewYear2027CampaignSection.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/NewYear2027CampaignSection.jsx) passes `hasServerPackages` explicitly | `test_remediation_78` #6, `test_reviews_routes_transport` (`12/12`), `test_booking_payment_journey` (`7/7`) — **PASS** | **BLOCKED** (not deployed) |
| **B1 / R75-P1-2** | 77 §1, §6, §11 | **P0** | Configured `Without Transport` for regular treks silently inherited `With Transport` server quote, DB row, PDF amount, and payment | SQL `111` added columns + orphan resolver with zero callers; `buildBookingRequest` omitted `package_variant`; Step-70 RPC & `preview_booking_pricing_variant` ignored variants for non-campaign treks | Wired `fn_resolve_trek_variant_price` into internal `_booking_quote_variant(...)` (full Step-66 coupons; promo for `with_transport` only), `preview_booking_pricing_variant` (same 6-arg sig), `customer_submit_booking_request` (same 1-arg `jsonb` sig; forces `self_arrival`, persists `package_variant` + `package_price_breakdown` + authoritative quote), `trg_bookings_variant_from_enquiry` (propagates to `bookings`, manager-only edits), and dynamic `customer_booking_overview()` in [111_TREK_TRANSPORT_VARIANT_PRICING.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/111_TREK_TRANSPORT_VARIANT_PRICING.sql). Updated [bookingRequest.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/bookingRequest.js), [bookingService.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/bookingService.js), [BookingModal.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/BookingModal.jsx), [MyBookingsPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/MyBookingsPage.jsx), [TicketBookingManagementView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/TicketBookingManagementView.jsx) | PGlite `111` E2E (`₹2,500` With / `₹1,800` Without, tampered client price ignored, duplicate idempotent, `bookings` trigger, `42501` guard, `MIN2000` coupon rules) + `test_remediation_78` #1–#5, #7 — **PASS** | **BLOCKED** (SQL `111` pending) |
| **R75-P1-3 / P1-4** | 75 §2 / 77 §2 | P1 | Unconfigured `Without Transport` could be submitted or leak `With Transport` fare into payload/PDF | Missing disabled guard & fallback to `trek.priceInr` / `sellingPaise` | Hero button disabled (`On enquiry — Price not configured`, [TrekItineraryPage.jsx:948](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/TrekItineraryPage.jsx#L948)); `BookingModal` disables submit + blocks `variantUnitInr` fallback; `submitCustomerEnquiry` rejects unconfigured options before any RPC and uses server quote for PDF | `e2e_78_full.mjs` (`25/25` disabled + zero `₹` leak), `test_remediation_78` #1, #5 — **PASS** | **BLOCKED** (not deployed) |
| **B2** | 77 §1, §4, §7, §11 | **P1** | SQL `110` failed (`42P13`) on Step-45 DB where `get_trek_rating_summary(text)` returns `TABLE(...)`, and counted `editorial`/`guest` rows with 2-dp rounding | Repo Step-45 (`45_REVIEW_APPROVAL_AND_PUBLICATION_FIX.sql:368-386`) defines `RETURNS TABLE (trek_id text, average_rating numeric, review_count integer)`, `source = 'customer'`, 1-dp rounding; `110` switched to `jsonb` and dropped the source filter | [110_REVIEW_SOFT_DELETE_AND_AUDIT.sql:50-58](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/110_REVIEW_SOFT_DELETE_AND_AUDIT.sql#L50-L58) adds a fail-closed pre-DDL signature gate checking `pg_get_function_result(...)`, preserves exact Step-45 `TABLE` signature, `t.source = 'customer'`, and `round(avg(t.rating)::numeric, 1)` + `deleted_at is null`, and adds `deleted_at is null` defense-in-depth to `testimonials_public_read`. Upgraded `110V` to **6 checks** | PGlite `110` on Step-45 `TABLE` signature + rerun + `110V` `6/6` + mismatch abort BEFORE DDL + `test_remediation_78` #14 — **PASS** | **BLOCKED** (live Staging sig check + SQL `110` pending) |
| **B3 / R75-P1-5** | 75 §2 / 77 §7, §11 | P2 | `110R` restored nonexistent `jsonb` rating summary and failed on a 2nd rollback run when soft-deleted rows remained | CHECK-narrowing check inspected existence of `deleted_at` column instead of `moderation_status = 'deleted'` rows | Updated [110R_REVIEW_SOFT_DELETE_ROLLBACK.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/110R_REVIEW_SOFT_DELETE_ROLLBACK.sql) to restore exact Step-45 `TABLE` `get_trek_rating_summary` + Step-96 RPCs + `testimonials_public_read`, and check `moderation_status = 'deleted'` directly | PGlite **`110R` run #1 AND run #2** succeed cleanly with soft-deleted rows retained + `test_remediation_78` #14 — **PASS** | **BLOCKED** (SQL `110` pending) |
| **B4** | 77 §5, §11 | P2 | Unknown trek URL appeared indexable when backend was offline (`isLive === false`) | Noindex effect in `TrekItineraryPage.jsx` gated on `&& isLive` | Removed `&& isLive`; guard now fires on `!loading && !detail`, sets `meta[name="robots"][data-trek-guard="1"]` to `noindex, follow`, strips `canonical`/`hreflang="en-IN"`/`og:url`/`script[type="application/ld+json"][data-seo-path]`, re-asserts once on `setTimeout(..., 0)` against parent `SeoManager`, and cleans up on valid trek navigation ([TrekItineraryPage.jsx:122-140](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/TrekItineraryPage.jsx#L122-L140)) | Chrome `e2e_78_full.mjs`: `unknown_direct_offline`, `unknown_refresh_offline`, `removed_slug_offline` (all `noindex, follow`, `0` canonical/hreflang/og:url/ldSeo) + `unknown_to_valid_client_nav` (`canonical` restored, `robots: null`) — **PASS** | **BLOCKED** (not deployed) |
| **B5** | 77 §6, §11 | P2 (content) | Generic unverified default inclusion text (`"meals, stay & permits"`) shown on all treks | Hardcoded default string in `transportOptions.js` | Replaced default in [transportOptions.js:111-113](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/transportOptions.js#L111-L113) with neutral wording (`"Transport included for this package. Specific inclusions (meals, stay, permits, and pickup points) vary by trek — verify in the itinerary and inclusions sections below."`). Also cleaned `seasonalCampaignCatalog.js` & `HomestaysPage.jsx` (see **NEW-10**) | Chrome `e2e_78_full.mjs` (`unverifiedClaims=0` across all 25 treks) + `test_remediation_78` #13 — **PASS** | **BLOCKED** (owner per-trek verified copy pending, §7) |
| **B6** | 77 §6, §11 | P2 | Admin `PriceEditor` performed an unaudited post-RPC client `trek_pricing` upsert (could overwrite `original/selling_price_paise` incl. `0` and bypass closed-trip protection) | `persistVariantPricing()` upserted directly after `admin_save_trek_pricing` | Removed post-RPC upsert completely. Added atomic `public.admin_save_trek_pricing_with_variants(jsonb)` in SQL `111` (RBAC, positive price validation, `expected_updated_at` `40001` optimistic concurrency, `status <> 'closed'` preservation, `audit_log` `pricing.variants.update`). Wired [useAdminCatalogue.js:190-232](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/useAdminCatalogue.js#L190-L232) & [PriceEditor.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/PriceEditor.jsx) with `savingRef` double-submit guard and explicit pre-111 `warning` toast | PGlite atomic admin RPC (RBAC, `40001`, closed preservation) + `test_remediation_78` #9, #10 + `test_admin_catalogue_and_pricing` — **PASS** | **BLOCKED** (SQL `111` pending) |
| **B7** | 77 §2, §11 | P3 | `id.includes('new-year-2027')` risked triggering Step-90 `22023` on future campaigns | Substring heuristic instead of explicit server flag | Covered by `R75-P0-1` fix above; Gokarna NY27 & bare `kudremukh-new-year-2027` without `serverPackages` return `false` | `test_remediation_78` #6 + `test_reviews_routes_transport` (`12/12`) — **PASS** | **BLOCKED** (not deployed) |
| **R75-P2-6** | 75 §2 / 77 §2 | P2 | 3 failing suites in the `50`-script directory (`test_ny27_variants_certificates_batches`, `test_operations_extension`, `test_security_remediation_sprint`) | Label rename + 2 stale mock/regex expectations (verified not assertion-weakening in Report 77 §2) | Preserved `Package Transport Variant` suffix ([BookingModal.jsx:761](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/BookingModal.jsx#L761)); updated mock/regex accurately | Full `51/51` regression suite PASS post-final-edit (`task-6808`) — **PASS** | N/A |
| **NEW-1** | Discovery 78 | **P1** | **Modal-trap bug:** `BookingModal.closeAll()` blocked closing modal when unconfigured `Without Transport` was selected | Accidental `if (!activeOptionBookable) return;` inside `closeAll()` | Removed guard from `closeAll()` ([BookingModal.jsx:426](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/BookingModal.jsx#L426)) | `test_remediation_78` #11 — **PASS** | **BLOCKED** (not deployed) |
| **NEW-2** | Discovery 78 | **P1** | **`ReferenceError: applied is not defined` crash** on `TrekItineraryPage` whenever a coupon applied | Bare `applied?.coupon_code` instead of `couponState.applied?.coupon_code` | Fixed to `{couponState.applied?.coupon_code}` ([TrekItineraryPage.jsx:875](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/TrekItineraryPage.jsx#L875)) | `test_remediation_78` #11 — **PASS** | **BLOCKED** (not deployed) |
| **NEW-3** | Discovery 78 | **P1** | **React Rules-of-Hooks violation** on `TrekItineraryPage` when switching unknown ↔ valid trek | `transportOptions` and `variantQuote` `useMemo` hooks placed after early returns | Moved all `useMemo` hooks unconditionally above early returns ([TrekItineraryPage.jsx:146-176](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/TrekItineraryPage.jsx#L146-L176)) | `test_remediation_78` #11 + Chrome `unknown_to_valid_client_nav` (`0` pageErrors) — **PASS** | **BLOCKED** (not deployed) |
| **NEW-4** | Discovery 78 | **P1** | **Admin billing leak:** `TicketCreationForm` ignored `quote_final_paise` and prefilled catalogue `With Transport` fare when converting a `Without Transport` enquiry | Fallback prioritized `matchedTrek?.priceInr * traveller_count` | Prefers `preselectedEnquiry.quote_final_paise / 100` ([TicketCreationForm.jsx:78-79](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/TicketCreationForm.jsx#L78-L79)); shows `package_variant` badge + server quote and passes `packageVariantLabel` to PDF ([TicketCreationForm.jsx:225](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/TicketCreationForm.jsx#L225)) | `test_remediation_78` #12 — **PASS** | **BLOCKED** (not deployed) |
| **NEW-5** | Discovery 78 | **P1** | **Public-vs-Admin `trek_pricing` tier mismatch:** `cms.js` picked `'standard'`, `unifiedCatalog.js` picked `'default'`, SQL `111` previously favored `'standard'` | Divergent tie-break logic across layers | Standardized across [cms.js:189](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/cms.js#L189), [unifiedCatalog.js:222](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/unifiedCatalog.js#L222), `PriceEditor.jsx`, and SQL `111`: **`default` (2) > `standard` (1) > newest `updated_at`** | PGlite `default` > stale `standard` + `test_remediation_78` #12 — **PASS** | **BLOCKED** (SQL `111` pending) |
| **NEW-6** | Discovery 78 | P2 | **Google OAuth redirect data loss:** `savePendingBookingTrek()` dropped `isCampaignVariant`, `serverPackages`, `pricingTier`, `packageOptionBookable`, `transportDetails`, `selfArrivalReportingPoint` | Incomplete field whitelist persisted to `sessionStorage` | Extended `savePendingBookingTrek()` in [bookingService.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/bookingService.js) to preserve all variant & pricing fields across OAuth redirect | `test_remediation_78` #8 — **PASS** | **BLOCKED** (live OAuth QA pending) |
| **NEW-7** | Discovery 78 | P2 | **PDF truncation bug:** `(Without Transport)` sliced to `(Without Tra` (32-char `rightMeta` cap) | Packed trek name + variant into truncated single column | Moved `Package Option` onto its own dedicated line ([pdfDocument.js:239](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/pdfDocument.js#L239)) | `test_remediation_78` #1 (`14/14`) — **PASS** | **BLOCKED** (not deployed) |
| **NEW-8** | Discovery 78 | P2 | **`isMissingSchema` bug in `useAdminCatalogue.js`:** `err?.message \|\| err?.code` skipped `err.code === 'PGRST202'` whenever `message` was non-empty | Logical OR dropped `err.code` | Combined both: `` `${err?.code || ''} ${err?.message || err || ''}` `` in [useAdminCatalogue.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/useAdminCatalogue.js) | `test_remediation_78` #10 — **PASS** | **BLOCKED** (not deployed) |
| **NEW-9** | Discovery 78 | P2 | **Pre-111 Step-70 silent-ignore guard:** On a pre-111 DB, Step-70 `customer_submit_booking_request` would silently ignore `package_variant` | No client capability or post-submit echo check | `submitCustomerEnquiry` pre-verifies `fn_resolve_trek_variant_price` before regular-trek `without_transport` submission (fails closed if `PGRST202`), verifies returned `package_variant === 'without_transport'`, and detects stale `displayedUnitPricePaise` vs authoritative quote (`priceChanged` notice, [BookingModal.jsx:525](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/BookingModal.jsx#L525)) | `test_remediation_78` #3, #4 — **PASS** | **BLOCKED** (not deployed) |
| **NEW-10** | Discovery 78 | P2 (content) | Generic unverified inclusion fallbacks in `seasonalCampaignCatalog.js` (Kudremukh NY27) and `HomestaysPage.jsx` | Hardcoded fallback arrays (`'Meals'`, `'Mullodi Homestay'`, `'Permits'`, `'Traditional trail meals included'`) | Kudremukh NY27 falls back to `KUDREMUKH_BASE.included \|\| []`; `HomestaysPage.jsx` uses `'Stay & meal inclusions confirmed on enquiry'` (Gokarna NY27 approved copy kept intact per `test_trending_gokarna_campaign.mjs`) | `test_remediation_78` #13 + `test_trending_gokarna_campaign` — **PASS** | **BLOCKED** (owner content review) |

---

## 3. Technical Area Status Matrix

| Area | Local Status | Hosted Status | Notes & Verified Evidence |
|---|:---:|:---:|---|
| **Frontend & Routing** | **PASS** | **BLOCKED** | `25/25` trek pages render cleanly with `1` H1, self-canonical, `0px` mobile overflow (`375×812`), `0` pageErrors, Rules-of-Hooks & `applied` bugs fixed |
| **Backend & Edge Functions** | **PASS (local)** | **BLOCKED** | `10` Edge Function files modified locally (`admin-secure-ops`: `6` files, `payment-gateway`: `3` files, `whatsapp-messaging`: `1` file; `484+` / `187-` lines) — **none deployed** |
| **Database & SQL (`102A`–`111`)** | **PASS (local)** | **BLOCKED** | `13/13` PG `17.8` parse OK, `10/10` PGlite sim PASS, `122` RPCs matched to `413` SQL definitions; hosted Staging held on backup/PITR gate |
| **Booking Lifecycle** | **PASS (local)** | **BLOCKED** | Regular vs campaign cleanly separated; `self_arrival` forced & disabled on `without_transport`; OAuth redirect preserves full trek/variant state; idempotent duplicate handling verified |
| **Transport Pricing & Coupons** | **PASS (local)** | **BLOCKED** | `default` > `standard` > newest aligned everywhere; `fn_resolve_trek_variant_price` + `_booking_quote_variant` enforce Step-66 coupon eligibility (`MIN2000` tested in PGlite); zero invented fares |
| **PDF & Admin Ticketing** | **PASS (local)** | **BLOCKED** | Dedicated `Package Option` row fixes `(Without Tra` truncation; `TicketCreationForm` & `MyBookingsPage` show `package_variant` badge and prefer server `quote_final_paise` |
| **Payments (`payment-gateway`)** | **PASS (local)** | **BLOCKED** | [handler.ts:171,190](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/functions/payment-gateway/handler.ts#L171-L190) deliberately ignores client `amount`/`amount_paise` and charges `prep.amount_paise` from `svc_payment_prepare_order`; live Razorpay test mode not exercised |
| **Reviews & Moderation** | **PASS (local)** | **BLOCKED** | Consent separation, `source='customer'` 1-dp rating summary, `TABLE` signature gate, MFA soft-delete, `deleted_at IS NULL` RLS defense-in-depth, repeated `110R` safety; live row `74be9b35-…` awaits owner decision |
| **Admin Control Room** | **PASS (local)** | **BLOCKED** | Atomic `admin_save_trek_pricing_with_variants` RPC, `40001` optimistic concurrency, `savingRef` double-submit guard, closed-trip protection, pre-111 warning toast |
| **Security & Secrets** | **PASS (local)** / **WARN (deps)** | **BLOCKED** | `scan:secrets`: `1,494` files, **`0` blocking findings** (`1` INFO publishable key); IAM, SQLi/RLS, security sprint suites all pass. `npm audit` lists `2` runtime / `4` total advisories requiring major upgrades (§4) |
| **SEO (Technical Guardrails)** | **PASS (local)** | **BLOCKED** | `217` prerendered HTML pages + `217` sitemap URLs; offline-safe unknown-trek `noindex, follow` + canonical/hreflang/og:url/JSON-LD stripping verified in Chrome; `seo-phase-2`/`sprint-a` merges still pending (§8) |
| **Performance & Bundle** | **WARN (media weight)** | **NOT TESTED** | Largest chunks (production build): `index-*.js` `846.92 kB` (`249.17 kB` gzip, Rollup `>800 kB` warning), `andhraPradeshItineraries-*.js` `385.74 kB` (`79.09 kB` gzip), `stateTourism-*.js` `255.89 kB` (`73.78 kB` gzip), `supabase-vendor-*.js` `210.49 kB` (`54.55 kB` gzip), `index-*.css` `182.66 kB` (`30.24 kB` gzip). **`public/` totals `164.39 MB`** — top raw assets: `Kudremukh Trek.mp4` (`19.81 MB`), `green_hilltop.mp4` (`13.36 MB`), `images/blue-sky-ridge.jpg` (`11.49 MB`), `tags-background.mp4` (`10.48 MB`), `images/green-ridge.jpg` (`9.45 MB`), `images/forest-stream.jpg` (`7.15 MB`), `Horanadu GOD VIEW.webp` (`6.79 MB`), `images/cliff-summit.jpg` (`5.08 MB`), `images/waterfall.jpg` (`4.04 MB`), `Bandaje Falls Trek.mp4` (`3.72 MB`), `images/ridge-peak.jpg` (`3.44 MB`), `Kumara Parvatha Trek.mp4` (`3.40 MB`), `Hanging-Bridge-in-Kalasa 1.png` (`3.04 MB`), `kalasheshwar GOD .png` (`3.01 MB`), `Netravati Peak Trek.mp4` (`2.82 MB`). Compression/WebP transcoding recommended outside this remediation |
| **Automated Testing** | **PASS (local)** | N/A | `51/51` scripts, `14/14` in `test_remediation_78.mjs`, `13/13` PG `17.8` parse, `10/10` PGlite, `25/25` Chrome E2E + `4/4` offline checks |

---

## 4. Exact Verification & Test Evidence (Post-Final-Edit Runs)

All runs below executed **after** the final edits (`pdfDocument.js`, `useAdminCatalogue.js`, `TrekItineraryPage.jsx`, `110*`, `111*`) from the main repository root (unless noted).

1. **Full Regression Suite (`scripts/test_*.mjs`, executed sequentially from repo root):**
   - Result: **`51/51 PASS, 0 FAIL, 5 internal SKIP lines`** (exit `0`, ~26s; note: `test_remediation_78.mjs` = `14/14 PASS`).
   - **Verbatim internal `SKIP` lines (NOT counted as passes):**
     - `test_backend_steps_58_64.mjs`: `SKIP: 5.2 PostgreSQL simulation (set CATALOGUE_SQL_SIM to the harness folder to run it)`
     - `test_booking_consent_hardening.mjs`: `SKIP  database simulation (PGlite, chain 01–45 + step 47 / 47R / 48 / 49)`
     - `test_catalogue_coupons_campaigns.mjs`: `SKIP: 5.1 PostgreSQL simulation (set CATALOGUE_SQL_SIM to the harness folder to run it)`
     - `test_review_moderation.mjs`: `SKIP  database simulation (PGlite, real migration chain + step 45/46/45R)`
     - `test_theme_scheduler.mjs`: `SKIP: C1. SQL get_site_theme_state() agrees with the JS resolver (PGlite simulation)`
2. **PostgreSQL `17.8` Syntax Parse (`parse_78.mjs`, local WASM):**
   - Result: **`PG 17.8 PARSE: 13 OK, 0 FAIL`** — `102A` (`6` stmts), `104` (`28`), `105` (`13`), `106` (`8`), `107` (`9`), `108` (`7`), `109` (`13`), `110` (`24`), `110V` (`1`), `110R` (`22`), `111` (`29`), `111V` (`1`), `111R` (`23`).
3. **Full PGlite PG `17` Simulation (`sim_110_111_full.mjs`, local WASM):**
   - Result: **`10 passed, 0 failed`** (exit `0`):
     - `110` forward on Step-45 `TABLE` signature + idempotent rerun + `110V` `6/6`
     - `110` rating summary excludes `editorial`, `guest`, and unconsented rows; rounds to `1 dp`
     - `110` consent masking, MFA soft-delete, cooldown clear, audit log, double-delete `P0002`, anon lock
     - **`110R` run #1 AND run #2** (repeated rollback) keep soft-deleted rows & restore exact Step-45 signature
     - `110` fails closed BEFORE any DDL when `get_trek_rating_summary` returns mismatched `jsonb`
     - `111` forward + idempotent rerun + `111V` `7/7`
     - `111` atomic `admin_save_trek_pricing_with_variants` sets `₹2,500` With / `₹1,800` Without, enforces RBAC, `40001` concurrency & `closed` preservation
     - `111` `fn_resolve_trek_variant_price` & `preview_booking_pricing_variant` handle all positive/negative cases
     - `111` `customer_submit_booking_request` E2E: tampered price ignored, duplicate idempotent, variant propagated to `bookings`, manager-only edit, payment amount = `₹1,800`
     - **`111R` run #1 AND run #2** (repeated rollback) restore pre-111 RPCs cleanly & keep all rows
4. **RPC Contract Check (`node scripts/check_rpc_contracts.mjs`):**
   - Result: **`PASS`** — `Scanned 332 code files and 311 SQL files. Unique RPCs called: 122; SQL functions defined: 413; In Production SQL: 105; Staging-only RPCs: 66`.
5. **Headless Chrome E2E (`e2e_78_full.mjs`, local staging `dist/`, all external requests aborted):**
   - Result: **`25/25 treks | 4/4 offline unknown-trek checks | mobileOverflow=0 | pageErrors=0 | unverifiedClaims=0 | blockedFetchConsole=1469`** (exit `0`).
   - All `25` static treks verified at `1366×900` (direct load, H1, canonical, `With Transport` `₹` price, `Without Transport` `"On enquiry"` + disabled button + zero `₹` leak, restore `With Transport`, refresh) and `375×812` (`0px` horizontal overflow on all `25/25`).
   - `unknown_direct_offline`, `unknown_refresh_offline`, `removed_slug_offline`: `robots="noindex, follow"`, `canonical=0`, `hreflang=0`, `ogUrl=0`, `ldSeo=0`.
   - `unknown_to_valid_client_nav` (`/experiences/no-such-trek-audit78` → `/experiences/kudremukh`): `robots=null`, `canonical="https://antharikshatrekkers.com/experiences/kudremukh"`, `h1="Kudremukh Trek"`.
   - Note: `blockedFetchConsole=1469` reflects expected `ERR_FAILED` aborts from offline route interception blocking Supabase/font/CDN origins; re-verify console cleanliness live on Staging.
6. **Builds (with `SITEMAP_OFFLINE=1`):**
   - `npm.cmd run build:staging`: **exit `0`**, `2,165` modules, `16.79s`, `217` static SEO pages, `217` sitemap URLs (`pages 20, treks 25, explorer 11, state guides 8, state destinations 124, itineraries 29`).
   - `npm.cmd run build:production`: **exit `0`**, `2,165` modules, `24.30s`, `217` static SEO pages, `217` sitemap URLs.
7. **Secret Scan (`npm.cmd run scan:secrets`):**
   - Result: **`Scanned 1494 files. 1 distinct finding(s); 0 blocking (CRITICAL/HIGH).`** (`INFO: supabase_publishable_key`, public by design).
8. **Dependency Audit (`npm audit`, captured in `task-6758` — no `package.json`/`package-lock.json` changes since):**
   - Production deps (`--omit=dev`): **`2` vulnerabilities** (`1` moderate `react-router-dom` `6.0.0-alpha.0 - 7.17.0`, `1` high `react-router` `6.0.0 - 7.18.2`; advisories `GHSA-wrjc-x8rr-h8h6`, `GHSA-337j-9hxr-rhxg`, `GHSA-7m2v-44vx-v55w`, `GHSA-x8j4-g9rr-8j87`). Fix requires SemVer-major `react-router-dom@7.18.8`.
   - All deps (incl. dev): **`4` vulnerabilities** (`2` moderate, `1` high, `1` critical — adds `vite <=6.4.5` critical & `esbuild <=0.24.2` moderate; fix requires SemVer-major `vite@8.4.5`).
   - **Action:** Do NOT force-upgrade in this task; schedule a dedicated breaking-change upgrade PR with full router/build regression QA.

---

## 5. Known Failure Context (Zero Unresolved Failures)

- An initial un-scoped PowerShell run (`task-6793`) executed from `D:\AT` rather than the nested repo root and reported `31/51` (failing relative paths like `.agents/skills/...`). Re-running from `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`task-6808`) passed **`51/51`**.
- An initial `e2e_78_full.mjs` run (`task-6784`) asserted `'Kudremukh Peak Trek'` instead of the actual catalog name `'Kudremukh Trek'`; correcting the test expectation yielded **`25/25` + `4/4` exit `0`** (`task-6810`).

---

## 6. Staging SQL Migration Order, Pre-Checks & Rollback Plan

**Target ONLY:** Staging `uygidabjpzbcmmgwnrku` · **NEVER execute on Production `nyeuhreixmpajemmhhwb`.**  
All files live in [ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/).  
**Do NOT begin until the Staging backup / PITR recovery-point decision in §8 is approved.**

```text
1. 102A_FIX_CHR0_RUNTIME_BUG.sql                       → 102V_OPS_EVIDENCE_STORAGE_HARDENING_VERIFICATION.sql
2. 104_STAGING_REVIEW_GUARD_AND_BODY_FIX.sql           → 104V_STAGING_REVIEW_GUARD_AND_BODY_VERIFICATION.sql
3. 105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql   → 105V_CERTIFICATE_BATCH_LOCKDOWN_VERIFICATION.sql
4. 106_VARIANT_ENQUIRY_CONTACT_CONSENT.sql             → 106V_VARIANT_ENQUIRY_CONTACT_CONSENT_VERIFICATION.sql
5. 107_SECURITY_ADVISOR_HARDENING.sql                  → 107V_SECURITY_ADVISOR_HARDENING_VERIFICATION.sql
6. 108_COUPON_DIAGNOSTICS_AND_GUARDS.sql               → 108V_COUPON_DIAGNOSTICS_VERIFICATION.sql
7. 109_PHASE2_BACKEND_SCHEMA_FIXES.sql                 → 109V_PHASE2_BACKEND_SCHEMA_VERIFICATION.sql
8. [READ-ONLY PRE-CHECK]:
     SELECT pg_get_function_result('public.get_trek_rating_summary(text)'::regprocedure);
   Expected: TABLE(trek_id text, average_rating numeric, review_count integer)
   (If different, STOP — 110 will abort before any DDL.)
9. 110_REVIEW_SOFT_DELETE_AND_AUDIT.sql                → 110V_REVIEW_SOFT_DELETE_VERIFICATION.sql (expect 6/6)
10. 111_TREK_TRANSPORT_VARIANT_PRICING.sql             → 111V_TREK_TRANSPORT_VARIANT_PRICING_VERIFICATION.sql (expect 7/7)
```

- **Note on `103`:** Previously executed on Staging per [README.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/README.md); `100`–`101` and `96`–`99` also previously executed & verified by owner.
- **Rollback scripts** (reverse order, stored under `PENDING_EXECUTION/ROLLBACKS/`): `111R` → `110R` → `109R` → `108R` → `107R` → `106R` → `105R` → `104R` → `102R`. Both `110R` and `111R` are verified safe across repeated executions (`run #1` and `run #2`) in PGlite and preserve existing data/audit rows.
- **Dependencies:** `110` depends on Steps `45, 96, 98, 103, 104`. `111` depends on Steps `43, 50, 66, 68, 70` (optional Step `90` preserved dynamically when present).

---

## 7. Complete 25-Trek Owner-Confirmation Register

Extracted verbatim from static catalogue audit (`audit_25_treks.mjs` → `trek25_audit.json`). **All 25/25 treks** have `duration`, `difficulty`, `distance`, `altitude`, `bestSeason`, `fromBangalore`, `itinerary`, `image`, and `TREK_PRICES` (`With Transport`), **0/25** have verified `excluded` lists, **1/25** (`kudremukh`) has `story`, and **1/25** (`netravati`) has `included`/`pickupPoints`/`thingsToCarry`/`knowBeforeYouGo`/`faqs`/`policies`. **Zero `Without Transport` fares are configured or invented** — owner must supply approved fares + verified inclusions/exclusions/permits before enabling checkout for `Without Transport`.

| # | Slug | Name | With Transport (₹) | Without Transport | `story` | `included` | `excluded` | `pickupPoints` | `thingsToCarry` | `knowBeforeYouGo` | `faqs` | `policies` | Permit in Itin? | Stay in Itin? |
|---:|---|---|---:|:---:|:---:|---:|---:|---:|---:|---:|---:|:---:|:---:|:---:|
| 1 | `kudremukh` | Kudremukh Trek | 4,499 | Owner input | Yes | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |
| 2 | `kodachadri` | Kodachadri Trek | 4,799 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |
| 3 | `tadiandamol` | Tadiandamol Trek | 3,699 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |
| 4 | `kumara-parvatha` | Kumara Parvatha Trek | 4,999 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | Yes | Yes |
| 5 | `netravati` | Netravati Peak Trek | 4,499 | Owner input | No | 8 | 0 | 4 | 16 | 17 | 3 | Yes | No | Yes |
| 6 | `skandagiri` | Skandagiri Sunrise Trek | 1,899 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | No |
| 7 | `kunti-betta` | Kunti Betta Night Trek | 2,199 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |
| 8 | `ettina-bhuja` | Ettina Bhuja Trek | 3,799 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | No |
| 9 | `mullayanagiri` | Mullayanagiri Trek | 3,499 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |
| 10 | `narasimha-parvatha` | Narasimha Parvatha Trek | 4,699 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |
| 11 | `gokarna` | Gokarna Beach Trek | 4,899 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |
| 12 | `bandaje` | Bandaje Falls Trek | 4,100 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |
| 13 | `kurinjal` | Kurinjal Peak Trek | 3,899 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | Yes | Yes |
| 14 | `ballalarayana-durga` | Ballalarayana Durga Trek | 4,299 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |
| 15 | `gangadikal` | Gangadikal Peak Trek | 3,999 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | Yes | No |
| 16 | `valikunja` | Valikunja Trek | 3,999 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | Yes | No |
| 17 | `seethabumi` | Seethabumi Peak Trek | 4,199 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | Yes | No |
| 18 | `baba-budangiri` | Baba Budangiri Trek | 3,499 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | No |
| 19 | `kemmangundi-z-point` | Kemmangundi Z-Point Trek | 3,299 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | No |
| 20 | `deviramma-betta` | Deviramma Betta Trek | 3,399 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | No |
| 21 | `kyatanamakki` | Kyatanamakki Hill Trek | 3,299 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |
| 22 | `chikmagalur-backpacking` | Chikmagalur Backpacking | 6,499 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |
| 23 | `coorg` | Coorg Adventure Trek | 6,999 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |
| 24 | `wayanad` | Wayanad Expedition | 7,299 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |
| 25 | `manali` | Manali Adventure Expedition | 18,999 | Owner input | No | 0 | 0 | 0 | 0 | 0 | 0 | No | No | Yes |

*(Note: All `25/25` itineraries mention meals & transport in itinerary prose; confirm actual verified per-trek inclusion/exclusion lists & forest permit rules before publishing.)*

---

## 8. Worktree Integration & Conflict Register + Remaining Owner Blockers

### Worktree State (All Verified Untouched)
| Checkout | Branch / HEAD | Dirty Entries | Overlap with `main` Uncommitted Changes |
|---|---|---:|---|
| `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` | `main` @ `0aabbc8` | `156` status entries (`97` modified tracked files; `199` individual untracked files incl. dirs collapsed in `git status --short`) | Active engineering working tree |
| `D:\AT\anthariksha-seo-phase2` | `review/seo-phase-2` @ `d778a8e` | `5` dirty entries (`.gitignore`, `SEO_11`, `SEO_15`, `SEO_16`, `seo_preview_check.mjs`) | **Dirty files:** `0` overlaps. **Committed branch diff (`0aabbc8..d778a8e`):** overlaps `scripts/test_ny27_static_availability.mjs`, `src/components/CampaignPopup.jsx`, `src/components/FeaturedTreks.jsx`, `src/modules/design_team/home/DestinationExplorerCards.jsx`, `src/modules/themes/ExperienceCampaignBand.jsx` |
| `D:\AT\anthariksha-seo-sprint-a` | `review/seo-sprint-a` @ `d778a8e` | `13` dirty entries | Overlaps `src/modules/design_team/pages/ExperiencesPage.jsx` & `src/modules/design_team/home/NewYear2027CampaignSection.jsx`. **Duplicate `noindex` design:** `main` uses `TrekItineraryPage.jsx` (`data-trek-guard="1"`, offline-safe) while Sprint A uses `useTrekPageSeo.js` + `SeoManager.jsx` + `seo.js` |
| `docs/digital-growth/` | Inside main checkout | Untouched | Claude-owned; zero edits |

**Recommended Integration Order:**
1. Land `review/seo-phase-2` (`d778a8e` + its 5 entries) after resolving its Preview validation.
2. Reconcile `main` engineering fixes on top (resolving the 5 committed `d778a8e` overlapping files carefully to keep both WebP/media upgrades and `main`'s booking/route fixes).
3. Merge Sprint A, reconciling `ExperiencesPage.jsx`, `NewYear2027CampaignSection.jsx`, and **unifying to ONE offline-safe unknown-trek `noindex` mechanism** (either keeping `TrekItineraryPage.jsx`'s guard or folding its offline `!loading && !detail` rule into Sprint A's `useTrekPageSeo.js` + `seo.js`).

### Remaining Hosted Blockers & Owner Decisions
1. **Staging backup / PITR gate:** Previously observed `pitr_enabled: false`, `backups: []` on `uygidabjpzbcmmgwnrku`; confirm backup/export policy before running hosted SQL `102A`→`111`.
2. **Hosted SQL approval:** Run the live read-only `get_trek_rating_summary` check and execute `102A`→`111` sequentially with `*V` verification after each step (§6).
3. **`Without Transport` fares & verified trek inclusions:** Populate via Admin `PriceEditor` / catalogue only **after** SQL `111` is installed on Staging (§7).
4. **Edge Function redeploys:** `admin-secure-ops`, `payment-gateway`, and `whatsapp-messaging` (`10` locally modified files) require controlled Staging deploy & CORS/origin smoke checks.
5. **Live Hosted E2E QA (not yet run):** Customer email & Google OAuth redirect persistence, MFA Admin review moderation + Realtime refresh, `Without Transport` + `With Transport` booking → ticket → PDF → Razorpay test-mode payment, and email delivery (SMTP/Resend).
6. **Staging review row `74be9b35-9957-44e7-b54b-c040e44e2194`:** Currently `permission_granted = false` (hidden publicly by design); owner decides whether to soft-delete as test data (via `110`) or keep hidden.
7. **Dependency upgrade PR:** Schedule breaking-change SemVer-major upgrades for `react-router-dom@7.18.8` (runtime high/moderate) and `vite@8.4.5` (dev critical/moderate).
8. **Media optimization:** Compress/transcode `164.39 MB` of raw `public/` videos & JPEGs/PNGs (top file `19.81 MB`) and consider splitting the `846.92 kB` `index` chunk in a dedicated performance pass.

---

**Final Verdict:** **`CONDITIONAL PASS`** — local remediation and verification are complete with zero local failures; **do not deploy to Production** until the hosted Staging gates and owner decisions in **§8** are completed and independently re-accepted.

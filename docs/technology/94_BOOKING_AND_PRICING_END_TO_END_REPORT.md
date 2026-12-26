# 94 — Booking & Transport Pricing End-to-End Report

**Date:** 2026-12-24  
**Catalogue Count:** `25` active static treks in `src/data/trekCatalog.js` (`TREKS.length = 25`)

## 1. Fixes Applied in This Pass

| File | Fix |
|---|---|
| `src/lib/bookingService.js:294` | Campaign `without_transport` now throws explicitly on missing `customer_submit_booking_enquiry_variant` RPC (`PGRST202`) instead of falling through silently. |
| `src/lib/pricing.js:187,220` | Normalized `variant` (`trim().toLowerCase()`) before fail-closed `without_transport` checks. |
| `src/components/BookingModal.jsx:190` | Resets `packageVariant` and `transportPref` from the newly opened `trek.packageVariant` instead of retaining stale `prev.packageVariant`. |
| `src/modules/design_team/pages/PublicCmsPages.jsx:233` (`PricingPage`) | Passes `slug`, `region`, `priceInr`, `displayedUnitPricePaise`, `pricing`, `pricingTier`, `supportsTransportVariants: true`, `durationDays`, `departures` to `openBooking()`. |
| `src/modules/design_team/home/DestinationExplorerCards.jsx:154` | Passes `displayedUnitPricePaise`, `pricing`, `pricingTier`, `supportsTransportVariants: true`. |
| `src/modules/design_team/home/TrendingSeasonalTreks.jsx:170` | Passes `displayedUnitPricePaise`, `pricing`, `pricingTier`, `supportsTransportVariants: true`. |
| `src/modules/design_team/pages/HomestaysPage.jsx:303` | Passes `slug`, `region`, `priceInr`, `displayedUnitPricePaise`, `pricing`, `pricingTier`, `supportsTransportVariants: true`, `durationDays`. |
| `src/modules/design_team/pages/GokarnaNewYearPage.jsx:158` & `GokarnaNewYearCampaignBanner.jsx:57` | Passes `displayedUnitPricePaise`, `pricing`, `pricingTier`, `supportsTransportVariants: true`. |
| `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/111_TREK_TRANSPORT_VARIANT_PRICING.sql` | Fixed `int4` multiplication overflow (`bigint` check), `is_enabled = true` consistency in `preview_booking_pricing_variant`, idempotent replay payload (`package_variant`, `package_price_breakdown`), and persisted `audit_log` text values on `'closed'`. |

## 2. All 25 Static Treks — Pricing & Transport Matrix

Verified in headless Chrome (`e2e_78_full.mjs`, offline staging `dist/`): **25/25 PASS**. Every single trek displayed its verified `With Transport` ₹ fare, switched to `Without Transport` showing **`On enquiry`** with **zero invented ₹ figure** and a **disabled checkout button**, and restored `With Transport` cleanly.

| # | Trek Slug | With Transport (Static) | Without Transport | Checkout Guard |
|---:|---|---|---|---|
| 1 | `kudremukh` | ₹4,499 | On enquiry (unconfigured) | Disabled |
| 2 | `kodachadri` | ₹4,799 | On enquiry (unconfigured) | Disabled |
| 3 | `tadiandamol` | ₹3,699 | On enquiry (unconfigured) | Disabled |
| 4 | `kumara-parvatha` | ₹4,999 | On enquiry (unconfigured) | Disabled |
| 5 | `netravati` | ₹4,499 | On enquiry (unconfigured) | Disabled |
| 6 | `skandagiri` | ₹1,899 | On enquiry (unconfigured) | Disabled |
| 7 | `kunti-betta` | ₹2,199 | On enquiry (unconfigured) | Disabled |
| 8 | `ettina-bhuja` | ₹3,799 | On enquiry (unconfigured) | Disabled |
| 9 | `mullayanagiri` | ₹3,499 | On enquiry (unconfigured) | Disabled |
| 10 | `narasimha-parvatha` | ₹4,699 | On enquiry (unconfigured) | Disabled |
| 11 | `gokarna` | ₹4,899 | On enquiry (unconfigured) | Disabled |
| 12 | `bandaje` | ₹4,100 | On enquiry (unconfigured) | Disabled |
| 13 | `kurinjal` | ₹3,899 | On enquiry (unconfigured) | Disabled |
| 14 | `ballalarayana-durga` | ₹4,299 | On enquiry (unconfigured) | Disabled |
| 15 | `gangadikal` | ₹3,999 | On enquiry (unconfigured) | Disabled |
| 16 | `valikunja` | ₹3,999 | On enquiry (unconfigured) | Disabled |
| 17 | `seethabumi` | ₹4,199 | On enquiry (unconfigured) | Disabled |
| 18 | `baba-budangiri` | ₹3,499 | On enquiry (unconfigured) | Disabled |
| 19 | `kemmangundi-z-point` | ₹3,299 | On enquiry (unconfigured) | Disabled |
| 20 | `deviramma-betta` | ₹3,399 | On enquiry (unconfigured) | Disabled |
| 21 | `kyatanamakki` | ₹3,299 | On enquiry (unconfigured) | Disabled |
| 22 | `chikmagalur-backpacking` | ₹6,499 | On enquiry (unconfigured) | Disabled |
| 23 | `coorg` | ₹6,999 | On enquiry (unconfigured) | Disabled |
| 24 | `wayanad` | ₹7,299 | On enquiry (unconfigured) | Disabled |
| 25 | `manali` | ₹18,999 | On enquiry (unconfigured) | Disabled |

**Zero fabricated `Without Transport` fares.** All 25 remain strictly in an honest enquiry-only state until the owner configures verified fares and inclusions in Admin (`trek_pricing`) after Step `111` is approved and deployed.

## 3. Server-Side / Local DB Verification

- `sim_110_111_full.mjs` (PGlite PG 17): **`10/10` PASS** — tampered client price ignored, duplicate idempotency verified, `With`/`Without` separation verified, RBAC & `40001` optimistic concurrency verified, `'closed'` preservation verified, `111R` repeated rollback verified.
- `test_booking_payment_journey.mjs`, `test_itinerary_and_coupon.mjs`, `test_reviews_routes_transport.mjs`, `test_remediation_78.mjs`: **PASS** (within `54/54` suite).
- **Hosted Staging / Production E2E (Razorpay test mode, live coupons, PDF quotation persistence):** **UNVERIFIED HOSTED** — awaits Staging migration `111` approval and live Preview env-var fix.

# 83 — Booking & Transport Pricing End-to-End Report

**Date:** `2026-12-24` · **Critical Acceptance Issue:** Report `77` blocker `B1` (`Without Transport` silently inheriting `With Transport` server quote, DB row, PDF, and payment on regular treks).

---

## 1. End-to-End Flow Verification (All 12 Stages)

| # | Stage | Regular Trek `With Transport` | Regular Trek `Without Transport` (Configured) | Regular Trek `Without Transport` (Unconfigured — Current Static State) | Evidence |
|---:|---|---|---|---|---|
| 1 | **UI Selection (`TrekItineraryPage`, `BookingModal`)** | Selected with `₹` fare, Book Now / Submit enabled | Selected with configured `₹` fare, `transportPref` forced & disabled to `self_arrival`, pickup field relabeled *"Reporting / Base Arrival Point"* | `"On enquiry"` — zero `₹` leak, Hero button & Submit button disabled, modal closes cleanly (`closeAll`) | `e2e_78_full.mjs` (`25/25`), `test_remediation_78` #11 |
| 2 | **Displayed Price** | `default` > `standard` > newest `updated_at` (`cms.js`, `unifiedCatalog.js`, `PriceEditor.jsx`, SQL `111`) | Strict `without_transport_price_paise` ONLY — never falls back to `With Transport` | `null` (`"On enquiry"`) | `test_remediation_78` #1, #12, PGlite `10/10` |
| 3 | **Coupon Preview (`pricing.js` → `preview_booking_pricing_variant`)** | Uses server variant RPC | **FIXED (79):** Blocks fallback to 4-arg `preview_booking_pricing`; fails closed if pre-111 Step-90 doesn't echo `package_variant='without_transport'` | Coupon form hidden | `src/lib/pricing.js:186-222`, PGlite `MIN2000` test |
| 4 | **Payload Sent to Backend (`bookingRequest.js` + `bookingService.js`)** | Sends `package_variant='with_transport'`, **zero** client price/amount | Sends `package_variant='without_transport'`, forces `transport_pref='self_arrival'`, **zero** client price/amount; pre-checks `fn_resolve_trek_variant_price` before submitting | Throws before any RPC call | `test_remediation_78` #1–#5, #7 |
| 5 | **OAuth Redirect Persistence (`savePendingBookingTrek`)** | Full pricing/variant metadata preserved; `returnPath` validated via `safeInternalPath` | Same | Same | `test_remediation_78` #8 |
| 6 | **Backend Validation & Pricing (SQL `111`)** | `customer_submit_booking_request` → `_booking_quote_variant` → `fn_resolve_trek_variant_price` (Step-66 coupon eligibility; campaign promo ONLY on `with_transport`) | Same — **never** falls back to `selling_price_paise` / `original_price_paise`; idempotent short-circuit blocks duplicate coupon reservation; `coupon_redemptions.final_amount_paise` satisfies Step `108` CHECK even when tax/fees apply | Rejected with `22023` | `111_TREK_TRANSPORT_VARIANT_PRICING.sql`, PGlite `10/10`, `sim_79_new_fixes` #2 |
| 7 | **Saved Enquiry (`booking_enquiries`)** | Persists `package_variant`, `package_price_breakdown`, authoritative `quote_*_paise` | Persists `'without_transport'` + server quote; client verifies echo `persistedVariant === 'without_transport'` | Nothing inserted | PGlite `10/10` |
| 8 | **Converted Booking (`bookings` Trigger)** | `trg_bookings_variant_from_enquiry` copies `package_variant` & breakdown; blocks non-manager edits (`42501`) | Same (`₹1,800` propagated, not `₹2,500`) | N/A | PGlite `10/10` |
| 9 | **Admin View & Ticketing (`TicketBookingManagementView`, `TicketCreationForm`)** | Displays `package_variant` badge + server quote; `price` & `full_name` fixed | Prefers `quote_final_paise / 100` (never catalogue `With Transport` fare!) | N/A | `test_remediation_78` #12 |
| 10 | **Confirmation Modal & PDF (`BookingModal`, `pdfDocument.js`)** | Server quote shown + `priceChanged` notice if stale; dedicated `Package Option` row (no 32-char truncation!) | Prints `INR 1,800` (never `2,500`), dedicated `Package Option: Without Transport` row | Blocked | `test_remediation_78` #1, #2, #4 |
| 11 | **My Bookings Display (`MyBookingsPage` + `customer.js`)** | **FIXED (79):** `fetchMyBookings()` now selects `package_variant, package_price_breakdown` (with pre-111 fallback) | Displays `Without Transport` badge + server quote + PDF `Package Option` | N/A | `src/lib/customer.js:154-174` |
| 12 | **Payment Amount (`payment-gateway/handler.ts`)** | Lines `171,190`: ignores client `amount`/`amount_paise`, charges `prep.amount_paise` from DB RPC | Charges `₹1,800` (verified in PGlite) | N/A | `handler.ts:171-190`, `test_payment_gateway`, PGlite `10/10` |

---

## 2. Campaign vs Regular Separation & Negative Cases Verified
- **Explicit classification (`transportOptions.js`):** Zero `id.includes('new-year-2027')` heuristics; checks explicit `isCampaignVariant`, `variantPricing?.isCampaignPackage`, or non-empty `serverPackages`.
- **SQL `111` campaign guard (`campaign_trek_packages.is_enabled = true`):** Direct `customer_submit_booking_request` calls for campaign-package treks reject cleanly (`22023`), pointing callers to `customer_submit_booking_enquiry_variant`. *(Note: `is_active` → `is_enabled` bug caught by PGlite and fixed in 79.)*
- **Tested negative cases:** Invalid variant string, disabled option, unconfigured price, missing Step-111 RPC (`PGRST202`), pre-111 Step-70 silent-ignore echo, tampered client price (`100` paise ignored), stale client price (`₹1,800` replaced by `₹1,950` with notice), duplicate `client_request_id` idempotency (no double coupon), `MIN2000` coupon rejecting `₹1,800` & accepting `₹2,500`, tax/additional + coupon vs Step-`108` CHECK, and `40001` optimistic concurrency conflict in `PriceEditor`.

## 3. Additional Bugs Found & Fixed in This Directive
1. `src/lib/pricing.js:186-222`: `validateCouponServer` pre-111 fallback & missing `package_variant` echo check.
2. `src/lib/customer.js:154-174`: `fetchMyBookings` omitted `package_variant` and `package_price_breakdown`.
3. `src/components/BookingModal.jsx:190-198,811`: Stale `travellers` array length & `pickupLocation` carryover across trek re-opens; dynamic label for `self_arrival`.
4. `111_TREK_TRANSPORT_VARIANT_PRICING.sql`: `108` `23514` conflict, double-coupon race, `is_enabled` column name, dynamic `_state_unavailable`, `service_role` grant, overflow regex, partial-payload preservation.

**Hosted Status:** **BLOCKED** — SQL `111` is not yet executed on Staging (`uygidabjpzbcmmgwnrku`), `Without Transport` prices are not yet entered by the owner, and Razorpay test-mode live E2E has not been run.

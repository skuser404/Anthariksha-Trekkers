# 102 — Booking System, Payment & Financial Integrity Acceptance

**Date:** 24 Dec 2026 · **Scope:** Parts 2 & 5 (`BookingModal.jsx`, `bookingService.js`, `pricing.js`, `pricingRules.js`, `transportOptions.js`, `bookingRequest.js`, `ticketPayload.js`, `MyBookingsPage.jsx`, `TicketBookingManagementView.jsx`, `TicketCreationForm.jsx`, `payment-gateway/*`, `bookingOps.ts`).

---

## 1. Customer Booking Journey Matrix

| Step | Existing Condition | Root Cause / Defect | Local Fix Applied | Test / Evidence | Status |
|---|---|---|---|---|---|
| Browse / Details / Itinerary | 25/25 full-page `/experiences/:slug` routes | — | Verified unchanged | `e2e_78_full.mjs` (`25/25`, `0` modal) | **PASS (local)** |
| Date & Traveller Validation | `<form noValidate>` bypassed HTML `min`/`max` & past dates | `validateForm()` skipped `departureDate >= todayIso()` & traveller name/age | Added checks in `BookingModal.jsx:338-348` | `build:production` + `55/55` tests | **PASS (local)** |
| Transport Selection | `With Transport` vs `Without Transport` universal selector | — | Verified all 25 WT remain `"On enquiry"` & checkout blocked | `e2e_78_full.mjs` (`25/25 WT=on enquiry`) | **PASS (local)** |
| Add-ons / Extras Selection | No UI selector in `BookingModal.jsx` | Feature not built | None (scope preserved) | Code audit | **NOT IMPLEMENTED** |
| Seat Capacity Check | Campaign-only (`90_...sql:362-371`); regular treks hardcoded `MAX_PEOPLE=60` | No departure seat lock on regular treks | Documented for next SQL/RPC pass | Code audit | **PARTIAL** |
| Pricing & Server Coupon | Integer-paise backend RPCs; frontend never authoritative | Sub-rupee `Math.round(paise/100)` in `PriceEditor`, `BookingModal:270,396`, `bookingService:436` | Preserved server quote authority | `test_booking_payment_journey`, `test_remediation_78` | **PASS (core)** |
| Duplicate Submission | `submitBusy` + UUID `client_request_id` UNIQUE + 10/hr DB rate limit | — | Verified | `test_booking_payment_journey` (`7/7`) | **PASS (local)** |
| Online Razorpay Checkout | Edge Function exists (`payment-gateway/*`), OFF by default; no frontend button | Deliberately disabled pending keys/approval | None (no live keys/payments allowed) | `test_payment_gateway` (`24/24` mocks) | **BLOCKED (external)** |
| Customer Cancel / Modify | No reschedule UI; cancel button hidden for `'new'`/`'contacted'` & after rejected request | `MyBookingsPage.jsx:536` checked `'pending'` (not a valid DB status) & `!existingCancel` | Updated to `confirmed \| new \| contacted \| pending` and `(!existingCancel \|\| existingCancel.status === 'rejected')` | `build:production` + `55/55` | **PARTIAL** (no modify) |
| Booking Receipt & Email | `ALLOWED_BOOKING_TEMPLATES` blocked 5 live templates (`HTTP 400`); `safeAwait` `ReferenceError` | Allowlist mismatch vs `emailTemplates.ts:238-291,485-487` | Expanded allowlist + replaced `safeAwait` (`bookingOps.ts:550,692`) | `55/55` tests | **PASS (local; Edge redeploy pending)** |

---

## 2. Razorpay Payment Gateway Audit

| Control | Current Implementation | Gap / Risk | Status |
|---|---|---|---|
| Order Creation (`handler.ts:167-208`) | JWT verified, ignores client amount, uses `svc_payment_prepare_order` (`INR`, `confirmed`, `outstanding_paise > 0`) | Concurrent same-`request_id` race can create orphan Razorpay order (`handler.ts:185-202`) | **PARTIAL** |
| Signature Verification | Constant-time HMAC-SHA256 (`timingSafeEqualHex`) + server-to-server `GET /v1/payments/{id}` requiring `captured` | — | **PASS (mock)** |
| Webhook & Replay Protection | Signature verified before storing `event_id`; `UNIQUE(provider, provider_event_id)`; `gw:` idempotency key; `try/catch` added on `req.text()` (`handler.ts:252`) | No `refund.*` event handler (`60_...sql:391-393` ignores) | **PARTIAL** |
| Closed-Order Late Capture | `60_...sql:371-385` checks `bookings.status = 'cancelled'` | Does **NOT** check `o.status in ('cancelled','expired','needs_review')` (requires next SQL migration) | **OPEN (P0 SQL)** |
| Reconciliation & Mode Guard | `svc_payment_expire_orders()` unused; no `rzp_test_`/`rzp_live_` check | Add scheduled reconciler + mode flag before enabling `PAYMENTS_ENABLED=true` | **OPEN (P1)** |

---

## 3. Booking Lifecycle State Machine Gaps
- **DB statuses (`33_...sql:291`):** `'new' | 'contacted' | 'confirmed' | 'completed' | 'cancelled'` (**no `'pending'`**). Fixed admin Tabs B/H filter (`TicketBookingManagementView.jsx:214`) to include `'new'`/`'contacted'`.
- **Open DB-level transition defects (recommended for SQL `112_` — baseline `33_`/`47_` NOT silently altered since already installed on Staging):**
  1. Add trigger enforcing allowed `bookings.status` transitions (block `cancelled -> confirmed`, `completed -> confirmed`).
  2. Fix `admin_process_cancellation_refund` (`33_...sql:1194-1285`, `47_...sql:567`): block re-applying `'approved'` (creates duplicate `refunds` & `invoices`), forbid `'rejected'` + `'refunded'`, and log `booking_status_history`.
  3. Wire Step 70 RPCs (`admin_confirm_booking_request`, `admin_issue_ticket`, `admin_reissue_ticket`, `admin_cancel_ticket`, `admin_set_enquiry_status`, `admin_assign_enquiry`) in admin UI.

---

## 4. Admin Booking & Financial Integrity Fixes + Owner Price Blockers

- **Fixed locally:**
  - `src/lib/ticketPayload.js:14`: `t.price_inr ?? t.price ?? null` (fixes DB trek price always `null` in `TicketCreationForm`).
  - `src/admin/modules/TicketBookingManagementView.jsx`: scoped `canMutateFn('bookings','update') || canMutateFn('bookings','approve')`; validated `CancellationPanel` negative/over-paid/zero refunds + required `refundRef` + `step="0.01"`; fixed CSV `\t\r\n` formula injection & tax-inclusive fallback outstanding; surfaced `booking_documents.insert` errors.
  - `src/admin/modules/TicketCreationForm.jsx:256`: surfaced `booking_documents.insert` errors.
- **Conflicting / Unconfigured Prices (DO NOT ALTER WITHOUT OWNER APPROVAL):**
  - **`kyatanamakki`:** `pricingRules.js:65` = **₹3,299** vs Production DB = **₹4,499** (`N-4` / `D-31`). Static fallback image (`hanging-bridge-in-kalasa-1-1600.webp`) also differs from `REMEDIATION/08` (`activity-group-trek-1600.webp`).
  - **`manali`:** `pricingRules.js:69` = **₹18,999** vs Production DB = **₹25,999** (`N-4` / `D-31`).
  - **All 25 core treks `Without Transport`:** **0/25** configured in code or SQL — safely blocked as `"On enquiry"`.
  - **Remaining financial mismatch:** `TicketCreationForm.jsx:106-114` `apply_configured_tax` checkbox (default `false`) vs `admin_create_ticket` (`33_...sql:863-868`, `70_...sql:1393-1398`) unconditionally applying tax when `tax_enabled = true`.

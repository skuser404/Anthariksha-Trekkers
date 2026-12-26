# 08 — Booking and Payment Reliability

**Date:** 2026-12-22 · **Mode:** Code & mock-verified (`payment-gateway` disabled; zero real payments executed)

## 1. End-to-End Customer Journey Trace

```mermaid
flowchart LR
  D["Discovery / Trek Card"] --> T["Trek Detail / Variant Selection"]
  T --> B["BookingModal (unticked legal + WhatsApp consents)"]
  B --> L["recordLegalAcceptances()"]
  L --> E1["Standard: customer_submit_booking_enquiry"]
  L --> E2["Variant: customer_submit_booking_enquiry_variant -> customer_set_enquiry_contact_channel (SQL 106)"]
  E1 & E2 --> A["Admin TicketBookingManagementView"]
  A -.-> P["Payment (Manual today; Razorpay Edge prepared/OFF)"]
  A --> I["Invoice / Receipt PDF (pdfDocument.js)"]
  A --> C["Notifications / Cancellation / Refund Records"]
```

## 2. Verified Reliability & Financial Integrity Controls

- **Variant consent & channel persistence (`GAP-H01`):** `src/lib/bookingService.js` chains `customer_set_enquiry_contact_channel(...)` after `customer_submit_booking_enquiry_variant` and sets `contactSaved: structured` honestly (no longer falsely claiming `true` when RPC `106` is absent). SQL `106` enforces `anth.via_ticketing_rpc`, owner check (`42501`), service-consent validation (`22023`), and `whatsapp_consents` logging.
- **Duplicate submit protection:** `BookingModal.jsx` blocks `closeAll()` while `submitBusy`; `useGuardedSubmit` (`src/lib/hooks.js`) now uses a synchronous `busyRef` lock + unmounted timer cleanup.
- **Booking & invoice Edge hardening (`bookingOps.ts`):** Tightened PDF base64 regex, persisted `payment_id` in `email_events`, handled `23505` duplicate-key race cleanly, removed caller-controlled `idempotency_key` on `customer_signin_notify`, enforced `.eq('booking_id', bookingId)`, redacted raw `insErr.message`.
- **Razorpay backend hardening (`payment-gateway/`, disabled):**
  - Verifies `auth.getUser(token)` **before** serving `action === 'config'`.
  - Guards `pay?.amount != null` so missing amounts never coerce to `0`.
  - Constant-time HMAC-SHA256 webhook verification before idempotency consumption; UTF-8 byte cap on webhook bodies; targeted rate-bucket eviction.
  - Step `60` SQL (`[EXECUTED]` `test_payment_gateway` `24/24`): `service_role`-only RPCs, `FOR UPDATE`, event dedup, `60R` preserves payment history.
- **Customer & PDF accuracy:** `MyBookingsPage.jsx` null-guards `payment_method`/`payment_reference`; `AccountPages.jsx` no longer claims "GST invoices" while `tax_enabled: false`; `pdfDocument.js` *(fixed in this CTO pass)* explicitly prints omission warnings when `paymentRows > 7` or summary `rows > 40` instead of silently dropping financial/roster rows; `src/lib/customer.js` returns `partialErrors` on failed secondary queries.

## 3. Open Gaps & Owner Dependencies

- **Razorpay live checkout UI (`Not implemented`):** No frontend checkout caller exists yet; requires Razorpay test-mode keys, `PAYMENTS_ENABLED`, webhook secret, sandbox replay QA, and explicit owner go-live approval.
- **Atomic legal-acceptance + booking RPC:** `recordLegalAcceptances()` currently executes immediately before enquiry submit (preserving `test:site` contract); moving both into one atomic DB transaction is a recommended future improvement.
- **Production `106` port:** Staging SQL `106` must be validated on Staging first, then ported separately to Production `nyeuhreixmpajemmhhwb`.
- **Multi-page PDF ledger pagination:** Current fix discloses omitted rows explicitly; full multi-page PDF streaming remains optional backlog.
- **Business rules preserved:** Zero pricing, fee, availability, or cancellation rules were modified.

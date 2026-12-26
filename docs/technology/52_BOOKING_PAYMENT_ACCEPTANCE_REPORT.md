# 52 — Booking & Payment Acceptance Report

**Scope:** Full synthetic booking → coupon → payment initiation/verification → webhook replay → ticket PDF → email → WhatsApp consent → cancellation → refund lifecycle. **Zero real payments collected; zero real messages sent.**
**Final Status:** **`PARTIALLY COMPLETE`** *(all local/mocked/PGlite flows PASS; Razorpay checkout UI & live sandbox HTTPS webhook remain deferred/disabled).*

## Verified Fixes & Evidence
- **`BookingModal.jsx`:** Non-variant treks default `packageVariant=null` (routes through atomic Step `70` `customer_submit_booking_request`), discloses `contactSaved === false`, resets coupon on `departureDate`/`partySize`/`packageVariant` change, handles `coupon_not_needed` honestly, uses server quote breakdown.
- **`bookingService.js`:** Calls canonical Step `68` **7-arg** `customer_set_enquiry_contact_channel` (zero `whatsapp_consents` mismatch), aligns consent flags, checks `invoke()` `{ error }`, marks sign-in notified only after success.
- **`bookingOps.ts`:** Removed nonexistent `payment_id` column insert (`PGRST204`), fixed `retry_booking_email` double-increment / `409` already-sent guard / `admin_new_enquiry_alert` routing to `sender_email`, allowlisted `ALLOWED_BOOKING_TEMPLATES`, closed PDF relay phishing vector.
- **`payment-gateway/handler.ts` & `razorpay.ts`:** Server-side `amount_paise` authoritative, `Number(null)` guarded, `ownErr` returns `503`, orphan attach emits structured error log.
- **`whatsapp-messaging/handler.ts`:** Captures all 3 `svc_whatsapp_mark_*` RPC errors (`500` + `db_errors` on failure), guards `null` code & `AbortSignal.timeout`.
- **SQL `109` (`trg_refunds_no_overrefund`):** PGlite verified (`60k+40k=100k` allowed, rejected excluded, `60k+50k=110k` blocked via `FOR UPDATE` booking lock).
- **Suites:** `test_booking_payment_journey` **`7/7`**, `test_payment_gateway` **`24/24`**, `test_whatsapp_messaging` **`17/17`**, `test_booking_ticketing` **`6/6`**, `test_consolidated_remediation` **`16/16`**, PGlite `sim_109_phase2` **`7/7`**, `sim_106_reconciled` **`4/4`**.

## Outstanding Dependencies
- Owner approval for Staging SQL `106` & `109` + Edge Function redeploys.
- Razorpay checkout UI widget & live sandbox HTTPS webhook test (currently **disabled / OFF**).
- Meta WhatsApp Cloud API live credentials & template approval (currently **disabled / OFF**; manual `wa.me` handoff active).
- Atomic `recordLegalAcceptances()` + enquiry submission SQL RPC (long-term improvement).

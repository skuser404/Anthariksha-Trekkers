# Booking and ticketing completion report

Date: 2026-12-15.

## 1. Customer journey and its backend

| Stage | Backend | Status |
|---|---|---|
| Price preview with coupon | `preview_booking_pricing` (steps 43/50). Price, coupon eligibility and discount are calculated on the server. | Existing implementation preserved. Installed on staging. |
| Enquiry | `customer_submit_booking_enquiry_quoted` (step 50). Stores the server quote and a coupon reservation, with consent versions. | Existing implementation preserved. Installed on staging. |
| Booking-open guard | Step 52 trigger: enquiries for trips that are not Booking open are refused. Custom enquiries are still allowed. | Existing implementation preserved. Installed on staging. |
| Consent record (BK-01 fix) | Write-once consent; a repeat acceptance is a no-op (frontend fix deployed; step 47). | Deployed (frontend); step 47 installed on staging. |
| Ticket creation | `admin_create_ticket` (step 33). Non-guessable `AT-BK-…` code, price snapshot (subtotal, discount, final, tax), enquiry marked converted, optional first payment and receipt. | Existing implementation preserved. Installed on staging and production. |
| Manual payment | `admin_record_payment` (step 33): idempotency key, row lock, overpayment guard, receipt invoice, status history, audit. Step 47 adds: one reference per booking, no payments on cancelled bookings, credit-due tracking, financial fields locked outside the RPCs. | Existing implementation preserved. Step 47: staging only. |
| Online payment | Step 60 plus the `payment-gateway` function (see `PAYMENT_INTEGRATION_STATUS.md`). | Implemented locally; migration prepared but not executed; OFF. |
| Documents | Invoices table, private `booking_documents` storage with ownership check, PDF generator (`src/lib/pdfDocument.js`). | Existing implementation preserved. |
| Booking emails | `send_booking_email` / `retry_booking_email` in `admin-secure-ops`, with idempotent `email_events`. | Existing implementation preserved. Needs SMTP (see the SMTP report). |
| Cancellation and refund | `customer_request_cancellation`, `admin_process_cancellation_refund`, refund cumulative cap (step 47). | Existing implementation preserved. |
| Cancellation fee percentages | `src/config/cancellationPolicy.js`: every `chargePercent` is `null`. | **Owner decision.** No percentage has been invented. |
| Reports on bookings, payments, outstanding, refunds, cancellations, coupons | Step 62 `admin_report` / `admin_dashboard_summary`. | Implemented locally; migration prepared but not executed. |

## 2. Financial integrity rules in place

- Browser prices are never trusted. The total comes from the server quote or the staff ticket.
- Coupon validation is on the server, and coupon redemptions are recorded against the enquiry or booking.
- Each ledger row is unique per idempotency key and per payment reference. Rows are never deleted; corrections are adjustments.
- A booking becomes paid only through the ledger RPCs: staff-verified manual payments, or signature-verified provider events once online payments are enabled.
- Booking price snapshots are kept on the booking row and in the invoice `snapshot`.

## 3. Open items

| Item | Owner |
|---|---|
| Cancellation fee percentages and refund timelines | Owner, with legal advice |
| GST/tax registration and invoice wording (`business_invoice_settings`) | Owner, with an accountant |
| Online payment activation | Owner, then developer (see the payment report) |
| Checkout button and payment status in My bookings | Frontend workstream |
| End-to-end signed-in booking test on staging (enquiry → ticket → payment → receipt → cancellation) | QA, when authorised |

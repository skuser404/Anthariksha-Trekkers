# Booking and ticketing completion report (backend)

Date: 2026-12-15. Main file: `ANTHARIKSHA_STAGING_SQL/70_BOOKING_REQUESTS_STAGES_AND_TICKETS_MIGRATION.sql` (with 70R and 71).
Gemini's frontend report: `docs/enterprise/BOOKING_TICKETING_COMPLETION_REPORT.md`.
**Not run, not deployed, not committed.**

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | Booking requests; 12 booking stages computed on the server; staff enquiry queue; confirmation at the server price; tickets with versions, QR code, reissue, cancel and verification; booking notifications; fix of the step 33 ticket defect |
| Existing functionality preserved | Manual payment recording (`admin_record_payment`), cancellation requests, refund processing, invoices and receipts, the existing ticket form, prices and payment rules are unchanged. Confirmed bookings made before step 70 that have a booking code show as "Ticket issued", as they do today. Staff can give them a QR ticket (version 1). |
| Migration prepared but not executed | Step 70 on staging |
| Configuration missing | None for the SQL |
| Owner approval required | Running step 70; the ticket rule (§4) |
| Deferred for QA | Screens for the queue, confirmation and tickets (frontend); QR scanning on a phone; PDF layout |
| Deferred for production | Everything, including the defect fix, after R00 |

## 2. The 12 stages

The stage is **computed** from data that already exists (bookings, payments, cancellations, refunds, tickets). It is never stored, so it cannot drift. Labels come from `_stage_label()`.

| # | Stage | Shown when |
|---|---|---|
| 1 | Enquiry | A general enquiry (no booking request) |
| 2 | Booking request | The customer pressed Book Now; nobody has acted yet |
| 3 | Awaiting confirmation | Staff are reviewing the request |
| 4 | Awaiting payment | Staff confirmed; nothing paid |
| 5 | Partially paid | Staff confirmed; an advance was recorded |
| 6 | Confirmed | Staff confirmed; fully paid |
| 7 | Ticket issued | A current ticket exists |
| 8 | Completed | The trip took place |
| 9 | Cancellation requested | A cancellation request is open |
| 10 | Cancelled | Cancelled, with no refund open |
| 11 | Refund pending | Cancelled, refund being processed |
| 12 | Refunded | Refund paid |

An enquiry that ended without a booking shows "Closed".

**Rules the brief asked for, and how they hold:**
- *"Do not falsely mark an enquiry as a confirmed booking."* A customer action can create only stage 1 or 2. Only staff confirmation (`admin_confirm_booking_request`) creates a booking.
- *"Do not create a paid status merely because a customer clicked Book Now."* Payment stages come only from payment rows that staff record (or, later, a verified payment-gateway event). The booking request reply says: "This is a booking request, not a confirmed booking."
- The customer screen uses the same stage as the staff screen. They cannot disagree.

## 3. Book Now → confirmation

1. **Book Now** → `customer_submit_booking_request`. In one transaction it:
   - saves the enquiry;
   - calculates the price on the server (the browser's price is ignored);
   - reserves the coupon (step 66);
   - records the contact channel and consent (step 68).
   If any part fails, nothing is saved. For WhatsApp, the request is saved **before** the customer is handed to WhatsApp.
2. **Staff are notified once**, after the save: in-app, plus a WhatsApp alert that is held until the API is configured.
3. **Queue:** staff assign, add notes, set follow-up dates, log calls, and change status. Closing a request releases its reserved coupon.
4. **Confirm:** `admin_confirm_booking_request` creates the booking through the existing `admin_create_ticket`, at the **stored server quote**.
   - A different amount needs a reason and a fresh step-up, and is audited.
   - An advance payment can be recorded in the same step.
5. **Ticket:** issued automatically when the owner's rule is met (§4), or by hand (`admin_issue_ticket`).

## 4. Tickets

| Feature | How |
|---|---|
| When a ticket is issued | Owner setting `booking_process_settings.ticket_requires`: `staff_confirmation` (default, today's behaviour), `advance_payment`, or `full_payment`. Auto-issue can be switched off. |
| QR code | Holds only a link with a random code: `…/verify-ticket#<code>`. The code is in the URL fragment, which browsers do not send to servers. **No name, phone, e-mail or booking amount is in the QR.** |
| Verification | `staff_verify_ticket(code)`: only signed-in staff, or the Trek Lead of that departure. It returns valid or not, the trip, date, number of people, the lead traveller's **first name** and the pickup. Each check is logged. |
| Reissue | `admin_reissue_ticket(booking, reason)`: new version and new code; the old code stops working |
| Cancel | `admin_cancel_ticket(booking, reason)`. When a booking is cancelled, its ticket is cancelled automatically. |
| PDF | The ticket's details are frozen at issue time (`snapshot`). A PDF uploaded through the existing ticket form can be linked to the ticket (`admin_attach_ticket_document`); files stay in the existing private `booking-documents` bucket. **Making the PDF file is a frontend task.** No PDF or QR library is installed yet. |
| History | `booking_ticket_events`, append-only: issued, reissued, cancelled, verified, document attached |
| Customer view | `customer_get_ticket(booking)`: own bookings only; the QR link is shown only while the ticket is current |

## 5. Existing defect found and fixed — `admin_create_ticket` (step 33)

- **Problem.** The function first looks up an earlier booking with the same request id, using `SELECT … INTO`. When nothing matches, PL/pgSQL sets **all** the target variables to null, including values the function uses afterwards. The insert then fails with error 23502. The admin ticket form always sends a request id, so **creating a ticket from the admin form fails wherever step 33 is installed.**
- **Evidence.** Reproduced in the simulation on the unmodified chain (`t_step70` CT-00).
- **Fix.** Two exact edits in step 70 §7b. Only the retry check changes. Proved by CT-01, and checked by `71` BT-14.
- **Rollback.** 70R restores the step 33 text byte for byte (RB-02b), defect included.
- **Production.** Unknown. R00 row `04 defect` will say. Not verified.

## 6. Notifications

In-app for staff and customers: new request, confirmation, ticket issued, payment recorded, cancellation, refund.

- WhatsApp messages are queued through step 68: consent is checked, and they stay held until the API is switched on.
- E-mail stays with the existing `admin-secure-ops` actions.
- Notification triggers run at commit and never block a save.

## 7. Checks run (not QA)

| Check | Result |
|---|---|
| `t_step70.mjs` (PGlite) | 84/84, including the defect reproduction, the fix, a price-tampering refusal, the stages, the QR containing no personal data, rollback refusals and re-apply |
| `71` verification in the simulation | 14 rows, all PASS/INFO |

## 8. Waiting on others

| Who | What |
|---|---|
| Owner | Ticket rule; the reporting-time and support text on tickets |
| Frontend (Gemini) | Book Now calling `customer_submit_booking_request`; the enquiry queue and confirmation screens; ticket view with QR image and PDF; a `/verify-ticket` page for staff, which must be added to `PRIVATE_PATH_PREFIXES` and the noindex headers (the SEO test will fail until it is) |
| QA | Phone scanning; two staff confirming the same request at once; reissue invalidating the old QR |

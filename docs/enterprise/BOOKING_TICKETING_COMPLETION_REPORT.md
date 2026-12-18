# Booking, Enquiry & Ticketing Completion Report

**Date:** 2026-12-15  
**Key Files:** `src/components/BookingModal.jsx`, `src/lib/bookingService.js`, `src/modules/design_team/pages/MyBookingsPage.jsx`, `src/admin/modules/TicketBookingManagementView.jsx`, `src/admin/modules/TicketCreationForm.jsx`, `src/lib/pdfDocument.js`

## 1. Status Breakdown

| Classification | Details |
|---|---|
| **Implemented locally** | `BookingModal.jsx` follow-up channel choice (`Continue via WhatsApp` vs `Continue via Email`, country code + mobile validation via `normalizeWhatsAppNumber`, separate optional promotional opt-in initialized `false`), template-driven WhatsApp handoff (`buildTemplateWhatsAppHandoffUrl`), `TicketBookingManagementView.jsx` Status/Trek/Date filters & non-PII Ticket QR verification reference (`buildTicketQrPayload`: `AT-TKT|code|trek|date`). |
| **Existing functionality preserved** | Transactional server-quoted enquiry RPC (`customer_submit_booking_enquiry_quoted` with Step 43 fallback when no coupon is used), PDF acknowledgement & invoice download (`pdfDocument.js` + private `booking-documents` storage), 10-tab Admin Ticket & Booking Management view (`A` Enquiries through `J` Reports), `MyBookingsPage` enquiry/booking tracking & cancellation workflow. |
| **Migration prepared (not executed)** | Steps `33` (`booking_enquiries`, `bookings`, `booking_payments`, `invoices`, `booking_documents`, `booking_cancellations`, `booking_refunds`), `47` (RLS/consent hardening & credit tracking), `50` (quoted enquiry + coupon reservation), `52` (lifecycle `BEFORE INSERT` booking guard), and `66` (departure-window coupon reservation conversion on `admin_create_ticket`). |
| **Configuration missing / Owner approval** | Official business identity / GST / cancellation policy approval for tax-compliant receipts; transactional SMTP/Resend secrets for live email notifications; Staging/Production SQL execution approval. |
| **Deferred** | Live Razorpay online settlement (`PAYMENT_GATEWAY_STATUS.enabled = false`) and final interactive staging QA. |

## 2. Customer Booking Lifecycle Guarantees

- Enquiries are explicitly stored as unconfirmed and unpaid (`Pending Review`), never falsely flagged as Confirmed or Paid upon form submit.
- Legal acceptances (`terms`, `refund`, `privacy`) are persisted immediately prior to `submitCustomerEnquiry` (`recordLegalAcceptances`).
- Coupon codes passed in `BookingModal` are validated server-side via `validateCouponServer` and re-computed under row locks inside `customer_submit_booking_enquiry_quoted`; client quote totals are never trusted by Postgres.
- Confirmed ticket verification reference `AT-TKT|booking_code|trek_id|departure_date` excludes customer email and phone PII.

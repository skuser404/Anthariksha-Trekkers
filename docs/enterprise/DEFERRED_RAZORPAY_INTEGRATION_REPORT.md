# Deferred Razorpay Online Payment Integration Report

**Date:** 2026-12-15  
**Current Posture:** **EXPLICITLY DEFERRED — ONLINE PAYMENTS REMAIN OFF**

## 1. Status Breakdown

| Classification | Details |
|---|---|
| **Existing functionality preserved** | `PAYMENT_GATEWAY_STATUS` (`src/lib/integrations.js`), manual UPI / Cash / Bank verification ledger (`admin_record_payment`, `booking_payments`), invoice/receipt PDFs, and `MyBookingsPage` manual payment display. |
| **Migration prepared (not executed)** | `ANTHARIKSHA_STAGING_SQL/60_ONLINE_PAYMENT_GATEWAY_MIGRATION.sql` (and verification `61`, rollback `60R`) prepared by backend workstream: adds `payment_gateway_settings` (`online_payments_enabled = false` by default), `payment_gateway_orders` (server-calculated outstanding paise), `payment_gateway_events` (idempotent webhook log with SHA-256 hash), and `svc_*` service-role settlement functions. |
| **Deferred for Production & Owner Approval** | Live Razorpay activation, Razorpay merchant KYC / GST / SAC configuration, `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET`, Edge Function gateway deployment (`PAYMENTS_ENABLED=true`), and PCI-aligned webhook signature end-to-end tests. |

## 2. Safeguards Preserved

- No checkout form in the customer website (`BookingModal`, `MyBookingsPage`, `OffersPage`) claims online payment is live or accepts card details.
- Every booking enquiry remains **unconfirmed and unpaid** until an authorized admin records/verifies manual payment or a future signature-verified webhook confirms settlement on the server.
- No Razorpay keys or test secrets were created, requested, or committed to the repository.

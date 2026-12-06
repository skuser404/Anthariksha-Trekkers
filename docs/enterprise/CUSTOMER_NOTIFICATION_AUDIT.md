# CUSTOMER_NOTIFICATION_AUDIT.md — Transactional Alerts, PDF Receipts & My Bookings Sync

**Audit Verdict:** `PASS (Mocked Handler & Frontend Tests)` / `NOT TESTED (Live SMTP/Resend Mailboxes)`
**Readiness:** `STAGING READY`

| Check | Status | Verification Method | Evidence |
|---|---|---|---|
| Lead collection alert notifies Admin ONLY (no false customer receipt) | `PASS` (Mocked) | `scripts/test_operations_extension.mjs` | `ops_notify_collection_submitted` returned `customerReceiptSent: false` and logged admin alert only. |
| Admin verification triggers PDF receipt & verified payment email | `PASS` | `CollectionMonitoringView.jsx`, `TicketBookingManagementView.jsx`, `bookingOps.ts` | Generates `%PDF-1.4` `advance_receipt` / `final_receipt` (`JVBERi0...`) and dispatches deduplicated `send_booking_email`. |
| My Bookings displays customer-owned enquiries, PDFs, communications & admin-marked Completed treks | `PASS` | `scripts/test_booking_ticketing.mjs`, `MyBookingsPage.jsx`, `customer.js` | `bucketCustomerRecords` verifies past confirmed treks stay active (`status !== 'completed'`) until admin marks `completed`; Pre-Trek Communication History panel added cleanly. |
| Unconfigured email provider honestly reports `pending_provider_config` | `PASS` (Mocked) | `bookingOps.ts`, `operationsOps.ts`, tests | Never marks emails `sent` when `SMTP_SECRET` or `email_settings` are absent. |
| Live Staging delivery to real test inbox | `NOT TESTED` | Pending Staging secret & Edge deploy | Configure Staging `SMTP_SECRET` and run end-to-end test send after deploying `admin-secure-ops`. |

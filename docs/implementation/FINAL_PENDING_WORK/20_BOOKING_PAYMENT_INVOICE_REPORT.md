# 20 — Group Email, Google OAuth Adapter, Booking Confirmation Emails & Invoices Report

**Date:** 2026-12-20  
**Scope:** Multi-recipient Group Email enhancements in `GroupUpdatesView.jsx`, non-secret Google OAuth 2.0 integration adapter + Edge secret readiness checks (Staging SQL Step `100`), fail-closed booking confirmation emails, gateway controls, and truthful PDF receipts/invoices.

---

## 1. Multi-Recipient Group Email & Google OAuth 2.0 Integration

- **Multi-Recipient Merge (`src/lib/googleIntegrations.js`, `src/admin/modules/GroupUpdatesView.jsx`):**
  - Expanded `GroupUpdatesView` Step 1 upload input to accept `.xlsx`, XML `.xls`, and `.csv`.
  - Added multi-checkbox **Assigned Trek Leads** and **Additional Treks** selection synced via `mergeMultiGroupRecipients`, combining active Trek Leads (`trek_lead_profiles`), confirmed bookings across selected treks, and uploaded Trek Plan rosters (`trek_lead_plan_participants`) with email deduplication while skipping cancelled bookings.
  - Added `"Retry Failed Recipients"` dispatching Edge action `ops_retry_failed_campaign_emails` (`admin_retry_failed_campaign_emails` RPC) before processing the next batch of 25 cleanly.
- **Google OAuth 2.0 Workspace Adapter (`GoogleIntegrationsPanel.jsx`, `operationsOps.ts`, SQL `100`):**
  - Persists non-secret configuration (`oauth_client_id`, `google_workspace_domain`, `gmail_sender_email`, `drive_root_folder_id`, `enabled_scopes`) in `google_integration_configs` via Step-Up / settings-admin guarded RPC.
  - Strictly rejects any client payload containing `client_secret`, `oauth_client_secret`, `refresh_token`, `access_token`, `private_key`, or `api_key`.
  - `"Verify Server Secrets"` (`ops_check_google_integration`) reports readiness cleanly while flagging missing Supabase Edge Secrets (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`) without returning secret material.

---

## 2. Booking Confirmation Emails, Payment Gateway & Truthful PDF Invoices

- **Confirmed Booking Email Automation (`TicketCreationForm.jsx`, `TicketBookingManagementView.jsx`, `CollectionMonitoringView.jsx`, `bookingOps.ts`):**
  - Verified transactional dispatch via Edge `send_booking_email` on booking creation, confirmed payment recording, and coordinator collection verification using idempotency keys and PDF attachment validation (`JVBERi0` magic bytes check).
- **Online Payment Gateway (`supabase/functions/payment-gateway/handler.ts`, `src/lib/integrations.js`):**
  - Remains strictly fail-closed (`PAYMENT_GATEWAY_STATUS.enabled = false`, HTTP `503 payments_not_configured`) until owner configures `RAZORPAY_*` secrets.
- **Customer Bookings & Invoices (`src/modules/design_team/pages/MyBookingsPage.jsx`, `src/lib/pdfDocument.js`):**
  - Replaced missing `/images/ridge-peak.jpg` card image fallback with `/images/web/ridge-peak-1600.webp`.
  - Wired `resolveInvoiceDocumentLabel` so PDF CTA labels reflect verified state honestly:
    - Tax GST is **never invented**: `Download Tax Invoice PDF` renders ONLY when `business_invoice_settings` explicitly configures `tax_enabled = true`, GST registration, and verified tax paise > 0.
    - Paid bookings without configured GST display `Download Payment Receipt PDF`; unpaid bookings display `Download Booking Summary PDF`.

---

## 3. Staging Database Package (Pending Manual Owner Execution)

- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/100_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS.sql`
- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/100V_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS_VERIFICATION.sql`
- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/100R_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS_ROLLBACK.sql`

---

## 4. Verification Results

- `node scripts/test_phase6_group_email_booking_invoices.mjs`: **6 passed, 0 failed**.
- `node scripts/test_operations_whatsapp_campaign.mjs`: **7 passed, 0 failed**.
- `node scripts/test_operations_extension.mjs`: **4 passed, 0 failed**.
- `node scripts/test_payment_gateway.mjs`: **24 passed, 0 failed**.
- `node scripts/test_booking_ticketing.mjs`: **6 passed, 0 failed**.
- `npm.cmd run build:staging`: Clean staging bundle (`2160` modules, `250` prerendered routes).

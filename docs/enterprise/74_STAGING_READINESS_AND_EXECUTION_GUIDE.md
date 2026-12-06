# Anthariksha Trekkers — Final Local Stabilisation, Staging Readiness & Execution Guide

**Target Environment:** Staging Only (`uygidabjpzbcmmgwnrku`)
**Production Project (RESTRICTED — DO NOT TOUCH):** `nyeuhreixmpajemmhhwb`
**Git State:** Branch `main` (base commit `9fde830`), local uncommitted working tree only (12 modified files + new module/audit/test/SQL files; zero pushes, commits, or remote deployments).
**Preserved Assets:** All `25` catalog entries (`src/data/trekCatalog.js`), `28` `public.treks` DB rows, AI planner/recommendations (`PlanningRequestsView`), `BrandLogo`, `ThemeStudioView`, and legal placeholders (`CANCELLATION_POLICY.approved = false`).

---

## 1. Current Architecture & Implemented Modules
1. **Customer Authentication & Booking Enquiries**
   - [CustomerAuthModal.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/CustomerAuthModal.jsx), [AppRouter.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/app/AppRouter.jsx), [auth.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/auth.js): Gates booking clicks on authenticated sessions (`Google OAuth` + conditional Email login/signup or `"Email Registration Coming Soon"`), preserves selected trek across OAuth redirects, and logs deduplicated `signin_notification`.
   - [BookingModal.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/BookingModal.jsx), [bookingService.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/bookingService.js): Prefills profile fields, captures departure date, traveller roster, pickup/accommodation/transport preferences, emergency contact, and Terms/Privacy acceptances; invokes `customer_submit_booking_enquiry` (`AT-ENQ-...`, never confirming a ticket or charging payments); provides `%PDF-1.4` Enquiry Acknowledgement download and explicit **Continue on WhatsApp** click-to-chat.
2. **Admin Ticketing, Payments, PDF Invoicing, Cancellations & My Bookings**
   - [TicketBookingManagementView.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/TicketBookingManagementView.jsx), [TicketCreationForm.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/TicketCreationForm.jsx), [Dashboard.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/Dashboard.jsx), [TermsEditor.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/TermsEditor.jsx): Sections **A–J** covering Enquiries, Confirmed Bookings (`Full History` modal), Excel-like Manual Ticket Creation linked to `treks` & `profiles`, Manual Verified Payment Ledger (`admin_record_payment`), Private PDF Vault (`booking-documents`), Cancellation & Refund decisions (`admin_process_cancellation_refund`), Bulk Completed Treks (`admin_complete_bookings`), Email Delivery History & safe retries, and sanitized CSV Reporting.
   - [pdfDocument.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/pdfDocument.js): Zero-dependency A4 `%PDF-1.4` builder distinguishing `enquiry_ack`, `booking_confirmation`, `advance_receipt`, `final_receipt`, `cancellation_refund`, plus operational `generateOperationsSummaryPdf`.
   - [MyBookingsPage.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/MyBookingsPage.jsx), [customer.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/customer.js), [bookingBuckets.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/bookingBuckets.js): Customer-scoped views showing enquiries, active tickets, verified payments, private PDFs, communication logs, cancellation requests, and `Completed Treks` strictly gated by `status === 'completed'`.
3. **Operations Management Extension (Group Updates, Sender Identities, Leads, Pickups, Buses, Collections)**
   - [GroupUpdatesView.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/GroupUpdatesView.jsx), [spreadsheetImport.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/spreadsheetImport.js), [groupTemplates.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/groupTemplates.js): Binary `.xlsx` + `.csv` parsing, validation against DB `bookings`, **12** templates + `email_template_versions` versioning, Desktop/Mobile HTML preview, `JOIN WHATSAPP GROUP` button masking raw URLs + link revoke action, test send, and chunked batch dispatch (`<= 25`).
   - [EmailConfigurationView.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/EmailConfigurationView.jsx): Owner-only (`super_admin`/`root_infra_admin` + MFA Step-Up) sender identities without Gmail passwords.
   - [TrekLeadManagementView.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/TrekLeadManagementView.jsx), [TrekLeadPortal.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/trekLead/TrekLeadPortal.jsx) (`/trek-lead`), [CollectionMonitoringView.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/CollectionMonitoringView.jsx): Least-privilege Lead Portal isolated from `/control-room`, pickup points + status audit (`lead_update_pickup_status`), bus capacity enforcement (`fn_enforce_bus_capacity`), Cash/UPI collection submission (`awaiting_verification`), and two-step Admin Verification (`admin_verify_collection_report`, blocking self-verification).

---

## 2. Stabilisation Defects Found & Resolved (This Pass)
1. **Anon Table-Level Privilege Parity (Steps 33 & 35 SQL)**: Supabase's default `public` schema grants default `anon` table privileges on newly created tables, which would fail Step 34's `not has_table_privilege('anon', ...)` gate. Added explicit `REVOKE ALL ON TABLE ... FROM public, anon` and minimal `GRANT ... TO authenticated` across all 11 ticketing tables in Step 33 and all 13 operations tables in Step 35, and added `not has_table_privilege('anon', ...)` verification into Step 36.
2. **`profiles` Sign-In Column Drift (`sql33` vs `bookingOps.ts`)**: `customer_signin_notify` wrote `email_verified` and `last_sign_in_at` to `public.profiles`; added `email_verified boolean not null default false` and `last_sign_in_at timestamptz` cleanly to `sql33`.
3. **`business_invoice_settings` Column Names (`bookingService.js`)**: Fixed `fetchBusinessBillingConfig()` to select actual `sql33` column names (`company_legal_name`, `company_address`, `gst_number`, `sender_name`, etc.) instead of `brand_name` / `legal_entity_name` / `tax_registration_no`.
4. **Template Key & Variable Parity (`sql33`, `bookingOps.ts`, `TicketCreationForm.jsx`, `TicketBookingManagementView.jsx`)**: Normalized transactional email template keys (`signin_notification`, `booking_confirmation`, `payment_advance_receipt`, `payment_final_receipt`, `trip_completed`, `cancellation_status`, `refund_status`) and populated both variable aliases (`paid_amount`/`total_paid`, `account_email`/`customer_email`, `payment_amount`/`new_payment_amount`).
5. **Cancellation & Refund Constraint Parity (`TicketBookingManagementView.jsx`, `sql33`)**: Replaced invalid `<select>` refund status values (`refund_pending`, `no_refund`) with valid `refunds_refund_status_check` values (`requested`, `under_review`, `approved`, `refund_processing`, `partially_refunded`, `refunded`, `rejected`), defaulted empty refund amounts to `0`, and wrapped `p_refund_amount_paise` with `coalesce(..., 0)` in SQL.
6. **Section H Customer Field Name (`TicketBookingManagementView.jsx`)**: Fixed Completed Treks UI rendering from `b.customer_name` to `b.full_name`.
7. **Campaign Privacy (`sql35`)**: Dropped `group_campaigns_customer_own_read` from `group_communication_campaigns` so customer REST queries can never inspect bulk campaign settings or `whatsapp_group_link` directly (`email_campaign_recipients` customer self-read remains strictly scoped by `booking_id`).

---

## 3. Staging Migration Execution Order
Run strictly in **Staging Supabase (`uygidabjpzbcmmgwnrku`)** SQL Editor in order:
1. `ANTHARIKSHA_STAGING_SQL/33_BOOKING_TICKETING_INVOICING_MIGRATION.sql` (`BEGIN..COMMIT`) -> Expect notice `STEP33_BOOKING_TICKETING_MIGRATION_COMMITTED` (check if `STEP33_STORAGE_APPLIED` or `STEP33_STORAGE_NOTICE` prints).
2. `ANTHARIKSHA_STAGING_SQL/34_BOOKING_TICKETING_VERIFICATION.sql` (`READ_ONLY`) -> Expect 6 `PASS` rows (`CHECK 5` reports `PASS` or `BLOCKED` if Storage policy requires owner SQL).
3. `ANTHARIKSHA_STAGING_SQL/35_OPERATIONS_MANAGEMENT_MIGRATION.sql` (`BEGIN..COMMIT`) -> Expect notice `STEP35_OPERATIONS_MANAGEMENT_COMMITTED (28 treks preserved)`.
4. `ANTHARIKSHA_STAGING_SQL/36_OPERATIONS_MANAGEMENT_VERIFICATION.sql` (`READ_ONLY`) -> Expect 8 `PASS` rows.

**Rollback Considerations:** Both `33` and `35` wrap all DDL in `BEGIN; ... COMMIT;` (aborting atomically on any failure) and contain dependency-ordered manual rollback comments at the bottom (`DROP FUNCTION ...`, `DROP TABLE ...`) preserving `public.treks` (`28`) and existing `bookings`.

---

## 4. Edge Function Staging Deployment & Email Configuration Readiness
**Updated Edge Function:** `supabase/functions/admin-secure-ops` (`index.ts`, `handler.ts`, `authz.ts`, `bookingOps.ts`, `operationsOps.ts`)
- Registered Customer actions: `customer_signin_notify`, `customer_enquiry_notify`, `customer_cancellation_notify` (auth + ownership + rate limit).
- Registered Lead action: `ops_notify_collection_submitted` (active non-expired lead + ownership + admin-only alert).
- Registered Admin actions (RBAC + AAL2 + `admin_session_valid()` + Step-Up on `ops_save_sender_identity`): `send_booking_email`, `retry_booking_email`, `ops_save_sender_identity`, `ops_send_test_campaign_email`, `ops_process_campaign_batch`.

**Manual Staging Deployment Commands (DO NOT RUN ON PRODUCTION):**
```bash
supabase link --project-ref uygidabjpzbcmmgwnrku
supabase secrets set SMTP_SECRET="<STAGING_PROVIDER_KEY>" APPROVED_SMTP_HOSTS="smtp.resend.com"
supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku
```
**Email Provider Readiness Requirements:**
- Store only `SMTP_SECRET` / OAuth client secrets in Supabase Vault (`supabase secrets set`). Never enter Gmail passwords into the UI or DB.
- Verify domain SPF/DKIM/DMARC (recommended: Resend API / Amazon SES for bulk batches) before switching `verification_status = 'verified'` in Control Room -> **Email Configuration**.
- Without `SMTP_SECRET`, all transactional & test emails safely record `'pending_provider_config'` in `email_events` / `email_delivery_logs` without throwing 500s or falsely reporting delivery.
- Configure `email_settings` (`id = 1`) via Control Room -> **Email & SMTP** with Step-Up MFA before running live test-sends.

---

## 5. Observed Local Verification Results (Post-Final Fixes)
Executed via `task-4380` after all code and SQL edits completed:
- `node scripts/test_booking_ticketing.mjs`: **6 passed, 0 failed**.
- `node scripts/test_operations_extension.mjs`: **4 passed, 0 failed** (including binary `.xlsx`/`.csv`, CSV injection, 12 templates + masked WhatsApp link, SQL `$$` check, Step 35/36 guards, printable PDF, Edge RBAC & idempotency).
- `npm run test:p0`: **33 passed, 0 failed**.
- `npm run test:iam`: **55 passed, 0 failed**.
- `npm run scan:secrets`: **500 files scanned, 0 blocking findings (CRITICAL/HIGH)**.
- `npm run validate:sql`: **SKIPPED** (`@libpg-query/parser` not installed locally).
- `npm run build`: **2062 modules transformed**, `0` errors (`17.21s`).
- `npm run build:staging`: **2062 modules transformed**, `0` errors (`13.99s`).
- *(Note: Local live preview UI routes `/`, `/experiences/kudremukh`, `/trek-lead`, `/control-room` were verified with `0` console errors prior to this final schema-parity fix pass, and all tests/builds re-passed after the fixes. Live remote Staging database & SMTP execution remain untested remotely by policy.)*

---

## 6. Controlled Manual Staging Verification Checklist (20 Steps)

| # | Step | Exact Action | Expected Result |
|---|---|---|---|
| 1 | **Staging SQL 33** | Run `33_BOOKING_TICKETING_INVOICING_MIGRATION.sql` in Staging (`uygidabjpzbcmmgwnrku`) SQL Editor. | Prints `STEP33_BOOKING_TICKETING_MIGRATION_COMMITTED`; commits cleanly. |
| 2 | **Verify 34** | Run `34_BOOKING_TICKETING_VERIFICATION.sql` in Staging SQL Editor. | All 6 rows report `PASS` (or `BLOCKED` on check 5 -> apply Storage owner policies if needed). |
| 3 | **Staging SQL 35** | Run `35_OPERATIONS_MANAGEMENT_MIGRATION.sql` in Staging SQL Editor. | Prints `STEP35_OPERATIONS_MANAGEMENT_COMMITTED (28 treks preserved)`. |
| 4 | **Verify 36** | Run `36_OPERATIONS_MANAGEMENT_VERIFICATION.sql` in Staging SQL Editor. | All 8 rows report `PASS`, `TREKS_28_PRESERVED = PASS`. |
| 5 | **Deploy Edge** | Link `uygidabjpzbcmmgwnrku`, set `SMTP_SECRET` + `APPROVED_SMTP_HOSTS`, run `supabase functions deploy admin-secure-ops`. | Health action returns `ok: true`, `smtpSecretPresent: true`. |
| 6 | **Email Setup** | In `/control-room` -> **Email & SMTP** & **Email Configuration**, save Resend/SES sender (Step-Up MFA) & run **Send Live Test Email**. | Sender saved to `email_sender_identities`, audited in `audit_log`, test mail delivered to admin inbox. |
| 7 | **Customer Google Auth** | Open `/experiences` logged out, click **Book Now** on Kudremukh -> click **Continue with Google**. | Redirects through `/login?next=...` back to `/experiences/kudremukh`; enquiry modal auto-opens with welcome banner & triggers `signin_notification`. |
| 8 | **Booking Enquiry** | Fill customer phone, date, traveller roster, pickup, preferences, emergency contact, checkboxes -> click **Submit Booking Enquiry**. | Generates `AT-ENQ-...`, stays `'new'` (no confirmed ticket/payment), downloads `enquiry_ack` PDF, offers **Continue on WhatsApp**. |
| 9 | **Admin Ticket Create** | In `/control-room` -> **Ticket & Booking Management** -> **A**, click **Convert to Ticket** -> enter Total `₹8,998` & Advance `₹2,000` with UTR -> Submit. | Issues `AT-BK-...` + `AT-INV-...`, `outstanding_paise = 699800`, payment status `advance_partial`, uploads private PDF, dispatches email. |
| 10 | **Advance Payment Verify** | Verify Section **B** & **D** show `₹2,000` received and `₹6,998` balance. | `advance_receipt` PDF displays paid `₹2,000` and balance `₹6,998`. |
| 11 | **Full Payment Record** | On the booking, click **+ Record Payment** -> enter `₹6,998` with new UTR ref -> Submit. | `payment_status = 'fully_paid'`, `outstanding_paise = 0`, issues `final_receipt` PDF + triggers `payment_final_receipt` email. |
| 12 | **PDF Verification** | In Section **E**, click **PDF** to open signed URL from private `booking-documents` bucket. | Short-lived signed URL (`180s`) downloads valid PDF; direct unauthenticated Storage URL fails. |
| 13 | **My Bookings Verify** | Sign in as customer -> visit `/my-bookings`. | Enquiry, confirmed `AT-BK-...`, zero-balance receipt PDF, payment history visible; past confirmed booking is NOT auto-completed. |
| 14 | **Group Email Test** | In `/control-room` -> **Group Updates & Comms**, select template (`Pre-Trek Instructions`), add WhatsApp link, preview Desktop/Mobile -> **Send Test**. | Email received at test inbox with `JOIN WHATSAPP GROUP` button (no raw link shown in body text). |
| 15 | **Excel Import Test** | Upload a test `.csv`/`.xlsx` containing 1 valid row (`AT-BK-...`) + 1 duplicate email + 1 invalid email + 1 wrong date -> run **Confirm Bulk Send** (test mailbox only). | Flags 3 invalid rows, exports error CSV cleanly, dispatches strictly 1 valid test email with `skipped_invalid` logged for invalid rows. |
| 16 | **Trek Lead Login** | Create test Lead profile (UUID + email + expiry tomorrow) in **Trek Leads**; sign in at `/trek-lead` (and test visiting `/control-room`). | `/trek-lead` shows assigned departure only; `/control-room` denies access cleanly. |
| 17 | **Pickup Management** | Assign Lead A to `Silk Board` only (`can_modify_other_pickups = false`); log in as Lead A -> transition passenger `pending` -> `arrived`. | Succeeds & logs `pickup_status_history`; attempting to edit another pickup customer fails with `42501`. |
| 18 | **Bus Allocation** | Create bus with `seating_capacity = 2`; assign 2 pax booking -> try assigning additional pax. | First succeeds (`2/2 seats used`); extra pax rejected by both UI and `fn_enforce_bus_capacity()` trigger. |
| 19 | **Collection & Verify** | Create partial balance booking -> Lead submits Cash/UPI collection report at `/trek-lead`; verify booking stays unpaid until Finance Admin clicks **Verify & Credit** in **Collection Monitoring**. | Lead submission alerts admin only (`awaiting_verification`); self-verification fails (`42501`); admin verification updates `booking_payments` & customer `/my-bookings`. |
| 20 | **Cancellation, Refund & Completion** | Customer requests cancellation in `/my-bookings`; admin reviews in Section **F** (Approve + Refund Reference) and tests Section **H** bulk completion on separate test booking. | Cancellation logs `refunds` + sends PDF statement; Section **H** marks selected booking `'completed'` & only then moves it to Completed Treks in `/my-bookings`. |

---

## 7. Production Restrictions & Deferred Future Roadmap
- **Strict Prohibitions:** Do **not** run Git commits/pushes, Vercel deployments, Edge deployments, or SQL queries against Production (`nyeuhreixmpajemmhhwb`) or alter existing `28` `treks` rows without explicit owner approval after full Staging sign-off.
- **Deferred Future Enhancements (All Disabled by Design):**
  - Live Payment Gateway (`PAYMENT_GATEWAY_STATUS.enabled = false`, `"Online Payment Coming Soon"`)
  - Automated WhatsApp Business API (`WHATSAPP_API_STATUS.enabled = false`, `"Automated WhatsApp Coming Soon"`)
  - Live Google Sheets OAuth Sync (`GOOGLE_SHEETS_SYNC_STATUS.enabled = false`, `"Google Sheets Sync Disabled Until Configured"`)
  - Automated drip customer marketing workflows & advanced revenue BI analytics.

---

## Readiness Decision
**`STAGING READY`**
Local implementation, defect remediation, secret scanning, security/unit test suites, and default + staging Vite builds pass cleanly with zero blocking issues. Remote Staging SQL execution, Edge deployment, and live multi-account Staging verification are ready to proceed under controlled admin supervision.

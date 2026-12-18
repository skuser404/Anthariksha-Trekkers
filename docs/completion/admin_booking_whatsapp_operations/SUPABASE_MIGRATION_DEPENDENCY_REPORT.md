# Supabase migration dependency report — steps 66 to 77

Date: 2026-12-15. Scope: the database (backend) part of the "Master admin, database, booking, WhatsApp and operations" brief.
Nothing in this report has been run on any Supabase project. All SQL below is prepared locally for the owner to review and run by hand.

| Project | ID | Role |
|---|---|---|
| Staging | `uygidabjpzbcmmgwnrku` | Target of every file in `ANTHARIKSHA_STAGING_SQL/` |
| Production | `nyeuhreixmpajemmhhwb` | Not targeted by any file here. Only the read-only inventory `ANTHARIKSHA_PRODUCTION_SQL/PRODUCTION_RECONCILIATION_R00_READ_ONLY_INVENTORY.sql` is prepared for it. |

Gemini's frontend-side report with the same name is `docs/enterprise/SUPABASE_MIGRATION_DEPENDENCY_REPORT.md`. It covers steps 01–67; this report covers 66–77 in detail.

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | Migrations 66, 68, 70, 72, 74, 76 with rollbacks (66R … 76R) and read-only verifications (67, 69, 71, 73, 75, 77). Production read-only inventory R00. |
| Existing functionality preserved | No existing table, column or row is changed or deleted. Existing functions keep their names and arguments. Two existing functions are redefined with compatible behaviour: `customer_submit_booking_enquiry_quoted` (step 66: coupon reservation) and `admin_create_ticket` (step 70: defect fix, see §4). |
| Migration prepared but not executed | All twelve files above, on staging and on production. |
| Configuration missing | None needed to run the SQL. WhatsApp sending needs Meta credentials (see the credentials checklist). |
| Owner approval required | Running each step on staging, one at a time. Any production step, which needs the R00 output first. |
| Deferred for QA | Multi-user checks on staging after each step (see the QA plan). |
| Deferred for production | Every production change. It will be written from the R00 output, never copied from staging. |

## 2. Order and dependencies

```
already on the staging chain:  33 → 35 → 47 → 50 → 52 → (62)
new:                           66 → 68 → 70 → 72 → 74 → 76
verify after each:             67    69    71    73    75    77
roll back in reverse:          76R → 74R → 72R → 70R → 68R → 66R
```

Each migration's first block (the "preflight") stops with a clear message, and changes nothing, if an earlier step is missing:

| Step | Refuses to run unless these are present |
|---|---|
| 66 | Step 50: campaigns and coupons, `coupon_redemptions.enquiry_id`, `_booking_quote`, `customer_submit_booking_enquiry_quoted`; helpers from step 16 |
| 68 | Step 33 (booking and ticketing), step 35 (operations), `site_settings` (step 03), helpers from steps 11, 15, 16, 33, 47, and `business_invoice_settings.whatsapp_api_enabled` |
| 70 | Steps 33, 35, 47, 50 + 66 (server quote, coupon reservation), 68, and admin helpers from 15/16 |
| 72 | Steps 35, 52 (trip lifecycle), 68, 70 |
| 74 | Bookings, enquiries, profiles, `contact_messages`, step 68 (notifications, WhatsApp outbox), step 70 (booking stages) |
| 76 | Step 62 (reports), 66, 68, 70, 72, 74 |

Each rollback refuses to run while a later step is installed. It checks for the later step's **functions**, because later rollbacks keep tables that hold rows. So 72R works after 74R even when grievance records were kept, and 68R works after 70R even when tickets were kept.

| Rollback | Refuses while this function exists |
|---|---|
| 66R | `customer_submit_booking_request(jsonb)` (step 70) |
| 68R | `customer_submit_booking_request(jsonb)` (70), `admin_departure_overview(date, date)` (72), `customer_submit_grievance(jsonb)` (74) |
| 70R | `admin_departure_overview(date, date)` (72), `customer_submit_grievance(jsonb)` (74) |
| 72R | `customer_submit_grievance(jsonb)` (74) |
| 74R | `admin_operations_report(text, date, date, integer)` (76) |
| 76R | nothing later |

## 3. Section K — per migration

### Step 66 — `66_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_MIGRATION.sql`

| Field | Detail |
|---|---|
| Purpose | Reusable campaign popup configuration. Server-side coupon eligibility: departure window, specific dates, audience. Coupons are reserved on the enquiry and applied on the booking, with append-only history. |
| Target | Staging `uygidabjpzbcmmgwnrku` |
| Requires | 50 (and 16) |
| Kind | Schema + functions. No data change. |
| Tables | `seasonal_campaigns` + popup columns (`campaign_type`, `popup_enabled`, `popup_title`, …); `coupons` + eligibility columns (`eligible_departure_from/to`, `eligible_departure_dates`, `customer_audience`); new `coupon_validation_events` (append-only) |
| Functions | `get_campaign_popup(path)` (public); `customer_submit_booking_enquiry_quoted` (redefined, same 17 arguments); `admin_save_coupon_rules`; `admin_void_coupon_redemption`; coupon-history triggers |
| RLS / storage | RLS on the new table (coupon managers read). No storage change. |
| Before → after | Before: a coupon is checked only by code and dates. After: the server checks departure and audience rules; opening the popup or signing in uses nothing; every reserve, apply, release and void is recorded. |
| Verification | `67_…_VERIFICATION.sql` — 10 rows, all PASS/INFO |
| Rollback | `66R_…_ROLLBACK.sql`. Restores the step 50 functions; keeps coupon history if it holds rows. |
| Destructive rollback? | No (an empty history table is dropped). |
| Owner approval | Yes, to run on staging. |
| Simulation | `t_step66.mjs` 45/45 PASS (PGlite, staging chain) |

### Step 68 — `68_COMMUNICATIONS_AND_WHATSAPP_MIGRATION.sql`

| Field | Detail |
|---|---|
| Purpose | Central WhatsApp settings (no number hard-coded), 33 message templates, consent ledger, message outbox and delivery log, staff and customer in-app notifications, the customer's channel choice after Book Now, retention purge |
| Requires | 33, 35, 03, 11, 15, 16, 47 |
| Kind | Schema + functions + seed rows for templates and one settings row. No existing row changed. |
| Tables (new) | `whatsapp_settings`, `communication_templates`, `communication_messages`, `communication_delivery_events`, `communication_consent_events`, `customer_contact_preferences`, `staff_notifications`, `customer_notifications` |
| Columns (new) | `booking_enquiries.preferred_contact_channel`, `whatsapp_e164`, WhatsApp consent flags, `channel_selected_at` |
| Functions | Public: `get_public_contact_config`. Customer: `customer_get/set_contact_preferences`, `customer_set_enquiry_contact_channel` (7 arguments), `customer_record_whatsapp_handoff`, `customer_list_notifications`, `customer_mark_notifications_read`. Staff: `admin_list_staff_notifications`, `admin_mark_staff_notifications_read`, `admin_get/save_whatsapp_settings`, `admin_list/save_communication_template(s)`, `admin_prepare_whatsapp_message`, `admin_record_whatsapp_handoff`, `admin_communication_history`. Service role only: `svc_whatsapp_claim`, `svc_whatsapp_mark_sent`, `svc_whatsapp_mark_failed`, `svc_whatsapp_record_status`, `svc_whatsapp_record_opt_out`, `svc_purge_communication_content` |
| Triggers | `trg_booking_enquiries_channel_guard`: a client insert cannot pre-set consent flags |
| RLS / storage | RLS on every new table; clients have select only, with all writes through functions. No storage change. |
| Before → after | Before: WhatsApp exists only as `wa.me` links built in the browser. After: one settings record, consent recorded per number and purpose, messages queued and **held** (`held_disabled`) until Meta templates and the Edge Function are configured. Customers without consent are `suppressed`. |
| Verification | `69_…_VERIFICATION.sql` — 12 rows |
| Rollback | `68R_…_ROLLBACK.sql`. Removes functions; keeps consent, message and delivery history if they hold rows. |
| Destructive rollback? | No |
| Owner approval | Yes |
| Simulation | `t_step68.mjs` 58/58 PASS |

### Step 70 — `70_BOOKING_REQUESTS_STAGES_AND_TICKETS_MIGRATION.sql`

| Field | Detail |
|---|---|
| Purpose | Booking requests, the 12 booking stages, staff enquiry queue, confirmation at the server price, tickets with QR verification, and the fix for the step 33 ticket defect |
| Requires | 33, 35, 47, 50, 66, 68, 15/16 |
| Kind | Schema + functions + triggers. One settings row inserted. No existing row changed. |
| Tables (new) | `booking_process_settings` (one row: ticket rule), `booking_enquiry_events` (append-only), `booking_tickets`, `booking_ticket_events` (append-only) |
| Columns (new) | `booking_enquiries.request_kind`, `assigned_to`, `assigned_at`, `follow_up_at`, `last_contacted_at`, `closed_reason` |
| Functions | Customer: `customer_submit_booking_request`, `customer_booking_overview`, `customer_get_booking_timeline`, `customer_get_ticket`. Staff: `admin_enquiry_queue`, `admin_assign_enquiry`, `admin_add_enquiry_note`, `admin_record_enquiry_contact`, `admin_set_enquiry_status`, `admin_confirm_booking_request`, `admin_issue_ticket`, `admin_reissue_ticket`, `admin_cancel_ticket`, `admin_attach_ticket_document`, `admin_get_ticket`, `admin_booking_timeline`, `admin_get/save_booking_process_settings`, `staff_verify_ticket`. Redefined: `admin_create_ticket` (two-line fix). Computed columns `booking_stage(bookings)` and `enquiry_stage(booking_enquiries)` |
| Triggers | 10: enquiry created and notify; booking workflow (auto ticket, confirmed notice); ticket auto-cancel on booking cancellation; payment, cancellation and refund notices (deferred to commit, never block the save) |
| RLS / storage | RLS on new tables; customers read their own tickets; staff read via `fn_can_view_ticketing`. Ticket PDFs use the existing `booking-documents` bucket (step 33); no storage policy change. |
| Before → after | Before: Book Now creates an enquiry; staff create tickets by hand; the admin ticket form fails (see §4). After: Book Now creates a **booking request** shown as "awaiting confirmation", never as confirmed or paid. Staff confirm at the server's quoted price; any override needs a reason and step-up. A ticket is issued by the owner's rule (default: on staff confirmation). The QR holds only a random code. |
| Verification | `71_…_VERIFICATION.sql` — 14 rows (BT-14 checks the fix) |
| Rollback | `70R_…_ROLLBACK.sql`. Restores `admin_create_ticket` to the exact step 33 text (with its defect); keeps tables that hold rows. |
| Destructive rollback? | No |
| Owner approval | Yes, and the owner chooses the ticket rule (staff confirmation / advance paid / fully paid) |
| Simulation | `t_step70.mjs` 84/84 PASS (includes CT-00: defect reproduced on the unmodified chain; CT-01: fixed; RB-00a/b: 66R and 68R refuse while step 70 is installed) |

### Step 72 — `72_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_MIGRATION.sql`

| Field | Detail |
|---|---|
| Purpose | Departure capacity and seats, public listing, close/reopen, reschedule, cancel, manifests, attendance, incidents, transport status, pickup-change notices, group announcements |
| Requires | 35, 52, 68, 70 |
| Kind | Schema + functions + triggers. No existing row changed. |
| Columns (new) | `trek_departures`: `capacity` (null = no limit), `booking_cutoff_at`, `listed_publicly` (default false), `closed_for_booking_at`, `closed_by`, `close_reason`, `rescheduled_from`, `reschedule_reason`, `cancel_reason`; `departure_passenger_assignments.present_count`; `bus_assignments.driver_name`, `transport_status`, `status_updated_at`, `status_note` |
| Tables (new) | `departure_incidents` (AT-INC reference), `departure_operation_events` (append-only) |
| Functions | Public: `get_public_departures`. Staff: `admin_departure_overview`, `admin_save_departure_settings`, `admin_close/reopen/reschedule/cancel_departure`, `admin_departure_manifest` (audited), `admin_record_attendance`, `admin_report_incident`, `admin_update_incident`, `admin_update_transport_status`, `admin_queue_departure_announcement`, `admin_departure_communication_summary`. Trek Lead: `lead_departure_manifest` (own pickups only, no e-mail), `lead_record_attendance`, `lead_report_incident`, `lead_update_transport_status`, `lead_report_departure_completed` |
| Triggers | Capacity guards (cannot overbook; capacity cannot drop below seats booked); pickup-change notices |
| Before → after | Before: departures have no capacity or public listing. After: seats are counted from real bookings; a departure is public only when staff list it. Cancelling a departure does **not** cancel bookings: staff get the list to decide refunds or moves. |
| Verification | `73_…_VERIFICATION.sql` — 10 rows |
| Rollback | `72R_…_ROLLBACK.sql`. Keeps incidents, the log and used columns. |
| Destructive rollback? | No |
| Owner approval | Yes, and capacities and listing decisions are the owner's |
| Simulation | `t_step72.mjs` 47/47 PASS |

### Step 74 — `74_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_MIGRATION.sql`

| Field | Detail |
|---|---|
| Purpose | Grievance redressal with 48-hour acknowledgement and one-month resolution dates, staff handling with full history, deadline alerts, customer search and 360 view, support notes |
| Requires | 33/47, 68, 70; reuses `contact_messages` (stage 2) as a source without changing it |
| Kind | Schema + functions. No existing row changed. |
| Tables (new) | `customer_grievances` (AT-GRV reference), `grievance_events` (append-only; internal or customer-visible), `customer_support_notes` (append-only) |
| Functions | Customer: `customer_submit_grievance` (5 a day), `customer_list_grievances`, `customer_get_grievance`, `customer_add_grievance_message`. Staff: `admin_list_grievances`, `admin_get_grievance`, `admin_update_grievance` (acknowledge, assign, reply, note, status, resolve, close, reopen; audited), `admin_log_grievance_on_behalf` (phone, e-mail, WhatsApp, in person, contact form; optional `received_at` so the dates run from when the complaint arrived), `admin_scan_grievance_deadlines`, `admin_search_customers` (masked), `admin_customer_360` (audited), `admin_add_customer_note`. Service role: `svc_scan_grievance_deadlines` |
| Access | Handle: super admin, admin, booking admin, support admin, with MFA. Read: those plus read-only auditor. |
| Before → after | Before: complaints arrive only as contact-form messages. After: each has a reference, due dates, history, an owner and alerts. Customers follow it in their account. |
| Verification | `75_…_VERIFICATION.sql` — 9 rows |
| Rollback | `74R_…_ROLLBACK.sql`. Removes functions; keeps grievance records that hold rows (read access rewritten without the step 74 helpers). |
| Destructive rollback? | No |
| Owner approval | Yes, plus the grievance officer's name and contact (owner input; not invented) |
| Simulation | `t_step74.mjs` 48/48 PASS (includes the received time for complaints logged by staff) |

### Step 76 — `76_REPORTS_DASHBOARD_AND_EXPORTS_MIGRATION.sql`

| Field | Detail |
|---|---|
| Purpose | 11 new reports next to the 9 from step 62, dashboard counts, audited CSV export |
| Requires | 62, 66, 68, 70, 72, 74 |
| Kind | Functions only. Writes one audit row per export. |
| Functions | `admin_report_catalogue`, `admin_operations_report(report, from, to, limit)`, `admin_export_report(report, from, to)`, `admin_dashboard_operations_summary`; internal `_report_catalogue`, `_csv_cell` |
| Reports | New: bookings_daily, bookings_weekly, revenue_monthly, booking_stages, customers (masked), trek_leads, pickup_transport, incidents, communications, campaign_performance, grievances. From step 62 (unchanged, passed through): revenue_by_trip, payments, outstanding, refunds, cancellations, coupons, departures, collections, enquiry_funnel |
| Access | View: `bookings.view`. Export: `bookings.export` or `analytics.export` plus MFA; personal-data reports (customers, outstanding) need `bookings.export`. By default only super admin and finance admin hold export permissions. |
| Before → after | Before: 9 reports, exported by the browser without a record. After: 20 reports; server-built CSV (money in rupees, Excel-safe cells) with an audit row. |
| Verification | `77_…_VERIFICATION.sql` — 7 rows |
| Rollback | `76R_…_ROLLBACK.sql`. Drops the step 76 functions only. |
| Destructive rollback? | No |
| Owner approval | Yes, plus who may export |
| Simulation | `t_step76.mjs` 40/40 PASS |

## 4. Key finding — `admin_create_ticket` defect (step 33)

In step 33, `admin_create_ticket` looks for an earlier booking with the same `client_request_id` using `SELECT … INTO`. When no row matches, PL/pgSQL sets **all** target variables to null, including the status and amounts the function goes on to use. The insert then fails with error 23502 (null value). The admin ticket form (`src/admin/modules/TicketCreationForm.jsx`) always sends a `client_request_id`. So **creating a ticket from the admin form fails wherever step 33 is installed.**

- Reproduced in the simulation on the unmodified chain (`t_step70` CT-00), and fixed by step 70 §7b (CT-01).
- The fix is two exact edits, generated from the step 33 text, so nothing else in the function changes.
- Production: the R00 inventory reports `DEFECT_PRESENT`, `FIXED` or `NOT_INSTALLED` (section "04 defect"). Whether production is affected is **not verified**.

## 5. Production

Production must not receive these files. See `SUPABASE_PRODUCTION_EXECUTION_GUIDE.md`: run R00 (read-only), share the result, and production scripts will then be written for what production actually holds.

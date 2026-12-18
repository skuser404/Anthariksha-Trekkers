# Admin database completion report (backend)

Date: 2026-12-15. Scope: the database and server side of the admin panel, for steps 66 → 76.
Gemini's frontend report with the same name is `docs/enterprise/ADMIN_DATABASE_COMPLETION_REPORT.md`.
**Nothing here has been run on Supabase, deployed or committed.**

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | 6 migrations (66, 68, 70, 72, 74, 76): 18 new tables, about 85 callable functions, rollbacks, verifications; S00 (staging status) and R00 (production inventory), both read-only; the `whatsapp-messaging` Edge Function |
| Existing functionality preserved | No existing table, column, row or permission is removed or changed. Two functions are redefined with the same arguments and compatible behaviour: `customer_submit_booking_enquiry_quoted` (step 66) and `admin_create_ticket` (step 70, defect fix). Existing admin RPCs used by the frontend are untouched (§5). |
| Migration prepared but not executed | All six, on staging. None for production. |
| Configuration missing | None for the SQL |
| Owner approval required | Running each step; owner settings listed in §6 |
| Deferred for QA | Admin screens wired to the new functions (frontend work, §5); multi-role tests on staging |
| Deferred for production | Everything, after R00 (`SUPABASE_PRODUCTION_EXECUTION_GUIDE.md`) |

## 2. What already existed and was reused (checked in the SQL files)

| Existing piece | Reused for |
|---|---|
| Admin roles in `admin_role_assignments` (super_admin, admin, booking_admin, finance_admin, support_admin, content_admin, read_only_auditor, …) with `has_admin_role()`, `has_admin_permission()`, `admin_mfa_satisfied()` | Every new staff function. No new role system. |
| `fn_can_view_ticketing()` / `fn_can_manage_ticketing()` (step 33) | Booking, ticket, departure and report access |
| `_audit()` (step 16) | Every staff write, every export, every customer-360 view |
| `bookings`, `booking_enquiries`, `booking_payments`, `invoices`, `refunds`, `cancellations`, `booking_documents` (step 33) | Booking stages and tickets are computed from these. No duplicate booking table. |
| `trek_departures`, `departure_pickup_points`, `departure_passenger_assignments`, `bus_assignments`, `trek_lead_assignments` (step 35) | Capacity, manifests, attendance, transport. Columns were added; no new departure table. |
| `seasonal_campaigns`, `coupons`, `coupon_redemptions` (step 50) | Campaign popup and coupon rules. Columns were added. |
| `contact_messages` | Source for grievances logged from the contact form. Not changed. |
| `email_events` (step 33) | E-mail stays there. The communication history merges it with WhatsApp; no second e-mail table. |
| `admin_report()` (step 62) | Its 9 reports pass through unchanged in step 76 |

**New tables, and why no existing table fits:**

| Table | Step | Why it is new |
|---|---|---|
| `coupon_validation_events` | 66 | No coupon history existed |
| `whatsapp_settings`, `communication_templates`, `communication_messages`, `communication_delivery_events`, `communication_consent_events`, `customer_contact_preferences`, `staff_notifications`, `customer_notifications` | 68 | E-mail tables are e-mail-only. `user_marketing_preferences` holds e-mail marketing choices; WhatsApp consent must be recorded per number and purpose, with proof. |
| `booking_process_settings`, `booking_enquiry_events`, `booking_tickets`, `booking_ticket_events` | 70 | No ticket versions, no QR code, no enquiry history existed |
| `departure_incidents`, `departure_operation_events` | 72 | `security_incidents` is for IT security, not trip incidents |
| `customer_grievances`, `grievance_events`, `customer_support_notes` | 74 | Contact messages have no reference, due dates or history |

## 3. Security model (applies to every new object)

- RLS is on for every new table. Clients get **select only**; every write goes through a function that checks the caller. A static check enforces this (`scripts/test_backend_steps_66_76.mjs`).
- Every security-definer function has `set search_path = pg_catalog, pg_temp`.
- Internal helpers (`_…`) are revoked from `anon` and `authenticated`. Service functions (`svc_…`) are granted to `service_role` only.
- Staff writes need MFA (`admin_mfa_satisfied()`) and are audited.
- History tables are append-only. A trigger refuses update and delete.
- Customers see only their own rows. Contact details shown to staff lists are masked; full details appear only where the job needs them, in audited views (customer 360, manifests).

## 4. Who can do what

| Area | View | Change |
|---|---|---|
| Enquiries, bookings, tickets | `bookings.view` (booking, finance, support admins, auditors) | `bookings.update` or `bookings.approve` + MFA |
| Price override on confirmation | — | Same, plus a reason and a fresh step-up; audited |
| WhatsApp settings | admin, super admin + MFA | admin, super admin + MFA |
| Message templates | `bookings.view` (list) | admin, super admin + MFA |
| Departures, manifests, incidents | `bookings.view` | `bookings.update` or `bookings.approve` + MFA; Trek Leads only for their own departure and pickups |
| Grievances | admin, booking, support admins, read-only auditor | admin, booking, support admins + MFA |
| Reports | `bookings.view` | Export: `bookings.export` or `analytics.export` + MFA. Personal-data reports need `bookings.export`. By default only super admin and finance admin. |

## 5. API contract for the admin and customer screens (frontend, Gemini)

Today **no frontend file calls any step 66 → 76 function** except `get_campaign_popup`, which falls back safely while step 66 is not installed. Every function below is ready on the database side once its step runs. All return `jsonb` unless noted. Errors use Postgres codes: `42501` permission, `22023` invalid input, `P0002` not found, `23505` duplicate.

### Customer side

| Screen | Call | Notes |
|---|---|---|
| Book Now (BookingModal) | `customer_submit_booking_request(p_request)` | One call. `p_request` keys: `trek_id`, `trek_name`, `customer_name`, `customer_email`, `contact_phone`, `departure_date`, `traveller_count`, `traveller_details` (array), `pickup_location`, `accommodation_pref`, `transport_pref`, `emergency_contact`, `special_requests`, `terms_version`, `privacy_version`, `client_request_id` (uuid), `coupon_code`, `contact_channel` (`whatsapp`/`email`), `whatsapp_number`, `whatsapp_service_consent`, `whatsapp_marketing_consent`, `consent_version`. Returns `enquiry_id`, `stage`, `stage_label`, `contact`, `notice`. Show the notice: it is a request, not a confirmed booking. |
| My bookings | `customer_booking_overview()`, `customer_get_booking_timeline(p_enquiry_id, p_booking_id)`, `customer_get_ticket(p_booking_id)` | The ticket JSON carries `qr_payload` (a link with a random code). Render it as a QR image in the browser. |
| Contact preferences | `customer_get_contact_preferences()`, `customer_set_contact_preferences(p_preferred_channel, p_whatsapp_number, p_service_opt_in, p_marketing_opt_in, p_policy_version)` | Two separate boxes, both unticked by default |
| Notifications | `customer_list_notifications(p_limit)`, `customer_mark_notifications_read(p_ids)` | |
| WhatsApp hand-off | `customer_record_whatsapp_handoff(p_message_id)` | Records "opened". It never means sent or delivered. |
| Grievances | `customer_submit_grievance(p)`, `customer_list_grievances()`, `customer_get_grievance(p_grievance_id)`, `customer_add_grievance_message(p_grievance_id, p_message)` | `p` keys: `category`, `subject`, `description`, `booking_id`, `preferred_channel`, `contact_phone`. Limit 5 a day. |
| Departures on a trip page | `get_public_departures(p_trek_id)` | Only departures staff have listed |
| Contact numbers everywhere | `get_public_contact_config()` | Replaces numbers hard-coded in the frontend (see the WhatsApp report) |

### Staff side

| Screen | Calls |
|---|---|
| Enquiry queue | `admin_enquiry_queue(p_filter, p_limit)`, `admin_assign_enquiry`, `admin_add_enquiry_note`, `admin_record_enquiry_contact`, `admin_set_enquiry_status`, `admin_booking_timeline` |
| Confirm a request | `admin_confirm_booking_request(p_enquiry_id, p_payload)` — uses the server quote. `p_payload` keys: `departure_id`, `pickup_location`, `return_date`, `advance_amount_paise`, `payment_method`, `payment_reference`, `payment_date`, `admin_notes`; `total_override_paise` needs `override_reason` and a fresh step-up |
| Tickets | `admin_get_ticket`, `admin_issue_ticket`, `admin_reissue_ticket`, `admin_cancel_ticket`, `admin_attach_ticket_document`, `staff_verify_ticket(p_code)`; settings `admin_get/save_booking_process_settings` |
| Departures | `admin_departure_overview(p_from, p_to)`, `admin_save_departure_settings`, `admin_close/reopen/reschedule/cancel_departure`, `admin_departure_manifest`, `admin_record_attendance`, `admin_update_transport_status`, `admin_queue_departure_announcement`, `admin_departure_communication_summary` |
| Incidents | `admin_report_incident`, `admin_update_incident` |
| Trek Lead portal | `lead_departure_manifest`, `lead_record_attendance`, `lead_report_incident`, `lead_update_transport_status`, `lead_report_departure_completed` |
| WhatsApp | `admin_get/save_whatsapp_settings`, `admin_list/save_communication_template(s)`, `admin_prepare_whatsapp_message`, `admin_record_whatsapp_handoff`, `admin_communication_history` |
| Staff notifications | `admin_list_staff_notifications`, `admin_mark_staff_notifications_read` |
| Grievances and customers | `admin_list_grievances`, `admin_get_grievance`, `admin_update_grievance`, `admin_log_grievance_on_behalf`, `admin_scan_grievance_deadlines`, `admin_search_customers`, `admin_customer_360`, `admin_add_customer_note` |
| Coupons | `admin_save_coupon_rules`, `admin_void_coupon_redemption` |
| Reports and dashboard | `admin_report_catalogue()`, `admin_operations_report(p_report, p_from, p_to, p_limit)`, `admin_export_report(p_report, p_from, p_to)`, `admin_dashboard_operations_summary()` |

### Defects found in current frontend code (Gemini's files, not edited)

| File | Problem | Fix |
|---|---|---|
| `src/admin/modules/OperationsReportsView.jsx` — "Customer Directory" | Reads `profiles` (full name, e-mail, phone) in the browser and exports it as CSV: no export permission check, no audit, unmasked | Use `admin_operations_report('customers', …)` and `admin_export_report` |
| same — "Trek Lead Assignment" | Selects `lead_role`, `assigned_at`, `notes` from `trek_lead_assignments`; the columns are `role_type`, `created_at`, `responsibility_notes`. The query fails. | Use report `trek_leads` |
| same — "Communication Delivery" | Selects `recipient_email` from `email_events`; the column is `recipient_masked`. The query fails. Key `communication` ≠ server key `communications`. | Use report `communications` |
| same — browser CSV export | Exports without the server's permission check or audit | Use `admin_export_report`; it returns the finished CSV and filename |
| `src/components/BookingModal.jsx` | Records the chosen channel and WhatsApp number by appending text to `special_requests`. Consent is not stored as a consent record. | After step 70, call `customer_submit_booking_request` with the channel and consent fields |

## 6. Owner settings the database waits for

Ticket rule (step 70); admin alert numbers and business WhatsApp number (step 68); departure capacities and public listing (step 72); grievance officer (step 74); who may export (step 76). Details: `OWNER_CONFIGURATION_AND_CREDENTIALS_CHECKLIST.md`.

## 7. Checks run (implementation level, not QA)

| Check | Result |
|---|---|
| PGlite simulations `t_step66` … `t_step76`, `t_s00`, `t_r00` | 45, 58, 84, 47, 48, 40, 12, 10 — all pass |
| `scripts/test_backend_steps_66_76.mjs` | 16/16 |
| `npm run test:p0`, `test:iam`, `test:site`, `test:catalogue`, `test:auth`, `test:security` | pass (see the final summary) |

A simulation is not Supabase. The staging verifications (67 … 77) are the real check.

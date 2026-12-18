# 04 — Frontend ↔ backend integration trace

Date: 15 December 2026.

**Method**
- Every `rpc('…')` call in `src/` was listed (67 literal call sites, plus five generic wrappers that pass a name through: `adminIam.js`, `reviews.js`, `theme.js`, `ThemeStudioView.jsx`, `supabaseAdapter.js`).
- Each call was matched to the staging migration that defines the function.
- The changed workflows were traced end to end.

Nothing was called against a live database. "Production" columns use the owner's R00 report: steps 23, 32, 33, 35, 37, 39 and 41 installed; 43 partial; 45–76 missing.

---

## 1. Workflow trace

| # | Workflow | Component → service | Server function (staging step) | Auth on the server | Idempotency / retry | Missing-function behaviour | Tests |
|---|---|---|---|---|---|---|---|
| W1 | Customer booking request | `BookingModal.jsx` → `bookingService.submitCustomerEnquiry` | `customer_submit_booking_request` (70, uses the 68 consent helpers) → fallback `customer_submit_booking_enquiry_quoted` (50/66) → fallback `customer_submit_booking_enquiry` (33) | Signed-in customer (`auth.uid()`; 42501 otherwise); server-side price | `client_request_id` (unique) | Falls back one level at a time (`isMissingRpc`). A coupon on the last fallback gives a plain message. | CD-05 ×4, PH-01, `t_step70` |
| W2 | Price preview with coupon | `pricing.js` | `preview_booking_pricing` (43/50) | public, server price | read-only | `pricing.js:136` detects a missing function | `test:catalogue` |
| W3 | Admin ticket creation | `TicketCreationForm.jsx` | `admin_create_ticket` (33 → 70 → **78**) | `fn_can_manage_ticketing` (bookings.update/approve + MFA, see SF-01); step-up for price overrides | one request id per ticket, reused on retry (CD-04) | `explainTicketError` maps 23503, 23502 and 42501 | CD-01 ×4, `t_step70`, `t_step78` |
| W4 | Record a payment | `TicketBookingManagementView.jsx:1029` | `admin_record_payment` (33) | `fn_can_manage_ticketing`; reference required; overpayment refused without adjustment | server ledger | — | `t_step70`, `test:hardening` |
| W5 | Cancellation and refund | `bookingService.js:312`, `TicketBookingManagementView.jsx:1203` | `customer_request_cancellation`, `admin_process_cancellation_refund` (33) | owner of the booking / ticketing staff | — | — | `test:hardening` |
| W6 | Operations reports and export | `OperationsReportsView.jsx` → `operationsReports.js` | `admin_operations_report`, `admin_export_report` (76) → fallback `admin_report` (62, nine legacy keys) | `bookings.view` / export permission + MFA (76); export is audited | read-only | Banner naming the missing step; **no browser export fallback** | SF-06 ×2, `t_step76`, `t_step62` |
| W7 | Coupon administration | `couponAdmin.js` | `admin_save_coupon`, `admin_set_coupon_active`, `admin_delete_coupon`, `admin_coupon_usage`, `admin_release_coupon_reservation` (50) | `_can_manage_coupons`; step-up for save and delete (activation and release: SF-08) | — | `couponAdmin.js:13` detects step 50 missing | `t_step82`, `test:catalogue` |
| W8 | Campaign popup | `CampaignPopup.jsx:127` | `get_campaign_popup` (66) | public (`anon`) | read-only | On error it falls back to the bundled campaign data | `t_step66` |
| W9 | Customer 360 | `BusinessFinanceView.jsx` | table reads under RLS: `booking_enquiries.preferred_contact_channel` (68), `email_events` | admin RLS | read-only | The channel query error is ignored, and the legacy tag is used instead | CD-05 static test |
| W10 | WhatsApp | header, footer, buttons, `whatsappTemplates.js` | none from the browser; `wa.me` links only | — | — | API off (SF-11) | `test_whatsapp_messaging` 17/17 |
| W11 | Dashboard | `Dashboard.jsx:416` | `admin_dashboard_summary` (62) and an `audit_log` read | admin | read-only | — | **CD-08**: reads `audit_log.table_name`, which does not exist |

---

## 2. What changed in this audit

**W1: booking form (CD-05)**
- *Request.* `buildBookingRequest()` sends one `p_request` jsonb with:
  - the existing booking fields (trek id, dates, travellers, traveller details, pickup, preferences, emergency contact, special requests, policy versions, `client_request_id`, coupon code);
  - `contact_channel`, `whatsapp_number` (E.164, the same rule as server `_e164`), `whatsapp_service_consent`, `whatsapp_marketing_consent` and `consent_version`.
- *Validation.* `contactChoiceErrors()` (client) mirrors the server.
  - The server checks again; the client is not trusted.
  - Service consent is required only when the channel is WhatsApp.
  - Marketing consent is never required and is never pre-ticked.
- *Response.* `{ ok, enquiry_ref, … }` as before, plus `contactSaved` (true only on the structured path).
- *States.* Unchanged UI states: submitting, success with the PDF acknowledgement, error message.

**W3: ticket form (CD-01, CD-02, CD-04)**
- `catalogueForTickets()` lists database trips when they load, so the form cannot offer an id the database lacks.
- The "Custom trip" option sends `trek_id: null` and a 3–160 character `trek_name`.
- The request id is kept for retries.

**W6: reports (CD-06, SF-06)**
- Report keys and titles come from the server catalogue (`REPORTS` in `operationsReports.js`, the 20 step 76 keys).
- The nine step 62 keys are marked `legacy`; they are the only reports available when step 76 is missing.
- The browser never selects from tables on this screen.
- CSV comes only from `admin_export_report`, and the button is disabled unless the data came from `admin_operations_report`.

**W9: Customer 360 (CD-07)**
- The e-mail history uses existing columns (`user_id`, `recipient_masked`) and matches by `user_id`.

---

## 3. Report column mapping (CD-06)

| Screen tab (before) | Column the screen used | Schema column | Now |
|---|---|---|---|
| Trek Lead Assignment | `lead_role` | `role_type` (step 35) | server report `trek_leads` (76) |
| | `assigned_at` | `created_at` | 〃 |
| | `notes` | `responsibility_notes` | 〃 |
| Communication Delivery | `email_events.recipient_email` | `recipient_masked` (33) | server report `communications` (76) |
| Daily / Weekly Bookings & Enquiries | `admin_report('enquiry_funnel')` | conversion by trip | titled as the server titles it |
| Monthly Revenue by Trip | `admin_report('revenue_by_trip')` | not monthly | titled as the server titles it |
| Customer Directory | browser `profiles` select (full contact details) | — | server report `customers` (76, masked, `personal: true`) |

The exact 20 keys are in `src/lib/operationsReports.js` and are checked by test 5 of `scripts/test_operations_whatsapp_campaign.mjs`.

---

## 4. Server functions with no frontend caller

The frontend calls none of these. **No call was added**, because the brief says "Do not add unused RPC calls". Each one needs an owner-approved screen first.

| Function | Step | Purpose | Note |
|---|---|---|---|
| `admin_save_coupon_rules` | 66 | Coupon eligibility rules | No rule editor exists. Rules are set only by SQL or seed. |
| `admin_void_coupon_redemption` | 66 | Void a redemption | — |
| `get_public_contact_config` | 68 | Official contact numbers from `site_settings` | The site uses hard-coded numbers instead (SF-11). |
| `customer_set_enquiry_contact_channel` | 68 | Change the channel later | — |
| `customer_booking_overview`, `customer_get_booking_timeline` | 70 | Customer booking pages | The account pages read `bookings` and `booking_enquiries` directly under RLS (`src/lib/customer.js:158–216`). |
| `admin_confirm_booking_request`, `admin_issue_ticket` | 70 | Request → booking → ticket stages | Staff use `admin_create_ticket` directly. |
| `admin_departure_overview`, `lead_record_attendance` | 72 | Departure board, attendance | — |
| `customer_submit_grievance`, `admin_log_grievance_on_behalf`, `admin_list_grievances` | 74 | Grievance register | **No grievance screen.** Grievances can only be taken by e-mail or phone and entered by SQL (see 08, compliance). |
| `admin_report_catalogue`, `admin_dashboard_operations_summary` | 76 | Report list, dashboard counts | The report list is mirrored in `operationsReports.js`. |
| `svc_whatsapp_claim` | 68 | Edge Function only | Correctly not callable from the browser. |

**Dead frontend code**
- `src/lib/pricing.js:204` calls `submit_booking_with_coupon`, which is revoked from the browser (CD-11). No component uses it.

---

## 5. Production behaviour of the changed screens (until production is reconciled)

| Screen | Production today (steps 45–76 missing) |
|---|---|
| Booking form | `customer_submit_booking_request` and `customer_submit_booking_enquiry_quoted` are missing, so the request goes to `customer_submit_booking_enquiry`. **The contact channel and WhatsApp consents are not stored** (known limitation, CD-05); they are not written into special requests either. The committed booking form (HEAD) has no channel choice at all, so this is not a loss compared with the live site. A coupon entered in the form is refused with a plain message. |
| Ticket form | **Fails for every ticket** (CD-12). `explainTicketError` turns the 23502 error into "Ticket creation needs database update 70…". A custom trip would also fail (CD-01): the step 33 text stores `'custom'`, which the foreign key refuses (23503, explained as "Custom trips need database update 78…"). |
| Reports | Steps 62 and 76 are missing, so the screen shows the "reports are not installed" banner. Export is disabled. |
| Coupons admin | Step 50 is missing; `couponAdmin.js` reports that the migration has not been run. |
| Campaign popup | Step 66 is missing; it falls back to the bundled campaign. |

**Do not deploy** the frontend to production as a fix for these items. It does not repair the production database. Deploying it is safe only in the sense that it fails with clear messages instead of raw errors. The owner decides when to deploy (08, O-16).

---

## 6. Gemini-owned files

| File | Change | Note |
|---|---|---|
| `TicketCreationForm.jsx`, `OperationsReportsView.jsx`, `BookingModal.jsx`, `BusinessFinanceView.jsx` | Surgical edits only (see [FILE_CHANGE_REPORT.md](FILE_CHANGE_REPORT.md)) | Gemini's layout and styling were kept. |
| `src/admin/Dashboard.jsx` | **Not edited** (standing instruction) | CD-08: a one-line fix is proposed for Gemini. |

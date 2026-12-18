# Operations management completion report (backend)

Date: 2026-12-15. Files:
- `ANTHARIKSHA_STAGING_SQL/72_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_MIGRATION.sql`, with its rollback `72R` and verification `73`;
- `76_REPORTS_DASHBOARD_AND_EXPORTS_MIGRATION.sql`, with `76R` and `77`;
- `74_…` for grievances and the customer view.

Gemini's frontend report: `docs/enterprise/OPERATIONS_MANAGEMENT_COMPLETION_REPORT.md`. **Not run, not deployed, not committed.**

## 1. Status

| Category | Items |
|---|---|
| Implemented locally | Departure capacity, cut-off, public listing, close/reopen, reschedule, cancel; staff and Trek Lead manifests; attendance; incidents; transport status per bus; departure completion report; group announcements; operations log; 20 reports with CSV export; dashboard counts |
| Existing functionality preserved | Step 35 tables are extended, not copied. Existing Trek Lead pickup updates (`lead_update_pickup_status`), cash collection reports (`lead_submit_collection_report`, `admin_verify_collection_report`), e-mail group campaigns and the 9 step 62 reports are unchanged. |
| Migration prepared but not executed | Steps 72 and 76 on staging |
| Configuration missing | — |
| Owner approval required | Running each step; capacities; public listing; who may export |
| Deferred for QA | Trek Lead portal on a phone during a real departure; two staff editing one departure; export opened in Excel |
| Deferred for production | Everything |

## 2. Departures

| Feature | Behaviour |
|---|---|
| Capacity | Empty by default, which means no limit, as today. **No capacity is invented.** When set, seats are counted from real bookings. A booking that would exceed capacity cannot be linked, by any path, including step 70 confirmation. Capacity cannot be set below the seats already booked. |
| Public listing | `listed_publicly` defaults to false. `get_public_departures(trip)` shows only open, listed, future dates, with real seat numbers. |
| Booking cut-off | Optional. After it, the departure leaves the public list and shows as closed for booking. |
| Close / reopen | Reason required; logged. Same effect as the cut-off. |
| What still applies to staff | A closed departure, or one past its cut-off, can still receive a booking that staff confirm by hand; capacity still applies. A cancelled or completed departure cannot receive any booking. |
| Reschedule | Moves the linked bookings to the new date, reissues their tickets (new QR) and tells customers and Trek Leads. Reason and a fresh step-up required. A date that already has a departure is refused. |
| Cancel | **Does not cancel bookings or decide refunds.** Staff get the list of bookings that need a decision under the published policy. Customers are told through the outbox (consent checked). |
| Log | `departure_operation_events`, append-only |

## 3. Trek Lead access

- A Trek Lead sees **only departures they are assigned to**, and in the manifest **only their own pickups**, unless the assignment allows other pickups.
- The Trek Lead manifest has no e-mail addresses and no staff notes. It does include the lead traveller's phone number, so the Trek Lead can call at the pickup.
- The staff manifest (`admin_departure_manifest`) is complete, and each view is audited.
- Trek Lead functions:
  - `lead_departure_manifest`;
  - `lead_record_attendance` (number present per booking);
  - `lead_report_incident`;
  - `lead_update_transport_status`;
  - `lead_report_departure_completed`.
- Access ends when the assignment ends (`is_active`, `access_expires_at` from step 35).

## 4. Attendance, incidents, transport

| Item | Detail |
|---|---|
| Attendance | Builds on the existing pickup status. Adds `present_count`, which cannot exceed the booking's party size. |
| Incidents | Reference `AT-INC-…`. Category: injury, illness, weather, transport, route, lost item, conduct, other. Severity: low, medium, high, critical. Status: open → in progress → resolved → closed. A short summary (5–300 characters) and optional details. The function notes tell staff not to record diagnoses or medical history ("participant unwell, taken to clinic"); this is guidance, not enforced by the database. High and critical incidents alert staff at once. |
| Transport | Per bus: not started, en route to pickup, at pickup, departed, arrived at base, returning, completed, delayed, breakdown. A delay or breakdown alerts staff. The driver's name is stored, not the driver's phone. |
| Completion | The Trek Lead files a short completion report. Staff then mark bookings completed (existing `admin_complete_bookings`). |
| Announcements | `admin_queue_departure_announcement(departure, template, text)` sends to the departure's customers or Trek Leads through the WhatsApp outbox. Consent is checked; messages are held until the API is on. |

## 5. Collections

Unchanged from step 35:
- Trek Leads file cash collection reports;
- finance verifies them;
- report `collections` lists them.

The advance-payment percentage, GST and cancellation fees are **not** in any of this code. Amounts come only from bookings and recorded payments. A static check makes sure no such constant was added (`scripts/test_backend_steps_66_76.mjs`).

## 6. Reports (step 76) — 20 in total

| Key | Title | Group | Personal data |
|---|---|---|---|
| `bookings_daily` | Bookings by day | bookings | no |
| `bookings_weekly` | Bookings by week | bookings | no |
| `revenue_monthly` | Revenue by month | finance | no |
| `booking_stages` | Enquiries and bookings by stage | bookings | no |
| `customers` | Customers | customers | **yes** (masked) |
| `trek_leads` | Trek Lead activity | operations | no |
| `pickup_transport` | Pickups and transport | operations | no |
| `incidents` | Incidents | operations | no (no summary text) |
| `communications` | WhatsApp messages | communications | no (counts only) |
| `campaign_performance` | Campaigns and coupons | marketing | no |
| `grievances` | Grievances (redressal timelines) | compliance | no |
| `revenue_by_trip` | Revenue by trip (step 62) | finance | no |
| `payments` | Payments received (step 62) | finance | no |
| `outstanding` | Balances due (step 62) | finance | **yes** |
| `refunds` | Refunds (step 62) | finance | no |
| `cancellations` | Cancellations (step 62) | bookings | no |
| `coupons` | Coupon redemptions (step 62) | marketing | no |
| `departures` | Departures (step 62) | operations | no |
| `collections` | Cash collections by Trek Leads (step 62) | finance | no |
| `enquiry_funnel` | Enquiry conversion by trip (step 62) | bookings | no |

**Export.** `admin_export_report(report, from, to)` builds the CSV on the server.
- **Excel-ready:** UTF-8 with BOM, CRLF line ends, money in rupees with 2 decimals.
- **Formula injection guarded:** text starting with `=`, `+`, `-`, `@`, tab or carriage return gets a leading apostrophe.
- **Limit:** at most 5,000 rows, with `truncated` set when cut.
- **Audited:** one audit row per export (`report.exported`).
- **Who can export:** needs `bookings.export` or `analytics.export`, plus MFA. Personal-data reports need `bookings.export`.

It produces **CSV, not .xlsx**; Excel opens CSV directly. A native .xlsx file would need a library and is not built.

**Dashboard.** `admin_dashboard_operations_summary()` gives:
- requests waiting;
- bookings by stage;
- departures in the next 14 days, with those without a Trek Lead and those cancelled with bookings;
- open incidents;
- grievances due or overdue;
- messages needing attention;
- open refunds;
- cancellations awaiting review.

## 7. Checks run (not QA)

| Check | Result |
|---|---|
| `t_step72.mjs` (PGlite) | 47/47: capacity guards, listing, Trek Lead limits, attendance bounds, incident alerts, reschedule with ticket reissue, cancel without touching bookings, rollback |
| `t_step76.mjs` | 40/40: each report runs, access by role, export permission and MFA, personal-data rule, CSV escaping and injection guard, audit row, rollback |

## 8. Waiting on others

| Who | What |
|---|---|
| Owner | Capacity and cut-off per departure; which dates to list publicly; who may export |
| Frontend (Gemini) | Departure screen, Trek Lead portal additions, incident and transport screens; switch `OperationsReportsView.jsx` to `admin_operations_report` / `admin_export_report`. Its three table-based reports have problems; see `ADMIN_DATABASE_COMPLETION_REPORT.md` §5. |

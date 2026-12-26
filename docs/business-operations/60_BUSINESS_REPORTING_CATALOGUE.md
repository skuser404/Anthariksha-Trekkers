# 60 · Business Reporting Catalogue

**Phase 3B** · 25 Dec 2026 · Claude. Evidence labels as in [54](54_BUSINESS_OPERATING_MODEL.md) §0.

## 1. What exists: 20 server reports (verified)

`src/lib/operationsReports.js` lists 20 reports, served by `admin_operations_report` (SCHEMA 76) with the step-62 `admin_report` as fallback. Their properties:
- permission-checked;
- IST dates and paise amounts;
- contact details masked;
- personal-data reports flagged;
- CSV export through `admin_export_report`, which needs MFA plus `bookings.export`/`analytics.export` and is audited.

The 20 reports, by group:

| Group | Reports |
|---|---|
| Bookings | bookings_daily, bookings_weekly, booking_stages, enquiry_funnel, cancellations |
| Finance | revenue_monthly, revenue_by_trip, payments, outstanding (personal), refunds, collections |
| Customers | customers (masked, personal) |
| Operations | departures, pickup_transport, trek_leads, incidents |
| Communications | communications (counts only) |
| Campaigns | coupons, campaign_performance |
| Compliance | grievances |

**Do not rebuild these.** The catalogue below maps each required business report to an existing report where one exists, and specifies only the additions.

## 2. Required reports

General rules:
- Every report shows its period, time zone (IST), measure type (booking value / cash / recognised) and generation time.
- Exports are CSV with formula injection neutralised: leading `= + - @` escaped. This already exists, per `sanitizeCsvCell` in `src/lib/finance.js` (in progress) and the CSV `\t\r\n` handling (AGENT report 100).
- Personal data only where the report needs it, and only with `bookings.export`.

| ID | Report | Existing source | Filters | Columns | Calculation logic | Reconciles to | Export | Status |
|---|---|---|---|---|---|---|---|---|
| R-01 | Daily sales | `bookings_daily` | date range, trek | day, enquiries, booking requests, bookings created, travellers, booked value, cancelled, payments received | Booked value = total + tax on non-cancelled bookings created that day. Payments = verified ledger by payment date | Sum of payments = R-07 payments for the same days | CSV (non-personal) | VERIFIED EXISTING (staging) |
| R-02 | Weekly operations | `departures` + `pickup_transport` + `trek_leads` + `incidents` (four reports) | week, trek | per departure: date, trek, status, passengers, picked up, no-show, vehicles, lead, incidents (count by severity), readiness (after AG-OPS-04) | Counts. Readiness = open critical checklist items = 0 | Passengers = R-05 rows | CSV | PARTIALLY COMPLETE: needs one combined view and readiness (AG-REP-01) |
| R-03 | Monthly management | `revenue_monthly` + `admin_dashboard_summary` | month | bookings, NBV, cash received, refunds paid, net cash, outstanding (month end), refund exposure, approved expenses, contribution (completed departures), enquiries, conversion, grievances overdue | Per doc 56 §2 and doc 57 KPIs | Net cash = R-07 − R-08; expenses = R-09 | CSV + PDF (PROPOSED) | PARTIALLY COMPLETE: expenses and contribution depend on Step 113 (AG-REP-02) |
| R-04 | Trek-wise profitability | `revenue_by_trip` (sales only); `admin_departure_profitability` (Step 113, in progress) | date range, trek, departure | per departure: participants, GBV, discounts, NBV, refunds, cash, outstanding, gateway fees, direct expenses, allocated, contribution, margin, unapproved expenses | doc 56 §5. **Fix the two defects in doc 62 §2.1 first** | NBV = R-01 booked value for those departures; expenses = R-09 | CSV (finance.export) | PARTIALLY COMPLETE (in progress) |
| R-05 | Departure participant list (manifest) | Trek lead sheet panel; `pickup_transport` | departure | traveller name, age band, emergency contact (staff only), pickup point, vehicle, guardian consent yes/no, permit status, attendance | Rows from `booking_travellers` joined to passenger assignments | Count = sum of party_size for the departure (DQ-2) | PDF / CSV to the trek lead's own departure only. **Personal data**: delete after the trip per the retention policy | PARTIALLY COMPLETE (AG-REP-03 adds permit and consent columns) |
| R-06 | Payment reconciliation | `payments`, `outstanding`, `collections`, `refunds` | date range, departure | per booking: NBV, verified payments, unlinked verified collections, refunds paid, expected balance, system outstanding, variance, status | Template: [templates/payment_reconciliation_template.xlsx](templates/payment_reconciliation_template.xlsx). Server version: AG-REP-04 | Total verified payments = R-07 total; variance = 0 per booking | CSV (finance.export) | PROPOSED (template ready) |
| R-07 | Payments received | `payments` | date range, method, stage | payment date, booking code, trek, amount, stage, method, reference (last 4) | Verified only | Bank / UPI statement (owner, outside the system) | CSV | VERIFIED EXISTING (staging) |
| R-08 | Refund report | `refunds` | date range, status | created, booking, trek, amount, status, method, verified at; add **paid_at**, approver, requester, policy tier, days from request to payout | After AG-FIN-03 | Refunds paid = bank payouts | CSV | PARTIALLY COMPLETE (AG-FIN-03) |
| R-09 | Expense report | `trek_expenses` (Step 113, in progress) | date range, category, departure, status, vendor | expense ref, date, category, departure, vendor, amount, approval status, recorded by (role), approved by (role), receipt ref, payment status | Approved only in totals; unapproved shown separately | Expense register / accounting system | CSV (finance.export) | PARTIALLY COMPLETE (in progress) |
| R-10 | Customer acquisition | **None** | month, channel | enquiries by source / channel, bookings by source, first-time vs repeat | Needs `booking_enquiries.source` / UTM capture (Phase 4, doc 64) and repeat flag (customer has more than one completed booking) | Enquiries = R-11 | CSV | PROPOSED (AG-REP-05; Phase 4 dependency) |
| R-11 | Enquiry conversion | `enquiry_funnel`, `booking_stages` | cohort month, trek | trek, enquiries, converted, conversion %, travellers | **Cohort**: enquiries created in the month, and how many of *those* reached a confirmed booking. Do not divide bookings in a period by enquiries in a period (doc 62 §2.2 K1) | — | CSV | VERIFIED EXISTING (staging) |
| R-12 | Cancellation analysis | `cancellations` | date range, trek, policy tier | count, rate (cancelled ÷ confirmed + cancelled for the same departures), reasons (categorised), notice (days before departure), proposed vs actual refund, time to decision | Add a reason category list (PROPOSED) and notice days | Refund amounts = R-08 | CSV | PARTIALLY COMPLETE (AG-REP-06) |
| R-13 | Customer feedback | Review system (steps 96–110, pending) | departure, trek, month | responses requested, received, response rate, average rating (only where n ≥ [OWNER: 10]), themes | No published average until there are enough genuine reviews (doc 06 §4) | Requests = A-09 jobs | CSV (no personal data) | BLOCKED (review system rollout) |
| R-14 | Team performance (service levels) | `grievances`, `trek_leads`, collections | month, function | grievance acknowledgement ≤ 48 h %, resolution ≤ 1 month %, enquiry first-response median (after AG-OPS-10), collections verified ≤ 2 days %, attendance recorded % | By function, not by person (doc 57 §5) | — | Founder only | PARTIALLY COMPLETE |

## 3. Reconciliation chain (financial reports must tie out)

```
R-07 Payments (verified ledger)  ─┐
R-08 Refunds paid                ─┼─> R-03 Net cash (month)  ─> bank statement (owner)
R-06 Reconciliation per booking  ─┘
R-01 Booked value (by creation)  ─> R-04 NBV (by departure) ─> R-03 NBV
R-09 Approved expenses           ─> R-04 direct + allocated   ─> R-03 expenses
```

**Acceptance (AG-REP-07).** An automated test seeds synthetic bookings, payments, refunds and expenses, and asserts:
- R-03 net cash = R-07 − R-08;
- R-04 totals = the sum of its departures;
- R-06 variance = 0 for fully paid bookings.

This adds to `scripts/test_phase3b_phase4.mjs`, which Antigravity is writing now.

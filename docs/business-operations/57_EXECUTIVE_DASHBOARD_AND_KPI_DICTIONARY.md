# 57 · Executive Dashboard and KPI Dictionary

**Phase 3B** · 25 Dec 2026 · Claude. Evidence labels as in [54](54_BUSINESS_OPERATING_MODEL.md) §0.
**Machine-readable copy:** [templates/management_kpi_register.xlsx](templates/management_kpi_register.xlsx), generated from the same source as the table below.

> **Concurrent work.** Antigravity is implementing `admin_executive_dashboard_kpis` (Step 113, pending, uncommitted) and an executive section in `Dashboard.jsx` (edited 02:34 IST, 25 Dec). This dictionary is the acceptance yardstick for that work. Seven definitional issues found in the draft RPC are listed in [62](62_ANTIGRAVITY_IMPLEMENTATION_HANDOVER.md) §2.2.

## 1. Principles

1. **One number, one definition.** Each tile links to its KPI ID below, and its tooltip states the measure: booking value, cash or recognised revenue (doc 56 §2).
2. **No substitutes.** If a source is unavailable, the tile shows "Unavailable — <reason>", never a different count. Today's Overview does the opposite (doc 55 §16, AG-DASH-01).
3. **Server-computed, IST, paise.** All KPIs come from security-definer RPCs (the existing pattern: `admin_dashboard_summary`, `admin_operations_report`). There are no browser-side sums over capped row sets.
4. **Show the as-of time and the data gaps** on every tile, for example "Expenses: not recorded in system".
5. **Least privilege.** Money tiles need `finance.view` (PROPOSED, doc 58). Personal data never appears on the dashboard.

## 2. Executive dashboard layout (PROPOSED → AG-DASH-02)

| Row | Tiles (KPI IDs) | Default period | Audience |
|---|---|---|---|
| A. Sales | Booking records (K-01) · Confirmed bookings (K-02) · Participants (K-05) · Enquiries (K-14) · Enquiry→booking conversion (K-13) | Month to date vs last month | Founder, operations |
| B. Cash | Revenue collected, net (K-08) · Outstanding (K-03/K-09) · Refund exposure (K-10) · Payment failures (K-18) | Month to date; outstanding is "today" | Founder, finance |
| C. Profit | Expenses (K-11) · Contribution by departure (K-12) | Last 3 completed months | Founder, finance |
| D. Operations | Upcoming departures (K-06) · Readiness (K-16) · Permit status (K-17) · Cancelled (K-04) | Next 30 days | Founder, operations |
| E. Service | Support backlog and overdue (K-15) · Team service levels (K-19) | Rolling 30 days | Founder |
| F. Trek table | Trek-wise sales (K-07): bookings, travellers, NBV, paid, outstanding, contribution (when available) | Selected range | Founder, finance |

Filters on every row: date range, trek, departure, booking channel (once captured, Phase 4).

## 3. KPI dictionary (19 KPIs)

| ID | KPI | Definition | Calculation | Data source | Period | Filters | Refresh | Access | Known limitations | Availability | Owner |
|---|---|---|---|---|---|---|---|---|---|---|---|
| K-01 | Total booking records | Booking records created in the period, any status. Includes unconfirmed booking requests (status new/contacted). | COUNT(bookings) WHERE created_at (IST) in period | bookings.created_at, bookings.status | Day / week / month | trek, status, created_by_admin | Live (on load) | bookings.view | A booking row is created at request time, before confirmation, so this is NOT sales. Show it next to K-02 only. | Available (staging) | Operations coordinator |
| K-02 | Confirmed bookings | Bookings the business has confirmed (status confirmed or completed). | COUNT(bookings) WHERE status IN (confirmed, completed); period by trek_date (departure view) or by confirmation date once booking_status_history exists | bookings.status, bookings.trek_date; booking_status_history (step 112, pending) for confirmation date | Week / month / departure | trek, departure | Live | bookings.view | Until step 112 is installed there is no reliable confirmation timestamp; period must be by departure date. | Available (staging) | Operations coordinator |
| K-03 | Pending payments (count, amount) | Confirmed bookings for future departures that still have a balance. | COUNT and SUM(outstanding_paise) WHERE status = confirmed AND outstanding_paise > 0 AND trek_date >= today | bookings.outstanding_paise (step 33); admin_dashboard_summary.receivables | Point in time (today) | trek, departure, days to departure | Live | bookings.view (amount: finance.view proposed) | outstanding_paise is a stored figure; must tie to the reconciliation (net value − verified payments + refunds). | Available (staging) | Finance coordinator |
| K-04 | Cancelled bookings | Bookings cancelled in the period and the cancellation rate. | COUNT(bookings status = cancelled) by cancellation date; rate = cancelled ÷ (confirmed + cancelled) for the same departures | cancellations.created_at / reviewed_at; booking_status_history (pending) | Month / departure | trek, policy tier, reason | Daily | bookings.view | Bookings cancelled without a cancellations row (staff-side) have no date until step 112. | Available (staging) | Operations coordinator |
| K-05 | Total participants | People travelling on non-cancelled bookings for departures in the period. | SUM(party_size) WHERE status <> cancelled AND trek_date in period; cross-check COUNT(booking_travellers) | bookings.party_size; booking_travellers | Departure / month | trek, departure | Live | bookings.view | party_size and the traveller list can disagree; the report must flag bookings where they differ. | Available (staging) | Data & operations coordinator |
| K-06 | Upcoming departures | Departures scheduled or active in the next 30 days, with passengers. | COUNT(trek_departures) WHERE status IN (scheduled, active) AND departure_date BETWEEN today AND today+30 | trek_departures; departure_passenger_assignments | Rolling 30 days | trek | Live | bookings.view | Passenger count uses pickup assignments, which exist only after ops assigns pickups. | Available (staging) | Operations coordinator |
| K-07 | Trek-wise sales | Per trek: bookings, travellers, gross value, paid, outstanding. | admin_report('revenue_by_trip') | bookings, booking_payments (step 62 report) | Month / quarter | trek, date range | On demand | finance.view (proposed) | Gross uses booking value, not cash. Label both. | Available (staging) | Finance coordinator |
| K-08 | Revenue collected (net cash) | Verified money received less refunds paid in the period. | SUM(booking_payments.amount_paise WHERE verification_status = verified, by payment_date) − SUM(refunds paid, by paid date) | booking_payments; refunds; collection_reports only when linked_payment_id is set | Day / month | method (online / manual), trek | Daily | finance.view (proposed) | Refund date uses refunds.updated_at today (no paid_at column) — proposed fix AG-FIN-03. | Available (staging) | Finance coordinator |
| K-09 | Outstanding collections | Total balance still owed on confirmed future departures. | Same as K-03 amount | bookings.outstanding_paise | Point in time | trek, departure | Live | finance.view (proposed) | As K-03. | Available (staging) | Finance coordinator |
| K-10 | Refund exposure | Money the business may have to pay back. | SUM(refunds.refund_amount_paise WHERE status IN requested, under_review, approved, refund_processing) + SUM(cancellations.proposed_refund_paise WHERE status IN requested, under_review AND no refund row) | refunds; cancellations | Point in time | trek, status, age | Live | finance.view (proposed) | Proposed refunds cannot be computed automatically until the cancellation tiers are approved (cancellationPolicy.js approved: false). | Available (staging) | Finance coordinator |
| K-11 | Expenses | Approved expenses in the period, direct and overhead. | SUM(expense.total WHERE approval_status = Approved) by category | No table exists. Interim: expense_register.xlsx | Month / departure | category, departure, vendor | Weekly | finance.view (proposed) | Not in the system. Any dashboard figure before AG-FIN-01 is a spreadsheet figure and must be labelled so. | Needs new data | Finance coordinator |
| K-12 | Trek profitability (contribution) | Per departure: net booking value − refunds − gateway fees − direct expenses − allocated overhead. | See doc 56 §4 | bookings, booking_payments, refunds + expenses (missing) | Per completed departure | trek, month | After departure closes | finance.view (proposed) | Blocked until expenses are recorded per departure. | Blocked | Finance coordinator |
| K-13 | Enquiry-to-booking conversion | Share of website enquiries that became a confirmed booking. | COUNT(enquiries converted to a booking that reached confirmed) ÷ COUNT(enquiries created) for the same cohort | booking_enquiries.status / converted_booking_id; admin_report('enquiry_funnel') | Month cohort | trek, channel | Weekly | bookings.view | WhatsApp and phone enquiries that never touch the website are not counted (doc 52 §2). | Available (staging) | Operations coordinator |
| K-14 | Customer enquiries | New enquiries and contact messages in the period. | COUNT(booking_enquiries) + COUNT(contact_messages) by created_at | booking_enquiries; contact_messages | Day / week | channel, trek | Live | bookings.view / messages | Same person may enquire twice; dedupe by contact only inside the database. | Available (staging) | Customer support |
| K-15 | Support backlog | Open grievances and overdue ones against the 48-hour / 1-month rule. | COUNT(customer_grievances WHERE status NOT IN resolved, closed); overdue = ack_due_at < now() AND acknowledged_at IS NULL, or resolution_due_at < now() | customer_grievances (step 74); admin_report('grievances') | Point in time | category, priority, assignee | Live | grievances view | Contact-form messages are not grievances until staff log them. | Available (staging) | Customer support |
| K-16 | Operational readiness | Share of departures in the next 7 days with every critical checklist item done. | COUNT(departures with 0 open critical items) ÷ COUNT(departures in next 7 days) | No checklist table. Interim: operations_checklist.xlsx | Rolling 7 days | trek | Daily | bookings.view | Not in the system until AG-OPS-04. | Needs new data | Operations coordinator |
| K-17 | Permit verification status | Participants on permit-required routes whose permit is booked and recorded. | COUNT(travellers with permit_ref recorded) ÷ COUNT(travellers on permit-required departures) | No per-traveller permit record (trek_permits is catalogue info only) | Per departure | trek | Daily before departure | bookings.view | Not in the system until AG-OPS-03. | Needs new data | Operations coordinator |
| K-18 | Payment failures | Online payment orders that failed or need review. | COUNT(payment_gateway_orders WHERE status IN failed, needs_review) ÷ COUNT(orders) | payment_gateway_orders (step 60, pending) | Day / week | status | Live | finance.view (proposed) | Online payments are not live; manual payments have no failure state. | Needs pending SQL | Technology & operations lead |
| K-19 | Team service levels | Process measures per function, not individual rankings: grievance acknowledgement within 48 h; enquiry first-response time; collections verified within 2 days of return. | % grievances acknowledged ≤ 48 h; median(first_contacted_at − created_at) for enquiries; % collections verified ≤ 2 days after departure | customer_grievances; bookings.last_contacted_at (no first-contact timestamp); collection_reports.reviewed_at | Month | function | Monthly | Founder only | No first-response timestamp exists for enquiries; individual performance reporting needs owner approval and staff notice (D-T4). | Needs new data | Founder |

**Availability today:** Available (staging) 13 · Needs new data 4 · Blocked 1 · Needs pending SQL 1 (of 19). "Available (staging)" means the data structures exist on staging. **No KPI has been measured in this audit, and no value is reported.**

## 4. Data-quality rules before any number is shown

| Rule | Check | Action if it fails |
|---|---|---|
| DQ-1 | `outstanding_paise` = NBV − verified payments for each confirmed booking | Flag the booking; exclude it from K-03 until fixed |
| DQ-2 | `party_size` = count of `booking_travellers` | Flag; K-05 shows both numbers |
| DQ-3 | `payment_status` synonyms mapped to one vocabulary (doc 56 F-4) | Map in the RPC |
| DQ-4 | Verified collections linked to a ledger row are not counted twice | Count only unlinked collections in K-08 |
| DQ-5 | Refund paid date present for refunded rows (after AG-FIN-03) | Exclude from the period; list for finance |
| DQ-6 | No SAMPLE rows from the templates are imported | Reject imports where `data_type = SAMPLE` |

## 5. Team performance: guardrails

Process KPIs only (K-19), reported by function. Individual performance reporting is not proposed. If the owner wants it, the staff concerned must be told what is measured, and the founder alone sees it (D-T4). No ranking of trek leads by customer ratings until the review system is live and the sample sizes are meaningful.

# 62 · Antigravity Implementation Handover (Phase 3B)

**From:** Claude (business operations and finance analysis) · **To:** Antigravity (engineering) · **Date:** 25 Dec 2026
**Rules unchanged:**
- staging first;
- no hosted SQL without owner approval and PITR (H-1);
- no sends;
- no price changes;
- no commits without approval.

**Reference specs:** docs [55](55_OPERATIONS_MANAGEMENT_SPECIFICATION.md) (operations), [56](56_FINANCIAL_MANAGEMENT_SPECIFICATION.md) (finance), [57](57_EXECUTIVE_DASHBOARD_AND_KPI_DICTIONARY.md) (KPIs), [58](58_TEAM_ROLES_AND_RESPONSIBILITY_MATRIX.md) (access), [59](59_AUTOMATION_AND_NOTIFICATION_SPECIFICATION.md) (automation), [60](60_BUSINESS_REPORTING_CATALOGUE.md) (reports) and [61](61_CUSTOMER_EXPERIENCE_AND_RETENTION_AUDIT.md) (CX).

## 1. Do not rebuild (verified existing)

- Ticketing, invoices and PDFs (33).
- Operations: departures, pickups, buses, collections (35, 72).
- The 20 server reports and audited export (62, 76).
- Communications templates and consent (68).
- Booking stages (70).
- Customers and grievances (74).
- IAM and MFA (15–17).
- Phase 1 lifecycle hardening (112).
- Antigravity's in-progress **Step 113**: finance permissions, expenses, profitability, permit checks, executive KPIs, notification queue.

Extend these.

## 2. Independent review of Step 113 (in progress, uncommitted, not executed)

Reviewed by reading these files as they stood at about 02:40 IST:
- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/113_PHASE3B_FINANCE_OPS_AND_EXECUTIVE_KPIS.sql`;
- `src/lib/finance.js`;
- `src/admin/modules/FinanceOperationsPanels.jsx`;
- `src/admin/modules/SupportAndPermitsView.jsx`;
- `src/admin/Dashboard.jsx`.

The review did not execute anything. Antigravity may have changed the files since.

### 2.1 Departure profitability (`admin_departure_profitability`): two defects

| # | Finding | Evidence | Effect | Required change |
|---|---|---|---|---|
| P-1 | **Discount subtracted twice.** `gross_booking_value_paise` = Σ `coalesce(total_amount_paise, final_amount_paise)`, which is already net of discount (`final = subtotal − discount`, step 108 header; `total = coalesce(total, final)`, step 33 line 305). Then `net_revenue = gross − discounts − refunds` subtracts the discount again | 113 `bk_agg` and `calc` CTEs | Net revenue, contribution and margin understated by the total discount | GBV = Σ `subtotal_paise` (+ tax if shown). NBV = GBV − discount (= Σ total) |
| P-2 | **Cancelled bookings: cash excluded, refunds included.** `collected_cash` and GBV filter `status <> 'cancelled'`, but the refunds join has no status filter | `bk_agg` | Refunds on cancelled bookings are deducted from revenue that was never counted. Contribution and net cash are understated, and cancellation retention is invisible | Either include cancelled bookings' cash and refunds both (show "cancellation retention" = cash − refunds), or exclude both. Doc 56 §2 recommends showing retention |
| P-3 | Bookings are matched to departures by `trek_id + trek_date`; unmatched bookings disappear silently | `calc` left join | Totals don't tie to `revenue_by_trip` | Return an `unmatched_bookings` count, or add `bookings.departure_id` |
| P-4 | SQL counts approved expenses even when `payment_status = 'voided'`; `finance.js` skips voided | 113 `exp_agg` vs `computeDepartureProfitability` | Server and client disagree | Exclude voided in SQL |
| P-5 | Contribution is shown for `scheduled` departures alongside completed ones | `dep_scope` has no status filter | Projected and actual mixed | Add `is_projected = status <> 'completed'` and label it in the UI |
| P-6 | `collected_cash` uses the `bookings.total_paid_paise` roll-up, not the verified ledger | `bk_agg` | Ties to the ledger only if the roll-up is correct | Use Σ verified `booking_payments`, or add a DQ-1 check (doc 57 §4) |

### 2.2 Executive KPIs (`admin_executive_dashboard_kpis`)

| # | Finding | Required change (doc 57 KPI) |
|---|---|---|
| K1 | `enquiry_conversion_pct` = bookings confirmed by *departure date* ÷ enquiries by *creation date*. The cohorts don't match, so it can exceed 100% | Cohort conversion (K-13): enquiries created in the period → how many of those converted to a confirmed booking |
| K2 | Enquiry dates use `created_at::date` (UTC); every other report uses IST | `(created_at at time zone 'Asia/Kolkata')::date` |
| K3 | `pending_payment_bookings` and `outstanding_paise` include unconfirmed requests (`new`/`contacted`) and past departures | K-03: `status = 'confirmed'` and `trek_date >= today`; report overdue separately |
| K4 | `refund_exposure_paise` ignores the trek/date filters and excludes proposed refunds on cancellations still under review | K-10 definition |
| K5 | Permit counts ignore trek and date filters | Filter through `departure_id IN dep_scope` |
| K6 | Booking KPIs drop bookings with no `trek_date` | Count them as "undated" |
| K7 | The old Overview tiles still read keys `admin_dashboard_summary` doesn't return (doc 55 §16) | AG-DASH-01 |

### 2.3 Expenses (`trek_expenses`, `admin_upsert_expense`, `admin_decide_expense`)

| # | Finding | Required change |
|---|---|---|
| E-1 | Approved expenses are locked, including `payment_status`, so there is **no way to mark an approved expense paid or void it** | Add `admin_mark_expense_paid(id, paid_on, reference)` and `admin_void_expense(id, reason)` (founder, MFA, audited) |
| E-2 | No `paid_on` date and no tax amount | Add `paid_on date` and `tax_amount_paise` (nullable; entered from the invoice; no rate computed, D-F3) |
| E-3 | `vendor_name` is free text | Keep it for now; add `vendor_id` when AG-FIN-02 lands |
| E-4 | No overhead (non-departure) categories: software, office | Seed `software_infra` and `office_admin` with `is_allocated` default true |
| E-5 | Trek leads cannot submit on-trip expense claims | Lead claim via the portal, mirroring `collection_reports` (AG-FIN-09) |
| E-6 | Strong points to keep: recorder ≠ approver, MFA for writes, audit rows, private receipt reference (no public URL), approval only by `super_admin` | — |

### 2.4 Permits and notifications

- `departure_permit_checks` is one row per **departure × permit**. Forest routes that need a booking in each trekker's name need a **per-traveller** check: add `booking_traveller_id` (nullable for group permits). Never store ID numbers or images (AG-OPS-03).
- `notification_jobs` correctly has no dispatcher. Add `automation_key` and `scheduled_for` so doc 59 quiet hours and kill switches can work (AG-AUT-01).

## 3. Task list

Priority: **P0** = blocks correct money figures or creates security exposure; **P1** = needed before staff rely on the module; **P2** = improvement.

| Task | Business requirement | Existing status | Required change | Frontend | Backend / DB | Security / permissions | Acceptance criteria | Test scenarios | Priority | Owner approval |
|---|---|---|---|---|---|---|---|---|---|---|
| AG-113-FIX | Profitability, KPIs and expenses must be correct | Step 113 in progress | Fix P-1..P-6, K1..K6, E-1, E-2, E-4 | `FinanceOperationsPanels`, `Dashboard` | 113 + 113V + 113R | As 113 | Synthetic departure: subtotal 10,000, discount 1,000, paid 9,000, one cancelled booking (paid 2,000, refunded 1,500), approved expense 3,000 → NBV 9,000; retention 500; contribution 6,000 (+500 if retention is counted) | PGlite sim with the numbers above; voided expense excluded; IST boundary at 23:30 IST | **P0** | Before hosted run (H-1) |
| AG-DASH-01 | Overview must not show wrong or substitute numbers | Defect (doc 55 §16) | Read `by_status`; show "Unavailable" in the fallback; render departures `.count` | `Dashboard.jsx` | — | — | No tile shows "[object Object]"; fallback never relabels counts | Unit test mapping a fixture RPC payload to tiles | **P0** | No |
| AG-FIN-05 | Finance tab must not imply revenue from capped, mixed-status rows | Defect F-1 | Remove the browser sums or replace them with `revenue_monthly` / `admin_departure_profitability` | `BusinessFinanceView` finance tab | — | `finance.view` | Every tile names its measure | Snapshot test | **P0** | No |
| AG-SEC-01 | Refund approval with separation of duties | Gap S-1 | Refund decision requires `finance.approve` (or a new `refunds.approve`) + step-up; approver ≠ cancellation creator / refund requester; threshold (D-F8) routes to super-admin | CancellationPanel | `admin_process_cancellation_refund` (extend the 112 version) | Step-up via `STEP_UP_REQUIRED_ACTIONS` pattern | Self-approval rejected; aal1 rejected | PGlite: same user creates and approves → 42501 | **P0** | Yes (D-T3, D-F8) |
| AG-SEC-02 | Least-privilege role templates | Gaps S-2, S-3, S-4 | Trim `support_admin` (no approve) and `finance_admin` (no treks/cms); gate finance reports on `finance.view` | `iamPolicy.js` mirror | Migration updating `admin_role_permissions`; report gating in 62/76 functions | Tested by `test_iam.mjs` | Support cannot approve; finance cannot edit prices | IAM test updates | P1 | **Yes** (role changes affect real users, D-T2) |
| AG-SEC-03 | Retire legacy roles | S-6 | Migration plan: map each legacy assignment to a tier + grants; block new legacy assignments | IAM Center | Migration | Primary-admin protected | No member loses needed access | Dry-run report of affected members | P2 | Yes |
| AG-FIN-03 | Refund paid date | F-3 | Add `refunds.paid_at`, `payout_reference`; reports date by `paid_at` | Refund form | Migration; update `revenue_monthly`, dashboard | Finance | Editing notes doesn't move the month | Sim | P1 | No |
| AG-FIN-04 | One payment-status vocabulary | F-4 | Map `paid→fully_paid`, `refunded→fully_refunded`, `pending→unpaid` (verify usage first) | Status chips | Migration + check constraint | — | No synonyms remain | Sim + data audit query (read-only first) | P1 | Yes (data change) |
| AG-FIN-06 | Money precision and tax consistency | F-5, F-6 | Display with paise precision (`formatPaise`); align the ticket tax checkbox with `admin_create_ticket` | `Dashboard`, `PriceEditor`, `BookingModal`, `TicketCreationForm` | `admin_create_ticket` | — | Ticket total = invoice total | Unit tests | P1 | No |
| AG-FIN-07 | Add-on revenue visible | Gap | `booking_add_ons` table; staff can add add-ons to a booking (customer selector later) | Ticket view | Migration + RPC | bookings.update | Add-on total appears in NBV | Sim | P2 | Yes (pricing display) |
| AG-FIN-08 | Gateway fees and settlement | Pending step 60 | Store fee, tax on fee, settled amount and settlement id from the gateway; auto-create a `gateway_fee` expense or a direct column | — | Step 60 extension | service_role only | Fees equal the settlement report | Webhook fixture | P2 | Yes (go-live) |
| AG-FIN-02 | Vendor register | Gap (doc 55 §9) | `vendors` table + CRUD; FK from `trek_expenses`, `bus_assignments`, `departure_stays` | New Vendors view | Migration | `finance.configure` for bank refs | Every completed departure's direct expenses have a vendor or "internal" | Sim | P1 | Yes (bank detail storage, D-T5) |
| AG-FIN-09 | Trek-lead expense claims | Gap E-5 | Portal claim → finance verification → expense | `TrekLeadPortal` | Table or RPC mirroring `collection_reports` | Lead own departure only | Claim cannot be approved by the lead | RLS sim | P2 | Yes |
| AG-OPS-01 | One booking editor | Duplication | Make Bookings & Enquiries read-only, or merge it into Ticket & Booking Management | `BookingsView` | — | — | Single write path | UI test | P2 | No |
| AG-OPS-02 | Customer 360 server-side | Browser join, 200 cap | `admin_customer_360(user_id)` RPC; audited full-PII view (`customers.view_pii`) | Customers tab | RPC + permission | PII permission + audit | Complete history; audit row per view | Sim | P1 | Yes (permission) |
| AG-OPS-03 | Per-traveller permits | Partial (113) | `booking_traveller_id` on permit checks; block `active` while any is `to_book`/not_started on permit-required treks | `SupportAndPermitsView` | 113 extension | Ops edit; lead marks verified for own departure | Gate rule enforced | Sim | P1 | No |
| AG-OPS-04 | Departure checklist + go/no-go | Gap | `departure_checklist_items` seeded from the template ([operations_checklist.xlsx](templates/operations_checklist.xlsx)); readiness on departures; block complete/active on open critical items | Trek Leads / departures | Migration + RPC | Ops; founder override with reason | Readiness count matches open items | Sim | P1 | Yes (process) |
| AG-OPS-05 | Server-side capacity | Gap (report 100) | Enforce capacity at booking submission and confirmation for all treks; optional hold expiry | Booking modal message | `_departure_seats` reuse in the booking RPC | — | Over-capacity request rejected with a clear message | Concurrency sim (two parallel requests for the last seat) | **P0** | No |
| AG-OPS-06 | Participant completeness | Gap | Block `ticket_issued` unless traveller rows = party_size and minors have guardian consent | Ticket view | Trigger / RPC check | — | Incomplete booking cannot be ticketed | Sim | P1 | No |
| AG-OPS-07 | Vehicle seat cap server-side | UI only | Check `seating_capacity` in the assignment RPC | — | RPC | — | Over-assignment rejected | Sim | P1 | No |
| AG-OPS-08 | Stay bookings per departure | Gap | `departure_stays` (vendor, nights, headcount, meal plan, confirmation ref, status) | Departure view | Migration | Ops | Stay readiness feeds the checklist | Sim | P2 | No |
| AG-OPS-09 | Lead double-booking guard | Gap | Reject overlapping assignments without a founder override | Trek Leads | RPC | — | Overlap rejected | Sim | P2 | No |
| AG-OPS-10 | First-response time | Gap | `first_response_at` + `first_response_channel` on enquiries and contact messages, set on first staff action | Ticket view, Messages | Migration + RPC hooks | — | Median first response computable | Sim | P1 | No |
| AG-OPS-11 | Transfer / date-change request | Gap | Customer request in My Bookings; staff approve; price and seat checks; history | `MyBookingsPage`, Ticket view | RPC + history | Customer own booking | Transfer keeps price; date change re-checks capacity | E2E (synthetic) | P2 | Yes (policy D-F2) |
| AG-OPS-12 | Incident escalation | Gap | High/critical → staff notification to the founder immediately; departure close requires a resolution | Portal + Incidents | Trigger → `notification_jobs` / `staff_notifications` | — | Escalation row within 1 minute | Sim | P1 | Yes (D-O4) |
| AG-AUT-01 | Scheduler + automation framework | Queue only (113) | One scheduled runner (Edge cron) that creates jobs per doc 59; `automation_settings` kill switch; quiet hours; **dispatch disabled** until approval | Automations settings view | Edge function + table | service_role | Doc 59 §4 criteria 1–6 | Dry-run on staging | P1 | **Yes (D-A1)** |
| AG-AUT-02 | Daily management summary | Gap | A-10 e-mail to founder and tech lead (internal) | — | Edge | Internal only | Contents per doc 59 A-10 | Fixture | P2 | Yes |
| AG-REP-01..06 | Report additions | Partial | R-02 combined weekly ops; R-03 monthly management; R-05 manifest permit/consent columns; R-06 server reconciliation; R-10 acquisition (needs Phase 4 source capture); R-12 cancellation reasons and notice days | `OperationsReportsView` | Extend `admin_operations_report` catalogue | Existing gating; finance.view for money | Columns per doc 60 | Report tests | P1–P2 | No |
| AG-REP-07 | Reports reconcile | — | Tie-out test per doc 60 §3 | — | — | — | Net cash = payments − refunds; R-04 totals | Add to `scripts/test_phase3b_phase4.mjs` | P1 | No |
| AG-CX-01 | Request vs booking clarity | CX-2 | Three-step status strip in the booking modal and confirmation | `BookingModal` | — | — | Copy approved by owner | Visual test | P1 | Yes (copy) |

## 4. Suggested order

1. **P0:** AG-113-FIX, AG-DASH-01, AG-FIN-05, AG-OPS-05, AG-SEC-01. All are local and staging-ready; hosted SQL waits for H-1.
2. **P1:** AG-OPS-03/04/06/07/10/12, AG-FIN-03/04/06/02, AG-SEC-02, AG-OPS-02, AG-AUT-01 (dispatch off), AG-REP-01..07, AG-CX-01.
3. **P2:** the rest.

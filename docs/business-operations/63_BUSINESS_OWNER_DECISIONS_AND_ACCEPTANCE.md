# 63 · Business Owner Decisions and Acceptance (Phase 3B)

**Prepared:** 25 Dec 2026, by Claude. Read-only audit.
- No production data, hosted SQL, Supabase/Vercel settings, deployments, communications, refunds, payments or prices were touched.
- Nothing was committed.

## 1. Verdict

The business has **far more operations machinery than it can currently use**: ticketing, payment ledger, departures, pickups, collections, incidents, grievances and 20 audited reports. All of it is in code and on **staging**, and the **live production database has almost none of it** (doc 54 §1).

Four things stop management from having reliable control:
1. No expense or vendor records. Antigravity's Step 113 is in progress and has two profit-calculation defects (doc 62 §2.1).
2. Unapproved cancellation charges, shown as about 20 placeholders on the live policy page (doc 61 CX-1).
3. Dashboard tiles that read the wrong data keys (doc 55 §16).
4. Refund approval without separation of duties (doc 58 S-1).

## 2. Completion with defined denominators

**System capability.** These are requirements from the brief, assessed against code and migrations (doc references in brackets).

| Domain (denominator) | VERIFIED EXISTING (staging) | PARTIALLY COMPLETE | PROPOSED | BLOCKED | Source |
|---|---|---|---|---|---|
| Operations modules (16) | 5 | 9 | 2 | 0 | doc 55 summary |
| Finance capabilities (12 = 10 revenue items + expense management + profitability) | 6 | 4 | 1 | 1 | doc 56 §3–5 |
| Dashboard KPIs: source data exists (19) | 13 | 0 | 4 | 2 | doc 57 §3 |
| Access controls (10 "who can" capabilities) | 6 | 4 | 0 | 0 | doc 58 §1–2 |
| Automations (11) | 0 | 1 | 7 | 3 | doc 59 §2 |
| Reports (14) | 3 | 8 | 2 | 1 | doc 60 §2 |
| **Total (82)** | **33 (40.2%)** | **26 (31.7%)** | **16 (19.5%)** | **7 (8.5%)** | — |

| Measure | Result |
|---|---|
| **VERIFIED COMPLETE** (working on production and verified) | **0 of 82**. The production database lacks steps 33+ (DOC, 19 Dec), and nothing was tested live in this audit |
| OWNER APPROVAL REQUIRED | 23 decisions (§3). Each one is listed with what it unblocks; no count of gated items is claimed |
| Claude's Phase 3B deliverables (16 = 10 docs + 6 workbooks) | 16 of 16 created. That is a documentation measure, not a system measure |

"VERIFIED EXISTING (staging)" means the tables and functions exist in installed staging migrations and the screens exist in code. It does **not** mean the business uses them, or that they are correct on live data.

## 3. Owner decisions required (priority order)

| # | ID | Decision | Unblocks |
|---|---|---|---|
| 1 | **D-F2** | Approve the cancellation charge % for the 5 tiers, the no-show rule, the transfer cutoff and the refund working days. Or replace the placeholders on the live policy page now with one honest sentence | CX-1, refunds, refund exposure, A-07/A-08 |
| 2 | **D-F4** | Legal entity name, address, official support e-mail (shown as "[PENDING]" on the live Terms) | Invoices, trust, grievances |
| 3 | **D-F6** | Deposit rule: amount or %, due date, final-payment deadline | Payment reminders, receivables |
| 4 | **H-1 + C-2** | Staging PITR + approve hosted SQL 102A → 113, and Vercel env scoping | Everything "staging" becoming testable, then a production package |
| 5 | **D-T2** | Confirm who holds which admin role today; approve the role mapping (doc 58 §3) and template trimming (AG-SEC-02) | Least privilege |
| 6 | **D-F8 / D-T3** | Refund and expense approval thresholds; whether the founder may self-approve (audited) or a second approver is required | AG-SEC-01, expenses |
| 7 | **D-F3** | GST position (with your CA): registered? rate? input credit? | Invoices, expense tax |
| 8 | **D-F1** | Revenue recognition basis for management P&L (proposed: at departure completion) | Monthly report |
| 9 | **D-F5** | Overhead allocation rule (or none) | Profitability |
| 10 | **D-31 / D-12** | Fares (Kyatanamakki, Manali, Without Transport) and inclusions | Quotes, CX-3 |
| 11 | **D-A1** | Which automations to switch on, in order (recommended: A-06 internal, A-01, A-05, A-07, A-08, A-09, A-10) and quiet hours | Doc 59 |
| 12 | **D-O1** | Minimum group size to run a departure; go / no-go owner | Checklist, cancellations |
| 13 | **D-O2** | Seat hold expiry for unpaid requests (proposed 48 h) | Capacity |
| 14 | **D-O3** | Response-time targets (enquiry first response; working hours) | Support KPIs |
| 15 | **D-O4** | Safety-incident escalation procedure (who is called, in what order) | A-11, AG-OPS-12 |
| 16 | **D-F7** | Trek-lead cash limit and deposit deadline | Collections control |
| 17 | **D-F9** | Gateway fees absorbed or passed on (only lawfully and shown before payment) | Online payments |
| 18 | **D-F10** | Accounting system of record | Reconciliation scope |
| 19 | **D-T1** | Who does marketing and customer support today | Roles, RACI |
| 20 | **D-T4** | Individual performance reporting: yes or no (recommended: no, function-level only) | K-19 |
| 21 | **D-T5** | Where vendor bank details may be stored | AG-FIN-02 |
| 22 | **D-24** | "Certified trek leads": name the certification or change the wording | Trust |
| 23 | **D-27 / D-35** | Gadaikallu and Bandaje / Ballalarayana Durga treks: sell them or not | Catalogue, departures |

## 4. Priority-ranked implementation backlog

| Rank | Item | Who | Why first |
|---|---|---|---|
| 1 | D-F2 / D-F4 / D-F6 decisions + replace the live policy placeholders | Owner | A live public page is undermining trust today |
| 2 | AG-113-FIX (profit and KPI defects) | Antigravity | Wrong profit numbers are worse than none |
| 3 | AG-DASH-01, AG-FIN-05 | Antigravity | Remove misleading tiles |
| 4 | AG-SEC-01 (refund separation of duties) | Antigravity + D-F8 | Money control |
| 5 | AG-OPS-05 (server-side capacity) | Antigravity | Overbooking risk |
| 6 | H-1 staging rollout 102A → 113, then multi-role tests | Owner approval + Antigravity | Nothing is usable until installed |
| 7 | Start using [templates/](templates/) workbooks for expenses, reconciliation, checklists and departures | Owner + finance + ops | Control now, without waiting for code |
| 8 | AG-OPS-03/04/06/10/12, AG-FIN-02/03/04/06, AG-SEC-02 | Antigravity | Operations reliability |
| 9 | AG-AUT-01 (dispatch off) → D-A1 → enable one automation at a time | Antigravity + Owner | Customer communication |
| 10 | Production package for the operations / finance stack | Antigravity + Owner | The live business gets the system |

## 5. Deliverables

| Doc | File |
|---|---|
| 54 | [54_BUSINESS_OPERATING_MODEL.md](54_BUSINESS_OPERATING_MODEL.md) |
| 55 | [55_OPERATIONS_MANAGEMENT_SPECIFICATION.md](55_OPERATIONS_MANAGEMENT_SPECIFICATION.md) |
| 56 | [56_FINANCIAL_MANAGEMENT_SPECIFICATION.md](56_FINANCIAL_MANAGEMENT_SPECIFICATION.md) |
| 57 | [57_EXECUTIVE_DASHBOARD_AND_KPI_DICTIONARY.md](57_EXECUTIVE_DASHBOARD_AND_KPI_DICTIONARY.md) |
| 58 | [58_TEAM_ROLES_AND_RESPONSIBILITY_MATRIX.md](58_TEAM_ROLES_AND_RESPONSIBILITY_MATRIX.md) |
| 59 | [59_AUTOMATION_AND_NOTIFICATION_SPECIFICATION.md](59_AUTOMATION_AND_NOTIFICATION_SPECIFICATION.md) |
| 60 | [60_BUSINESS_REPORTING_CATALOGUE.md](60_BUSINESS_REPORTING_CATALOGUE.md) |
| 61 | [61_CUSTOMER_EXPERIENCE_AND_RETENTION_AUDIT.md](61_CUSTOMER_EXPERIENCE_AND_RETENTION_AUDIT.md) |
| 62 | [62_ANTIGRAVITY_IMPLEMENTATION_HANDOVER.md](62_ANTIGRAVITY_IMPLEMENTATION_HANDOVER.md) |
| 63 | this doc |

Workbooks in [templates/](templates/):
- `trek_profitability_model.xlsx`
- `expense_register.xlsx`
- `payment_reconciliation_template.xlsx`
- `operations_checklist.xlsx`
- `departure_management_tracker.xlsx`
- `management_kpi_register.xlsx`

All use formulas and drop-down validation. Sample rows are yellow and marked `SAMPLE`; formula cells are blue. They contain no business data.

Location note: the brief named `templates/business-operations/`. The workbooks sit in `docs/business-operations/templates/`, next to the docs, following the existing `docs/digital-growth/templates/` convention.

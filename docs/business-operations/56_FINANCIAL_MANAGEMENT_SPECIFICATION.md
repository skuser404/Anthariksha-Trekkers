# 56 · Financial Management Specification

**Phase 3B** · 25 Dec 2026 · Claude. Evidence labels as in [54](54_BUSINESS_OPERATING_MODEL.md) §0.

> **Not accounting advice.** This doc defines management information: what to record, how to calculate and how to reconcile. Tax treatment (GST registration, rates, place of supply, invoices), statutory revenue recognition and books of account are for the business's chartered accountant. Nothing here claims compliance. Every such point is listed as an owner decision in §7.

## 1. What financial data exists today (verified)

| Data | Where (SCHEMA) | Notes |
|---|---|---|
| Booking amounts | `bookings`: `unit_price_paise`, `subtotal_paise`, `discount_paise`, `final_amount_paise`, `total_amount_paise`, `tax_amount_paise`, `tax_rate_bps`, `total_paid_paise`, `outstanding_paise`, `credit_due_paise` (production recovery 01; staging 33) | Amounts in paise (integers). **Convention: `total_amount_paise` excludes tax**; gross due = total + tax (step 33 line 306) |
| Payment ledger | `booking_payments`: amount, `payment_stage` (advance / installment / final / adjustment), method (free text), reference, `payment_date`, `verification_status` (pending_verification / verified / rejected / voided), idempotency key (step 33) | Partial payments **are supported** through stages. Only `verified` rows count as cash |
| Field collections | `collection_reports`: cash / UPI / other_authorised, evidence, verification, `linked_payment_id` (step 35) | Counts as cash only once verified **and** linked to a ledger row |
| Cancellations, refunds | `cancellations` (policy tier, proposed refund); `refunds` (requested → … → refunded) (step 33) | No refund `paid_at` (§6) |
| Discounts, coupons | `coupons`, `coupon_redemptions` (reserved / applied / released), `discount_paise` | Server-validated (steps 50, 66, 82 pending) |
| Transport variants | With / Without Transport prices (step 111, pending) | Without Transport fares unconfigured on 25 of 25 treks (AGENT report 100) |
| Additional services | `trek_add_ons` (price per person or per group; included or charged) (step 50) | Catalogue only: **no customer add-on selector and no add-on line on a booking** (AGENT report 100 §5) |
| Invoices / receipts | `invoices` (number, totals, paid, pending, tax snapshot, voided), `booking_documents` PDFs (step 33) | `business_invoice_settings.tax_enabled = false` and `gst_number` null by default |
| Online payments | `payment_gateway_orders`, `payment_gateway_events` (step 60, **pending**) | No fee or settlement columns. Checkout is off |
| **Expenses, vendors, payables** | **None** | No table in any migration (searched 300+ SQL files) |

## 2. Definitions: never mix these

| Measure | Definition | Source | Use |
|---|---|---|---|
| **Gross booking value (GBV)** | List price × participants on non-cancelled bookings, before discount, plus tax where recorded | `subtotal_paise` (+ `tax_amount_paise`) | Sales activity |
| **Net booking value (NBV)** | GBV − discounts = the amount the customer owes | `total_amount_paise` + `tax_amount_paise` | What was sold |
| **Cash collected** | Sum of `booking_payments` with `verification_status = verified`, by `payment_date`, plus verified Trek Lead collections **only where not already linked** to a payment row | ledger | Cash flow |
| **Refunds paid** | Refunds with status `partially_refunded` or `refunded`, by the date the money left | `refunds` (needs `paid_at`, AG-FIN-03) | Cash flow |
| **Net cash** | Cash collected − refunds paid | — | Bank reconciliation |
| **Receivable (outstanding)** | NBV − verified payments on confirmed bookings for future departures | `outstanding_paise` (must tie to the ledger) | Collections follow-up |
| **Refund exposure** | Open refunds + proposed refunds on cancellations awaiting review | `refunds`, `cancellations` | Liability watch |
| **Recognised revenue (management view)** | NBV − refunds for bookings whose **departure is completed** | bookings + departures | P&L per period. Statutory treatment: D-F1 |
| **Cancellation retention** | Amount kept from a cancelled booking = cash received − refund paid | ledger + refunds | Must match the approved tier (D-F2) |

**Rule.** Every finance screen and report must name which measure it shows. The existing server reports already do this well: `revenue_monthly` is labelled "Cash view from the payment ledger. Tax is only what bookings already record; GST is not calculated here" (SCHEMA 76). The browser-side finance tiles do not (§6).

## 3. Revenue management requirements

| Item | Status | Requirement |
|---|---|---|
| Booking revenue | VERIFIED EXISTING (staging) | Report GBV and NBV per trek / departure / month (`revenue_by_trip`, `bookings_daily`) |
| Amount collected | VERIFIED EXISTING (staging) | Ledger-based (`payments`, `revenue_monthly`) |
| Outstanding payments | VERIFIED EXISTING (staging) | `outstanding` report (personal data, export audited) |
| Partial payments | VERIFIED EXISTING (staging) | `payment_stage` advance / installment / final. The deposit rule (amount or %, due date) is OWNER (D-F6) |
| Refunds | PARTIALLY COMPLETE | Add `paid_at`, payout reference, approver ≠ requester (AG-FIN-03, AG-SEC-01) |
| Discounts | VERIFIED EXISTING | `discount_paise` |
| Coupons | VERIFIED EXISTING (staging) | Redemption ledger. Campaign performance report |
| Transport charges | BLOCKED | Variant pricing pending (step 111). Without Transport fares (D-31) |
| Additional services | PARTIALLY COMPLETE | Add `booking_add_ons` (booking, add-on, qty, unit price snapshot, total) so add-on revenue is visible (AG-FIN-07) |
| Payment gateway fees | PROPOSED | When online payments go live, store `fee_paise`, `tax_on_fee_paise`, `settled_amount_paise`, `settlement_id`, `settled_at` from the gateway's settlement data (AG-FIN-08). Never estimate |

## 4. Expense management (new module; Antigravity implementation in progress)

> **Status (02:30–02:40 IST, 25 Dec).** While this audit ran, Antigravity authored [113_PHASE3B_FINANCE_OPS_AND_EXECUTIVE_KPIS.sql](../../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/113_PHASE3B_FINANCE_OPS_AND_EXECUTIVE_KPIS.sql), `src/lib/finance.js`, `FinanceOperationsPanels.jsx` and `SupportAndPermitsView.jsx`. Together these add:
> - `finance.*` permissions;
> - `expense_categories` and `trek_expenses`, with separation of duties (the recorder cannot approve except for an audited super-admin override);
> - `admin_departure_profitability`;
> - `departure_permit_checks`;
> - `admin_executive_dashboard_kpis`;
> - a `notification_jobs` queue with no outbound sending.
>
> The SQL is **not executed** (SCHEMA-PENDING) and the UI is uncommitted, so the status is **PARTIALLY COMPLETE (in progress)**.
>
> This spec is the acceptance yardstick. The independent review of Step 113, including **two calculation defects in departure profitability**, is in [62](62_ANTIGRAVITY_IMPLEMENTATION_HANDOVER.md) §2. Antigravity should extend that work, not start a parallel module.

**Interim tool:** [templates/expense_register.xlsx](templates/expense_register.xlsx). It has list validation for category, method and approval status, formula totals, a segregation-of-duties check, and a missing-invoice check. Use it until Step 113 is live.

### 4.1 Categories

| Category | Direct (per departure) or overhead | Typical evidence |
|---|---|---|
| Trek leader & guide payments | Direct | Payment advice / UPI ref; agreed rate (OWNER) |
| Transportation | Direct | Vendor invoice |
| Accommodation | Direct | Homestay invoice / receipt |
| Food & refreshments | Direct | Receipts |
| Permits & entry fees | Direct | Portal receipt |
| Vendor payments (other) | Direct | Invoice |
| Marketing | Overhead | Invoice (ads only after approval, doc 68 Phase 4) |
| Software & infrastructure | Overhead | Invoice (hosting, e-mail, domain) |
| Operational (general) | Overhead | Receipt |
| Other approved | Overhead | Founder approval note |

### 4.2 Record, workflow and controls

- **Fields.** expense_id, date incurred, departure_id or OVERHEAD, category, vendor_id, description, amount excl. tax, tax amount (from the invoice), total, payment method, paid date, payment reference, invoice reference, recorded_by, approved_by, approval_status, attachments (storage path, private bucket).
- **Statuses.** `draft → submitted → approved → paid`; `submitted → rejected`; `approved/paid → voided`, only with a reason and only by the founder. Nothing is ever deleted.
- **Controls.**
  1. The approver must differ from the recorder.
  2. Above [OWNER: ₹ threshold], founder approval is required.
  3. An approved direct expense needs an invoice or receipt reference.
  4. A completed departure with no direct expenses is flagged.
  5. Cash expenses by trek leads go through a lead expense claim (mirroring `collection_reports`), not direct entry.
- **Permissions (PROPOSED).** `expenses.create` (finance, operations), `expenses.approve` (founder; finance coordinator up to the threshold), `expenses.view` (finance, founder), `expenses.export` (finance + MFA).

## 5. Trek-level profitability model

Per departure (template: [templates/trek_profitability_model.xlsx](templates/trek_profitability_model.xlsx)):

```
Gross booking value                      = Σ list price × participants (non-cancelled)
− Discounts                              = Σ discount
= Net booking value                      (NBV)
Cash collected (verified)                (memo: cash, not revenue)
− Refunds paid
− Payment processing fees                (actual, from gateway settlement; 0 for manual)
− Direct operating expenses              (approved, linked to the departure)
− Allocated overhead                     (approved rule only; else 0)
= Net operating contribution             = NBV − refunds − fees − direct − allocated
Contribution margin %                    = contribution ÷ (NBV − refunds)
Cost per participant                     = (direct + allocated) ÷ participants
```

Allocation options for the owner (D-F5): per participant, per departure, or % of NBV. Until a rule is approved, the model shows **contribution before overhead** (allocation = 0). It never shows a "profit" built on an assumed overhead.

## 6. Defects in current finance views (verified in code)

| # | Finding | Evidence | Risk | Task |
|---|---|---|---|---|
| F-1 | "Finance & Audit" tiles sum `subtotal_paise`, `discount_paise`, `final_amount_paise` over the **latest 200 bookings of every status, including cancelled**. Labels "Quoted Subtotal" and "Net Snapshot" | CODE `src/admin/modules/BusinessFinanceView.jsx` (`totals` useMemo; `useTable('bookings', { limit: 200 })`) | Owner reads it as revenue; it is neither revenue nor cash and is truncated | AG-FIN-05 |
| F-2 | Ticket view sums revenue over 300 rows; Collections sums outstanding over `limit(500)` | DOC report 80 §2 | Truncated totals | AG-FIN-05 |
| F-3 | Refund dates use `refunds.updated_at` | SCHEMA 62 `revenue_monthly` | Monthly cash moves when a refund row is edited | AG-FIN-03 |
| F-4 | `payment_status` allows synonyms: `paid`/`fully_paid`, `refunded`/`fully_refunded`, `pending` | SCHEMA 33 line 295 | Double vocabulary miscounts | AG-FIN-04 |
| F-5 | Rupee rounding `Math.round(paise/100)` in display / pricing paths | CODE `Dashboard.jsx` `formatRs`; AGENT report 100 (`PriceEditor`, `BookingModal`, `bookingService`) | Rounded totals do not match the ledger | AG-FIN-06 |
| F-6 | Ticket form tax checkbox vs server `admin_create_ticket` applying tax unconditionally | AGENT report 100 §8 | Invoice total differs from what staff selected | AG-FIN-06 |
| F-7 | Finance data gated by `bookings.view OR analytics.view`; no `finance.*` permission | SCHEMA 33 `fn_can_view_ticketing`; CODE `iamPolicy.js` | Anyone with booking access sees all money (doc 58) | AG-SEC-02 |
| F-8 | `finance_admin` role template also grants `treks.edit/publish` and `cms.edit/publish` | CODE `iamPolicy.js` ROLE_TEMPLATES | Finance can change prices and the website | AG-SEC-02 |

## 7. Accounting assumptions and unresolved decisions (owner + chartered accountant)

| ID | Decision | Why it matters | Default until decided |
|---|---|---|---|
| D-F1 | Revenue recognition: at departure completion (management view proposed), or another basis per the CA | Monthly P&L | Management view at completion; label it "management, not statutory" |
| D-F2 | Approve the cancellation charge % for the five tiers, the no-show rule, transfer cutoff and refund working days | Refund amounts, retention, exposure | Nothing is computed (`approved: false`) |
| D-F3 | GST: is the business registered? Which rate and accounting code apply to these services? Is input tax on vendor invoices recoverable? | Invoices, prices, expense totals | `tax_enabled = false`. Do not show tax |
| D-F4 | Legal entity name, address and GSTIN on invoices | Invoice validity | `[PENDING BUSINESS CONFIRMATION]` (SCHEMA 33 defaults) |
| D-F5 | Overhead allocation rule | Profitability | 0 (contribution before overhead) |
| D-F6 | Deposit rule (amount or %, due date, final-payment deadline) | Reminders, receivables | Staff confirm per booking in writing |
| D-F7 | Trek-lead cash handling limit and deposit deadline | Fraud risk, reconciliation | Verify within 2 days of return (proposed) |
| D-F8 | Expense approval thresholds | Controls | Founder approves all |
| D-F9 | Gateway fees: absorbed or passed on (only if lawful and shown before payment) | Pricing transparency | Absorbed; shown as an expense |
| D-F10 | Financial year and books: which accounting system is the ledger of record? | Reconciliation scope | Admin data is management information; the accounting system is the record |

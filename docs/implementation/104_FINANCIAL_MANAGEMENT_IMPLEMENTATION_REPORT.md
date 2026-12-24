# 104 — Financial Management & Departure Profitability Report

**Date:** 25 Dec 2026 (IST) · **Branch:** `release/anthariksha-dec-2026` @ `9c5dda3350de68f2ec9eac688228a34c51873d4e`  
**Claude Dependencies:** Deliverables `54`–`63` not present. Zero tax rates, GST rules, or accounting treatments were invented.

---

## 1. Initial State & Defect Resolved
- Existing `BusinessFinanceView.jsx` displayed `Quoted Subtotal (INR)` without clearly distinguishing **quoted booking value** from **actual cash received**, had no expense register, no departure profitability view, and no separate `finance.*` RBAC permissions.
- Existing `OperationsReportsView.jsx` (`admin_operations_report` / `admin_export_report`) and `booking_payments` / `refunds` / `cancellations` tables were preserved and reused.

## 2. Requirements & Implementation Status

| Capability | Status | Evidence |
|---|---|---|
| **3.1 Revenue Management** (distinguishing booking value vs collected cash, discounts, pending, refunds) | `IMPLEMENTED — NOT FULLY VERIFIED` | Relabeled `BusinessFinanceView.jsx` (`Quoted Booking Value (Not Cash)`); `admin_departure_profitability` returns `gross_booking_value_paise`, `discounts_paise`, `collected_cash_paise`, `pending_collections_paise`, `refunds_paise` separately. |
| **3.2 Expense Management** (configurable categories, register, receipt ref, approval, audit) | `IMPLEMENTED — NOT FULLY VERIFIED` | New `src/lib/finance.js`, `src/admin/modules/FinanceOperationsPanels.jsx` (`ExpenseRegisterPanel`), SQL `113_` `expense_categories` (`9` neutral seeded categories) + `trek_expenses` + `admin_save_expense_category` / `admin_upsert_expense` / `admin_decide_expense`. Blocks public URLs, self-approval, and edits to approved rows. |
| **3.3 Trek Profitability** (departure-level operating contribution vs cash flow + margin %) | `IMPLEMENTED — NOT FULLY VERIFIED` | `computeDepartureProfitability()` in `src/lib/finance.js` + `DepartureProfitabilityPanel` + SQL `113_` `admin_departure_profitability`. Excludes draft/submitted/voided expenses from contribution & cash flow; returns `margin_pct = null` when net revenue `<= 0`. |
| **3.4 Financial Permissions** (`finance.view/create/edit/approve/export/configure`) | `IMPLEMENTED — NOT FULLY VERIFIED` | Seeded `6` `finance.*` keys in `113_`; `finance_admin` holds `view/create/edit/export` (**no `finance.approve`**); `read_only_auditor` holds `view` only; `admin_decide_expense` enforces creator ≠ approver (audited `super_admin` override only). |
| **Pricing Alignment (`D-31`) & Gateway Fee Automation** | `BLOCKED` / `OWNER APPROVAL REQUIRED` | `Kyatanamakki`, `Manali`, and `25/25` `Without Transport` fares unchanged; Razorpay `refund.*` webhook & automated processor fee ingestion deferred until `D-31` & live Razorpay test-mode setup. |

## 3. Exact Formulas (Integer Paise, Zero Tax Assumptions)
- `net_revenue_paise = gross_booking_value_paise - discounts_paise - refunds_paise` *(cancelled bookings excluded from gross & discounts)*
- `total_approved_expenses_paise = direct_expenses_paise + gateway_fees_paise + allocated_expenses_paise` *(approved, non-voided only)*
- `net_operating_contribution_paise = net_revenue_paise - total_approved_expenses_paise`
- `net_cash_flow_paise = collected_cash_paise - refunds_paise - total_approved_expenses_paise`
- `profit_margin_pct = (net_operating_contribution_paise * 100 / net_revenue_paise)` rounded to 2dp (`null` if `net_revenue_paise <= 0`)

## 4. Files Changed & Database Objects
- **New:** `src/lib/finance.js`, `src/admin/modules/FinanceOperationsPanels.jsx`
- **Modified:** `src/admin/modules/BusinessFinanceView.jsx`
- **Database (`113_`, Staging-only):** `expense_categories`, `trek_expenses`, `has_finance_permission(text)`, `admin_save_expense_category`, `admin_upsert_expense`, `admin_decide_expense`, `admin_departure_profitability`.

## 5. Tests & Verification
- `sim_113_phase3b.mjs` checks `01`–`05`: **PASS** (`9/9` total) — verified `net_rev=1650000`, `contrib=1250000`, `cash_flow=550000`, `finance_admin` denied `finance.approve`, creator self-approval denied, peer approver succeeded, `read_only_auditor` denied writes, public receipt URL rejected.
- `scripts/test_phase3b_phase4.mjs` checks `01`, `02`: **PASS** (integer paise math, zero-revenue `null` margin, receipt rule, SoD, CSV formula neutralization).
- `parse_113.mjs`: **`0` errors** (`57` stmts, `7` fns).
- `npm.cmd run quality:gate`: **`62/62 PASS`**.

## 6. Limitations & Owner Approvals
- **`OWNER APPROVAL REQUIRED`:** GST/tax treatment rules, overhead allocation rules (currently manual `is_allocated` flag), Staging SQL `113_` execution, `D-31` pricing decisions, and designated `finance.approve` role holders.
- **Local Completion:** `Financial Management` = **`11 / 16` (`68.8%`)** (core ledger, profitability, SoD & CSV complete locally; tax/GST rules, automated gateway fees, `D-31`, `TicketCreationForm` tax parity, and hosted verification open).

# 106 — Team Management & RBAC Audit Report

**Date:** 25 Dec 2026 (IST) · **Branch:** `release/anthariksha-dec-2026` @ `9c5dda3350de68f2ec9eac688228a34c51873d4e`  
**Rule Observed:** Zero employee identities or role assignments were invented or modified.

---

## 1. Existing IAM & Role Baseline (`15_`, `33_`, `99_`, `112_`, `113_`)

| Business Function | Existing System Role / Tier | Database / Edge Enforcement | Status |
|---|---|---|---|
| **Business Owner** | `super_admin` (`admin_role_assignments`) | All permissions incl. `finance.*`, `members.*`, `security.*`, step-up + MFA (`aal2`) | `VERIFIED COMPLETE` (local) |
| **Tech & Ops Lead** | `root_infra_admin` / `super_admin` | Infrastructure, SMTP, backups, IAM, Edge ops (step-up + MFA `aal2`) | `VERIFIED COMPLETE` (local) |
| **Operations Manager** | `trek_lead_profiles.role_tier = 'operations_manager'` | `fn_can_manage_trek_operations()` (**`112_` `SEC-O1`**: now requires `aal2` MFA!) | `IMPLEMENTED — NOT FULLY VERIFIED` (hosted `112_` pending) |
| **Finance Team** | `finance_admin` | `finance.view/create/edit/export` (**NO `finance.approve`** — separation of duties in `113_`) | `IMPLEMENTED — NOT FULLY VERIFIED` (hosted `113_` pending) |
| **Marketing Team** | `content_admin` | `cms.*`, `treks.*`, `media`, `campaigns`, `themes` (zero finance/IAM/member privileges) | `VERIFIED COMPLETE` (local) |
| **Customer Support** | `support_admin` | `bookings`, `customers`, `messages`, `planning`, `privacy`, grievances (`74_`); step-up required on `ops_send_test_campaign_email` (`SEC-O2`) | `IMPLEMENTED — NOT FULLY VERIFIED` |
| **Booking / Coordinator** | `booking_admin` | `bookings.*`, `coupons`, `trek_leads`, departures, permits (`fn_can_manage_trek_operations()`) | `IMPLEMENTED — NOT FULLY VERIFIED` |
| **Trek Leaders** | `trek_lead_profiles.role_tier = 'trek_lead'` | Dedicated `/trek-lead` portal; assigned plans/evidence only (`102_`); never grants Control Room access | `VERIFIED COMPLETE` (local) |
| **Read-Only Auditor** | `read_only_auditor` / `viewer` | Read-only views incl. `finance.view` (`113_`); **all `20/20` admin views enforce explicit `canMutateFn(module, action)`** | `VERIFIED COMPLETE` (local) |

## 2. Security Controls Verified
- **UI RBAC (`20/20` views):** `test_phase2_tech_security.mjs` check `03` confirms zero raw zero-arg `canMutate()` calls remain anywhere under `src/admin/`.
- **Finance Separation of Duties (`113_`):** `sim_113_phase3b.mjs` checks `03`–`06` verified:
  - `finance_admin` denied `finance.approve` (`42501`).
  - Expense creator with `finance.approve` denied self-approval (`42501`); peer approver succeeded.
  - `read_only_auditor` denied `admin_save_expense_category` (`42501`).
  - `ops_only` caller calling `admin_executive_dashboard_kpis` received `finance_kpis: { authorized: false }`.
- **Operations MFA (`112_` `SEC-O1`):** `sim_112_lifecycle.mjs` checks `03`–`04` verified `aal1` denied for both admin-role and `operations_manager`.
- **Edge Step-Up (`SEC-O2`):** `test_phase2_tech_security.mjs` check `01` verified `ops_send_test_campaign_email` denied (`403`) without valid `privileged_session_id`.

## 3. Remaining RBAC Gaps & Owner Decisions
- **`SEC-O3` (`PROPOSED`):** Add remaining 6 sensitive `ops_*` actions to `STEP_UP_REQUIRED_ACTIONS`.
- **`SEC-O4` / `SEC-O6` (`PROPOSED`):** Split baseline `FOR ALL` RLS policies (`35_`) and replace `is_admin()` OR-branches (`100_`/`101_`).
- **Trek Lead `bookings` column scope (`PARTIALLY COMPLETE`):** Narrow `bookings` RLS column projection for Trek Leads on Staging.
- **`OWNER APPROVAL REQUIRED`:** Map real staff accounts to `finance.approve` (independent from `finance.create`) and enroll MFA (`aal2`) on any `operations_manager` account before executing `112_`/`113_`.
- **Local Completion:** `Team & RBAC` = **`11 / 15` (`73.3%`)**.

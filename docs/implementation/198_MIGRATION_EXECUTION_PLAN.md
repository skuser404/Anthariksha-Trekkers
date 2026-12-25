# 198 — Migration Reconciliation Matrix & Safe Execution Plan

> **NO HOSTED SQL WAS EXECUTED IN PHASE 15A.**
> Separate tracks strictly: **Staging (`uygidabjpzbcmmgwnrku`)** vs **Production (`nyeuhreixmpajemmhhwb`)**.

## 1. Consolidated Migration Matrix (`102A → 116`)

| Migration | Staging (`uygidabjpzbcmmgwnrku`) | Production (`nyeuhreixmpajemmhhwb`) | Action Required |
|---|---|---|---|
| `102` / `102A` (`ops-evidence` + `chr(0)` fix) | **`INSTALLED`** | **`NOT APPLICABLE`** | None on Staging (`fn_ops_evidence_plan_id` verified live). Do **not** run on Prod until Trek Lead ops suite exists. |
| `103` (review hardening + policy RPC) | **`INSTALLED`** | **`DIVERGED`** (`prod-review-103`) | Staging: verify live 5-photo limit inside `submit_open_trek_review`. Prod: already live (`prod-review-103`); do **not** blindly rerun `01`. |
| `104` (review guard + body check fix) | **`MISSING`** | **`DIVERGED`** (core fixes present) | **Staging:** Run `104` → `104V` (removes stale `10..600` body check & restores `permission_revoked_at`). **Prod:** Leave untouched; reconcile only if upgrading to 110/114. |
| `105` (certificate batch lockdown) | **`PARTIAL`** (`1/6`) | **`MISSING`** | **Staging:** Run `105` → `105V`. **Prod:** Blocked (depends on `certificate_batches`). |
| `106` (variant enquiry contact consent) | **`INSTALLED`** (`4/4`) | **`MISSING`** | **Staging:** Skip (already PASS `4/4`). **Prod:** Blocked (depends on variant enquiry suite). |
| `107` (security advisor hardening) | **`MISSING`** (`0/2`) | **`MISSING`** | **Staging:** Run `107` → `107V`. **Prod:** Prepare dedicated Prod-safe advisor patch later. |
| `108` (coupon diagnostics & guards) | **`MISSING`** (`0/4`) | **`MISSING`** | **Staging:** Run `108` → `108V`. **Prod:** Future phase after Stage 50/82 coupon RPC parity. |
| `109` (Phase 2 backend schema fixes) | **`MISSING`** (`0/6`) | **`MISSING`** | **Staging:** Run `109` → `109V`. **Prod:** Future phase after email/refund suite parity. |
| `110` (review soft delete & audit) | **`MISSING`** | **`MISSING`** | **Staging:** Run `110` → `110V` (after `104`). **Prod:** Prepare Prod-safe soft-delete rollout after Staging acceptance. |
| `111` (trek transport variant pricing) | **`MISSING`** | **`MISSING`** | **Staging:** Run `111` → `111V`. **Prod:** Requires campaign/pricing baseline first. |
| `112` (booking lifecycle & MFA hardening) | **`PARTIAL`** (`1/7`) | **`MISSING`** | **Staging:** Run `112` → `112V` (adds AAL2 MFA gate & single-use lead tokens!). **Prod:** Blocked on ops/booking suite. |
| `113` (Phase 3B finance/ops & exec KPIs) | **`MISSING`** | **`MISSING`** | **Staging:** Run `113` → `113V` (enables Executive KPIs & `notification_jobs`). **Prod:** Future phase. |
| `114` (Skandagiri coming soon + review fix) | **`PARTIAL`** (`1/5`) | **`MISSING`** | **Staging:** Run `114` → `114V` (after `110`; fixes `skandagiri` & `not_public_reasons`). **Prod:** Future phase (after `110`). |
| `115` (announcements + itinerary status) | **`MISSING`** | **`MISSING`** | **Staging:** Run `115` → `115V`. **Prod:** Prepare additive Prod-safe version (compatible with existing `announcements`/`treks`) after Staging acceptance. |
| `116` (operational alerts dedup + health RPC) | **`MISSING`** (`0/5`) | **`MISSING`** | **FIX FIRST:** Patch `is_published` → `publication_status` in `116`, `Dashboard.jsx`, and `adminAlerts.js`! Then run `116` → `116V` on **Staging**. **Prod:** Blocked (depends on Step 68 `staff_notifications`). |

## 2. Exact Safe Execution Order — STAGING (`uygidabjpzbcmmgwnrku`)

### Prerequisite Gate (Before Any Staging Write)
1. **Fix `is_published` → `publication_status`** bug in:
   - `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/116_OPERATIONAL_ALERTS_AND_HEALTH.sql` (`publication_status = 'published'` / `publication_status <> 'published'`)
   - `src/admin/Dashboard.jsx` (select `publication_status` instead of `is_published` from `trek_group_pictures`)
   - `src/lib/adminAlerts.js` (`p.publication_status !== 'published'`)
2. **Confirm Staging backup/PITR snapshot timestamp** in Supabase Dashboard (`uygidabjpzbcmmgwnrku`).
3. **Confirm exact 5-photo limit in Staging `submit_open_trek_review(jsonb)`** before live 6-photo rejection test.
4. **Enroll MFA/AAL2 on test admin account** *before or immediately after Step `112`*, because Step `112` enforces `admin_mfa_satisfied` + `aal2` inside `fn_can_manage_trek_operations()`.

### Sequential Execution Chain (One Migration → Matching `*V` Verify → Stop on Any Failure)
1. `104` → `104V` *(removes stale `10..600` body CHECK, restores `permission_revoked_at`)*
2. `105` → `105V` *(certificate batch approval column revokes & guard triggers)*
3. *(SKIP `106` — already `4/4` PASS)*
4. `107` → `107V` *(security advisor `search_path` + 7 FK indexes)*
5. `108` → `108V` *(coupon math CHECKs, index, `admin_diagnose_coupon`)*
6. `109` → `109V` *(email recipient `processing` status, `email_events.payment_id`, refund over-refund trigger)*
7. `110` → `110V` *(review soft delete + audit history; depends on `104`)*
8. `111` → `111V` *(trek transport variant pricing + `_booking_quote_variant`)*
9. `112` → `112V` *(booking transition trigger, payment closed-order guard, single-use lead tokens, **AAL2 MFA gate**)*
10. `113` → `113V` *(finance ledger, `expense_categories`, `notification_jobs`, `admin_executive_dashboard_kpis`)*
11. `114` → `114V` *(`skandagiri` → `coming_soon`, `not_public_reasons`, unbookable enquiry & payment guards; depends on `110`)*
12. `115` → `115V` *(reusable announcements metadata, Christmas 2026 expiry row, `treks.itinerary_status`)*
13. `116` *(patched for `publication_status`)* → `116V` *(alert `dedup_key`, triggers, `admin_system_health_snapshot`)*
14. Run read-only **`P11_DATABASE_CLEANUP_AUDIT_READ_ONLY.sql`** to inspect orphaned/test data.

*(Note: When running `102V`/`103V`/`104V`/`110V`/`115V` via CLI `--read-only`, `supabase_read_only_user` hits `42501` on `EXECUTE` of non-catalog functions — verify those inside Supabase SQL Editor or via `pg_proc`/`information_schema` checks.)*

## 3. Separate Track — PRODUCTION (`nyeuhreixmpajemmhhwb`)
- **Do NOT run any `ANTHARIKSHA_STAGING_SQL/` script on Production** (7-marker abort gate enforces this).
- **Do NOT re-run `REVIEW_ROLLOUT/01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql`** — `prod-review-103` is already installed and live with 3 approved + 1 pending review preserved.
- **Recommended next Production review actions (only after Staging acceptance + explicit owner approval + backup timestamp):**
  1. Optional `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` (removes legacy `testimonials_admin_write:ALL` so Staging and Production RLS match).
  2. Prepare a dedicated, additive Production-only migration package for `110` (soft-delete audit), `114` (`not_public_reasons` diagnostics), and `115` (announcements metadata + `itinerary_status`) — do **not** mix with unmigrated `certificate_batches`, `trek_lead_*`, or `payment_gateway_*` suites.
  3. Only promote the full Phase 14/15 platform schema to Production after dedicated reconciliation of the `61` Staging-only tables against the shared Production database.

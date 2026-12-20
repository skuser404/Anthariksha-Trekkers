# 65 — `ops-evidence` Live Storage Access Isolation Test Report

**Date:** 2026-12-20  
**Staging Project:** `uygidabjpzbcmmgwnrku` (verified via `.env.staging.local`; `.env.local` points to Production `nyeuhreixmpajemmhhwb` and was **never** loaded or contacted)  
**Precondition:** Steps `102` + `102A` + `102V` verified (`11/11 ok: true`). Not repeated or modified.  
**Final Result:** **`BLOCKED`** *(live `anon` probes executed and passed; all 12 authenticated account tests require Staging credentials for Trek Lead A, Trek Lead B, Customer, and Admin/Operations Manager plus Plan A/B UUIDs).*

---

## 1. Executed Live Probes — Unauthenticated (`anon` Role on Staging)

Executed directly against `https://uygidabjpzbcmmgwnrku.supabase.co` using **only** the public `VITE_SUPABASE_ANON_KEY` from `.env.staging.local` (value never printed or recorded). **Zero objects were created.**

| Probe | HTTP Status | Raw Response Body (truncated) | Assessment |
| --- | :---: | --- | :---: |
| `GET /storage/v1/object/public/ops-evidence/plans/<uuid>/...` | `400` | `{"statusCode":"404","error":"Bucket not found","code":"NoSuchBucket"}` | **PASS** (bucket is private) |
| `GET /storage/v1/object/authenticated/ops-evidence/plans/<uuid>/...` | `400` | `{"statusCode":"404","error":"not_found","code":"NoSuchKey"}` | **PASS (empty bucket)** — re-verify once Plan A object exists |
| `POST /storage/v1/object/sign/ops-evidence/plans/<uuid>/...` | `400` | `{"statusCode":"404","error":"not_found","code":"NoSuchKey"}` | **PASS (empty bucket)** — re-verify once Plan A object exists |
| `POST /storage/v1/object/list/ops-evidence` | `200` | `[]` | **PASS (empty bucket)** — Storage RLS filters denied rows to `[]`; re-verify once Plan A object exists |
| `POST /storage/v1/object/ops-evidence/plans/<uuid>/...` | `400` | `{"statusCode":"403","error":"Unauthorized","message":"new row violates row-level security policy","code":"AccessDenied"}` | **PASS** (RLS blocked `anon` upload) |
| `DELETE /storage/v1/object/ops-evidence/plans/<uuid>/...` | `400` | `{"statusCode":"404","error":"not_found","code":"NoSuchKey"}` | **PASS (empty bucket)** |
| `POST /rest/v1/rpc/fn_ops_evidence_plan_id` | `401` | `{"code":"42501","message":"permission denied for function fn_ops_evidence_plan_id"}` | **PASS** (`anon` `EXECUTE` revoked) |
| `GET /rest/v1/trek_lead_evidence_photos?select=id&limit=5` | `401` | `{"code":"42501","message":"permission denied for table trek_lead_evidence_photos"}` | **PASS** (`anon` table read denied) |

*(Note: `401`/`42501` confirms PostgreSQL privilege denial, not a bad token; `403`/`AccessDenied` confirms Storage RLS denial.)*

---

## 2. Authenticated 12-Case Test Matrix (`BLOCKED`)

No authenticated test account credentials (emails/passwords/JWTs) or assigned Plan A/B UUIDs exist in the workspace or process environment, and creating real accounts or using `service_role` keys is prohibited.

| # | Test Case | Expected | Actual | HTTP Status / Evidence |
| --- | --- | :---: | :---: | --- |
| 1 | Lead A uploads evidence to assigned Plan A | ALLOW | **BLOCKED** | Missing `STAGING_LEAD_A_*` & `STAGING_PLAN_A_ID` |
| 2 | Lead A reads evidence from Plan A | ALLOW | **BLOCKED** | Depends on Case 1 & Lead A auth |
| 3 | Lead A reads evidence from Plan B | DENY | **BLOCKED** | Missing `STAGING_LEAD_A_*` & `STAGING_PLAN_B_ID` |
| 4 | Lead A uploads evidence to Plan B | DENY | **BLOCKED** | Missing `STAGING_LEAD_A_*` & `STAGING_PLAN_B_ID` |
| 5 | Lead A updates or upserts evidence | DENY | **BLOCKED** | Depends on Case 1 & Lead A auth |
| 6 | Lead A deletes evidence | DENY | **BLOCKED** | Depends on Case 1 & Lead A auth |
| 7 | Lead B accesses Plan A evidence | DENY | **BLOCKED** | Missing `STAGING_LEAD_B_*` & `STAGING_PLAN_A_ID` |
| 8 | Customer accesses `ops-evidence` | DENY | **BLOCKED** | Missing `STAGING_CUSTOMER_*` & `STAGING_PLAN_A_ID` |
| 9 | Customer uploads evidence | DENY | **BLOCKED** | Missing `STAGING_CUSTOMER_*` & `STAGING_PLAN_A_ID` |
| 10 | Admin reads authorized evidence | ALLOW | **BLOCKED** | Missing `STAGING_ADMIN_ACCESS_TOKEN` (AAL2 + `admin_sessions`) or creds |
| 11 | Admin updates evidence | ALLOW | **BLOCKED** | Missing Admin AAL2 session / creds |
| 12 | Admin deletes evidence | ALLOW | **BLOCKED** | Missing Admin AAL2 session / creds |

---

## 3. Ready-to-Run Staging Verification Harness

Prepared [probe_ops_evidence_live_staging.mjs](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/probe_ops_evidence_live_staging.mjs):
- Enforces `uygidabjpzbcmmgwnrku` strictly (aborts on Production ref).
- Uses only `.env.staging.local` anon key + caller-supplied env vars (zero `service_role`, zero hardcoded secrets, zero credential logging).
- Supports `STAGING_ADMIN_ACCESS_TOKEN` so an Admin holding an active **AAL2** + registered `admin_sessions` token can pass `admin_session_valid()` cleanly (password-only login produces `AAL1`, which `fn_can_manage_trek_operations()` intentionally rejects when `require_mfa = true`).
- Verifies **actual byte state** after denied upsert/delete and after allowed Admin update/delete.
- Lists created test object paths for explicit cleanup confirmation (`--cleanup`).

### Run Command (PowerShell — fill values locally, do NOT paste passwords into chat)
```powershell
$env:STAGING_PLAN_A_ID = "<plan-a-uuid>"
$env:STAGING_PLAN_B_ID = "<plan-b-uuid>"
$env:STAGING_LEAD_A_EMAIL = "<lead-a-email>"
$env:STAGING_LEAD_A_PASSWORD = "<lead-a-password>"
$env:STAGING_LEAD_B_EMAIL = "<lead-b-email>"
$env:STAGING_LEAD_B_PASSWORD = "<lead-b-password>"
$env:STAGING_CUSTOMER_EMAIL = "<customer-email>"
$env:STAGING_CUSTOMER_PASSWORD = "<customer-password>"
$env:STAGING_ADMIN_ACCESS_TOKEN = "<active-aal2-admin-jwt>"
node scripts/probe_ops_evidence_live_staging.mjs
```

---

## 4. Safety Confirmations

- **No SQL executed.** Migration `102`, `102A`, `102V`, and `102R` untouched.
- **No Production access** (`.env.local` never loaded).
- **No service-role keys exposed.**
- **No commits, pushes, or Edge Function deployments.**
- **Stopped before `F-SEC-02`** as instructed.

# Rollback Runbook — Anthariksha Trekkers

**Last Updated:** 25 Dec 2026 (Phase 2)  
**Principle:** Roll back **only** the smallest failing layer, preserve all customer/booking/payment/audit records, and never run destructive `DROP`/`TRUNCATE` commands against Production data.

---

## 1. Vercel Frontend Rollback

1. Open Vercel Dashboard → Project → **Deployments**.
2. Identify the last known-good deployment (matching prior Git commit and environment).
3. Select **Promote to Production** (or re-point Preview alias). Instantaneous at CDN edge; zero rebuild required.
4. Verify `GET /health.json` (`200`, `status: "ok"`), `/` load, `/experiences/kudremukh`, and `/control-room` sign-in.

---

## 2. Supabase Edge Function Rollback

1. Redeploy the previous tagged commit of `supabase/functions/admin-secure-ops` or `supabase/functions/payment-gateway`.
2. **Critical Pairing (`N-6`):** If rolling back Staging SQL **`109` (`109R`)**, **also roll back** `admin-secure-ops` simultaneously so the Edge Function does not call columns/signatures reverted by `109R`.
3. Confirm secrets (`ALLOWED_ORIGINS`, `ENFORCE_SMTP_ALLOWLIST`, `APPROVED_SMTP_HOSTS`, `PAYMENTS_ENABLED`) match the rolled-back version.
4. For immediate payment containment without redeployment, set `PAYMENTS_ENABLED=false` in Edge secrets and invoke `admin_set_online_payments(false, 'incident containment')` from an MFA-verified admin session.

---

## 3. Staging Database Migration Rollbacks (`uygidabjpzbcmmgwnrku` Only)

Execute rollbacks **in reverse dependency order**, one at a time, inside a transaction (every `*R` script contains `begin; ... commit;`):

| Step | Rollback Script | Data / Security Warning |
|---|---|---|
| `112` | `ROLLBACKS/112R_BOOKING_LIFECYCLE_AND_SECURITY_ROLLBACK.sql` | Removes `SEC-O1` MFA/session checks, late-capture guard, cancellation idempotency, `trg_bookings_status_transition_guard`, and drops `trek_lead_plan_tokens.used_at` (consumed timestamps lost). |
| `111` | `ROLLBACKS/111R_TREK_TRANSPORT_VARIANT_PRICING_ROLLBACK.sql` | Reverts universal variant pricing RPCs; verify no active enquiries rely on variant breakdown before running. |
| `110` | `ROLLBACKS/110R_REVIEW_SOFT_DELETE_ROLLBACK.sql` | Reverts review soft-delete RPC/columns; stop if soft-deleted rows must be retained. |
| `109` | `ROLLBACKS/109R_PHASE2_BACKEND_SCHEMA_ROLLBACK.sql` | **MUST pair with Edge Function rollback (`N-6`).** |
| `105` | `ROLLBACKS/105R_CERTIFICATE_BATCH_LOCKDOWN_ROLLBACK.sql` | Removes **N-5** batch-item movement lock & `dispatched_at` guard. |
| `102` | `ROLLBACKS/102R_OPS_EVIDENCE_STORAGE_HARDENING_ROLLBACK.sql` | Fail-closed rollback; review `ops-evidence` policies immediately after. |

*(Every rollback script in `112R`/`111R` enforces the 7-marker Production abort gate. Verify post-rollback state with the matching `*V` script — expect rolled-back checks to report `false` and `00_staging_identity` to remain `true`.)*

---

## 4. Database PITR Recovery (Catastrophic Failure Only)

1. Halt writes (set `PAYMENTS_ENABLED=false` and pause Edge triggers/cron if enabled).
2. Restore Staging (or approved Production PITR target) to the last verified pre-change UTC timestamp recorded in the deployment checklist.
3. Re-apply `notify pgrst, 'reload schema';`.
4. Audit any bookings/payments captured between the PITR timestamp and outage using Razorpay dashboard settlement exports and `audit_log` before reopening traffic.

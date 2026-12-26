# 37 — Phase 2 Production Readiness Scorecard

**Date:** 2026-12-23 · **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6`)

> [!CAUTION]
> **PRODUCTION READINESS DECISION: `NO-GO` FOR DIRECT PRODUCTION PROMOTION.**
> **STAGING READINESS DECISION: `CONDITIONAL GO` (once SQL `106` is reconciled with Step `68` and owner approves executing `104`–`109` + Edge Function redeploys on Staging `uygidabjpzbcmmgwnrku`).**

## 1. Phase 2 Acceptance Criteria Checklist

| Criterion | Status | Evidence |
|---|---|---|
| Confirmed P0 issues addressed or explicitly blocked | **YES (local)** | `P2-P0-1`, `P2-P0-2`, `P2-P0-3` fixed locally; `P2-P0-4` mitigated locally & SQL `106` explicitly held for reconciliation |
| P1 issues fixed or documented with remediation plan | **YES** | 9 P1 defects fixed locally / SQL `109`; remaining 2 Edge P1 items (`customer_enquiry_notify` relay, remaining atomic claims) documented in Report `31` |
| Regression suites passing | **PASS** | `21/21` active suites + `test_phase2_hardening` (`13/13`) + `test_itinerary_and_coupon` (`15/15`) green; 3 known baseline/modal-superseded failures disclosed honestly in Report `36` |
| Security checks passing | **PASS (local)** | `0` dangerous sinks, `audit_platform_health` PASS, `scan:secrets` exit 0; `npm audit` `4` advisories classified in Report `36` |
| Database changes verified locally | **PASS** | SQL `108` & `109` parsed by PG `17.8.0` and verified in PGlite (`8/8` + `7/7`), Production 7-marker abort gate tested |
| Booking & payment journeys tested | **PASS (mocked)** | `test_booking_payment_journey` `7/7`, `test_payment_gateway` `24/24`, `test_whatsapp_messaging` `17/17`, `test_booking_ticketing` `6/6` |
| Auth & role boundaries tested | **PASS (local)** | 11-role + `trek_lead` matrix documented (Report `34`); `test:auth` `19/19`, `test:iam` `55/55` |
| Backup & restore limitations honestly documented | **YES** | `27/145` (`18.6%`) / `27/164` (`16.5%`) coverage matrix + restore-drill plan (Report `35`); v2 backup envelope P0 bug fixed |
| No unexplained regressions | **YES** | Every failing test traced & documented (`U-1` baseline + 2 legacy modal-overlay suites) |
| Staging readiness demonstrated without claiming Prod readiness | **YES** | Clear separation across local, PGlite, Staging, and Production |

## 2. Phase 1 → Phase 2 Readiness Progression

| Domain | Phase 1 State (Report `19`) | Phase 2 State | Key Change |
|---|---|---|---|
| **Backup & Encryption** | `30%` (hidden v2 UI envelope P0 bug!) | **Improved (`Tested locally`)** | v2 `saltHex`/`kdf`/`encryptionVersion` preserved + plaintext pagination/truncation warning; full `pg_dump` & restore drill still pending |
| **Backend & Edge Functions** | `81%` (hidden `processing`/`payment_id`/fail-open suppression bugs!) | **Improved (`Tested locally`)** | Caught & fixed 3 silent P0 schema mismatches, fail-closed suppression, CRLF strip, `retry_booking_email` leak, `iam.ts` revocation checks, WhatsApp/Razorpay error handling |
| **Database & RPC Hygiene** | `65%` (`53` Staging-only reported) | **Clarified + Hardened** | Fixed `check_rpc_contracts` blind spot (`63` real Staging-only RPCs across `119` unique calls); prepared SQL `108` & `109`; flagged SQL `106` vs Step `68` overload |
| **Booking / Refunds** | `78%` | **Improved (`Tested locally`)** | Non-variant `packageVariant=null`, consent alignment, `contactSaved === false` UI disclosure, `invoke()` error checks, cumulative over-refund trigger (`109`) |
| **CI/CD** | `54%` (no Vite build in CI) | **Improved (`Tested locally`)** | Added offline `npm run build:staging` + `test_itinerary_and_coupon` + `test_phase2_hardening` to `.github/workflows/ci.yml` |
| **Auth / RBAC** | `82–86%` | **Improved (`Tested locally`)** | Documented exact 11-role matrix; fixed `GroupPicturesManager` `'admin'` drift & `use_recovery_code` `profiles` check |
| **Monitoring / Prod Live** | `18%` / `NO-GO` | **`18%` / `NO-GO`** | Zero live monitoring active; Production `01_PROD` still pending; Edge Functions undeployed |

## 3. Exact Safe Rollout Sequence (Owner-Gated)
1. **Before Staging SQL:** Reconcile `106_VARIANT_ENQUIRY_CONTACT_CONSENT.sql` with Step `68`'s 7-arg RPC & `communication_consent_events` table.
2. **Staging Execution:** Owner runs `104` → `105` → reconciled `106` → `107` → `108` → `109` (+ corresponding `*V` scripts), enables Auth Leaked Password Protection, redeploys all 3 Edge Functions (`APPROVED_SMTP_HOSTS` + `ENFORCE_SMTP_ALLOWLIST=true`), deploys Vercel Preview, runs authenticated multi-account QA.
3. **Production Recovery (Separate Approval):** Sign Decisions A–G → `00_PROD` → `00S` snapshot → `01_PROD` → `01V` (fixes live `/review` outage) → deploy promoted frontend + Edge Functions → verify `/review` live.
4. **Hardening & Ops:** Activate `.github/workflows/ci.yml` + branch protection, configure uptime probe (`health_probe.mjs`) + Sentry, execute isolated `pg_dump` restore drill, schedule `vite@8` & `react-router-dom@7` upgrades, and offload `164.39 MB` `public/` media.

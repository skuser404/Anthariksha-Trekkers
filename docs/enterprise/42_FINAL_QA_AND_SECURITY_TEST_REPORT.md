# Final QA & Security Test Report (E10) — Anthariksha Trekkers

**Report Date:** 2026-11-27  
**Target Staging Project:** `uygidabjpzbcmmgwnrku` (`https://uygidabjpzbcmmgwnrku.supabase.co`)  
**Production Reference (`Untouched`):** `nyeuhreixmpajemmhhwb`  

---

## 1. Automated & Build Verification Summary

| Suite / Check | Scope & Conditions | Outcome | Observed Evidence |
|---|---|---|---|
| `npm run test:p0` (`node scripts/test_p0_remediation.mjs`) | Vite `loadEnv` precedence, `envGuard.mjs` isolation, mocked Supabase harness driving real `admin-secure-ops` `handler.ts` & `authz.ts`, static SQL/component/asset assertions | **PASS (`19 / 19`)** | Executed after final edits; `0` failures, `0` skipped tests. |
| `npm run build:production` | Full Vite production bundle & env guard validation | **PASS (`22.30s`)** | `1993` modules, `130` files in `dist/`, `0` `.map` files, `0` staging (`uygidabjpzbcmmgwnrku`) hits. |
| `npm run build:staging` | Full Vite staging bundle & `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku` guard | **PASS (`26.20s`)** | `1993` modules, `130` files in `dist/`, `0` `.map` files, `0` `dist/diag.html`. All `3` `sb_publishable_*` matches in `dist/` hash cleanly to Staging key (`8b9c1ed425c2`); `0` secrets, `0` runtime Production endpoints (only `2` informational metadata strings in `contracts.js:19` & `complianceConfig.js:56`). |
| Browser Smoke QA (`vite preview --mode staging --port 4175`) | Chromium Desktop (`1280x800`) + Mobile (`375x812`) against `http://localhost:4175` | **PASS (Static & Consent/Routing)** | All `11` tested routes (`/`, `/destinations`, `/search`, `/pricing`, `/faq`, `/about`, `/contact`, `/privacy-policy`, `/login`, `/unsubscribe`, `/control-room`) returned `200 OK`, `/profile` redirected signed-out users to `/login`, Google Maps was blocked until `Accept All`, `0` horizontal overflow, `0` failed image loads (`14/14` `200`), and `0` requests hit Production. |

---

## 2. Negative Security Test Matrix (Verified vs Blocked Live)

| Negative Security Scenario | Locally Tested (Mocked / Static SQL / Guard) | Live Staging HTTP/Postgres Test | Status & Controlling Artifact |
|---|---|---|---|
| Production ref (`nyeuhreixmpajemmhhwb`) in staging build | **PASS** | N/A (build check) | Blocked by `scripts/envGuard.mjs:86-90` (`test:p0`). |
| Typo / unexpected ref in staging build (`uygidabjpzbcmngwnrku`) | **PASS** | N/A (build check) | Blocked by `scripts/envGuard.mjs:91-95` via `VITE_EXPECTED_SUPABASE_REF`. |
| Unauthenticated Edge request (`no JWT` -> `401`) | **PASS (Mocked Harness)** | **Blocked (Pending E7 Deploy)** | `authz.ts:51` + `handler.ts:158-160`. |
| Ordinary user (`role='user'`) calls Edge `admin-secure-ops` -> `403` | **PASS (Mocked Harness)** | **Blocked (Pending E5/E7)** | `authz.ts:60-62`. |
| Suspended / deactivated admin calls Edge or SQL `is_admin()` -> `403` / `false` | **PASS (Mocked + SQL Check)** | **Blocked (Pending E5/E7)** | `authz.ts:60-71`, `AdminRouter.jsx`, `Stage 3/6 is_admin()`. |
| Admin at `aal1` or without `privileged_session_id` -> `403` | **PASS (Mocked Harness)** | **Blocked (Pending E5/E7)** | `authz.ts:91-138`, `Stage 6 open_privileged_session()`. |
| Expired / revoked `privileged_sessions` -> `403` | **PASS (Mocked Harness)** | **Blocked (Pending E5/E7)** | `authz.ts:123-137`. |
| Untrusted SMTP host (`localhost`, IP literal, `169.254.169.254`) or body override -> `400` | **PASS (Mocked Harness)** | **Blocked (Pending E5/E7)** | `handler.ts:65-124, 250-260`. |
| CR/LF SMTP header injection (`subject`, `recipient_email`) -> `400` | **PASS (Mocked Harness)** | **Blocked (Pending E5/E7)** | `handler.ts:302-309`. |
| Direct REST bypass of `requires_dual_approval` or `publish_requests` update | **PASS (SQL Trigger Audited)** | **Blocked (Pending E5)** | `Stage 6 fn_publish_requests_guard()` (`BEFORE INSERT OR UPDATE`). |
| Cross-caller `client_request_id` replay in `submit_booking_with_coupon` | **PASS (E4 SQL Assertion)** | **Blocked (Pending E5)** | `Stage 3 submit_booking_with_coupon()` (`user_id is distinct from v_user_id`). |
| Unauthorized storage upload/delete & oversize/wrong MIME rejection | **PASS (SQL Policy Audited)** | **Blocked (Pending E5/E6)** | Stage 6 Section 7 + Staging `5 MB` MIME buckets (`uygidabjpzbcmmgwnrku`). |
| Anonymous write to CMS/admin tables or user escalation via `profiles` | **PASS (SQL RLS + Triggers Audited)** | **Blocked (Pending E5)** | RLS enabled across all tables + `trg_profiles_guard` + `trg_bookings_guard`. |

---

## 3. Defects Fixed & Remaining QA Gap

- **All local code & SQL defects identified in E1–E8 were fixed and verified (`19/19` tests pass).**
- **Single remaining QA gap:** Live remote execution tests against Staging Postgres (`uygidabjpzbcmmgwnrku`), Staging Storage, and Staging Edge Function `admin-secure-ops` remain **Blocked** at the MCP DDL confirmation & Edge secret configuration gates.

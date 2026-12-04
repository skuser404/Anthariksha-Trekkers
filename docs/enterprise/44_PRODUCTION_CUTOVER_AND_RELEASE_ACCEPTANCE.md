# Production Cutover & Release Acceptance Package (E12) — Anthariksha Trekkers

**Date:** 2026-11-27  
**Production Target (`STRICTLY UNTOUCHED`):** `nyeuhreixmpajemmhhwb` (`https://nyeuhreixmpajemmhhwb.supabase.co`, `ap-southeast-2`, `https://anthariksha-trekkers.vercel.app`)  
**Staging Validation Reference:** `uygidabjpzbcmmgwnrku` (`ap-southeast-2`)  

> **CRITICAL RELEASE DISTINCTION:**
> - **Staging Verification Status:** Locally built/guarded & browser smoke-tested, **DB/Edge remote execution blocked at MCP/secret gates (`STAGING NOT ACCEPTED` yet)**.
> - **Production Configuration State:** **Prepared cleanly below**.
> - **Production Deployment State:** **NOT EXECUTED (`0` SQL, `0` Auth, `0` Edge, `0` Vercel/Git changes applied to Production)**.

---

## 1. Mandatory Pre-Cutover Entry Criteria (Must All Be `PASS` Before Touching Production)

1. **Staging Full Sign-Off (`uygidabjpzbcmmgwnrku`):**
   - Execute `SETUP_ALL.sql` -> `UPGRADE_PLATFORM.sql` -> `Stages 3–6` cleanly on Staging (`E5`).
   - Verify all `4` `storage.objects` policies & 5 MB MIME limits (`E6`).
   - Configure Staging secrets & deploy `admin-secure-ops` + execute all 10 live negative/positive endpoint tests (`E7`).
   - Complete live authenticated Admin UI (`E8`) & Customer Booking/Privacy/OAuth E2E tests (`E9`) + live AES-256-GCM backup decrypt/restore drill (`E11`).
2. **Statutory Legal & Content Sign-Off (`GAP-07`):**
   - Replace all `[PENDING BUSINESS CONFIRMATION]` entries in `src/config/complianceConfig.js` (legal entity, registered address, GSTIN, Grievance Officer email).
   - Unpublish or replace the short placeholder `terms_documents` rows seeded by `SETUP_ALL.sql:694-698` so `/privacy-policy`, `/terms-and-conditions`, and `/refund-policy` show counsel-approved text.
3. **Production Clinical App Isolation Verification (`nyeuhreixmpajemmhhwb`):**
   - Note that `nyeuhreixmpajemmhhwb` hosts 7 clinical tables (`attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports`) + `public.fn_attendance_audit()`.
   - Confirm full **pre-cutover Production database backup (`pg_dump` / Supabase backup snapshot)** before running Stages 3–6 on Production.
   - Verify **Stages 3–6 only** (NEVER re-run `SETUP_ALL.sql` over Production's existing live treks/tables!) execute cleanly without altering any clinical table, clinical trigger, or `public.fn_attendance_audit()`.

---

## 2. Production Cutover Sequence (When Explicitly Authorized)

| Step | Action on Production (`nyeuhreixmpajemmhhwb` / Vercel) | Owner Approval Gate | Verification Check |
|---:|---|---|---|
| **1** | Verify Production identity & `.env` / Vercel Production env vars (`VITE_APP_ENV=production`, `VITE_SUPABASE_URL=https://nyeuhreixmpajemmhhwb.supabase.co`, `VITE_EXPECTED_SUPABASE_REF=nyeuhreixmpajemmhhwb`, Production publishable key only). | Release Owner | Confirm `npm run build:production` passes `envGuard.mjs` (`0` `.map`, `0` staging refs). |
| **2** | Capture full pre-cutover Production SQL dump / backup snapshot. | DB / Infra Owner | Verify dump checksum and zero clinical corruption. |
| **3** | Apply additive migrations **one by one** on `nyeuhreixmpajemmhhwb`: `Stage 3` -> `Stage 4` -> `Stage 5` -> `Stage 6` *(do NOT run `SETUP_ALL.sql` on existing Production)*. | DB Owner Sign-Off | Verify `admin_role_assignments` seeded active Production super admin (`<OWNER_ADMIN_EMAIL>` or designated owner account), zero clinical object diffs (`pg_proc`/`pg_tables`), and `get_advisors(security)` cleanly checked. |
| **4** | Verify `storage.buckets` (`5 MB`, `jpeg/png/webp`) & `storage.objects` role-scoped policies on `nyeuhreixmpajemmhhwb`. | Security Owner | Confirm public image reads & `super_admin`/`content_admin` write restriction. |
| **5** | Configure Production-only Edge secrets (`SMTP_SECRET`, `BACKUP_ENCRYPTION_KEY`, `APPROVED_SMTP_HOSTS`) & harden `handler.ts` CORS `Access-Control-Allow-Origin` to `https://anthariksha-trekkers.vercel.app`, then deploy `admin-secure-ops` (`verify_jwt = true`) to `nyeuhreixmpajemmhhwb`. | Security / Infra Owner | Test live `health`, unauthorized `403`, `aal2` step-up, and live transactional test mail delivery. |
| **6** | Configure Production Supabase Auth (`https://anthariksha-trekkers.vercel.app`, Redirect URLs `/login`, Google OAuth client credentials with `https://nyeuhreixmpajemmhhwb.supabase.co/auth/v1/callback`, enable **HaveIBeenPwned** Leaked Password Protection, enroll TOTP MFA on Production admin account). | Security / Auth Owner | Confirm Google login, email reset, and Admin MFA `aal2` sign-in. |
| **7** | Commit & push reviewed repo changes to GitHub (`skuser404/Anthariksha-Trekkers.git`) and deploy Production frontend via Vercel. | Release Owner | Run post-deploy smoke suite (`/` load, `/destinations`, `/pricing`, `/login`, `/control-room` MFA login, cookie/map consent gate, zero `404`/`500` console errors). |

---

## 3. Rollback & Incident Response Triggers

- **Frontend / Vercel Defect:** Instant Vercel rollback to previous verified Production deployment (`<= 1 min`).
- **CMS / Theme / Visual Page Publish Issue:** Roll back immediately via `restore_content_revision(revision_id)` after `aal2` Step-Up confirmation (`< 2 min`).
- **Migration / Schema Regression:** Because Stages 3–6 are strictly additive, forward-fix corrective DDL or restore pre-cutover Production snapshot captured in Step 2 (never `DROP TABLE` on live data without explicit outage approval).
- **Suspected Admin Session / Key Compromise:** Run `Emergency Revoke Other Sessions`, deactivate user in `admin_role_assignments`, suspend in `profiles.account_status`, and rotate Production `SMTP_SECRET` / `BACKUP_ENCRYPTION_KEY` / OAuth client secret immediately.

# 190 — Final Release Handover (Phase 14)

- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`skuser404/Anthariksha-Trekkers`)
- **Release Branch:** `release/anthariksha-dec-2026` (base `a6c046f` → Phase 14 commit recorded in git log)
- **Protected Targets (UNTOUCHED):** `main` | `https://antharikshatrekkers.com/` | `D:\AT\anthariksha-seo-phase2` | `D:\AT\anthariksha-seo-sprint-a`
- **Release Decision:** **`HOLD (NO-GO)` for Production** pending external owner actions below.

## 1. Implemented Locally (Verified)
- Real-time honest health monitor (`src/lib/systemHealth.js`) distinguishing `operational`, `degraded`, `unavailable`, and `not_verified` (zero fake greens for static HTTP 200; canonical `/experiences/kudremukh` trek route verified against `dist/sitemap.xml`).
- Deduplicated, PII-redacted operational alerts helper (`src/lib/adminAlerts.js`) reusing existing Step 68 `staff_notifications`.
- Enhanced Admin Overview (`src/admin/Dashboard.jsx`) with 5 live clickable KPI cards, *Live System Health* strip, *Operational Alerts* panel (with `Mark all read`), and *Recent Group Photos* metadata panel.
- Enhanced Cloud & Database Health (`src/admin/modules/CloudAndBackupView.jsx`) with *End-to-End Service Health Matrix*.
- Multi-service external health probe CLI (`scripts/health_probe.mjs`) with `--supabase-url`, `--trek-path`, `--check-headers`, `--strict`, `--json`, and exit codes `0` / `1` / `2`.
- Continuity & redacted logging tightening in `src/lib/bookingService.js` (`logWarn`) and `src/modules/reviews/ReviewPage.jsx` (`logError` + `sanitizeUserErrorMessage` + correlation IDs).
- Local Staging SQL package `116_OPERATIONAL_ALERTS_AND_HEALTH.sql` + `116V` + `ROLLBACKS/116R` (7-marker Prod abort gate; zero duplicate tables).
- Test suite `scripts/test_phase14_ops_monitoring_continuity.mjs` (`7/7 PASS`); full `quality:gate` **`66/66 PASS`**, `backup_verify_local.mjs` **`5/5 PASS`**, Production & Staging builds `0`, `git diff --check` `0`.

## 2. Operational in Staging
- Previous commit `a6c046f` Vercel Preview deployed `● Ready` (`https://anthariksha-trekkers-ga2hv4z3m-g-sunil-kumars-projects.vercel.app`) with Vercel Deployment Protection active.
- Phase 14 commit Preview status will be confirmed immediately after push.
- **Pending inside hosted Staging (`uygidabjpzbcmmgwnrku`):** SQL migrations `102A → 116`, Edge Function redeploys, Auth Redirect URLs, and live authenticated E2E testing.

## 3. Verified in Production (`nyeuhreixmpajemmhhwb`)
- **Zero Production code, database, DNS, Auth, or Vercel changes were performed.** Existing live `main` deployment remains untouched.

## 4. Owner Actions Required
1. Sign in to Supabase plugin (or use Supabase SQL Editor) on Staging `uygidabjpzbcmmgwnrku` to verify/execute `102A → 116` + `*V` checks + `P11_DATABASE_CLEANUP_AUDIT_READ_ONLY.sql`.
2. Add Staging Auth Redirect URLs (`/login`, `/control-room`, staging domain, `https://*.vercel.app/login`).
3. Enroll MFA/AAL2 on all admin accounts (`SEC-O1`).
4. Deploy Edge Functions (`admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`).
5. Run live Staging E2E (review 0–5 photos + reject 6th + approve; group photo batch link + publish; booking enquiry; backup export + isolated restore drill).
6. Schedule isolated SemVer-major branch `chore/deps-vite8-rr7` for `react-router-dom@7` and `vite@8`.
7. Configure automated external uptime check invoking `scripts/health_probe.mjs --strict --json`.

## 5. External Credentials Required (Never Commit to Git)
- Supabase Dashboard / CLI token (`uygidabjpzbcmmgwnrku` & `nyeuhreixmpajemmhhwb`)
- `BACKUP_ENCRYPTION_KEY`, `SMTP_SECRET`, `APPROVED_SMTP_HOSTS`, `ALLOWED_ORIGINS`
- Optional when enabling online payments/WhatsApp: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_DISPATCH_TOKEN`
- Vercel Project Admin & GitHub Branch Protection Admin access

## 6. Approvals Needed Before Go-Live
- [ ] Staging SQL `102A → 116` execution & `*V` PASS sign-off
- [ ] Staging live authenticated E2E sign-off (reviews, group photos, bookings, admin alerts)
- [ ] MFA (`SEC-O1`) enrollment confirmation
- [ ] Production backup/PITR timestamp recorded & isolated restore drill verified
- [ ] Explicit owner approval for Production SQL (`ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` + `01V`) and PR merge `release/anthariksha-dec-2026 → main`

## 7. Controlled Deployment Steps (When Approved)
1. Confirm GitHub Actions CI green on release PR & Vercel Preview `● Ready`.
2. Record Production PITR / backup snapshot timestamp and run `00_PROD_REVIEW_PREFLIGHT.sql` + `00S_PROD_PRE_ROLLOUT_SNAPSHOT.sql`.
3. Execute reviewed Production SQL (`01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql`) and immediately run `01V_PROD_REVIEW_READINESS_VERIFICATION.sql`.
4. Deploy Edge Functions targeting `nyeuhreixmpajemmhhwb` with verified Production secrets.
5. Merge approved PR into `main` (Vercel auto-deploys Production using Production env vars only).
6. Run post-deploy `scripts/health_probe.mjs --base https://antharikshatrekkers.com --supabase-url https://nyeuhreixmpajemmhhwb.supabase.co --check-headers --strict --json`.

## 8. Rollback Steps
- **Frontend:** Vercel Dashboard → Deployments → select previous known-good `main` deployment → **Instant Rollback** (no code rewrite).
- **Database (Staging):** Run matching rollback script in `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/` (e.g., `116R`, `115R`).
- **Database (Production):** Run `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/ROLLBACKS/01R_PROD_REVIEW_SUBMISSION_ROLLBACK.sql` or restore from recorded PITR snapshot into an isolated project first (see `188_BACKUP_AND_RECOVERY_RUNBOOK.md`).

## 9. Monitoring Instructions
See [187_LIVE_MONITORING_AND_ALERTS.md](187_LIVE_MONITORING_AND_ALERTS.md) and [189_ADMIN_OPERATIONAL_HANDBOOK.md](189_ADMIN_OPERATIONAL_HANDBOOK.md). Check Admin Overview *Live System Health* strip daily and wire an external cron/Action running `scripts/health_probe.mjs`.

## 10. Emergency Recovery Instructions
Follow Section 5 of [188_BACKUP_AND_RECOVERY_RUNBOOK.md](188_BACKUP_AND_RECOVERY_RUNBOOK.md): declare incident in SOC, preserve evidence/correlation IDs, verify backup SHA-256, restore into an **isolated** project first, verify RLS + row counts, run `--strict` health probe, and obtain owner approval before DNS/env cutover.

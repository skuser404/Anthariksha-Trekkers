# 186 — Production Launch Readiness (Phase 14)

- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`skuser404/Anthariksha-Trekkers`)
- **Release Branch:** `release/anthariksha-dec-2026` (base commit `a6c046f`, Phase 14 changes pending commit)
- **Production Domain:** `https://antharikshatrekkers.com/` (**UNTOUCHED — HOLD / NO-GO**)
- **Staging Supabase:** `uygidabjpzbcmmgwnrku` | **Production Supabase:** `nyeuhreixmpajemmhhwb` (shared database with 7 unrelated clinical rotation tables)
- **Vercel Project:** `g-sunil-kumars-projects/anthariksha-trekkers` (`prj_9QgtkbZ7Un7AuoJbljFtAJf5oLvX`)
- **Date:** 2026-12-25

## 1. Launch Decision
**Status: `HOLD (NO-GO)` for Production promotion.**  
All locally implementable engineering, monitoring, alerting, continuity logging, build isolation, and security-gate work is complete and verified. Production promotion remains gated on external hosted-account actions, Staging live E2E acceptance, MFA enrollment (`SEC-O1`), Edge Function redeploys, and explicit owner approval.

## 2. Launch Blocker Matrix (Completed Locally vs. External Owner Actions)

| Area | Implemented Locally | Operational in Staging | Verified in Production | Remaining External / Owner Action |
|---|---|---|---|---|
| **Staging Supabase Configuration** | Env guard (`scripts/envGuard.mjs`) blocks staging targeting prod; `build:staging` verified | Pending hosted verification | N/A | Confirm Vercel Preview env vars point exclusively to `uygidabjpzbcmmgwnrku` |
| **Auth Redirects & Google OAuth** | `/login` PKCE callback & `authCallbackUrl()` verified; retries `/auth/v1/settings` 3× | **Blocked** (`localhost:5173/?code=...` observed when dev server stopped / allowlist missed `/login`) | Not verified | Add `http://localhost:5173/login`, `http://localhost:5173/control-room`, `https://staging.antharikshatrekkers.com/login`, `https://*.vercel.app/login` in Supabase Auth URL Configuration for `uygidabjpzbcmmgwnrku` |
| **Database Migrations (`102A → 116`)** | `277` Staging SQL files validated (`validate:sql` PASS); Step `115` & `116` (+ `115V`/`116V`/`115R`/`116R`) carry 7-marker Prod abort gate | **Pending owner execution** | Not executed (Prod has separate `REVIEW_ROLLOUT/01` package) | Sign in to Supabase plugin or execute `102A → 116` sequentially in Staging SQL Editor with matching `*V` verifications; run `P11_DATABASE_CLEANUP_AUDIT_READ_ONLY.sql` |
| **Edge Functions (`3` functions)** | `admin-secure-ops`, `payment-gateway`, `whatsapp-messaging` tested locally (`test_iam`, `test_payment_gateway`, `test_whatsapp_messaging`, `backup_verify_local`) | **Not yet redeployed** | Not verified | Deploy updated Edge Functions via `supabase functions deploy` after setting required secrets (`BACKUP_ENCRYPTION_KEY`, `SMTP_SECRET`, optional Razorpay/WhatsApp keys, `APPROVED_SMTP_HOSTS`, `ALLOWED_ORIGINS`) |
| **Admin MFA (`SEC-O1`)** | Step-Up Auth / AAL2 enforcement wired in admin RPCs & Edge handlers | Pending enrollment | Pending enrollment | Enroll TOTP/MFA (AAL2) for all owner/admin accounts before Production unlock |
| **Vercel Environment & Headers** | `vercel.json` CSP/HSTS/XFO/no-store/noindex verified; Preview Deployment Protection kept ON | Previous Preview `a6c046f` Ready | Live `main` untouched | Never disable Deployment Protection; confirm Production env vars reference `nyeuhreixmpajemmhhwb` only when ready to promote |
| **GitHub Actions CI/CD** | `.github/workflows/ci.yml` runs concurrency guard, conflict check, Staging build, `quality:gate`, Prod build isolation check | `a6c046f` push & PR green | N/A | Protect `main` branch ruleset requiring CI green + manual PR review |
| **Dependency Vulnerabilities** | `npm audit --omit=dev`: `total=2` (`moderate=1`, `high=1`, `critical=0`); all deps: `total=4` (`moderate=2`, `high=1` `react-router`, `critical=1` `vite`) | Documented | Documented | Evaluate SemVer-major upgrade (`react-router-dom@7`, `vite@8`) on isolated branch `chore/deps-vite8-rr7` — never force-upgrade on release branch |
| **Backup & Recovery** | HKDF-SHA256 + AES-256-GCM v2 drill passed (`5/5`); Step-Up SHA-256 export UI active | Live restore proof `false` | Live PITR/backup timestamp not verified | Verify Supabase backup/PITR tier, execute an isolated non-prod restore drill, record timestamp |
| **Real-Time Monitoring & Alerts** | `src/lib/systemHealth.js`, `src/lib/adminAlerts.js`, `scripts/health_probe.mjs`, Admin Overview Health Strip & Operational Alerts live locally | Pending Staging deployment & Step `116` | Not deployed | Configure external scheduled uptime runner (see `187_LIVE_MONITORING_AND_ALERTS.md`) |

## 3. Observed Local Verification Baseline
- `node scripts/backup_verify_local.mjs`: **PASS (`5/5`)**
- `SITEMAP_OFFLINE=1 npm.cmd run build` (production mode): **PASS (`0`)**
- `npm.cmd run build:staging`: **PASS (`0`, `217` sitemap URLs in `dist/sitemap.xml`)**
- `git diff --check`: **PASS (`0`)**
- `node scripts/audit_platform_health.mjs`: `codeFilesScanned=348`, `dangerousSinks=0`, `legacyVercelRefs=0`, `bareNoreferrer=0`, `publicFileCount=266` (`171.67 MB`), `stagingSqlTotal=277`, `prodSqlTotal=29` (`17` forward with `BEGIN;`/`COMMIT;`), `claudeSkillsPreserved=9`
- `npm.cmd run quality:gate`: **PASS (`66/66`, `fail=0`, `skip=0`)**

## 4. Production Isolation & Shared-Database Safeguards
- Production Supabase (`nyeuhreixmpajemmhhwb`) is shared with another application containing 7 marker tables (`attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports`).
- Every Staging SQL migration (`102A → 116`) aborts immediately with zero changes if any marker table exists.
- Production rollout packages live strictly under `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/` and must be executed only after owner review, fresh preflight snapshot, and recorded backup timestamp.

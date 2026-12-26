# 184 — CI/CD Pipeline Acceptance Report

- **Repository:** `skuser404/Anthariksha-Trekkers`
- **Branch:** `release/anthariksha-dec-2026`
- **Workflow File:** `.github/workflows/ci.yml`
- **Hosting Config:** `vercel.json` + `scripts/build.mjs` + `scripts/envGuard.mjs`
- **Date:** 2026-12-25

## 1. GitHub Actions (`.github/workflows/ci.yml`) Improvements
- **Triggers:** `pull_request` & `push` on `[main, 'release/**']` plus `workflow_dispatch`.
- **Permissions:** Least privilege (`contents: read`).
- **Concurrency:** Added `group: ${{ github.workflow }}-${{ github.ref }}` with `cancel-in-progress: true` to stop superseded runs.
- **Dependency integrity:** `npm ci` on Node `24` with npm cache.
- **Offline SQL build:** `node scripts/build_production_sql.mjs` (generates gitignored `R00` package).
- **Conflict marker gate:** Fails build if any non-doc file contains unresolved `<<<<<<<`, `=======`, or `>>>>>>>`.
- **Staging Vite build:** `npm run build:staging` targeting synthetic staging ref `uygidabjpzbcmmgwnrku` with `SITEMAP_OFFLINE=1` (verifies `envGuard.mjs` staging isolation and 217-page prerender).
- **Unified Quality Gate:** `npm run quality:gate` — runs `scan:secrets`, `validate:sql`, `check_rpc_contracts`, `audit_platform_health`, and all 60 `scripts/test_*.mjs` suites (including `test_phase11_reviews_and_group_photos.mjs` and `test_seo_42.mjs dist`).
- **Production Vite build check:** `npm run build:production` targeting synthetic production ref `nyeuhreixmpajemmhhwb` with `SITEMAP_OFFLINE=1` (verifies `envGuard.mjs` production isolation, prerendering, and bundle integrity; **never deployed**).
- **Step Summary:** Writes commit SHA, ref, prerendered HTML count, and sitemap status to `$GITHUB_STEP_SUMMARY`.
- **Vulnerability audit:** `npm audit --audit-level=high` (`continue-on-error: true` clearly labeled until SemVer-major branch `chore/deps-vite8-rr7` lands).

## 2. Vercel Deployment Configuration
- **Production isolation:** `Production` env vars target `nyeuhreixmpajemmhhwb` only.
- **Preview isolation:** `Preview` env vars target `uygidabjpzbcmmgwnrku` only (`VITE_APP_ENV=staging`, `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`), with System Environment Variables enabled so `VERCEL_ENV=preview` activates `vite build --mode staging`.
- **Security headers (`vercel.json`):** `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `Content-Security-Policy`, and `no-store` / `noindex` / `no-referrer` on `/control-room`, `/antariksha-control-panel`, `/trek-lead`, `/lead-portal`, and `/review`.
- **Deployment safety:** `main` and Production (`https://antharikshatrekkers.com/`) remain untouched; Vercel Deployment Protection remains enabled.

## 3. Dependency Vulnerability Audit (`npm audit`)
- Current summary: `total=4` (`moderate=2`, `high=1`, `critical=1`):
  - `react-router` (`high`, `6.0.0 - 7.18.2`): fix requires SemVer-major `react-router-dom@7.18.8`.
  - `vite` (`critical`, `<=6.4.5`): fix requires SemVer-major `vite@8.4.6`.
- Intentionally **not** force-upgraded on the release branch to avoid breaking React Router v6 / Vite 5 builds without a dedicated migration branch (`chore/deps-vite8-rr7`).

## 4. Live CI & Preview Verification
- Previous baseline commit `909a947`: GitHub Actions Push `51733218108` (`success`), PR `51733226183` (`success`), Vercel Preview `anthariksha-trekkers-94zfln4ju-g-sunil-kumars-projects.vercel.app` (`● Ready`, 217 prerendered pages).
- Updated Phase 12 commit live GitHub Actions & Vercel Preview status will be reported in the final reply after push completes.

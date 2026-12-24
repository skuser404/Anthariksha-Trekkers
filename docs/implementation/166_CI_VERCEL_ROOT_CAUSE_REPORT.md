# 166 — CI/CD & Vercel Build Failure Root-Cause Report

**Date:** 2026-12-25 (IST)  
**Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`skuser404/Anthariksha-Trekkers`)  
**Branch:** `release/anthariksha-dec-2026`  
**Vercel Project:** `g-sunil-kumars-projects/anthariksha-trekkers` (Node `24.x`)  
**Local Environment:** Node `v26.15.0`, npm `11.21.3` (`.nvmrc` now pins `24` to match CI & Vercel)

---

## A. Exact Root Cause of Every Failure

### 1. Commit `38193f8` — GitHub Actions (`51673948946` / PR `51673954123`)
- **First failing step:** Step 6 — `Staging Vite build check (offline sitemap)` (`npm run build:staging`)
- **Root cause:** GitHub Actions runner had no `.env.staging` file or `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` variables. `scripts/envGuard.mjs` (`validateViteEnvironment`) failed closed as designed.
- **Exact error:** `Error: Staging environment error: missing required variables (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY). Configure .env.staging.local or .env.staging.`
- **Fix landed in `905f75e`:** Supplied synthetic non-secret offline build placeholders inside `.github/workflows/ci.yml` (`VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`, `VITE_SUPABASE_URL=https://uygidabjpzbcmmgwnrku.supabase.co`, `VITE_SUPABASE_ANON_KEY=ci-offline-build-placeholder-not-a-real-key`) without weakening `scripts/envGuard.mjs`.

### 2. Commit `905f75e` — GitHub Actions (`51674216567` / PR `51674220943`)
- **First failing step:** Step 7 — `Unified quality, security, SEO & regression gate` (`npm run quality:gate`, `62/63` passed, `1` failed)
- **Root cause:** `scripts/test_backend_steps_66_76.mjs` (lines 69 and 163) unconditionally read `ANTHARIKSHA_PRODUCTION_SQL/PRODUCTION_RECONCILIATION_R00_READ_ONLY_INVENTORY.sql`, which is intentionally excluded by `.gitignore:77` (`ANTHARIKSHA_PRODUCTION_SQL/`).
- **Exact error:** `ENOENT: no such file or directory, open '/home/runner/work/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_PRODUCTION_SQL/PRODUCTION_RECONCILIATION_R00_READ_ONLY_INVENTORY.sql'`
- **Fix landed in `82fe3fe`:** Added `fs.existsSync` guard (`hasR00`) so all 16/16 checks still run strictly locally where `R00` exists, while CI logs an explicit `SKIP` for the gitignored local-only file.

### 3. Commit `82fe3fe` — GitHub Actions (`51674567367` / PR `51674575300`) — **PASS (`success`), 1 Annotation Explained**
- **Workflow conclusion:** **`success`** on both push (`40s`, job `159734884858`) and PR (`49s`, job `159734909158`); GitGuardian (`159734891703`) and Vercel Preview Comments (`159735227685`) also `success`.
- **Exact annotation retrieved via `gh api .../check-runs/<id>/annotations`:**
  ```json
  [{"path":".github","start_line":38,"annotation_level":"failure","title":"","message":"Process completed with exit code 1.","raw_details":""}]
  ```
- **Cause of that 1 annotation:** Step 8 (`Dependency vulnerability report (non-blocking until major upgrades land)`, `npm audit --audit-level=high`, `continue-on-error: true`). Because `react-router` (`high`) and `vite` (`critical`) have no SemVer-compatible patches (requiring `react-router-dom@7.18.8` and `vite@8.4.6`), `npm audit` exits `1`. `continue-on-error: true` allows the job to succeed while surfacing the failure-level annotation honestly — **NOT suppressed**.

### 4. Commits `9c5dda3`, `38193f8`, `905f75e`, and `82fe3fe` — Vercel Preview Deployments (**ALL Failed for the Same Owner-Controlled Env Reason**)
- **First actual error (identical across all 4 deployments):**
  ```
  [build] VERCEL_ENV=preview → vite build --mode staging
  [build] failed: Staging isolation error: staging mode cannot target production Supabase project (nyeuhreixmpajemmhhwb). Check .env.staging / .env.local fallback.
  Error: [BUILD_UTILS_SPAWN_1] Command "npm run build" exited with 1
  ```
- **Exact root cause verified via `vercel env ls --project anthariksha-trekkers` (names & scopes only — zero values printed):**
  | Variable Name | Type | Scoped Environments (Git Branch) | Created |
  | --- | --- | --- | --- |
  | `VITE_APP_ENV` | Config | `Preview (review/seo-phase-2)` | 4d ago |
  | `VITE_EXPECTED_SUPABASE_REF` | Config | `Preview (review/seo-phase-2)` | 4d ago |
  | `VITE_SUPABASE_ANON_KEY` | Config | `Preview (review/seo-phase-2)` | 4d ago |
  | `VITE_SUPABASE_URL` | Config | `Preview (review/seo-phase-2)` | 4d ago |
  | `VITE_SUPABASE_URL` | Secret | `Production, Preview` | 213d ago |
  | `VITE_SUPABASE_ANON_KEY` | Secret | `Production, Preview` | 213d ago |
- **Proof:** Preview deployment `anthariksha-trekkers-6wwd1h5oo` (on `review/seo-phase-2`, 4d ago) built cleanly (`● Ready`, `24s`). Every Preview build on `release/anthariksha-dec-2026` inherits the 213-day-old `Production, Preview` secrets pointing at Production ref `nyeuhreixmpajemmhhwb`, which `scripts/envGuard.mjs` **intentionally refuses** to protect Production data.

---

## B. Affected Remote Runs & Deployments

| Commit | GitHub Push Run | GitHub PR Run | GitHub Status | Vercel Deployment ID & URL | Vercel Status |
| --- | --- | --- | --- | --- | --- |
| `38193f8` | `51673948946` (`21s`) | `51673954123` (`51s`) | `failure` (Step 6 missing env) | `dpl_GUPzF1f6opXCAi71NXRY6MjfatE5` (`...7sacvyt5c...`) | `Error` (`11s`, `C-2`) |
| `905f75e` | `51674216567` (`43s`) | `51674220943` (`39s`) | `failure` (Step 7 `R00` ENOENT) | `dpl_7XWSKvdW6C1VBqpPvnVQ9HeC6ACw` (`...nfm0rcwbo...`) | `Error` (`42s`, `C-2`) |
| `82fe3fe` | `51674567367` (`40s`) | `51674575300` (`49s`) | **`success`** (`1` non-blocking `npm audit` annotation) | `dpl_AouT6Sq357sbZ6mhU3Zanu5kDP7B` (`...k70t8ihk5...`) | `Error` (`41s`, `C-2`) |

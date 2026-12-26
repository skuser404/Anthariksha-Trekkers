# 168 — Release Pipeline Acceptance Report

**Date:** 2026-12-25 (IST)  
**Repository:** `skuser404/Anthariksha-Trekkers`  
**Release Branch:** `release/anthariksha-dec-2026`  
**Baseline Verified Remote Commit:** `82fe3fe0615ba0934e85bc021cd4e74feb1a7cfc` (plus `.nvmrc` + Reports `166–168` pushed in follow-up commit)

## Before-and-After Results

| Check | Before (`38193f8` / `905f75e`) | After (`82fe3fe` + `.nvmrc`) | Status |
| --- | --- | --- | --- |
| GitHub Actions `quality-and-security` (push) | `failure` (`51673948946`, `51674216567`) | **`success`** (`51674567367`, `40s`) | **PASS** |
| GitHub Actions `quality-and-security` (PR) | `failure` (`51673954123`, `51674220943`) | **`success`** (`51674575300`, `49s`) | **PASS** |
| GitGuardian Security Checks | — | **`success`** (`159734891703`, `0` annotations) | **PASS** |
| `npm run build` (local production mode) | — | **`exit 0`** (`217` prerendered pages + sitemap) | **PASS** |
| `VERCEL_ENV=preview npm run build` (with Staging ref) | — | **`exit 0`** (`217` prerendered pages + sitemap) | **PASS** |
| `npm ci --dry-run` (lockfile consistency) | — | **`exit 0`** (`up to date`) | **PASS** |
| `npm run quality:gate` (local) | `63/63` | **`63/63` (`0` fail, `0` skip)** | **PASS** (see command log) |
| Node.js major alignment | CI `24`, Vercel `24.x`, no `.nvmrc` | CI `24`, Vercel `24.x`, `.nvmrc` = `24` (note local machine runs `v26.15.0`) | **ALIGNED** |
| `npm audit --audit-level=high` (non-blocking Step 8) | `exit 1` (`1` annotation) | `exit 1` (`1` honest annotation; `react-router` high & `vite` critical require SemVer-major upgrades) | **KNOWN / OWNER BRANCH** |
| **Vercel Preview Deployment (`release/anthariksha-dec-2026`)** | `Error` (`7sacvyt5c`, `nfm0rcwbo`) | `Error` (`dpl_AouT6Sq357sbZ6mhU3Zanu5kDP7B` / `k70t8ihk5`, `41s`) — **same `C-2` env scope error** | **EXTERNAL BLOCKED (`C-2`)** |
| Live Preview browser E2E against deployed URL | Not run | Not run (Preview build blocked by `C-2`) | **NOT RUN** |

## Tests Passed, Failed, and Not Run
- **Passed:** `build:staging` / `build:production` / `npm run build` (prod & staging-preview), `npm ci --dry-run`, `quality:gate` (`63/63` local), `test_backend_steps_66_76.mjs` (`16/16` local), `scan:secrets` (`0` blocking), `scripts/e2e/e2e_routes_sweep.mjs` (`21/21` local `dist/`), live GitHub Actions push `51674567367` & PR `51674575300`.
- **Failed (External / Major-Dep):**
  - Vercel Preview build on `release/anthariksha-dec-2026` (`dpl_AouT6Sq357sbZ6mhU3Zanu5kDP7B`) — blocked solely by owner-controlled Vercel env scope (`C-2`).
  - `npm audit --audit-level=high` — non-blocking Step 8 exits `1` (known SemVer-major advisories: `vite@8.4.6`, `react-router-dom@7.18.8`).
- **Not Run:** Live deployed Vercel Preview E2E & authenticated Staging acceptance (blocked behind `C-2`, Staging SQL `102A → 114`, Edge redeploys, and MFA enrollment).

## Exact Remaining Owner Actions (Required to Turn Vercel Preview Green)
1. Open **Vercel Dashboard → `g-sunil-kumars-projects/anthariksha-trekkers` → Settings → Environment Variables**.
2. Edit the two **213-day-old Secret rows** (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`): **uncheck `Preview`** (keep **`Production`** checked).
3. Edit the four **4-day-old Config rows** (`VITE_APP_ENV`, `VITE_EXPECTED_SUPABASE_REF`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`): change branch scope from `Preview (review/seo-phase-2)` to **`Preview` (All Branches)**.
4. Trigger **Redeploy** on the latest `release/anthariksha-dec-2026` commit — `npm run build` will now compile cleanly (`PREVIEW_WITH_STAGING_REF_EXIT=0` already proven locally).
5. Run `node scripts/e2e/e2e_routes_sweep.mjs --base-url=https://<new-preview-url>.vercel.app`.
6. Complete Staging PITR, MFA enrollment (`SEC-O1`), Staging SQL `102A → 114`, Edge Function redeploys, and owner decisions (`Kathmandu vs Kyatanamakki`, `chore/deps-vite8-rr7`, `owner_inputs.csv`) before any Production release.

## Honest Acceptance Status
- **GitHub Actions CI (`quality-and-security`):** **GREEN (`success`)** (with 1 transparent non-blocking `npm audit` annotation).
- **Local `npm run build` (Prod & Staging Preview):** **PASS (`exit 0`)**.
- **Vercel Preview (`release/anthariksha-dec-2026`):** **BLOCKED (`C-2` owner env scoping)**.
- **Production Readiness:** **NO-GO / HOLD** (pending `C-2` + Staging acceptance + owner approval).
- **100% Completion Claimed?** **NO** — Vercel Preview deployment and live Preview URL E2E remain unverified until the owner completes `C-2`.

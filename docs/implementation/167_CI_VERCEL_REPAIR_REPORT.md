# 167 — CI/CD & Vercel Repair Report

**Date:** 2026-12-25 (IST)  
**Branch:** `release/anthariksha-dec-2026`  
**Rule Followed:** Zero tests, security checks, or environment isolation guards weakened or suppressed. Zero hosted Vercel/Supabase settings altered without owner approval.

## Files Changed & Why

| File | Commit | Repair Summary |
| --- | --- | --- |
| `.github/workflows/ci.yml` | `905f75e` | Supplied synthetic non-secret offline build placeholders for `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` / `VITE_EXPECTED_SUPABASE_REF` (`uygidabjpzbcmmgwnrku`) in Step 6 so CI executes `build:staging` and `quality:gate` (`test_seo_42.mjs dist`) on clean GitHub runners without weakening `scripts/envGuard.mjs` or adding real secrets. Kept `npm audit --audit-level=high` (`continue-on-error: true`) visible. |
| `scripts/test_backend_steps_66_76.mjs` | `82fe3fe` | Guarded references to gitignored local-only `ANTHARIKSHA_PRODUCTION_SQL/PRODUCTION_RECONCILIATION_R00_READ_ONLY_INVENTORY.sql` with `fs.existsSync(path.join(ROOT, R00_REL))`. All `16/16` checks still execute locally where `R00` exists; CI logs an explicit `SKIP` instead of crashing with `ENOENT`. |
| `.nvmrc` | Pending commit (this pass) | Pinned Node.js major `24` to match GitHub Actions (`node-version: '24'`) and Vercel (`24.x`). |
| `docs/implementation/166_CI_VERCEL_ROOT_CAUSE_REPORT.md` | Pending commit (this pass) | Complete root-cause evidence for `38193f8`, `905f75e`, `82fe3fe`, check-run annotations, and Vercel deployment IDs. |
| `docs/implementation/167_CI_VERCEL_REPAIR_REPORT.md` | Pending commit (this pass) | This repair summary and exact local reproduction matrix. |
| `docs/implementation/168_RELEASE_PIPELINE_ACCEPTANCE.md` | Pending commit (this pass) | Before/after results, remaining owner actions, and honest acceptance verdict. |

## Local Reproduction & Exact Exit Codes

| Command | Exit Code | Key Output |
| --- | --- | --- |
| `git diff --check` | `0` | Clean whitespace/EOF check |
| `npm.cmd ci --dry-run` | `0` | `up to date in 5s` (lockfile consistent with `package.json`) |
| `SITEMAP_OFFLINE=1 npm.cmd run build` (local prod mode) | `0` | `vite build --mode production`, `32.35s`, `index-D09KYKAv.js 639.70 kB`, `217` prerendered pages & sitemap |
| `VERCEL_ENV=preview` + `VITE_SUPABASE_URL=https://nyeuhreixmpajemmhhwb.supabase.co` + `npm.cmd run build` | `1` | Reproduced live Vercel failure verbatim: `Staging isolation error: staging mode cannot target production Supabase project (nyeuhreixmpajemmhhwb).` |
| `VERCEL_ENV=preview` + `VITE_APP_ENV=staging` + `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku` + `npm.cmd run build` | `0` | `vite build --mode staging`, `25.20s`, `index-CokwUCY2.js 639.67 kB`, `217` prerendered pages & sitemap — proves Vercel Preview builds cleanly as soon as `C-2` is corrected |
| `node scripts/test_backend_steps_66_76.mjs` (local with `R00`) | `0` | `16 passed, 0 failed` |

## What Was Deliberately NOT Changed
- **`scripts/envGuard.mjs`** — untouched; refusing Production ref inside Preview is working as designed to protect live data.
- **`.github/workflows/ci.yml` `npm audit --audit-level=high`** — untouched; kept visible (source of the 1 non-blocking annotation on `82fe3fe`) until the isolated `chore/deps-vite8-rr7` major-upgrade branch lands.
- **Hosted Vercel Environment Variables (`C-2`)** — untouched; requires explicit owner action in Vercel Dashboard.
- **Production (`nyeuhreixmpajemmhhwb`) & Staging (`uygidabjpzbcmmgwnrku`) hosted databases** — untouched.

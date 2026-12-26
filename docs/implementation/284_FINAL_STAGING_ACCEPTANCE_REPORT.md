# 284 — Final Staging Acceptance Report

- **Date / Time (IST):** 2026-12-26 12:46 IST
- **Target Staging Supabase:** `uygidabjpzbcmmgwnrku` (PG `17.12.0.002`, linked locally)
- **Local Staging Release Candidate Status:** **PASS (READY TO PUSH & DEPLOY)**
- **Live Hosted Staging Preview Status:** **`BLOCKED / NOT TESTED`** *(awaiting owner SQL execution, GitHub push, and Vercel Preview deployment)*

## 1. Local Readiness Confirmed
- Reproducible `build:staging` with `envGuard.mjs` isolating Staging vs Production refs.
- `vite@6.4.6` + `react-router-dom@7.18.8` + `esbuild@0.25.12` = **`0` advisories** (`72/72` `quality:gate`).
- Hardened Staging SQL package (`docs/owner-execution-package/`): `01` (save grids!), `117`, `118`, `81`, `83`, `113AV`, `02`, `04`, `114`+`114V` (`id OR slug`), optional `119`+`119V` (7-marker guarded), optional `120`+`120V`, `05` (full 6-table + `offer_price` + trigger verification).
- Complete manual/automated acceptance suite prepared in [258_STAGING_ACCEPTANCE_TEST_PLAN.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/258_STAGING_ACCEPTANCE_TEST_PLAN.md).

## 2. Live Staging Acceptance Items Still Pending Owner Execution
1. Run Staging SQL (`uygidabjpzbcmmgwnrku` ONLY) and confirm `05_POST_EXECUTION_VERIFICATION.sql` returns `ok = true` on all rows.
2. Push `release/anthariksha-dec-2026` via [GITHUB_COMMANDS.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/owner-execution-package/GITHUB_COMMANDS.md) and confirm GitHub Actions green + Vercel Preview uses Node `20.x`/`22.x` and `uygidabjpzbcmmgwnrku`.
3. Configure Staging Auth Redirect URLs for Preview domain + `http://localhost:5173`.
4. Optionally deploy `admin-secure-ops` Edge Function to Staging only (`--project-ref uygidabjpzbcmmgwnrku`).
5. Execute Report 258 checklist (`C-01..C-12`, `A-01..A-08`, `S-01..S-09`, `P-01..P-07`) including direct Skandagiri RPC bypass probe (`22023`), Google OAuth return, mobile check, and Lighthouse `/` LCP.

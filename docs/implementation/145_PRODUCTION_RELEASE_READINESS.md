# 145 — Production Release Readiness & GO/NO-GO Decision

**Date:** 2026-12-25 (IST)  
**Production URL:** `https://antharikshatrekkers.com/`  
**Production Supabase Reference:** `nyeuhreixmpajemmhhwb` (shared database — untouched)  
**Production Changes Performed:** **NONE**

## GO / NO-GO Decision: **NO-GO (HOLD — Pending Staging & Owner Gates)**

While the **local codebase and GitHub release branch** are verified ready for Preview/Staging integration (`build:staging`, `build:production`, `quality:gate` `63/63`, `scan:secrets` `0` blocking, `e2e_routes_sweep` `21/21`, PGlite `112–114` green), Production cutover MUST remain blocked until every gate below turns green:

| # | Production Gate | Status | Owner / Action |
| --- | --- | --- | --- |
| 1 | Vercel Preview env rescoping (`C-2`) & green Preview build for `release/anthariksha-dec-2026` | **NO-GO (BLOCKED)** | Owner updates Vercel env scopes |
| 2 | Staging PITR backup + sequential execution & verification of SQL `102A → 114` on `uygidabjpzbcmmgwnrku` | **NO-GO (BLOCKED)** | Owner approves & executes |
| 3 | Staging Edge Function redeployment (`admin-secure-ops`, `payment-gateway`) + `operations_manager` MFA (`SEC-O1`) | **NO-GO (BLOCKED)** | Owner / DevOps |
| 4 | Live authenticated Staging E2E acceptance (auth, booking, Skandagiri block, review approval, payment webhook, `ops-evidence`) | **NO-GO (BLOCKED)** | Run after Gates 1–3 |
| 5 | Owner clarification: `"Kathmandu Without Transport: ₹2,999"` vs `kyatanamakki` | **PENDING OWNER** | Confirm package or drop |
| 6 | Owner sign-off on `docs/digital-growth/templates/owner_inputs.csv` (`D-04`, `D-05`, `D-31`, legal/GST details) | **PENDING OWNER** | Supply verified facts |
| 7 | Production Supabase PITR snapshot, shared-DB migration plan, Edge Function secrets, Redirect URLs, domain/DNS/SSL verification | **NOT YET STARTED** | After Gate 4 passes |
| 8 | SemVer-major dependency upgrades (`vite@8.4.6`, `react-router-dom@7.18.8`) | **DEFERRED BRANCH** | Separate PR (`chore/deps-vite8-rr7`) |

## Explicit Production Rollback Principle
Do **not** merge `release/anthariksha-dec-2026` into `main` or execute any migration against `nyeuhreixmpajemmhhwb` until Gates 1–7 are signed off with captured evidence. Follow [ROLLBACK_RUNBOOK.md](../infrastructure/ROLLBACK_RUNBOOK.md) for any future Production deployment.

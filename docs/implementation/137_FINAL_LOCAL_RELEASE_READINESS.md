# 137 — Final Local Release Readiness

**Date:** 2026-12-25 (IST)  
**Branch:** `release/anthariksha-dec-2026`  
**Local Release Verdict:** **READY FOR GITHUB RELEASE BRANCH PUSH** (Production cutover remains **NO-GO** until external gates below pass)

## 1. Gate Summary

| Gate | Classification | Evidence |
| --- | --- | --- |
| Staging & Production Vite builds + prerender (`217` routes & sitemap) | **IMPLEMENTED AND VERIFIED** | Both exit `0` (`SITEMAP_OFFLINE=1`; `index-D09KYKAv.js 639.70 kB` / `191.74 kB` gzip) |
| Unified `quality:gate` (secret scan, SQL validate, RPC contracts, health audit, `59` test suites) | **IMPLEMENTED AND VERIFIED** | `63/63 PASS`, `0 fail`, `0 skip` |
| Permanent E2E suite (`scripts/e2e/e2e_routes_sweep.mjs`) | **IMPLEMENTED AND VERIFIED** | `21/21` routes desktop `1280×800` & mobile `375×812` (`0px` overflow) |
| PGlite PG17 & PG 17.8 WASM SQL validation (`112`, `113`, `114`) | **IMPLEMENTED AND VERIFIED** | `sim_112` `13/13`, `sim_113` `9/9`, `sim_114` `5/5`, `parse_114` `3/3` (`0` errors) |
| `production SQL` package check (`scripts/build_production_sql.mjs --check`) | **IMPLEMENTED AND VERIFIED** | `production SQL package up to date (18 files)` + `ci.yml` generates offline before gate |
| Git hygiene & secret/PII exclusion | **IMPLEMENTED AND VERIFIED** | `0` `.env`/key/profile/temp files; `scan:secrets` `0` blocking findings |
| Kathmandu Without Transport ₹2,999 ambiguity | **OWNER ACTION REQUIRED** | Package absent; `kyatanamakki`/`manali` preserved |
| SemVer-major `npm audit` items (`vite`, `esbuild`, `react-router`, `react-router-dom`) | **OWNER ACTION REQUIRED** | Dedicated upgrade branch (`vite@8.4.6`, `react-router-dom@7.18.8`) |
| Hosted Staging SQL `102A → 114` + PITR verification | **EXTERNAL BLOCKED** | Requires owner PITR confirmation + explicit SQL execution approval |
| Vercel Preview env rescoping (`C-2`) | **EXTERNAL BLOCKED** | `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` still scoped to `Production, Preview` |
| Edge Function redeploy & `operations_manager` MFA (`SEC-O1`) | **EXTERNAL BLOCKED** | Requires hosted Supabase approval & account MFA enrollment |
| Live authenticated Staging E2E | **EXTERNAL BLOCKED** | Depends on `C-2` + SQL `102A → 114` + Edge redeploy |
| Production deploy & DB cutover (`nyeuhreixmpajemmhhwb`) | **EXTERNAL BLOCKED** | Strict **NO-GO** until Staging acceptance & owner GO approval |

## 2. Exact External Execution Runbook (Owner-Gated)
1. **Staging PITR & Backup:** Confirm active Supabase PITR recovery timestamp on `uygidabjpzbcmmgwnrku` and store recovery point reference.
2. **Staging SQL Sequence (strictly `uygidabjpzbcmmgwnrku`):** Execute one at a time with immediate verification: `102A → 102V`, `104 → 104V`, `105 → 105V`, `106 → 106V`, `107 → 107V`, `108 → 108V`, `109 → 109V`, `110 → 110V`, `111 → 111V`, `112 → 112V` (after enrolling MFA on `operations_manager` Trek Lead accounts), `113 → 113V`, `114 → 114V`.
3. **Vercel Preview Env Rescoping (`C-2`):** Scope the 213-day-old Production `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` entries to **Production only**, and scope the Staging `VITE_APP_ENV=staging`, `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` entries to **Preview (all branches)** — then trigger a Preview redeploy of `release/anthariksha-dec-2026`.
4. **Edge Function Redeployment:** Deploy `admin-secure-ops` (including `SEC-O2`, `SEC-O7`, `SEC-O8`, CORS allowlist) and `payment-gateway` to Staging with `ALLOWED_ORIGINS` and `APPROVED_SMTP_HOSTS` configured.
5. **Live Preview Verification:** Run `node scripts/e2e/e2e_routes_sweep.mjs --base-url=https://<preview-url>` plus authenticated tests for Google OAuth, booking enquiry, Skandagiri refusal, review submit→approve→cross-tab public display, cancellation/refund email, and `ops-evidence` storage isolation.
6. **Production Release Gate:** Do NOT merge `release/anthariksha-dec-2026` to `main` or modify `nyeuhreixmpajemmhhwb` until Steps 1–5 pass and owner signs off `owner_inputs.csv`.

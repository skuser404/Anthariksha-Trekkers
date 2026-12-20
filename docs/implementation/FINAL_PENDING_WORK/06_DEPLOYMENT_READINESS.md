# 06 — Deployment Readiness Assessment

## Current Status Summary

| Environment | Codebase State | Database State | Verdict |
|---|---|---|---|
| **Local / Review (`main`)** | Features, review system, UI polish, and SQL package organized locally | Offline build check only | **Ready for Owner Review & Staging SQL Execution** |
| **Staging** | Deploy preview after owner pushes reviewed changes | Pending `S00`–`S02`, `65`, `63`/`69`/`71`/`73`/`75`/`77`, `54`, `78`–`83`, `90`–`97` | **Conditional — Run Staging SQL First** |
| **Production** | `https://antharikshatrekkers.com/` live on prior baseline (`2026-12-12`) | Diverged at Step `41` (`43`+ missing) | **NOT READY FOR PRODUCTION** |

---

## Mandatory Gates Before Any Staging Deployment

1. **Staging SQL Execution:** Execute Steps `65`, missing verifications (`63`, `69`, `71`, `73`, `75`, `77`), Remediation (`78`–`83`), and Campaign/Reviews (`90`–`97`) per `04_SQL_EXECUTION_ORDER.md`.
2. **Owner Admin Setup:** Configure campaign transport options, verify 19 NY27 review items before opening bookings, configure Company Statistics in Website CMS (`homepage_sections` → `company_stats`), and add Company LinkedIn in Admin Social Links if live rows override fallbacks.
3. **Interactive Staging QA:** Run live-staging browser & Playwright QA (`DEFERRED_TESTING_AND_QA_PLAN.md`) verifying `/review`, QR scan token binding, certificate issuance (trek-only gate), bookings, OAuth redirect, and responsive mobile/desktop UI.

## Mandatory Gates Before Any Production Deployment

1. **Full Production Backup:** Confirm recent backup / PITR snapshot on Production Supabase.
2. **Production SQL Reconciliation Package:** Generate, independently review, and execute the Production migration sequence bridging Step `41` through Step `97` (`docs/completion/PRODUCTION_DEPLOYMENT_READINESS_REPORT.md`).
3. **Legal Sign-Off:** Complete owner business registration details and counsel review of Terms, Privacy, and Cancellation policies before setting `approvedForPublication = true`.
4. **Vercel Environment & Headers:** Confirm `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, Google OAuth redirect URLs, and `vercel.json` headers (`noindex` on `/review`, `/login`, `/verify-certificate`, `/admin`) match the target environment.

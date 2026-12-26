# 286 — Final Owner Execution Package

- **Date / Time (IST):** 2026-12-26 12:46 IST
- **Golden Rule:** Execute Staging SQL ONLY on **`uygidabjpzbcmmgwnrku`**. Production (`nyeuhreixmpajemmhhwb`) remains locked until separate written approval.

## Exact Ordered Execution Sequence

1. **Staging SQL Prechecks (`uygidabjpzbcmmgwnrku` SQL Editor — save every output grid!):**
   - `docs/owner-execution-package/01_STAGING_PRECHECK.sql`
   - `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql`
   - `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql`
   - `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/81_ADMIN_READ_BOUNDARIES_VERIFICATION.sql`
   - `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/83_COUPON_WRITE_PATHS_VERIFICATION.sql`
   - `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/113AV_PHASE3B_FINANCE_OPS_VERIFICATION.sql` (`7/7 ok = true`)
2. **Approved Staging SQL Mutations (`uygidabjpzbcmmgwnrku` ONLY):**
   - `docs/owner-execution-package/02_CONTACT_NUMBER_UPDATE.sql`
   - `docs/owner-execution-package/04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql`
   - `114_SKANDAGIRI_COMING_SOON_AND_REVIEW_APPROVAL_FIX.sql` + `114V` *(only if `01` showed trigger missing)*
   - Optional: `119`+`119V`, `120`+`120V`
   - Verify: `docs/owner-execution-package/05_POST_EXECUTION_VERIFICATION.sql` (expect `ok = true` everywhere)
3. **Git Review, Commit & Push (Manual — NO `git add .`):**
   - Follow Stages A–E in [GITHUB_COMMANDS.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/owner-execution-package/GITHUB_COMMANDS.md) (`79` modified tracked + explicit untracked list; zero `.env*`, zero `dist/`).
   - *(Revert command if you wish to hold back `RR 7.18.8` / `Vite 6.4.6`: `git checkout -- package.json package-lock.json && npm ci`.)*
4. **Staging Dashboard & Deploy Checks:**
   - Confirm Vercel Preview targets `uygidabjpzbcmmgwnrku` and Node `20.x`/`22.x`; confirm GitHub Actions green.
   - Add Preview domain + `http://localhost:5173` to Staging Supabase Auth Redirect URLs.
   - Optionally deploy `admin-secure-ops` to Staging only:
     `npx supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku`
5. **Live Staging QA:** Execute [258_STAGING_ACCEPTANCE_TEST_PLAN.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/258_STAGING_ACCEPTANCE_TEST_PLAN.md).
6. **Production Package (Strictly Later — Separate Approval):** [docs/production-execution-package/README_PRODUCTION_EXECUTION.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/production-execution-package/README_PRODUCTION_EXECUTION.md).

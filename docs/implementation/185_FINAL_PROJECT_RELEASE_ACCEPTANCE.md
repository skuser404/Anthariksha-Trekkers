# 185 — Final Project Release Acceptance (Phase 12)

- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`skuser404/Anthariksha-Trekkers`)
- **Branch:** `release/anthariksha-dec-2026`
- **Production Domain:** `https://antharikshatrekkers.com/` (**untouched**)
- **Staging Supabase:** `uygidabjpzbcmmgwnrku` | **Production Supabase:** `nyeuhreixmpajemmhhwb`
- **Date:** 2026-12-25

## 1. Local Verification Evidence
- `npm ci --dry-run`: **PASS** (`0`)
- `SITEMAP_OFFLINE=1 npm run build` (production mode): **PASS** (`0`, `217` prerendered pages & sitemap URLs)
- `npm run build:staging`: **PASS** (`0`, `217` prerendered pages & sitemap URLs)
- `git diff --check`: **PASS** (`0`)
- `npm run quality:gate`: **PASS (`64/64`, `fail=0`, `skip=0`)** including `scan:secrets`, `validate:sql`, `check_rpc_contracts`, `audit_platform_health`, `test_phase11_reviews_and_group_photos.mjs`, and `test_seo_42.mjs dist`
- Headless Chromium Phase 11/12 E2E (`phase11_live_e2e.mjs` against fresh `dist/`): **PASS (`15/15`, `fail=0`)** — dynamic count, repeating `circle -> square -> square` rhythm, review lightbox, auto-scroll, hover pause/resume, manual pause, batch badges, `/about#group-photos` navigation, 6-photo reject, 5-photo accept + previews + remove, reduced motion, 7-viewport × 4-route overflow sweep (`0` overflows)
- `scripts/e2e/e2e_routes_sweep.mjs`: **PASS (`21/21`, `pageErrors=0`)**
- `scripts/e2e/responsive_acceptance.mjs --quick`: **PASS (`867/867`, `consoleErrors=0`)**

## 2. Final Acceptance Scorecard

| # | Area | Status | Notes |
|---|---|---|---|
| 1 | Customer review submission (0–5 photos, previews, progress, validation) | **PASS (local)** | Verified in unit + Chromium E2E |
| 2 | Admin review moderation (search, rating/status/trek filter, sort, modal, lightbox) | **PASS (local)** | Verified in code + regression tests |
| 3 | Review publication, realtime sync, exact trek match & dynamic counts | **PASS (local)** | No hardcoded reviews or counts |
| 4 | Premium review panel (`1 circular → 2 square → repeat` + carousel + reduced motion) | **PASS (local + E2E)** | Verified visually on desktop & 390×844 |
| 5 | Group Photos admin (batch #, search, sort, mandatory batch before publish) | **PASS (local)** | Reuses SQL `13` & `92` schema |
| 6 | Group Photos public (Homepage Recent + View More → `/about#group-photos`) | **PASS (local + E2E)** | Verified visually on desktop |
| 7 | Admin panel wiring & removal of debug logs / dummy handlers | **PASS (local)** | 0 `console.log`/`alert` hits; all modules wired |
| 8 | Database integrity & security SQL (read-only audit SQL ready) | **PASS (local)** | `P11_DATABASE_CLEANUP_AUDIT_READ_ONLY.sql` |
| 9 | GitHub Actions CI/CD workflow (`ci.yml`) | **PASS (local)** | Hardened with concurrency, prod build check, conflict gate |
| 10 | Vercel Preview isolation & security headers | **PASS (local)** | Verified env separation + `vercel.json` CSP/HSTS |
| 11 | Responsive & E2E acceptance | **PASS** | `21/21` routes, `867/867` responsive, `15/15` Phase 11/12 E2E |
| 12 | Hosted Staging live DB/Auth/Storage E2E | **BLOCKED (external)** | `supabase_mcp` unsigned; hosted SQL `102A→114` & OAuth redirects require owner |
| 13 | **Production Release Readiness (`nyeuhreixmpajemmhhwb`)** | **HOLD (NO-GO)** | Pending Staging live acceptance, MFA (`SEC-O1`), Edge Function redeploys, SemVer-major dep upgrades & owner approval |

## 3. Exact Owner Actions Required Before Production (`GO`)
1. **Sign in to Supabase plugin** (to enable live read-only checks) or run manually in Supabase SQL Editor on Staging (`uygidabjpzbcmmgwnrku`):
   - Confirm / execute pending migrations in `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/` (`102A → 114`) with matching `*V` verifications.
   - Run read-only integrity audit: `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/P11_DATABASE_CLEANUP_AUDIT_READ_ONLY.sql`.
2. **Configure Staging Auth Redirect URLs** (Supabase Dashboard → Authentication → URL Configuration for `uygidabjpzbcmmgwnrku`): add `http://localhost:5173/login`, `http://localhost:5173/control-room`, `https://staging.antharikshatrekkers.com/login`, and `https://*.vercel.app/login` (fixes the `localhost:5173/?code=...` redirect refusal when dev server is stopped or callback misses `/login`).
3. **Run live Staging smoke tests** with real Staging accounts (submit review w/ 5 photos, reject 6th, approve as MFA moderator, confirm live homepage + trek page update; upload & publish a batch-linked group photo, confirm Homepage & `/about#group-photos`).
4. **Enroll admin MFA (AAL2)** (`SEC-O1`) and deploy Edge Functions (`supabase/functions/admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`).
5. **Plan SemVer-major upgrade branch (`chore/deps-vite8-rr7`)** to upgrade `react-router-dom` v7 and `vite` v8 in isolation, then re-run full regression.
6. **Production rollout (`nyeuhreixmpajemmhhwb`):** Only after Staging acceptance passes and PITR/backup timestamp is recorded, execute reviewed `ANTHARIKSHA_PRODUCTION_SQL/REVIEW_ROLLOUT/01_PROD_REVIEW_SUBMISSION_ROLLOUT.sql` + `01V`, then approve PR merge into `main`.

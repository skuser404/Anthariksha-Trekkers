# 76 — Test Execution and Regression Report

**Date:** 2026-12-20
**Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
**Branch / HEAD:** `main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6`
**Tooling Environment:** Node `v26.15.0`, npm `11.21.3`, Git `2.56.1.windows.2`, Supabase CLI `3.7.0` (no local `psql` or Docker).

> [!IMPORTANT]
> **Simulation Disclaimer:** All database behavior tests below executed against **local PGlite (`@electric-sql/pglite` `0.6.3`, PostgreSQL `19.0` WASM)** with mocked `auth`/`storage`/`extensions` schemas and **not** against hosted Production (`PostgreSQL 17.11.0.003`, `nyeuhreixmpajemmhhwb`) or hosted Staging (`PostgreSQL 17.12.0.002`, `uygidabjpzbcmmgwnrku`). SQL syntax parsing used **`@libpg-query/parser` (PostgreSQL 17 grammar)**.

---

## 1. Exact Test Ledger (Post-Final-Edit Run)

| Command / Suite | Engine | Passed | Failed | Skipped | Exit | Key Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `scratch/pg-parser/check_all_review_sql.mjs` | `@libpg-query/parser` (PG `17`) | **13** | 0 | 0 | `0` | All Production (`00`, `00B`, `01`, `01V`, `02`, `03`, `01R`) and Staging (`103`, `103V`, `103R`, `104`, `104V`, `104R`) SQL files parsed cleanly (`01_PROD`: 101 stmts, 15 fns, 4 DO blocks; `104`: 28 stmts, 7 fns, 2 DO blocks). |
| `scratch/pg-sim/sim_8roles_76.mjs` | PGlite PG `19.0` WASM (**local sim**) | **71** | 0 | 0 | `0` | Full 8-role matrix (`anon`, Customer A, Customer B, `bookings_only` admin, `mod` `aal1`, `mod` `aal2` no publish, `super_admin` `aal1`/`aal2`, `content_admin` `aal1`/`aal2`); `00`/`00B`/`01`/`01V` (33/33 ok)/`02`/`03`/`01R`+re-run; payload guards (`null`/`[]`/`123`/`"str"`); `photo_paths` & Storage RLS (`.svg`, `../`, depth>2, cross-UID, `anon`); body lengths `1, 2, 9, 10, 600, 601, 1200, 1201`; `get_my_reviews()`; `admin_add_editorial_testimonial()`; blank-cert export filter; Staging `104` Prod-gate refusal, `104V` (10/10 ok), `104R`. |
| `npm.cmd run test:reviews` | Node script | **14** | 0 | 1 | `0` | 1 skip = embedded PGlite Step 45/46/45R simulation (`node_modules` without repo-local PGlite). |
| `npm.cmd run test:hardening` | Node script | **13** | 0 | 1 | `0` | 1 skip = embedded PGlite Step 47–49 simulation. |
| `node scripts/test_phase4_open_reviews.mjs` | Node script | **5** | 0 | 0 | `0` | Open review flow, XLSX builder, Step `98` SQL checks, UI wiring. |
| `node scripts/test_enterprise_review_system.mjs` | Node script | **6** | 0 | 0 | `0` | QR V1–V8, PDF xref parser, CSV neutralization, Step `96`/`97` security checks. |
| `npm.cmd run test:iam` | Node script | **55** | 0 | 0 | `0` | IAM permission catalogue, templates, step-up MFA, publish guard, recovery SQL. |
| `npm.cmd run test:security` | Node script | **7** | 0 | 0 | `0` | Open-redirect, lead errors, CSP/HSTS, Step `32` SQL checks. |
| `npm.cmd run test:auth` | Node script | **19** | 0 | 0 | `0` | Customer auth, OAuth callback, error wording, stacked modal scroll lock. |
| `npm.cmd run test:p0` | Node script | **33** | 0 | 0 | `0` | EnvGuard, Edge Function auth/MFA/SSRF, backup integrity, image validation, datasets. |
| `npm.cmd run build:staging` | Vite `5.4.21` | **PASS** | 0 | 0 | `0` | Built in `34.87s`; `217` static SEO pages + `217` sitemap URLs (`ReviewPage-XSr8aSjp.js`). |
| `SITEMAP_OFFLINE=1 npm.cmd run build:production` | Vite `5.4.21` | **PASS** | 0 | 0 | `0` | Built in `25.40s`; `217` static SEO pages + `217` sitemap URLs (`ReviewPage-DzaT1Gr8.js`). Offline sitemap used (no live DB fetch). |
| `npm.cmd run scan:secrets` | Node script | **PASS** | 0 | 0 | `0` | `1,264` files scanned; **0 blocking (CRITICAL/HIGH)** findings; 1 `INFO` (`supabase_publishable_key`, public by design, values never printed). |
| `git diff --check` | Git | **PASS** | 0 | 0 | `0` | Zero whitespace/conflict marker errors (LF→CRLF warning only on `src/modules/reviews/ReviewPage.jsx`). |

> [!NOTE]
> **Regression Caught & Fixed During Testing:** On the first run of `sim_8roles_76.mjs`, `01_PROD` aborted when re-run after `03_PROD` + `01R` because preflight check `(c)` required `testimonials_self_read` instead of accepting `public.get_my_reviews()`, and `01R` dropped `get_my_reviews()` unconditionally. Fixed in `01_PROD`, `01V_PROD`, and `01R_PROD`; re-ran PG `17` parser (`13/13`) and `sim_8roles_76.mjs` (`71/71`).

---

## 2. Checks Not Configured / Not Run

- **Lint (`npm run lint`):** **Not configured** in `package.json` (no `lint` script present).
- **Typecheck (`npm run typecheck`):** **Not configured** in `package.json` (JavaScript/JSX codebase; no `typecheck` script present).
- **Unrelated baseline test:** `scripts/test_ny27_static_availability.mjs` was previously documented as failing on baseline (`kalasaBridge` merge in `7819831`); not modified or weakened because it is outside Review System scope.
- **Hosted live database execution:** **Not run** by design (strictly prohibited without owner approval).
- **Live hosted Storage API multi-account isolation test (`review-photos`):** **Not run** in this pass (simulated locally in PGlite only).
- **Live browser verification of updated `AdminRouter` (`AddEditorialDialog`) & `MyTrekReviews` (`get_my_reviews()`):** **Not run** in this pass (requires deployed/running backend with `01_PROD` or Staging `104`). Prior Edge CDP verification covered Staging Step `103` `ReviewPage` availability states (`submit` enabled on live Staging, disabled with calm amber banner on mocked `PGRST202` and `submission_available: false`).

---

## 3. Repository Hygiene Check (`git status --short`)

Modified tracked files (`5`):
- `package.json`, `package-lock.json` (pre-existing owner changes preserved)
- `src/lib/reviews.js` (`get_my_reviews()` with pre-migration fallback + `adminAddEditorialTestimonial()`)
- `src/admin/editors/ReviewModerationView.jsx` (`AddEditorialDialog` → `adminAddEditorialTestimonial()`, removed unused `platformClient` import)
- `src/modules/reviews/ReviewPage.jsx` (pre-existing Step 103 availability UI preserved)

Untracked files: Staging `103`/`104` SQL + rollback/verification scripts and reports `72`–`76`.
`ANTHARIKSHA_PRODUCTION_SQL/` remains git-ignored (`.gitignore:77`).
Zero **SEO 2** files modified.

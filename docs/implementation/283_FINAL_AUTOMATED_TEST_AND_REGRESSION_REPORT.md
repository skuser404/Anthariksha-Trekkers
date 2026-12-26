# 283 — Final Automated Test and Regression Report

- **Date / Time (IST):** 2026-12-26 12:46 IST
- **Toolchain Tested:** `Node v26.15.0` · `npm 11.21.3` · `vite v6.4.6` · `react-router-dom@7.18.8` · `esbuild@0.25.12` · `@vitejs/plugin-react@4.7.0`

## 1. Exact Build & Quality-Gate Results (Current Working Tree)
| Check | Command | Result | Details |
| --- | --- | :---: | --- |
| Staging build | `npm.cmd run build:staging` | **PASS** | `2,190` modules, `217` prerendered HTML pages, `217` sitemap URLs (`1m 30s` under concurrent load; `19.01s` standalone) |
| Full Quality Gate | `npm.cmd run quality:gate` | **PASS** | **`QUALITY_GATE SUMMARY: total=72 pass=72 fail=0 skip=0`** |
| Dependency Audit (Prod) | `npm.cmd audit --omit=dev --json` | **PASS** | **`0` vulnerabilities** |
| Dependency Audit (Full) | `npm.cmd audit --json` | **PASS** | **`0` vulnerabilities** |
| Whitespace / Conflict | `git diff --check` | **PASS** | `exit 0` |
| Secret Scan | `scan:secrets` (inside gate) | **PASS** | `0` blocking (`CRITICAL`/`HIGH`) |
| SQL Validation | `validate:sql` (inside gate) | **PASS** | `0` errors |
| Edge Explore E2E | `test_explore_navigation_e2e.mjs` (inside gate) | **PASS** | Dedicated same-tab pages verified |
| Contact & Skandagiri Lock | `test_contact_and_skandagiri_lock.mjs` (inside gate) | **PASS** | Includes `esbuild`-bundled `validateLifecycleChange` test #4 |
| Gokarna NY27 Expiry | `test_trending_gokarna_campaign.mjs` (inside gate) | **PASS** | Includes new test #10 (`isGokarnaNy27Expired` IST cutoff + server override) |
| Headless Edge A11y/Perf | `audit_281_a11y_perf.mjs` | **PASS** | `8/8` route×viewport combos: `lang=en-IN`, `0px` overflow, `0` missing `alt`, `0` unnamed buttons, `0` unlabeled inputs, `CLS=0`, `hasNewPhone=true`, `hasOldPhone=false`, `hasSkandagiriLock=true` on Skandagiri |

## 2. Checks Not Configured / Skipped
- **ESLint / TypeScript (`tsc`):** Not configured in `package.json` (JavaScript JSX repository with JSDoc; **zero** fake lint/typecheck pass claimed).
- **Live Hosted E2E (Staging Auth/OAuth, Razorpay sandbox, live SMTP, live DB RLS):** **NOT TESTED** — requires owner deployment & access (tracked in `258_STAGING_ACCEPTANCE_TEST_PLAN.md`).
- **Live Production Checks:** Strictly prohibited (`nyeuhreixmpajemmhhwb` untouched).

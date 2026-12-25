# 173 — Phase 9 Responsive Test & Build Results

**Date:** 2026-12-25 (IST)  
**Branch:** `release/anthariksha-dec-2026`  
**Node / Browser:** Local Node `v26.15.0` (CI & Vercel `24.x`), Headless Google Chrome (`playwright-core`)

---

## 1. Before-and-After Responsive Acceptance Suite
Command: `node scripts/e2e/responsive_acceptance.mjs --out-dir=<scratch>`

| Run | Checks | Passed | Failed | Console / Page Errors | Key Failures |
| --- | ---: | ---: | ---: | ---: | --- |
| **Baseline (before fixes)** | `1,054` | `1,045` | `9` | `0` | `List your homestay` clipped at `320/360/375/390px` (+ DPR2); `Subscribe` clipped at `1024×768`; `/pricing` table `Book` inside scroller |
| **After Phase 9 fixes** | **`1,049`** | **`1,049`** | **`0`** | **`0`** | **None (`RESPONSIVE_EXIT=0`)** |

## 2. Full Sequential Verification Pipeline (`task-8970`, Exit `0`)

| Step | Command | Result | Exit Code |
| --- | --- | --- | ---: |
| 1 | `SITEMAP_OFFLINE=1 npm.cmd run build` | `vite build --mode production`, `217` prerendered pages + sitemap | `0` |
| 2 | `SITEMAP_OFFLINE=1 npm.cmd run build:staging` | `vite build --mode staging`, `217` prerendered pages + sitemap | `0` |
| 3 | `git diff --check` | Zero whitespace/conflict defects (CRLF warnings only) | `0` |
| 4 | `npm.cmd run quality:gate` | **`63/63 PASS` (`0 fail, 0 skip`)** | `0` |
| 5 | `node scripts/e2e/e2e_routes_sweep.mjs` | **`21/21 PASS` (`fail=0, pageErrors=0, 0px` overflow)** | `0` |
| 6 | `node scripts/e2e/responsive_acceptance.mjs` | **`1,049/1,049 PASS` (`fail=0, consoleErrors=0, CLS=0`)** | `0` |

## 3. Remote CI/CD Status (Updated After Push)
- Baseline commit `e7431fb` (prior to Phase 9 commit):
  - GitHub Actions push `51729901932`: `success`
  - GitHub Actions PR `51729906589`: `success` (1 non-blocking Step 8 `npm audit` annotation)
  - Vercel Preview `dd7mtqj4d`: `● Ready` (`23s`, `VERCEL_ENV=preview → vite build --mode staging`)
- **Phase 9 commit & remote CI/Preview verification:** see Report `174` / follow-up verification output once pushed.

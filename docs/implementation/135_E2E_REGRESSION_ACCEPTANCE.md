# 135 — Permanent E2E Regression & Acceptance Report

**Date:** 2026-12-25 (IST)  
**Permanent Script:** [`scripts/e2e/e2e_routes_sweep.mjs`](../../scripts/e2e/e2e_routes_sweep.mjs)

## 1. Prerequisites & Exact Commands

**Prerequisites:**
1. Local Chrome or Chromium (auto-detected, or pass `CHROME_PATH=/path/to/chrome`).
2. `playwright-core` installed locally or referenced via `PLAYWRIGHT_CORE_PATH=/abs/path/to/playwright-core/index.mjs`.
3. For local `dist/` testing: run `SITEMAP_OFFLINE=1 npm run build:staging` (or `build:production`). For deployed Preview testing: pass `--base-url=https://<preview-url>.vercel.app`.

**Commands:**
```powershell
# Local built dist/ (offline mode — aborts external traffic to verify safe fallback behavior)
$env:PLAYWRIGHT_CORE_PATH = '<path-to>/playwright-core/index.mjs'
node scripts/e2e/e2e_routes_sweep.mjs

# Local built dist/ (online mode)
node scripts/e2e/e2e_routes_sweep.mjs --online

# Deployed Vercel Preview URL
node scripts/e2e/e2e_routes_sweep.mjs --base-url=https://<preview-url>.vercel.app
```

## 2. Coverage Matrix (`21` Routes × Desktop `1280×800` & Mobile `375×812`)

1. Public/Discovery: `/`, `/experiences`, `/destinations`, `/explore`, `/search`, `/offers`, `/about`, `/contact`
2. Trek Detail & Business Rules:
   - `/experiences/kudremukh` (With Transport `₹` vs Without Transport `On enquiry` toggle)
   - `/experiences/skandagiri` (`Coming Soon` visible, `0` active `Book Now` buttons, disabled `Opening Soon` button)
   - `/experiences/gokarna` (zero `cliff jump` wording)
3. Campaign: `/new-year-gokarna-2027` (`9902704361` verified; zero `9187876375`)
4. Customer & Portal Routes: `/review`, `/my-bookings`, `/control-room`, `/trek-lead`
5. Legal Routes: `/privacy-policy`, `/terms-and-conditions`, `/cancellation-refund-policy`
6. Unknown / SEO Hygiene: `/experiences/does-not-exist-e2e-check` (`noindex`), `/this-route-definitely-does-not-exist-e2e` (`404` + `noindex`)
7. Global assertions: `vercel.json` rewrite parity in local static server, non-empty content, `0px`–`1px` max horizontal overflow on desktop & mobile, zero JS `pageerror`s, zero unexpected console errors, clean LinkedIn href (`https://www.linkedin.com/company/anthariksha-trekkers/`) and zero broken local `<img>` elements on `/`.

## 3. Verified Local Test Results

- `scripts/e2e/e2e_routes_sweep.mjs`: see final verified result recorded in [141_PHASE6_FINAL_COMPLETION.md](141_PHASE6_FINAL_COMPLETION.md) (`task-8514` executed with `expected404Active` browser console filter — prior run printed `21/21` routes passing with `0px` desktop/mobile overflow and only Chrome's built-in 404 resource log on the intentional 404 test route).
- `scratch/pw-qa/e2e_78_full.mjs`: `25/25` static treks, `4/4` offline unknown-trek checks, `mobileOverflow=0`, `pageErrors=0`, `unverifiedClaims=0`.
- `scratch/pw-qa/verify_seo_42_chrome.mjs`: `8/8 PASS`.
- `scratch/pw-qa/verify_n2_n3_final.mjs`: `12/12 PASS`.
- `npm.cmd run quality:gate`: **`63/63 PASS`, `0 fail`, `0 skip`**.
- **Authenticated live E2E against Staging Preview:** **EXTERNAL BLOCKED** until Vercel `C-2` Preview env rescoping and Staging SQL `102A → 114` complete.

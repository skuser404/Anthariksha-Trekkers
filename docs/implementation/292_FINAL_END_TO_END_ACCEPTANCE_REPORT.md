# 292 — Final End-to-End Acceptance Report (Local Lab)

- **Date / Time (IST):** 2026-12-26 20:52 IST
- **Disclosure:** All runtime timings and DOM checks below are **local loopback headless Edge lab measurements** against `dist/` (`vite v6.4.6`, `react-router-dom@7.18.8`, Staging mode). They are **NOT** live Vercel Preview measurements or field CrUX data.

---

## 1. Build & Quality Gate Summary

| Check | Exact Command / Result | Status |
| --- | --- | :---: |
| Mock Production Build | `npm.cmd run build:production` (synthetic `localmockprod` ref, never real Prod): `2,189` modules, `19.78s`, `217` HTML pages, `217` sitemap URLs, `index-CzZdSv1d.js` `734.33 kB` / `218.63 kB` gz, **`MOCK_PROD_EXIT=0`** | **PASS** |
| Final Staging Build (`dist/`) | `npm.cmd run build:staging`: `2,189` modules, `29.94s`, `217` prerendered SEO pages (`218` HTML files incl. shell variant), `217` sitemap URLs, `index-DW07sSqK.js` `734.40 kB` / `218.69 kB` gz, `index-BAO2co_4.css` `194.82 kB` / `32.36 kB` gz, `react-vendor-r6eFT_cR.js` `182.64 kB` / `60.22 kB` gz, **`STAGING_BUILD_EXIT=0`** | **PASS** |
| Static `dist/` Assertions | `INDEX_HAS_PHOTOCREDIT=False`, `DEST_HAS_PHOTOCREDIT=False`, `SK_HAS_1899=False`, `SK_HAS_BOOKNOW=False`, `SK_HAS_OLD_PHONE=False`, `SITEMAP_URLS=217` | **PASS** |
| Full Quality Gate | `npm.cmd run quality:gate`: **`total=72 pass=72 fail=0 skip=0`** (incl. `test_destination_explorer.mjs`, `test_seasonal_experience_engine.mjs`, `test_explore_navigation_e2e.mjs` `18.65s`, `test_contact_and_skandagiri_lock.mjs`, `test_trending_gokarna_campaign.mjs`, `scan:secrets`, `validate:sql`, `check_rpc_contracts`, `test_seo_42.mjs`, `test_sqli_and_rls.mjs`) | **PASS** |
| `npm audit` / `--omit=dev` | **`0` / `0`** vulnerabilities (`info/low/moderate/high/critical = 0`) | **PASS** |
| `git diff --check` | **`GIT_DIFF_CHECK_EXIT=0`** | **PASS** |

---

## 2. Headless Edge 12/12 Route × Viewport Acceptance Matrix (`audit_281_a11y_perf.mjs`)

| Route | VP | Overflow | `h1`/`main` | `imgs` / `missingAlt` / `broken` | `smallTaps` (<28px, excl. `sr-only`) | `CLS` | `FCP` | `LCP` | `explorerImg` / `photoCredit` | Console Err / Exc | Live Phone Note |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| `/` | `390x844` | `0 px` | `1`/`1` | `68`/`0`/`0` | **`0`** | **`0`** | *0\** | *0\** | `0` / `false` | `0` / `0` | `new=true` |
| `/` | `1440x900` | `0 px` | `1`/`1` | `68`/`0`/`0` | `0` | **`0`** | `384 ms` | `2,020 ms` | `0` / `false` | `0` / `0` | `new=true` |
| `/destinations?view=india` | `390x844` | `0 px` | `1`/`1` | `2`/`0`/`0` | **`0`** | **`0`** | `360 ms` | `1,188 ms` | `0` / `false` | `0` / `0` | `new=true` |
| `/destinations?view=india` | `1440x900` | `0 px` | `1`/`1` | `2`/`0`/`0` | `0` | **`0`** | `376 ms` | `1,188 ms` | `0` / `false` | `0` / `0` | `old=true` *(live Staging DB)* |
| `/destinations?view=international` | `390x844` | `0 px` | `1`/`1` | `2`/`0`/`0` | **`0`** | **`0`** | `452 ms` | `1,216 ms` | `0` / `false` | `0` / `0` | `new=false` |
| `/destinations?view=international` | `1440x900` | `0 px` | `1`/`1` | `2`/`0`/`0` | `0` | **`0`** | `372 ms` | `1,992 ms` | `0` / `false` | `0` / `0` | `old=true` *(live Staging DB)* |
| `/experiences/kudremukh` | `390x844` | `0 px` | `1`/`1` | `7`/`0`/`0` | **`0`** | **`0`** | `396 ms` | `1,280 ms` | `0` / `false` | `0` / `0` | `old=false` |
| `/experiences/kudremukh` | `1440x900` | `0 px` | `1`/`1` | `7`/`0`/`0` | `0` | **`0`** | `376 ms` | `1,420 ms` | `0` / `false` | `0` / `0` | `old=true` *(live Staging DB)* |
| `/experiences/skandagiri` | `390x844` | `0 px` | `1`/`1` | `4`/`0`/`0` | **`0`** | **`0`** | `368 ms` | `1,824 ms` | `0` / `false` | `0` / `0` | `lock=true`, `1899=false` |
| `/experiences/skandagiri` | `1440x900` | `0 px` | `1`/`1` | `4`/`0`/`0` | `0` | **`0`** | `372 ms` | `1,980 ms` | `0` / `false` | `0` / `0` | `lock=true`, `1899=false`, `old=true` *(live Staging DB)* |
| `/new-year-gokarna-2027` | `390x844` | `0 px` | `1`/`1` | `4`/`0`/`0` | **`0`** | **`0`** | `312 ms` | `1,200 ms` | `0` / `false` | `0` / `0` | `new=true`, `1899=false` |
| `/new-year-gokarna-2027` | `1440x900` | `0 px` | `1`/`1` | `4`/`0`/`0` | `0` | **`0`** | `380 ms` | `1,312 ms` | `0` / `false` | `0` / `0` | `new=true`, `old=true` *(live Staging DB)* |

*\*`/` `390x844` returned `0` paint entries in headless CDP — do not treat as `0 ms`; verify via Lighthouse on live Staging Preview.*
*All 12 checks also passed: `lang="en-IN"`, `unnamedBtns=0`, `unlabeledInputs=0`, `consoleErrors=[]`, `exceptions=[]`.*

---

## 3. Live Staging Acceptance Items Still Pending Owner Execution (Report `258`)
- Confirm `+91 91878 76375` replaces `+91 99027 04361` on desktop `1440x900` **after** running `02_CONTACT_NUMBER_UPDATE.sql`.
- Test direct Skandagiri booking RPC rejection (`22023`) **after** running `04` + verifying/running `114`.
- Test real Google OAuth login/logout, password reset email, customer booking persistence, review submission/moderation/public visibility, admin `aal2` MFA, and Edge Function responses on live Staging Preview.
- Run Lighthouse on `staging.antharikshatrekkers.com` + manual NVDA/VoiceOver keyboard focus-trap sweep.

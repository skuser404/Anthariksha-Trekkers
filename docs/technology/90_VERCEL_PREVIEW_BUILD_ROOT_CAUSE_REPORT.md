# 90 — Vercel Preview Build Root-Cause Report

**Date:** 2026-12-24  
**Vercel Project:** `g-sunil-kumars-projects/anthariksha-trekkers`  
**Branch:** `release/anthariksha-dec-2026`  
**Commit:** `9c5dda3` (*Add reports 86 and 87 (GitHub integration and Vercel Preview status)*)  
**Deployment ID:** `dpl_7F8XBZK2gQtxFXvsYFaYyLsJZ8iv` (`https://anthariksha-trekkers-84czjy12o-g-sunil-kumars-projects.vercel.app`)  
**Status:** `● Error` (`10s` build duration, `Preview` environment)

## 1. Exact Build Log (`vercel.cmd inspect 7F8XBZK2gQtxFXvsYFaYyLsJZ8iv --logs`)

```text
2026-12-24T05:06:35.577Z  Cloning github.com/skuser404/Anthariksha-Trekkers (Branch: release/anthariksha-dec-2026, Commit: 9c5dda3)
2026-12-24T05:06:44.558Z  Running "npm run build"
2026-12-24T05:06:44.697Z  > anthariksha-trekkers@1.0.0 build
2026-12-24T05:06:44.697Z  > node scripts/build.mjs
2026-12-24T05:06:44.871Z  [build] VERCEL_ENV=preview → vite build --mode staging
2026-12-24T05:06:44.925Z  failed to load config from /vercel/build/vite.config.js
2026-12-24T05:06:44.925Z  [build] failed: Staging isolation error: staging mode cannot target production Supabase project (nyeuhreixmpajemmhhwb). Check .env.staging / .env.local fallback.
2026-12-24T05:06:44.939Z  Error: [BUILD_UTILS_SPAWN_1] Command "npm run build" exited with 1
```

## 2. Root Cause (Deployment Configuration, NOT Application Code)

- Commit `9c5dda3` only added two Markdown files (`86_` and `87_`). It did **not** cause the build error.
- The identical error occurred on `027c8a3` (`dpl_p7yr2efjp`) and earlier Preview branches (`eu2mh48yp`, `4jx79a01r`, `71d1jt2p9`, `a2nyozdhg`, `mkfcgbroa`, `52036juwl`, `eb1z5qwic`).
- `scripts/build.mjs` + `vite.config.js` + `scripts/envGuard.mjs` worked **exactly as designed** (fail-closed staging isolation):
  - When `VERCEL_ENV=preview`, `scripts/build.mjs` runs `vite build --mode staging`.
  - The 212-day-old `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` variables in Vercel are scoped to **`Production, Preview`**, pointing to Production project `nyeuhreixmpajemmhhwb`.
  - The four Staging variables (`VITE_APP_ENV`, `VITE_EXPECTED_SUPABASE_REF`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) are scoped **only to `Preview (review/seo-phase-2)`** — which is why `dpl_3gNnyaW1iaE4mjCpyr7BUiP3cE7J` (`review/seo-phase-2`, `6wwd1h5oo`) built `● Ready`.
- **Zero Vercel settings or Production values were modified.** `envGuard.mjs` was **not** weakened.

## 3. Local Build Verification

| Build | Environment | Result | Output |
|---|---|---|---|
| `npm.cmd run build:staging` | `SITEMAP_OFFLINE=1` | **LOCALLY TESTED — PASS** | `2,167` modules, `217` prerendered pages, `217` sitemap URLs |
| `npm.cmd run build:production` | `SITEMAP_OFFLINE=1` | **LOCALLY TESTED — PASS** | `2,167` modules, `217` prerendered pages, `217` sitemap URLs |
| `npm.cmd run scan:secrets` | Generated bundle + repo | **LOCALLY TESTED — PASS** | `1,545` files, `0` blocking findings (`1` INFO publishable key) |

## 4. Owner Action Required to Unblock Vercel Preview

In **Vercel Dashboard → `anthariksha-trekkers` → Settings → Environment Variables** (do **not** alter Production values):

1. Edit the two older `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` entries currently targeting `Production, Preview` → change scope to **`Production` only**.
2. Edit the four Staging entries (`VITE_APP_ENV`, `VITE_EXPECTED_SUPABASE_REF`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) currently targeting `Preview (review/seo-phase-2)` → broaden scope to **`Preview`** (all preview branches).
3. Redeploy the `release/anthariksha-dec-2026` Preview deployment.

**Preview QA Status:** **BLOCKED** until those Vercel Preview env-var scopes are updated and the branch Preview builds `● Ready`.

# 69 — Vercel Preview Build Failure Root Cause

**Date:** 2026-12-20
**Project:** `anthariksha-trekkers`
**Branch:** `review/public-ui-security-2026-12` (commit `7819831`; local working copy is on `main` at the same baseline commit `7819831` plus uncommitted local fixes)
**Command:** `npm run build` (`node scripts/build.mjs`)
**Status:** **Root cause confirmed in Vercel environment configuration — code builds pass cleanly locally.** Vercel Dashboard update is **pending owner action** (never claim Vercel Preview is green until redeployed after updating Vercel environment variables).

## Exact Failing Log (Owner-Provided Vercel Build Log)

```text
> anthariksha-trekkers@1.0.0 build
> node scripts/build.mjs

[build] VERCEL_ENV=preview → vite build --mode staging
failed to load config from /vercel/build/vite.config.js
[build] failed: Staging isolation error: staging mode cannot target production Supabase project (nyeuhreixmpajemmhhwb). Check .env.staging / .env.local fallback.
Error: [BUILD_UTILS_SPAWN_1] Command "npm run build" exited with 1
```

## Root Cause Analysis

1. `scripts/build.mjs` calls `resolveBuildMode({ vercelEnv })` from `scripts/envGuard.mjs`.
2. On Vercel Preview deployments, `VERCEL_ENV` is `preview`, which maps to `vite build --mode staging`.
3. `scripts/envGuard.mjs` (lines 111–115) intentionally rejects any `staging` build whose `VITE_SUPABASE_URL` points to the **Production** Supabase project ref (`nyeuhreixmpajemmhhwb`).
4. In the Vercel project settings, the **Preview** environment still has `VITE_SUPABASE_URL` (and likely `VITE_SUPABASE_ANON_KEY` / `VITE_APP_ENV`) scoped to Production (`nyeuhreixmpajemmhhwb`) instead of Staging (`uygidabjpzbcmmgwnrku`).
5. **No code, import, JSX, TypeScript, dependency, prerender, sitemap, or `vercel.json` defect caused this failure.** `envGuard.mjs` functioned exactly as designed to prevent a preview deployment from talking to Production data.

## Local Reproduction & Build Verification

| Command | Mode | Exit | Result |
| --- | --- | :---: | --- |
| `$env:VERCEL_ENV='preview'; npm.cmd run build` (using local `.env.staging.local`) | `staging` | `0` | Built in `15.83s`; `217` static SEO pages; `217` sitemap URLs |
| `$env:SITEMAP_OFFLINE='1'; npm.cmd run build:production` (pre-edit baseline) | `production` | `0` | Built in `16.46s`; `217` static SEO pages; `217` sitemap URLs |
| `$env:SITEMAP_OFFLINE='1'; npm.cmd run build:production` (post-edit) | `production` | `0` | Built in `15.59s`; `217` static SEO pages; `217` sitemap URLs |
| `npm.cmd run build:staging` (post-edit, final) | `staging` | `0` | Built in `33.06s`; `217` static SEO pages; `217` sitemap URLs |

Note: No `.env*` file values were printed, modified, or committed, and `scripts/envGuard.mjs` was **not** weakened or bypassed.

## Required Owner Action in Vercel Dashboard (Exact Steps)

In **Vercel → Project Settings → Environment Variables**:

1. Keep **Production** variables scoped **strictly to `Production`** (`VITE_SUPABASE_URL` for `nyeuhreixmpajemmhhwb`, matching Production anon key, `VITE_APP_ENV=production` if set).
2. Edit or create **Preview** (and optionally **Development**) variables scoped **strictly to `Preview`** (uncheck `Production`):
   - `VITE_SUPABASE_URL` = Staging project URL (`https://uygidabjpzbcmmgwnrku.supabase.co`)
   - `VITE_SUPABASE_ANON_KEY` = Staging anon/publishable key
   - `VITE_APP_ENV` = `staging`
3. Trigger a redeploy on the Preview branch **after** pushing any approved local changes.
4. Confirm in the new Vercel log that `[build] VERCEL_ENV=preview → vite build --mode staging` completes with exit `0`, `[prerender] 217 static SEO pages`, and `[sitemap] 217 URLs`.

## Missing / Unverified External Evidence

- Direct access to the Vercel Dashboard environment variable scopes and post-fix Preview redeploy log is not available locally. Once the owner updates Preview env scopes and redeploys, re-verify the live Preview deployment status.

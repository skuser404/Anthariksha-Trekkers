# 143 — Vercel Preview Deployment Report

**Date:** 2026-12-25 (IST)  
**Vercel Project:** `g-sunil-kumars-projects/anthariksha-trekkers` (Node `24.x`, linked via GitHub repo `skuser404/Anthariksha-Trekkers`)  
**Production URL (untouched):** `https://antharikshatrekkers.com`

## 1. Read-Only Environment Audit (`vercel env ls --project anthariksha-trekkers`)
No hosted Vercel settings were modified. Read-only inspection confirmed blocker **`C-2`** is still active:

| Variable Name | Scope (`environments (git branch)`) | Issue |
| --- | --- | --- |
| `VITE_SUPABASE_URL` (created 213d ago) | `Production, Preview` | Leaks Production Supabase URL to non-`review/seo-phase-2` Preview builds |
| `VITE_SUPABASE_ANON_KEY` (created 213d ago) | `Production, Preview` | Leaks Production anon key to non-`review/seo-phase-2` Preview builds |
| `VITE_APP_ENV`, `VITE_EXPECTED_SUPABASE_REF`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (created 4d ago) | `Preview (review/seo-phase-2)` | Scoped to a single old branch — does NOT apply to `release/anthariksha-dec-2026` |

## 2. Deployment History Observed (Including Push `38193f8`)
- **Latest Preview Deployment (`38193f8`):** `https://anthariksha-trekkers-7sacvyt5c-g-sunil-kumars-projects.vercel.app` → **`● Error` (`11s`)**.
- **Exact Live Build Log (`vercel inspect ... --logs`):**
  - `[build] VERCEL_ENV=preview → vite build --mode staging`
  - `[build] failed: Staging isolation error: staging mode cannot target production Supabase project (nyeuhreixmpajemmhhwb).`
- Prior `release/anthariksha-dec-2026` / non-`seo-phase-2` Preview deployments errored identically (`84czjy12o`, `p7yr2efjp`, `eu2mh48yp`, `4jx79a01r`, `71d1jt2p9`) because `scripts/envGuard.mjs` **intentionally fails closed** when `VERCEL_ENV=preview` receives the Production Supabase project reference.

## 3. Required Owner Action to Unblock Preview (`C-2`)
1. Open Vercel Dashboard → `anthariksha-trekkers` → **Settings → Environment Variables**.
2. Edit the 213-day-old `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` rows and uncheck **Preview** (leave **Production** checked).
3. Edit the 4 newer Staging rows (`VITE_APP_ENV`, `VITE_EXPECTED_SUPABASE_REF`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) and change scope from `Preview (review/seo-phase-2)` to **Preview (All Branches)**.
4. Redeploy the latest commit on `release/anthariksha-dec-2026` as a Preview deployment.
5. Run `node scripts/e2e/e2e_routes_sweep.mjs --base-url=https://<new-preview-url>.vercel.app`.

**Preview Status:** **EXTERNAL BLOCKED (`C-2`)** — no fake/guessed Preview URL reported.

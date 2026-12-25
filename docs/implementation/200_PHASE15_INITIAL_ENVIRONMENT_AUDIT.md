# 200 — Phase 15 Initial Project & Environment Audit

- **Date:** `2026-12-25`
- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`origin`: `https://github.com/skuser404/Anthariksha-Trekkers.git`)
- **Active Branch / HEAD:** `release/anthariksha-dec-2026` @ **`4ba4fa3`**
- **Main Branch (Untouched):** `main` = `origin/main` = **`0aabbc8`**
- **Separate Worktrees (Untouched):**
  - `D:\AT\anthariksha-seo-phase2` @ `d778a8e` `[review/seo-phase-2]`
  - `D:\AT\anthariksha-seo-sprint-a` @ `d778a8e` `[review/seo-sprint-a]`
- **Dependency Branch `chore/deps-vite8-rr7`:** Does **not** exist yet (`git branch -a` confirmed).
- **Supabase CLI:** **`3.7.0`** (`C:\Users\sk903\AppData\Local\Programs\supabase\supabase.exe`), **authenticated**, linked to **`uygidabjpzbcmmgwnrku`** (link preserved, zero credentials printed or modified).

## 1. Environment Separation Verification (Zero Secret Values Printed)

| File / Mechanism | Observed Configuration | Isolation Result |
|---|---|---|
| `.env.local` | Refs: `[nyeuhreixmpajemmhhwb]` (Production) | Expected local Prod ref |
| `.env.staging.local` | Refs: `[uygidabjpzbcmmgwnrku]`, `VITE_APP_ENV=staging`, `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku` | Strictly Staging-scoped |
| `.env.production.example` | Refs: `[nyeuhreixmpajemmhhwb]`, `VITE_APP_ENV=production` | Template only |
| `.env.staging.example` | Placeholder `YOUR-STAGING-PROJECT-REF`, `VITE_APP_ENV=staging` | Template only |
| `scripts/envGuard.mjs` | Refuses `staging` build pointing at `nyeuhreixmpajemmhhwb`; refuses `production` build pointing at `uygidabjpzbcmmgwnrku`; blocks unrelated ref `flvnsahhclwqkonvmplu`; resolves Vercel `preview`/`development` → `staging` mode | **PASS** |
| `src/lib/environment.js` + `src/lib/supabase.js` | Runtime backstop (`environmentBlocked`): returns `supabase = null` instead of connecting if build mode and project ref mismatch; masks ref (`nyeu…hhwb`) | **PASS** |
| `supabase/config.toml` | `project_id = "anthariksha-trekkers"`; `admin-secure-ops` (`verify_jwt=true`); `payment-gateway` (`verify_jwt=false`); `whatsapp-messaging` (`verify_jwt=false`) | **PASS** |
| `vercel.json` | HSTS (`63072000`), `nosniff`, `DENY`, strict CSP (`connect-src 'self' https://*.supabase.co wss://*.supabase.co`), `no-store` + `noindex` on `/control-room`, `/trek-lead`, `/health.json`, `no-referrer` on `/review` & portals | **PASS** |

## 2. Repository & Working-Tree Baseline
- Pre-existing unrelated untracked reports preserved untouched: `docs/implementation/160–165`, `169–170`, `docs/implementation/evidence/`.
- Phase 15A reconciliation docs present: `196`–`199`.
- Local SQL inventory: `supabase/migrations/` (`4` Stage 3–6 files), `ANTHARIKSHA_STAGING_SQL/` (`277` files total), `ANTHARIKSHA_PRODUCTION_SQL/` (`29` files total).
- Local Edge Functions: `admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`.

## 3. Verified Non-Secret Hosted Environment Check
- **Staging (`uygidabjpzbcmmgwnrku`):** `ACTIVE_HEALTHY`, `ap-southeast-2`, PG `17.12`, `prod_marker_count=0`, `164` base tables (RLS on `164/164`).
- **Production (`nyeuhreixmpajemmhhwb`):** `ACTIVE_HEALTHY`, `ap-southeast-2`, PG `17.11`, **shared DB (`prod_marker_count=7`)**, `110` base tables (RLS on `110/110`).
- **Auth `/auth/v1/settings`:** Both Staging and Production report `email=True`, `google=True`, `disable_signup=False`, `mailer_autoconfirm=False`. *(Redirect URI allow-list is not exposed publicly and must be confirmed in Supabase Dashboard.)*

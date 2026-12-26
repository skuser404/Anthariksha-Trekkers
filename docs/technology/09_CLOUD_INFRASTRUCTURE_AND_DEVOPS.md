# 09 — Cloud Infrastructure and DevOps

**Date:** 2026-12-22 · **Hosts:** Vercel (frontend/CDN) + Supabase (DB, Auth, Storage, Realtime, Edge Functions)

## 1. Environment Separation Matrix

| Dimension | Staging | Production |
| --- | --- | --- |
| **Supabase Ref** | `uygidabjpzbcmmgwnrku` | `nyeuhreixmpajemmhhwb` (shared DB w/ 7 other-app tables) |
| **Local CLI Link** | Linked (`supabase/.temp/project-ref`) | Never linked |
| **Env Guard** | `scripts/envGuard.mjs` blocks prod target on `staging`/`preview` | Blocks staging target on `production` |
| **Domain** | Vercel preview URLs | https://antharikshatrekkers.com/ (`vercel.app` 301-redirects to canonical) |
| **Env Example Files** | `.env.staging.example` (cleaned stale `VITE_GOOGLE_AUTH_ENABLED`) | `.env.production.example` (cleaned) |

## 2. Hosting Configuration & Headers (`vercel.json`)

- **Routing:** `cleanUrls: true`, `trailingSlash: false`, permanent redirects for legacy `vercel.app`, `/refund-policy`, and campaign alias; SPA rewrites to `/app-shell` while missing `/assets/*` files return real 404s.
- **Security Headers:** HSTS (`preload`, 2 yrs), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` (`no-referrer` on `/review`), `Permissions-Policy`, COOP, CORP, CSP, `no-store` + `noindex` on `/control-room`, `/antariksha-control-panel`, `/trek-lead`, `/lead-portal`.
- **Caching:** Immutable 1 yr on `/assets/*`; 7d + SWR on `/images/*` and root `.mp4/.webm/.png/.jpg/.jpeg/.webp/.svg/.ico` media *(added)*.

## 3. CI/CD & Local Tooling State

- **GitHub Actions (`.github/workflows/ci.yml`):** Created (read-only `contents: read`): `npm ci` → `scan:secrets` → `validate:sql` → `check_rpc_contracts.mjs` → core Node suites + `test_tech_completion_fixes.mjs` → non-blocking `npm audit --audit-level=high`. **Status:** Local file ready; not yet pushed/activated on GitHub.
- **Reusable Engineering Scripts:** `scripts/check_rpc_contracts.mjs`, `scripts/audit_platform_health.mjs` *(new)*, `scripts/scan_secrets.mjs`, `scripts/envGuard.mjs`, `scripts/build.mjs`.
- **Local CLI Findings (Phase 0):** `node v26.15.0`, `npm 11.21.3`, `git 2.56.1`, `gh 2.108.0` (`skuser404`), `supabase 3.7.0`, `vercel 69.6.1` (invoke via `vercel.cmd` under PS 5.1 ExecutionPolicy). **Missing:** `deno`, `playwright`, `docker`, `python`, `rg`.

## 4. Rollback & Release Safety

- **Frontend:** Instant Vercel deployment rollback to prior build ID.
- **Edge Functions:** Redeploy prior tagged commit via `supabase functions deploy <fn> --project-ref <ref>`.
- **Database:** Paired `ROLLBACKS/*R_*.sql` scripts; never run PITR on shared Production without coordinating the co-hosted application owner.
- **Open Infra Gaps:** GitHub branch protection & required CI checks not yet activated; legacy Netlify files (`public/_headers`, `public/_redirects`) remain for cleanup after owner confirmation; `supabase/migrations/` consolidation pending.

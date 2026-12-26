# 257 — Staging Release Candidate Preparation Report

- **Date:** 2026-12-26 04:40 IST
- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Branch / Base Commit:** `release/anthariksha-dec-2026` @ `28923aa6d8218eb6f59729a9a0d4c5e5bfb398ac`
- **Target Staging Project:** `uygidabjpzbcmmgwnrku` (`ap-southeast-2`, PG `17.12.0.002`)
- **Excluded Production Project:** `nyeuhreixmpajemmhhwb` (`ap-southeast-2`, PG `17.11.0.003` — **strictly untouched**)
- **Status:** **`PREPARED — READY FOR OWNER PUSH & STAGING DEPLOY`** (zero pushes/deploys executed by agent)

---

## 1. Build & Environment Isolation Validation

| Check | Implementation / Source | Status |
| --- | --- | :---: |
| Vercel env-aware build | `scripts/build.mjs` maps `VERCEL_ENV=preview\|development` → `vite build --mode staging`; `production` → `vite build --mode production`. | **PASS** |
| Hard Supabase ref guard | `scripts/envGuard.mjs` blocks `PRODUCTION_SUPABASE_REF` (`nyeuhreixmpajemmhhwb`) in staging mode, blocks `STAGING_SUPABASE_REF` (`uygidabjpzbcmmgwnrku`) in production mode, and blocks unrelated `flvnsahhclwqkonvmplu` everywhere. | **PASS** |
| Required Staging Vercel env vars *(names only)* | `VITE_APP_ENV=staging`, `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`, `VITE_SUPABASE_URL=https://uygidabjpzbcmmgwnrku.supabase.co`, `VITE_SUPABASE_ANON_KEY=<staging anon key>`. | **OWNER VERIFY** |
| Bundle secrecy & source maps | `vite.config.js`: `sourcemap: false`, `minify: 'esbuild'`, `__ANTH_BUILD_ENV__` bakes only `{ mode, appEnv, refKind }` (no keys/refs). | **PASS** |
| Local dev network binding | `vite.config.js:31-32`: `server.host: '127.0.0.1'`, `port: 5173`, `strictPort: true`; `preview: 127.0.0.1:4173`. | **PASS** |
| Local `.env*` hygiene | Zero `.env*` files committed or untracked in Git; `scan:secrets` `0` blocking findings. | **PASS** |
| Production credential separation | Confirm Vercel Preview env vars do **NOT** inherit Production `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` (already verified visually in earlier screenshots; re-verify after push). | **OWNER VERIFY** |

---

## 2. Vercel Configuration, Security Headers, Sitemap & Prerendering

- **Security headers (`vercel.json:66-102`):** `HSTS` (`63072000; includeSubDomains; preload`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `COOP: same-origin`, `CORP: same-origin`, and strict `CSP` (`default-src 'self'`, `script-src 'self'`, `connect-src 'self' https://*.supabase.co wss://*.supabase.co`, `frame-ancestors 'none'`, `object-src 'none'`).
- **Private portal isolation (`vercel.json:125-256`):** `/antariksha-control-panel`, `/control-room`, `/trek-lead`, `/lead-portal` emit `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`, `Cache-Control: no-store`, and `Referrer-Policy: no-referrer`; customer pages emit `X-Robots-Tag: noindex, nofollow`.
- **`health.json` (`vercel.json:109-118`):** `no-store` + `noindex, nofollow`; honestly declares `"kind": "static-spa-liveness"`.
- **`robots.txt` (`dist/robots.txt`):** Allows public pages/assets, disallows only staff portals, declares single `Sitemap: https://antharikshatrekkers.com/sitemap.xml`.
- **Sitemap & prerender:** `217` canonical URLs, `217` prerendered HTML files (`dist/*.html`), `cleanUrls: true`, `trailingSlash: false`, `404.html` & `app-shell.html` both `noindex`.
- **Error handling:** Structured client logger (`src/lib/logger.js`) redacts Bearer tokens, JWTs, emails, Indian phone numbers, and sensitive object keys before logging.
- **Note on `EH-03`:** Unknown top-level routes return true HTTP `404`; single-segment unknown slugs under `/experiences/*`, `/destinations/*`, `/:state/(itineraries|destinations)/*` return `/app-shell` (HTTP `200` soft-404 with client `noindex`).
- **Note on `EH-18`:** Owner configures `http://www.antharikshatrekkers.com` → apex HTTPS redirect in Vercel Domains UI.

---

## 3. Supabase Auth, Edge Functions, Storage & Database Dependencies

| Component | Configuration | Required Staging Action |
| --- | --- | --- |
| **Auth Redirect URLs** | Allow-list Preview domain (`https://staging.antharikshatrekkers.com/**` + Vercel Preview URL if used) and `http://localhost:5173/**` | Owner configures in Staging Supabase → Authentication → URL Configuration (**never** mix Prod domain). |
| **`admin-secure-ops` Edge Fn** | `supabase/config.toml`: `verify_jwt = true`. Modified files in this release: `bookingOps.ts`, `emailTemplates.ts`, `operationsOps.ts` (+93 lines Google live scope check). | Deploy **to Staging only** (`npx supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku`) after owner approval. |
| **`payment-gateway` Edge Fn** | `verify_jwt = false` (verifies JWT internally + Razorpay HMAC webhook); **OFF by default** (`PAYMENTS_ENABLED=false`). Calls `svc_payment_prepare_order` (hardened in Step `114`). | Do NOT enable live payments on Staging; deploy only when testing Razorpay test mode. |
| **`whatsapp-messaging` Edge Fn** | `verify_jwt = false` (verifies Meta HMAC signature); **OFF by default** (`WHATSAPP_ENABLED=false`). | Leave OFF until Meta Business secrets are approved. |
| **Storage permissions** | Review photo buckets & signed booking doc URLs (`getSignedBookingDocumentUrl` 180s expiry). | Verify live Staging Storage policies during Report 258 §3 security tests. |
| **SQL execution order** | `01` (save output!) → `117`, `118`, `81`, `83`, `113AV` (all read-only) → `02` → `04` → `114`+`114V` (if trigger missing) → opt `119`+`119V` (now 7-marker guarded!) → opt `120`+`120V` → `05` (updated complete verification!). | Owner runs manually in SQL Editor for **`uygidabjpzbcmmgwnrku` ONLY**. |

---

## 4. Owner-Executable Staging Deployment & Rollback Procedure

### Deploy (Owner Executes Manually)
1. Run read-only SQL `01_STAGING_PRECHECK.sql` on `uygidabjpzbcmmgwnrku` and **export/save every result grid** as your rollback baseline.
2. Run `117`, `118`, `81`, `83`, `113AV` (confirm `7/7 ok = true`).
3. Run `02_CONTACT_NUMBER_UPDATE.sql` + `04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql` (+ `114` if trigger missing; optional `119`, `120`).
4. Run updated `05_POST_EXECUTION_VERIFICATION.sql` — confirm **`ok = true` on every row**.
5. Follow Stages A–E of [GITHUB_COMMANDS.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/owner-execution-package/GITHUB_COMMANDS.md) (explicit 121+ file list, **no `git add .`**, no force push).
6. Confirm GitHub Actions `quality-and-security` green and Vercel Preview built with `VITE_APP_ENV=staging` + `uygidabjpzbcmmgwnrku`.
7. *(Optional if testing updated Edge email templates or Google scope probe)* Deploy `admin-secure-ops` to Staging only:
   ```powershell
   npx supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku
   ```

### Rollback Procedure
- **Frontend (Vercel Preview):** Instant rollback via Vercel Dashboard → Deployments → previous Staging Preview → Promote / Redeploy (or revert commit on `release/anthariksha-dec-2026`).
- **Database Contact Update (`02`):** Restore exact prior rows from your **saved `01` output** using `03_CONTACT_NUMBER_ROLLBACK.sql` (now guarded with `9187876375` `WHERE` clauses + explicit commented templates for `seasonal_campaigns`/`trek_departures` excluding NY27).
- **Database Skandagiri Lock (`04`):** Do **not** roll back without explicit owner reopening approval + Aranya Vihaara verification; use `06_SKANDAGIRI_ROLLBACK.sql` template only then.
- **Optional Migrations (`119` / `120`):** `119R` / `120R` (now carry 7-marker abort guards; warn: destructive to custom rows/statuses).
- **Edge Function (`admin-secure-ops`):** Redeploy previous known-good commit's `supabase/functions/admin-secure-ops` to `uygidabjpzbcmmgwnrku`.

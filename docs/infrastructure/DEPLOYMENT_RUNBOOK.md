# Deployment Runbook — Anthariksha Trekkers

**Last Updated:** 25 Dec 2026 (Phase 2)  
**Platforms:** Vercel (Frontend / CDN) · Supabase (PostgreSQL 17, Auth, Storage, Edge Functions)

---

## 1. Environment Variable Scoping (Blocker `C-2`)

Before promoting Preview builds, confirm in Vercel Project Settings:
- **Production scope ONLY:** `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` pointing to Production (`nyeuhreixmpajemmhhwb`), `VITE_APP_ENV=production`.
- **Preview scope (all Preview branches):** Staging (`uygidabjpzbcmmgwnrku`), `VITE_APP_ENV=staging`.
- **CI Secrets/Vars (Blocker `C-1`):** Provide Staging `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (or run offline build guard verification explicitly) for non-offline builds.
- **Supabase Edge Function Secrets (never in `VITE_*`):** `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGINS`, `ENFORCE_SMTP_ALLOWLIST=true`, `APPROVED_SMTP_HOSTS`, `SMTP_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `PAYMENTS_ENABLED=false` (until test-mode sign-off).

---

## 2. Controlled Staging Deployment Sequence (`uygidabjpzbcmmgwnrku`)

1. **Pre-Flight Backup Gate:** Confirm Staging PITR / backup snapshot and record exact UTC timestamp. Verify `operations_manager` accounts in `public.trek_lead_profiles` have enrolled TOTP MFA (`aal2`) prior to Step `112`.
2. **Local Gate:** Confirm clean target commit and run:
   ```powershell
   $env:SITEMAP_OFFLINE='1'; npm.cmd run build:staging
   npm.cmd run quality:gate
   ```
   Require `fail=0` (zero failing checks).
3. **Database Migrations (Manual, Sequential):** Execute **one file at a time** in Supabase SQL Editor on **Staging only**, running the matching `*V` script immediately after each and stopping on any error:
   - `102A` → `102V`
   - `104` → `104V`
   - `105` → `105V`
   - `106` → `106V`
   - `107` → `107V`
   - `108` → `108V`
   - `109` → `109V`
4. **Edge Function Deployment (Staging):**
   - Deploy `admin-secure-ops` and `payment-gateway` (`ALLOWED_ORIGINS` set to Staging Preview + `https://antharikshatrekkers.com`).
   - Run `get_trek_rating_summary` probe before advancing.
5. **Remaining Migrations (Staging):**
   - `110` → `110V`
   - `111` → `111V`
   - `112` → `112V` (confirm all `7/7` checks `ok=true`).
6. **Vercel Preview Verification:** Push approved release branch, verify Preview deploy builds in `staging` mode, check:
   - `GET /health.json` returns `200`, `status: "ok"`, `Cache-Control: no-store`.
   - CSP, HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `X-Robots-Tag: noindex` on `/control-room` and `/trek-lead`.
   - Multi-role live RLS tests (anon, customer, Trek Lead A/B, ops manager `aal1`/`aal2`, admin).
   - Booking enquiry, cancellation idempotency, single-use token, and Razorpay **test-mode** webhook replay tests.

---

## 3. Production Release Prerequisites (`nyeuhreixmpajemmhhwb` — Currently `NO-GO`)

Do **not** deploy to `main` until all gates are signed off:
- [ ] Staging rollout (steps 1–6 above) green with recorded evidence.
- [ ] Owner pricing decisions (`D-31`: `Kyatanamakki`, `Manali`, `25/25` `Without Transport` fares) resolved.
- [ ] Security items `SEC-O3`–`SEC-O10` triaged and accepted (note `npm audit` `4` CVEs).
- [ ] Production backup/PITR verified; **note:** Production shares Postgres with another application — use only audited scripts in `ANTHARIKSHA_PRODUCTION_SQL/`, never `ANTHARIKSHA_STAGING_SQL/`.
- [ ] When enabling `PAYMENTS_ENABLED=true`, update `vercel.json` CSP `script-src`/`frame-src`/`connect-src` for `https://checkout.razorpay.com` and `https://api.razorpay.com`.
- [ ] Post-deploy smoke test: `GET /health.json`, `/`, `/experiences/kudremukh`, `/sitemap.xml` (`217` URLs), `/control-room` auth prompt, `/unknown-slug` (`404` / `noindex`).

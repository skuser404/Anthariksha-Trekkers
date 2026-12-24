# 25 — Infrastructure Readiness

**Date:** 2026-12-22 · **Hosts:** Vercel (SPA/CDN/TLS) + Supabase (`ap-southeast-2`, PostgreSQL `17`)

## 1. Verified Hosted & Local Infrastructure State

- **Live Supabase MCP verification (`list_projects`):**
  - **Staging (`uygidabjpzbcmmgwnrku`):** `ACTIVE_HEALTHY`, PG `17.12.0.002`, dedicated Anthariksha environment, locally linked (`supabase/.temp/project-ref`).
  - **Production (`nyeuhreixmpajemmhhwb`):** `ACTIVE_HEALTHY`, PG `17.11.0.003`, **shared DB with 7 other-app tables**, never linked locally.
- **Vercel Configuration (`vercel.json` — valid JSON):**
  - HSTS (`max-age=63072000; includeSubDomains; preload`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Permissions-Policy`, COOP, CORP, CSP.
  - **`Referrer-Policy: no-referrer`** active on `/review`, and **added in this pass to `/trek-lead` and `/lead-portal` (including `/:rest(.*)`)**.
  - Immutable 1 yr caching on `/assets/*`; 7d + SWR caching on `/images/*` and root `.mp4/.webm/.png/.jpg/.jpeg/.webp/.svg/.ico` media.
  - SPA fallback excludes `/assets/*` (proven in real Chrome E2E #9: missing `/assets/missing-e2e.js` → HTTP `404`).
- **CI/CD Workflow ([.github/workflows/ci.yml](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/.github/workflows/ci.yml)):**
  - Updated to `node-version: '24'` (native TS stripping for Edge handler tests).
  - Runs `npm ci`, `scan:secrets`, `validate:sql`, `check_rpc_contracts.mjs`, `audit_platform_health.mjs`, `18` test commands incl. `test_cto_remediation.mjs`, `test_booking_payment_journey.mjs`, `backup_verify_local.mjs`, and non-blocking `npm audit --audit-level=high`.
  - **Status:** Ready locally; NOT yet pushed/activated on GitHub; branch protection not yet enabled.

## 2. Environment & Deployment Safeguards
- `scripts/envGuard.mjs` hard-blocks cross-environment Supabase targeting at build time.
- `.env.staging.example` & `.env.production.example` free of stale `VITE_GOOGLE_AUTH_ENABLED`.
- **Zero** Production environment changes, DNS changes, or deploys were executed in this phase.

## 3. Infrastructure Approval Items
- Activate `.github/workflows/ci.yml` + GitHub branch protection rules.
- Configure `APPROVED_SMTP_HOSTS` + `ENFORCE_SMTP_ALLOWLIST=true` on Supabase Edge secrets.
- Approve CDN/Storage migration for `164.39 MB` of `public/` media (`17` spaced filenames).
- Remove stale Netlify files (`public/_headers`, `public/_redirects`) once owner confirms.

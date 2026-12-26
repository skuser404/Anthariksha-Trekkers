# 64 — Infrastructure & Monitoring Readiness Assessment

**Status:** **`PARTIALLY COMPLETE`** (Hosting & security headers configured cleanly; **zero live uptime monitoring, APM, or scheduled health probes active yet**).

## 1. Verified Infrastructure Inventory
- **Vercel Hosting:** SPA + prerendered `217` static pages; `vercel.json` enforces HSTS preload, `DENY`, `nosniff`, `Permissions-Policy`, COOP/CORP, CSP, `no-referrer` on `/review`/`/trek-lead`/`/lead-portal`, and asset `404` exclusion.
- **Supabase Projects (`list_projects` live):**
  - Staging: `uygidabjpzbcmmgwnrku` (`ap-southeast-2`, PG `17.12.0.002`, `ACTIVE_HEALTHY`, dedicated, locally linked).
  - Production: `nyeuhreixmpajemmhhwb` (`ap-southeast-2`, PG `17.11.0.003`, `ACTIVE_HEALTHY`, **shared DB w/ 7 other-app tables**).
- **Edge Functions (`supabase/config.toml`):** `admin-secure-ops` (`verify_jwt = true`, Staging `v2` stale), `payment-gateway` (`verify_jwt = false`, undeployed/`OFF`), `whatsapp-messaging` (`verify_jwt = false`, undeployed/`OFF`).
- **CI/CD (`.github/workflows/ci.yml`):** Ready locally (Node `24`, `build:staging`, `test_itinerary_and_coupon`, `test_phase2_hardening`, core suites, `scan:secrets`); **not yet pushed/active on GitHub**.
- **Static Media (`public/`):** **`164.39 MB`** across `197` files (`17` spaced filenames) — recommend CDN/object-storage offload.

## 2. Recommended Practical Monitoring & Alert Matrix
| Signal | Tool / Probe | Severity | Owner | Cadence |
|---|---|:---:|---|---|
| Website `/` & `/experiences` availability + headers | `scripts/health_probe.mjs` via GitHub Actions cron / free UptimeRobot | **P1** | Tech Lead | Every `5 min` |
| `/review` RPC availability (`get_review_submission_policy`) | `scripts/health_probe.mjs` | **P1** | Tech Lead | Every `5 min` |
| Edge Function `5xx` & timeout spikes | Supabase Edge Logs + alert webhook | **P1** | Tech Lead | Real-time / `15 min` |
| Frontend JS exceptions (PII-scrubbed) | Sentry free tier w/ `beforeSend` scrubber | **P2** | Tech Lead | Real-time |
| Payment webhook `401`/`5xx`/orphan order logs | Supabase Logs filter `[payment-gateway]` (once live) | **P1** | Tech Lead + Finance | Real-time |
| Email / WhatsApp `failed` or `db_errors` spikes | `email_events` / `communication_messages` daily query | **P2** | Ops + Tech Lead | Daily |
| Storage `ops-evidence` / `review-photos` quota | Supabase Storage Dashboard | **P3** | Ops | Weekly |

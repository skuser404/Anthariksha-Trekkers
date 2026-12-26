# 259 — Monitoring & Operational Readiness Plan (Free / Open-Source First)

- **Date:** 2026-12-26 04:40 IST
- **Budget Rule:** Zero paid services or external integrations added without explicit owner approval.
- **Current State:** Client-side redacted logger (`src/lib/logger.js`) and static liveness endpoint (`/health.json`) are already built into the repo. External monitors are **NOT yet configured** (owner approval required).

---

## 1. Signal-by-Signal Monitoring Architecture

| Signal | Recommended Free / OSS Tool | How to Check / Alert | Threshold / Trigger | Owner Setup Effort |
| --- | --- | --- | --- | :---: |
| **Frontend Uptime** | **UptimeRobot Free** (50 monitors, 5-min ping) *or* **GitHub Actions scheduled cron** (`curl /health.json` every 15 min) | GET `https://antharikshatrekkers.com/health.json` + `/` + `/experiences/kudremukh` | HTTP != `200`, or `"status":"ok"` missing, or timeout `>10s` (2 consecutive fails) | 10 min |
| **SSL / DNS / Redirect Health** | UptimeRobot Free (SSL expiry check) + weekly cron | Check apex cert expiry + `http://www` redirect (`EH-18`) | Cert `<14` days remaining or `>1` redirect hop | 5 min |
| **API & Supabase Connectivity** | **Supabase Dashboard (Free)** → Health / Reports + synthetic read-only REST check (`/rest/v1/site_settings?select=id&limit=1` with anon key) | GitHub Actions cron or UptimeRobot Keyword monitor | HTTP `>=500`, connection timeout, or empty JSON error | 10 min |
| **Edge Function Errors** | **Supabase Dashboard → Edge Functions → Logs** (`supabase functions logs admin-secure-ops --project-ref <REF>`) | Daily check during launch week; inspect structured JSON status | Any HTTP `5xx`, spike in `401`/`403`, or OAuth `token_error` | Built-in (0 cost) |
| **Authentication Failures** | Supabase Dashboard → Auth Logs (`auth.audit_log_entries`) | Review spikes in `invalid_credentials`, OAuth redirect mismatches, MFA failures | `>10` failures / 10 min from single origin or failed Google callback | Built-in (0 cost) |
| **Booking & Enquiry Failures** | Postgres read-only check on `booking_enquiries` + `bookings` + browser `logger.js` structured JSON (`scope: 'booking'`) | Monitor 0-row enquiry anomalies & SQL `22023` spikes (expected only for Skandagiri probes) | Unexpected drop in enquiries or repeated checkout errors | 10 min |
| **Email Failures** | `email_outbox` / `notification_jobs` table (Step 113A) + `admin-secure-ops` logs | Daily SQL read check for `status = 'failed'` or stuck `queued` rows `>15 min` | Any failed customer confirmation email | Built-in (0 cost) |
| **Performance Degradation** | **Google PageSpeed Insights** (free) + **Lighthouse CLI** (`npx lighthouse`) + **Search Console Core Web Vitals** (free) | Run after each release against `/`, `/experiences/kudremukh`, `/experiences/skandagiri` | LCP `>2.5s`, CLS `>0.1`, INP `>200ms`, or mobile hero image `>150 KB` | 15 min / release |
| **Security Events** | `public.audit_log` + GitHub **Dependabot alerts** (free) + CI `scan:secrets` + `npm audit` | Weekly review of privileged `audit_log` actions (`state_itinerary_status_changed`, `trek_lifecycle`, `review_moderated`, `gateway_order_prepared`) | Any unapproved role/pricing change, new `CRITICAL`/`HIGH` advisory, or secret-scan failure | Built-in (0 cost) |

---

## 2. Optional Zero-Cost Automated Smoke Workflow (Proposal — Not Yet Added)

*(Add only after owner approval to `.github/workflows/uptime-smoke.yml` — zero secrets required beyond public URLs.)*
- Pings `/health.json`, `/`, `/experiences/kudremukh`, `/experiences/skandagiri`, `/sitemap.xml`, `/robots.txt` every 30 min on `antharikshatrekkers.com`.
- Asserts `/experiences/skandagiri` does **not** contain `1,899` or `Book Now`.
- Opens a GitHub Issue notification (free) on failure instead of using paid PagerDuty/Slack.

*(Optional future consideration if error volume grows: **Sentry Developer Free** — 5k errors/mo — requires owner approval, privacy-policy subprocessor update in `complianceConfig.js`, and CSP `connect-src` update.)*

---

## 3. Incident Response Runbook (Lean — Small Team)

| Severity | Example | First Responder Action | Rollback / Mitigation | Target Response |
| :---: | --- | --- | --- | :---: |
| **SEV-1** | Site down, accidental Skandagiri booking open, data leak | Immediately pause marketing/campaigns; verify Supabase & Vercel status | Vercel Instant Rollback; run `04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql` + verify `114` trigger | `<15 min` |
| **SEV-2** | OAuth broken, emails failing, booking enquiry RPC failing | Check Supabase Auth Logs + Edge Function logs + `email_outbox` | Revert Auth redirect URL or redeploy previous `admin-secure-ops` | `<1 hour` |
| **SEV-3** | Single broken image, slow Wikimedia OG image, minor UI overflow | Log in issue register with viewport + screenshot | Fix in next PR on release branch | Next business day |

### Backup & Recovery Readiness Reminder
- **Staging:** Always save `01_STAGING_PRECHECK.sql` outputs before data mutations.
- **Production:** Verify Supabase automated daily backups / PITR tier inside the Dashboard **before** any Production SQL approval, and take a separate verified logical backup + Storage inventory (per prior backup runbooks).

---

## 4. Operational Readiness Checklist (Pre-Production)
- [ ] Owner selects free uptime monitor (UptimeRobot Free vs GitHub Actions cron).
- [ ] `complianceConfig.js` placeholders replaced (legal name, address, support/privacy/grievance email).
- [ ] Live `aranyavihaara.karnataka.gov.in` notice check scheduled in team calendar (before 28–30 Dec & post-1 Jan).
- [ ] Weekly `audit_log` + `email_outbox` + Dependabot review assigned to Technology & Operations Lead (`G. Sunil Kumar`) / Data Coordinator (`Anushka`).
- [ ] Contact escalation path documented: primary **`+91 91878 76375`**.

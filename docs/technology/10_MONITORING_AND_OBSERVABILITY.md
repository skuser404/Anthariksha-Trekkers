# 10 — Monitoring and Observability

**Date:** 2026-12-22 · **Current State:** `Partially implemented` (zero active APM/Sentry/uptime alerting; no paid services subscribed).

## 1. Current Telemetry Reality

- **Present today:** `17` `console.*` calls in `src/` (no passwords/tokens/emails logged), `PublicErrorBoundary` / `AdminLoadBoundary` component-stack logs, `audit_log` DB table, `platformClient.healthCheck()`, Supabase Dashboard logs, and Vercel deployment/function logs (manual inspection only).
- **Missing today:** Automated error tracking (Sentry/equivalent), synthetic uptime probes, Edge 5xx alerting, latency dashboards, build-failure escalation, and on-call alert routing. *(Note: the silent live Production `/review` outage persisted precisely because no synthetic check monitored `get_review_submission_policy()`!)*

## 2. Recommended Cost-Conscious Architecture (Pending Owner Approval)

| Signal | Recommended Free/Low-Cost Mechanism | Target Threshold |
| --- | --- | --- |
| Public & `/review` uptime | Synthetic HTTP probe (e.g., UptimeRobot / Better Stack free tier or GitHub cron) hitting `/` and read-only `get_review_submission_policy()` | Alert on 2 consecutive failures (`< 5 min`) |
| Frontend JS runtime errors | Sentry Free tier (or equivalent) with `beforeSend` PII scrubbing (`email`, `phone`, cookies, tokens, form inputs stripped) | Alert on new unhandled error or `> 5` events / 5 min |
| Edge Function 5xx / latency | Supabase Logs Explorer drain or scheduled check on `admin-secure-ops`, `payment-gateway`, `whatsapp-messaging` | Alert on 5xx rate `> 2%` or p95 `> 5s` |
| Auth failure / lockout spikes | Structured `audit_log` / Auth log query | Alert on `> 20` failed admin logins / 10 min |
| Payment / Booking failures | Structured JSON events (booking ID + sanitized code only — zero PII/cards) | Alert immediately on verified webhook signature mismatch or payment DB write error |
| Storage & backup health | Weekly check on bucket quotas + backup manifest timestamp | Alert if last verified backup `> 26h` old |

## 3. Incident Severity Levels & Structured Log Schema

- **`SEV-1` Critical:** Complete site outage, data loss/corruption, suspected secret leak, cross-tenant data exposure — immediate response (`< 15 min`).
- **`SEV-2` High:** Broken booking/review/auth/admin workflow, Edge 5xx spike — response (`< 1 hr`).
- **`SEV-3` Medium:** Degraded non-critical UI, single provider config error — next business day.
- **`SEV-4` Low:** Cosmetic defect, minor non-blocking warning — backlog.
- **Required JSON log fields:** `timestamp`, `severity`, `env` (`staging`/`production`), `service`, `action`, `correlation_id`, `http_status`, `error_code` (never raw SQL, secrets, tokens, emails, or phone numbers).

## 4. Owner Decisions Required
- Approve free-tier vs paid monitoring providers (Sentry, uptime probe), alert email/Slack/WhatsApp destination, and escalation owner (R. Manoj / G. Sunil Kumar).

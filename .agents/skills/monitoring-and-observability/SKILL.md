---
name: monitoring-and-observability
description: >-
  Use this skill when designing, configuring, or auditing error tracking,
  structured logging, uptime checks, health endpoints, alert thresholds, or
  operational dashboards for Anthariksha Trekkers.
---

# Monitoring & Observability

## Purpose
Replace blind production failures (such as silent `/review` outages or Edge 500s) with PII-safe error reporting, synthetic uptime monitoring, structured logs, and actionable alerts.

## When to Activate
- Setting up health checks, Sentry/APM integration, uptime monitoring, structured Edge Function logs, or alerting thresholds.

## Required Inspection Steps
1. Check existing `console.*` calls in `src/` and Edge Functions plus `platformClient.healthCheck()`.
2. Inspect `supabase/functions/**` error responses and `audit_log` coverage.
3. Confirm no paid monitoring plan is subscribed without owner approval.

## Engineering Standards
- Keep logs structured JSON (timestamp, severity, component, request/correlation ID, action, status, sanitized error code).
- Monitor: public availability, `/review` policy RPC health, frontend JS errors, Edge 5xx rates, auth failure spikes, DB connectivity, payment/WhatsApp webhook failures (when enabled), build failures.
- Define clear severity levels (`SEV-1` outage/data loss, `SEV-2` degraded booking/review/auth, `SEV-3` minor non-blocking defect, `SEV-4` cosmetic).

## Security Requirements
- Scrub PII (email, phone, name, address), passwords, cookies, bearer tokens, and raw SQL parameters **before** transmitting events to any monitoring tool.
- Never log secret values or webhook payloads.

## Validation Procedures
1. Confirm `npm.cmd run scan:secrets` passes after adding monitoring config.
2. Verify synthetic/health check catches a simulated RPC failure or 5xx without leaking PII.
3. Confirm alert routing reaches the designated owner/on-call channel (once approved and configured).

## Common Failure Patterns
- Swallowing `{ error }` on PostgREST queries (`TicketBookingManagementView`, `TrekLeadPortal`, `customer.js`).
- Returning generic 200 OK while background emails or database writes failed silently.
- Sending raw React form state or user emails into browser error reporters.

## Acceptance Criteria
- Availability, frontend error, Edge 5xx, and core RPC health probes documented with concrete thresholds.
- Zero PII/secrets present in emitted telemetry.

## References to Official Documentation
- Supabase Logs & Observability: https://supabase.com/docs/guides/platform/logs
- Vercel Observability / Logs: https://vercel.com/docs/observability
- Sentry Data Scrubbing: https://docs.sentry.io/security-legal-pii/scrubbing/

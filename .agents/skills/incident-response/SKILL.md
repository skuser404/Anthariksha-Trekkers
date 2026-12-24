---
name: incident-response
description: >-
  Use this skill when authoring incident runbooks, triaging live outages,
  handling suspected secret exposure, rolling back failed deployments or SQL
  migrations, or coordinating post-incident reviews for Anthariksha Trekkers.
---

# Incident Response

## Purpose
Provide fast, safe, evidence-driven triage, containment, rollback, communication, and post-mortem procedures for security or reliability incidents.

## When to Activate
- Outages (e.g., `/review` unavailable, auth failure, booking failure), suspected credential leaks, accidental SQL issues, or malicious abuse spikes.

## Required Inspection Steps
1. Classify severity (`SEV-1` to `SEV-4`) and identify affected environment (Staging `uygidabjpzbcmmgwnrku` vs Production `nyeuhreixmpajemmhhwb` — check co-hosted app impact!).
2. Preserve evidence (timestamps, HTTP status codes, Vercel deploy IDs, Supabase log IDs — never copy secrets or customer PII into chat).
3. Identify the last known good Vercel deploy, Edge Function commit, and paired SQL rollback script (`ROLLBACKS/*R_*.sql`).

## Engineering Standards
- Stabilise first: rollback broken frontend instantaneously in Vercel, redeploy prior Edge Function version, or pause outbound email/WhatsApp flags.
- Execute SQL rollbacks **only** after verifying dependent rows/objects and obtaining owner sign-off (never panic-restore shared Prod PITR without coordinating the co-hosted app!).
- Follow up every `SEV-1`/`SEV-2` with a blameless post-mortem documenting root cause, detection gap, timeline, and preventive test/gate.

## Security Requirements
- For suspected secret exposure: identify file/commit history, assess blast radius, **do not reproduce the secret**, recommend immediate rotation/revocation (owner-executed for Production).
- Preserve audit logs; never delete logs to "clean up".
- Assess Indian DPDP breach-notification obligations with legal counsel if personal data is impacted.

## Validation Procedures
1. Verify service health post-rollback (homepage, `/review`, `/my-bookings`, `/control-room`, `/trek-lead`).
2. Confirm error rates return to baseline and compromised credentials are revoked (owner confirmation).
3. Add a regression test preventing recurrence.

## Common Failure Patterns
- Deploying rollback fixes blindly on top of unverified database schema drift.
- Pasting exposed secrets or customer records into incident tickets/chats.
- Restoring shared Production DB without checking the other application.

## Acceptance Criteria
- Documented triage, rollback, escalation, secret-rotation, and post-mortem checklist covers all critical Anthariksha Trekkers subsystems.

## References to Official Documentation
- NIST SP 800-61 (Incident Handling): https://csrc.nist.gov/pubs/sp/800/61/r3/final
- OWASP Incident Response: https://cheatsheetseries.owasp.org/
- Vercel Rollbacks: https://vercel.com/docs/deployments/rollbacks

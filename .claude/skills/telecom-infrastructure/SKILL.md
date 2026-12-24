---
name: telecom-infrastructure
description: Telecom and connectivity infrastructure for Anthariksha Trekkers — domain and DNS records (antharikshatrekkers.com / .in, Vercel), e-mail deliverability (SPF, DKIM, DMARC for Resend/SMTP), WhatsApp Cloud API and SMS/OTP messaging, phone number consistency, and field connectivity for treks (mobile coverage gaps, offline-tolerant trek-lead workflows, emergency communication plans). Use when configuring DNS or e-mail authentication, debugging undelivered e-mails or WhatsApp messages, or planning communications for trek operations in low-signal areas.
---

# Telecom Infrastructure — Anthariksha Trekkers

## Purpose

Keep customer and field communications reliable: the domain resolves correctly, e-mails land in inboxes, WhatsApp messages are delivered, and trek teams can communicate — or know how to act — where mobile signal is weak.

## Project context

- Domains: `antharikshatrekkers.com` (canonical), `antharikshatrekkers.in` (alias, consolidated), `anthariksha-trekkers.vercel.app` (301 to canonical via `vercel.json`). Hosting on Vercel. `docs/security/CLOUDFLARE_SECURITY_REPORT.md` (2026-12-05) predates the custom domain — re-check its conclusions before relying on them.
- E-mail: transactional e-mail is sent from `supabase/functions/admin-secure-ops` (Resend or SMTP; see `bookingOps.ts`, `emailTemplates.ts`). Supabase Auth sends sign-in/reset e-mails. Setup notes: `docs/OAUTH_BRANDING_AND_CUSTOM_DOMAIN.md`.
- WhatsApp: click-to-chat (`src/config/complianceConfig.js`), templates (`src/lib/whatsappTemplates.js`), server sending via `supabase/functions/whatsapp-messaging` (WhatsApp Cloud API, `graph.facebook.com`); see its `README.md`.
- Phone/WhatsApp numbers also appear in `index.html` JSON-LD and contact components — keep them consistent (see `local-seo`).
- Field operations: trek-lead portal (`/trek-lead`, `src/trekLead/`, `src/lib/trekLeadOperations.js`) is used on the move; many Western Ghats routes (e.g. Kudremukh, Kumara Parvatha, Netravati) can have limited or no mobile signal.

## Hard limits

- Claude never logs in to the domain registrar, DNS provider, Vercel, Resend, Meta Business Manager or Supabase, and never changes records, tokens or webhooks. Provide exact record values and step-by-step instructions; the owner applies them.
- Never print or store API keys, SMTP passwords, WhatsApp access tokens, webhook secrets or DKIM private keys. Refer to them by name only.
- Never invent network coverage, signal strength, or rescue/response times for trek routes. Coverage claims come from the owner's field reports or operators' published maps, with date. Public pages must not promise connectivity.
- Messaging compliance: WhatsApp only to opted-in users using approved templates; respect opt-outs; SMS marketing in India must follow TRAI DLT rules (registered sender ID and templates) — owner arranges registration.
- Emergency procedures (rescue contacts, forest department, hospitals) must be owner-verified and dated; never fabricated.

## Workflow

### A. DNS and domain health (read-only checks)
1. Resolve records with public tools (`nslookup` / `dig` equivalents): A/AAAA/CNAME for apex and `www`, MX, TXT (SPF, DMARC, Search Console verification), CAA.
2. Confirm HTTPS and redirects: `.in` → `.com`, `www` → apex (or vice-versa, matching `SITE_ORIGIN`), single hop, 301.
3. Report findings as a table: record → current value → expected → action (owner). Never paste verification tokens into code.

### B. E-mail deliverability
1. Identify the sending domain and provider in use (from edge-function configuration names, not secret values).
2. Check SPF (one record, includes the provider, ends `~all` or `-all`, ≤ 10 DNS lookups), DKIM (provider CNAME/TXT present), DMARC (start `p=none` with reporting, move to `quarantine`/`reject` after review).
3. Check content: from-address on the domain, reply-to monitored, plain-text part, unsubscribe link on non-transactional mail.
4. For failures, ask the owner for provider logs (bounce/complaint reasons) — redact recipient addresses before sharing.

### C. WhatsApp messaging
1. Verify template names/categories used in code match approved templates in Meta (owner checks).
2. Check error handling and retries in `whatsapp-messaging/handler.ts`; no logging of full phone numbers or message bodies.
3. Diagnose delivery issues by error code from owner-supplied logs (redacted).

### D. Field connectivity and emergency comms plan (per trek)
1. Owner/trek leads record: last known signal point per operator, dead zones, nearest landline/forest office, nearest hospital, evacuation route — with date checked.
2. Operational guidance: download rosters and participant emergency contacts before leaving signal (respect data minimisation; delete after trip per `DATA_RETENTION_POLICY.md`), carry power banks, agreed check-in times, SMS fallback (works on weaker signal than data), group-separation protocol.
3. For app work: make trek-lead actions tolerant of failed requests (clear retry, no data loss, no duplicate submissions); propose changes as diffs.
4. Satellite communicators/PLBs: note that use and import of satellite phones in India is regulated — the owner must confirm legality before recommending any device.

## Quality checklist

- [ ] All DNS/e-mail/WhatsApp changes delivered as owner instructions with exact values
- [ ] No secrets, tokens or verification codes in code, docs or chat
- [ ] SPF, DKIM and DMARC status reported with evidence and date
- [ ] Redirects single-hop to the canonical origin
- [ ] Messaging respects opt-in, templates, opt-out and DLT rules
- [ ] No fabricated coverage, response times or emergency contacts
- [ ] Personal data minimised and redacted in logs and reports
- [ ] Nothing changed on external services or deployed by Claude

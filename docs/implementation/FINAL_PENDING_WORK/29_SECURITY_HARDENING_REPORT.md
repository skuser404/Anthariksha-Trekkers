# 29 — Security Hardening Report (Headers, Tokens & Client Isolation)

**Date:** 2026-12-20  
**Scope:** HTTP security headers (`vercel.json`), portal cache prevention, expiring Trek Lead link handling, OAuth credential isolation, and XSS/XSS-adjacent formula protections.

---

## 1. Portal Response Headers & Cache Hardening (`vercel.json`)

- **Hardened in Phase G:** Added `"Cache-Control": "no-store, max-age=0"` alongside `"X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet"` for `/:portal(trek-lead|lead-portal)` and `/:portal(trek-lead|lead-portal)/:rest(.*)`, matching `/control-room(.*)` so assigned participant rosters, plan metadata, and tokenized portal routes are never stored in browser or proxy caches.
- **Preserved Existing Controls:**
  - `/review` enforces `X-Robots-Tag: noindex, nofollow` and `Referrer-Policy: no-referrer` so campaign/leader `?ref=` / `?token=` query parameters never leak in `Referer` headers.
  - Global strict CSP, HSTS (`max-age=63072000`), `X-Frame-Options`, `X-Content-Type-Options`, `Cross-Origin-Opener-Policy`, and `Cross-Origin-Resource-Policy` remain intact.

---

## 2. Token, OAuth & Server Authority Safeguards

- **Expiring Trek Lead Assignment Tokens (`operationsOps.ts` & `TrekLeadPortal.jsx`):**
  - Assigned tokens are hashed server-side (`SHA-256` salted digest stored in `trek_lead_plan_tokens`) and validated inside `resolve_lead_plan_token`.
  - On landing in `TrekLeadPortal.jsx`, query token parameters are immediately removed from browser history via `window.history.replaceState` to prevent shoulder-surfing or bookmark/referrer leakage.
- **Google OAuth / Gmail Integration Isolation (`100_GROUP_EMAIL_AND_GOOGLE_INTEGRATIONS.sql`):**
  - Browser & database tables (`google_integration_configs`) store **non-secret metadata only** (`auth_mode`, `sender_email`, `calendar_id`, `workspace_label`, `last_verified_at`).
  - OAuth `client_secret` / refresh tokens are excluded from `supabase_config` / `google_integration_configs` schema and remain server-only Edge Function secrets (`GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_REFRESH_TOKEN` / SMTP Edge secrets).
- **Certificate Batch Dispatch Approval (`101_CERTIFICATE_BATCH_WORKFLOW.sql` & `operationsOps.ts`):**
  - `ops_send_certificate_batch_emails` checks `batch.status === 'approved'` server-side and rejects unapproved batch dispatches with HTTP `403`, preventing UI-bypass bulk mailings.
- **CSV / Excel Spreadsheet & Input Sanitization:**
  - Certificate participant names (`normalizeCertificateName`), Colab workbook cells (`buildColabCertificateWorkbook`), and `.xls`/`.csv` group upload parsers reject `<` / `>` markup and escape spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).

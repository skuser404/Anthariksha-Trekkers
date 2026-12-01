# Staging Edge Function Security & Deployment Report (E7) — Anthariksha Trekkers

**Date:** 2026-11-27  
**Target Staging Project:** `uygidabjpzbcmmgwnrku` (`ap-southeast-2`)  
**Edge Function Inspected:** `supabase/functions/admin-secure-ops/{index.ts,handler.ts,authz.ts}` + `supabase/config.toml`  
**Status:** **CODE & AUTOMATED TESTS PASS (`19/19`) / REMOTE STAGING DEPLOYMENT BLOCKED PENDING E5 TABLES & SECRETS**  

---

## 1. Deep Security Code Review (`admin-secure-ops`)

| Security Control | Verification Result | Source Evidence |
|---|---|---|
| JWT Verification Gateway | **VERIFIED** | `supabase/config.toml` sets `verify_jwt = true` for `admin-secure-ops`. |
| User Token Validation | **VERIFIED** | `handler.ts:158-183` enforces `Bearer` token and verifies identity via `userClient.auth.getUser()`. |
| POST-Only Restriction | **VERIFIED** | `handler.ts:153-155` rejects non-`POST` (except `OPTIONS` preflight) with `405 Method Not Allowed`. |
| Body Validation | **VERIFIED** | `handler.ts:163-171` rejects non-JSON, `null`, and arrays with `400`. |
| Fail-Closed Server RBAC | **VERIFIED** | `authz.ts:51-89` checks `profiles.role === 'admin'`, `account_status === 'active'`, `admin_role_assignments.is_active === true`, valid role keys, and per-action role allowlist (`health`: `super_admin`, `root_infra_admin`, `security_admin`, `read_only_auditor`; SMTP/backup: `super_admin`, `root_infra_admin` only). |
| MFA / `require_mfa` & `aal2` | **VERIFIED** | `authz.ts:91-98` enforces `currentAal === 'aal2'` whenever `assignment.require_mfa !== false` OR `hasVerifiedMfa` is true. |
| Privileged Step-Up Session | **VERIFIED** | `authz.ts:101-138` requires valid UUID `privileged_session_id`, matching row in `privileged_sessions` bound to `actorId`, `revoked_at === null`, and `expires_at > nowMs`. |
| SMTP SSRF & Secret Isolation | **VERIFIED** | `handler.ts:250-260` rejects any client-supplied SMTP override keys (`smtp_host`, `smtp_port`, `encryption`, `smtp_username`, `sender_email`, `sender_name`, `provider_type`) with `400`; `validateTrustedSmtpConfig` (`lines 65-124`) loads DB `email_settings` (`id = 1`), requires `SMTP_SECRET`, blocks `localhost`, `.local`, `.internal`, `.localhost`, `metadata.google.internal`, IPv4 literals, `encryption = 'none'`, non-allowlisted ports (only `25/465/587/2525`), and enforces `APPROVED_SMTP_HOSTS` when configured. |
| Header Injection Prevention | **VERIFIED** | `handler.ts:16, 61, 302-309` rejects `\r`, `\n`, `\0` in `senderEmail`, `senderName`, `recipient_email`, `subject`, and `template_key`. |
| Marketing Suppression & Consent | **VERIFIED** | `handler.ts:324-379` checks `marketing_suppression_list` (`409 suppressed`) and `user_marketing_preferences` opt-in flags (`403 rejected_no_consent`) before marketing send. |
| Secret Redaction in Logs & Errors | **VERIFIED** | `handler.ts:55-59, 429-439` masks logged addresses (`xx***@domain`) and omits transport host/username/credentials from `email_delivery_logs` and HTTP responses. |
| Backup Fail-Closed Pagination & AES-256-GCM | **VERIFIED** | `handler.ts:18-49, 442-545` exports all `27` Anthariksha tables in `1000`-row pages (excluding clinical tables), aborts on any query error (`502`) or `> 50,000`-row truncation (`500`), encrypts with AES-256-GCM (`BACKUP_ENCRYPTION_KEY`, `>= 16` chars), computes SHA-256 checksum, sets `restorable_verified: false`, and requires both `backup_records` and `audit_log` persistence. |
| Known Remaining Hardening Note | **P2 Informational** | `CORS` (`handler.ts:8-11`) allows `*`, `index.ts:4` imports `@supabase/supabase-js@2` unpinned, and `rateBuckets` (`10 req/min`) is isolate-local. Acceptable for Staging with JWT + AAL2 + RBAC; harden CORS origin allowlist before Production. |

---

## 2. Deployment & Secret Configuration Blockers (Honest State)

`admin-secure-ops` was **NOT** deployed to Staging (`uygidabjpzbcmmgwnrku`) during this run because Part 6 strictly prohibits deploying when:
1. Required **Stage 3–6 database tables** (`profiles.account_status`, `admin_role_assignments`, `privileged_sessions`, `email_settings`, `email_delivery_logs`, `backup_records`, `marketing_suppression_list`) have not yet been created on Staging (blocked at E5 confirmation gate).
2. Staging-only **Edge Function secrets** (`SMTP_SECRET`, `BACKUP_ENCRYPTION_KEY`, optional `APPROVED_SMTP_HOSTS`) require secure owner entry via `supabase secrets set` / Supabase Dashboard / MCP `create_edge_function_secret`.

---

## 3. Required Owner Setup Steps Before Live Endpoint Testing

1. Complete **E5** migrations (`SETUP_ALL.sql` -> `UPGRADE_PLATFORM.sql` -> `Stages 3–6`) on `uygidabjpzbcmmgwnrku`.
2. Configure **Staging-only** secrets on `uygidabjpzbcmmgwnrku` (never reuse Production credentials):
   - `BACKUP_ENCRYPTION_KEY` (random >= 32-character passphrase)
   - `SMTP_SECRET` (sandbox SMTP password or Resend test API key)
   - `APPROVED_SMTP_HOSTS` (e.g., `smtp.resend.com` or your sandbox SMTP relay hostname)
3. Deploy `admin-secure-ops` (`entrypoint_path: index.ts`, `verify_jwt: true`) to `uygidabjpzbcmmgwnrku` via Supabase MCP `deploy_edge_function` or `supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku`.
4. Run live endpoint integration probes against `https://uygidabjpzbcmmgwnrku.supabase.co/functions/v1/admin-secure-ops` covering all 10 required negative & positive scenarios (unauth `401`, invalid JWT `401`, ordinary user `403`, missing step-up `403`, `aal1` `403`, expired/revoked `privileged_session_id` `403`, disallowed `GET` `405`, client SMTP override `400`, CR/LF injection `400`, authorized `aal2` `super_admin` `200`).

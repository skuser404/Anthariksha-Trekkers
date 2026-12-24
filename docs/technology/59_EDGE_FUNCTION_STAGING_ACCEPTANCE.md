# 59 — Edge Function Staging Acceptance Report

**Live Staging Inventory (`list_edge_functions` on `uygidabjpzbcmmgwnrku`):**
- `admin-secure-ops`: **DEPLOYED `v2`** (`verify_jwt: true`, `ACTIVE`, `ezbr_sha256: 1327b830...`) — **STALE** vs local Phases 1–5 hardening (HKDF v2 backup, `.catch()` fixes, `userClient.rpc()`, campaign `'processing'` claim & fail-closed suppression, `payment_id` fix, `retry_booking_email` fixes, PDF relay phishing block, template allowlist, post-render CRLF strip, `portal_url` button fix, `use_recovery_code` `profiles` & revocation checks, `resend_invitation` authz-first limit, `X-Correlation-ID` validation, SMTP `transporter.close()`).
- `payment-gateway`: **NOT DEPLOYED** locally hardened (`verify_jwt: false` — validates JWT via `auth.getUser()` and webhook via HMAC; `PAYMENTS_ENABLED` kept **OFF**).
- `whatsapp-messaging`: **NOT DEPLOYED** locally hardened (`verify_jwt: false` — validates Bearer token + Meta HMAC; `WHATSAPP_ENABLED` kept **OFF**).

**Local Test Status:** **`COMPLETE`** (`test_phase2_hardening` `13/13`, `test_tech_completion_fixes` `13/13`, `test_cto_remediation` `9/9`, `test_booking_payment_journey` `7/7`, `test_payment_gateway` `24/24`, `test_whatsapp_messaging` `17/17`, `test:iam` `55/55`, `backup_verify_local` `5/5`).
**Hosted Staging Status:** **`BLOCKED`** (awaiting owner approval to deploy all 3 functions to `uygidabjpzbcmmgwnrku`).
**Rollback:** Re-deploy previous git commit revision for `admin-secure-ops`; delete/disable `payment-gateway`/`whatsapp-messaging` or unset `PAYMENTS_ENABLED`/`WHATSAPP_ENABLED`.
**Pending Local Enhancement:** `deno check` (Deno CLI unavailable locally), pinned `deno.json`, streaming `req.body.getReader()` byte cap.

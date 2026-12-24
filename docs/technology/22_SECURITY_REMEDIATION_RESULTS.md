# 22 — Security Remediation Results

**Date:** 2026-12-22 · **Status:** All remediations below are implemented locally and verified by executable regression tests; **hosted deployment/SQL execution remains owner-gated.**

| Remediation | Vulnerability Closed | Files Changed | Regression Test / Evidence | Hosted State |
| --- | --- | --- | --- | :---: |
| **Trek Lead Referrer Token Guard** | `?plan=...&token=...` leakage via HTTP `Referer` on `/trek-lead` & `/lead-portal` | `vercel.json` | `health_probe.mjs` header check; `vercel.json` JSON valid; `test:site` `24/24` | Local (needs Vercel deploy) |
| **Backup Encryption v2 (HKDF-SHA256)** | Unsalted single-pass `SHA-256` key derivation & missing AAD/salt/version metadata | `supabase/functions/admin-secure-ops/handler.ts` | `backup_verify_local.mjs` **`5/5`** (round-trip, random salt/IV, wrong key, tampered ciphertext/salt rejected); `test:p0` **`33/33`** | Local (needs Edge deploy) |
| **Payment Gateway Body Cap & Null-Amount Guard** | Chunked JSON DoS before UTF-8 cap; `Number(null) === 0` in `fetchPayment`; missing `amount`/`currency` guard in `verify_checkout` | `supabase/functions/payment-gateway/{handler.ts,razorpay.ts}` | `test_booking_payment_journey.mjs` **`7/7`**; `test_payment_gateway.mjs` **`24/24`** | Local (needs Edge deploy; payments OFF) |
| **WhatsApp Dispatch Body Cap** | Chunked oversized payload on `/dispatch` | `supabase/functions/whatsapp-messaging/handler.ts` | `test_booking_payment_journey.mjs` #6 (`413`); `test_whatsapp_messaging.mjs` **`17/17`** | Local (needs Edge deploy; WhatsApp OFF) |
| **Live Staging Advisor `0011` + `0001` SQL (`107`)** | Mutable `search_path` on `public._mask_email_safe(text)` + 7 high-traffic unindexed FKs | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/107_*`, `107V_*`, `ROLLBACKS/107R_*` | PG `17.8.0` parser **`15/15`** (`103`–`107`); Production identity gate aborts on 7 marker tables | Pending owner Staging run |
| **Prior Local Hardening (Confirmed Intact)** | 11 `.catch()` crashes, 2 `adminClient.rpc()` `42501`s, `uploadToPath`, zip-bomb stream cap, `iframe sandbox=""`, `markdown` `//`, `nodemailer@6.10.1`, `105`/`106`, `safeLeadName`, `upErr` redaction, `13` `noopener` fixes | Edge, `src/`, `105`, `106` | `test_tech_completion_fixes.mjs` **`13/13`**; `test_cto_remediation.mjs` **`9/9`**; `audit_platform_health.mjs` `0` dangerous sinks | Local (needs Staging/Prod rollout) |

## Remaining Security Items Requiring Owner Action
1. **Enable Leaked Password Protection** in Supabase Auth Dashboard on Staging (and verify Production).
2. **Execute Pending SQL:** Staging `104`, `105`, `106`, `107` (+ confirm `102A`/`102V`); Production `00S` → `01_PROD` → `01V` (resolves live `/review` outage) + optional `02_PROD`/`03_PROD`.
3. **Redeploy Edge Functions** (`admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`) and set `APPROVED_SMTP_HOSTS` + `ENFORCE_SMTP_ALLOWLIST=true`.
4. **Major Dependency Upgrades (`package.json` protected):** `vite` Critical (`GHSA-p4f5-76q4-ffq7`), `react-router` High (`GHSA-x8j4-g9rr-8j87`), `esbuild` Moderate.
5. **Address `6` `auth_rls_initplan` policies** and review `is_admin()`/`can_view_*` `anon` grants in a scheduled DB performance/security migration.

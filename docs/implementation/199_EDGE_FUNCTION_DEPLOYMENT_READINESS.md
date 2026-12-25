# 199 — Edge Function Deployment Readiness (Staging & Production)

- **Method:** Strictly **read-only** via existing terminal Supabase CLI `3.7.0` (`supabase functions list --remote=<ref>` and `supabase secrets list` printing **names only** — zero values, zero digests, zero deployments).
- **Checked At:** `2026-12-25`

## 1. Deployed Inventory (Actual Hosted State)

| Function | Local Source | Staging (`uygidabjpzbcmmgwnrku`) | Production (`nyeuhreixmpajemmhhwb`) | Drift / Readiness |
|---|---|---|---|---|
| `admin-secure-ops` | `supabase/functions/admin-secure-ops/` (`7` `.ts` files) | **`ACTIVE` v2** (`verify_jwt=true`, `ezbr_sha256=1327b830...`) | **`ACTIVE` v1** (`verify_jwt=true`, `ezbr_sha256=643631fc...`) | **Versions & checksums differ** between Staging, Production, and local source (Phase 5–14 updates not deployed yet). |
| `payment-gateway` | `supabase/functions/payment-gateway/` (`3` `.ts` files) | **NOT DEPLOYED** | **NOT DEPLOYED** | Ready locally (`test_payment_gateway.mjs` PASS); DB tables exist on Staging only, absent on Prod. |
| `whatsapp-messaging` | `supabase/functions/whatsapp-messaging/` (`2` `.ts` files) | **NOT DEPLOYED** | **NOT DEPLOYED** | Ready locally (`test_whatsapp_messaging.mjs` PASS); DB tables exist on Staging only, absent on Prod. |

## 2. Configured Edge Secret Names (Zero Values Inspected)
- **Staging (`uygidabjpzbcmmgwnrku`):** `SUPABASE_ANON_KEY`, `SUPABASE_DB_URL`, `SUPABASE_JWKS`, `SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` *(Supabase defaults ONLY — **0 app secrets configured**).*
- **Production (`nyeuhreixmpajemmhhwb`):** `SUPABASE_ANON_KEY`, `SUPABASE_DB_URL`, `SUPABASE_JWKS`, `SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` *(Supabase defaults ONLY — **0 app secrets configured**).*

## 3. Required App-Level Secrets Before Deploying / Enabling Features

| Function | Required Secret Names | Default Safe Mode If Unset |
|---|---|---|
| `admin-secure-ops` | `BACKUP_ENCRYPTION_KEY` (for AES-256-GCM v2 exports), `SMTP_SECRET` (for transactional mail), `APPROVED_SMTP_HOSTS` (required in prod / when `ENFORCE_SMTP_ALLOWLIST=true`), `ALLOWED_ORIGINS` (strict CORS allowlist; never `*`) | Encrypted backup & SMTP fail closed cleanly with clear errors; CORS omits `Access-Control-Allow-Origin` for unlisted origins. |
| `payment-gateway` | `PAYMENTS_ENABLED` (`true` only when approved), `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `ALLOWED_ORIGINS` | Fails closed OFF (`checkoutReady=false`) unless env switch, all 3 keys, AND DB `payment_gateway_settings.online_payments_enabled` are ON. |
| `whatsapp-messaging` | `WHATSAPP_ENABLED` (`true` only when approved), `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_DISPATCH_TOKEN` | Fails closed OFF (`sendingReady=false`) unless env switch, all 4 tokens, AND DB `business_invoice_settings.whatsapp_api_enabled` are ON. |

## 4. Database Dependency Readiness

| Function | Staging DB Dependencies | Production DB Dependencies |
|---|---|---|
| `admin-secure-ops` | Present (run Steps `104 → 116` first for full parity on review/cert/alert/health hooks). | Core admin/review tables present; `booking_tickets`, `trek_lead_*`, `certificate_batches`, `staff_notifications` absent. |
| `payment-gateway` | `payment_gateway_settings`, `payment_gateway_orders`, `payment_gateway_events`, `svc_payment_record_event` present; **run Step `112` & `114` before enabling**. | **Missing** (no `payment_gateway_*` tables or `svc_payment_record_event`). |
| `whatsapp-messaging` | `whatsapp_settings`, `communication_*`, `customer_contact_preferences` present; verify consent parity via Step `106` (already `4/4` PASS). | **Missing** (no `whatsapp_settings` or `communication_*` tables). |

## 5. Safe Deployment Sequence (When Owner Approves — Not Executed Yet)
1. **Staging ONLY (`--remote=uygidabjpzbcmmgwnrku`):**
   - Complete Staging SQL `104 → 116` (after patching `publication_status` in Step `116`).
   - Set Staging secrets via `supabase secrets set --remote=uygidabjpzbcmmgwnrku ...` (`BACKUP_ENCRYPTION_KEY`, `ALLOWED_ORIGINS`, optional test SMTP/Razorpay/WhatsApp keys — keep `PAYMENTS_ENABLED=false` & `WHATSAPP_ENABLED=false` until ready for live provider tests).
   - Deploy: `supabase functions deploy admin-secure-ops --remote=uygidabjpzbcmmgwnrku` (and `payment-gateway`, `whatsapp-messaging` only after DB dependencies pass).
   - Note: `payment-gateway/webhook` and `whatsapp-messaging/webhook` verify provider HMAC signatures rather than Supabase JWT — check `--no-verify-jwt` requirements strictly for webhook routes before deploying those two functions!
2. **Production (`--remote=nyeuhreixmpajemmhhwb`):**
   - **HOLD.** Do **not** deploy `payment-gateway` or `whatsapp-messaging` to Production until their DB tables exist.
   - Only redeploy `admin-secure-ops` to Production after setting `ALLOWED_ORIGINS`, `APPROVED_SMTP_HOSTS`, `SMTP_SECRET`, `BACKUP_ENCRYPTION_KEY`, and passing full Staging E2E.

# 203 — Staging Edge Function Deployment Report

- **Date:** `2026-12-25`
- **Status:** **`NO DEPLOYMENTS EXECUTED — BLOCKED ON MISSING APP-LEVEL SECRETS`**
- **Companion Inventory:** See [199_EDGE_FUNCTION_DEPLOYMENT_READINESS.md](199_EDGE_FUNCTION_DEPLOYMENT_READINESS.md).

## 1. Stop Condition Triggered
Per Phase 15 safety rules:
> *"If required secrets are absent, do not deploy a broken function. Prepare a secure secret checklist for the owner."*

Live `supabase secrets list` (names only — zero values inspected or printed) confirmed **both** Staging (`uygidabjpzbcmmgwnrku`) and Production (`nyeuhreixmpajemmhhwb`) have **only the 7 default Supabase secrets** (`SUPABASE_ANON_KEY`, `SUPABASE_DB_URL`, `SUPABASE_JWKS`, `SUPABASE_PUBLISHABLE_KEYS`, `SUPABASE_SECRET_KEYS`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`). **Zero** app-level secrets are configured.

## 2. Source & Security Audit Summary (All 3 Functions)

| Function | JWT Setting (`config.toml`) | Auth / Rate Limit / Logging | Safety Default If Secrets Unset | Action |
|---|---|---|---|---|
| `admin-secure-ops` (`ACTIVE` v2 Staging, v1 Prod) | `verify_jwt = true` | Per-actor bounded map rate limiter (`10/60s`), `authorizeEdgeAdminAction`, `maskEmail()`, strict SMTP host allowlist (`APPROVED_SMTP_HOSTS`), HKDF-SHA256 + AES-256-GCM v2 backup | Fails closed for SMTP & encrypted backup; omits CORS ACAO for unlisted origins | **Do not redeploy** until `BACKUP_ENCRYPTION_KEY`, `ALLOWED_ORIGINS`, `SMTP_SECRET`, and `APPROVED_SMTP_HOSTS` are set on Staging |
| `payment-gateway` (**not deployed**) | `verify_jwt = false` *(intentional: Razorpay webhook uses HMAC; customer calls verify `auth.getUser`)* | Per-key rate limiter (`10/60s`), fail-closed CORS allowlist, DB-authoritative balance only, redacted JSON event logs (`logPaymentEvent`), HMAC webhook + server verify | Fails closed OFF (`checkoutReady=false`) | **Do not deploy** until Steps `112`/`114` + Razorpay **test-mode** secrets are set (`PAYMENTS_ENABLED=false` initially) |
| `whatsapp-messaging` (**not deployed**) | `verify_jwt = false` *(intentional: Meta `X-Hub-Signature-256` HMAC + verify token + `WHATSAPP_DISPATCH_TOKEN`)* | Timing-safe HMAC verification, STOP opt-out recording, no message content or phone numbers logged | Fails closed OFF (`sendingReady=false`) | **Do not deploy** until sandbox Meta credentials & `WHATSAPP_DISPATCH_TOKEN` are set (`WHATSAPP_ENABLED=false` initially) |

## 3. Owner Secret Checklist — Staging (`--remote=uygidabjpzbcmmgwnrku`)
Set via Supabase Dashboard → Edge Functions → Secrets or `supabase secrets set --remote=uygidabjpzbcmmgwnrku ...` (never commit values):
1. `BACKUP_ENCRYPTION_KEY` (32+ random bytes; keep separate offline copy for recovery!)
2. `ALLOWED_ORIGINS` (exact comma-separated origins, e.g. `https://staging.antharikshatrekkers.com,http://localhost:5173` — never `*`)
3. `SMTP_SECRET` + `APPROVED_SMTP_HOSTS` (for staging email tests only; use sandbox/test inbox)
4. *(Optional Payment sandbox)* `PAYMENTS_ENABLED=false` initially, `PAYMENT_PROVIDER=razorpay`, `RAZORPAY_KEY_ID` (`rzp_test_*`), `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
5. *(Optional WhatsApp sandbox)* `WHATSAPP_ENABLED=false` initially, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_DISPATCH_TOKEN`

## 4. Production Note
- **Zero Production deployments attempted.** Production (`nyeuhreixmpajemmhhwb`) lacks `payment_gateway_*` and `whatsapp_settings` tables completely.

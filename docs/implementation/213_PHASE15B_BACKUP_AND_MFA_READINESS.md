# 213 — Phase 15B-1 Backup, MFA & Edge Function Prerequisites

- **Date:** `2026-12-25`
- **Hosted Changes:** **NONE**

## 1. Staging Backup Readiness (Task 5) — **`BLOCKED`**
Evidence source: `supabase backups list --remote=uygidabjpzbcmmgwnrku` (and identical check on Production `nyeuhreixmpajemmhhwb`).

| Field | Staging (`uygidabjpzbcmmgwnrku`) | Production (`nyeuhreixmpajemmhhwb`) |
|---|---|---|
| Region | `ap-southeast-2` | `ap-southeast-2` |
| `walg_enabled` | `true` | `true` |
| `pitr_enabled` | **`false`** | **`false`** |
| Listed Backups (`backups[]`) | **`[]` (`0` backups)** | **`[]` (`0` backups)** |
| Backup Timestamp | **None available** | **None available** |
| Recovery Capability | **Unverified / manual export only** | **Unverified / manual export only** |
| Retention Info | Not configured (Free tier) | Not configured (Free tier) |

- **Status:** **`BLOCKED`** — no automated snapshot timestamp exists to prove rollback before running `104 → 116`. Owner must either take a manual logical snapshot/export OR explicitly accept non-production Staging risk in writing before Phase 15B-2 executes.

## 2. Step 112 MFA Readiness (Task 6) — **`READY (No Lockout Risk for Owner)`**
Evidence source: strictly non-PII read-only join of `public.admin_role_assignments` + `auth.mfa_factors` (`MFA_STG_FIXED_EXIT=0`):

| Environment | `role_key` | `is_active` | `has_verified_mfa` | `verified_factor_count` | `factor_types` |
|---|---|---|---|---|---|
| **Staging (`uygidabjpzbcmmgwnrku`)** | `super_admin` | `true` | **`true`** | **`1`** | **`totp`** |
| **Production (`nyeuhreixmpajemmhhwb`)** | `1` assignment | `active` | **`true`** | **`2`** | *(verified via count query)* |

- **Owner Lockout Assessment:** Staging's sole active `super_admin` **already has a verified TOTP factor enrolled**. Step `112` (`admin_mfa_satisfied` + `aal2`) will **not** lock out the owner as long as the owner retains access to their authenticator app (or recovery codes).
- **Gap:** There is **no separate test admin account** on Staging (`1` total assignment). Create a non-owner test admin only if multi-role testing is required.
- **Safe Recovery Procedure:** Store Supabase recovery codes offline; if a device is lost, owner retains Dashboard access to reset/unenroll a factor via Supabase Auth without disabling RLS or modifying Production.

## 3. Edge Function Required Environment Secret Names (Task 8 — Names Only)
Scanned all `.ts` files under `supabase/functions/` (zero values inspected or printed). Currently **0 app-level secrets** are set on either project (only the 7 Supabase-managed defaults exist).

| Function | Currently Deployed | App-Level Env / Secret Names Referenced in Source | Supabase Defaults (Present) |
|---|---|---|---|
| `admin-secure-ops` | Staging `v2` / Prod `v1` | `ADMIN_SITE_URL`, `ALLOWED_ORIGINS`, `APPROVED_SMTP_HOSTS`, `BACKUP_ENCRYPTION_KEY`, `PUBLIC_SITE_URL`, `SMTP_SECRET` | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |
| `payment-gateway` | **Not deployed** | `ALLOWED_ORIGINS`, `PAYMENT_PROVIDER`, `PAYMENTS_ENABLED`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |
| `whatsapp-messaging` | **Not deployed** | *(Reads config via DB + handler env; verify `WHATSAPP_ENABLED`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_DISPATCH_TOKEN` inside `whatsappConfig()`)* | `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL` |

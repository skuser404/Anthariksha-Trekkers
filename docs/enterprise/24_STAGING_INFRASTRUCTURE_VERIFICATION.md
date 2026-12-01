# Staging Infrastructure Verification — Anthariksha Trekkers

**Verification Date:** 2026-11-26  
**Phase:** Phase C — Staging Infrastructure Parity & Environment Isolation (Read-Only)  
**Target Staging Project:** `uygidabjpzbcmmgwnrku` (`Anthariksha Trekkers Staging`, region `ap-southeast-2`, Postgres `17.12.0.002`, status `ACTIVE_HEALTHY`)  
**Production Project (`Untouched`):** `nyeuhreixmpajemmhhwb` (`ap-southeast-2`)  
**Excluded Unrelated Project:** `flvnsahhclwqkonvmplu`

---

## 1. Environment Isolation & `.env.staging.local` Audit

| Check | Result | Observed Evidence |
|---|---|---|
| Git Ignore Status | **PASS** | `git check-ignore -v .env.staging.local` matched `.gitignore:12:.env.*.local`. |
| Production Ref Exclusion | **PASS** | Does not contain `nyeuhreixmpajemmhhwb` or `flvnsahhclwqkonvmplu`. |
| `VITE_APP_ENV` | **PASS** | Set to `staging` in `.env.staging.local`. |
| Secret Hygiene | **PASS** | Zero secret keys printed or committed; `.env.staging.local` only sets `VITE_SUPABASE_ANON_KEY`, `VITE_APP_ENV`, `VITE_SUPABASE_URL`, `VITE_GOOGLE_AUTH_ENABLED`, `VITE_PLATFORM_PROVIDER`. |
| **Staging Project Ref Match (`GAP-01`)** | **BLOCKER — AWAITING APPROVAL** | `.env.staging.local` has `VITE_SUPABASE_URL=https://uygidabjpzbcmngwnrku.supabase.co` (`...mn...`), which fails DNS resolution (`ENOTFOUND`), whereas the live Staging project returned by Supabase MCP is **`uygidabjpzbcmmgwnrku`** (`...mm...`) and `VITE_EXPECTED_SUPABASE_REF` is not yet set in `.env.staging.local`. Per audit rules, `.env.staging.local` was left unmodified until owner approval. |
| Production Build Guard (`npm run build:production`) | **PASS** | Built cleanly in `17.24s` (`dist/` generated with `0` `.map` files). `npm run build:staging` was intentionally withheld until `.env.staging.local` ref typo correction is approved. |

---

## 2. Live Staging Project Inspection (`uygidabjpzbcmmgwnrku` — Read-Only)

Verified via read-only Supabase MCP queries and `/auth/v1/settings` public check:

1. **Database & Extensions Baseline:**
   - `public` schema base tables: `0` (*clean slate — awaiting Phase E SQL execution*).
   - `auth.users` count: `0`.
   - `pgcrypto` extension installed: `true`.
   - Security Advisor (`get_advisors(security)`): `lints: []` (`0` advisories).
2. **Storage Buckets (`storage.buckets`):**
   - `gallery-images` (`public: true`, limit `5242880` bytes / 5 MB, allowed MIME: `image/jpeg`, `image/png`, `image/webp`)
   - `hero-images` (`public: true`, limit `5242880` bytes / 5 MB, allowed MIME: `image/jpeg`, `image/png`, `image/webp`)
   - `trek-images` (`public: true`, limit `5242880` bytes / 5 MB, allowed MIME: `image/jpeg`, `image/png`, `image/webp`)
   - `storage.objects` RLS policies: `[]` (`0` policies yet — `SETUP_ALL.sql` lines `542-567` will create `Public images read`, `Admin images write`, `Admin images update`, `Admin images delete` upon Phase E execution).
3. **Authentication Providers (`/auth/v1/settings`):**
   - `external.email`: `true`
   - `external.google`: `true`
   - *Pending Manual Dashboard Check:* Supabase Auth `Site URL`, Redirect URLs (`http://localhost:5173/**`, `http://localhost:4175/**`), and Leaked Password Protection (`HaveIBeenPwned`) toggle require confirmation in the Supabase Dashboard (`Authentication -> URL Configuration` & `Security`), as Auth admin write settings are outside read-only SQL/public inspection.
4. **Edge Functions & Local CLI State:**
   - Deployed Edge Functions on `uygidabjpzbcmmgwnrku`: `0` (`admin-secure-ops` pending Phase F deployment after explicit approval).
   - Workstation CLI check: `node` (`C:\Program Files\nodejs\node.exe`), `npm`, and `git` are installed; `supabase` CLI and `psql` are **MISSING** locally (Supabase MCP `deploy_edge_function` and `apply_migration`/`execute_sql` are available when approved, whereas Dashboard or CLI login is needed for Edge Function secrets).

---

## 3. Required Pre-Execution Secrets & Dashboard Checklist (No Secret Values Stored Here)

Before Phase F Edge testing and live Admin login on Staging:
1. Approve correcting `.env.staging.local`:
   - `VITE_SUPABASE_URL=https://uygidabjpzbcmmgwnrku.supabase.co`
   - `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`
2. Configure **test/sandbox-only** Edge Function secrets on `uygidabjpzbcmmgwnrku` (never reuse Production credentials):
   - `SMTP_SECRET` (sandbox SMTP / test app credential)
   - `BACKUP_ENCRYPTION_KEY` (dedicated Staging AES-256-GCM key, >= 32 bytes)
   - `APPROVED_SMTP_HOSTS` (e.g., `smtp.resend.com` or approved sandbox SMTP host)
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (automatically injected by Supabase Edge runtime; custom secrets set only for SMTP/Backup)
3. Confirm Staging Dashboard Auth URLs:
   - Site URL: `http://localhost:5173` (or dedicated Staging preview origin)
   - Additional Redirect URLs: `http://localhost:5173/**`, `http://localhost:4175/**`
   - Enable Leaked Password Protection (`HaveIBeenPwned`) & TOTP MFA for Staging admin verification.

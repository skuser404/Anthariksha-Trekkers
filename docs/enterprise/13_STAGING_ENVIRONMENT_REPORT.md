# Staging Environment Isolation & Setup Report

**Prepared:** 2026-11-26  
**Production Supabase Project:** `nyeuhreixmpajemmhhwb` (*Anthariksha Trekkers's Project*, `ap-southeast-2`, Postgres `17.11.0.003` — **UNTOUCHED**)  
**Other Observed Project in Org:** `flvnsahhclwqkonvmplu` (*Anthariksha Trekkers's TK*, `ap-northeast-1` — unrelated ticketing database)  
**Current Staging Status:** **STOPPED — Dedicated Staging Supabase Project Not Yet Provisioned**

---

## 1. Three-Environment Separation Architecture

| Setting / Secret Scope | Development (Local) | Staging (Isolated Verification) | Production (`nyeuhreixmpajemmhhwb`) |
|---|---|---|---|
| **Env Files / Hosting Scope** | `.env.local` (ignored by Git) | `.env.staging.local` (template: `.env.staging.example`) + Preview Deploy | Vercel Production Env (template: `.env.production.example`) |
| **Supabase Project Ref** | Ephemeral dev sandbox OR dedicated dev ref | New dedicated `<STAGING_REF>` (`ap-southeast-2`, Postgres 17) | `nyeuhreixmpajemmhhwb` (`ap-southeast-2`, Postgres 17) |
| **Client Public Keys (`VITE_*`)** | Separate Dev URL + Anon Key | Separate Staging URL + Anon Key | Production URL + Anon Key |
| **Server-Side Service Role Key** | Local / Dev CI secret only | Stored ONLY in Staging server/CI secrets (never browser `.env`, never reused from Prod) | Stored ONLY in Supabase Edge / Production Ops Vault |
| **Edge Function Deployment** | Local / Dev test | `supabase functions deploy admin-secure-ops --project-ref <STAGING_REF>` | Held until Staging passes + Owner Cutover Approval |
| **SMTP & Backup Encryption Keys** | Sandbox / Ethereal / Resend test mode | Separate test-only `SMTP_SECRET` & 32+ char `BACKUP_ENCRYPTION_KEY` | Dedicated production SMTP key & separate rotated `BACKUP_ENCRYPTION_KEY` |
| **Database Seed / PII Policy** | Synthetic dummy data only | Synthetic dummy treks, coupons, and 6 role-test admin accounts ONLY (**zero production PII**) | Live business records |

Notice: [.gitignore](../../.gitignore) has been updated to exclude `.env.staging`, `.env.staging.local`, `.env.development`, `.env.development.local`, `.env.production`, and `.env.production.local` (preserving `!.env*.example`).

---

## 2. Exact Owner-Facing Setup Instructions (Before Resuming Staging Validation)

Because no dedicated Staging Supabase project or Supabase Branch exists in organization `ijktcjjmsiffrciekiha` (*Anthariksha Trekkers*), complete Steps A–F below and supply `<STAGING_REF>` + credentials before SQL/Edge/security execution resumes:

### Step A — Create Isolated Staging Supabase Project
1. Sign in to Supabase Dashboard -> Organization **Anthariksha Trekkers** (`ijktcjjmsiffrciekiha`).
2. Click **New Project**:
   - **Name:** `Anthariksha Trekkers Staging`
   - **Region:** `ap-southeast-2` (Sydney — matches production `nyeuhreixmpajemmhhwb`)
   - **Database Password:** Generate a unique strong password (different from production).
3. Record the generated **Project Reference ID (`<STAGING_REF>`)**, **Project URL (`https://<STAGING_REF>.supabase.co`)**, **Publishable/Anon Key**, and **Service Role Key** (keep Service Role confidential; never paste into `VITE_*` variables).

### Step B — Configure Staging Storage Buckets (Mirror Production Parity)
Create these three public buckets in Staging (`Storage -> New bucket`, matching live `nyeuhreixmpajemmhhwb` limits verified via `storage.buckets`):
1. `gallery-images` — Public: `true`, File size limit: `5242880` (5 MB), Allowed MIME types: `image/jpeg, image/png, image/webp`
2. `hero-images` — Public: `true`, File size limit: `5242880` (5 MB), Allowed MIME types: `image/jpeg, image/png, image/webp`
3. `trek-images` — Public: `true`, File size limit: `5242880` (5 MB), Allowed MIME types: `image/jpeg, image/png, image/webp`

### Step C — Configure Staging Google OAuth & Redirect URLs
1. In **Google Cloud Console** (or a separate Staging OAuth Client ID recommended):
   - Add Authorized JavaScript Origins: `http://localhost:5173`, `https://staging.YOUR-DOMAIN`
   - Add Authorized Redirect URI: `https://<STAGING_REF>.supabase.co/auth/v1/callback`
2. In **Staging Supabase Dashboard -> Authentication -> Providers -> Google**:
   - Enter Staging OAuth Client ID & Secret.
3. In **Staging Supabase Dashboard -> Authentication -> URL Configuration**:
   - **Site URL:** `http://localhost:5173` (or dedicated Staging Preview URL)
   - **Redirect URLs:**
     - `http://localhost:5173/**`
     - `http://localhost:4175/**`
     - `https://staging.YOUR-DOMAIN/**` (include `/login`, `/login?mode=recovery`, `/control-room`)
4. In **Staging Supabase Dashboard -> Authentication -> Attack / Password Security**:
   - Enable **Leaked Password Protection** (`HaveIBeenPwned`) so staging matches security baseline.

### Step D — Prepare Server-Only Edge Function Secrets (Test Credentials Only)
Run only after linking `<STAGING_REF>`:
```powershell
supabase link --project-ref <STAGING_REF>
supabase secrets set --project-ref <STAGING_REF> `
  SMTP_SECRET="<TEST_ONLY_RESEND_OR_SANDBOX_SMTP_KEY>" `
  BACKUP_ENCRYPTION_KEY="<RANDOM_STAGING_ONLY_32_CHAR_HEX_SECRET>"
```
Configure `email_settings` in Staging with a sandbox relay or verified Resend test domain so no real customer inbox receives test dispatches.

### Step E — Provide Staging Config & Explicit Approval to Continue
Once ready, reply with:
1. Staging `Project Ref` (`<STAGING_REF>`) & `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` (or save locally in `.env.staging.local` cleanly).
2. Explicit confirmation approving:
   - Sequential SQL execution on `<STAGING_REF>`: `SETUP_ALL.sql` -> `UPGRADE_PLATFORM.sql` -> `Stage 3` -> `Stage 4` -> `Stage 5` -> `Stage 6`
   - Deployment of Edge Function `admin-secure-ops` onto `<STAGING_REF>`
   - Creation of synthetic role test accounts and synthetic test trek/coupon rows in `<STAGING_REF>`.

---

## 3. Production Go / No-Go Decision

**NO-GO for Production Migration (`nyeuhreixmpajemmhhwb`)** — blocked cleanly at Staging Environment Provisioning.

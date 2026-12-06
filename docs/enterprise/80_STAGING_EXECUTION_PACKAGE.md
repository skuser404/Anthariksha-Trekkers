# Anthariksha Trekkers — Final Staging Execution Package (`uygidabjpzbcmmgwnrku`)

**Prepared:** `2026-12-06`  
**Target Environment:** **STAGING ONLY** — `Anthariksha Trekkers Staging` (`uygidabjpzbcmmgwnrku` / `https://uygidabjpzbcmmgwnrku.supabase.co`)  
**Prohibited Target:** `nyeuhreixmpajemmhhwb` (**Production** — untouched, never run Staging SQL or Staging builds against it)  
**Baseline Verified on Staging (`2026-12-06`):** `63` `public` tables present (Steps **01–22** only), `public.treks` = **`28` rows (`rls_enabled = true`)**, Steps **23–42** NOT yet applied remotely.  
**Hold Gate:** **No remote SQL executed · No Edge Functions deployed · No frontend deployed · No Git commits or pushes performed · Awaiting explicit owner go-ahead.**

---

## 1. Environment, Safety & Schema Verification Summary

1. **Staging Project Confirmation:**
   - `.env.staging.local` targets `VITE_SUPABASE_URL=https://uygidabjpzbcmmgwnrku.supabase.co` (`uygidabjpzbcmmgwnrku`).
   - `.env.local` targets Production (`nyeuhreixmpajemmhhwb`), which Vite `--mode staging` ignores in favor of `.env.staging` / `.env.staging.local`.
2. **28 `public.treks` Record Preservation:**
   - Verified read-only on Staging (`public.treks`: `28` rows, RLS enabled).
   - Migrations `33`, `35`, `37`, `39`, `41` all include explicit `>= 28` or exact `= 28` trek count guards, and verification scripts `34`, `36`, `38`, `40`, `42` each fail if treks are missing.
3. **Canonical Theme Payload Validator Parity (Step 37 ≡ Step 41):**
   - Both `ANTHARIKSHA_STAGING_SQL/37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql` and `ANTHARIKSHA_STAGING_SQL/41_SEASONAL_THEME_AUTOMATION_MIGRATION.sql` define identical `public._validate_theme_payload(p jsonb)` contracts matching `buildThemePayload()` (`src/lib/themeCore.js`) across all **13 canonical keys**:
     `name`, `occasion`, `category`, `priority`, `timezone`, `date_confirmed`, `recurrence_rule`, `description`, `tokens`, `sanitized_css`, `banner_message`, `hero_image_override`, `experience_config`.
   - Allows `https://` URLs and curated `/images/...` paths (rejecting `.svg` and `..`), rejects control/angle-bracket markup, and names offending keys (`Theme payload contains unsupported field(s): %`).
4. **Step 42 Complete Verification Coverage (`ANTHARIKSHA_STAGING_SQL/42_SEASONAL_THEME_AUTOMATION_VERIFICATION.sql`):**
   - Runs inside `BEGIN; ... ROLLBACK;` with **21 PASS/FAIL checks (`01`–`15`, `15b`, `15c`, `16`–`19`)** verifying `28` treks, RLS and zero `anon` table access, `20` Step 41 `SECURITY DEFINER` routines pinning `search_path = pg_catalog, pg_temp`, all `12` admin RPCs denying `anon` while exposing `get_site_theme_state()` and `get_effective_site_theme(timestamptz)`, non-permanent manual constraint, 46 calendar entries, Christmas (`20 Dec → 3 Jan IST`) and Pongal (`14 Jan → 18 Jan IST`) windows, canonical 13-key `_validate_theme_payload(jsonb)`, and all **8 Step 37 columns + 14 Step 41 public RPC signatures**.
5. **Visual Asset Register Verification (`docs/enterprise/VISUAL_ASSET_INVENTORY_AND_LICENCE_REGISTER.md`):**
   - Records local path, destination/subject, Wikimedia Commons `source_page_url` (for all 23 real destination/trek photos), photographer/creator, commercial-safe licence (`CC0`, `Public domain`, `CC BY`, `CC BY-SA`), formatted attribution line, dimensions/byte size, download/generation date, and explicit `AI-Generated` flag (`10` bespoke festival hero scenes in `public/images/festivals/`).
6. **Non-Mutation Confirmation (`2026-12-06`):**
   - Branch `main`: `0` commits ahead, `0` commits behind remote (`git rev-list --left-right --count @{u}...HEAD` = `0 0`); zero pushes, zero production SQL, zero remote Staging SQL, zero Edge deploys, zero Vercel deploys, zero credentials printed or exposed.

---

## 2. Pre-Flight Read-Only Check (Run First in Staging SQL Editor `uygidabjpzbcmmgwnrku`)

Open **Supabase Dashboard → SQL Editor** for `uygidabjpzbcmmgwnrku` (**verify URL contains `uygidabjpzbcmmgwnrku`, NEVER `nyeuhreixmpajemmhhwb`**) and run this read-only inspection first:

```sql
select
  current_database() as db,
  (select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')) as public_tables,
  (select count(*) from public.treks) as treks_count,
  to_regclass('public.site_theme_drafts') is not null as step20_present,
  to_regprocedure('public._apply_approved_site_theme(text,jsonb)') is not null as step22_present,
  to_regclass('public.booking_enquiries') is not null as step33_present,
  to_regclass('public.trek_departures') is not null as step35_present,
  to_regclass('public.theme_activation_history') is not null as step37_present,
  to_regprocedure('public.get_site_theme_state()') is not null as step41_present;
```

Expected pre-migration readout: `treks_count = 28`, `step20_present = true`, `step22_present = true` (or check if Step 22 dual-approval fix was applied; if `false` and desired, run `22_DUAL_APPROVAL_THEME_ACTIVATION_FIX.sql` first), and `step33..step41 = false`.

---

## 3. Exact Migration Execution Order, Expected Output & Rollback (`Steps 33 → 42`)

> [!CAUTION]
> **Run ONE `.sql` file per SQL Editor execution in exact order.** Stop immediately if any `MIGRATION` raises an error (every `MIGRATION` wraps DDL in `BEGIN; ... COMMIT;` and rolls back atomically on failure) or if any `VERIFICATION` check shows `FAIL`.  
> *(Note: State Tourism scripts `23–32` cover normalized state hubs/itineraries and do NOT block `33–42`; if deploying all State Tourism hubs simultaneously, run `23 → 32` before `33`.)*

| Order | File (`ANTHARIKSHA_STAGING_SQL/`) | Mode | Dependencies | Expected Output / Notices | Rollback Considerations |
|---|---|---|---|---|---|
| **1** | `33_BOOKING_TICKETING_INVOICING_MIGRATION.sql` | `MIGRATION` (`BEGIN..COMMIT`) | `01–22` (`treks=28`, `profiles`, `bookings`, `audit_log`, `terms_documents`, `email_*`, `admin_mfa_satisfied()`, `has_admin_permission()`, `pgcrypto`) | Notice `STEP33_STORAGE_APPLIED` (or `STEP33_STORAGE_NOTICE` → verify `booking-documents` private bucket in Storage) + **`STEP33_BOOKING_TICKETING_MIGRATION_COMMITTED (11 tables hardened + RPCs + 28 treks intact).`** | Commented rollback block at EOF of Step `33`. **Must roll back `35` & `39` first**; drops added ticketing RPCs/tables while keeping `public.treks` & users intact. |
| **2** | `34_BOOKING_TICKETING_VERIFICATION.sql` | `READ_ONLY` | Step `33` committed | Returns **6 rows** (`SCHEMA_AND_RLS`, `RPCS_SECURITY`, `TAX_AND_CONNECTORS`, `EMAIL_TEMPLATES`, `TREKS_28_PRESERVED`, `STORAGE_BUCKET`), all **`PASS`** (note: check `STORAGE_BUCKET` row if `STEP33_STORAGE_NOTICE` fired). | Read-only (no rollback). |
| **3** | `35_OPERATIONS_MANAGEMENT_MIGRATION.sql` | `MIGRATION` (`BEGIN..COMMIT`) | `01–22` + **`33`** (`bookings`, `booking_payments`, `invoices`, `email_events`, `fn_can_view_ticketing()`, `fn_can_manage_ticketing()`) | Final notice: **`STEP35_OPERATIONS_MANAGEMENT_COMMITTED (28 treks preserved)`**. | Commented rollback at EOF of Step `35`. **Must roll back `39` first** and restore Step `33`'s original `admin_record_payment()` if rolling back `35` independently. |
| **4** | `36_OPERATIONS_MANAGEMENT_VERIFICATION.sql` | `READ_ONLY` | Step `35` committed | Returns **8 rows** (`ord 1..8`, incl. `TREKS_28_PRESERVED`, `OPS_TABLES_CREATED_RLS_ZERO_ANON`, `TWELVE_PRE_TREK_TEMPLATES_SEEDED`, `NO_PLAINTEXT_GMAIL_PASSWORDS_IN_SENDER_TABLE`, `SECURITY_DEFINER_RPCS_PINNED`, `LEADS_NOT_PROMOTED_TO_CONTROL_ROOM_ADMIN`, etc.), all **`PASS`**. | Read-only (no rollback). |
| **5** | `37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql` | `MIGRATION` (`BEGIN..COMMIT`) | `05`, `16`, `20`, `22` (`site_themes`, `site_theme_drafts`, `_valid_theme_tokens`, `_theme_publisher_ok`, `_theme_draft_for_live`, `_require_admin_step_up`, `_audit`, `treks>=28`) | Commit + notice **`STEP37_PG_CRON_SCHEDULED`** (or **`STEP37_PG_CRON_OPTIONAL_SKIP`** / **`STEP37_PG_CRON_NOTICE`** if `pg_cron` is absent — non-blocking). Also installs canonical 13-key `_validate_theme_payload(jsonb)`. | **Must roll back `41` first.** Drop `theme_activation_history`, `admin_schedule_site_theme_v2`, `admin_set_theme_archive_status`, `get_effective_site_theme`, `sync_scheduled_site_themes`, unschedule `anth-sync-seasonal-themes` cron if registered, and re-run Step `20`/`22` if reverting completely. |
| **6** | `38_SEASONAL_EXPERIENCE_ENGINE_VERIFICATION.sql` | `READ_ONLY` | Step `37` committed | Returns **6 rows** (`1. 28 treks preserved` … `6. backward-compat`), all **`PASS`**. | Read-only (no rollback). |
| **7** | `39_TREK_LEAD_LIFECYCLE_AND_EMAIL_HARDENING.sql` | `MIGRATION` (`BEGIN..COMMIT`) | **`33` + `35`** (`trek_lead_profiles`, `trek_lead_assignments`, `email_events`, `treks>=28`) | Commits transaction cleanly; prints optional `STEP39_PG_CRON_NOTICE` only if `pg_cron` is restricted. | Drop `anth_lead_assignment_notify_trg`, `anth_lead_profile_revocation_trg`, `anth_departure_change_notify_trg`, `revoke_expired_trek_lead_assignments(timestamptz)`, and restore Step `33` `email_events` constraint if reverting. |
| **8** | `40_TREK_LEAD_AND_EMAIL_VERIFICATION.sql` | `READ_ONLY` | Step `39` committed | Returns **4 rows** (`1. 28 treks preserved`, `2. email_events_status_v2_chk`, `3. revoke_expired_trek_lead_assignments`, `4. Backend lead lifecycle notification triggers`), all **`PASS`**. | Read-only (no rollback). |
| **9** | `41_SEASONAL_THEME_AUTOMATION_MIGRATION.sql` | `MIGRATION` (`BEGIN..COMMIT`) | `16`, `20`, `22`, **`37`** (`site_themes`, `site_theme_drafts`, `theme_activation_history`, `treks>=28`) | Notice `STEP41_NO_PERMANENT_ACTIVATION` (or `STEP41_CONVERTED_PERMANENT_ACTIVATION`), plus final **`STEP41_OK: seasonal theme automation installed (calendar entries: 46).`** (or >=46). | Exact numbered rollback procedure at EOF (`41` L1186–1210): drop 3 Step 41 tables, drop Step 41 functions, drop `site_themes_status_v3_chk` / restore `site_themes_status_v2_chk` and Step `37` functions cleanly. |
| **10** | `42_SEASONAL_THEME_AUTOMATION_VERIFICATION.sql` | `VERIFICATION` (`BEGIN..ROLLBACK`) | Step `41` committed | First result set: **21 rows** (`01`–`15`, `15b`, `15c`, `16`–`19`), all **`PASS`**. Second result set: informational `effective_now` + `next_change_at`. Ends with `ROLLBACK`. | Self-rolling-back (`ROLLBACK` at EOF; zero persistent changes). |

---

## 4. Staged Frontend & Edge Deployment Packages (Prepared Locally — NOT Deployed)

### 4A. Frontend Staging Bundle (`dist/`)
- **Build Command Run (`task-5433`):** `npm run build:staging` (`vite build --mode staging`, targeting `https://uygidabjpzbcmmgwnrku.supabase.co` via `.env.staging.local`).
- **Bundle Output on Disk:** `dist/` (`2,078` modules, built in `33.40s`, CSS `145.27 kB`, main `index-dLg0kPX0.js` `674.35 kB`, `AdminRouter-BS9cQcgi.js` `567.95 kB`).
- **Static Media Included (`dist/images/`):**
  - `festivals/*.jpg` (10 panoramic festival heroes)
  - `destinations/*.jpg` (16 Wikimedia Commons state & international landscapes)
  - `treks/*.jpg` (7 Wikimedia Commons mountain/trail scenes)
  - `web/*.webp` (66 pre-existing 800w & 1600w WebP assets)
- **Deploy ONLY After Migration Approval:**
  ```powershell
  # Deploy ONLY to Staging preview target (never --prod unless separately approved after full Staging sign-off)
  vercel deploy --prebuilt   # or git branch preview deploy targeting Staging host
  ```

### 4B. Edge Function Staging Package (Commands Ready — NOT Executed)
```bash
# Confirm Supabase project link is Staging ONLY before running:
supabase secrets set --project-ref uygidabjpzbcmmgwnrku ADMIN_SITE_URL=https://<your-staging-host>
supabase secrets set --project-ref uygidabjpzbcmmgwnrku ALLOWED_ORIGINS=https://<your-staging-host>
# Deploy Edge Function(s) only after SQL Steps 33–42 commit:
supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku
```

---

## 5. Post-Migration Authenticated Staging QA Checklist (`super_admin` + MFA / AAL2)

Execute in Staging Control Room (`/control-room`) only **after** SQL `33 → 42` commit, `admin-secure-ops` is deployed to `uygidabjpzbcmmgwnrku`, and the Staging `dist/` bundle is live:

1. **Authentication & Step-Up Gate:**
   - [ ] Sign in to Staging `/control-room` with `super_admin` account.
   - [ ] Complete TOTP MFA challenge (`AAL2`) and confirm recovery codes status passes (never bypass).
   - [ ] Verify non-super admin role (e.g., `content_admin`) sees read-only explanation in **Live theme mode** and cannot click **Publish Draft**, **Activate Live**, **Return to Automatic**, **Pause Automatic**, or **Set Manual Override** directly (routes to dual-approval queue instead).
2. **Pre- vs Post-Migration Behavior in Theme Studio:**
   - [ ] Confirm the pre-migration warning banner (`data-testid="theme-migration-alert"`) and `Steps 37 → 42` block **disappear** once Step 41 is active and `get_site_theme_state()` succeeds.
   - [ ] Confirm `Live theme mode` panel renders server decision badge (`Automatic` / `Manual override` / `Automatic paused`), server `IST` clock comparison, and `Next change`.
3. **Save Draft, Schema Validation & Local Preview:**
   - [ ] Select **Christmas + New Year Grand Celebration** → confirm hero backdrop `/images/festivals/christmas-himalayan-hero.jpg`, 8 category cards, 6 state cards, and `Experience Sandbox Preview` load with zero `"Section Flow"` text.
   - [ ] Edit `Occasion Banner Message` → click **Save Draft** → confirm success toast (`Draft saved for "Christmas + New Year Grand Celebration". The public site is unchanged.`) and **zero** `"Theme payload contains an unsupported field."` errors.
   - [ ] Click **Live Session Preview** (`/`), **Desktop 1440×900**, **Tablet 820×1180**, **Mobile 390×844**, and **Compare A | B** → verify browser-only preview switches cleanly while incognito/another browser still sees the untouched public theme.
4. **Publish Draft, Schedule & 7-Day Manual Override Cycle (with Step-Up MFA):**
   - [ ] Click **Publish Draft (Step-Up)** → complete step-up MFA prompt → confirm content updates without making the theme live early.
   - [ ] Open **Schedule (IST)** tab → set a future IST window (e.g., `14 Jan 2027 → 18 Jan 2027`) for **Pongal Harvest Celebration** → save calendar/schedule → verify priority/conflict indicator works and verify public site outside window remains untouched.
   - [ ] Click **Activate Live (Step-Up)** on **Christmas + New Year Grand Celebration** (leave Expiration End blank to test the **7-day override**) → confirm dialog shows exact IST expiry `7 days` ahead → complete step-up MFA → confirm **Activation & Scheduler History** logs `by <admin email>` + `manual_override` and `/` immediately switches to Christmas across Desktop/Tablet/Mobile.
   - [ ] Switch to **Pongal Harvest Celebration** → test `Set Manual Override` with a short 2-minute future expiry → verify public site shows Pongal immediately, then **automatically rolls back** cleanly to Automatic/Default once expiry passes without manual reload.
   - [ ] Test **Pause Automatic**, **Restore Default**, **Return to Automatic**, and **Rollback Default** + confirm every transition appears in `theme_activation_history` and `audit_log` with step-up recorded.
   - [ ] Confirm legacy **Forest Standard** + an older pre-existing theme (`Christmas Pine & Mist` / `Diwali`) still render cleanly without broken styles or images.
5. **Booking, Operations & Trek Lead Smoke Verification (Steps `33–40`) & Final DB Sanity:**
   - [ ] Verify public booking enquiry flow on `/experiences/kudremukh`, Admin ticketing/payment/PDF receipt in Control Room, Group Updates template preview, and `/trek-lead` sign-in isolation (`2` leads scoped to separate departures).
   - [ ] Confirm `select count(*) from public.treks;` on Staging remains exactly **`28`**.

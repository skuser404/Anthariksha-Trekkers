# Anthariksha Trekkers — Manual Staging SQL Execution Guide

**Package Location:** `ANTHARIKSHA_STAGING_SQL/` (all files sit directly inside this single folder — no subfolders)  
**Target Environment:** **STAGING ONLY** — `Anthariksha Trekkers Staging` (`uygidabjpzbcmmgwnrku`)  
**Strictly Prohibited:** `nyeuhreixmpajemmhhwb` (**Production** — NEVER paste or run any file from this folder there)

## Current Staging State

- **Steps 01–14 are COMPLETED on staging** (Stages 4–6, least-privilege remediation, and the step 11–13 hardening). Step 10 verified the **49-table** Stage 1–6 schema; steps 11–14 were applied and verified on top of it. The staging database holds **28 treks**, which every later step must preserve.
- **Do NOT re-run steps 01–14.** Their files stay in this folder as the record of what was applied. Re-running them is not part of any procedure below, and some of them would overwrite definitions that steps 15–17 replace.
- **Next pending work:** the Admin IAM steps **15 → 19**, run manually with an operator approval gate after each step.

---

## Simple Operator Workflow (For Every File)

```
OPEN FILE  →  COPY SQL (Ctrl+A, Ctrl+C)  →  OPEN SUPABASE SQL EDITOR (uygidabjpzbcmmgwnrku)
→  PASTE (Ctrl+V)  →  CLICK RUN  →  SAVE / SHARE RESULT FOR REVIEW  →  WAIT FOR GO-AHEAD
```

> [!CAUTION]
> **NEVER run multiple SQL files together in one SQL Editor tab.**  
> Supabase SQL Editor discards earlier result sets when multiple queries run at once, and each migration **must** be verified before the next step begins.

---

## Before Every Run: 15-Second Project Check

1. Check the browser address bar in Supabase Dashboard:
   - **MUST be:** `https://supabase.com/dashboard/project/uygidabjpzbcmmgwnrku/...`
   - **STOP immediately if it shows:** `nyeuhreixmpajemmhhwb`
2. Check line 2 of the `.sql` file you opened:
   - **`MIGRATION`** → Creates/modifies database objects (transactional `BEGIN; ... COMMIT;`). Only run after the previous verification passed.
   - **`READ_ONLY`** → Only reads PostgreSQL catalogs (`SELECT` only). Safe to run for verification.
   - **`MANUAL_ONE_TIME`** → Step 18 only. Requires the owner's explicit decision.

---

## Completed Steps 01–14 (record only — do not re-run)

| Step | File | What it applied |
|---|---|---|
| 01–02 | `01_STAGE4_PRIVACY_CONSENT_MIGRATION.sql`, `02_STAGE4_VERIFICATION.sql` | Stage 4 privacy / consent tables and RPCs |
| 03–04 | `03_STAGE5_CMS_MIGRATION.sql`, `04_STAGE5_VERIFICATION.sql` | Stage 5 CMS tables; trek extensions (28 treks preserved) |
| 05–06 | `05_STAGE6_ADMIN_MIGRATION.sql`, `06_STAGE6_VERIFICATION.sql` | Stage 6 RBAC, split admin policies (no automatic admin promotion) |
| 07–08 | `07_CROSS_STAGE_INTEGRATION_TESTS.sql`, `08_FINAL_SECURITY_AUDIT.sql` | Integration smoke test (rolled back) and pre-remediation audit |
| 09–10 | `09_LEAST_PRIVILEGE_REMEDIATION.sql`, `10_FINAL_STAGING_VERIFICATION.sql` | Least-privilege grants; 49-table verification |
| 11–14 | `11_…`, `12_…`, `13_…`, `14_STEPS_11_13_VERIFICATION.sql` | MFA / step-up binding, audit lockdown, consent-gated reviews, private group pictures |

If step 14 check 9 reported `BLOCKED` (storage owner), the step 13B storage policies are still outstanding. Ask before applying them: step 17B below supersedes them for the permission tiers but does not create the step 13 "Group pictures read" policy.

---

## Admin IAM — Steps 15 → 19 (staging only, one maintenance window)

Design: `docs/enterprise/57_ADMIN_IAM_INSPECTION_AND_DESIGN.md`. Reports: `docs/enterprise/58_ADMIN_IAM_IMPLEMENTATION_REPORT.md`, `docs/enterprise/59_IAM_STAGING_REMEDIATION_REPORT.md`.

> **Deployment order matters.** After step 15 commits, admin data access needs the new admin frontend (it registers the session with `touch_admin_session()`); an old build is locked out (fail closed). Run 15 → 17, deploy the Edge Function, deploy the staging frontend build, then 18 and 19. Public pages are not affected.

### Step 14B — read-only state check (run first, changes nothing)

```sql
select
  (select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')) as public_tables,
  (select count(*) from public.treks)                                        as treks,
  to_regprocedure('public.admin_mfa_satisfied()') is not null                  as step11_present,
  to_regprocedure('public.moderate_trek_review(uuid,text,text)') is not null   as step12_present,
  to_regclass('public.trek_group_pictures') is not null                        as step13_present,
  to_regclass('public.admin_sessions') is not null                             as step15_already_applied;
```

Expected: `treks = 28`, `step11_present`/`step12_present`/`step13_present = true`, `step15_already_applied = false`. Record `public_tables` and share it. The 49-table baseline comes from step 10; step 13 adds `trek_group_pictures`, so `public_tables` may read 50. Do not "fix" the count; it is only a reference for the rollback. **STOP** if any expectation differs.

### Steps

| Step | Open This File | Type | Purpose | Expected Output | Gate |
|---|---|---|---|---|---|
| **15** | `15_ADMIN_IAM_CORE_MIGRATION.sql` | `MIGRATION` | Role tiers, 31 permissions, role templates, overrides, `has_admin_permission()`, server session registry (idle 30 min / max 8 h), AAL2 in the database, primary-admin guard. **Drops `ara_admin_manage`** (escalation fix). | Notice `STEP15_MIGRATION_COMMITTED`. | **STOP & share.** |
| **16** | `16_ADMIN_MEMBERS_ONBOARDING_RECOVERY_MIGRATION.sql` | `MIGRATION` | Invitations, onboarding, owner-only bootstrap function, audited member RPCs, recovery codes, rate limits, audit columns, `auth.*` triggers (1 required, 2 optional). | Final notice is exactly one of: `STEP16_MIGRATION_COMMITTED (all required and optional controls installed)`, `STEP16_MIGRATION_COMMITTED_WITH_OPTIONAL_GAPS`, or the **warning** `STEP16_MIGRATION_COMMITTED_WITH_REQUIRED_GAP`. | **STOP & share all notices.** See the step 16 gate. |
| **17** | `17_PERMISSION_POLICIES_AND_CONSENT_MIGRATION.sql` | `MIGRATION` | Exactly 58 permission RLS policies; publish guard (drafts for non-publishers, live rows locked); booking approval; group-picture consent reset on replacement; review approval needs `reviews.publish`; 5 storage policies; consent hardening. | Notice `STEP17_MIGRATION_COMMITTED (58 permission policies…)` and `STEP17_STORAGE_APPLIED: 5 …` **or** `STEP17_STORAGE_NOTICE` (then do 17B). | **STOP & share.** |
| **17B** | *(only if step 17 printed `STEP17_STORAGE_NOTICE`)* | Storage owner | The 5 storage policies below. | Policies listed under `storage.objects`. | **STOP & share.** |
| — | Edge Function + frontend | Deploy | See **Deploy commands**. | Function and site serve the new build. | **STOP & confirm.** |
| **18** | `18_IAM_BOOTSTRAP_PRIMARY_ADMIN.sql` | `MANUAL_ONE_TIME` | Designates the primary super administrator. Replace `__ADMIN_EMAIL__` / `__ADMIN_USERNAME__` **inside the SQL editor only**; never commit them. Run only with the owner's explicit go-ahead. | Notice `STEP18_BOOTSTRAP_DONE` + one readout row (`is_primary = true`, `require_mfa = true`). | **STOP & share.** |
| **19** | `19_IAM_VERIFICATION.sql` | `READ_ONLY` | 18 checks (check 18: a temporary password must be changed before any admin access). | `PASS` / `FAIL` / `BLOCKED` / `PENDING` / `ACCEPTED_RISK` / `NOT TESTED` per check. | **Share for sign-off.** Any `FAIL` blocks sign-off. |

### Step 16 gate — required vs optional Auth triggers

| Trigger | Class | If missing |
|---|---|---|
| `trg_admin_password_changed` on `auth.users` | **REQUIRED** | Notice `STEP16_REQUIRED_CONTROL_MISSING` and final warning `STEP16_MIGRATION_COMMITTED_WITH_REQUIRED_GAP`. Everything else is committed. Invited-admin onboarding **fails closed** (`password_verification_unavailable`), and password changes do not revoke admin sessions. |
| `trg_admin_mfa_factor_changed` on `auth.mfa_factors` | optional | `STEP16_OPTIONAL_AUDIT_TRIGGER_MISSING`. You lose the MFA enrol/remove audit rows and step-up revocation when a user removes their own factor. The Edge MFA-reset and recovery paths still revoke sessions. |
| `trg_admin_identity_linked` on `auth.identities` | optional | `STEP16_OPTIONAL_AUDIT_TRIGGER_MISSING`. You lose the identity-link audit rows. |

If the required trigger is missing: **STOP** and share the notice text. The owner decides one of:

1. **Preferred:** install the trigger with a role that the platform allows (re-run only the trigger block from step 16 section 12), then re-run step 19 (check 8 must be `PASS`).
2. **Explicit risk acceptance (owner only, documented):**
   ```sql
   update public.admin_security_settings set allow_onboarding_without_password_event = true where id = 1;
   ```
   This accepts "a password exists" as proof for onboarding. An invited account that already had a password could then finish onboarding without choosing a new one. Step 19 check 8 then reports `ACCEPTED_RISK`.

### Step 17B — storage policies (only if step 17 printed `STEP17_STORAGE_NOTICE`)

Run as the storage owner. Current Storage versions use `owner_id` (text); on older ones replace `owner_id = (select auth.uid())::text` with `owner = (select auth.uid())`. Step 17 already created `public.group_picture_path_in_use(text)`.

```sql
create policy "Group pictures perm insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'group-pictures' and public.has_admin_permission('gallery', 'upload')
    and name ~ '^group/[a-z0-9_-]{1,80}/[0-9]{4}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$');
create policy "Group pictures perm read" on storage.objects for select to authenticated
  using (bucket_id = 'group-pictures' and (public.has_admin_permission('gallery', 'delete')
    or (public.has_admin_permission('gallery', 'upload') and owner_id = (select auth.uid())::text)));
create policy "Group pictures perm delete" on storage.objects for delete to authenticated
  using (bucket_id = 'group-pictures' and (public.has_admin_permission('gallery', 'delete')
    or (public.has_admin_permission('gallery', 'upload') and owner_id = (select auth.uid())::text
        and not public.group_picture_path_in_use(name))));
create policy "Images perm insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('trek-images', 'gallery-images', 'hero-images')
    and (public.has_admin_permission('gallery', 'upload') or public.has_admin_permission('treks', 'edit')
         or public.has_admin_permission('cms', 'edit')));
create policy "Images perm delete" on storage.objects for delete to authenticated
  using (bucket_id in ('trek-images', 'gallery-images', 'hero-images')
    and (public.has_admin_permission('gallery', 'delete') or public.has_admin_permission('treks', 'delete')
         or public.has_admin_permission('cms', 'publish')));
```

Deliberately there is **no** permission-tier `UPDATE` policy. Overwriting a referenced file in place would bypass moderation and consent. Replacement uploads a new path instead.

### Step 18 — before running (ownership verification)

0. **Auth URLs (staging, once).** Dashboard → **Authentication → URL Configuration**: Site URL `http://localhost:5173` (or the staging preview URL), and add `http://localhost:5173/**` to **Redirect URLs** (covers `/control-room/setup`, `/control-room` and `/login?mode=recovery&next=…`). Start the site with `npm run dev:staging`; it always uses port 5173 and refuses to start if that port is taken. For the owner's own bootstrap the Edge Function is not needed; it is needed later for inviting other staff.

Choose **one** way to give the owner a password:

**A. Invitation link (recommended — no temporary password exists):**

1. Supabase Dashboard (staging) → **Authentication → Users → Invite user** → the owner's email.
2. The owner opens the emailed link. It lands on `/control-room/setup` (invite links landing on the site root are forwarded there) and sets a new password (12+ characters, mixed classes).
3. The setup screen reports "Password saved … the project owner completes the next step". Now run step 18.
4. The owner signs in at `/control-room`, scans the authenticator QR code and enters a code (AAL2), then saves the recovery codes shown once (the Control Room stays locked until they are confirmed as saved).

**B. Temporary password (only if the invitation email cannot be received):**

1. **Authentication → Users → Add user → Create new user**: the owner's email, a temporary password typed only into that dialog (never into a file, chat or ticket), tick **Auto Confirm User**.
2. Run step 18. The readout shows `onboarding_status = password_change_required`: the account has **no** admin access yet.
3. The owner signs in at `/control-room` with the temporary password. The **Change your temporary password** screen asks for the temporary password again and a new one (12+ characters, mixed classes, different from the temporary one). Supabase Auth stores it; the `auth.users` trigger then switches the account to `active` in the database.
4. Authenticator enrolment and recovery codes follow as in A.4, then the Control Room opens at `/control-room`.

If the account already exists (for example a customer sign-up with the same email), use B from step 2: the account is bootstrapped as `password_change_required` because no password change was recorded after step 16.

### Deploy commands (staging; run manually after review)

```bash
# 0. Confirm the CLI is linked to STAGING, never production
supabase projects list            # the linked row must be uygidabjpzbcmmgwnrku

# 1. Edge Function secrets (values typed at the prompt / from your password manager; never commit them)
supabase secrets set --project-ref uygidabjpzbcmmgwnrku ADMIN_SITE_URL=https://<your-staging-site-host>
supabase secrets set --project-ref uygidabjpzbcmmgwnrku ALLOWED_ORIGINS=https://<your-staging-site-host>
#    Existing secrets stay as they are: SMTP_SECRET, BACKUP_ENCRYPTION_KEY, APPROVED_SMTP_HOSTS (optional).
#    SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY are injected by Supabase automatically.
supabase secrets list --project-ref uygidabjpzbcmmgwnrku   # names + digests only

# 2. Edge Function (requires step 16: it calls admin_bind_invitation(uuid, uuid, boolean, uuid))
supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku

# 3. Frontend (staging mode reads .env.staging / .env.staging.local, NOT .env.local, which targets production)
npm run test:p0 && npm run test:iam && npm run validate:sql && npm run scan:secrets
npm run build:staging
#    then deploy dist/ to the staging/preview environment only
```

### Emergency switch (owner only, SQL editor, staging)

If admins are locked out because the session registry misbehaves, keep MFA enforcement but skip the registry check:

```sql
update public.admin_security_settings set session_registry_enforced = false where id = 1;
-- restore afterwards:
update public.admin_security_settings set session_registry_enforced = true where id = 1;
```

### Rollback (reverse order: 18 → 17 → 16 → 15)

Each of 15, 16, 17 and 18 ends with a commented, dependency-ordered rollback block. **Order matters:**
- Step 17's policies call `has_admin_permission()` from step 15, and Postgres refuses to drop a function that a policy depends on.
- Step 17's functions call `_audit()` from step 16.

Roll back 18 (if run), then 17 (its storage part as the storage owner), then 16, then 15, and redeploy the previous Edge Function and frontend build. Rolling back 15 means re-running the Stage 6 `has_admin_role` / `is_admin` definitions. It must **not** re-create `ara_admin_manage`, which would reopen the privilege-escalation gap. Steps 01–14 are never rolled back as part of this procedure.

## Admin Editor — Steps 20 → 21 (staging; run by the owner on 2026-12-01)

Report: `docs/enterprise/60_ADMIN_EDITOR_THEMES_SOCIAL_GUIDELINES_REPORT.md`. Run only after steps 15–19 are complete and the owner approves.

| Step | File | Type | What it does |
|---|---|---|---|
| 20 | `20_EDITOR_THEMES_SOCIAL_GUIDELINES_MIGRATION.sql` | MIGRATION | Social-link URL/text constraints + audit; theme drafts table, one-active-theme index, scheduled themes visible only in their window, step-up RPCs for activate / schedule / cancel / rollback (direct `site_themes` writes removed); per-trek Do's & Don'ts table `trek_guideline_sets` with RLS. Archives duplicate active themes (keeps the most recently updated). Prints `STEP20_MIGRATION_COMMITTED`. |
| 21 | `21_EDITOR_VERIFICATION.sql` | READ_ONLY | 23 PASS/FAIL checks plus the current theme rows and guideline sets. |

The frontend works before step 20 (it falls back to the old columns and the general guidelines), but Save Draft, Activate Live, Schedule, Rollback and trek-specific guidelines need step 20. Rollback: commented block at the end of step 20.

### Step 22 — dual-approval theme activation fix (staging only, NOT YET RUN)

| Step | File | Type | What it does |
|---|---|---|---|
| 22 | `22_DUAL_APPROVAL_THEME_ACTIVATION_FIX.sql` | MIGRATION | Routes the Revisions & Approvals theme path (`approve_publish_request` / `restore_content_revision` → `fn_apply_revision_payload`) through `_apply_approved_site_theme`: validates the payload, requires server-side step-up, takes the live-theme lock, records `activated_at` / `activated_by`, clears stale schedule windows. No rows changed; other branches copied verbatim from step 05. Ends with a read-only check row. |

Run only after the owner approves. Rollback: commented block at the end of step 22.

## Tamil Nadu Tourism Expansion — Steps 23 → 25 (staging only, NOT YET RUN)

Reports & Data: `src/data/tamilNaduDestinations.js`, `src/data/tamilNaduImages.js`, `src/data/tamilNaduItineraries.js`, `docs/enterprise/67_TAMIL_NADU_TOURISM_EXPANSION_REPORT.md`. Run only after Steps 01–22 are complete and verified.

| Step | File | Type | What it does |
|---|---|---|---|
| **23** | `23_TAMIL_NADU_TOURISM_MIGRATION.sql` | `MIGRATION` | Reuses & extends `public.destinations` (preserving all 28 `public.treks`) + `public.planning_requests`, and adds 7 normalized tables (`destination_images`, `destination_sources`, `itineraries`, `itinerary_days`, `itinerary_stops`, `route_segments`, `itinerary_sources`) with explicit Step 09 grants, split RBAC/IAM RLS (`fn_can_edit_tourism_cms` / `fn_can_publish_tourism_cms`), `audit_log` triggers, and AAL2 MFA-gated `approve_tourism_content()`. Prints `STEP23_MIGRATION_COMMITTED`. |
| **24** | `24_TAMIL_NADU_VERIFICATION.sql` | `READ_ONLY` | 5 PASS/FAIL catalog, least-privilege, trigger, 28-trek preservation & copyright attribution checks. |
| **25** | `25_TAMIL_NADU_SEED_DATA.sql` | `SEED` (`BEGIN..COMMIT`) | Idempotent upserts for the 36 curated Tamil Nadu destinations, verified copyright-safe Wikimedia Commons imagery ledger, official source URLs, and 10 ordered itineraries (`pricing_status = 'coming_soon'`, `booking_enabled = false`). Preserves all 28 existing treks (`treks >= 28` guard). Prints `STEP25_TAMIL_NADU_SEED_COMMITTED`. |

## Kerala Tourism Expansion — Steps 26 → 27 (staging only, NOT YET RUN)

Reports & Data: `src/data/keralaDestinations.js`, `src/data/keralaImages.js`, `src/data/keralaItineraries.js`, `docs/enterprise/68_KERALA_TOURISM_EXPANSION_REPORT.md`. Run after Steps 23–24 (`23_TAMIL_NADU_TOURISM_MIGRATION.sql`) are committed.

| Step | File | Type | What it does |
|---|---|---|---|
| **26** | `26_KERALA_SEED_DATA.sql` | `SEED` (`BEGIN..COMMIT`) | Upserts `in-kl` state node + 28 Kerala destinations across 12 districts, 56 verified copyright-safe Wikimedia Commons photos, official Forest/Tourism/Devaswom portals, and 6 ordered itineraries (`pricing_status = 'coming_soon'`, `booking_enabled = false`). Preserves all 28 existing treks (`treks = pre`). Prints `STEP26_KERALA_SEED_COMMITTED`. |
| **27** | `27_KERALA_VERIFICATION.sql` | `READ_ONLY` | 5 PASS/FAIL data, attribution, itinerary, pricing-guard & 28-trek preservation checks for Kerala. |

## Maharashtra Tourism Expansion — Steps 28 → 29 (staging only, NOT YET RUN)

Reports & Data: `src/data/maharashtraDestinations.js`, `src/data/maharashtraImages.js`, `src/data/maharashtraItineraries.js`, `docs/enterprise/69_MAHARASHTRA_TOURISM_EXPANSION_REPORT.md`. Run after Steps 23–24 (`23_TAMIL_NADU_TOURISM_MIGRATION.sql`) are committed.

| Step | File | Type | What it does |
|---|---|---|---|
| **28** | `28_MAHARASHTRA_SEED_DATA.sql` | `SEED` (`BEGIN..COMMIT`) | Upserts `in-mh` state node + 30 Maharashtra destinations across 15 districts, 57 verified copyright-safe Wikimedia Commons photos, official ASI/MTDC/Tadoba/Kaas portals, and 7 ordered itineraries (`pricing_status = 'coming_soon'`, `booking_enabled = false`). Preserves all 28 existing treks (`treks = pre`). Prints `STEP28_MAHARASHTRA_SEED_COMMITTED`. |
| **29** | `29_MAHARASHTRA_VERIFICATION.sql` | `READ_ONLY` | 5 PASS/FAIL data, attribution, itinerary, pricing-guard & 28-trek preservation checks for Maharashtra. |

## Andhra Pradesh Tourism Expansion — Steps 30 → 31 (staging only, NOT YET RUN)

Reports & Data: `src/data/andhraPradeshDestinations.js`, `src/data/andhraPradeshImages.js`, `src/data/andhraPradeshItineraries.js`, `docs/enterprise/70_ANDHRA_PRADESH_TOURISM_EXPANSION_REPORT.md`. Run after Steps 23–24 (`23_TAMIL_NADU_TOURISM_MIGRATION.sql`) are committed.

| Step | File | Type | What it does |
|---|---|---|---|
| **30** | `30_ANDHRA_PRADESH_SEED_DATA.sql` | `SEED` (`BEGIN..COMMIT`) | Upserts `in-ap` state node + 30 Andhra Pradesh destinations across 14 districts, 60 verified copyright-safe Wikimedia Commons photos, official TTD/APTDC/ASI/Forest portals, and 6 ordered itineraries (`pricing_status = 'coming_soon'`, `booking_enabled = false`). Preserves all 28 existing treks (`treks = pre`). Prints `STEP30_ANDHRA_PRADESH_SEED_COMMITTED`. |
| **31** | `31_ANDHRA_PRADESH_VERIFICATION.sql` | `READ_ONLY` | 5 PASS/FAIL data, attribution, itinerary, pricing-guard & 28-trek preservation checks for Andhra Pradesh. |

## Booking, Ticketing, Payments, Invoicing & Email Automation — Steps 33 → 34 (staging only, NOT YET RUN)

Design & Schema: `docs/enterprise/72_BOOKING_TICKETING_ARCHITECTURE_AND_PLAN.md`. Run after Steps 01–32 are complete (`treks = 28`).

| Step | File | Type | What it does |
|---|---|---|---|
| **33** | `33_BOOKING_TICKETING_INVOICING_MIGRATION.sql` | `MIGRATION` (`BEGIN..COMMIT`) | Extends `profiles`, `bookings`, `terms_documents`; adds `business_invoice_settings`, `booking_enquiries`, `booking_travellers`, `booking_payments`, `invoices`, `booking_documents` (private Storage `booking-documents`), `cancellations`, `refunds`, `booking_status_history`, `email_events`, `spreadsheet_sync_jobs`, 10 email templates & MFA-gated ticketing RPCs (`treks = 28` guarded). Prints `STEP33_BOOKING_TICKETING_MIGRATION_COMMITTED`. |
| **34** | `34_BOOKING_TICKETING_VERIFICATION.sql` | `READ_ONLY` | 6 PASS/FAIL/BLOCKED security, RLS, RPC, email-template, private storage & 28-trek checks. |

## Operations Extension (Group Updates, Sender Mgmt, Leads, Pickups, Buses, Collections) — Steps 35 → 36 (staging only, NOT YET RUN)

| Step | File | Type | What it does |
|---|---|---|---|
| **35** | `35_OPERATIONS_MANAGEMENT_MIGRATION.sql` | `MIGRATION` (`BEGIN..COMMIT`) | Adds owner-only `email_sender_identities` (zero passwords), `email_template_versions` + 12 group-ops templates, `trek_departures`, `departure_pickup_points`, `trek_lead_profiles`, `bus_assignments` (capacity trigger), `trek_lead_assignments`, `departure_passenger_assignments`, `pickup_status_history`, `group_communication_campaigns`, `email_campaign_recipients`, `collection_reports`, `collection_verifications` & MFA/scoped RPCs (`treks = 28` preserved). |
| **36** | `36_OPERATIONS_MANAGEMENT_VERIFICATION.sql` | `READ_ONLY` | 8 PASS/FAIL RLS, template count, capacity trigger, lead isolation & self-verification checks. |

## Seasonal & Festival Experience Engine — Steps 37 → 38 (staging only, NOT YET RUN)

Design & Verification Report: `docs/enterprise/75_SEASONAL_FESTIVAL_THEME_ENGINE.md`. Run after Step 20/22 (`site_themes`) and Steps 35–36.

| Step | File | Type | What it does |
|---|---|---|---|
| **37** | `37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql` | `MIGRATION` (`BEGIN..COMMIT`) | Extends `site_themes` additively (`category`, `priority`, `experience_config`, `recurrence_rule`, `date_confirmed`, `timezone`, `last_error`, `failure_count`), widens content constraint to permit verified `/images/...` static assets alongside `https://`, adds immutable `theme_activation_history`, priority-aware `admin_schedule_site_theme_v2`, archive/restore RPC, server-authoritative `sync_scheduled_site_themes()`, and optional 5-min `pg_cron` sync (`treks >= 28` guarded). |
| **38** | `38_SEASONAL_EXPERIENCE_ENGINE_VERIFICATION.sql` | `READ_ONLY` | 6 PASS/FAIL checks for `treks`, new columns, RLS history table, RPC least-privilege & backward compatibility. |
| **39** | `39_TREK_LEAD_LIFECYCLE_AND_EMAIL_HARDENING.sql` | `MIGRATION` (`BEGIN..COMMIT`) | Widens `email_events_status_v2_chk` for explicit `queued/sent/delivered/bounced/failed/pending_provider_config` tracking & adds `revoke_expired_trek_lead_assignments()` server worker (`treks >= 28` guarded). |
| **40** | `40_TREK_LEAD_AND_EMAIL_VERIFICATION.sql` | `READ_ONLY` | Verifies email status constraint, Trek Lead expiry cleanup permissions & 28 treks preserved. |

## Automatic + Manual Festival Themes (server IST scheduler) — Steps 41 → 42 (staging only, NOT YET RUN)

Implementation report: `docs/enterprise/SEASONAL_THEME_IMPLEMENTATION_REPORT.md`. Run after Steps 16, 20 and 37 (it checks for them and stops if they are missing). Run Step 41 **before** deploying the matching frontend; until then the website falls back to the older `site_themes` rules on its own.

| Step | File | Type | What it does |
|---|---|---|---|
| **41** | `41_SEASONAL_THEME_AUTOMATION_MIGRATION.sql` | `MIGRATION` (`BEGIN..COMMIT`) | Adds `site_theme_settings` (Automatic / Manual mode; a manual override always expires, at most 90 days; pause at most 30 days), `site_theme_calendar` (46 seeded festival entries, priorities, fixed IST dates) and `site_theme_event_dates` (admin-confirmed dates for movable festivals), all RLS-protected with no direct writes. Public read-only `get_site_theme_state()` decides the theme on the server clock in Asia/Kolkata. Super-admin RPCs behind step-up MFA, audit and theme history: manual override, return to automatic, pause, restore default, publish draft, calendar entry, confirm / remove dates, rollback. `admin_activate_site_theme` now needs an end time. A permanent active theme, if any, becomes a 14-day manual override. No change to `treks` (28 preserved), bookings or users. Prints `STEP41_OK`. Rollback: commented block at the end of the file. |
| **42** | `42_SEASONAL_THEME_AUTOMATION_VERIFICATION.sql` | `READ_ONLY` (rolled back) | 19 PASS/FAIL checks: 28 treks, RLS and privileges on the new tables, anon can read the decision but cannot read settings or change the mode, admin RPCs not callable by anon, pinned `search_path`, no permanent manual mode, calendar seed (incl. Makar Sankranti and Gudi Padwa), Christmas and Pongal windows in IST, history actions. |

Frontend works immediately even before Steps 23–25 run (safe fallback to verified static Tamil Nadu modules) and upgrades automatically to live Supabase CMS data once seeded. Rollback: commented block at the bottom of Step 23.

---

## Important Manual Notes

1. **No automatic admin promotion.** No step promotes an account. Step 18 designates the primary super administrator only when the owner runs it with their own email typed in the SQL editor.
2. **If any `MIGRATION` shows an error:** every migration runs inside `BEGIN; ... COMMIT;`. On error PostgreSQL aborts and leaves staging unchanged. Copy the exact error message and share it. Do **not** proceed to later steps.
3. **Local validation before running anything:** `npm run validate:sql` parses steps 15–22 with the PostgreSQL 17 parser when `@libpg-query/parser` is installed; it prints `SKIPPED` otherwise. `npm run test:iam` includes a dependency-free lexer check for invalid dollar quotes.

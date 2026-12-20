# Anthariksha Trekkers — Manual Staging SQL Execution Guide

**Package Location:** `ANTHARIKSHA_STAGING_SQL/` (executed/historical files in root; genuinely pending forward migrations & verifications organized in `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/`; rollbacks in `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/`; see `docs/implementation/FINAL_PENDING_WORK/04_SQL_EXECUTION_ORDER.md`)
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

## Review publication fix and booking / consent / review hardening — Steps 45 → 48 (staging only, NOT YET RUN)

Reports: `docs/enterprise/82_BACKEND_SECURITY_AUDIT_AND_REVIEW_FIX_REPORT.md` (steps 45/46) and `docs/enterprise/83_RLS_AUTH_HARDENING_REPORT.md` (steps 47/48). Steps 43/44 are documented separately with their own package. Each migration checks its prerequisites and stops with zero changes if they are missing. Run the verification immediately after its migration; every check must say `PASS`.

| Step | File | Type | What it does |
|---|---|---|---|
| **45** | `45_REVIEW_APPROVAL_AND_PUBLICATION_FIX.sql` | `MIGRATION` (`BEGIN..COMMIT`) | Moderation result now says whether a review is public and why not; new "Approve & record written permission" for editorial testimonials; audited trek correction; ratings from booking-verified reviews only. No rows changed. Needs steps 12, 15, 17. |
| **46** | `46_REVIEW_APPROVAL_AND_PUBLICATION_VERIFICATION.sql` | `READ_ONLY` | 12 PASS/FAIL checks, then per-review visibility with the reason (no names or review text). |
| 45R | `45R_REVIEW_APPROVAL_AND_PUBLICATION_ROLLBACK.sql` | `ROLLBACK` | Restores the step 12 / 17 functions. Only if step 45 must be undone. |
| **47** | `47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql` | `MIGRATION` (`BEGIN..COMMIT`) | Booking tables: least-privilege grants, PII only for `bookings.view`, enquiry/booking/payment/refund integrity rules, account deletion unblocked. Consent: repeat acceptance succeeds as a no-op and records are write-once (fixes returning customers being unable to send an enquiry). Reviews: direct admin writes limited to new private drafts. Adds one column (`bookings.credit_due_paise`, default 0); no rows changed. Needs steps 01, 12, 15, 33. |
| **48** | `48_BOOKING_CONSENT_AND_REVIEW_VERIFICATION.sql` | `READ_ONLY` | 19 PASS/FAIL checks, live policies/grants, and data counts for owner review. Safe to run read-only on production before any production change. |
| 47R | `47R_BOOKING_CONSENT_AND_REVIEW_ROLLBACK.sql` | `ROLLBACK` | Restores the step 33 / 05 / 01 objects exactly (keeps the added column). Only if step 47 must be undone. |
| **49** | `49_RLS_AND_PRIVILEGE_POSTURE_AUDIT.sql` | `READ_ONLY` | Platform-wide audit: tables without RLS, browser-role write access, definer functions without a pinned search path, owner-rights views, view-level FOR ALL policies that allow DELETE, anon-callable functions, inventory counts. Object names only. Run on staging **and** production and compare. |

## Catalogue, states, coupons, campaigns and homestays — Steps 50 → 51 (staging only, NOT YET RUN)

Report: `docs/enterprise/87_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_REPORT.md`. Needs steps 15–17, 33 and 43 (it stops with zero changes if any is missing). Independent of 45–49: it can run before or after them. Run 51 **only after** 50: before step 50, 51 stops with "relation does not exist" instead of printing FAIL rows.

| Step | File | Type | What it does |
|---|---|---|---|
| **50** | `50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql` | `MIGRATION` (`BEGIN..COMMIT`) | Admin-managed state list (`catalogue_states`); coupon create / edit / pause / delete-or-archive through checked RPCs (fixes coupons that could not be deleted); one server pricing routine for the price preview, enquiries and campaigns; enquiries store a server quote customers cannot change; seasonal campaigns; homestays; optional trip extras; Gokarna Beachside New Year 2027 (₹7,000, coupon ATNEWYEAR2027 = ₹5,499 per person), Gadaikallu and Bandaje + Ballalarayana Durga as "coming soon". Additive: nothing dropped; the only change to existing rows is filling an empty `treks.state` from the region text. Re-runnable. |
| **51** | `51_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_VERIFICATION.sql` | `READ_ONLY` | 19 PASS/FAIL checks (tables + RLS, functions, grants, coupon delete path, Gokarna price, campaign feed, hidden-trip list). |
| 50R | `50R_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_ROLLBACK.sql` | `ROLLBACK` | Restores step 43's price preview, removes the step 50 functions and the enquiry quote trigger, closes the new tables to visitors (their data is kept), archives the three new treks and pauses ATNEWYEAR2027. Deletes no rows. Only if step 50 must be undone. |

Before running step 50 on **production** (owner approval required): run 51's check V-19 logic by hand, or `select id from public.treks where not coalesce(is_active = true and publication_status = 'published', false);`. Every id it lists will disappear from the public site once the new frontend is live, because the site will then respect the admin's unpublish.

## Trip status (lifecycle) and booking guard — Steps 52 → 54 (staging)

Reports: `docs/enterprise/88_CATALOGUE_LIFECYCLE_AND_SEO_INDEXING_REPORT.md` and `docs/enterprise/89_CONSOLIDATED_RECONCILIATION_REPORT.md` (owner corrections of 2026-12-15). Needs step 50 (and therefore 15–17, 33, 43); step 52 stops with zero changes if anything is missing.

**Staging status seen on 2026-12-15 (read-only check):** steps 45, 50 and 52 are installed; step 54 has NOT been run. The step 52 file has since gained one extra safety check; re-running it on staging is safe (re-runnable, no row changes).

**Run order from here:** 53 → **54 (only after owner approval)** → 53. Step 54 ignores research-import drafts, so it can run before or after the frontend workstream's steps 55–57.

| Step | File | Type | What it does |
|---|---|---|---|
| **52** | `52_TRIP_LIFECYCLE_AND_BOOKING_GUARD_MIGRATION.sql` | `MIGRATION` (`BEGIN..COMMIT`) | Adds the `under_review` publication status; `trek_lifecycle()` derives one of Draft / Under review / Published / Booking open / Coming soon / Temporarily unavailable / Archived from the existing columns; `admin_set_trek_lifecycle()` changes a trip's status (catalogue editors only, MFA step-up, audited, price required for Published and Booking open); a `BEFORE INSERT` trigger on `booking_enquiries` refuses enquiries for any trip that is not Booking open. **Stops with zero changes if any published trip that takes bookings today would lose them.** Custom enquiries with no trip id still work. No rows changed. Re-runnable. |
| **53** | `53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql` | `READ_ONLY` | 13 PASS/FAIL checks (V-13: Gokarna, Gokarna NY 2027, Kudremukh and Netravati are Booking open), then the number of trips in each status. |
| 52R | `52R_TRIP_LIFECYCLE_AND_BOOKING_GUARD_ROLLBACK.sql` | `ROLLBACK` | Removes the trigger and the three functions and restores the old status list. Refuses to run while any trip is Under review. Deletes no rows. |
| **54** | `54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql` | `DATA UPDATE` (`BEGIN..COMMIT`) | **Owner approval required.** Never touches Gokarna, Gokarna NY 2027, Kudremukh or Netravati (compares their full rows and price tiers before/after; aborts if anything differs). Sets the existing Bandaje, Kurinjal ("Kirenjal"), Gangadikal, Kumara Parvatha and Manali records to Coming soon; adds one Merthi Gudda ("Merthigutta") Coming soon record with no price only if no record exists under any spelling; Belum Caves stays on its Andhra Pradesh state guide (already Coming soon; nothing created). Fills empty districts for those trips only. Stops if a place matches two catalogue records. Changes no prices, deletes nothing; saves every changed row in `catalogue_change_snapshots`. |
| 54R | `54R_PRIORITY_CATALOGUE_STATUS_ROLLBACK.sql` | `ROLLBACK` | Restores every changed trip and price-tier row exactly (incl. `updated_at`). The Merthi Gudda record is removed only if it is unchanged and nothing refers to it; otherwise it is hidden as a draft. |

Production: none of 52–54 has been run there, and production has not had step 43 (its `treks` table has no `availability_status` / `bookable` columns), so step 52 would stop at its preflight. Production needs its own reviewed plan; see reports 88 and 89.

## Research approval, online payments, reporting, price reconciliation, research-data access fix — Steps 58 → 65 (staging only, NOT YET RUN)

Reports: `docs/completion/` (`DATABASE_MIGRATION_STATUS.md`, `CATALOGUE_AND_RESEARCH_APPROVAL_REPORT.md`, `PAYMENT_INTEGRATION_STATUS.md`, `OPERATIONS_MANAGEMENT_COMPLETION_REPORT.md`, `DATABASE_RECONCILIATION_REPORT.md`). Steps 55–57 belong to the frontend/admin workstream and are described in its own documents.

**Hold on `p2_research_seed/`:** do not run the generated research seed files. They put competitor-derived research rows (including copied cancellation wording) straight into `public.treks`. Research goes through step 58 instead (facts and source links only, reviewed and approved before any draft trip exists). See `docs/completion/CATALOGUE_AND_RESEARCH_APPROVAL_REPORT.md`.

Each step is independent. Run only what has been approved, always followed by its verification:

| Step | File | Type | What it does |
|---|---|---|---|
| **58** | `58_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_MIGRATION.sql` | `MIGRATION` | Separate, staff-only research tables (sources, candidates, market-price observations, append-only review history). The import accepts facts and an https source only: description, itinerary, FAQ, cancellation/refund, inclusion and photo fields, and any value over 200 characters, are refused. Exact duplicates of existing trips are skipped and possible duplicates are flagged. Review states: research candidate → data verification pending → commercial verification pending → approved (or rejected / archived). Only an approved candidate can be promoted, and promotion creates a **draft** trip (not open, not bookable, no price) with a staff-written description. Catalogue editors only; MFA step-up for every change. No existing row changed. |
| **59** | `59_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_VERIFICATION.sql` | `READ_ONLY` | 12 PASS/FAIL checks, including R-07: no research-imported trip row (from any script) is open, bookable or published. |
| 58R | `58R_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_ROLLBACK.sql` | `ROLLBACK` | Removes the functions; drops the research tables only if they are empty, otherwise keeps them locked. Promoted draft trips are left alone. |
| **60** | `60_ONLINE_PAYMENT_GATEWAY_MIGRATION.sql` | `MIGRATION` | Online-payment architecture, **switched OFF**. Orders are always for the booking's server-calculated outstanding balance. Provider events are idempotent per event id and immutable. A payment is applied to the ledger only for a signature-verified, amount-matching event; it then writes the payment, totals, receipt invoice, history and audit entry, mirroring `admin_record_payment`. Money captured on a cancelled booking, or a second payment for a paid order, is flagged for refund. Service-role functions only, plus a super-admin step-up switch. Works with or without step 47. |
| **61** | `61_ONLINE_PAYMENT_GATEWAY_VERIFICATION.sql` | `READ_ONLY` | 11 PASS/FAIL checks plus an INFO row showing whether online payments are on. |
| 60R | `60R_ONLINE_PAYMENT_GATEWAY_ROLLBACK.sql` | `ROLLBACK` | Switches payments off and removes the functions. Gateway tables are kept if any order or event exists (financial history). Never touches `booking_payments` or `invoices`. |
| **62** | `62_OPERATIONS_REPORTING_MIGRATION.sql` | `MIGRATION` (functions only) | `admin_dashboard_summary()` and `admin_report()` (revenue by trip, payments, outstanding, refunds, cancellations, coupons, departures, collections, enquiry funnel). Read-only, booking staff only, India time, amounts in paise. |
| **63** | `63_OPERATIONS_REPORTING_VERIFICATION.sql` | `READ_ONLY` | 5 PASS/FAIL checks. |
| 62R | `62R_OPERATIONS_REPORTING_ROLLBACK.sql` | `ROLLBACK` | Drops the reporting functions. No data involved. |
| **64** | `64_STAGING_PRICE_RECONCILIATION.sql` | `DATA UPDATE` | **Optional; owner approval required; staging only.** Kudremukh ₹2,000 → ₹4,499 and Coorg ₹7,997 → ₹6,999, but only where staging still holds exactly those unexplained values. Run `select * from public.audit_log where entity_id in ('kudremukh','coorg');` first. If it shows an authorised change, do not run this step. Snapshots first, appends price history and an audit entry, and changes nothing else. |
| 64R | `64R_STAGING_PRICE_RECONCILIATION_ROLLBACK.sql` | `ROLLBACK` | Restores both rows and their price tiers exactly from the snapshot. |
| **65** | `65_RESEARCH_DATA_PUBLIC_ACCESS_FIX.sql` | `SECURITY FIX` (one RLS policy) | **Recommended for staging now.** Step 55 is already installed on staging: a read-only check on 2026-12-15 found 112 active accommodation rows, all `needs_verification` and all from one third-party website, readable by any visitor through the API. This step shows visitors only accommodations marked `verified` or `approved_for_publication`. Staff access is unchanged and no rows change. |
| 65R | `65R_RESEARCH_DATA_PUBLIC_ACCESS_FIX_ROLLBACK.sql` | `ROLLBACK` | Restores step 55's original policy (every active row public). |

**Staging observation (2026-12-15, read-only):** step 55 is installed. There are 40 region rows and 112 accommodation rows, and all 31 trips are now labelled `needs_verification`. No research trip is publicly visible. Staff should check whether the research seed also added draft trips: `select count(*) from public.treks where source_kind = 'research_import' or research_package_id is not null;`.

The payment Edge Function (`supabase/functions/payment-gateway/`) is not deployed. Its README lists the activation order: provider agreement, then step 60, then secrets, then deploy, then webhook, then switch on.

---

## Campaign coupons, WhatsApp, booking requests and tickets, operations, grievances, reports — Steps 66 → 77 (staging only, NOT YET RUN)

First run `S00_STAGING_STEP_STATUS_READ_ONLY.sql` (one read-only SELECT). Row `01 identity` must read `STAGING`. Row `03 next` names the next step and says `READY`, or `BLOCKED` with the earlier steps to install first (for example 47, 50, 52 or 62 from the sections above). Run S00 again after each step.

These steps build on each other. Run them **in this order**, each followed by its verification, and stop at the first FAIL:
66 → 67 → 68 → 69 → 70 → 71 → 72 → 73 → 74 → 75 → 76 → 77. Step 62 must already be installed before step 76.
Roll back in the **reverse** order (76R → 74R → 72R → 70R → 68R → 66R). Each rollback refuses to run while a later step is still installed.

| Step | File | Type | What it does |
|---|---|---|---|
| **66** | `66_CAMPAIGN_POPUP_AND_COUPON_ELIGIBILITY_MIGRATION.sql` | `MIGRATION` | Campaign popup settings and server-side coupon eligibility (departure window, audience). Opening the popup or signing in uses up nothing. A coupon is reserved on the enquiry and applied on the booking. Append-only coupon history. |
| **67** | `67_…_VERIFICATION.sql` | `READ_ONLY` | 10 PASS/INFO checks. |
| 66R | `66R_…_ROLLBACK.sql` | `ROLLBACK` | Removes the functions; keeps the coupon history if it holds rows. |
| **68** | `68_COMMUNICATIONS_AND_WHATSAPP_MIGRATION.sql` | `MIGRATION` | One WhatsApp settings record (no number hard-coded), template catalogue (customer, admin, Trek Lead), consent ledger, message outbox, in-app notifications for staff and customers, and the customer's channel choice after Book Now. Nothing is sent: messages are held until an approved template and the Edge Function are configured. |
| **69** | `69_…_VERIFICATION.sql` | `READ_ONLY` | 12 PASS/INFO checks. |
| 68R | `68R_…_ROLLBACK.sql` | `ROLLBACK` | Removes the functions; keeps consent and message history. |
| **70** | `70_BOOKING_REQUESTS_STAGES_AND_TICKETS_MIGRATION.sql` | `MIGRATION` | Booking requests (never shown as confirmed until staff confirm), the 12 booking stages, the staff enquiry queue (assign, notes, follow-ups), confirmation at the server price, tickets with a QR verification code (no personal data in the QR), reissue and cancel. **Also fixes a step 33 defect:** the admin "create ticket" form failed whenever it sent a request id. |
| **71** | `71_…_VERIFICATION.sql` | `READ_ONLY` | 14 PASS/INFO checks, including BT-14 (the fix is present). |
| 70R | `70R_…_ROLLBACK.sql` | `ROLLBACK` | Removes the functions and triggers and restores the step 33 ticket function exactly (with its defect). Keeps tables that hold rows. |
| **72** | `72_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_MIGRATION.sql` | `MIGRATION` | Departure capacity and seats, public listing, close/reopen, reschedule and cancel (bookings are not cancelled automatically), staff and Trek Lead manifests, attendance, incidents, transport status, pickup-change notices and group announcements. |
| **73** | `73_…_VERIFICATION.sql` | `READ_ONLY` | 10 PASS/INFO checks. |
| 72R | `72R_…_ROLLBACK.sql` | `ROLLBACK` | Removes the functions and triggers; keeps incidents, the operations log and used columns. |
| **74** | `74_CUSTOMER_MANAGEMENT_AND_GRIEVANCES_MIGRATION.sql` | `MIGRATION` | Customer grievances with 48-hour acknowledgement and one-month resolution dates, staff handling with full history, deadline alerts, grievances logged from the contact form or a phone call, customer search (masked) and customer 360 view (audited), support notes. The grievance officer's details are an owner input. |
| **75** | `75_…_VERIFICATION.sql` | `READ_ONLY` | 9 PASS/INFO checks. |
| 74R | `74R_…_ROLLBACK.sql` | `ROLLBACK` | Removes the functions; keeps grievance records that hold rows. |
| **76** | `76_REPORTS_DASHBOARD_AND_EXPORTS_MIGRATION.sql` | `MIGRATION` (functions only) | 11 more reports (daily, weekly and monthly figures, stages, customers, Trek Leads, pickups and transport, incidents, WhatsApp, campaigns, grievances) next to the 9 from step 62. Dashboard counts. CSV export (opens in Excel), audited, for staff with an export permission and MFA. |
| **77** | `77_…_VERIFICATION.sql` | `READ_ONLY` | 7 PASS/INFO checks. |
| 76R | `76R_…_ROLLBACK.sql` | `ROLLBACK` | Drops the step 76 functions only. |

The full guide, with what to check after each step, is `docs/completion/admin_booking_whatsapp_operations/SUPABASE_STAGING_EXECUTION_GUIDE.md`. The WhatsApp Edge Function (`supabase/functions/whatsapp-messaging/`) is not deployed. Its README lists the activation order.

---

## Consolidated remediation — custom-trip tickets, admin read boundaries, coupon write paths — Steps 78 → 83 (staging only, NOT YET RUN)

First run `S01_STAGING_REMEDIATION_STATUS_READ_ONLY.sql` (one read-only SELECT). It shows whether 78, 80 and 82 are installed, and whether step 74 is the latest version.

The three pairs are independent of each other. Run each migration followed by its verification, and stop at the first FAIL: 78 → 79, 80 → 81, 82 → 83.
- Step 78 needs steps 33, 62 and 70.
- Step 80 needs steps 05, 15 and 17.
- Step 82 needs steps 50 and 66.

Rollback: 78R must run before 70R or 62R (both refuse otherwise). 80R and 82R have no ordering constraint.

| Step | File | Type | What it does |
|---|---|---|---|
| **78** | `78_CUSTOM_TRIP_TICKETS_MIGRATION.sql` | `MIGRATION` | Staff can ticket a trip that is not in the catalogue. `bookings.trek_id` becomes nullable; **the foreign key to `treks` is kept**; a CHECK requires a catalogue trek or a trip name; a trigger lets only the ticketing functions store a custom trip. No placeholder trek is created. |
| **79** | `79_…_VERIFICATION.sql` | `READ_ONLY` | 8 PASS/INFO checks. |
| 78R | `78R_…_ROLLBACK.sql` | `ROLLBACK` | Restores the step 70 and step 62 function texts exactly. Refuses once a custom-trip booking exists. |
| **80** | `80_ADMIN_READ_BOUNDARIES_MIGRATION.sql` | `MIGRATION` | The audit log is read only with `audit.view`. Customer profiles need `bookings.view`. Owner decision O-06 first. |
| **81** | `81_…_VERIFICATION.sql` | `READ_ONLY` | 6 PASS/INFO checks. |
| 80R | `80R_…_ROLLBACK.sql` | `ROLLBACK` | Recreates the two step 05 policies. |
| **82** | `82_COUPON_WRITE_PATHS_MIGRATION.sql` | `MIGRATION` | Coupons change only through the audited admin functions (no direct REST writes). ATNEWYEAR2027 is unchanged. |
| **83** | `83_…_VERIFICATION.sql` | `READ_ONLY` | 4 PASS/INFO checks. |
| 82R | `82R_…_ROLLBACK.sql` | `ROLLBACK` | Recreates the two step 05 policies. |

The full review guide is `docs/audit/CONSOLIDATED_REMEDIATION/06_STAGING_MANUAL_SQL_REVIEW.md`.

---

## New Year 2027 campaign — transport options, certificates, batch galleries — Steps 90 → 95 (staging only, NOT YET RUN)

> **Do NOT run `84_NY27_VARIANTS_CERTIFICATES_BATCHES_MIGRATION.sql`, `84R_NY27_…_ROLLBACK.sql` or `85_NY27_…_VERIFICATION.sql`.** They were written in parallel and are replaced by steps 90–95. Step 84 has these problems:
> - discounts can stack;
> - the without-transport price is not checked by the server;
> - every existing enquiry and booking would be labelled "with transport";
> - certificates are one per booking;
> - batch codes can move between treks;
> - its rollback does not restore step 17.
>
> Step 90 refuses to install if step 84 is present. Review: `docs/completion/new_year_2027/01_STEP84_REVIEW.md`.

First run `S02_NEW_YEAR_2027_STATUS_READ_ONLY.sql` (one read-only SELECT). It must report step 84 as `no`.

**Run order.** Run each migration followed by its verification, and stop at the first FAIL:
1. 90 → 91
2. 92 → 93
3. 94 → 95

Step 94 needs step 90. Step 92 is independent of steps 90 and 94. None of them conflict with steps 78–83: they replace different functions.

**Prerequisites**
- Step 90: steps 50, 52, 66, 68, 70 and 72.
- Step 92: steps 13, 17, 33 and 72.
- Step 94: step 90, the ATNEWYEAR2027 coupon, and the existing `kudremukh` trip with its itinerary.

**After step 94, nothing is public.** The campaign is off, both new trips are drafts, and the four transport options are hidden, closed and unpriced. The owner then works in Admin, in this order:
1. Prices.
2. Seats.
3. Dates.
4. Resolve the 19 review items.
5. Departures.
6. Publish.

Steps: `docs/completion/new_year_2027/03_ADMIN_INSTRUCTIONS.md`.

**Rollback order:** 94R first, then 92R or 90R. 90R refuses while the campaign seed exists.
- 94R deletes only what step 94 created. Once requests, bookings, departures or batches use the campaign, 94R only switches the campaign off and closes it.
- 92R keeps the certificate tables if any certificate exists.

| Step | File | Type | What it does |
|---|---|---|---|
| S02 | `S02_NEW_YEAR_2027_STATUS_READ_ONLY.sql` | `READ_ONLY` | Shows whether steps 84, 90, 92 and 94 are installed, and which trips ATNEWYEAR2027 covers. |
| **90** | `90_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_MIGRATION.sql` | `MIGRATION` | Creates `campaign_trek_packages`, one row per transport option. Each row has its own original price, campaign price, coupon setting, seat limit, inclusions and exclusions. The server calculates every price, and the coupon unlocks the campaign price. The chosen option is stored on the enquiry and the booking. It also creates the admin save function (step-up, audited) and a review-item checklist. Gokarna's output is unchanged. |
| **91** | `91_…_VERIFICATION.sql` | `READ_ONLY` | 15 PASS/INFO checks (PK-01 … PK-15). |
| 90R | `90R_…_ROLLBACK.sql` | `ROLLBACK` | Restores the step 70 and step 50 function texts exactly. Drops tables and columns only while they are unused. |
| **92** | `92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql` | `MIGRATION` | Adds one certificate per participant, issued only for a completed booking after the trek date and within recorded attendance. References look like `AT-CERT-YYYY-XXXXXXXXXX`. Revocation keeps the record. Public verification shows a first name and last initial only. Also adds batch codes such as `AT-KUD-001` (one trek each), a featured flag on group photos, and gallery grouping by batch. |
| **93** | `93_…_VERIFICATION.sql` | `READ_ONLY` | PASS/INFO checks (CE, BA, GA and IN rows). |
| 92R | `92R_…_ROLLBACK.sql` | `ROLLBACK` | Restores the step 17 gallery function. Keeps the certificate tables if any certificate exists. |
| **94** | `94_NEW_YEAR_2027_CAMPAIGN_SEED.sql` | `DATA` | Adds the campaign `new-year-2027` and the trips `kudremukh-new-year-2027` and `kyatanamakki-new-year-2027`. The Kudremukh itinerary is copied exactly. Kyatanamakki uses only the facts the owner supplied. It also adds the four transport options with no prices and 19 review items. |
| **95** | `95_NEW_YEAR_2027_CAMPAIGN_VERIFICATION.sql` | `READ_ONLY` | Safety checks NY-01 … NY-08 and the configuration checklist IN-01 … IN-07. |
| 94R | `94R_…_ROLLBACK.sql` | `ROLLBACK` | Deletes the seed, or switches it off once it is in use. |

The full guide is `docs/completion/new_year_2027/02_SQL_RUN_ORDER_AND_ROLLBACK.md`.

---

## Important Manual Notes

1. **No automatic admin promotion.** No step promotes an account. Step 18 designates the primary super administrator only when the owner runs it with their own email typed in the SQL editor.
2. **If any `MIGRATION` shows an error:** every migration runs inside `BEGIN; ... COMMIT;`. On error PostgreSQL aborts and leaves staging unchanged. Copy the exact error message and share it. Do **not** proceed to later steps.
3. **Local validation before running anything:** `npm run validate:sql` parses steps 15–22 with the PostgreSQL 17 parser when `@libpg-query/parser` is installed; it prints `SKIPPED` otherwise. `npm run test:iam` includes a dependency-free lexer check for invalid dollar quotes.

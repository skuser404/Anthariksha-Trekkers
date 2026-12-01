# Anthariksha Trekkers — Staging Deployment Runbook (`uygidabjpzbcmmgwnrku`)

**Date:** 2026-11-28  
**Target Environment:** **STAGING ONLY** (`uygidabjpzbcmmgwnrku`)  
**Production Denylist (Strictly Prohibited):** `nyeuhreixmpajemmhhwb`  
**Prerequisites Verified Locally:** `npm run test:p0` (`26/26 PASS`), SQL package `ANTHARIKSHA_STAGING_SQL/00–14` reviewed, `supabase/config.toml` unlinked (`--project-ref` required explicitly).

> [!CAUTION]
> **Hard Safety Rules:**
> - **NEVER** target Production (`nyeuhreixmpajemmhhwb`) in SQL Editor, Supabase CLI (`--project-ref`), or `.env` files.
> - **Deploy SQL Step 11 BEFORE deploying Edge Function `admin-secure-ops`**: `handler.ts` queries `privileged_sessions.auth_session_id`, which Step 11 creates.
> - **Run one SQL file per Supabase SQL Editor tab** and inspect the notice/table output before advancing.

---

## 1. Migration Package Review & Execution Reference (`ANTHARIKSHA_STAGING_SQL/`)

Execution guide: [`ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md`](../../ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md)

### Prerequisites Before Step 11
- Steps `01` through `10` in `ANTHARIKSHA_STAGING_SQL/` must already be committed on Staging (`49` public tables, Stage 1–6 functions, `09` least-privilege remediation applied, `10` verified).
- **Recommended Pre-Step-12 Snapshot (read-only):** Run and save the output of:
  ```sql
  select id, reviewer_name, trek_id, moderation_status, is_published, permission_granted
  from public.testimonials
  order by created_at;
  ```
  *(Useful if a rollback of Step 12 needs to know which legacy rows previously had `is_published = true`.)*

### Per-File Migration Matrix (`11 → 14`)

| Order | File | Dependencies | Manual Storage Config? | Expected Output | Safe to Rerun? | Rollback Procedure |
|---|---|---|---|---|---|---|
| **1** | `11_ADMIN_AUTH_AUDIT_HARDENING_MIGRATION.sql` | Steps `01–10` complete (`admin_role_assignments`, `privileged_sessions`, `audit_log`, `gallery_images.publication_status`, `has_admin_role(text[])`, `fn_apply_revision_payload(text,text,jsonb)`). | **No** | Notice `STEP11_MIGRATION_COMMITTED (admin_mfa_satisfied, session-bound step-up, audit_log server-write-only, gallery publication gate).` | **Yes** (`CREATE OR REPLACE`, `ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `DROP POLICY IF EXISTS`, idempotent `REVOKE`). | Run Step 11 manual rollback block: restore Stage 6 `open/validate/revoke_privileged_session` & `restore_content_revision` from `05_STAGE6_ADMIN_MIGRATION.sql`, `DROP FUNCTION admin_mfa_satisfied()`, `ALTER TABLE privileged_sessions DROP COLUMN IF EXISTS auth_session_id`, restore `gallery_public_read` if needed *(avoid re-opening `audit_admin_insert` unless strictly required)*. |
| **2** | `12_REVIEWS_CONSENT_RATINGS_MIGRATION.sql` | Step `11` committed (`public.admin_mfa_satisfied()`), Stage 5 (`testimonials.permission_granted`), Stage 3 (`bookings.user_id`). | **No** | Notice `STEP12_MIGRATION_COMMITTED ...` (plus notice if legacy rows lacked permission) and 1 summary row (`testimonials_total`, `publicly_visible`, `customer_reviews`; `publicly_visible` may drop to `0` until permission is recorded). | **Yes** (idempotent schema/constraints/triggers/policies/grants; unpublish `UPDATE` becomes a 0-row no-op on rerun). | Run Step 12 manual rollback block: drop `trg_testimonials_audit`, `trg_testimonials_guard`, the 11 functions/triggers created in Step 12, and `testimonials_self_read`; re-grant `SELECT` on `public.testimonials` to `anon` **only if intended** *(keep `testimonials_public_read` permission gate and keep added columns so review data is not lost; re-apply pre-Step-12 snapshot only after recording written permission)*. |
| **3** | `13_GROUP_PICTURES_STORAGE_MIGRATION.sql` | Step `12` committed (`public.get_trek_rating_summary(text)`), plus `treks`, `batches`, `bookings`. | **Yes (Conditional — Step 13B)** | Notice `STEP13_MIGRATION_COMMITTED (trek_group_pictures + consent gate + audit).` **AND** either `STEP13_STORAGE_APPLIED` or `STEP13_STORAGE_NOTICE`, plus 1 summary row (`group_pictures_total`, `treks_preserved = 28`, `group_bucket_is_public_should_be_false`). | **Yes** (`CREATE TABLE IF NOT EXISTS`, `ON CONFLICT (id) DO UPDATE`, `DROP POLICY/TRIGGER IF EXISTS`, `CREATE OR REPLACE`). | Export `public.trek_group_pictures`; remove objects from `group-pictures` bucket in Storage UI; drop the 4 `Group pictures ...` policies on `storage.objects`; drop `trek_group_pictures` + 4 functions (`list_visible_group_pictures`, `can_view_group_picture`, `fn_trek_group_pictures_audit`, `fn_trek_group_pictures_guard`); delete empty `group-pictures` bucket. |
| **3B** | **Manual Storage Setup (`Step 13B`)** *(only if Step 13 printed `STEP13_STORAGE_NOTICE`, or if Step 14 Check 10 reports `BLOCKED`)* | Step `13` committed (`public.can_view_group_picture(text)` and `public.has_admin_role(text[])` must exist first). | **Yes (Required in Dashboard Storage UI)** | Private bucket `group-pictures` (`public = false`, `5 MB`, JPEG/PNG/WebP) + 4 `storage.objects` policies visible in Storage → Policies. | **Yes** (Bucket/policies updated in Storage UI). | Remove the 4 `Group pictures ...` policies and empty `group-pictures` bucket via **Dashboard → Storage**. |
| **4** | `14_STEPS_11_13_VERIFICATION.sql` | Steps `11`, `12`, `13` (+ `13B` if applicable) complete. | **No (`READ_ONLY`)** | 15-row check table: Checks `1–14` report `PASS` (Check `10` may report `BLOCKED` if public-bucket policies from Stage 6 require Dashboard UI tightening; Check `15` intentionally reports `NOT TESTED` for live runtime QA). | **Yes** (`SELECT` catalog inspection only). | None required (no database modifications). |

> [!NOTE]
> **About Step 10 vs Step 14 after running 11–13:** Re-running `10_FINAL_STAGING_VERIFICATION.sql` after Steps 11–13 will flag the newly added 16 functions as "extra" in Step 10 Check 4. That is expected — `14_STEPS_11_13_VERIFICATION.sql` Check 1–2 supersedes Step 10 Check 4 (`17 + 1 + 11 + 4 = 33` expected functions).  
> **About Step 13B UI Policy Creation:** On hosted Supabase, if SQL Editor (`postgres`) lacks ownership on `storage.objects` for `CREATE POLICY`, create bucket `group-pictures` in **Storage → New bucket** (**Public bucket: OFF**, file size limit **5 MB**, allowed MIME types `image/jpeg, image/png, image/webp`) and create the 4 policies listed in [`00_README_EXECUTION_GUIDE.md`](../../ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md#L57-L76) under **Storage → Policies → `storage.objects`**. Also confirm `"Admin images write/update/delete"` on `trek-images`/`gallery-images`/`hero-images` use `public.has_admin_role(array['super_admin', 'content_admin'])` if Step 14 Check 10 shows `BLOCKED`.

---

## 2. Edge Function Deployment (`admin-secure-ops`)

- **Supabase CLI Config:** [`supabase/config.toml`](../../supabase/config.toml) (`verify_jwt = true` under `[functions.admin-secure-ops]`, intentionally unlinked from any project ref).
- **Function Files (Staging Deploy Unit):**
  - Modified security modules:
    - [`supabase/functions/admin-secure-ops/authz.ts`](../../supabase/functions/admin-secure-ops/authz.ts) — adds `decodeJwtPayload`, enforces `privilegedSession.auth_session_id === currentSessionId` (binds step-up to current Auth JWT `session_id`), and explicitly checks `privilegedSession.aal_level === 'aal2'` when MFA is required.
    - [`supabase/functions/admin-secure-ops/handler.ts`](../../supabase/functions/admin-secure-ops/handler.ts) — passes verified `accessToken` into `userClient.auth.getUser(accessToken)` and `userClient.auth.mfa.getAuthenticatorAssuranceLevel(accessToken)`, extracts verified `claims.session_id` & `claims.aal`, queries `privileged_sessions.auth_session_id`, and checks `userData.user.factors`.
  - Unchanged entrypoint: [`supabase/functions/admin-secure-ops/index.ts`](../../supabase/functions/admin-secure-ops/index.ts)
- **Dependency Ordering:** **Deploy ONLY AFTER Step `11` (`11_ADMIN_AUTH_AUDIT_HARDENING_MIGRATION.sql`) commits** (`handler.ts:218` selects `auth_session_id` from `privileged_sessions`).
- **Required Deployment Commands (Staging ONLY):**
  ```powershell
  # 1. Verify active Staging function inventory first (read-only)
  npx supabase functions list --project-ref uygidabjpzbcmmgwnrku

  # 2. Deploy updated admin-secure-ops strictly to Staging
  npx supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku

  # 3. Verify Staging secrets exist (values remain masked)
  npx supabase secrets list --project-ref uygidabjpzbcmmgwnrku
  ```
- **Required Secrets:**
  - **No new secrets added** by these changes.
  - Platform-injected at runtime: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
  - Existing Staging-only secrets required for non-`health` actions (set once via `npx supabase secrets set --project-ref uygidabjpzbcmmgwnrku ...` if not already present):
    - `SMTP_SECRET` (for `test_smtp` and `send_test_email`)
    - `BACKUP_ENCRYPTION_KEY` (minimum 16 chars; 32 chars recommended, for `generate_encrypted_backup_manifest`)
    - `APPROVED_SMTP_HOSTS` (optional comma-separated SMTP host allowlist for custom SMTP provider)
- **Required Permissions:**
  - Supabase CLI logged in (`npx supabase login` or `SUPABASE_ACCESS_TOKEN`) as a Supabase organization **Owner / Admin / Developer** with Edge Function management permissions on project `uygidabjpzbcmmgwnrku`. (Database `postgres` credentials alone cannot deploy Edge Functions.)
- **Deployment Rollback Procedure:**
  1. Checkout the last known-good version of `supabase/functions/admin-secure-ops/` into a clean worktree/temp path (`git show <prior_commit>:supabase/functions/admin-secure-ops/...`) and re-run `npx supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku`. *(Note: if rolling back `admin-secure-ops` below the `auth_session_id` version, keep or roll back Step 11 symmetrically as needed.)*
  2. For immediate emergency disablement before redeploying a fix, delete the function from Staging (`npx supabase functions delete admin-secure-ops --project-ref uygidabjpzbcmmgwnrku`) or rotate/unset `SMTP_SECRET` and `BACKUP_ENCRYPTION_KEY`.

---

## 3. Frontend Release Specification

### A. Complete Frontend File Inventory
**Added Frontend & Support Files:**
- Admin core & views: `src/admin/adminAccess.js`, `src/admin/adminSessionContext.jsx`, `src/admin/editors/GroupPicturesManager.jsx`, `src/admin/editors/PrivacyComplianceView.jsx`, `src/admin/editors/ReviewModerationView.jsx`, `src/admin/modules/` (`BusinessFinanceView.jsx`, `CloudAndBackupView.jsx`, `EmailSmtpView.jsx`, `EnterpriseCmsViews.jsx`, `RevisionsApprovalsView.jsx`, `SecurityOperationsView.jsx`, `ThemeStudioView.jsx`)
- Public components & reviews UI: `src/components/CookieConsent.jsx`, `src/components/GroupPicturesGallery.jsx`, `src/components/ImageLightbox.jsx`, `src/components/reviews/` (`MyTrekReviews.jsx`, `ReviewFormModal.jsx`, `StarRating.jsx`, `TrekReviews.jsx`)
- Libraries, platform abstraction & legal/CMS pages: `src/lib/` (`cms.js`, `consent.js`, `groupPictures.js`, `imageValidation.js`, `mediaReferences.js`, `privacy.js`, `reviews.js`, `theme.js`), `src/config/`, `src/modules/design_team/pages/` (`PrivacyDashboardPage.jsx`, `PublicCmsPages.jsx`, `UnsubscribePage.jsx`), `src/modules/legal/`, `src/services/`
- Environment & guardrails: `.env.staging.example`, `scripts/envGuard.mjs`, `scripts/test_p0_remediation.mjs`

**Modified Tracked Frontend & Build Files:**
- Build/config: `.gitignore`, `index.html`, `package.json`, `tailwind.config.js`, `vite.config.js` *(deleted legacy `public/diag.html`)*
- Admin UI: `src/admin/` (`AdminRouter.jsx`, `Dashboard.jsx`, `MfaChallenge.jsx`, `MfaEnroll.jsx`), `src/admin/editors/` (`AnnouncementManager.jsx`, `CategoryManager.jsx`, `GalleryManager.jsx`, `ImageManager.jsx`, `ItineraryEditor.jsx`, `MessagesView.jsx`, `PlanningRequestsView.jsx`, `PriceEditor.jsx`, `SocialLinksEditor.jsx`, `TermsEditor.jsx`, `TrekGuidelinesEditor.jsx`, `_shared.jsx`)
- Public router, components & libraries: `src/app/AppRouter.jsx`, `src/components/` (`AnnouncementBanner.jsx`, `ContactSection.jsx`, `DriveImage.jsx`, `FeaturedTreks.jsx`, `Gallery.jsx`, `Intro.jsx`, `Testimonials.jsx`, `TrekGuidelines.jsx`), `src/lib/` (`auth.js`, `catalog.js`, `drive.js`, `pricing.js`, `treks.js`), `src/modules/design_team/` (`cards/ExperienceCard.jsx`, `footer/MainFooter.jsx`, `header/ProfileMenu.jsx`, `home/HomeHero.jsx`, `home/HomepageSections.jsx`, `pages/AccountPages.jsx`, `pages/HomePage.jsx`, `pages/InfoPages.jsx`, `pages/MyBookingsPage.jsx`, `pages/OffersPage.jsx`, `pages/ProfilePage.jsx`)

### B. Required Environment Variables (`.env.staging.local` / Preview Hosting)
Verified against [`scripts/envGuard.mjs`](../../scripts/envGuard.mjs) and [`.env.staging.example`](../../.env.staging.example) (**no new env variables added**):
- **Required in Staging mode (`--mode staging`):**
  - `VITE_SUPABASE_URL=https://uygidabjpzbcmmgwnrku.supabase.co`
  - `VITE_SUPABASE_ANON_KEY=<staging-anon-or-publishable-key>`
- **Recommended Isolation Guards:**
  - `VITE_APP_ENV=staging` *(never `production`)*
  - `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`
  - `VITE_GOOGLE_AUTH_ENABLED=true`
  - `VITE_PLATFORM_PROVIDER=supabase`
  - *(Optional custom domain only: `VITE_APPROVED_CUSTOM_HOSTS`; cross-check guard: `VITE_STAGING_SUPABASE_REF`)*

### C. New Routes
Public routes added in [`src/app/AppRouter.jsx`](../../src/app/AppRouter.jsx):
- Public CMS hubs: `/packages`, `/pricing`, `/gallery`, `/faq`
- Customer privacy & unsubscribe: `/account/privacy` *(authenticated via `ProtectedCustomerRoute`)*, `/unsubscribe`
- Legal & compliance pages: `/privacy-policy`, `/terms-and-conditions`, `/refund-policy`, `/cookie-policy`, `/data-protection`, `/subprocessors`
*(Admin routes `/antariksha-control-panel` and `/control-room` remain in [`src/App.jsx`](../../src/App.jsx).)*

### D. Changed & New API / RPC / Storage Contracts
- **Step 11 (`11_ADMIN_AUTH_AUDIT_HARDENING_MIGRATION.sql`):**
  - New RPC: `admin_mfa_satisfied()` (`authenticated`).
  - Updated RPCs: `open_privileged_session(p_scope)`, `validate_privileged_session(p_session_id)`, `revoke_privileged_session(p_session_id)`, `restore_content_revision(p_revision_id)` — bound to JWT `session_id` via `privileged_sessions.auth_session_id` (`content_admin` now included in `open_privileged_session`); invalidates old pre-Step-11 `privileged_sessions` rows (re-step-up required).
  - Table lockdown: `audit_log` is **server-write-only** (`INSERT`/`UPDATE`/`DELETE` revoked from `anon`, `authenticated`; client inserts fail intentionally).
- **Step 12 (`12_REVIEWS_CONSENT_RATINGS_MIGRATION.sql`):**
  - New Customer RPCs (`authenticated`): `get_my_review_eligibility()`, `submit_trek_review(...)`, `update_my_trek_review(...)`, `set_my_review_permission(...)`, `delete_my_trek_review(...)`.
  - New Admin RPCs (`authenticated`, enforced `super_admin`/`content_admin` + `admin_mfa_satisfied()`): `moderate_trek_review(...)`, `admin_delete_trek_review(...)`.
  - New Public RPCs (`anon, authenticated`): `get_public_trek_reviews(p_trek_id, p_limit, p_offset)`, `get_trek_rating_summary(p_trek_id)`.
  - `testimonials` `anon` privileges narrowed to safe columns (`user_id`, `booking_id`, `moderation_reason` revoked from `anon`), and `testimonials_public_read` requires `is_published = true AND moderation_status = 'approved' AND permission_granted = true`.
- **Step 13 (`13_GROUP_PICTURES_STORAGE_MIGRATION.sql`):**
  - New Table (`authenticated` with admin RLS): `trek_group_pictures`.
  - New Public RPCs (`anon, authenticated`): `can_view_group_picture(p_storage_path)`, `list_visible_group_pictures(p_trek_id, p_limit, p_offset)`.
- **Edge Function `admin-secure-ops`:**
  - Step-up actions (`test_smtp`, `send_test_email`, `generate_encrypted_backup_manifest`) require verified JWT `aal = 'aal2'`, matching `session_id === privileged_sessions.auth_session_id`, and `privileged_sessions.aal_level === 'aal2'`.

### E. Dependencies & Storage Bucket Assumptions
- **New npm dependencies:** **None** (`package.json` dependencies unchanged).
- **Storage buckets assumed by frontend:**
  - Existing **public** buckets: `trek-images`, `gallery-images`, `hero-images` (`5 MB`, `image/jpeg, image/png, image/webp`; client upload generates UUID paths with `upsert: false`, magic-byte/dimension checks via [`imageValidation.js`](../../src/lib/imageValidation.js), and `MediaLibraryView` blocks delete via [`mediaReferences.js`](../../src/lib/mediaReferences.js) when URLs are still referenced).
  - New **private** bucket (Step 13 / 13B): `group-pictures` (`public = false`, `5 MB`, `image/jpeg, image/png, image/webp`), strictly accessed via 1-hour `createSignedUrls()` governed by `can_view_group_picture(name)` and path regex `^group/[a-z0-9_-]{1,80}/[0-9]{4}/[0-9a-f-]{36}\.(jpg|png|webp)$`.

### F. Frontend Build & Staging Release Commands
```powershell
# 1. Verify offline security/contract tests before building
npm run test:p0

# 2. Populate gitignored .env.staging.local from .env.staging.example (Staging ref uygidabjpzbcmmgwnrku ONLY)
# 3. Validate env isolation and build Staging bundle cleanly
npm run build:staging
```

---

## 4. Existing Data Preservation Guarantees

| Protected Asset | Preservation Mechanism Verified in Migrations `11–14` |
|---|---|
| **28 Existing Treks** | Steps `11–13` execute **zero** `DELETE`, `TRUNCATE`, or `UPDATE` statements against `public.treks`. Step `12` reads `treks` dynamically via `get_trek_rating_summary()` without altering `treks.rating`. Step `13` references `treks(id)` with `ON DELETE RESTRICT`. Step `13` summary and Step `14` Check 14 verify `(select count(*) from public.treks) = 28`. |
| **Existing Bookings** | No mutations or deletions on `public.bookings`. Step `12` (`testimonials.booking_id` FK `ON DELETE SET NULL`) and Step `13` (`can_view_group_picture`) read `bookings` strictly read-only (`status = 'confirmed'`, `user_id`, `trek_id`, `trek_date`). |
| **Existing Users & Profiles** | Zero mutations on `auth.users` or `public.profiles`. Zero automatic administrator creation or role promotion in Steps `11–13`. Unverified MFA cleanup in `MfaEnroll.jsx` touches only `status !== 'verified'` factors on mount. |
| **Existing Images & Storage Objects** | Existing public buckets (`trek-images`, `gallery-images`, `hero-images`) keep their existing files and public read access (`Step 13` lines `382–385` only re-assert `5 MB` and JPEG/PNG/WebP upload constraints). `gallery_images` rows remain intact (`Step 11` only updates `gallery_public_read` policy to also check `publication_status = 'published'`). |
| **Existing Testimonials & Other DB Records** | Step `12` explicitly retains all existing `testimonials` content and adds new columns non-destructively (`ADD COLUMN IF NOT EXISTS`). The single existing-data update flips `is_published = false` **only** on rows lacking `moderation_status = 'approved'` or `permission_granted = true` (consent compliance), leaving row text/history intact. Pre-Step-11 `privileged_sessions` rows remain in the table (merely fail future validation cleanly after expiring in ≤ 15 min). |

---

## 5. Complete Staging Deployment & Rollback Sequence

### Phase 0 — Local Build Check (Operator Machine)
```powershell
npm run test:p0
npm run build:staging
```
Confirm `26/26 PASS` and clean Staging build against `uygidabjpzbcmmgwnrku` (blocked automatically by `envGuard.mjs` if Production ref `nyeuhreixmpajemmhhwb` is present).

### Phase 1 — Manual Database Migrations in Staging SQL Editor (`uygidabjpzbcmmgwnrku`)
Verify URL shows `https://supabase.com/dashboard/project/uygidabjpzbcmmgwnrku/...` before every tab. Run **one script per tab**:
1. *(Optional snapshot)* Run read-only `SELECT id, reviewer_name, trek_id, moderation_status, is_published, permission_granted FROM public.testimonials ORDER BY created_at;` and save output.
2. Run **`ANTHARIKSHA_STAGING_SQL/11_ADMIN_AUTH_AUDIT_HARDENING_MIGRATION.sql`** → confirm `STEP11_MIGRATION_COMMITTED`.
3. Run **`ANTHARIKSHA_STAGING_SQL/12_REVIEWS_CONSENT_RATINGS_MIGRATION.sql`** → confirm `STEP12_MIGRATION_COMMITTED` + summary counts.
4. Run **`ANTHARIKSHA_STAGING_SQL/13_GROUP_PICTURES_STORAGE_MIGRATION.sql`** → confirm `STEP13_MIGRATION_COMMITTED` and check whether `STEP13_STORAGE_APPLIED` or `STEP13_STORAGE_NOTICE` was emitted.
5. **If `STEP13_STORAGE_NOTICE` appeared (Step 13B):** In **Dashboard → Storage**, create private bucket `group-pictures` (`Public: OFF`, `5 MB`, `image/jpeg, image/png, image/webp`) and add the 4 `storage.objects` policies from `00_README_EXECUTION_GUIDE.md`.
6. Run **`ANTHARIKSHA_STAGING_SQL/14_STEPS_11_13_VERIFICATION.sql`** → verify Checks `1–9` and `11–14` return `PASS`. If Check `10` returns `BLOCKED`, tighten `"Admin images write/update/delete"` in **Dashboard → Storage → Policies** to call `public.has_admin_role(array['super_admin', 'content_admin'])`.

### Phase 2 — Edge Function Deployment (ONLY after Phase 1 Step 11 commits)
```powershell
npx supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku
npx supabase secrets list --project-ref uygidabjpzbcmmgwnrku
```
Confirm `SMTP_SECRET` and `BACKUP_ENCRYPTION_KEY` are set if testing SMTP or encrypted backups.

### Phase 3 — Frontend Staging Preview Deployment
Deploy the `npm run build:staging` output (`dist/`) to the Staging preview target configured exclusively with Staging env vars (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` for `uygidabjpzbcmmgwnrku`).

### Phase 4 — Post-Deployment Staging Smoke & Admin QA (Manual Gate)
1. Confirm **Auth Dashboard Settings**: TOTP MFA enabled, Leaked Password Protection enabled, and Auth MFA rate limits verified.
2. Onboard Staging QA test admin account(s) **only with explicit owner approval** (`profiles.role = 'admin'` + `admin_role_assignments`).
3. Verify live flows matching Step `14` Check `15` (`live_mfa_step_up_review_and_upload_flows`):
   - TOTP enroll (`MfaEnroll`) & challenge (`MfaChallenge`) + 5-attempt cross-tab lockout sign-out;
   - Step-Up session (`privileged_sessions.auth_session_id`) + `admin-secure-ops` (`health` + step-up ops) + `restore_content_revision`;
   - Customer review eligibility & submit/edit/permission toggle in My Bookings + admin moderation in `ReviewModerationView` + trek card/detail rating aggregation;
   - Private `group-pictures` upload (`GroupPicturesManager`), consent recording, publish, and signed-URL rendering for `anon` and confirmed trek-date participants;
   - Media Library reference guard preventing deletion of in-use assets.

### Phase 5 — Ordered Rollback Sequence (If Staging Release Must Be Reverted)
1. **Frontend:** Revert Staging preview host to the previous Staging deployment / build artifact.
2. **Edge Function:** Redeploy prior `supabase/functions/admin-secure-ops/` commit to `uygidabjpzbcmmgwnrku` (or `npx supabase functions delete admin-secure-ops --project-ref uygidabjpzbcmmgwnrku` in an emergency).
3. **Database (Reverse Order `13 → 12 → 11`):** Execute the manual rollback blocks at the bottom of `13`, then `12`, then `11` (always export `trek_group_pictures` and empty `group-pictures` bucket before dropping the bucket; never weaken consent/audit safeguards in Production).

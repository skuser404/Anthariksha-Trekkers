# Fix & Implementation Report: MFA, Group Pictures, Reviews, Storage & Audit

**Date:** 2026-11-28
**Environment:** Local repository only. Targets Staging `uygidabjpzbcmmgwnrku`.
**Not done (by instruction):** no SQL run remotely, no migrations applied, no Edge Functions deployed, no commits, no live QA. Production `nyeuhreixmpajemmhhwb` was not contacted.
**Local evidence:** `npm run test:p0` passes **26/26** (`ALL 26 P1/P2 VERIFICATION TESTS PASSED`: 7 new tests plus 1 rewritten as behavioural checks). `npm run build` / Staging build remains governed by [`scripts/envGuard.mjs`](../../scripts/envGuard.mjs). Both are local checks, not live verification.
**Deployment Runbook:** [`docs/enterprise/57_STAGING_DEPLOYMENT_RUNBOOK.md`](./57_STAGING_DEPLOYMENT_RUNBOOK.md) contains the full step-by-step manual SQL (`11 → 14`), Dashboard Storage (`13B`), Edge Function (`admin-secure-ops`), frontend Staging release, data-preservation guarantees, and rollback procedures.

---

## 1. Migrations awaiting manual execution (Staging only, in this order)

Run these after steps 01–10 in `ANTHARIKSHA_STAGING_SQL/` and their verifications. Use one SQL Editor tab per file. See `00_README_EXECUTION_GUIDE.md`.

| Step | File | Type | Rollback |
|---|---|---|---|
| 11 | `11_ADMIN_AUTH_AUDIT_HARDENING_MIGRATION.sql` | MIGRATION | Manual block at end of file |
| 12 | `12_REVIEWS_CONSENT_RATINGS_MIGRATION.sql` | MIGRATION | Manual block at end of file |
| 13 | `13_GROUP_PICTURES_STORAGE_MIGRATION.sql` | MIGRATION | Manual block at end of file |
| 13B | Manual Storage setup in the guide | Dashboard | Only if step 13 prints `STEP13_STORAGE_NOTICE` |
| 14 | `14_STEPS_11_13_VERIFICATION.sql` | READ_ONLY | n/a |

Every migration:
- fails closed in a preflight;
- runs in one transaction;
- pins `search_path = pg_catalog, pg_temp`;
- grants EXECUTE and table privileges explicitly (step 09 removed default grants);
- ends with post-condition checks that roll everything back on mismatch.

No rows are deleted. The 28 treks are untouched, and step 14 checks them.

## 2. Security fixes

| # | Fix | Where |
|---|---|---|
| 1 | `MFA_REQUIRED = false` removed. MFA is enforced per `admin_role_assignments.require_mfa`, and any enrolled factor always requires AAL2. Unknown MFA state fails closed. | `src/admin/AdminRouter.jsx`, `src/admin/adminAccess.js` |
| 2 | Dashboard access requires an active admin profile **and** an active, recognised role assignment. `profiles.role = 'admin'` alone is refused, and a missing RBAC table fails closed (the old code allowed this). | `adminAccess.js` |
| 3 | Admin context defaulted to `super_admin` (and fell back to it when the table was missing). It now defaults to deny-all, and the role comes only from the validated assignment. | `src/admin/adminSessionContext.jsx` |
| 4 | Removed the swallowed `open_privileged_session` error and the fake `local-reauth-pending-sql` session. A privileged session exists only when the server returns one, and it is rehydrated via `validate_privileged_session`. | `adminSessionContext.jsx` |
| 5 | Step-up with TOTP no longer re-enters the password. `signInWithPassword` would have replaced an AAL2 session with AAL1. | `adminSessionContext.jsx` |
| 6 | Privileged sessions are bound to the Auth session (`auth_session_id`, the JWT `session_id`). They are invalid after sign-out or in another browser, and revocation is audited. | Step 11, Edge `authz.ts` |
| 7 | `content_admin` couldn't open a privileged session, yet `restore_content_revision` required one for that role. Now consistent. | Step 11 |
| 8 | **Edge Function auth bug.** The server-side client called `auth.getUser()` and `getAuthenticatorAssuranceLevel()` without the token, so neither could read the caller's session. Both now pass the verified token, read AAL from the verified claim, and require the step-up session to match the JWT `session_id` and be AAL2 when MFA is required. | `supabase/functions/admin-secure-ops/handler.ts`, `authz.ts` |
| 9 | The MFA lockout is hydrated on mount, persisted per user and factor, and synced across tabs. Five wrong codes **sign the session out**, so this doesn't rely on browser storage alone. Expired challenges and rate-limit errors are not counted as wrong guesses. | `src/admin/MfaChallenge.jsx` |
| 10 | The TOTP secret is no longer called a "backup key". It is hidden by default, never logged, and wiped on unmount. Only unverified TOTP factors are cleaned up. | `src/admin/MfaEnroll.jsx` |
| 11 | `audit_admin_insert` let any admin insert audit rows with a forged `actor`. It is dropped, and INSERT/UPDATE/DELETE are revoked from client roles. Audit rows now come only from SECURITY DEFINER functions and triggers or the service role. | Step 11 |
| 12 | Public reviews require `is_published AND approved AND permission_granted`, and the DB guard trigger enforces it on every write path. Anon gets safe columns only. | Step 12 |
| 13 | The homepage showed 12 hard-coded "reviews" with no recorded permission. These are removed from the bundle and archived in `docs/legacy/curated_testimonials_archive.json`. | `src/components/Testimonials.jsx` |
| 14 | `gallery_public_read` now also requires `publication_status = 'published'`. | Step 11 |
| 15 | Uploads no longer trust the browser MIME type. They check magic bytes, extension/MIME agreement, size and dimensions, use generated object names, and set `upsert: false` (no silent overwrite). SVG and markup are blocked everywhere, including Theme Studio. | `src/lib/imageValidation.js`, `supabaseAdapter.js`, `theme.js` |
| 16 | `javascript:`, SVG data URIs, protocol-relative and `http:` image URLs are rejected on render and on admin save. | `drive.js`, `GalleryManager.jsx`, `ImageManager.jsx` |
| 17 | `repository.update()` / `remove()` reported success when RLS matched zero rows. They now throw. Storage `removeObject` does the same. | `src/services/platform/supabaseAdapter.js` |
| 18 | The Media Library refuses to delete a file still referenced by treks, gallery, trek images, itinerary days, destinations or themes, and fails safe if any lookup errors. It is now paginated. | `EnterpriseCmsViews.jsx`, `src/lib/mediaReferences.js` |

## 3. Features implemented

**Group pictures (Priority 2)**
- **Table:** `trek_group_pictures`. It references `treks` and the optional existing `batches` entity (a trigger checks the batch belongs to the same trek), and stores `trek_date` for matching participants. Bookings have no batch id, so they are matched on trek plus date.
- **Storage:** a private bucket with signed URLs only. Storage RLS uses the same `can_view_group_picture()` rule as the table.
- **Workflow:** upload is private and pending → approve → record participant consent → publish. Withdrawn consent or rejection forces the picture private, and a CHECK constraint makes "published without approval and consent" impossible. Replacing the image resets review. Everything is audited.
- **Optional sharing:** an approved picture can be shared with signed-in participants of that trek date before public release.
- **Admin (`GroupPicturesManager`):** upload with validated preview, trek and batch link, caption and description editing, replace, delete with confirmation, approve and reject (with reason), record or withdraw consent, publish and unpublish, trek and status filters, fullscreen viewer.
- **Public:** a section on trek detail pages and a filterable gallery on `/gallery`. Both are responsive, with loading, error and empty states, a fullscreen viewer (keyboard and swipe), and automatic refresh of expired signed URLs.

**Reviews and consent (Priority 3)**
- Customers can review only from My Bookings. Eligibility (booking owned by `auth.uid()`, `status = 'confirmed'`, past `trek_date`, trek matching the booking) is checked on the server.
- One review per booking, rating 1–5, 10–600 characters, starting as `pending`.
- Publication permission is a separate, unticked checkbox. Only the reviewer can grant it; the reviewer or an admin can withdraw it.
- Customers can edit their own review (which returns it to moderation), withdraw or grant permission, or delete it.
- Admin moderation offers approve, reject, request changes, publish, unpublish, revoke permission, record written permission (editorial reviews only) and delete, with reason dialogs.
- Every decision writes reviewer id, moderator, decision, reason and timestamp to `audit_log`. Only `super_admin` and `content_admin` can moderate, and AAL2 is required.

**Dynamic ratings:** the average and count come from approved, consented, published reviews only (`get_trek_rating_summary`). They appear on trek cards (with count) and on the trek detail page. The static `treks.rating` column is no longer displayed, and its data is unchanged.

**Image fallback:** `DriveImage` resets when `src` changes, then falls back to a web-sized brand photo, then to a visible placeholder. It never leaves an invisible `<img>`.

## 4. Files

**New:**
- `ANTHARIKSHA_STAGING_SQL/` 11, 12, 13, 14
- `src/admin/adminAccess.js`
- `src/admin/editors/ReviewModerationView.jsx`
- `src/admin/editors/GroupPicturesManager.jsx`
- `src/components/ImageLightbox.jsx`
- `src/components/GroupPicturesGallery.jsx`
- `src/components/reviews/` `StarRating.jsx`, `TrekReviews.jsx`, `ReviewFormModal.jsx`, `MyTrekReviews.jsx`
- `src/lib/` `imageValidation.js`, `mediaReferences.js`, `reviews.js`, `groupPictures.js`
- `docs/legacy/curated_testimonials_archive.json`
- this report

**Modified:**
- `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md`
- `src/admin/` `AdminRouter.jsx`, `adminSessionContext.jsx`, `MfaEnroll.jsx`, `MfaChallenge.jsx`, `Dashboard.jsx`
- `src/admin/editors/` `GalleryManager.jsx`, `ImageManager.jsx`
- `src/admin/modules/` `EnterpriseCmsViews.jsx`, `ThemeStudioView.jsx`
- `src/components/` `DriveImage.jsx`, `Testimonials.jsx`, `FeaturedTreks.jsx`
- `src/lib/` `drive.js`, `theme.js`, `cms.js`, `catalog.js`
- `src/services/platform/supabaseAdapter.js`
- `src/modules/design_team/pages/` `MyBookingsPage.jsx`, `PublicCmsPages.jsx`
- `src/modules/design_team/cards/ExperienceCard.jsx`
- `supabase/functions/admin-secure-ops/` `authz.ts`, `handler.ts`
- `scripts/test_p0_remediation.mjs`

## 5. Environment variables & deployment dependencies

- **Frontend Staging env vars (no new variable names added):** `VITE_APP_ENV=staging`, `VITE_SUPABASE_URL`, `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`, `VITE_SUPABASE_ANON_KEY`, `VITE_GOOGLE_AUTH_ENABLED`, `VITE_PLATFORM_PROVIDER=supabase` (optional: `VITE_APPROVED_CUSTOM_HOSTS`, `VITE_STAGING_SUPABASE_REF`). See `.env.staging.example`.
- **Edge Function `admin-secure-ops`:** No new secrets required (`SMTP_SECRET`, `BACKUP_ENCRYPTION_KEY`, optional `APPROVED_SMTP_HOSTS`; runtime supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). **Deploy only AFTER Step 11 (`11_ADMIN_AUTH_AUDIT_HARDENING_MIGRATION.sql`) commits**, because `handler.ts` selects `privileged_sessions.auth_session_id`.

## 6. Remaining work that needs Staging access (not doable locally)

Follow the complete execution sequence in [`57_STAGING_DEPLOYMENT_RUNBOOK.md`](./57_STAGING_DEPLOYMENT_RUNBOOK.md):
1. Ensure Steps `01–10` are verified complete, then run Steps `11 → 14` in order and share each output. Do Step `13B` in Dashboard Storage if Step 13 prints `STEP13_STORAGE_NOTICE` (and verify Check 10 for public bucket policies).
2. Redeploy the `admin-secure-ops` Edge Function to Staging (`npx supabase functions deploy admin-secure-ops --project-ref uygidabjpzbcmmgwnrku`) **after Step 11**. It needs no new secrets.
3. Deploy the Staging frontend build (`npm run build:staging`) with `.env.staging.local` pointing strictly to `uygidabjpzbcmmgwnrku`.
4. Onboard a Staging admin manually (`admin_role_assignments`; no automatic promotion), then execute live QA:
   - TOTP enrollment and challenge (`MFA` per `require_mfa`);
   - 5-attempt lockout & cross-tab sign-out recovery;
   - Step-up (`privileged_sessions.auth_session_id`) and `admin-secure-ops` Edge actions;
   - Customer review submission from a past confirmed booking in My Bookings;
   - Review moderation + dynamic rating summaries;
   - Group picture upload, consent recording, publish, and signed-URL viewing as `anon` and confirmed participants.
5. **Content decision:** after Step 12, existing testimonials without recorded permission stop being public (`is_published = false` while keeping content intact). Archived stories (`docs/legacy/curated_testimonials_archive.json`) can be re-entered as editorial testimonials and published once written permission is recorded via `record_offline_permission`.
6. **Known limit:** Supabase Auth's server-side MFA rate limits are configured in the Supabase dashboard, not in this repo. Confirm them during QA.

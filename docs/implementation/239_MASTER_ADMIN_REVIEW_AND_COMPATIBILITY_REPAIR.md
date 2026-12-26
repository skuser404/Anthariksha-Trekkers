# 239 — Master Admin, Review Approval, Compatibility, Navigation & Integration Repair

- **Date:** 2026-12-25
- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Branch / HEAD:** `release/anthariksha-dec-2026` @ `28923aa` (local changes kept uncommitted per owner instruction)
- **Staging target:** `uygidabjpzbcmmgwnrku` (zero SQL executed; zero deploys)
- **Production target:** `nyeuhreixmpajemmhhwb` (strictly read-only/untouched; zero mutations)

---

## 1. Root Causes & Status Table

| Issue | Status | Root Cause |
| --- | --- | --- |
| **Approved reviews not public (`Approve: done · approved but NOT public`)** | **FIXED AND LOCALLY VERIFIED** (DB diagnostic SQL prepared for live Staging row check) | `ReviewPage.jsx` keeps `permission_granted` unticked (`false`) by default for DPDP consent. `submit_open_trek_review()` stores `permission_granted = false` when unchecked, and `moderate_trek_review()` (Step `45`/`114`) intentionally sets `is_published = coalesce(permission_granted, false) and v_can_publish`, keeping unconsented reviews hidden even after approval (`not_public_reasons: ['reviewer_permission_missing']` / `'written_permission_not_recorded'` / `'publish_permission_missing'`). Additionally: (a) `ReviewModerationView.jsx` gated `Publish`/`Unpublish` behind `canModerate` instead of `canPublish`, gave no pre-click warning when approving a no-consent review, and didn't highlight `Approve & record written permission` for editorial rows; (b) `CmsProvider` (`src/lib/cms.js`) silently swallowed `fetchAllPublicReviews()` errors as `[]` instead of surfacing an error + Retry state in `Testimonials.jsx`; (c) `TrekReviews.jsx` didn't display an average rating when only guest/editorial approved reviews existed for a trek; (d) `ReviewPage.jsx` didn't clearly warn guests that leaving publication consent unchecked keeps their review permanently private. |
| **`Could not load trips: column treks.district does not exist`** | **FIXED AND LOCALLY VERIFIED** | Verified from local hosted snapshots (`reconcile_staging.json` vs `reconcile_prod.json`): Staging (`69` cols) has `treks.district`, while Production (`39` cols) and pre-Step-43 schemas lack `district`, `state`, `country`, `experience_category`, `availability_status`, and `bookable`. `TripStatusView.jsx` unconditionally selected `district`, failing the entire query whenever run against a database missing that column. |
| **Steps 43, 50, 76, 99 & 100 DB features** | **DATABASE MIGRATION VERIFICATION REQUIRED** (tables already exist on Staging per snapshot; zero blind reruns) | Read-only snapshot `reconcile_staging.json` (`2026-12-25T08:58:50Z`) shows: Step `43` (`trek_pricing`, `trek_pricing_history`, `treks.district`), Step `50` (`catalogue_states`, `seasonal_campaigns`, `campaign_treks`, `homestays`, `trek_add_ons`, `coupons`, `coupon_redemptions`), Step `76` dependencies (Steps `66`, `68`, `72`, `74` tables + `admin_dashboard_operations_summary`), Step `99` (all 9 `trek_lead_*` tables + private `ops-evidence` bucket `public=false`, 4 storage policies), and Step `100` (`google_integration_configs`) already exist on Staging. Function signatures for `admin_operations_report`, `admin_export_report`, `admin_save_google_integration_metadata`, etc. are verified via read-only SQL `118`. |
| **Google Workspace Adapter (Step 100)** | **OWNER CONFIGURATION REQUIRED** (code hardened & verified locally) | Client ID format and sender-email vs Workspace-domain matching were previously unvalidated, and `ops_check_google_integration` only checked env-var presence without validating token refresh or checking `gmail.send`, `drive.file`, and `spreadsheets` separately. Hardened both client validator, Edge Function, and Admin panel; stays safely disabled until secrets are supplied and verified. |
| **Social Media Links — LinkedIn** | **FIXED AND LOCALLY VERIFIED** (owner to confirm real LinkedIn URL in Admin) | `linkedin` existed in `socialLinks.js` and `MainHeader.jsx`, but: (a) `validateSocialUrl()` accepted bare `https://www.linkedin.com/` roots; (b) `Dashboard.jsx` card description omitted LinkedIn; (c) `SocialLinksEditor.jsx` lacked a LinkedIn URL hint; (d) legacy `src/components/Footer.jsx` still maintained a private `STATIC_LINKS` array without LinkedIn; (e) `MainHeader.jsx` mobile drawer omitted non-core active social links such as Google Business / YouTube. |
| **Homepage Explore popup/modal** | **FIXED AND LOCALLY VERIFIED** (already fixed on `release/anthariksha-dec-2026`; live `main` `0aabbc8` still deploys `ExperienceModalOverlay`) | `git grep` confirmed `origin/main` (`0aabbc8`) still mounts `ExperienceModalOverlay` in `AppRouter.jsx`, whereas `release/anthariksha-dec-2026` (`28923aa`) already removed it so every homepage `Explore` button navigates directly via React Router `<Link to="...">` to `/explore`, `/experiences`, `/experiences/:slug`, `/destinations?view=india`, or `/destinations?view=international`. Regression assertions added. |

---

## 2. Files Changed (Local Only — Uncommitted)

- [ReviewPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/reviews/ReviewPage.jsx) — Explicit opt-in consent copy & live status pill explaining homepage + selected trek page visibility (and guest irreversibility when unchecked).
- [ReviewModerationView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/ReviewModerationView.jsx) — Fixed `canPublish` vs `canModerate` button gating; highlighted `Approve & record written permission` for editorial rows; added pre-click amber heads-up warning on pending no-consent reviews.
- [cms.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/cms.js) — Tracked `reviewsError` and exposed `reloadReviews()` via `useRef` instead of silently swallowing public review RPC failures into `[]`.
- [Testimonials.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/Testimonials.jsx) — Added honest error state + Retry button when `reviewsError` is set and zero reviews loaded; kept empty state strictly for successful empty responses.
- [TrekReviews.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/reviews/TrekReviews.jsx) — Displays exact approved-review average rating + count when `get_trek_rating_summary()` returns `null` (e.g. non-booking-linked guest/editorial approved reviews) while keeping exact `trek_id` filtering.
- [TripStatusView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/TripStatusView.jsx) — Replaced rigid `treks.district` select with 3-tier schema-adaptive loader (`full` → `no_district` → `baseline` 39-col) plus `state`, `region`, `country`, and `category` filters and compatibility notice.
- [googleIntegrations.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/googleIntegrations.js) — Added `.apps.googleusercontent.com` Client ID validation and Workspace-domain ↔ Gmail-sender domain enforcement.
- [operationsOps.ts](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/functions/admin-secure-ops/operationsOps.ts) — Added server-side Client ID + domain/sender validation and optional `verify_live` OAuth token-refresh check evaluating `gmail.send`, `drive.file`, and `spreadsheets` separately (zero `.catch()` on builders; zero secrets logged/returned).
- [GoogleIntegrationsPanel.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/GoogleIntegrationsPanel.jsx) — Added `Test Token & Scopes` button and per-scope verification badges while keeping integration disabled until secrets & verification pass.
- [socialLinks.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/socialLinks.js) — Restricted LinkedIn URLs to valid `/in/...`, `/company/...`, `/school/...`, `/showcase/...`, or `lnkd.in/...` paths.
- [SocialLinksEditor.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/SocialLinksEditor.jsx) — Added LinkedIn URL placeholder hint.
- [Dashboard.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/Dashboard.jsx) — Added `LinkedIn` to Social Media Links card description.
- [Footer.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/Footer.jsx) — Replaced private `STATIC_LINKS` & direct Supabase query with `useSocialLinks()` + `socialIcon()`.
- [MainHeader.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/header/MainHeader.jsx) — Rendered remaining active `socialLinks` (e.g. Google Business, YouTube) in mobile drawer below quick tiles for footer ↔ mobile menu consistency.
- [test_master_repair_suite.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_master_repair_suite.mjs) — New 8-test regression suite covering review lifecycle cases 1–12, Trip Status compatibility, Google Workspace Step 100, LinkedIn validation, Explore navigation, read-only SQL guarantees, and Production config safety.

### New Owner-Executable Read-Only SQL Files
1. [117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql) — Diagnoses every review row (non-PII), exact `visibility_diagnosis`, active RPC signatures, role permissions, RLS policies, and `review-photos` bucket privacy.
2. [118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql) — Read-only verification across Steps `43`, `50`, `76`, `99`, `100`, `social_links`, and `google_integration_configs` (no mutations, no PII).

---

## 3. Approval Workflow — Before vs After

- **Before:** Reviewer submits `/review` with `permission_granted = false` (default) → admin clicks `Approve` without any pre-click warning → server sets `moderation_status = 'approved'`, `is_published = false` → toast reads `Approve: done · approved but NOT public` → role with `reviews.publish` alone couldn't see `Publish` button → homepage swallowed fetch errors silently as empty state.
- **After:** Consent choice on `/review` clearly states whether the review will be eligible publicly (and warns guests it cannot be toggled later without an account). In Admin, no-consent pending reviews show a clear pre-click heads-up, editorial reviews highlight `Approve & record written permission`, `Publish`/`Unpublish` respect `canPublish` independently, eligible approvals immediately publish to homepage (`Testimonials`) + exact selected trek (`TrekReviews`) via `invalidateRatingSummaries()` + `BroadcastChannel` + Realtime, failed approvals throw and never claim success, and homepage/trek detail pages surface real error states instead of silently hiding failures.

---

## 4. Admin Control Centre Audit (12 Modules)

| # | Module | Status | Key Verification / Notes |
| --- | --- | --- | --- |
| 1 | Social Media Links | **FIXED AND LOCALLY VERIFIED** | Central `public.social_links` CRUD, staging/diff/publish, LinkedIn path validation, footer + mobile parity. Owner to verify real LinkedIn URL. |
| 2 | Trip Status | **FIXED AND LOCALLY VERIFIED** | Schema-adaptive loader avoids `treks.district` crashes; state/region/country/category filters preserved. |
| 3 | Trip Price & Availability | **FIXED AND LOCALLY VERIFIED** | Atomic `admin_save_trek_pricing_with_variants` (Step `111`) → Step `43` fallback; closed hides price & preserves history. |
| 4 | Trip Extras | **DATABASE MIGRATION VERIFICATION REQUIRED** | Reads/writes `public.trek_add_ons` (Step `50`, table present in snapshot); honest missing-migration banner when absent. |
| 5 | States & Regions | **DATABASE MIGRATION VERIFICATION REQUIRED** | Reads/writes `public.catalogue_states` (Step `50`, table present in snapshot); linked trek counts & unavailable message intact. |
| 6 | Seasonal Campaigns | **DATABASE MIGRATION VERIFICATION REQUIRED** | Reads/writes `seasonal_campaigns` + `campaign_treks` + `CampaignPackagesPanel` (Steps `50`/`90`); isolated highlights intact. |
| 7 | Homestays | **DATABASE MIGRATION VERIFICATION REQUIRED** | Reads/writes `public.homestays` (Step `50`, table present in snapshot); draft/published/unavailable/archived lifecycle intact. |
| 8 | Coupons | **DATABASE MIGRATION VERIFICATION REQUIRED** | Server-only RPC writes (Step `50` + Step `82` drop direct REST write policies); step-up enforced; used coupons archive cleanly. |
| 9 | Reports & Exports | **DATABASE MIGRATION VERIFICATION REQUIRED** | Server-only `admin_operations_report` & `admin_export_report` (Step `76`, `admin_report` fallback Step `62`); masked PII & audited CSV. Verify RPCs with SQL `118`. |
| 10 | Google Workspace Adapter | **OWNER CONFIGURATION REQUIRED** | Non-secret metadata only; strict secret rejection; Client ID + domain/sender validation; per-scope `Test Token & Scopes`; disabled until secrets set. |
| 11 | Trek Lead Operations | **DATABASE MIGRATION VERIFICATION REQUIRED** | All 9 `trek_lead_*` tables & private `ops-evidence` bucket (`public=false`) present in Staging snapshot; expiring tokens & SHA-256 hashing intact. |
| 12 | Review Moderation | **FIXED AND LOCALLY VERIFIED** | Full approval/consent/publish separation preserved; `canPublish` bug fixed; pre-click warning; error state surfaced; exact `trek_id` filtering. |

---

## 5. Step 43 / 50 / 76 / 99 / 100 Execution Order (Do Not Blindly Rerun)

1. Run [117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql) in Staging SQL Editor (read-only).
2. Run [118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql) in Staging SQL Editor (read-only).
3. **Only if SQL `118` reports `MISSING`** for a specific step, execute in dependency order: **`43` → `50` → (`62, 66, 68, 70, 72, 74` if missing) → `76` → `99` → `100`**, each paired with its verification SQL. Do **not** rerun any step reporting `PASS`.

---

## 6. Google Workspace Owner Setup Guide (Step 100)

1. In Google Cloud Console (owner's Workspace project), create an **OAuth 2.0 Web Client ID** and enable **Gmail API**, **Google Drive API**, and **Google Sheets API**.
2. Authorize scopes: `gmail.send`, `drive.file`, and `spreadsheets`. Generate a Refresh Token for the Workspace sender account matching your domain.
3. Add **server-only** Supabase Edge Function Secrets (never in `.env`, React, or DB):
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REFRESH_TOKEN`
4. Deploy updated `admin-secure-ops` Edge Function (only after owner approval).
5. In Admin → Group Updates → Google OAuth Adapter, enter non-secret metadata (Client ID, Workspace domain, Authorized Gmail sender email, Drive Root Folder ID) → **Save OAuth Metadata** → **Verify Server Secrets** → **Test Token & Scopes**.

---

## 7. Local Verification Results

- `node scripts/test_master_repair_suite.mjs`: **8 passed, 0 failed**
- `npm.cmd run test:reviews`: **14 passed, 0 failed, 1 skipped** (env-gated PGlite sim)
- `node scripts/test_phase11_reviews_and_group_photos.mjs`: **9 passed, 0 failed**
- `npm.cmd run test:site`: **24 passed, 0 failed**
- `npm.cmd run test:catalogue`: **44 passed, 0 failed, 1 skipped** (env-gated PG sim)
- `node scripts/test_phase5_trek_lead_suite.mjs`: **9 passed, 0 failed**
- `node scripts/test_phase6_group_email_booking_invoices.mjs`: **6 passed, 0 failed**
- `node scripts/test_admin_catalogue_and_pricing.mjs`: **9 passed, 0 failed**
- `node scripts/test_consolidated_remediation.mjs`: **16 passed, 0 failed**
- `node scripts/test_tech_completion_fixes.mjs`: **13 passed, 0 failed**
- `npm.cmd run scan:secrets`: **1,752 files scanned, 0 blocking findings**
- `npm.cmd run build:staging`: **PASS** (`24.18s`, `217` prerendered pages, `217` sitemap URLs)
- `npm.cmd run quality:gate`: **67/67 passed, 0 failed, 0 skipped**
- `git diff --check`: **0 whitespace/conflict errors**

---

## 8. Remaining Owner Actions & Readiness

- **Staging Readiness:** **Locally verified & ready for owner review** (run SQL `117` + `118`, confirm LinkedIn URL in `social_links`, supply Google Edge Secrets if enabling Step `100`, approve commit/push & Edge Function deploy).
- **Production Readiness:** **NOT READY / UNTOUCHED** (`nyeuhreixmpajemmhhwb` remains strictly read-only; live `main` `0aabbc8` still lacks the `release/anthariksha-dec-2026` Explore/modal fix, Step `43` `district` schema, and these updates).

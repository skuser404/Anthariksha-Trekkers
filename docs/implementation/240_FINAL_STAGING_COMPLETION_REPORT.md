# 240 — Final Staging Completion & Admin Control Centre Audit Report

- **Date:** 2026-12-25
- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Branch / HEAD:** `release/anthariksha-dec-2026` @ `28923aa` (all repairs remain **uncommitted locally** per owner instruction)
- **Continues from:** [239_MASTER_ADMIN_REVIEW_AND_COMPATIBILITY_REPAIR.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/239_MASTER_ADMIN_REVIEW_AND_COMPATIBILITY_REPAIR.md)
- **Staging Supabase:** `uygidabjpzbcmmgwnrku` (`supabase/.temp/project-ref`; PG `17.12`, snapshot checked `2026-12-25T08:58:50.823678+00:00`, `164` public tables, `prod_marker_count = 0`)
- **Production Supabase:** `nyeuhreixmpajemmhhwb` (**strictly untouched & read-only**; `39` cols on `public.treks`)
- **Project Completion Verdict:** **NOT 100% COMPLETE** — local engineering, Explore navigation fixes, review eligibility fix, schema-compatibility hardening, Admin module integrity verification, and owner SQL package are finished and passing `67/67` quality-gate checks, while owner-executed read-only SQL (`117`/`118`), owner configuration (LinkedIn URL confirmation + Google Workspace secrets), Edge Function deployment, and live authenticated Staging E2E remain pending.

> **Safety Confirmation:** Zero hosted SQL executed, zero `supabase db push`, zero Edge Function deploys, zero commits/pushes, zero Production access/mutations, zero Supabase CLI auth changes, zero ChatGPT Supabase plugin usage, zero fabricated reviews/URLs/credentials.

---

## 1. Status Legend (Strictly Enforced)

Only these six statuses are used in this report:
- `FIXED AND LOCALLY VERIFIED`
- `LIVE STAGING VERIFIED`
- `OWNER SQL ACTION REQUIRED`
- `OWNER CONFIGURATION REQUIRED`
- `BLOCKED`
- `NOT VERIFIED`

---

## 2. Reported Issues & Root Causes

| # | Issue | Root Cause | Fix Applied | Status |
| --- | --- | --- | --- | --- |
| 1 | **Approved reviews not public (`Approve: done · approved but NOT public`)** | `ReviewPage.jsx` keeps `permission_granted = false` by default (DPDP consent). `submit_open_trek_review()` stores `false` when unticked, and `moderate_trek_review()` (Steps `45`/`114`) computes `is_published = coalesce(permission_granted, false) AND v_can_publish`. Separate defects also existed: (a) `ReviewModerationView.jsx` gated `Publish`/`Unpublish` on `canModerate` instead of `canPublish`, gave no pre-click no-consent warning, and didn't highlight `Approve & record written permission`; (b) `CmsProvider` (`src/lib/cms.js`) swallowed review RPC errors as `[]`; (c) `TrekReviews.jsx` hid average rating when only non-booking-verified approved reviews existed; (d) `ReviewPage.jsx` didn't clearly warn guests that unticked consent is permanent without an account. | Fixed in `ReviewPage.jsx`, `ReviewModerationView.jsx`, `cms.js`, `Testimonials.jsx`, and `TrekReviews.jsx` (consent/RLS/`reviews.publish` preserved). Snapshot shows `1` pending testimonial and `0` approved on Staging. | `FIXED AND LOCALLY VERIFIED` / `OWNER SQL ACTION REQUIRED` (run SQL `117` to inspect live row) |
| 2 | **Signed-in `/review` dropped completed booking link (`booking_id = null`)** *(NEW defect caught in this audit)* | `fetchMyReviewEligibility()` (`src/lib/reviews.js:291–293`) returns an **array**, whereas `ReviewPage.jsx:658–661` read `elig?.eligible`, which was always `undefined` → `[]`. Customers navigating from `MyBookingsPage` → `MyTrekReviews` (`/review?booking=<id>`) could never link their booking, leaving reviews `is_verified = false` and excluded from `get_trek_rating_summary()`. | Fixed in [ReviewPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/reviews/ReviewPage.jsx#L656-L662) to accept array directly (`.catch(() => [])`, `Array.isArray(elig) ? elig : ...`). Regression assertion added in `test_master_repair_suite.mjs`. | `FIXED AND LOCALLY VERIFIED` |
| 3 | **`Could not load trips: column treks.district does not exist`** | Staging `public.treks` has `69` columns (includes `district`), while Production `public.treks` has `39` columns and lacks `district`, `state`, `country`, `experience_category`, `availability_status`, and `bookable`. | 3-tier schema-adaptive select (`full` → `no_district` → `baseline` 39-col) with compatibility notice and `state`, `region`, `country`, `category` filters in [TripStatusView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/TripStatusView.jsx). | `FIXED AND LOCALLY VERIFIED` |
| 4 | **Explore popup/modal & dead `/explore?category=` links** *(dead query links newly caught in this audit)* | Live Production (`origin/main` @ `0aabbc8`) still mounts `ExperienceModalOverlay` in `AppRouter.jsx`. On `release/anthariksha-dec-2026` (`28923aa`), it is already removed and `ExplorePage` is a dedicated route. However, `ThemeHeroLayouts.jsx` (lines `100`, `335`) and `themeCatalog.js` (lines `303`, `375`, `655`, `691`, `727`) linked to `/explore?category=...`, which `ExplorePage.jsx` ignored. | Replaced all 7 dead `/explore?category=` links with exact same-tab React Router routes (`/search?cat=activities&activity=camping`, `/homestays`, `/experiences?filter=trekking`, `/search?cat=sightseeing`, `/search?cat=activities`). Zero Explore modals or `<Link target="_blank">` across all 14 Explore surfaces. | `FIXED AND LOCALLY VERIFIED` |
| 5 | **Steps `43`, `50`, `76`, `99`, `100` availability** | Per `reconcile_staging.json` (`2026-12-25T08:58:50Z`), `81` of `84` admin-queried tables + private `ops-evidence` & `review-photos` buckets exist. Remaining `3` (`expense_categories`, `trek_expenses`, `departure_permit_checks`) belong to `113A` (executed by owner after snapshot, passing `113AV` 7/7). | Prepared read-only SQL `118` and [00_OWNER_SQL_EXECUTION_CHECKLIST.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/00_OWNER_SQL_EXECUTION_CHECKLIST.md). Do **not** blindly rerun Steps `43`, `50`, `76`, `99`, or `100`. | `OWNER SQL ACTION REQUIRED` |
| 6 | **Google Workspace Adapter (Step `100`) & strict Deno typing** | Client ID format & Workspace-domain/sender match were unvalidated; `ops_check_google_integration` lacked live token/scope checks; line `1185` of `operationsOps.ts` returned uncoerced `unknown` error fields under strict Deno TS. | Hardened `googleIntegrations.js`, `operationsOps.ts` (including `String(...)` coercion on line `1185`), and `GoogleIntegrationsPanel.jsx` (`Test Token & Scopes` button + per-scope badges). Stays safely disabled until Edge secrets are configured. | `FIXED AND LOCALLY VERIFIED` / `OWNER CONFIGURATION REQUIRED` |
| 7 | **Social Media Links — LinkedIn** | Bare `linkedin.com/` roots passed validation; `Dashboard.jsx` & `SocialLinksEditor.jsx` omitted LinkedIn hints; legacy `Footer.jsx` kept private `STATIC_LINKS`; `MobileNavDrawer` skipped non-core active links. | Hardened LinkedIn URL validation (`/in/`, `/company/`, `/school/`, `/showcase/`, `lnkd.in/`), unified `Footer.jsx` & `MainHeader.jsx` on `useSocialLinks()`, updated admin hints/descriptions. Pre-existing URL `https://www.linkedin.com/company/anthariksha-trekkers/` retained without fabrication. | `FIXED AND LOCALLY VERIFIED` / `OWNER CONFIGURATION REQUIRED` (confirm URL in `social_links`) |
| 8 | **`SupportAndPermitsView` stale `migrationMissing` state** *(NEW defect caught in this audit)* | `loadData()` read stale React state `migrationMissing` inside `useCallback` and listed it as a dependency. | Replaced with local `let missingMsg = ''` variable and removed `migrationMissing` from `useCallback` deps in [SupportAndPermitsView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/SupportAndPermitsView.jsx#L59-L82). Updated message to reference `113A`. | `FIXED AND LOCALLY VERIFIED` |

---

## 3. Complete File Change Inventory (Local Only — Uncommitted)

### Modified Tracked Files (17)
- [Dashboard.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/Dashboard.jsx) — Social Media Links card copy updated to include LinkedIn.
- [ReviewModerationView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/ReviewModerationView.jsx) — `canPublish` vs `canModerate` gating, primary highlight for editorial written permission, pre-click amber warnings for no-consent pending rows.
- [SocialLinksEditor.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/SocialLinksEditor.jsx) — LinkedIn placeholder URL hint.
- [GoogleIntegrationsPanel.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/GoogleIntegrationsPanel.jsx) — `Test Token & Scopes` button, per-scope badges, safe disabled-until-verified state.
- [SupportAndPermitsView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/SupportAndPermitsView.jsx) — Removed stale `migrationMissing` closure/dependency; updated text to `Step 113A`.
- [TripStatusView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/TripStatusView.jsx) — 3-tier schema-adaptive loader (`full` → `no_district` → `baseline` 39-col) + compatibility notice + filters.
- [Footer.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/Footer.jsx) — Unified onto `useSocialLinks()` + `socialIcon()` (removed private `STATIC_LINKS`).
- [Testimonials.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/Testimonials.jsx) — Honest error alert + Retry button when `reviewsError` is set and zero reviews loaded.
- [TrekReviews.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/reviews/TrekReviews.jsx) — Computes fallback average rating/count from exact matching approved rows when `get_trek_rating_summary()` returns `null`.
- [cms.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/cms.js) — Exposes `reviewsError` & `reloadReviews()` via `useRef` instead of silently swallowing errors.
- [googleIntegrations.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/googleIntegrations.js) — `.apps.googleusercontent.com` Client ID check & Workspace-domain ↔ Gmail-sender enforcement.
- [socialLinks.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/socialLinks.js) — Strict LinkedIn path validation.
- [themeCatalog.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/themeCatalog.js) — Replaced 5 ignored `/explore?category=` `campaignCtaTo` links with exact dedicated routes.
- [MainHeader.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/header/MainHeader.jsx) — Added `mobile-extra-social-links` row for footer ↔ mobile parity.
- [ReviewPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/reviews/ReviewPage.jsx) — Explicit consent wording/status pill + **fixed `fetchMyReviewEligibility()` array bug** so signed-in customers keep their `booking_id` link.
- [ThemeHeroLayouts.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/themes/ThemeHeroLayouts.jsx) — Replaced 2 ignored `/explore?category=` links with `/search?cat=activities&activity=camping` and `/homestays`.
- [operationsOps.ts](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/functions/admin-secure-ops/operationsOps.ts) — Server-side Client ID + domain/sender validation, optional `verify_live` OAuth token/scope probe, zero `.catch()` on builders, and `String(...)` error coercion on line `1185`.

### New Files Created in Reports `239` & `240` (Uncommitted)
- [test_master_repair_suite.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_master_repair_suite.mjs) — 9-test regression suite.
- [117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql) — Complete metadata header + read-only non-PII diagnostic.
- [118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql) — Complete metadata header + read-only audit/verify SQL.
- [00_OWNER_SQL_EXECUTION_CHECKLIST.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/00_OWNER_SQL_EXECUTION_CHECKLIST.md) — Ordered A–F manual Staging execution package.
- [240_FINAL_STAGING_COMPLETION_REPORT.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/240_FINAL_STAGING_COMPLETION_REPORT.md) — This report.

*(All pre-existing untracked files — `113A`, `113AV`, `113AR`, `docs/implementation/160–165`, `169–170`, `239`, `docs/implementation/evidence/` — preserved untouched.)*

---

## 4. Review Workflow — Publication Requirements & Findings

- **Required conditions for a review to appear publicly (Homepage `Testimonials` AND exact `/experiences/<trek_id>` `TrekReviews`):**
  1. `deleted_at IS NULL` (not soft-deleted)
  2. `moderation_status = 'approved'`
  3. `permission_granted = true` (explicit reviewer opt-in, OR offline recorded written permission for editorial testimonials only)
  4. `is_published = true` (set automatically on approve only when `permission_granted = true` and actor holds `reviews.publish`, or via `Publish` button)
  5. `trek_id` matches `public.treks.id` exactly (otherwise visible on homepage only)
- **What happens if consent is missing (never bypassed or silently published):**
  - **`source = 'customer'` (authenticated):** Customer can log in → **My Bookings** → **Allow publishing** to toggle consent cleanly.
  - **`source = 'guest'` (unauthenticated):** Guest choice cannot be overridden by admin; reviewer would need to submit a consented review or authenticate.
  - **`source = 'editorial'`:** Authorized moderator uses **Approve & record written permission** (or **Record written permission**) with an audit reference (e.g. email/WhatsApp confirmation date).
- **Verified Staging snapshot state (`2026-12-25T08:58:50Z`):** `testimonials = 1`, `testimonials_pending = 1`, `testimonials_approved = 0`; `review-photos` bucket is private (`public = false`, `5 MB`). `get_public_trek_reviews()` returns `jsonb` (confirmed compatible with SQL `117` Query 5). Run SQL `117` to inspect the live row's exact `visibility_diagnosis`.
- **Authenticated booking link fix:** `ReviewPage.jsx` now correctly consumes the array from `fetchMyReviewEligibility()`, ensuring reviews linked to completed bookings carry `booking_id` (`is_verified = true` and counted in `get_trek_rating_summary()`).

---

## 5. Explore Navigation Audit Results

- **App-wide check (`test_master_repair_suite.mjs` + `git grep`):**
  - `AppRouter.jsx` & `App.jsx`: **0** `ExperienceModalOverlay` / `TrekModal` mounts. (`ExperienceModalOverlay.jsx` and `FeaturedTreks.jsx`'s `TrekModal` remain unimported legacy files on disk.)
  - Verified **14** active Explore surfaces (`HomeHero`, `DestinationExplorerCards`, `TrendingSeasonalTreks`, `MobileHomeDiscovery`, `FeaturedDestinationCard`, `ExperienceCard`, `ActivityCard`, `ExplorePage`, `MobileBottomNav`, `ThemeHeroLayouts`, `ExperienceCampaignBand`, `FestivalHomeSections`, `ChristmasHomepageAccent`, `themeCatalog.js`):
    - **0** modal/popup/drawer Explore handlers.
    - **0** `window.open(...)` calls.
    - **0** `<Link target="_blank">` (all React Router links navigate same-tab, preserving Back/Forward, direct URLs, and refresh).
    - External `https://` promotional banners in `TrendingSeasonalTreks.jsx` are strictly separated and hardened with `rel="noopener noreferrer"`.
    - **0** remaining ignored `/explore?category=` query strings.
- **Note on live Production:** `https://antharikshatrekkers.com/` still runs `origin/main` (`0aabbc8`), which still mounts `ExperienceModalOverlay`. Same-tab navigation will appear live only after owner-approved merge/release.

---

## 6. Complete Admin Control Centre Audit (All 30 Requested Areas)

All `NAV_GROUPS` entries in [Dashboard.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/Dashboard.jsx) were verified programmatically to map to mounted `VIEWS` components (`test_master_repair_suite.mjs`). Cross-checked `84` admin-queried tables against `reconcile_staging.json` (`164` public tables): **`81` present**, **`3` absent at `08:58:50Z`** (`expense_categories`, `trek_expenses`, `departure_permit_checks` — all created by `113A`, owner-reported PASS 7/7 via `113AV`).

| # | Requested Area | Admin Nav ID / Module | DB Dependency (Staging Snapshot) | Status |
| --- | --- | --- | --- | --- |
| 1 | Dashboard & executive KPIs | `overview` (`Dashboard.jsx`) | `admin_dashboard_summary`, `admin_executive_dashboard_kpis` (`113A`), `admin_system_health_snapshot` (`116`) | `FIXED AND LOCALLY VERIFIED` / `OWNER SQL ACTION REQUIRED` (`113AV`/`116V`) |
| 2 | Trek Management | `treks` (`TrekManagementView.jsx`) | `treks` (`69` cols present) | `FIXED AND LOCALLY VERIFIED` |
| 3 | Trip Status | `trip_status` (`TripStatusView.jsx`) | `treks` (3-tier fallback incl. `no_district` & `39`-col baseline) | `FIXED AND LOCALLY VERIFIED` |
| 4 | Pricing & availability | `prices` (`PriceEditor.jsx`) | `trek_pricing`, `admin_save_trek_pricing` / `_with_variants` (`43`/`111`) | `OWNER SQL ACTION REQUIRED` (confirm via `118`) |
| 5 | Pricing history | `prices` (`PriceEditor.jsx`) | `trek_pricing_history` (`43`, verify via `118`) | `OWNER SQL ACTION REQUIRED` |
| 6 | Trip extras | `trek_extras` (`TrekExtrasView.jsx`) | `trek_add_ons` (present in snapshot) | `OWNER SQL ACTION REQUIRED` (verify `50` via `118`) |
| 7 | States & regions | `states` (`StateManagerView.jsx`) | `catalogue_states` (present in snapshot) | `OWNER SQL ACTION REQUIRED` (verify `50` via `118`) |
| 8 | Coupons | `coupons` (`CouponManagerView.jsx`) | `coupons` (`3` rows), server-only RPCs (`50`/`82`) | `OWNER SQL ACTION REQUIRED` (verify `83` + `118`) |
| 9 | Coupon rules & redemptions | `coupons` / `finance` | `coupon_redemptions`, `coupon_validation_events` (present) | `OWNER SQL ACTION REQUIRED` (verify `83` + `118`) |
| 10 | Seasonal campaigns | `campaigns` (`CampaignManagerView.jsx`) | `seasonal_campaigns`, `campaign_treks`, `get_live_campaigns` (`50`/`90`) | `OWNER SQL ACTION REQUIRED` (verify via `118`) |
| 11 | Homestays | `homestays` (`HomestayManagerView.jsx`) | `homestays` (present in snapshot) | `OWNER SQL ACTION REQUIRED` (verify via `118`) |
| 12 | Review moderation | `reviews` (`ReviewModerationView.jsx`) | `testimonials` (`1` pending), `moderate_trek_review`, `review-photos` (private) | `FIXED AND LOCALLY VERIFIED` / `OWNER SQL ACTION REQUIRED` (`117`) |
| 13 | Social Media Links | `social` (`SocialLinksEditor.jsx`) | `social_links` (present in snapshot) | `FIXED AND LOCALLY VERIFIED` / `OWNER CONFIGURATION REQUIRED` |
| 14 | Google Workspace integrations | `group_updates` (`GoogleIntegrationsPanel.jsx`) | `google_integration_configs` (present), Edge secrets | `OWNER CONFIGURATION REQUIRED` |
| 15 | Reports & exports | `ops_reports` (`OperationsReportsView.jsx`) | `admin_operations_report`, `admin_export_report` (`76`, `62` fallback) | `OWNER SQL ACTION REQUIRED` (verify via `118`) |
| 16 | Trek Lead Operations | `trek_leads` (`TrekLeadManagementView.jsx`) | `trek_lead_profiles`, `trek_lead_assignments`, `trek_departures`, `bus_assignments`, `departure_pickup_points` (present) | `OWNER SQL ACTION REQUIRED` (verify `99` via `118`) |
| 17 | Participant sheets | `trek_leads` (`TrekLeadParticipantSheetPanel.jsx`) | `trek_lead_plans`, `trek_lead_plan_guides`, `trek_lead_plan_participants` (present) | `OWNER SQL ACTION REQUIRED` (verify `99` via `118`) |
| 18 | Attendance | `trek_leads` (`TrekLeadParticipantSheetPanel.jsx`) | `trek_lead_attendance_logs`, `lead_record_plan_attendance` (present/verify) | `OWNER SQL ACTION REQUIRED` (verify `99` via `118`) |
| 19 | Evidence photos | `trek_leads` (`TrekLeadParticipantSheetPanel.jsx`) | `trek_lead_evidence_photos` + private `ops-evidence` (`public=false`, `5 MB`) | `OWNER SQL ACTION REQUIRED` (verify `99` via `118`) |
| 20 | Group email | `group_updates` (`GroupUpdatesView.jsx`) | `group_communication_campaigns`, `email_campaign_recipients`, `email_templates` (present) | `OWNER CONFIGURATION REQUIRED` (SMTP/OAuth secrets) |
| 21 | Booking operations | `ticketing` / `bookings` | `bookings`, `booking_status_history`, `booking_documents` (private), `invoices`, `refunds`, `cancellations` (present) | `OWNER SQL ACTION REQUIRED` (live E2E after `118`) |
| 22 | Enquiries | `bookings` / `planning` | `booking_enquiries`, `planning_requests` (present) | `NOT VERIFIED` (live authenticated Staging E2E pending) |
| 23 | Customer management | `customers` (`BusinessFinanceView.jsx`) | `profiles`, `customer_grievances`, `customer_support_notes` (present), Step `80` policy | `OWNER SQL ACTION REQUIRED` (verify `81`) |
| 24 | Announcements | `announcements` (`AnnouncementManager.jsx`) | `announcements` (present; `0` rows in snapshot) | `NOT VERIFIED` (live Staging E2E pending) |
| 25 | Theme & homepage content | `themes`, `page_builder`, `website_cms` | `visual_pages`, `homepage_sections`, `promotional_banners`, `faqs` (present) | `FIXED AND LOCALLY VERIFIED` (ThemeHeroLayouts + themeCatalog links) |
| 26 | Media & gallery management | `media_library`, `gallery`, `group_pictures`, `images` | `gallery_images`, `trek_group_pictures`, buckets `trek-images`/`gallery-images`/`hero-images` (public) & `group-pictures` (private) | `NOT VERIFIED` (live Staging E2E pending) |
| 27 | Admin users, roles & permissions | `iam`, `roles` | `admin_role_assignments`, `admin_sessions`, `privileged_sessions` (present) | `NOT VERIFIED` (live MFA/IAM E2E pending) |
| 28 | Audit logs | `roles` (`SecurityOperationsView.jsx`) | `audit_log` (present), Step `80` `audit_log_perm_select` | `OWNER SQL ACTION REQUIRED` (verify `81`) |
| 29 | Backup & recovery | `backup` (`CloudAndBackupView.jsx`) | `backup_policies`, `backup_records` (present); external encrypted `pg_dump` + `7-Zip` pending | `OWNER CONFIGURATION REQUIRED` |
| 30 | Security settings | `security`, `privacy`, `terms` | `security_incidents`, `privacy_requests`, `guardian_consents`, `cookie_consent_logs`, `user_legal_acceptances`, `terms_documents` (present) | `NOT VERIFIED` (live Staging E2E pending) |

*(Additional mounted modules checked: `revisions`, `whatsapp_comms`, `messages`, `certificates`, `collections`, `catalogue_import`, `itinerary`, `categories`, `guidelines`, `tamil_nadu`, `email`, `email_config`, `cloud`, `migration` — all present in `NAV_GROUPS` & `VIEWS`. Finance/Permits tabs in `FinanceOperationsPanels.jsx` & `SupportAndPermitsView.jsx` show honest migration banners if `113A` is absent and `SupportAndPermitsView` stale state is now fixed.)*

---

## 7. Database Dependencies & Ordered Owner SQL Package

Full ordered checklist (Sections A–F, with target, purpose, prerequisites, data mode, expected output, owner approval flag, and rollback caveats):
- **[00_OWNER_SQL_EXECUTION_CHECKLIST.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/00_OWNER_SQL_EXECUTION_CHECKLIST.md)**

Exact immediate owner sequence (Staging `uygidabjpzbcmmgwnrku` ONLY — one file at a time):
1. **[117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql)** (read-only)
2. **[118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql)** (read-only)
3. Verification scripts `81`, `83`, `113AV` (read-only) to confirm Steps `80`, `82`, and `113A`.
4. Only run a migration from Section B if `118` reports `MISSING` for that exact step. Never rerun `113` (superseded by `113A`).
5. Optional data scripts `54`, `64`, `94` stay **HELD** pending explicit owner approval and prerequisite checks.

---

## 8. Google Workspace Setup Requirements & LinkedIn Status

### Google Workspace (`Step 100`) — `OWNER CONFIGURATION REQUIRED`
1. Create OAuth 2.0 Web Client ID in Google Cloud Console; enable **Gmail API**, **Google Drive API**, and **Google Sheets API**.
2. Authorize scopes: `gmail.send`, `drive.file`, `spreadsheets`. Generate Refresh Token for the Workspace sender account matching your domain.
3. Add **server-only** Supabase Edge Function Secrets (never in `.env`, React, or DB):
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REFRESH_TOKEN`
4. Approve deployment of updated `admin-secure-ops` Edge Function (now strict Deno-safe with `String(...)` on line `1185`).
5. In Admin → **Group Updates** → **Google OAuth Adapter**, save non-secret metadata → click **Verify Server Secrets** → click **Test Token & Scopes**. Integration stays **disabled / unconfigured** until real credentials and live scope checks pass.

### LinkedIn (`Social Media Links`) — `OWNER CONFIGURATION REQUIRED`
- `FALLBACK_SOCIAL_LINKS` (`src/lib/socialLinks.js:30`) and `complianceConfig.js:42` retain the pre-existing URL `https://www.linkedin.com/company/anthariksha-trekkers/` (no URL fabricated).
- Editor supports **add, edit, hide, show, reorder, delete, staging/preview, and publish** with strict path validation and parity across `Footer.jsx`, `MainFooter.jsx`, and `MainHeader.jsx` (desktop + mobile drawer).
- Confirm or update the real LinkedIn row in Staging `public.social_links` via SQL `118` / Admin → Social Media Links.

---

## 9. Local Build & Verification Counts (Run 2026-12-25)

| Check | Result |
| --- | --- |
| `node scripts/test_master_repair_suite.mjs` | **9 passed, 0 failed** |
| `npm.cmd run quality:gate` | **`total=67 pass=67 fail=0 skip=0`** |
| `npm.cmd run build:staging` | **PASS** (`17.51s`, `217` prerendered pages, `217` sitemap URLs) |
| `npm.cmd run test:reviews` | **14 passed, 0 failed, 1 skipped** (env-gated PGlite sim) |
| `node scripts/test_phase11_reviews_and_group_photos.mjs` | **9 passed, 0 failed** |
| `node scripts/test_destination_explorer.mjs` | **22 passed, 0 failed** |
| `node scripts/test_modal_nav_and_catalogue.mjs` | **8 passed, 0 failed** |
| `node scripts/test_seasonal_experience_engine.mjs` | **8 passed, 0 failed** |
| `node scripts/test_sqli_and_rls.mjs` | **6 passed, 0 failed** |
| `npm.cmd run test:site` | **24 passed, 0 failed** |
| `npm.cmd run test:catalogue` | **44 passed, 0 failed, 1 skipped** (env-gated PG sim) |
| `node scripts/test_phase5_trek_lead_suite.mjs` | **9 passed, 0 failed** |
| `node scripts/test_phase6_group_email_booking_invoices.mjs` | **6 passed, 0 failed** |
| `node scripts/test_admin_catalogue_and_pricing.mjs` | **9 passed, 0 failed** |
| `node scripts/test_consolidated_remediation.mjs` | **16 passed, 0 failed** |
| `node scripts/test_tech_completion_fixes.mjs` | **13 passed, 0 failed** |
| `npm.cmd run scan:secrets` | **1,754 files scanned, 0 blocking findings** (`1` `INFO` publishable anon key) |
| `npm.cmd run validate:sql` | `SKIPPED` (`@libpg-query/parser` not installed) |
| `git diff --check` | **0 errors** (only LF→CRLF warnings on 4 files) |

*(Note: Local test runs do **not** constitute live authenticated Staging E2E verification.)*

---

## 10. Remaining Blockers & Readiness Summary

- **Staging Readiness:** `FIXED AND LOCALLY VERIFIED` (not yet `LIVE STAGING VERIFIED`).
  - **Remaining items before 100% Staging completion:**
    1. `OWNER SQL ACTION REQUIRED`: Execute `117`, `118`, `81`, `83`, `113AV` (read-only) in Staging SQL Editor and share outputs.
    2. `OWNER CONFIGURATION REQUIRED`: Confirm real LinkedIn URL in `public.social_links`; supply Google Cloud OAuth Edge secrets (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`) if enabling Step `100`; install `pg_dump` + `7-Zip` for encrypted Staging logical backup.
    3. `NOT VERIFIED` (awaiting owner approval to commit/push/deploy): Commit & push `release/anthariksha-dec-2026`, deploy `admin-secure-ops` to Staging, and execute live authenticated Staging E2E across `/review`, `/my-bookings`, `/experiences/<slug>`, `/explore`, and Admin Control Centre.
- **Production Readiness:** **`BLOCKED`** — `nyeuhreixmpajemmhhwb` remains strictly untouched and read-only; live `main` (`0aabbc8`) still lacks the Explore/modal fix, Step `43` schema (`district`, `state`, `country`, `availability_status`, `bookable`), and all `release/anthariksha-dec-2026` updates.

# 44 — Final Frontend / Backend Integration Audit

**Date:** 2026-12-20  
**Repository Root:** `D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers`  
**Branch / HEAD:** `main` @ `e49853bdb2850be11a838feb0159ed73c41ba1f9` (`153` working-tree entries: `87` modified, `43` deleted/relocated historical SQLs, `23` untracked)  
**Environment Files Present (key names only):** `.env.example`, `.env.local`, `.env.production.example`, `.env.staging.example`, `.env.staging.local` (`VITE_APP_ENV`, `VITE_SUPABASE_URL`, `VITE_EXPECTED_SUPABASE_REF`, `VITE_SUPABASE_ANON_KEY`, `VITE_GOOGLE_AUTH_ENABLED`, `VITE_PLATFORM_PROVIDER`).

---

## 1. Cross-Layer Contract Scan Summary

- **Direct `.rpc('...')` calls in `src/`:** `53/53` match a `function public.<name>` definition across `ANTHARIKSHA_STAGING_SQL/` + `supabase/`.
- **Wrapper `rpc('...')` calls in `src/`:** `92/92` match a `function public.<name>` definition across `ANTHARIKSHA_STAGING_SQL/` + `supabase/`.
- **Edge Actions (`admin-secure-ops`):** `21` invoked actions verified against `handler.ts`, `bookingOps.ts`, `operationsOps.ts`, and `authz.ts` *(5 missing entries in `authz.ts` were found and fixed — see `F-INT-01` below)*.
- **Storage Buckets referenced in `src/`:** `ops-evidence` (verified `is_public = false`, `file_size_limit = 5242880` on Staging via owner `99V` output) plus review photo helper bucket (`REVIEW_BUCKET`) in `reviews.js`.

---

## 2. End-to-End Workflow Trace (12 Core Platform Flows)

| # | Workflow | Trace (`UI → Handler → Service → RPC / Edge → DB → UI`) | Code Contract | Live Staging DB / E2E Status |
| --- | --- | --- | --- | --- |
| 1 | **Customer Authentication (Email)** | `CustomerAuthPanel.jsx` → `signIn`/`signUp` → `src/lib/auth.js` → `supabase.auth.signInWithPassword` / `signUp` → `auth.users` + `profiles` → `useSession` | **PASS** (`test_customer_auth`: `19/19`) | **NOT TESTED** (isolated live account run required) |
| 2 | **Google OAuth** | `CustomerAuthPanel.jsx` → `signInWithGoogle` → `src/lib/auth.js` → `supabase.auth.signInWithOAuth` → `/login` callback → `profiles` | **PASS** (`test_customer_auth`: `19/19`) | **NOT TESTED** (requires live OAuth provider click) |
| 3 | **Password Reset & Session Handling** | `CustomerAuthPanel.jsx` / `ProfilePage.jsx` → `resetPassword`/`signOut` → `auth.js` → `resetPasswordForEmail`/`signOut` → `admin-secure-ops` (`customer_password_changed_notify`) | **PASS** (`test_email_and_leads`: `4/4`) | **NOT TESTED** (live SMTP + Auth email required) |
| 4 | **Trek Catalogue & Pricing** | `HomePage` / `ExperiencesPage` / `PackagesPage` → `useLiveTreks` / `computeDisplayPricing` → `treks.js` / `pricing.js` / `unifiedCatalog.js` → `public.treks` + `trek_pricing` → `TrekModal` | **PASS** (`test_admin_catalogue_and_pricing`: `9/9`, `test_modal_nav_and_catalogue`: `8/8`) | **PASS (HTTP `200`)** on `/`, `/experiences/*`; DB live edits **NOT TESTED** |
| 5 | **Trek Enquiries & Bookings** | `BookingModal.jsx` → `submitCustomerEnquiry` (`bookingService.js`) → `validateCouponServer` / `submitBookingRequest` (`pricing.js`) → `public.bookings` + `booking_enquiries` + private PDF upload → `customer_enquiry_notify` → `MyBookingsPage.jsx` | **PASS** (`test_booking_ticketing`: `6/6`, `test_consolidated_remediation`: `16/16`) | **NOT TESTED** (avoiding fake live booking records) |
| 6 | **Payment Status & Webhook Processing** | `payment-gateway/handler.ts` (`config`, `create_order`, `verify_checkout`, `/webhook`) → HMAC verification → `svc_payment_record_event` → `booking_payments` (`S00` confirmed `online_payments = OFF`) | **PASS** (`test_payment_gateway`: `24/24`) | **OWNER APPROVAL REQUIRED** (Razorpay intentionally **OFF**) |
| 7 | **Review Submission & Moderation** | `ReviewPage.jsx` → `submitOpenReview` (`reviews.js`) → `submit_open_trek_review` (Step `98`) → `public.testimonials` → `formatPublicReviewRef` (`#XXXXXX`) → `ReviewModerationView.jsx` (`moderate_trek_review`, `admin_verify_review_status`) | **PASS** (`test_phase4_open_reviews`: `5/5`, `test_review_moderation`: `14/14, 1 SKIP`) | **PASS (Owner-Verified Live on Staging)** — Step `98` committed & test review submitted (`Pending Review`); admin moderation **NOT TESTED** live |
| 8 | **Trek Lead Assignment & Portal Access** | `TrekLeadManagementView.jsx` → `ops_invite_trek_lead` / `ops_save_lead_assignment` / `ops_send_lead_plan_assignment` (`admin-secure-ops`) → `trek_lead_profiles` / `trek_lead_plan_tokens` (Step `99`) → `TrekLeadPortal.jsx` (`replaceState` token scrub) | **PASS** after **`F-INT-01`** fix (`test_phase5_trek_lead_suite`: `9/9`) | **BLOCKED** (Edge deploy + live invite account needed; `F-INT-04` empty UX fixed) |
| 9 | **Attendance & Collection Records** | `TrekLeadPortal.jsx` → `calculateAttendanceSummary` / `validateFieldCollectionInput` → `lead_record_plan_attendance` / `lead_submit_plan_collection` (Step `99`) → `ops_notify_collection_submitted` → `CollectionMonitoringView.jsx` | **PASS** (`test_phase5_trek_lead_suite`: `9/9`) | **NOT TESTED** (requires active Trek Lead login on Staging) |
| 10 | **Group Email Operations** | `GroupUpdatesView.jsx` + `GoogleIntegrationsPanel.jsx` → `ops_process_campaign_batch` / `ops_retry_failed_campaign_emails` / `ops_save_google_integration` / `ops_check_google_integration` (`admin-secure-ops`) → `admin_retry_failed_campaign_emails` / `google_integration_configs` (Step `100`) | **PASS** after **`F-INT-01`** fix (`test_phase6_group_email_booking_invoices`: `6/6`) | **BLOCKED** (Edge Function deploy + `SMTP_SECRET` / `GOOGLE_OAUTH_*` secrets needed; no real emails sent) |
| 11 | **Certificate Approval, Generation & Email** | `CertificateManagementView.jsx` → `admin_approve_certificate_batch` (Step `101`, MFA) → `ops_send_certificate_batch_emails` (`403` unless `approved`) → `generateCompletionCertificatePdf` / Colab `.xlsx` | **PASS** after **`F-INT-01`** fix (`test_phase7_certificate_batches`: `6/6`) | **BLOCKED** (no real certificates emailed; Edge deploy required) |
| 12 | **Admin Settings & Permissions** | `Dashboard.jsx` (`47` items, `8` groups) → `AdminControlProvider` → `adminIam.js` (`admin-secure-ops` IAM actions) → `admin_session_valid()` / `has_admin_permission()` / `admin_mfa_satisfied()` | **PASS** (`test_iam`: `55/55`, `test_e2e_platform`: `7/7`) | **NOT TESTED** live post-101 |

---

## 3. Integration Findings Register

### `F-INT-01` — **CRITICAL** *(Found & **FIXED** in this Audit)*
- **Issue:** Five newly added `ADMIN_OPS_ACTIONS` (`ops_retry_failed_campaign_emails`, `ops_save_google_integration`, `ops_check_google_integration`, `ops_send_certificate_batch_emails`, `ops_send_lead_plan_assignment`) were missing from `ACTION_ALLOWED_ROLES` in `supabase/functions/admin-secure-ops/authz.ts`. Because `handler.ts:374` invokes `authorizeEdgeAdminAction()` before dispatching `ADMIN_OPS_ACTIONS` at `handler.ts:427`, all five actions would fail closed with **HTTP `400 Unsupported action`**.
- **Affected Files:** `supabase/functions/admin-secure-ops/authz.ts`, `supabase/functions/admin-secure-ops/operationsOps.ts`, `supabase/functions/admin-secure-ops/handler.ts`.
- **Remediation:** Added all 5 actions to `ACTION_ALLOWED_ROLES` with least-privilege role arrays matching sibling actions and added a permanent set-parity check (`ADMIN_OPS_ACTIONS ⊆ ACTION_ALLOWED_ROLES`) inside `scripts/test_e2e_platform.mjs`.
- **Status:** **PASS** (code fixed & verified by `test_e2e_platform.mjs` `7/7` and `test_p0_remediation.mjs` `33/33`). Edge Function must still be deployed to Staging (`F-INT-02`).

### `F-INT-02` — **HIGH** *(Operational Gate — **BLOCKED**)*
- **Issue:** Live deployment state and runtime secrets of Supabase Edge Functions (`admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`) cannot be verified locally without Supabase CLI / Management API credentials.
- **Affected Objects:** `supabase/functions/admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`; secrets `SMTP_SECRET`, `APPROVED_SMTP_HOSTS`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_REFRESH_TOKEN`, `ALLOWED_ORIGINS`.
- **Remediation:** Deploy updated `admin-secure-ops` (including the `authz.ts` fix) to Staging `uygidabjpzbcmmgwnrku`, set non-payment secrets, and run smoke checks before Production promotion.
- **Status:** **BLOCKED** (`OWNER APPROVAL REQUIRED`).

### `F-INT-03` — **MEDIUM** *(Privacy Polish — **NOT TESTED** / Optional Enhancement)*
- **Issue:** `ReviewPage.jsx` displays only a masked 6-digit `#XXXXXX` reference (`formatPublicReviewRef`), hiding the raw database UUID from the UI, while `submit_open_trek_review` RPC still returns `review_id` (UUID) in the JSON response payload.
- **Affected Files:** `src/modules/reviews/ReviewPage.jsx`, `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/98_REVIEW_SETTINGS_AND_OPEN_SUBMISSION.sql`.
- **Remediation:** Optional future SQL enhancement to return a server-generated sequential reference (`reference_code`) instead of `review_id`.
- **Status:** **PASS (UI Masked)** / **OWNER APPROVAL REQUIRED** for API-level column change.

### `F-INT-04` — **LOW** *(UX Defect — **FIXED**)*
- **Issue:** `TrekLeadManagementView.jsx` silently ignored `trek_lead_profiles` errors and rendered an unexplained empty `"Assigned Lead"` dropdown when zero lead login accounts were registered.
- **Affected Files:** `src/admin/modules/TrekLeadManagementView.jsx`.
- **Remediation:** Surfaced `leadsError`, added clear empty-state copy explaining Review QR display names do not create login accounts, and added a shortcut to **Tab 2: Invite Trek Lead**.
- **Status:** **PASS** (`test_phase5_trek_lead_suite`: `9/9`, `build:staging` passed).

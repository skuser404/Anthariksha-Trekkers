# 32 — Database & RPC Compatibility Report

**Mode:** Purely local repository inspection + embedded PGlite simulation + PG `17.8.0` parser. **Zero hosted SQL executed during Phase 2.**

## 1. Critical Finding: Real RPC Count Is `119` (`63` Staging-Only), Not `71` (`53`)
`scripts/check_rpc_contracts.mjs` previously matched only literal `.rpc('...')` calls, missing **55 wrapped calls** across helper modules (`campaignPackages.js`, `reviews.js`, `theme.js`, `adminIam.js`, `iam.ts`). After upgrading the scanner in Phase 2:
- **Code files scanned:** `331` · **SQL files scanned:** `305` (incl. `109`/`109V`/`109R`)
- **Unique RPCs called:** **`119`** · **SQL functions defined:** **`408`** · **In Production SQL:** **`105`**
- **Staging-only RPCs (absent from `ANTHARIKSHA_PRODUCTION_SQL/`):** **`63`** (`53` literal + `10` wrapped)
- **Missing across entire repository:** **`0`** (`PASS`)

## 2. Database Compatibility Matrix (Grouped by Functionality)

| Functionality | Staging (`ANTHARIKSHA_STAGING_SQL/`) | Production (`ANTHARIKSHA_PRODUCTION_SQL/`) | Frontend / Edge Dependency | Required Action |
|---|---|---|---|---|
| **Core Auth / IAM / MFA / Recovery** | Complete (`15`–`16`) | Installed (`admin_bind_invitation`, `consume_admin_recovery_code`, `admin_session_valid`, `open/validate/revoke_privileged_session`, `consume_rate_limit`) | `AdminRouter`, `adminIam.js`, `iam.ts` | Keep aligned; enable Auth Leaked Password Protection |
| **Reviews & Consent (`/review`)** | Steps `96`, `98`, `103` (+ pending `104`) | **MISSING** (`01_PROD` pending; `get_my_reviews` & `admin_export_certificate_reviews` present) | `ReviewPage`, `reviews.js` (incl. **5 wrapped RPCs** not in Prod SQL: `submit_detailed_trek_review`, `admin_issue/revoke_review_qr_token`, `admin_set_review_trek`, `admin_upsert_trek_leader`) | Owner runs `00S` → `01_PROD` → `01V` (live Prod outage); optional `02_PROD`/`03_PROD` later |
| **Booking Enquiries & Variant Consent** | Steps `33`, `50`, `68`, `70`, `84`, `90`, **`106` (defect!)** | Only `submit_booking_with_coupon` & `preview_booking_pricing` | `bookingService.js` (6 literal RPCs) | **HOLD `106`!** Reconcile 6-arg overload with Step `68`'s 7-arg RPC & real `communication_consent_events` table before running on Staging; port vetted subset to Prod if needed |
| **Coupons & Pricing** | Steps `50`, `66`, `82`, `90` (+ pending `108`) | `preview_booking_pricing`, `submit_booking_with_coupon` only | `pricing.js` (`preview_booking_pricing_variant`), `couponAdmin.js` (5 admin RPCs) | Review & run Staging `108`/`108V`; keep Prod coupon admin disabled until migrated |
| **Campaigns & Transport Packages** | Steps `50`, `66`, `90` | Missing | `CampaignPopup`, `campaigns.js`, `campaignPackages.js` (**5 wrapped RPCs**: `admin_get/save_campaign_package`, `admin_save_departure_settings`, `admin_add/resolve_campaign_review_item`) | Needed only when Prod enables NY27/campaign admin |
| **Ticketing, Payments & Refunds** | Steps `33`, `60` (+ pending **`109`** cumulative refund trigger) | Missing | `TicketBookingManagementView`, `payment-gateway` (`3` `svc_payment_*` RPCs) | Run Staging **`109`** (`trg_refunds_no_overrefund`); keep Razorpay `OFF` until UI + sandbox HTTPS QA complete |
| **WhatsApp Messaging** | Step `68` | Missing | `whatsapp-messaging` (`5` `svc_whatsapp_*` RPCs) | Keep `OFF` until Meta credentials + webhook QA approved |
| **Trek Lead Operations & Evidence** | Steps `35`, `39`, `99`, `102` | Missing | `TrekLeadPortal` (6 `lead_*`/`resolve_lead_plan_token` RPCs), `operationsOps.ts` (`revoke_expired_trek_lead_assignments`) | Staging-only until owner promotes Trek Lead portal |
| **Certificates & Batch Galleries** | Steps `84`, `92`, `101` (+ pending `105`) | `list_visible_group_pictures` only | `CertificateVerifyPage` (`verify_trek_certificate`), `CertificateManagementView` (5 admin RPCs) | Staging `105` first; port selectively to Prod |
| **Comms, Email Events & Google Sync** | Steps `33`, `35`, `100` (+ pending **`109`**) | Missing | `operationsOps.ts` (`admin_save_google_integration_metadata`, `admin_retry_failed_campaign_emails`), `bookingOps.ts` | Run Staging **`109`** (`processing`, `claimed_at`, `updated_at`, `is_marketing`, `payment_id`, `delivered`/`bounced`) |
| **Ops Reports & Dashboard** | Steps `62`, `76` | Missing | `Dashboard.jsx` (`admin_dashboard_summary`), `operationsReports.js` (`3` RPCs) | Port when Prod Control Room uses reporting |
| **Seasonal Themes & CMS** | Steps `41`, `19`–`23` | `approve_publish_request`, `restore_content_revision` | `theme.js` (`get_site_theme_state`), `TamilNaduTourismView` (`approve_tourism_content`) | Optional Prod port |
| **Privacy / DPDP** | Stage 4 + `68` | `export_my_data`, `unsubscribe_marketing_email` | `PrivacyDashboardPage`, `UnsubscribePage` | Present in Prod SQL |

## 3. Critical SQL `106` vs Step `68` Overload Defect (Must Reconcile Before Staging Execution)
- **Step `68` (`68_COMMUNICATIONS_AND_WHATSAPP_MIGRATION.sql:1026-1120`):** defines **7-arg** `customer_set_enquiry_contact_channel` logging consents to **`public.communication_consent_events`**, validating enquiry status (`new`, `in_review`, `quoted`), notifying staff, and queueing WhatsApp acks.
- **Step `106` (`PENDING_EXECUTION/106_VARIANT_ENQUIRY_CONTACT_CONSENT.sql:41-48,100-113`):** defines a **6-arg overload** checking **`to_regclass('public.whatsapp_consents')`** — a table that **does not exist anywhere else in repo SQL**. Thus consent-event logging, staff alerts, and enquiry status locking are silently skipped!
- **Recommended Owner Action:** Before executing `106` on Staging, refactor it to update/delegate to Step `68`'s canonical `communication_consent_events` logger and enforce the `status IN ('new','in_review','quoted')` lock (do NOT run both divergent signatures blindly!).

## 4. Verified Table Inventory Discrepancy
- `supabase/migrations/` (`4` files): `30` unique public tables
- `ANTHARIKSHA_STAGING_SQL/` (`255` files): `143` unique public tables
- `ANTHARIKSHA_PRODUCTION_SQL/` (`29` files): `49` Anthariksha + `7` other-app marker tables
- `database-management/` (`22` files): `49` baseline public tables (`19` not duplicated in the 3 folders above)
- **True Union:** `145` tables (`mig+stg+prod`) or **`164`** tables (including `database-management/` baseline).

## 5. Prepared Staging SQL `109` (Tested Locally, NOT Executed)
- [109_PHASE2_BACKEND_SCHEMA_FIXES.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/109_PHASE2_BACKEND_SCHEMA_FIXES.sql) (`13` stmts parsed by PG `17.8.0`)
- [109V_PHASE2_BACKEND_SCHEMA_VERIFICATION.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/109V_PHASE2_BACKEND_SCHEMA_VERIFICATION.sql) (`1` stmt parsed, `6/6` `ok=true` in PGlite)
- [109R_PHASE2_BACKEND_SCHEMA_ROLLBACK.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/109R_PHASE2_BACKEND_SCHEMA_ROLLBACK.sql) (`11` stmts parsed, clean rollback & Production 7-marker abort verified in PGlite)
- **PGlite `sim_109_phase2.mjs`:** **`7/7 PASS`** (including `60k+40k=100k` allowed, rejected refund excluded, `60k+50k=110k` blocked by `trg_refunds_no_overrefund`).

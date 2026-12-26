# 256 — Business-Critical Regression Report

- **Date:** 2026-12-26 04:44 IST
- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Branch / Base Commit:** `release/anthariksha-dec-2026` @ `28923aa6d8218eb6f59729a9a0d4c5e5bfb398ac`
- **Staging Build:** `npm.cmd run build:staging` — **PASS** (`57.95s`, `2,185` modules, `217` prerendered static HTML pages, `217` sitemap URLs)
- **Full Quality Gate:** `npm.cmd run quality:gate` — **`QUALITY_GATE SUMMARY: total=72 pass=72 fail=0 skip=0`**
- **Whitespace / Conflict Check:** `git diff --check` — **PASS (exit `0`)**

> **Distinction:** All results below reflect **local automated regression** against source + fresh `dist/`. Live hosted Staging RPC, Auth, Email, and Payment tests remain **`BLOCKED`** pending owner SQL execution and Staging Preview deployment (Report 258).

---

## 1. Skandagiri `COMING SOON` 10-Layer Lockdown Matrix

| # | Attack / Entry Path | Layer & File | Local Result | Hosted Staging Result |
| :---: | --- | --- | :---: | :---: |
| 1 | Legacy fallback price / catalogue ID | `src/lib/pricingRules.js:40` (`LOCKED_COMING_SOON_IDS`, `skandagiri: 1899` removed) | **PASS** | N/A |
| 2 | Pricing calculation service | `src/lib/pricing.js` (`computeDisplayPricing` forces `coming_soon`, `originalPaise: null`, `bookingAllowed: false`) | **PASS** | N/A |
| 3 | Stale DB rows / browser cache merge | `src/lib/treks.js` (`trekOverrideFromRow` & `mergeTrekWithOverride`) | **PASS** | N/A |
| 4 | Unified catalogue & admin list builder | `src/lib/unifiedCatalog.js` (`buildUnifiedCatalogue`) | **PASS** | N/A |
| 5 | Direct URL `/experiences/skandagiri` | `src/modules/design_team/pages/TrekItineraryPage.jsx` + `dist/experiences/skandagiri.html` (`Opening Soon` disabled, `skandagiri-coming-soon-notice`, `0` `1899` / `Book Now` / `Year-round`) | **PASS** | **BLOCKED** |
| 6 | Direct `BookingModal` / `submitCustomerEnquiry` | `src/components/BookingModal.jsx:131-132` & `src/lib/bookingService.js:207-208` | **PASS** | N/A |
| 7 | Admin Trip Status workflow | `src/lib/tripLifecycle.js` & `src/admin/modules/TripStatusView.jsx` (blocks `booking_open` & `published`, verified via `esbuild` bundle test) | **PASS** | **BLOCKED** |
| 8 | Admin Trip Price Editor | `src/admin/editors/PriceEditor.jsx` (blocks switching & saving `AVAILABLE`) | **PASS** | **BLOCKED** |
| 9 | Admin Unified Itinerary Editor | `src/admin/editors/ItineraryEditor.jsx` (blocks saving `bookable`/`isOpen`/`available`) | **PASS** | **BLOCKED** |
| 10 | Shared Admin Save Helpers | `src/admin/editors/useAdminCatalogue.js` (`saveUnifiedTripRecord` & `saveUnifiedPricingRecord`) | **PASS** | **BLOCKED** |
| 11 | Direct DB / RPC / Payment API *(Backend)* | `04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql` + `114` (`trg_block_unbookable_trek_enquiries` by `id OR slug` + `svc_payment_prepare_order` returning `trek_not_bookable`) | **PASS (SQL static)** | **BLOCKED** (owner SQL) |

*(No July 1 auto-reopen exists anywhere in active source code.)*

---

## 2. Official Contact Verification (`+91 91878 76375`)
- **Active code (`index.html`, `src/`, `supabase/functions/`, `dist/index.html`):** **`0`** occurrences of `9902704361` / `99027 04361`; `test_contact_and_skandagiri_lock.mjs` **PASS** (`627 ms`).
- **Unrelated customer & placeholder phones preserved:** `MessagesView.jsx` (`m.phone`), `PlanningRequestsView.jsx` (`r.phone`), `HomestaysPage.jsx` (`h.contact_phone`), `SocialLinksEditor.jsx` (`9876543210`), `ContactSection`/`PlanTrip`/`ProfilePage` (`98765 43210`).
- **Database rows:** Require owner execution of `02_CONTACT_NUMBER_UPDATE.sql` on Staging (`uygidabjpzbcmmgwnrku`).

---

## 3. Domain-by-Domain Automated Regression Evidence (`72/72 PASS`)

| Business Domain | Key Passing Suites in `quality:gate` (Timing) | Result |
| --- | --- | :---: |
| **Skandagiri, Contact & SEO-P1/P2** | `test_contact_and_skandagiri_lock.mjs` (`627 ms`), `test_seo_42.mjs` (`390 ms`), `test_seo_sitemap.mjs` (`823 ms`), `test_seo_content.mjs` (`287 ms`), `test_seo_performance.mjs` (`218 ms`), `test_seo_sprint_a.mjs` (`998 ms`), `test_seo_sprint_b1.mjs` (`455 ms`) | **PASS** |
| **Booking, Pricing, Availability & Coupons** | `test_booking_payment_journey.mjs` (`295 ms`), `test_booking_ticketing.mjs` (`594 ms`), `test_booking_consent_hardening.mjs` (`221 ms`), `test_campaign_packages.mjs` (`159 ms`), `test_catalogue_coupons_campaigns.mjs` (`1,111 ms`), `test_itinerary_and_coupon.mjs` (`381 ms`), `test_phase1_booking_ops.mjs` (`115 ms`), `test_kyatanamakki_ny27_static.mjs` (`1,127 ms`), `test_ny27_static_availability.mjs` (`2,339 ms`), `test_ny27_variants_certificates_batches.mjs` (`147 ms`), `test_trending_gokarna_campaign.mjs` (`328 ms`) | **PASS** |
| **Payments, Email & WhatsApp** | `test_payment_gateway.mjs` (`547 ms`), `test_email_and_leads.mjs` (`709 ms`), `test_phase6_group_email_booking_invoices.mjs` (`368 ms`), `test_operations_whatsapp_campaign.mjs` (`108 ms`), `test_whatsapp_messaging.mjs` (`324 ms`) | **PASS** |
| **Customer Auth, IAM & Admin RBAC** | `test_customer_auth.mjs` (`129 ms`), `test_iam.mjs` (`828 ms`), `test_admin_catalogue_and_pricing.mjs` (`1,111 ms`), `test_admin_control_room_scroll.mjs` (`87 ms`), `test_phase2_tech_security.mjs` (`523 ms`), `test_phase3b_phase4.mjs` (`242 ms`), `test_phase5_trek_lead_suite.mjs` (`1,051 ms`), `test_phase7_certificate_batches.mjs` (`380 ms`) | **PASS** |
| **Security, RLS & SQL Validation** | `scan:secrets` (`1,685 ms`), `validate:sql` (`90 ms`), `check_rpc_contracts` (`374 ms`), `test_security.mjs` (`110 ms`), `test_security_mascot_seasonal_protection.mjs` (`326 ms`), `test_security_remediation_sprint.mjs` (`297 ms`), `test_sqli_and_rls.mjs` (`788 ms`), `test_supabase_remediation.mjs` (`156 ms`), `test_p0_remediation.mjs` (`1,066 ms`) | **PASS** |
| **Explore, Campaigns, Festivals, Reviews & Mobile** | `test_explore_navigation_e2e.mjs` (**Edge browser, `25,740 ms`**), `test_festival_scenes.mjs` (`6,345 ms`), `test_regional_festival_engine.mjs` (`129 ms`), `test_seasonal_experience_engine.mjs` (`125 ms`), `test_phase13_christmas_announcements.mjs` (`134 ms`), `test_itinerary_approval_alert.mjs` (`141 ms`), `test_responsive_overlay_sequencing.mjs` (`114 ms`), `test_mobile_and_ui_redesign.mjs` (`112 ms`), `test_review_moderation.mjs` (`130 ms`), `test_enterprise_review_system.mjs` (`328 ms`), `test_phase11_reviews_and_group_photos.mjs` (`128 ms`), `test_phase4_open_reviews.mjs` (`126 ms`), `test_reviews_routes_transport.mjs` (`135 ms`), `test_route_crawler.mjs` (`252 ms`), `test_destination_explorer.mjs` (`716 ms`), `test_modal_nav_and_catalogue.mjs` (`1,505 ms`), `test_phase2_trek_discovery.mjs` (`1,235 ms`), `test_e2e_platform.mjs` (`587 ms`), `test_phase14_ops_monitoring_continuity.mjs` (`663 ms`) | **PASS** |
| **Prior Remediation & Platform Health** | `audit_platform_health` (`491 ms`), `test_backend_steps_58_64.mjs` (`114 ms`), `test_backend_steps_66_76.mjs` (`349 ms`), `test_consolidated_remediation.mjs` (`121 ms`), `test_cto_remediation.mjs` (`161 ms`), `test_master_repair_suite.mjs` (`155 ms`), `test_operations_extension.mjs` (`348 ms`), `test_phase2_hardening.mjs` (`132 ms`), `test_phase_final_local.mjs` (`151 ms`), `test_remediation_78.mjs` (`234 ms`), `test_tech_completion_fixes.mjs` (`395 ms`), `test_theme_scheduler.mjs` (`291 ms`) | **PASS** |

- **One test caught & fixed during this run:** Initially `test_contact_and_skandagiri_lock.mjs` failed (`71/72`) because importing `tripLifecycle.js` directly in plain Node hit `import.meta.env.VITE_SUPABASE_URL` / `VITE_PLATFORM_PROVIDER`. Updated test #4 to bundle `tripLifecycle.js` with `esbuild` (`define: { 'import.meta.env': ... }`), keeping production source pure. Re-run passed **`72/72`**.

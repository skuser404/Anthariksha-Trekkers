# 95 — Final Release Acceptance Checklist (Dec 2026 Recovery Pass)

**Date:** 2026-12-24  
**Legend:** `PASS (Local)` · `PASS (Preview)` · `PASS (Staging)` · `PASS (Prod)` · `BLOCKED` · `OWNER ACTION` · `NOT TESTED` · `SKIPPED`

| Gate | Description | Status | Exact Evidence |
|---|---|---|---|
| **A** | Complete regression suite (`scripts/test_*.mjs`) | **PASS (Local)** | **`54/54` PASS, `0` FAIL** (optional skips in `test_backend_steps_58_64`, `test_booking_consent_hardening`, `test_catalogue_coupons_campaigns`, `test_phase7_certificate_batches`, `test_review_moderation`, `test_theme_scheduler`). Targeted suites re-run after sticky CSS fix: `test_site` `24/24`, `test_seo_sitemap` `16/16`, `test_seo_sprint_a` `22/22`, `test_seo_sprint_b1` `12/12`, `test_reviews_routes_transport` `12/12`, `test_remediation_78` `14/14`, `test_admin_control_room_scroll` `7/7`. |
| **B** | PostgreSQL 17 SQL parsing | **PASS (Local)** | PG 17.8 WASM (`parse_78.mjs` **`13/13` OK** + updated/rollback check **`6/6` OK** for `105`, `105R`, `107R`, `108R`, `109R`, `111`). `npm.cmd run validate:sql` = **SKIPPED** (`@libpg-query/parser` not installed in repo). |
| **C** | PGlite PG 17 migration & rollback simulations | **PASS (Local)** | `sim_110_111_full.mjs`: **`10/10` PASS**. `sim_79_new_fixes.mjs`: **`4/4` PASS**. *(Legacy `sim_105_106.mjs` uses outdated mock schema lacking `email_status`.)* |
| **D** | RPC contract check (`src` vs SQL) | **PASS (Local)** | `122` unique RPCs called, `414` SQL functions defined, `0` missing. |
| **E** | Security, hygiene & backup verifier | **PASS (Local)** | `scan:secrets`: `1,555` files, **`0` blocking** (`1` INFO publishable key). `audit_platform_health`: `0` dangerous sinks, `0` legacy Vercel refs (`171.67 MB` raw `public/` media noted). `backup_verify_local`: **`5/5` PASS**. |
| **F** | Staging build (`SITEMAP_OFFLINE=1`) | **PASS (Local)** | `2,167` modules, `217` prerendered pages, `217` sitemap URLs. |
| **G** | Production build (`SITEMAP_OFFLINE=1`) | **PASS (Local)** | `2,167` modules, `217` prerendered pages, `217` sitemap URLs (`PROD_BUILD_EXIT=0`). |
| **H** | Browser E2E — all 25 treks | **PASS (Local)** | `e2e_78_full.mjs`: **`25/25` PASS**, `0px` mobile overflow, `0` page errors, `0` unverified claims, `4/4` offline unknown-trek `noindex, follow` checks. |
| **I** | Full-page navigation, Back/Forward & sticky alignment | **PASS (Local)** | `e2e_zoom_and_nav.mjs`: **`nav=5/5`**, **`sticky=2/2` (`0px` overlap)** on Kudremukh & Gokarna NY27. |
| **J** | Admin Control Room regression | **PASS (Local)** | Fixed P0 `CatalogueImportView:315`, `Dashboard:577`, `CertificateManagementView`, `TicketBookingManagementView:294`; `test_admin_control_room_scroll` `7/7` PASS. |
| **K** | Responsive & zoom (`100%`–`200%`, `11` viewports × `10` routes) | **PASS (Local)** | `overflow=0`, `headerOverflow=0`, `pageErrors=0` across `110/110` checks. Physical 150%-zoom Windows laptop visual check: **OWNER ACTION**. |
| **L** | Booking & transport pricing E2E | **PASS (Local)** | All `openBooking` callers updated, `bookingService`/`pricing`/`BookingModal` fixed, `25/25` treks verified (`Without Transport` = `On enquiry`, `0` invented fares). Hosted Razorpay/coupon E2E: **BLOCKED (Staging SQL `111` + Preview pending)**. |
| **M** | SEO sitemap, metadata, canonical & structured data | **PASS (Local)** | `217` URLs, `test_seo_sitemap` `16/16`, `test_seo_sprint_a` `22/22`, `test_seo_sprint_b1` `12/12`. `SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch`: untouched for coordinated review. |
| **N** | GitHub Actions CI (`ci.yml`) | **OWNER ACTION / NOT TESTED (Remote)** | Local root cause fixed (`ci.yml` + `build_production_sql.mjs`); remote PR #5 re-run awaits owner approval to commit & push. |
| **O** | Vercel Preview deployment (`release/anthariksha-dec-2026`) | **BLOCKED** | Fails on Preview env-var scoping (`nyeuhreixmpajemmhhwb` leaked into `Preview` scope). Owner dashboard fix required (Report `90`). |
| **P** | Hosted Staging migrations (`102A → 109`, `110`, `111`) & Edge deploys | **BLOCKED / OWNER ACTION** | Requires Staging PITR/backup confirmation + explicit written approval + read-only `get_trek_rating_summary` and `admin_issue_trek_certificate` checks. |
| **Q** | Security backlog (`SEC-O1`–`O11`, 0-arg `canMutateFn()`, non-atomic itinerary sync) | **NOT FIXED (Tracked)** | Documented openly in Report `93` §4. |
| **R** | Production deployment & Search Console 94-URL exports | **BLOCKED / OWNER ACTION** | Production untouched at `0aabbc8`; GSC per-reason CSV exports not supplied yet (Report `44`). |
| **S** | Legal sign-off, brand facts (`D-03..D-24`, `C-15`, email, address), LinkedIn edit | **OWNER ACTION** | Draft kit ready in Report `47`; zero LinkedIn/social accounts modified. |

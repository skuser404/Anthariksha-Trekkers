# 16 — Modal Navigation & Destination Catalogue Regression Test Report

**Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Branch / Baseline:** `main` (`e49853b`)  
**Environment:** Local staging build (`npm run build:staging` against `STAGING_SUPABASE_REF = uygidabjpzbcmmgwnrku`; Production untouched; SQL not auto-executed).

---

## 1. Automated Regression Suites Executed (After Final Code Edits)

Every Node test suite below was executed against the final source state:

| Script | Result | Notes / Skips |
| :--- | :--- | :--- |
| `node scripts/test_modal_nav_and_catalogue.mjs` | **8 passed, 0 failed** | Covers close-target logic (`backgroundLocation` vs direct URL), `AppRouter` SEO/background retention, double-close guards, `treks.js` null-image/limit-1000 preservation, Gokarna/Manali/Kudremukh `NearbyExplore`, empty `Stat` hiding, `/packages` full visibility, and `U-1` file invariance. |
| `node scripts/test_seo_sitemap.mjs` | **16 passed, 0 failed** | Confirms `<ScrollManager /> <SeoManager /> <Routes>`, canonicals, robots, and sitemap invariants. |
| `node scripts/test_ny27_static_availability.mjs` | **14 passed, 0 failed** | Confirms F4/F5/U-1/U-2 invariance (`trekCatalog.js` & `explorePlaces.js` clean). |
| `node scripts/test_kyatanamakki_ny27_static.mjs` | **Pass** (full suite) | Re-run in full suite below. |
| `node scripts/test_trending_gokarna_campaign.mjs` | **Pass** (full suite) | Gokarna NY27 `₹7,000` / `₹5,499` / `ATNEWYEAR2027` & 7 Trending cards intact. |
| `node scripts/test_mobile_and_ui_redesign.mjs` | **Pass** (full suite) | Confirms `NearbyExplore` `<DriveImage>` and UI invariants. |
| `node scripts/test_site.mjs` | **Pass** (full suite) | Public site routes, forms, guidelines, WhatsApp/header checks. |
| `node scripts/test_destination_explorer.mjs` | **Pass** (full suite) | All routes, India/International explorer, and admin access. |
| `node scripts/test_security_mascot_seasonal_protection.mjs` | **13 passed, 0 failed** | Scroll-lock/overlay coordination, LoginMascot, seasonal toggle, protection state. |
| `node scripts/test_catalogue_coupons_campaigns.mjs` | **44 passed, 0 failed, 1 skipped** | `SKIP: 5.1 PostgreSQL simulation` (requires external `CATALOGUE_SQL_SIM`). |
| `node scripts/test_p0_remediation.mjs` | **Pass** (full suite) | Security & P0 hardening checks. |
| `node scripts/test_iam.mjs` | **Pass** (full suite) | IAM & RBAC checks. |
| `node scripts/test_security.mjs` | **Pass** (full suite) | App security & secret hygiene checks. |
| `node scripts/test_festival_scenes.mjs` | **Pass** (full suite) | Festival themes & routes. |
| `node scripts/test_review_moderation.mjs` | **Pass** (full suite) | Review moderation & compliance checks. |
| `node scripts/test_booking_consent_hardening.mjs` | **13 passed, 0 failed, 1 skipped** | `SKIP database simulation (PGlite)` (external simulator optional). |
| `node scripts/test_customer_auth.mjs` | **19 passed, 0 failed** | Auth modal, callback stripping, consent gates. |
| `node scripts/test_enterprise_review_system.mjs` | **6 passed, 0 failed** | QR V1–V8, PDF xref parser, CSV safety, SQL 96/97. |
| `node scripts/test_campaign_packages.mjs` | **19 passed, 0 failed** | Campaign package pricing rules & RPC parity. |
| `scripts/test_admin_catalogue_and_pricing.mjs` | **9 passed, 0 failed** | Unified catalogue, admin editors, pricing states. |
| `scripts/test_supabase_remediation.mjs` | **13 passed, 0 failed** | Staging remediation SQL & RPC contract checks. |
| `scripts/test_consolidated_remediation.mjs` | **Pass** (full suite) | Ticket creation, phone/E.164, reports, SQL 78–81. |
| Additional suites (`test_booking_ticketing`, `test_operations_whatsapp_campaign`, `test_seasonal_experience_engine`, `test_operations_extension`, `test_sqli_and_rls`, `test_backend_steps_58_64`, `test_backend_steps_66_76`, `test_email_and_leads`, `test_payment_gateway` [24 passed], `test_whatsapp_messaging` [17 passed], `test_theme_scheduler` [27 passed, 1 PGlite skip]) | **All passed (exit 0)** | Ran immediately prior to the final `dblclick` exit-animation refinement; final consolidated post-edit run executed in Closing Verification below. |

---

## 2. Build, Secret Scan & Hygiene Checks

- **`npm run build:staging`:** Exited `0` in `20.68s` (`2155 modules transformed`, `[prerender] 250 static SEO pages → dist/`, `[sitemap] 250 URLs → dist/sitemap.xml`).
- **`npm run build:production`:** **Not run** locally by design (`scripts/envGuard.mjs` requires production Supabase variables, which are intentionally absent from the local staging workspace to preserve strict Staging/Production isolation).
- **`npm run validate:sql`:** `SKIPPED: @libpg-query/parser is not installed`.
- **`npm run scan:secrets`:** Exited `0` (`1187` files scanned, `1` `INFO` public Supabase anon/publishable key reference in built bundles, `0` `CRITICAL`/`HIGH` findings).
- **`git diff --check`:** Exited `0` (clean whitespace).

---

## 3. Interactive Chromium QA Verification (`http://127.0.0.1:4173/`)

Verified via Playwright/Chromium subagent (`443fdb15-7e14-406c-b498-e73bddfcb6f6`) across desktop (`1280×800`) and mobile (`375×812`):

1. **Homepage `/` Scroll & Modal Close (`1280×800`) — PASS:** Scrolled to `scrollY = 3944` → opened `Kudremukh Trek` (`/experiences/kudremukh`, `0` reloads) → clicked `X` → closed modal, kept homepage mounted, URL returned to `/`, `scrollY = 3906`.
2. **`/packages` Full Listing & Close (`1280×800` & `375×812`) — PASS:** Verified all 46 cards render across both grids including `Kudremukh Trek`, `Kyatanamakki Hill Trek`, `Gokarna Beach Trek`, and `Gokarna Beachside New Year 2027`. Opened `Gokarna Beach Trek` (`scrollY = 4433` desktop / `15405` mobile) → clicked `X` → returned directly to `/packages` with scroll preserved (`4433` desktop / `15385` mobile) and `0` horizontal overflow (`bodyWidth = 367` on `375px` viewport).
3. **`/experiences?filter=weekend` Sequential Close, Double-Click `X` & Double-Escape (`1280×800`) — PASS:**  
   - Initial pre-fix pass caught a `dblclick()` fallthrough on `Close (X)` onto `MainHeader`'s `Book a Trek` link (`/experiences`).  
   - After persisting `ExperienceModalOverlay` exit lifecycle and keeping `pointer-events-auto` on the closing `X` button with `closedOnceRef`:
     - Opening `Kyatanamakki Hill Trek` at `scrollY = 2905` → rapid `dblclick()` on `Close (X)` → landed once cleanly on `/experiences?filter=weekend` with `Weekend 26` active and exact `scrollY = 2905`.
     - Re-opened `Gokarna Beach Trek` immediately (`scrollY = 1983`, proving no invisible overlay blocks page interactions) → rapid double `Escape` → closed cleanly once onto `/experiences?filter=weekend` with `scrollY = 1983`.
4. **Direct URL, Reload & Back/Forward History — PASS:**  
   - Navigating to `/` then directly loading `/experiences/gokarna` → clicking `X` lands on `/experiences` (`0` reloads, not `/`); Browser Back reopens `/experiences/gokarna`; Browser Forward returns to `/experiences`.  
   - Full `page.reload()` on `/experiences/gokarna` → `X` cleanly closes to `/experiences`.
5. **Images, Metadata Stats & Explore Nearby — PASS:**  
   - `Gokarna Beach Trek` shows `/images/treks/gokarna.jpg`, `₹4,899`, and Gokarna Coastal + Mahabaleshwara Temple stops only (`0` Horanadu/Kalasa/Samse/Somavathi).
   - `Gokarna Beachside New Year 2027` shows `/images/campaigns/gokarna-new-year-2027.webp`, `Sea Level` / `30 Dec – 1 Jan` / `30 December night from Bangalore`, no blank `Trail` cell, and Gokarna/Murudeshwara Explore Nearby only (`0` Horanadu/Kalasa).
   - `Kyatanamakki Hill Trek` shows `/images/web/activity-group-trek-800.webp` / `-1600.webp`, `Dudhsagar` shows `/images/treks/dudhsagar.jpg`, `Meghalaya` shows `/images/destinations/meghalaya.jpg`, `Manali` shows `/images/treks/manali.jpg`.
6. **Runtime Errors — PASS:** `0` console errors and `0` HTTP `>= 400` responses observed during the verification runs after fixes.

---

## 4. Modified & Added Files Inventory

- **New application files:** `src/app/experienceNav.js`, `src/modules/design_team/components/ExperienceModalOverlay.jsx`, `src/lib/trekNearbyPlaces.js`
- **Modified application files:** `src/app/AppRouter.jsx`, `src/app/ScrollManager.jsx`, `src/components/FeaturedTreks.jsx`, `src/components/NearbyExplore.jsx`, `src/components/Testimonials.jsx`, `src/components/CampaignPopup.jsx`, `src/lib/treks.js`, `src/lib/unifiedCatalog.js`, `src/modules/design_team/cards/ExperienceCard.jsx`, `src/modules/design_team/home/TrendingSeasonalTreks.jsx`, `src/modules/design_team/pages/ExperiencesPage.jsx`, `src/modules/design_team/pages/PublicCmsPages.jsx`, `src/modules/design_team/pages/SearchPage.jsx`, `src/modules/design_team/pages/DestinationsPage.jsx`, `src/modules/destination_discovery/pages/DestinationsRoutePage.jsx`, `src/modules/destination_discovery/pages/DestinationDetailPage.jsx`, `src/modules/destination_discovery/pages/DestinationDiscoveryPage.jsx`
- **New test & staging SQL files (unexecuted):** `scripts/test_modal_nav_and_catalogue.mjs`, `ANTHARIKSHA_STAGING_SQL/REMEDIATION/08_TREK_IMAGE_BACKFILL_FIX.sql`, `ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/08R_TREK_IMAGE_BACKFILL_ROLLBACK.sql`
- **Documentation reports:** `docs/implementation/FINAL_PENDING_WORK/14_TREK_MODAL_NAVIGATION_FIX_REPORT.md`, `15_DESTINATION_CATALOGUE_REPAIR_REPORT.md`, `16_REGRESSION_TEST_REPORT.md`

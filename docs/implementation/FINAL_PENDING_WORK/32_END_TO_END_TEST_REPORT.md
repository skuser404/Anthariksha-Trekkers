# 32 — End-to-End Platform Test & Manual QA Report

**Date:** 2026-12-20  
**Build Under Test:** `npm.cmd run build:staging` (`2162` modules, `250` prerendered HTML routes, `250` sitemap URLs, main bundle `index-C3pvs99W.js`)  
**Repository State:** Uncommitted working tree on `main` (`e49853bdb2850be11a838feb0159ed73c41ba1f9`)

---

## 1. Complete Automated Verification Matrix (`42/42` Scripts Exit `0` After Final Edits)

All `41` `scripts/test_*.mjs` scripts plus `scripts/validate_round5_remediation.mjs` (`42` total) ran after the final edits to `scripts/test_ny27_static_availability.mjs`, `scripts/test_e2e_platform.mjs`, and Staging SQL Steps `99`, `100`, `100V`, `101`, `101V`:

| Command / Script | Status | Exact Observed Counts / Environmental Notes |
| --- | --- | --- |
| `npm.cmd run build:staging` | **PASS** | `38.81s`; `2162` modules; `250` routes; `250` sitemap URLs |
| `node scripts/test_ny27_static_availability.mjs` | **PASS** | `14 passed, 0 failed` (`U-1` verifies `explorePlaces.js` byte-identical to `HEAD` & only the 2 approved Kyatanamakki photo lines changed in `trekCatalog.js`) |
| `node scripts/test_e2e_platform.mjs` | **PASS** | `7 passed, 0 failed` (visual assets, modal `routeBoundaryKey`, SQL `99`/`100`/`101` preflight/schema guards, Dashboard 47 items, Vercel `no-store`, sitemap) |
| `node scripts/test_route_crawler.mjs` | **PASS** | `7 passed, 0 failed` |
| `node scripts/test_seo_sitemap.mjs` | **PASS** | `16 passed, 0 failed` |
| `node scripts/test_modal_nav_and_catalogue.mjs` | **PASS** | `8 passed, 0 failed` |
| `node scripts/test_festival_scenes.mjs` | **PASS** | `16 passed, 0 failed` |
| `node scripts/test_seasonal_experience_engine.mjs` | **PASS** | `8 passed, 0 failed` |
| `node scripts/test_mobile_and_ui_redesign.mjs` | **PASS** | `10 passed, 0 failed` |
| `node scripts/test_security_mascot_seasonal_protection.mjs` | **PASS** | `13 passed, 0 failed` |
| `node scripts/test_destination_explorer.mjs` | **PASS** | `22 passed, 0 failed` |
| `node scripts/test_site.mjs` | **PASS** | `24 passed, 0 failed` |
| `node scripts/test_phase2_trek_discovery.mjs` | **PASS** | `4 passed, 0 failed` |
| `node scripts/test_phase4_open_reviews.mjs` | **PASS** | `5 passed, 0 failed` |
| `node scripts/test_phase5_trek_lead_suite.mjs` | **PASS** | `9 passed, 0 failed` |
| `node scripts/test_phase6_group_email_booking_invoices.mjs` | **PASS** | `6 passed, 0 failed` |
| `node scripts/test_phase7_certificate_batches.mjs` | **PASS** | `6 passed, 0 failed` |
| `node scripts/test_enterprise_review_system.mjs` | **PASS** | `6 passed, 0 failed` |
| `node scripts/test_review_moderation.mjs` | **PASS** (`1 SKIP`) | `14 passed, 0 failed, 1 skipped` (`PGlite` DB sim skipped) |
| `node scripts/test_iam.mjs` | **PASS** | `55 passed, 0 failed` |
| `node scripts/test_security.mjs` | **PASS** | `7 passed, 0 failed` |
| `node scripts/test_sqli_and_rls.mjs` | **PASS** | `6 passed, 0 failed` |
| `node scripts/test_p0_remediation.mjs` | **PASS** | `33 passed, 0 failed` |
| `node scripts/test_consolidated_remediation.mjs` | **PASS** | `16 passed, 0 failed` |
| `node scripts/test_booking_consent_hardening.mjs` | **PASS** (`1 SKIP`) | `13 passed, 0 failed, 1 skipped` (`PGlite` DB sim skipped) |
| `node scripts/test_booking_ticketing.mjs` | **PASS** | `6 passed, 0 failed` |
| `node scripts/test_payment_gateway.mjs` | **PASS** | `24 passed, 0 failed` |
| `node scripts/test_customer_auth.mjs` | **PASS** | `19 passed, 0 failed` |
| `node scripts/test_admin_catalogue_and_pricing.mjs` | **PASS** | `9 passed, 0 failed` |
| `node scripts/test_email_and_leads.mjs` | **PASS** | `4 passed, 0 failed` |
| `node scripts/test_operations_extension.mjs` | **PASS** | `4 passed, 0 failed` |
| `node scripts/test_operations_whatsapp_campaign.mjs` | **PASS** | `7 passed, 0 failed` |
| `node scripts/test_whatsapp_messaging.mjs` | **PASS** | `17 passed, 0 failed` |
| `node scripts/test_backend_steps_58_64.mjs` | **PASS** (`1 SKIP`) | `10 passed, 0 failed` (`SKIP: 5.2 PostgreSQL simulation`) |
| `node scripts/test_backend_steps_66_76.mjs` | **PASS** | `16 passed, 0 failed` |
| `node scripts/test_campaign_packages.mjs` | **PASS** | `19 passed` |
| `node scripts/test_catalogue_coupons_campaigns.mjs` | **PASS** (`1 SKIP`) | `44 passed, 0 failed` (`SKIP: 5.1 PostgreSQL simulation`) |
| `node scripts/test_ny27_variants_certificates_batches.mjs` | **PASS** | `9 passed, 0 failed` |
| `node scripts/test_kyatanamakki_ny27_static.mjs` | **PASS** | `12 passed, 0 failed` |
| `node scripts/test_trending_gokarna_campaign.mjs` | **PASS** | `9 passed, 0 failed` |
| `node scripts/test_theme_scheduler.mjs` | **PASS** (`1 SKIP`) | `27 passed, 0 failed, 1 skipped` (`SKIP: C1 PGlite simulation`) |
| `node scripts/test_supabase_remediation.mjs` | **PASS** | `13 passed, 0 failed` |
| `node scripts/validate_round5_remediation.mjs` | **PASS** | `NEGATIVE_DEFECT_TESTS_PASSED=10/10` |
| `npm.cmd run scan:secrets` | **PASS** | `1236` files scanned; `1` `INFO` publishable key finding; `0` blocking (`CRITICAL`/`HIGH`) |
| `npm.cmd run validate:sql` | **SKIPPED** | `@libpg-query/parser` not installed |
| `git diff --check` | **PASS** | Exit `0` |

---

## 2. Live Staging Preview & Interactive Browser QA Status

- **Local Staging Preview Server (`http://127.0.0.1:4173/`) — `PASS` (HTTP/Asset Delivery):**
  - Confirmed HTTP `200` and updated bundle match (`index-C3pvs99W.js`) on `/`, `/experiences`, `/experiences/kudremukh`, `/experiences/kyatanamakki`, `/experiences/gokarna`, `/homestays`, `/review`, `/login`, `/trek-lead`, `/contact`, plus HTTP `200` on `/sitemap.xml`, `/robots.txt`, and local image files (`/images/web/ridge-peak-1600.webp`, `/images/web/hanging-bridge-in-kalasa-1-1600.webp`, `/images/treks/gokarna.jpg`, `/images/web/mist-ridge-1600.webp`).
- **Interactive Chromium Browser Automation (`1280×800` & `375×812`) — `BLOCKED` / `NOT TESTED`:**
  - Automated `webview_browser` sessions (`9a5819f9`, `e7c44fed`, `64b8d505`) returned `no active webview browser windows connected to Language Server` (`BROWSER_HOST_FACTS: visited_origins: none`), and `playwright` is not installed.

---

## 3. Precise Manual Browser QA Checklist (Owner Execution Before Commit/Deploy)

Open `http://127.0.0.1:4173/` in Chrome/Edge with DevTools Console & Network tabs open:

1. **Desktop (`1280×800`) — Header Star Removal & Home Photography (`/`)**
   - Inspect top-left brand area beside **Anthariksha Trekkers**: confirm **zero** hanging stars/bulbs (`FestivalGarland` removed).
   - Inspect Hero & below-the-fold sections: confirm genuine landscape photographs load (no cartoon mountain strips) and zero failed local image requests (`status >= 400`) appear in Network.
   - Verify Kudremukh (`ridge-peak-1600.webp`), Kyatanamakki (`hanging-bridge-in-kalasa-1-1600.webp`), and Gokarna (`gokarna.jpg`) each show distinct terrain imagery.
2. **Desktop (`1280×800`) — Trek Details & Modal Close Without Reload (`/experiences`, `/homestays`)**
   - Visit `/experiences`, scroll down, and set `window.__spaCheck = 1` in DevTools Console.
   - Click **View Details** on **Kudremukh Trek** → confirm `TrekModal` opens at `/experiences/kudremukh` with itinerary, highlights, and pricing.
   - Click the top-right **X** (`Close`) button (and repeat with `Escape`): confirm URL returns to `/experiences`, background scroll position stays preserved, and `window.__spaCheck === 1` remains defined (zero full-page browser reload).
3. **Desktop (`1280×800`) — Contact Map Consent Gate & Secondary Portals**
   - `/contact`: Verify **Privacy Guard Active / Interactive map blocked until Functional consent** renders and no `google.com/maps` `<iframe>` network call fires until clicking **Enable Map Embed**.
   - `/login`: Verify mist-ridge photo renders cleanly (`naturalWidth > 0`) alongside `LoginMascot`.
   - `/review?trek=kudremukh`: Verify tagline **"Born to Trek, Built to Explore"** and review UI load with zero uncaught Console errors.
   - `/trek-lead`: Verify Trek Lead sign-in shell loads with zero uncaught errors.
4. **Mobile (`375×812` Device Emulation) — Zero Overflow & 3×3 Grid Layout**
   - Reload `/` and `/experiences` at `375×812`.
   - Run `document.documentElement.scrollWidth <= window.innerWidth` in Console → verify `true` (zero horizontal overflow).
   - Verify the 3-column mobile discovery grid (`MobileHomeDiscovery` / `AdventureCategoryTabs`), sticky mobile bottom bar, and `CookieConsent` notice do not clip cards or block controls.

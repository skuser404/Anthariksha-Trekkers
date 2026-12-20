# 24 — Complete Visual, Functional, Security & Platform Audit

**Date:** 2026-12-20  
**Repository:** `d:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`branch: main`, `HEAD: e49853bdb2850be11a838feb0159ed73c41ba1f9`)  
**Scope:** End-to-end technical, visual, UX, routing, security, data privacy, database migration, and operational audit of the existing Anthariksha Trekkers application (`React 18 + Vite + Tailwind CSS + Framer Motion + React Router + Supabase + Vercel`).  
**Execution posture:** Read-only platform verification against Staging workspace (`uygidabjpzbcmmgwnrku`). Production (`nyeuhreixmpajemmhhwb`) was never touched; zero SQL was auto-executed.

---

## 1. Executive Summary

Anthariksha Trekkers already has an extensive production-shaped architecture spanning the public expedition storefront, customer auth and DPDP privacy portal, enterprise traveller review and QR system, Admin Control Room, and a Trek Lead Portal foundation. However, an end-to-end audit of source files, bundled images, routing logic, automated test suites, and staging SQL reveals **specific visual, navigation, asset, workflow, test, and pending-database gaps** that must be fixed cleanly in controlled phases rather than patched superficially.

### Baseline Automated Test Snapshot (Start of Audit)
Running existing regression scripts against the current workspace produced:
- `node scripts/scan_secrets.mjs` — **0 blocking findings** (`1202` files scanned; `1 INFO` publishable anon key in built `dist/`).
- `node scripts/test_seo_sitemap.mjs` — **16 passed, 0 failed**.
- `node scripts/test_security.mjs` — **7 passed, 0 failed**.
- `node scripts/test_site.mjs` — **24 passed, 0 failed**.
- `node scripts/test_payment_gateway.mjs` — **24 passed, 0 failed**.
- `node scripts/test_booking_ticketing.mjs` — **6 passed, 0 failed**.
- `node scripts/test_email_and_leads.mjs` — **4 passed, 0 failed**.
- `node scripts/test_modal_nav_and_catalogue.mjs` — **8 passed, 0 failed**.
- `node scripts/test_destination_explorer.mjs` — **22 passed, 0 failed**.
- `node scripts/test_customer_auth.mjs` — **19 passed, 0 failed**.
- `node scripts/test_catalogue_coupons_campaigns.mjs` — **44 passed, 0 failed** (`1` skipped DB simulation).
- `node scripts/test_review_moderation.mjs` — **14 passed, 0 failed, 1 skipped**.
- `node scripts/test_enterprise_review_system.mjs` — **6 passed, 0 failed**.
- `node scripts/test_phase4_open_reviews.mjs` — **5 passed, 0 failed**.
- `node scripts/test_operations_extension.mjs` — **3 passed, 1 failed** (regression: `src/lib/spreadsheetImport.js` updated `.xls` error string `'Only .xlsx, .xls, and .csv spreadsheets are permitted.'` no longer matches script regex `/Only \.xlsx and \.csv/` at `scripts/test_operations_extension.mjs:163`).

---

## 2. Severity-Ranked Audit Findings & Root Causes

### CRITICAL / HIGH Findings

1. **Modal Close / Navigation Remount Flash & Missing Background State (`AppRouter.jsx`, `HomestaysPage.jsx`, Footer/Campaign Links)**
   - **Root cause A (`src/app/AppRouter.jsx` L149–158):** `routeBoundaryKey = displayLocation.pathname`. When a user lands directly on `/experiences/kudremukh` (without `backgroundLocation`), or clicks a card link that omitted `experienceModalLinkState`, closing the modal transitions `displayLocation.pathname` from `/experiences/:slug` to `/experiences`. Because `<PublicErrorBoundary key={routeBoundaryKey}>` uses the full pathname instead of a normalized section key, React **unmounts and remounts the entire error boundary and page subtree**, producing a full-page flash / lost component state.
   - **Root cause B:** `src/modules/design_team/pages/HomestaysPage.jsx:299` renders `<Link to={/experiences/${exp.slug}} ...>` without `state={experienceModalLinkState(location)}`, so closing a detail view opened from `/homestays` drops the user onto `/experiences` instead of keeping `/homestays` underneath. `MainFooter.jsx:35` (`Meghalaya`) and `ExperienceCampaignBand.jsx:15` (`Manali`) also route to `/experiences/:slug` links that should preserve modal background navigation or route cleanly without jarring remounts.
   - **Remediation Target:** Phase C (`27_NAVIGATION_AND_MODAL_FIX_REPORT.md`).

2. **Artificial Illustrated Mountain-Strip Graphics & Cartoon / Composite Seasonal Artwork**
   - **Root cause A (`MainFooter.jsx` L92–96, `FestivalHomeSections.jsx` L150, `FestivalBandArt`):** Renders stylized illustrated SVG mountain peaks, triangle ridges, and cartoon trees across section dividers and footers (`snowy_ridge`, `pine_row`, `estate_hills`, `himalaya_line`).
   - **Root cause B (`HomepageSections.jsx` L41, `src/design/motion.jsx` L187–220):** `<RidgeHorizon>` draws multi-layer zig-zag SVG mountain silhouettes (`path d="M0 44 L110 34..."`) across band boundaries.
   - **Root cause C (`FestivalSceneHero.jsx` L165–169, `ThemeHeroLayouts.jsx` L50–52, `FeaturedDestinationCard.jsx` L32/L54–68):** Vector SVG hero fallbacks (`FestivalSceneArt`) and `<Contours />` placeholders appear when photography isn't bound; additionally, `public/images/festivals/christmas-himalayan-hero.jpg` (rendered on `/`) contains composite illustrated/artificial elements rather than real authentic mountain photography, whereas real trail photography already exists under `public/images/treks/` (`brahmatal.jpg`, `kuari-pass.jpg`, `har-ki-dun.jpg`, `dayara-bugyal.jpg`, `manali.jpg`, `gokarna.jpg`, `gadaikallu.webp`, `dudhsagar.jpg`).
   - **Remediation Target:** Phase B (`28_REAL_IMAGE_AND_VISUAL_REDESIGN_REPORT.md`).

3. **Unwanted Decorative Star / Sparkle Near Header Logo (`MainHeader.jsx`, `ThemeDecorations.jsx`)**
   - **Root cause:** `src/modules/design_team/header/MainHeader.jsx` L244–252 injects `<FestivalGarland kind={design.headerGarland} pal={palette} />` directly beneath/beside the header logo bar, rendering SVG star/ornament garlands (`PaperStar` for `paper_stars` themes in `src/modules/themes/festival/ornaments.jsx` L155–166/265 and string bulbs), compounded by `<ThemeAtmosphereOverlay>` (`ThemeDecorations.jsx` L155–172) drifting star/sparkle particles at `z-[25]` over the top bar.
   - **Constraint:** Preserve `BrandLogo` company emblem artwork, search, favourites/wishlist, account, and navigation controls untouched.
   - **Remediation Target:** Phase B (`28_REAL_IMAGE_AND_VISUAL_REDESIGN_REPORT.md`).

4. **Broken Local Asset Reference on Customer Login Page (`AccountPages.jsx:207`)**
   - **Root cause:** `/login` hero panel references `src="/images/mist-ridge.jpg"`, which does **not** exist on disk in `public/images/` (`public/images/web/mist-ridge-1600.webp` and `mist-ridge-800.webp` exist instead). While `src/lib/media.js` maps that string key inside media helpers, `<img>` elements rendering the raw path outside the responsive picture resolver fail on direct load if not resolved to `/images/web/mist-ridge-1600.webp`.
   - **Remediation Target:** Phase B.

5. **Spreadsheet Upload Test Regression (`test_operations_extension.mjs:163`) & Incomplete Trek Lead Operations UI**
   - **Root cause A:** `src/lib/spreadsheetImport.js` was extended to support XML SpreadsheetML `.xls` alongside `.xlsx` and `.csv`, changing the invalid-extension error string to `'Only .xlsx, .xls, and .csv spreadsheets are permitted.'`, breaking `scripts/test_operations_extension.mjs:163`.
   - **Root cause B:** `src/lib/trekLeadOperations.js` and staging SQL `99_TREK_LEAD_OPERATIONS_SUITE.sql` were drafted, but `TrekLeadManagementView.jsx` (admin upload, sheet validation error export, assignment dispatch with expiring token, versioned report approval) and `TrekLeadPortal.jsx` (full 9-section field workspace: Accounts, Trek Plans, History of Plans, Trek Guides, Assigned Participants dropdown, Attendance % calculator, separate Field Payment Collection ledger, Versioned Reports, private `ops-evidence` Photo Uploads) are not yet wired and verified end-to-end.
   - **Remediation Target:** Phase D (`19_TREK_LEAD_OPERATIONS_REPORT.md`).

6. **Remaining Unbuilt Enterprise Automation & Batch Workflows**
   - **Group Email + Google OAuth 2.0 Integration (`GroupUpdatesView.jsx`, SQL `100`):** Multi-recipient group email across multiple Trek Leads/participants/treks plus optional Google OAuth/Gmail/Drive connection settings adapter remain to be finished cleanly without storing secrets in frontend code.
   - **Automated Booking Confirmation Email + Configurable Invoice Receipt (`20_BOOKING_PAYMENT_INVOICE_REPORT.md`):** Booking confirmation email dispatch, `/my-bookings` status/invoice UX enhancements, and clean fail-closed GST/invoice metadata need full verification.
   - **Dedicated Certificate Batch Management (`101` SQL + `CertificateManagementView.jsx`):** Idempotent per-(participant, trek) certificate issuance, explicit batch approval gate before bulk email delivery, and Colab `.xlsx`/`.csv` export need dedicated UI and SQL staging scripts.
   - **Remediation Targets:** Phases E & F.

7. **Pending Manual Staging SQL Execution (`ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/`)**
   - `get_review_submission_policy` returns HTTP `404` on Staging until `98_REVIEW_SETTINGS_AND_OPEN_SUBMISSION.sql` is manually executed (handled fail-soft in UI).
   - Over 20 staging SQL scripts remain pending manual owner execution (`S00`–`S02`, `53`–`54`, `58`–`61`, `63`–`65`, `69`, `71`, `73`, `75`, `77`–`83`, `90`–`99`, plus upcoming `100`–`101`). Historical superseded steps `84`, `84R`, `85` must remain excluded.

---

### MEDIUM / LOW & Governance Findings

8. **Legacy Unmounted Files Containing `href="#"` Dead Links & Unicode Decorative Stars**
   - Static check found `href="#"` in legacy unmounted components `src/components/Footer.jsx:55` and `src/components/Navbar.jsx:41` (`src/components/Hero.jsx` / `Footer.jsx` / `Navbar.jsx` also use decorative `✦`/`★`), whereas active routes mount `MainHeader.jsx` and `MainFooter.jsx`. No `<button>` inside any `<form>` in `src/` lacks an explicit `type=` attribute.
   - Phase C will verify active navigation integrity and ensure no accidental form submits or broken anchor links exist.

9. **Legal Policy Drafts (`cancellationPolicy.js` & `LegalPages.jsx`) — Strictly Pending Owner Confirmation**
   - `src/config/cancellationPolicy.js` is intentionally fail-closed (`approved: false`, `chargePercent: null`). Legal documents display a prominent draft warning box noting `[PENDING BUSINESS CONFIRMATION]` and `[CONFIGURABLE FEE]`.
   - **Explicit Owner Confirmation Required Before Publication (Phase G):**
     1. Confirm whether **Thrillophilia** (`https://www.thrillophilia.com/`) structure/clause benchmarks are approved as reference for Section 9 cancellation/terms structure.
     2. Confirm commercial refund tiers (`>= X days`, etc.), GST registration number/tax wording (never invent GSTIN or percentages), legal entity address, and grievance officer details.

10. **Control Room Organization, Cookie Consent & Security Headers Verification**
    - `vercel.json` already enforces HSTS (`max-age=63072000; includeSubDomains; preload`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP, strict CSP (`script-src 'self'; object-src 'none'; frame-ancestors 'none'`), and `X-Robots-Tag: noindex, nofollow` on customer utility & staff portals.
    - Phase G will consolidate Control Room navigation cleanly (eliminating duplicate entry clutter while preserving all IAM-guarded panels), verify DPDP/Cookie opt-in blocking on Google Maps & optional telemetry (`cookie_consent_logs`), and complete full RLS/CSRF/IDOR/header verification (`22_SECURITY_AND_RLS_AUDIT.md`, `29_SECURITY_HARDENING_REPORT.md`, `30_COOKIE_PRIVACY_AND_CONSENT_REPORT.md`, `31_TERMS_CANCELLATION_REFUND_POLICY_DRAFT.md`).

---

## 3. Controlled Remediation Plan (Executed Next in Verified Phases)

| Phase | Scope | Report Output |
|---|---|---|
| **Phase A (Current)** | Platform audit, dependency map, route audit, `test_route_crawler.mjs` | `24_...`, `25_...`, `26_...` |
| **Phase B** | Replace illustrated mountain strips & cartoon art with destination-matched real photography; remove header decorative star garland; fix `/images/web/mist-ridge-1600.webp` | `28_REAL_IMAGE_AND_VISUAL_REDESIGN_REPORT.md` |
| **Phase C** | Prevent modal close subtree remount in `AppRouter.jsx`, pass `experienceModalLinkState` everywhere (`HomestaysPage.jsx`, etc.), verify Close/Back/Forward/Esc & buttons | `27_NAVIGATION_AND_MODAL_FIX_REPORT.md` |
| **Phase D** | Align `test_operations_extension.mjs`, build full `TrekLeadManagementView` sheet upload + assignment email & 9-section `TrekLeadPortal`, SQL `99` verification | `19_TREK_LEAD_OPERATIONS_REPORT.md` |
| **Phase E** | Multi-recipient Group Email + Google OAuth 2.0 adapter (`100` SQL), booking confirmation emails, gateway safety & configurable invoice PDFs | `20_BOOKING_PAYMENT_INVOICE_REPORT.md` |
| **Phase F** | Dedicated Certificate Batch Management (`101` SQL), idempotent issuance, approval-gated bulk email, Colab export | `21_CERTIFICATE_AUTOMATION_REPORT.md` |
| **Phase G** | Cookies/DPDP audit, owner-pending policy templates (flagging Thrillophilia reference), Control Room grouping, CSP/RLS/XSS/IDOR audit | `22_...`, `29_...`, `30_...`, `31_...` |
| **Phase H** | Automated E2E crawler/regression tests, secret scan, SQL validation, staging build, Desktop/Mobile live Chromium QA | `23_...`, `32_...`, `33_...`, `34_...` |

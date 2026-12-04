# Andhra Pradesh Tourism Expansion Report

**Date:** 2026-12-03  
**Target Environments:** Local build & staging SQL package (`uygidabjpzbcmmgwnrku` Staging ONLY).  
**Production Environment (`nyeuhreixmpajemmhhwb`):** Untouched (never modified, never queried).  
**Existing Treks Preservation:** Zero edits to `src/data/trekCatalog.js` (`25` base catalog treks) and zero mutations to `public.treks` (`28` DB rows guarded in SQL Step 30).

---

## 1. Unified Multi-State Architecture Reuse (Zero UI Duplication)
- Extended `STATE_CONFIGS.AP` in [`src/lib/stateTourism.js`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/stateTourism.js) so `/andhra-pradesh`, `/andhra-pradesh/destinations/:slug`, `/andhra-pradesh/itineraries`, and `/andhra-pradesh/itineraries/:slug` reuse the shared `src/modules/state_tourism/*` pages (`StateLandingPage`, `StateDestinationDetailPage`, `StateItinerariesPage`, `StateItineraryDetailPage`).
- Added routes in [`src/app/AppRouter.jsx`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/app/AppRouter.jsx).
- Added navigation links across [`navConfig.js`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/header/navConfig.js), [`MainFooter.jsx`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/footer/MainFooter.jsx), and [`DestinationDiscoveryPage.jsx`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/destination_discovery/pages/DestinationDiscoveryPage.jsx).

---

## 2. Andhra Pradesh Verified Data, Copyright-Safe Imagery & Itineraries
- **30 Destinations Across 14 Andhra Pradesh Districts** (`Visakhapatnam`, `Alluri Sitharama Raju`, `Kakinada`, `Dr. B.R. Ambedkar Konaseema`, `Eluru`, `NTR`, `Guntur`, `Palnadu`, `Bapatla`, `Nandyal`, `YSR Kadapa`, `Annamayya`, `Sri Sathya Sai`, `Tirupati`) in [`src/data/andhraPradeshDestinations.js`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/data/andhraPradeshDestinations.js), covering all `10` categories with verified official caveats:
  - *Tirumala (`tirumala.org` / TTD):* Strict traditional dress code; ghat road night bans (`12:00 AM–03:00 AM` four-wheelers, `11:00 PM–04:00 AM` two-wheelers) and minimum 60-minute ascent speed check from Alipiri.
  - *Srisailam (`srisailamonline.com`):* Strict traditional Sparsha attire + **09:00 PM–06:00 AM** Nallamala Tiger Reserve road closure.
  - *Papikondalu (`tourism.ap.gov.in`):* APTDC / harbour-certified river launches suspended during monsoon floods (July–Sept), original Govt Photo ID + copy mandatory, and cash advised where jetty mobile signals drop.
  - *INS Kursura, Coringa & Amaravati Museum:* Weekly closures noted (`INS Kursura` Mondays, `Coringa Wildlife Sanctuary` Tuesdays, `Amaravati ASI Museum` Fridays).
- **60 Copyright-Verified Images (30 Destination Sets)** in [`src/data/andhraPradeshImages.js`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/data/andhraPradeshImages.js): Verified via Wikimedia Commons API (`CC0`, `Public domain`, `CC BY *`, `CC BY-SA *`, width >= 800 px), storing exact creator, licence URL, source page URL, and attribution text per asset.
- **6 Original Ordered Andhra Pradesh Itineraries** in [`src/data/andhraPradeshItineraries.js`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/data/andhraPradeshItineraries.js): Regional sequential routes (`Visakhapatnam–Araku–Borra–Lambasingi`, `Rajahmundry–Papikondalu–Maredumilli–Coringa–Konaseema`, `Vijayawada–Kolleru–Kondapalli–Undavalli–Amaravati–Ethipothala–Suryalanka`, `Srisailam–Ahobilam–Belum–Gandikota–Lepakshi`, `Tirupati–Tirumala–Chandragiri–Talakona–Horsley–Srikalahasti–Pulicat`, `Grand Vizag–Araku–Godavari–Vijayawada Open-Jaw`), with `pricing_status: 'coming_soon'`, `booking_enabled: false`, and ordered Google Maps `route_maps_url`.

---

## 3. Admin CMS & Staging SQL Steps 30–31
- **Admin Control Room:** Updated [`TamilNaduTourismView.jsx`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/TamilNaduTourismView.jsx) (`Dashboard.jsx` item `'State Tourism (TN, KL, MH & AP)'`) with `ALL | TN | KL | MH | AP` filtering, and [`PlanningRequestsView.jsx`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/PlanningRequestsView.jsx) with the `Andhra Pradesh` badge (`state_code === 'AP'`).
- **Staging SQL (NOT YET EXECUTED REMOTELY):**
  - [`30_ANDHRA_PRADESH_SEED_DATA.sql`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/30_ANDHRA_PRADESH_SEED_DATA.sql) (`SEED`, `BEGIN..COMMIT`): Idempotent upserts for `in-ap`, `30` AP destinations, `60` Wikimedia images, official sources, and `6` ordered itineraries, guarding `public.treks` count intact (`v_post = v_pre`).
  - [`31_ANDHRA_PRADESH_VERIFICATION.sql`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/31_ANDHRA_PRADESH_VERIFICATION.sql) (`READ_ONLY`): `5` PASS/FAIL data, itinerary, attribution, pricing-guard, and 28-trek preservation checks.
  - Updated [`00_README_EXECUTION_GUIDE.md`](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md).

---

## 4. Verification Status After Final Edits
- **`npm run test:p0`:** `ALL 32 P1/P2 VERIFICATION TESTS PASSED.` (`0` failed; includes Andhra Pradesh `30` destinations across `14` districts, `10` categories, commercial-safe licences, `6` itineraries with valid destination slugs & ordered Google Maps URLs, and Steps `30`–`31` SQL safety checks).
- **`npm run test:iam`:** `ALL PASSED: 55 passed, 0 failed.`
- **`npm run scan:secrets`:** `Scanned 485 files. 1 distinct finding(s); 0 blocking (CRITICAL/HIGH).`
- **`npm run validate:sql`:** `SKIPPED: @libpg-query/parser is not installed (see the header of scripts/validate_sql.mjs).`
- **`npm run build` & `npm run build:staging`:** Both passed cleanly (`✓ 2047 modules transformed.`, `0` errors).
- **Live Browser QA:** Not run on `/andhra-pradesh*` in this run (`webview_browser` script mode was previously reported `BLOCKED / BROWSER_HOST_UNSUPPORTED` on this host).

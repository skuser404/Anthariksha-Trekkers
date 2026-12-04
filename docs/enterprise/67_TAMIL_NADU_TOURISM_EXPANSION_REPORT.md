# Phase F Delivery Report — Tamil Nadu Tourism Expansion

**Date:** 2026-12-02  
**Target Environments Verified:** Local build & local staging dev mode (`http://localhost:5173`, `uygidabjpzbcmmgwnrku` fallback tested).  
**Production Environment (`nyeuhreixmpajemmhhwb`):** Untouched (never modified, never queried).  
**Existing Treks Preservation:** Zero edits to `src/data/trekCatalog.js` (25 base frontend catalog entries intact) and zero mutations to `public.treks` (28 rows guarded cleanly in SQL Steps 23–25).  

---

## 1. Deliverables Summary

### A. Verified Data & Copyright-Safe Imagery (`src/data/`, `src/lib/`)
- `src/data/tamilNaduDestinations.js`: **36 destinations across 26 Tamil Nadu districts** (`Chennai`, `Chengalpattu`, `Kanchipuram`, `Vellore`, `Tiruvannamalai`, `Villupuram`, `Cuddalore`, `Mayiladuthurai`, `Nagapattinam`, `Thanjavur`, `Ariyalur`, `Tiruchirappalli`, `Pudukkottai`, `Sivaganga`, `Madurai`, `Ramanathapuram`, `Dindigul`, `Theni`, `Nilgiris`, `Coimbatore`, `Salem`, `Namakkal`, `Dharmapuri`, `Tenkasi`, `Tirunelveli`, `Kanniyakumari`) covering all 10 categories (`Hill Stations & Mountains`, `Trekking & Hiking`, `Waterfalls & Rivers`, `Beaches & Coastal`, `Forests & Wildlife`, `Temples & Pilgrimage`, `Heritage & Forts`, `Museums & Culture`, `Family Sightseeing`, `Adventure & Outdoor`).
- `src/data/tamilNaduImages.js`: Verified Wikimedia Commons media ledger via `commons.wikimedia.org/w/api.php` (`CC0`, `Public domain`, `CC BY *`, `CC BY-SA *`), covering **35 / 36 destinations** with exact photographer, licence URL, source page URL, and attribution line. `tn-dst-point-calimere` intentionally holds `[]` so the UI renders an explicit copyright-safe placeholder (`Verified landmark photo pending`) instead of unrelated files.
- `src/data/tamilNaduItineraries.js`: **10 geographically ordered itineraries** (`3D` to `7D` open-jaw loops) with segment distances/drive estimates, `route_maps_url` builder (`https://www.google.com/maps/dir/?api=1&origin=...&waypoints=...&destination=...`), research citations (`TTDC`, `Tamil Nadu Tourism`, `Trek Tamil Nadu`, `HRCE`, `KMTR`, `ATR`, district NIC portals), and strict `"Price Coming Soon"` / `booking_enabled: false` state.
- `src/lib/tamilNadu.js`: Public loader merging live published Supabase data onto verified local fallback data, plus `submitTamilNaduEnquiry` saving custom enquiries directly to `public.planning_requests` (`state_code = 'TN'`, `destination_slug`, `itinerary_slug`, `enquiry_source`).

### B. Public Experience & Routes (`src/modules/tamil_nadu/`, `src/app/AppRouter.jsx`)
- `/tamil-nadu` — `TamilNaduLandingPage.jsx`: Category filter strip (10 categories), search bar, district dropdown (`26` districts), trail grade filter, featured itineraries strip, destination grid, and inline `"Request a Tailored Tamil Nadu Quote"` enquiry form.
- `/tamil-nadu/destinations/:slug` — `TamilNaduDestinationDetailPage.jsx`: Attributed image gallery + `ImageLightbox`, visitor planning facts, access hubs (rail, airport, road), permit/safety/etiquette advisories, official portal sources + `last_verified_at`, disabled `"Online Booking Coming Soon"` control, Google Maps link, related itineraries, and destination-prefilled enquiry form.
- `/tamil-nadu/itineraries` — `TamilNaduItinerariesPage.jsx`: Multi-day Tamil Nadu itineraries directory with duration, district & difficulty filters and direct `"View Route"` links.
- `/tamil-nadu/itineraries/:slug` — `TamilNaduItineraryDetailPage.jsx`: Chronological `RouteTimeline` (road/ghat segments + day-by-day stops + per-day & full Google Maps route buttons), research attribution, `"Price Coming Soon"` disclosure banner, and custom itinerary enquiry section.
- Navigation integration: `"Tamil Nadu"` added cleanly in `navConfig.js`, `"TN Itineraries"` in `MainFooter.jsx`, and `"Tamil Nadu Guide (36 Places) →"` pill in `DestinationDiscoveryPage.jsx`.

### C. Admin Control Room (`src/admin/`)
- `src/admin/editors/TamilNaduTourismView.jsx` registered at `'tamil_nadu'` (`cap: 'cms'`) in `src/admin/Dashboard.jsx`:
  - Four sub-tabs: `Destinations`, `Images & Licences`, `Itineraries & Routes`, and `Verified Sources`.
  - Protected via `canMutate('cms', 'edit')` and AAL2 MFA step-up (`requestStepUp` + `approve_tourism_content` RPC).
- `src/admin/editors/PlanningRequestsView.jsx`: Displays `"Tamil Nadu"` tag + `destination_slug` / `itinerary_slug` metadata for state-specific enquiries.

### D. Staging SQL Package (`ANTHARIKSHA_STAGING_SQL/`, NOT YET EXECUTED REMOTELY)
Continuing after existing Steps `01..22` cleanly without step-number collisions:
1. `23_TAMIL_NADU_TOURISM_MIGRATION.sql` (`MIGRATION`, `BEGIN..COMMIT`): Extends `public.destinations` & `public.planning_requests` additively, creates 7 normalized tables (`destination_images`, `destination_sources`, `itineraries`, `itinerary_days`, `itinerary_stops`, `route_segments`, `itinerary_sources`), explicit Step 09 least-privilege grants, split RLS (`fn_can_edit_tourism_cms` / `fn_can_publish_tourism_cms` supporting both legacy Stage 6 roles and Step 15–17 IAM permissions), `audit_log` triggers, MFA-gated `approve_tourism_content()`, and pre/post `public.treks >= 28` guard.
2. `24_TAMIL_NADU_VERIFICATION.sql` (`READ_ONLY`): 5 catalog, privilege, trigger, 28-trek preservation, and image attribution compliance checks.
3. `25_TAMIL_NADU_SEED_DATA.sql` (`SEED`, `BEGIN..COMMIT`): Deterministic idempotent `ON CONFLICT` seed for all 36 Tamil Nadu destinations, verified Wikimedia image records, official portals, and 10 ordered itineraries (`pricing_status = 'coming_soon'`, `booking_enabled = false`).
4. `00_README_EXECUTION_GUIDE.md` updated cleanly with Steps `23 → 25`.

---

## 2. Verification Results (Latest Final Run After Edits)

- **`npm run test:p0`:** `ALL 29 P1/P2 VERIFICATION TESTS PASSED` (includes 3 dedicated Tamil Nadu data, route-ordering, attribution & Steps 23–25 SQL safety suites, plus existing 25 base catalog trek check & 0 failures).
- **`npm run test:iam`:** `ALL PASSED: 55 passed, 0 failed`.
- **`npm run scan:secrets`:** Scanned 460 files — `0` blocking (CRITICAL/HIGH) findings.
- **`npm run validate:sql`:** `SKIPPED` (`@libpg-query/parser` optional dependency is not installed locally).
- **`npm run build`:** Passed (`✓ 2037 modules transformed`, built in 16.57s).
- **`npm run build:staging`:** Passed (`✓ 2037 modules transformed`, built in 19.27s).
- **Browser QA (`http://localhost:5173`, Chromium desktop `1280x800` & mobile `390x844`):**
  - First pass caught React `validateDOMNesting` (`<a>` inside `<a>` card wrapper), lazy card load lag, pill wrap on `Visitor Planning Facts`, and multiple REST 404 probes before Step 23 is applied.
  - Fixes applied & re-verified: **0 console errors/warnings**, visible HTTP 200 image decoding on `/tamil-nadu`, honest `Verified landmark photo pending` placeholder on Point Calimere (`0` broken `<img>`), single-line `Price Coming Soon` pill, working `/tamil-nadu/itineraries` title navigation, working ordered Google Maps URL params (`origin`, `waypoints`, `destination`), and clean `390px` responsive layout with zero horizontal overflow. Note: pre-migration Staging returns HTTP 400 on the single `destinations?state_code=eq.TN` probe until Step 23 is executed manually in Supabase Staging SQL Editor, after which public pages automatically hydrate from live tables.

---

## 3. Manual Staging Execution Instructions (Operator Gate)

Do **NOT** run on Production (`nyeuhreixmpajemmhhwb`). In **Supabase Dashboard → `uygidabjpzbcmmgwnrku` → SQL Editor**, after Steps `01..22` are complete:
1. Run `ANTHARIKSHA_STAGING_SQL/23_TAMIL_NADU_TOURISM_MIGRATION.sql` → confirm `STEP23_MIGRATION_COMMITTED`.
2. Run `ANTHARIKSHA_STAGING_SQL/24_TAMIL_NADU_VERIFICATION.sql` → confirm all 5 rows return `PASS` with `treks=28`.
3. Run `ANTHARIKSHA_STAGING_SQL/25_TAMIL_NADU_SEED_DATA.sql` → confirm `STEP25_TAMIL_NADU_SEED_COMMITTED`.
4. Re-run `24_TAMIL_NADU_VERIFICATION.sql` → confirm `tn_destinations >= 36`, `tn_itineraries = 10`, and `treks = 28`.

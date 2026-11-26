# Sector 02 — DESTINATION_DISCOVERY

| | |
|---|---|
| **Master chart** | `ANTHARIKSHA_MASTER_CONTROL` *(note: `docs/ANTHARIKSHA_MASTER_CONTROL.md` and `docs/ANTHARIKSHA_AGENT_PROTOCOL.md` do not exist in the repository yet)* |
| **Sector** | 02 · `DESTINATION_DISCOVERY` |
| **Role / Engine** | Antigravity / Gemini (Primary Development Engine) |
| **Status** | **FRONTEND COMPLETE — pending ChatGPT review & backend integration** *(not marked APPROVED)* |
| **Last update** | 26 November 2026 |

---

## 1. Requirements Summary

Build a dedicated destination discovery and destination detail experience inside `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers` that integrates naturally with Sector 01 (`DESIGN_TEAM`):

- Destination discovery landing page (`/destinations`) without redesigning the Sector 01 homepage or duplicating the Sector 01 booking search panel.
- Search destinations by name, alias, district, state/region, or country.
- Seven destination category filters: Trekking destinations, Mountain destinations, Adventure destinations, Sightseeing destinations, Nature and wildlife, Weekend getaways, and International destinations.
- Cascading geographic filters: Country → State/Region → District → City → Destination.
- Shareable URL query parameters for discovery searches and filters.
- Destination detail pages (`/destinations/:placeId` and backward-compatible `/destinations?place=<id>`): introduction, geographic context, available experience categories, child places, linked experiences (`/experiences/:slug`), relevant published travel notes, nearby stops, related destination recommendations, and honest unavailable/empty states.
- Mobile-friendly filtering drawer, accessible controls, zero invented facts, and production build + browser verification.

---

## 2. Existing Functionality Reused (Sector 01 Untouched)

All Sector 01 files under `src/modules/design_team/**`, `src/design/**`, `src/components/**`, `src/data/**`, and `src/lib/**` were **preserved untouched**:

- **Design Primitives:** `PageHero`, `Container`, `EmptyState`, `ButtonLink`, `CardSkeleton` from `src/design/primitives.jsx`.
- **Experience Cards & Detail Modal:** `ExperienceCard` (`src/modules/design_team/cards/ExperienceCard.jsx`) linking directly to `/experiences/:slug` (`ExperiencesPage` + `TrekModal`).
- **Image Optimization:** `DriveImage` (`src/components/DriveImage.jsx`) with responsive WebP `srcset` from `src/lib/media.js`.
- **Data Access Boundaries:**
  - `src/lib/geography.js` (reads `src/data/demo/geography.demo.js`, marked `status: 'DEMO'`, `verification: 'UNVERIFIED'`).
  - `src/lib/catalog.js` (`useCatalog()` merging `src/data/trekCatalog.js`, `TREK_PRICES`, and live Supabase `treks` / `batches` when configured).
  - `src/lib/explorePlaces.js` (`EXPLORE_PLACES`, `TREK_NEARBY_MAP`).
  - `src/lib/supabase.js` (`supabaseEnabled` capability flag).
- **Page Title & Layout Shell:** `usePageTitle` (`src/app/usePageTitle.js`), `MainHeader`, `MainFooter`, `WhatsAppFloat`, `BookingModal` via `PublicLayout`.

---

## 3. Implementation Details

### 3.1 Architecture & Isolation
- Sector 02 lives in its own isolated module folder: `src/modules/destination_discovery/`.
- Only `src/app/AppRouter.jsx` was updated (2 lines) to lazily load `DestinationsRoutePage.jsx` for both `/destinations` and `/destinations/:placeId`.
- `DestinationsRoutePage.jsx` routes `/destinations/:placeId` **and** `/destinations?place=<id>` (used by existing Sector 01 homepage/search links) to `DestinationDetailPage.jsx`, while `/destinations` (and filter params `?q=&category=&country=&region=&district=&city=&destination=`) renders `DestinationDiscoveryPage.jsx`.

### 3.2 Components & Data Adapter
- **`src/modules/destination_discovery/data/destinationAdapter.js`:**
  - Enriches geography entries (`PLACES` excluding root `country` nodes in the main grid) with full hierarchy paths, aliases, domestic/international scope, linked published experiences, category classifications across the 7 Sector 02 categories, and verified image resolution.
  - Places without a verified image on linked experiences or `EXPLORE_PLACES` resolve to `null` and render topographic SVG contour artwork instead of inventing or reusing unrelated photos.
  - Provides `filterDestinations`, `getGeoFilterOptions`, `getDestinationDetail`, and `getRelatedDestinations`.
- **`src/modules/destination_discovery/components/DestinationCard.jsx`:**
  - Editorial card using Sector 01 tokens (`#14251E` forest, `#18201D` charcoal, `#315B43` mountain, `#279CC5` sky, `#F1E9D8` sand, `#F7F8F5` mist, `#A9561A` ember-600), `DriveImage`, SVG contour fallback, category chips, and honest `N experience(s)` vs `Demo · On request` / `Demo · International` badges.
- **`src/modules/destination_discovery/components/DestinationFilters.jsx`:**
  - Debounced/instant URL-synced search input (`?q=`), 7 category filter pills with live geo-scoped counts (`?category=`), 5-level cascading geographic `<select>` bar (`?country=&region=&district=&city=&destination=`), and an accessible mobile bottom-sheet filter drawer (`role="dialog"`, focus management, `Escape` close, body scroll lock).
- **`src/modules/destination_discovery/pages/DestinationDiscoveryPage.jsx`:**
  - Editorial `PageHero` with quick-explore chips, demo dataset disclosure banner (`GEO_SOURCE.status === 'DEMO'`), active filter chips with per-chip removal, `CardSkeleton` loading state, responsive 1–4 column card grid, and `EmptyState` with reset and planner hand-off (`/contact#plan`).
- **`src/modules/destination_discovery/pages/DestinationDetailPage.jsx`:**
  - Dynamic hero (verified photo or dark contour SVG when unphotographed), full clickable breadcrumb (`Destinations / Country / State / District / City / Destination`), geographic context summary, data transparency card with `"Search in panel"` (`/search?...`) and `"Plan custom trip"` (`/contact#plan`), child places grid, linked `ExperienceCard` grid, published travel notes (`bestSeason`, `fromBangalore`, `durationLabel` strictly from existing listings), explicit pending-verification field list, nearby sightseeing stops, related destination recommendations, and unknown-place `EmptyState`.

---

## 4. Files Created & Modified

### Created
- `src/modules/destination_discovery/data/destinationAdapter.js`
- `src/modules/destination_discovery/components/DestinationCard.jsx`
- `src/modules/destination_discovery/components/DestinationFilters.jsx`
- `src/modules/destination_discovery/pages/DestinationDiscoveryPage.jsx`
- `src/modules/destination_discovery/pages/DestinationDetailPage.jsx`
- `src/modules/destination_discovery/pages/DestinationsRoutePage.jsx`
- `docs/sectors/SECTOR_02_DESTINATION_DISCOVERY.md`
- `docs/sectors/screenshots/04-destinations-desktop-landing.png`
- `docs/sectors/screenshots/05-destinations-desktop-detail.png`
- `docs/sectors/screenshots/06-destinations-mobile-drawer.png`

### Modified
- `src/app/AppRouter.jsx` (updated lazy import for `DestinationsPage` to `DestinationsRoutePage.jsx` and added `<Route path="destinations/:placeId" element={<DestinationsPage />} />`).

*Zero Sector 01 source files (`src/modules/design_team/**`, `src/design/**`, `src/components/**`, `src/data/**`, `src/lib/**`) or admin files (`src/admin/**`) were modified.*

---

## 5. Data Sources, Integrity & Limitations

1. **Missing Governance Docs:** `docs/ANTHARIKSHA_AGENT_PROTOCOL.md` and `docs/ANTHARIKSHA_MASTER_CONTROL.md` do not exist in the repository; only `docs/01-repository-assessment.md`, `docs/02-architecture-and-implementation-plan.md`, and `docs/sectors/SECTOR_01_DESIGN_TEAM.md` were present.
2. **Demonstration Geography (`GEO_SOURCE`):** `src/lib/geography.js` reads `src/data/demo/geography.demo.js` (`status: 'DEMO'`, `verification: 'UNVERIFIED'`). All 94 non-country places are clearly separated from verified production records and labelled as demonstration data.
3. **Published Experience Catalogue:** Reads `src/data/trekCatalog.js` + `TREK_PRICES` (and live Supabase `treks` / `batches` when `.env` is configured). No `.env` is configured locally, so tests ran in static mode.
4. **No Invented Metrics:** Destination detail pages never invent altitude, distance, duration, ratings, prices, reviews, availability, permits, or safety statements. Missing fields are explicitly disclosed under *Pending verification & backend data*.
5. **Existing Supabase Tables Inspected:** `supabase/SETUP_ALL.sql` and `supabase/UPGRADE_PLATFORM.sql` define `treks`, `batches`, `nearby_places`, `park_info`, `park_trails`, `park_wildlife`, `trip_categories`, etc., but do not yet have normalized `countries → states → districts → destinations → attractions` tables or coordinates.

---

## 6. Acceptance Criteria & Testing Results

Tested on **26 November 2026** against a fresh production build (`npm run build`) served via `npx vite preview --host 127.0.0.1 --port 4173`.

### 6.1 Production Build
- `npm run build`: **Passed** in `24.15s` (`1961` modules transformed).
- Code-split chunk: `dist/assets/DestinationsRoutePage-Dh2r3FfY.js` (`36.44 kB` │ gzip `10.70 kB`); main bundle `164.14 kB` │ gzip `51.25 kB` unchanged.

### 6.2 Browser Verification (`http://127.0.0.1:4173`)
| # | Check | Result |
|---|---|---|
| 1 | Discovery landing (`/destinations`, 1440×900) | ✅ Loaded cleanly (`94 destinations found`), zero horizontal overflow (`1432px <= 1440px`), visible images loaded HTTP 200. |
| 2 | Search (`#dest-search-input`) | ✅ Typing `"kudre"` updated URL to `/destinations?q=kudre` and narrowed to `3 destinations found` (`Karnataka`, `Chikkamagaluru`, `Kudremukh`). |
| 3 | All 7 category filters | ✅ `Trekking (48)`, `Mountain (45)`, `Nature & wildlife (48)`, `Weekend (33)`, `International (26)` updated `?category=` URL params and counts accurately; unphotographed international cards rendered contour SVGs with zero broken `<img>` tags. |
| 4 | Geographic cascade filters | ✅ `India (68)` → `Karnataka (43)` → `Chikkamagaluru (23)` updated `?country=in&region=in-ka&district=ka-chikkamagaluru`. |
| 5 | Empty state & reset | ✅ Searching `"zzzznotaplace"` rendered `"No destinations match these filters"`; `"Reset filters"` restored `/destinations` (`94 destinations found`). |
| 6 | Detail page (`/destinations/dst-kudremukh`) | ✅ Breadcrumb, geographic context, categories, `Kudremukh Trek` card, travel notes, pending verification block, nearby stops (`Kalasa Hanging Bridge`, `Samse Tea Estate`, `Somavathi Falls`), and 4 related destinations rendered cleanly. |
| 7 | Experience detail navigation | ✅ Clicking `Kudremukh Trek` navigated to `/experiences/kudremukh` and opened the `"Kudremukh Trek itinerary"` modal. |
| 8 | Sector 01 query link compatibility (`/destinations?place=ka-chikkamagaluru`) | ✅ Rendered Chikkamagaluru detail view with 17 child places and 14 listed experiences. |
| 9 | Unlisted / international demo detail (`/destinations/dst-ebc`) & 404 (`/destinations/does-not-exist`) | ✅ Rendered contour hero + honest `"Custom & on-request destination"` state on `dst-ebc`, and `"Destination not found"` on unknown ID. |
| 10 | Mobile layout & filter drawer (390×844) | ✅ Zero horizontal overflow (`382.4px <= 390px`); `"Geographic filters"` opened the `"Filter by location"` drawer with all 5 selects; selecting `India → Karnataka` and `"Show destinations"` closed the drawer and updated URL + badge (`2`, `43 destinations found`). |
| 11 | Console & network errors | ✅ `0` console/page errors and `0` failed (4xx/5xx) network/image requests observed across all tested routes. |

**Screenshots:**
- `docs/sectors/screenshots/04-destinations-desktop-landing.png`
- `docs/sectors/screenshots/05-destinations-desktop-detail.png`
- `docs/sectors/screenshots/06-destinations-mobile-drawer.png`

---

## 7. Backend Dependencies & Next-Sector Dependency Analysis

### 7.1 Backend Dependencies (for `DATABASE` & `CONTENT_DESTINATIONS`)
1. Replace `src/data/demo/geography.demo.js` behind `src/lib/geography.js` with normalized `countries → states → districts → destinations → attractions` tables and `/api/v1/destinations` (`docs/02 §5.1`, `§6`).
2. Backfill `verification_status` (`UNVERIFIED | NEEDS_REVIEW | VERIFIED`) for destination facts, altitudes, distances, durations, and forest permit rules.
3. Connect `nearby_places` and `experience_media` tables in Supabase Storage/CDN so every published destination has responsive WebP imagery without shipping 132 MB raw assets in `public/`.

### 7.2 Next Sector Dependency Analysis — Sector 03: `TRACKING_MAPS` *(Analysis Only — Not Started)*
Per `docs/02-architecture-and-implementation-plan.md` (§3, §10), Sector 03 (`TRACKING_MAPS`) owns `src/modules/tracking_maps/` (`RouteMap`, `ElevationProfile`, `MeetingPoint`, opt-in geolocation) and route geometry data (`trek_routes`, `route_points`, `pois`, `meeting_points`):

- **Prerequisite Data & Schema Dependencies:**
  - **Coordinates & Geometry:** Current `geography.demo.js` and `trekCatalog.js` contain **no latitude/longitude coordinates, GPX/GeoJSON LineStrings, or elevation profiles**. `TRACKING_MAPS` must either consume verified `trek_routes` / `route_points` / `meeting_points` from `DATABASE` or implement strict unverified placeholders (`"Route map coming soon"` per `docs/02 §10`) without inventing coordinates or elevation samples.
  - **CSP & Permissions Headers (`vercel.json`):** As flagged in `docs/01-repository-assessment.md` (Finding S6), `vercel.json` currently sets `Permissions-Policy: geolocation=()` and restricts `connect-src` to Supabase. MapLibre GL / OpenStreetMap tile requests and opt-in browser geolocation sharing will require deliberate updates to `vercel.json` CSP and `Permissions-Policy` (`geolocation=(self)`).
  - **UI Integration Points:** Sector 02's `DestinationDetailPage.jsx` and Sector 01's `TrekModal` / `/experiences/:slug` provide natural mount slots for `RouteMap` and `MeetingPoint` once `TRACKING_MAPS` ships, without modifying Sector 02's core filter/discovery logic.
  - **New Dependencies (Pending Approval):** `maplibre-gl` (or `leaflet`) for vector/raster OSM rendering; not installed during Sector 02.

---

## 8. Outstanding Issues
- Local Supabase `.env` variables are not configured on this machine, so live `treks` / `batches` / `nearby_places` queries remain unverified against staging.
- Select default option labels in `DestinationFilters.jsx` read `"All country"` / `"All state / region"` (minor copy polish).
- `docs/ANTHARIKSHA_AGENT_PROTOCOL.md` and `docs/ANTHARIKSHA_MASTER_CONTROL.md` remain missing and should be created when ChatGPT / owner initializes governance docs.

# Multi-State Tourism Expansion — Consolidated Staging Deployment Runbook (`Steps 23–31`)

**Date:** 2026-12-03  
**Target Environment:** **STAGING ONLY** (`uygidabjpzbcmmgwnrku`)  
**Production Denylist (Strictly Prohibited):** `nyeuhreixmpajemmhhwb`  
**Scope:** Tamil Nadu (`TN`), Kerala (`KL`), Maharashtra (`MH`), and Andhra Pradesh (`AP`) — `124` curated destinations across `67` state districts, `29` geographically ordered itineraries, and `227` verified copyright-safe Wikimedia Commons photographs.

> [!CAUTION]
> **Hard Safety Rules:**
> - **NEVER** run any SQL script, Vite build, or CLI command against Production (`nyeuhreixmpajemmhhwb`).
> - Execute Steps `23` through `31` in exact sequential order (`23 → 24 → 25 → 26 → 27 → 28 → 29 → 30 → 31`), one SQL file per Supabase Staging SQL Editor tab.
> - Steps `01` through `22` must already be committed on Staging (`public.treks` must equal `28` rows before Step `23` begins).
> - Zero Edge Functions (`admin-secure-ops`), Storage buckets, or existing `public.treks` / `bookings` / `users` rows are altered by this release.

---

## 1. Staging SQL Execution Matrix (`23 → 31`, `uygidabjpzbcmmgwnrku` ONLY)

Reference guide: [`ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md`](../../ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md)

| Order | File | Type | Dependencies | Expected Output | Safe to Rerun? | Rollback Procedure |
|---|---|---|---|---|---|---|
| **1** | [`23_TAMIL_NADU_TOURISM_MIGRATION.sql`](../../ANTHARIKSHA_STAGING_SQL/23_TAMIL_NADU_TOURISM_MIGRATION.sql) | `MIGRATION` (`BEGIN..COMMIT`) | Steps `01–22` complete (`destinations`, `planning_requests`, `treks = 28`, `audit_log`, `admin_mfa_satisfied()`, `has_admin_role()`). | Notice `STEP23_MIGRATION_COMMITTED (Tamil Nadu schema extended + 7 tourism tables + planning_requests reuse + 28 treks intact).` | **Yes** (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, `ON CONFLICT (id) DO NOTHING`, `DROP POLICY/TRIGGER IF EXISTS`, `CREATE OR REPLACE`). | Run manual rollback block at lines `638–648` of `23_TAMIL_NADU_TOURISM_MIGRATION.sql` *(only after running state seed rollbacks if seeding was applied)*. |
| **2** | [`24_TAMIL_NADU_VERIFICATION.sql`](../../ANTHARIKSHA_STAGING_SQL/24_TAMIL_NADU_VERIFICATION.sql) | `READ_ONLY` | Step `23` committed. | `5` rows (`SCHEMA_AND_RLS`, `PRIVILEGES`, `FUNCTIONS_AND_TRIGGERS`, `DATA`, `COMPLIANCE`), all returning `PASS` (`treks=28`). | **Yes** (`SELECT` only). | None required. |
| **3** | [`25_TAMIL_NADU_SEED_DATA.sql`](../../ANTHARIKSHA_STAGING_SQL/25_TAMIL_NADU_SEED_DATA.sql) | `SEED` (`BEGIN..COMMIT`) | Steps `23–24` `PASS`. | Upserts `36` TN destinations (`in-tn` anchor already created in Step `23`), verified Wikimedia images, official sources, and `10` itineraries; `treks = 28` guard passes. | **Yes** (`ON CONFLICT (id) DO UPDATE`). | `delete from public.itineraries where state_code = 'TN'; delete from public.destinations where state_code = 'TN' and id <> 'in-tn';` |
| **4** | [`26_KERALA_SEED_DATA.sql`](../../ANTHARIKSHA_STAGING_SQL/26_KERALA_SEED_DATA.sql) | `SEED` (`BEGIN..COMMIT`) | Steps `23–24` `PASS`. | Notice `STEP26_KERALA_SEED_COMMITTED`; upserts `in-kl` + `28` KL destinations, `56` images, and `6` itineraries. | **Yes** (`ON CONFLICT (id) DO NOTHING/UPDATE`). | `delete from public.itineraries where state_code = 'KL'; delete from public.destinations where state_code = 'KL' and id <> 'in-kl';` |
| **5** | [`27_KERALA_VERIFICATION.sql`](../../ANTHARIKSHA_STAGING_SQL/27_KERALA_VERIFICATION.sql) | `READ_ONLY` | Step `26` committed. | `5` rows (`DATA`, `ITINERARIES`, `MEDIA_COMPLIANCE`, `PRICING_GUARD`, `TREKS_SAFETY`), all `PASS` (`kl_destinations=28`, `kl_itineraries=6`, `treks=28`). | **Yes** (`SELECT` only). | None required. |
| **6** | [`28_MAHARASHTRA_SEED_DATA.sql`](../../ANTHARIKSHA_STAGING_SQL/28_MAHARASHTRA_SEED_DATA.sql) | `SEED` (`BEGIN..COMMIT`) | Steps `23–24` `PASS`. | Notice `STEP28_MAHARASHTRA_SEED_COMMITTED: dest=30, imgs=57, itn=7, treks=28`. | **Yes** (`ON CONFLICT (id) DO NOTHING/UPDATE`). | `delete from public.itineraries where state_code = 'MH'; delete from public.destinations where state_code = 'MH' and id <> 'in-mh';` |
| **7** | [`29_MAHARASHTRA_VERIFICATION.sql`](../../ANTHARIKSHA_STAGING_SQL/29_MAHARASHTRA_VERIFICATION.sql) | `READ_ONLY` | Step `28` committed. | `5` rows (`DATA`, `ITINERARIES`, `MEDIA_COMPLIANCE`, `PRICING_GUARD`, `TREKS_SAFETY`), all `PASS` (`mh_destinations=30`, `mh_itineraries=7`, `treks=28`). | **Yes** (`SELECT` only). | None required. |
| **8** | [`30_ANDHRA_PRADESH_SEED_DATA.sql`](../../ANTHARIKSHA_STAGING_SQL/30_ANDHRA_PRADESH_SEED_DATA.sql) | `SEED` (`BEGIN..COMMIT`) | Steps `23–24` `PASS`. | Notice `STEP30_ANDHRA_PRADESH_SEED_COMMITTED: dest=30, imgs=60, itn=6, treks=28`. | **Yes** (`ON CONFLICT (id) DO NOTHING/UPDATE`). | `delete from public.itineraries where state_code = 'AP'; delete from public.destinations where state_code = 'AP' and id <> 'in-ap';` |
| **9** | [`31_ANDHRA_PRADESH_VERIFICATION.sql`](../../ANTHARIKSHA_STAGING_SQL/31_ANDHRA_PRADESH_VERIFICATION.sql) | `READ_ONLY` | Step `30` committed. | `5` rows (`DATA`, `ITINERARIES`, `MEDIA_COMPLIANCE`, `PRICING_GUARD`, `TREKS_SAFETY`), all `PASS` (`ap_destinations=30`, `ap_itineraries=6`, `treks=28`). | **Yes** (`SELECT` only). | None required. |

> [!NOTE]
> Frontend state routes work cleanly with zero downtime **before** Steps `23–31` execute (via verified local static datasets in `src/lib/stateTourism.js`) and upgrade automatically to live merged Supabase CMS rows once Steps `23–31` commit.

---

## 2. Frontend Release Package

### Changed & Added Modules
- **Shared Engine & Wrappers:**
  - [`src/lib/stateTourism.js`](../../src/lib/stateTourism.js) (`STATE_CONFIGS` for `TN`, `KL`, `MH`, `AP`, live Supabase merger, `submitStateEnquiry`)
  - [`src/modules/state_tourism/pages/StateLandingPage.jsx`](../../src/modules/state_tourism/pages/StateLandingPage.jsx)
  - [`src/modules/state_tourism/pages/StateDestinationDetailPage.jsx`](../../src/modules/state_tourism/pages/StateDestinationDetailPage.jsx)
  - [`src/modules/state_tourism/pages/StateItinerariesPage.jsx`](../../src/modules/state_tourism/pages/StateItinerariesPage.jsx)
  - [`src/modules/state_tourism/pages/StateItineraryDetailPage.jsx`](../../src/modules/state_tourism/pages/StateItineraryDetailPage.jsx)
  - [`src/modules/state_tourism/components/StateEnquiryForm.jsx`](../../src/modules/state_tourism/components/StateEnquiryForm.jsx)
  - [`src/modules/state_tourism/components/StateRouteTimeline.jsx`](../../src/modules/state_tourism/components/StateRouteTimeline.jsx)
  - [`src/modules/tamil_nadu/components/TamilNaduImage.jsx`](../../src/modules/tamil_nadu/components/TamilNaduImage.jsx)
- **State Data & Verified Imagery Modules:**
  - Tamil Nadu: `src/data/tamilNaduDestinations.js`, `src/data/tamilNaduImages.js`, `src/data/tamilNaduItineraries.js`
  - Kerala: `src/data/keralaDestinations.js`, `src/data/keralaImages.js`, `src/data/keralaItineraries.js`
  - Maharashtra: `src/data/maharashtraDestinations.js`, `src/data/maharashtraImages.js`, `src/data/maharashtraItineraries.js`
  - Andhra Pradesh: `src/data/andhraPradeshDestinations.js`, `src/data/andhraPradeshImages.js`, `src/data/andhraPradeshItineraries.js`
- **Routing, Navigation & Admin CMS:**
  - [`src/app/AppRouter.jsx`](../../src/app/AppRouter.jsx) (`/tamil-nadu*`, `/kerala*`, `/maharashtra*`, `/andhra-pradesh*`)
  - [`src/modules/design_team/header/navConfig.js`](../../src/modules/design_team/header/navConfig.js), [`src/modules/design_team/footer/MainFooter.jsx`](../../src/modules/design_team/footer/MainFooter.jsx), [`src/modules/destination_discovery/pages/DestinationDiscoveryPage.jsx`](../../src/modules/destination_discovery/pages/DestinationDiscoveryPage.jsx)
  - [`src/admin/Dashboard.jsx`](../../src/admin/Dashboard.jsx), [`src/admin/editors/TamilNaduTourismView.jsx`](../../src/admin/editors/TamilNaduTourismView.jsx), [`src/admin/editors/PlanningRequestsView.jsx`](../../src/admin/editors/PlanningRequestsView.jsx)

### Dependencies, Env & Storage Assumptions
- **New npm dependencies:** None (`package.json` unchanged).
- **New Edge Function secrets:** None (no Edge Function changes in Steps `23–31`).
- **Storage buckets:** None required (`destination_images` stores HTTPS Wikimedia Commons URLs with explicit creator, licence URL, source URL, and attribution line).
- **Environment variables:** Uses existing staging client variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) from `.env.staging` / `.env.staging.local` targeting `uygidabjpzbcmmgwnrku`.

### Exact Pre-Deploy Verification & Staging Build Commands (PowerShell)
```powershell
npm run test:p0
npm run test:iam
npm run scan:secrets
npm run build:staging
```
Then deploy `dist/` exclusively to your **Staging / Preview** target (never `build:production`).

---

## 3. Data Preservation Guarantees
- **`src/data/trekCatalog.js` (`25` entries) & `public.treks` (`28` DB rows):** Strictly untouched. Steps `23`, `25`, `26`, `28`, and `30` abort atomically if `count(*) from public.treks` drops below `28` or changes during execution.
- **Bookings, Users, Reviews & Group Pictures:** Zero updates or deletes against `bookings`, `profiles`, `testimonials`, `trek_group_pictures`, or existing non-state `destinations` rows.
- **Zero Automated Pricing / Booking Exposure:** Every destination and itinerary across all `4` states ships with `pricing_status = 'coming_soon'` and `booking_enabled = false`, enforced by DB checks in Steps `24`, `27`, `29`, and `31`.

---

## 4. Post-Deploy Staging Smoke QA Checklist
After SQL Steps `23–31` and Staging `dist/` release complete, verify in the live Staging UI:
1. **Public State Hubs:** Open `/tamil-nadu`, `/kerala`, `/maharashtra`, and `/andhra-pradesh`; test Category pills, District dropdown, and Difficulty/Access filters (`Easy`, `Moderate`, `Challenging`).
2. **Destination Detail & Navigation Transitions:** Open one destination per state (plus `point-calimere-wildlife-sanctuary` in TN to verify empty-image fallback), click `"Nearby Stops"` links, and verify the enquiry widget updates its prefilled destination automatically.
3. **Ordered Itineraries & Maps:** Open `/tamil-nadu/itineraries`, `/kerala/itineraries`, `/maharashtra/itineraries`, and `/andhra-pradesh/itineraries`; inspect Day-by-Day stop links (`StateRouteTimeline`) and confirm `"View Ordered Route in Google Maps"` opens multi-waypoint directions.
4. **Enquiry Submission:** Submit one test custom enquiry from any state page and verify it appears in `/control-room` → **Planning Requests** with the matching state badge (`Tamil Nadu`, `Kerala`, `Maharashtra`, or `Andhra Pradesh`).
5. **Admin CMS & Treks Count:** Open `/control-room` → **State Tourism (TN, KL, MH & AP)**; filter across `TN | KL | MH | AP` and confirm existing `28` treks under **Treks & Packages** remain completely unchanged.

---

## 5. Rollback Procedure (If Needed on Staging)
1. Revert Staging frontend deployment to the previous build artifact.
2. In Supabase Staging SQL Editor, roll back state data cleanly without touching treks/bookings:
   ```sql
   delete from public.itineraries where state_code in ('TN', 'KL', 'MH', 'AP');
   delete from public.destinations where state_code in ('TN', 'KL', 'MH', 'AP')
     and id not in ('in-tn', 'in-kl', 'in-mh', 'in-ap');
   ```
3. To remove Step `23` schema completely, execute the commented rollback block at the bottom of `23_TAMIL_NADU_TOURISM_MIGRATION.sql` (and optionally remove anchor rows `'in-tn'`, `'in-kl'`, `'in-mh'`, `'in-ap'`).

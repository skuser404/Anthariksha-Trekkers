# 15 — Destination Catalogue & Gokarna / Kudremukh / Kyatanamakki Repair Report

**Project:** Anthariksha Trekkers (`D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`)  
**Staging Supabase Target (Read-Only Verified):** `uygidabjpzbcmmgwnrku` (**Production `nyeuhreixmpajemmhhwb` untouched**)  
**Status:** Frontend repairs & tests completed; optional Staging-only SQL backfill script staged for manual review (not executed).

---

## 1. Root Causes Diagnosed

Read-only inspection of Staging Supabase (`32` published rows returned to anon out of `235` total `public.treks` rows), bundled `trekCatalog.js` (`25` entries) + `seasonalCampaignCatalog.js` (`5` entries), and live browser output revealed four catalogue issues:

1. **Global photo overwrite in `src/lib/treks.js` (`trekOverrideFromRow`):**  
   In Staging `public.treks`, 28 of 32 published rows (including `gokarna`, `kyatanamakki`, `kudremukh`, `netravati`, `bandaje`, `kurinjal`, `gangadikal`, `kodachadri`, `manali`, `dudhsagar`, `meghalaya`, `himalayan-basecamp`) have `image IS NULL` (only `tadiandamol`, `gadaikallu`, `bandaje-ballalarayana-durga`, and `gokarna-beachside-new-year-2027` store non-null `image` values).  
   Because `trekOverrideFromRow(row)` set `image: row.image || '/images/web/ridge-peak-1600.webp'`, `mergeTrekWithOverride()` replaced every static `base.image` with Kudremukh's `ridge-peak-1600.webp` — making `Gokarna Beach Trek`, `Kyatanamakki Hill Trek`, `Netravati`, `Bandaje`, `Kurinjal`, `Gangadikal`, `Dudhsagar`, `Meghalaya`, and `Himalayan Basecamp` display the wrong mountain ridge image.
2. **Broken 1-argument `mergeWithOverride` spread & blank stat labels on `gokarna-beachside-new-year-2027`:**  
   In `src/lib/treks.js`, `mergedSeasonal` previously called `mergeWithOverride({ ...s, ...(dbExtra || {}) })` instead of `mergeTrekWithOverride(s, dbExtra)`. Empty/null DB columns (`altitude`, `best_season`, `from_bangalore`) overwrote verified values on `gokarna-beachside-new-year-2027`, leaving blank stat labels in `TrekModal`; meanwhile missing optional stats (like `Trail` on NY27 or stats on `merthi-gudda` / `gadaikallu`) rendered empty labels in `Stat` / `Meta`, and unguarded `trek.highlights.map(...)` / `trek.itinerary.map(...)` could throw on sparse records.
3. **Cross-region Chikmagalur/Kalasa leakage in `NearbyExplore` (`Gokarna` & non-Chikmagalur treks):**  
   Because `gokarna` and `gokarna-beachside-new-year-2027` (plus `manali`, `meghalaya`, `dudhsagar`, `himalayan-basecamp`, `skandagiri`, etc.) were not in `TREK_NEARBY_MAP`, `getNearbyPlaces(trekId)` in `src/lib/explorePlaces.js` fell back to all 5 Chickmagalur/Kudremukh `EXPLORE_PLACES` (`Horanadu Annapoorneshwari Temple`, `Kalaseshwara Swamy Temple`, `Kalasa Hanging Bridge`, `Samse Tea Estate`, `Somavathi Falls`). Existing tests (`scripts/test_ny27_static_availability.mjs` F4/F5/U-1/U-2) also require `src/lib/explorePlaces.js` and `src/data/trekCatalog.js` to remain unmodified and `gokarna-beachside-new-year-2027` not to set `hideExploreNearby: true`.
4. **Packages & live catalogue visibility gaps:**  
   - `PackagesPage` (`src/modules/design_team/pages/PublicCmsPages.jsx`) sliced both lists with `.slice(0, 8)`, cutting off `Kyatanamakki Hill Trek`, `Gokarna Beach Trek`, `Gokarna Beachside New Year 2027`, `Valikunja`, `Seethabumi`, `Kurinjal`, `Gangadikal`, etc.
   - `useLiveTreks` (`src/lib/treks.js`) fetched `platformClient.repository.list('treks', { limit: 200 })` without `orderBy`, risking truncation of later heap rows (`kudremukh` at idx 30, `gokarna-beachside-new-year-2027` at idx 31) whenever an editor/admin session sees all 235 rows (`32` published + `203` research_import drafts).
   - *Note on New Year 2027 Twin Peaks (`kudremukh-new-year-2027` & `kyatanamakki-new-year-2027`):* In Staging DB, `new-year-2027` has not yet been seeded/published (pending manual owner execution of `ANTHARIKSHA_STAGING_SQL/REMEDIATION/06_NEW_YEAR_CAMPAIGN_FIX.sql`), so `NewYear2027CampaignSection` remains intentionally hidden per existing rule `F5-5` until published by the owner.

---

## 2. Implemented Code & Staging SQL Fixes

### Frontend Application Fixes
- **`src/lib/treks.js`:**
  - Set `image: row.image || DB_EXTRA_DEFAULT_IMAGES[row.id] || null` inside `trekOverrideFromRow(row)` so static `trekCatalog.js` photos (`gokarna.jpg`, `activity-group-trek-1600.webp`, `cliff-mist-1600.webp`, `twin-falls-1600.webp`, `mist-ridge-1600.webp`, `shola-creek-1600.webp`, `manali.jpg`, etc.) are preserved when DB `image` is `null`, while DB-only extras (`dudhsagar`, `meghalaya`, `himalayan-basecamp`, `merthi-gudda`) receive verified local photos in `public/images/` and only unmapped custom DB rows fall back to `ridge-peak-1600.webp`.
  - Updated `useLiveTreks` query to `{ orderBy: 'display_order', ascending: true, limit: 1000 }` so curated/published rows always load first ahead of any draft rows.
  - Fixed `mergedSeasonal` to call `mergeTrekWithOverride(s, dbExtra)`.
- **`src/lib/unifiedCatalog.js`:**  
  Aligned Admin catalogue cover fallback (`extraGeo.fallbackImage`) for `dudhsagar`, `meghalaya`, `himalayan-basecamp`, and `merthi-gudda` while preserving `db?.image` and `base.image`.
- **`src/lib/trekNearbyPlaces.js` (new) & `src/components/NearbyExplore.jsx`:**  
  Left `src/lib/explorePlaces.js` and `src/data/trekCatalog.js` unmodified (preserving `U-1`/`F4-3`). Added region-accurate Explore Nearby resolution:
  - `gokarna`: shows only verified Gokarna Coast & Mahabaleshwara Temple stops (`/images/treks/gokarna.jpg`, `/images/campaigns/gokarna-new-year-2027.webp`).
  - `gokarna-beachside-new-year-2027`: shows only verified Gokarna Beachside Campsite & Murudeshwara Shiva Temple stops (zero Chikmagalur / Kalasa / Horanadu / Samse items).
  - Chikmagalur / Kudremukh / Kalasa treks (`kudremukh`, `kudremukh-new-year-2027`, `kyatanamakki`, `kurinjal`, `netravati`, etc.): retain verified `EXPLORE_PLACES` mappings (`kyatanamakki-new-year-2027` remains hidden via `hideExploreNearby: true`).
  - Out-of-region treks (`manali`, `meghalaya`, `dudhsagar`, `himalayan-basecamp`, `skandagiri`, `kunti-betta`, `coorg`, `wayanad`, `gadaikallu`, etc.): return `[]` rather than displaying Chikmagalur attractions.
- **`src/components/FeaturedTreks.jsx` (`TrekModal`, `Meta`, `Stat`):**  
  `Stat` and `Meta` now return `null` on blank/null values (so missing metadata never shows empty labels), and `highlights` / `itinerary` `.map()` calls are array-guarded against sparse DB records.
- **`src/modules/design_team/pages/PublicCmsPages.jsx` (`PackagesPage`):**  
  Removed the `.slice(0, 8)` cutoff from both `multiDayAndCustom` and `weekendPackages` so **Kudremukh Trek**, **Kyatanamakki Hill Trek**, **Gokarna Beach Trek**, **Gokarna Beachside New Year 2027**, and all published trips display cleanly on `/packages`.

### Preserved Contracts
- Existing Gokarna NY27 tariff (`₹7,000` regular / `₹5,499` via `ATNEWYEAR2027`, server-side coupon validation, `"Hanging Bridge"` and optional Honnavara boat ride disclaimer in campaign copy) kept intact.
- Existing `Kudremukh` (`₹4,499`) & `Kyatanamakki` (`₹3,299`) regular listings and NY27 F4/F5 gating preserved intact.

### Optional Staging-Only SQL Remediation Package (Not Executed)
- **`ANTHARIKSHA_STAGING_SQL/REMEDIATION/08_TREK_IMAGE_BACKFILL_FIX.sql`**  
  Supavisor-safe, single `DO $$` snapshot-backed backfill targeting Staging (`uygidabjpzbcmmgwnrku`) `public.treks` **only where `image IS NULL OR btrim(image) = ''`**, restoring distinct canonical local image paths without overwriting admin-set non-null images (`tadiandamol`, `gadaikallu`, `bandaje-ballalarayana-durga`, `gokarna-beachside-new-year-2027`) or modifying prices/statuses.
- **`ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/08R_TREK_IMAGE_BACKFILL_ROLLBACK.sql`**  
  Snapshot-guarded rollback restoring prior null image values only when rows match `after_row`.

---

## 3. Verification Summary (Observed Browser State)

- **`/packages`:** Renders all 46 cards across both sections after scroll, including `Kudremukh Trek`, `Kyatanamakki Hill Trek`, `Gokarna Beach Trek`, and `Gokarna Beachside New Year 2027`.
- **`/experiences` (all 34 cards) & Detail Modals:**
  - `Gokarna Beach Trek`: `/images/treks/gokarna.jpg` (`₹4,899`), Gokarna Coastal + Mahabaleshwara Temple Explore Nearby only (`0` Horanadu/Kalasa).
  - `Gokarna Beachside New Year 2027`: `/images/campaigns/gokarna-new-year-2027.webp` (`₹7,000`), stats `2 Days / 1 Night`, `Easy`, `Sea Level`, `30 Dec – 1 Jan`, `30 December night from Bangalore`, `0` empty `Trail` cell, Gokarna/Murudeshwara Explore Nearby only (`0` Horanadu/Kalasa).
  - `Kudremukh Trek`: `/images/web/ridge-peak-1600.webp` (`₹4,499`), Somavathi Falls / Samse Tea Estate / Kalasa Hanging Bridge Explore Nearby.
  - `Kyatanamakki Hill Trek`: `/images/web/activity-group-trek-1600.webp` card/hero (`₹3,299`), Horanadu / Kalaseshwara Explore Nearby.
  - `Dudhsagar Falls Trek`: `/images/treks/dudhsagar.jpg`; `Meghalaya Adventure Expedition`: `/images/destinations/meghalaya.jpg`; `Manali Adventure Expedition`: `/images/treks/manali.jpg`.

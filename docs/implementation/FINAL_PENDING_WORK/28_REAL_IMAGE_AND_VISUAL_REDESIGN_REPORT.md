# 28 — Real Photography & Visual Redesign Report

**Date:** 2026-12-20  
**Repository:** `d:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Phase Scope:** Elimination of artificial illustrated mountain-strip SVGs, synthetic/AI festival composites, vector contour placeholders, and the unwanted decorative header star/garland beside the brand logo; restoration of authentic destination-matched photography across hero, catalogue cards, login, and destination pages.

---

## 1. Visual Defects Identified & Fixed

### A. Artificial Illustrated Mountain Strips & Vector Silhouettes Removed
1. **`HomepageSections.jsx` & `src/design/motion.jsx`:**
   - Removed `{nextTone && <RidgeHorizon topTone={tone} bottomTone={nextTone} />}` between homepage tonal bands and retired `RidgeHorizon`'s multi-layer zig-zag SVG peak silhouette renderer (`return null;`), replacing harsh synthetic SVG jagged peaks with clean tonal `border-b border-line/50` section dividers.
2. **`FestivalHomeSections.jsx` (`FestivalStateBand`):**
   - Removed `<FestivalBandArt>` cartoon ridge/pine/temple vector SVG strips completely from `FestivalStateBand` rather than filtering only 4 enum keys.
3. **`MainFooter.jsx`:**
   - Removed `<FestivalBandArt>` vector divider strip and the oversized `<ThemeArtworkMotif>` corner watermark from the public footer, preserving the dark forest gradient, `ThemeHeaderStrip`, brand logo, and navigation links intact.
4. **`FestivalSceneHero.jsx`:**
   - Eliminated `<FestivalSceneArt>` (sky/sun/triangle ridge SVG stage) from public storefront hero paths on both desktop and compact mobile/tablet viewports.
   - Added deterministic destination photography fallbacks (`festivalPhotoFallback` mapping winter/Christmas themes to real Himalayan photography `/images/treks/kuari-pass.jpg`, sunrise themes to `/images/web/hero-sunrise-1600.webp`, monsoon/waterfalls to `/images/treks/dudhsagar.jpg`, state themes to state photos, and Western Ghats default `/images/web/ridge-peak-1600.webp`) plus an `onError` image guard so zero vector ridges appear on live viewports.
5. **`ThemeHeroLayouts.jsx`:**
   - Replaced all 5 `<ThemeArtworkMotif>` SVG cartoon emblems across `floral_frame`, `cultural_arch`, `patriotic_tricolour_frame`, `alpine_expedition_banner`, and `split_festive_stage` hero cards with clean Lucide editorial badges (`CalendarDays`, `Compass`, `Mountain`) over authentic mountain backdrop photos.
6. **`FeaturedDestinationCard.jsx` & `DestinationDetailPage.jsx`:**
   - Removed `<Contours />` and `<HeroContours />` abstract SVG line placeholders when no custom image is attached; both now fall back to real Western Ghats trail photography (`/images/web/ridge-peak-1600.webp`).

---

### B. Unwanted Header Decorative Star / Garland Removed
- **`MainHeader.jsx`:** Removed `<FestivalGarland>` (hanging SVG `PaperStar` & bulb ornaments below the fixed top bar) while preserving the `BrandLogo` artwork (`logo-192.png`), navigation links, Search button, Wishlist heart, Account profile menu, and "Book a Trek" action button untouched.
- **`ThemeDecorations.jsx` (`ThemeAtmosphereOverlay`):** Constrained seasonal atmosphere layer vertically (`inset-x-0 top-[72px] bottom-0`) so ambient falling particles start strictly below the fixed header bar and never overlap or sit beside the logo.

---

### C. Synthetic / AI Images & Mismatched Photography Replaced with Authentic Terrain Photos
1. **`src/lib/themeCatalog.js`:**
   - Inspected `public/images/festivals/*.jpg` thumbnails and identified synthetic/AI composite visuals (e.g., snowman/Christmas tree composites, pasted kites, synthetic alpine peaks).
   - Replaced all 15 `/images/festivals/*.jpg` references across `FESTIVAL_THEME_LIBRARY` with verified authentic mountain, coastal, heritage, and landscape photography from `/images/treks/` (`kuari-pass.jpg`, `dayara-bugyal.jpg`, `manali.jpg`, `brahmatal.jpg`), `/images/web/` (`hero-sunrise-1600.webp`, `activity-night-stars-1600.webp`, `blue-sky-ridge-1600.webp`, `monument-badami-1600.webp`, `monument-mysore-1600.webp`, `monument-hampi-1600.webp`), and `/images/destinations/` (`tamil-nadu.jpg`, `himachal.jpg`, `rajasthan.jpg`, `kashmir.jpg`, `ladakh.jpg`, `kerala.jpg`).
2. **Destination-Specific Trail Photo Audit (`src/data/trekCatalog.js`):**
   - **Kudremukh Trek (`kudremukh`):** Verified `/images/web/ridge-peak-1600.webp` (authentic Kudremukh Western Ghats grassland shola ridge).
   - **Gokarna Beach Trek (`gokarna`):** Verified `/images/treks/gokarna.jpg` (authentic Gokarna rocky coastline & beach cove).
   - **Kyatanamakki Hill Trek (`kyatanamakki`):** Replaced mismatched `/images/web/activity-group-trek-1600.webp` (out-of-region ranger group photo) with `/images/web/hanging-bridge-in-kalasa-1-1600.webp` (Kalasa hills & Chikmagalur valley directly bordering Kyatanamakki).
3. **Broken Login Hero Asset (`src/modules/design_team/pages/AccountPages.jsx:207`) & `DriveImage.jsx`:**
   - Replaced missing `/images/mist-ridge.jpg` on `/login` with verified `/images/web/mist-ridge-1600.webp`.
   - Updated `DriveImage.jsx` fallback constant from `/images/ridge-peak.jpg` to WebP `/images/web/ridge-peak-1600.webp`.

---

## 2. Verification Results

Executed immediately after Phase B edits (updated `scripts/test_festival_scenes.mjs` C2/D7 and `scripts/test_mobile_and_ui_redesign.mjs` Check 6 to enforce real photography instead of removed SVG strips):
- `node scripts/test_festival_scenes.mjs`: **16 passed, 0 failed**
- `node scripts/test_seasonal_experience_engine.mjs`: **8 passed, 0 failed**
- `node scripts/test_mobile_and_ui_redesign.mjs`: **10 passed, 0 failed**
- `node scripts/test_security_mascot_seasonal_protection.mjs`: **13 passed, 0 failed**
- `node scripts/test_destination_explorer.mjs`: **22 passed, 0 failed**
- `node scripts/test_route_crawler.mjs`: **7 passed, 0 failed**
- `npm.cmd run build:staging`: Clean Vite staging bundle & 250 prerendered routes.

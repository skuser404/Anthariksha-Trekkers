# 27 — Navigation, Modal Close & Anti-Reload Fix Report

**Date:** 2026-12-20  
**Repository:** `d:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Phase Scope:** Prevent subtree remount / page reload flash when closing `/experiences/:slug` and `/destinations/:placeId` overlays, preserve background route & scroll/filter state across every entry card and campaign link, and verify button/anchor safety across forms.

---

## 1. Root Causes Identified

1. **`AppRouter.jsx` Subtree Remount on Overlay Close (`routeBoundaryKey`):**
   - `PublicLayout` keyed `<PublicErrorBoundary key={routeBoundaryKey}>` directly on `displayLocation.pathname`. When a visitor opened `/experiences/kudremukh` directly or through any link omitting `state.backgroundLocation`, closing the overlay updated `displayLocation.pathname` from `/experiences/kudremukh` to `/experiences`.
   - Changing `routeBoundaryKey` forced React to unmount and remount `<PublicErrorBoundary>` and `<ExperiencesPage>` (and similarly `/destinations/:placeId` -> `/destinations`), triggering a full page flash, resetting scroll position, and re-running catalogue loaders.
2. **Public Links Omitting `experienceModalLinkState(location)`:**
   - AST static scan of all `.jsx` modules found 4 remaining entry links targeting `/experiences/:slug` without recording `state: { backgroundLocation }`:
     - `src/modules/design_team/pages/HomestaysPage.jsx:299` (`Details` button)
     - `src/modules/themes/ExperienceCampaignBand.jsx:151` (`Manali & Dharamshala` card linking to `/experiences/manali`)
     - `src/modules/design_team/home/NewYear2027CampaignSection.jsx:347` (`Itinerary` button on Kudremukh/Kyatanamakki NY27 cards)
     - `src/modules/design_team/footer/MainFooter.jsx` (`Meghalaya` dropdown entry linking to `/experiences/meghalaya`)
3. **Form Button `type` & Anchor Hygiene Audit:**
   - Ran an automated AST audit across all `<form>` elements in `src/`: zero `<button>` elements inside `<form>` lacked an explicit `type=` attribute.
   - Active mounted components under `src/modules/` and `src/app/` contained zero placeholder `href="#"` anchor links (only unmounted legacy `src/components/Navbar.jsx` and `src/components/Footer.jsx` retained historical hash links).

---

## 2. Changes Implemented

1. **`src/app/AppRouter.jsx`:** Normalized `routeBoundaryKey` so `/experiences/:slug` <-> `/experiences` and `/destinations/:placeId` <-> `/destinations` share stable boundary keys (`/experiences` and `/destinations`), keeping the background page and error boundary stably mounted without full remounts.
2. **`src/modules/design_team/pages/HomestaysPage.jsx`:** Added `useLocation` and `experienceModalLinkState(location)` on `Details` links (`state={modalState}`).
3. **`src/modules/themes/ExperienceCampaignBand.jsx`:** Passed `state={photo.to.startsWith('/experiences/') ? modalState : undefined}` on spotlight cards.
4. **`src/modules/design_team/home/NewYear2027CampaignSection.jsx`:** Passed `state={card.route?.startsWith('/experiences/') ? modalState : undefined}` on `Itinerary` buttons.
5. **`src/modules/design_team/footer/MainFooter.jsx`:** Passed `state={st.to?.startsWith('/experiences/') ? modalState : undefined}` on both mobile and desktop state selector links.
6. **`scripts/test_modal_nav_and_catalogue.mjs`:** Updated Kyatanamakki image check for `/images/web/hanging-bridge-in-kalasa-1-1600.webp` and expanded Test 8 to enforce `routeBoundaryKey` normalization, `experienceModalLinkState` propagation across all four fixed components, and distinct destination photography for Kudremukh, Kyatanamakki, and Gokarna.

---

## 3. Verification Results

- `node scripts/test_modal_nav_and_catalogue.mjs` — **8 passed, 0 failed**
- `node scripts/test_route_crawler.mjs` — **7 passed, 0 failed**
- `node scripts/test_site.mjs` — **24 passed, 0 failed**
- `node scripts/test_phase2_trek_discovery.mjs` — Verified cleanly
- `npm.cmd run build:staging` — Clean build (`dist/`, 250 prerendered routes, sitemap generated)

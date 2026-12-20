# 66 — Homepage Destination Order, Trail Tracker & Login Animation Redesign Report

**Date:** 2026-12-20  
**Repository:** `d:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `e49853bdb2850be11a838feb0159ed73c41ba1f9`)  
**Status:** **IMPLEMENTED, BUILT, TESTED & VISUALLY VERIFIED IN HEADLESS MICROSOFT EDGE** *(no commits, pushes, deploys, or database/auth changes)*

---

## 1. Files Inspected
- [HomePage.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/HomePage.jsx)
- [DestinationExplorerCards.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/DestinationExplorerCards.jsx)
- [HomepageSections.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/HomepageSections.jsx)
- [GokarnaNewYearCampaignBanner.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx)
- [NewYear2027CampaignSection.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/NewYear2027CampaignSection.jsx)
- [TrendingSeasonalTreks.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/TrendingSeasonalTreks.jsx)
- [BrandLogo.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/header/BrandLogo.jsx)
- [LoginMascot.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/auth/LoginMascot.jsx), [mascotState.js](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/auth/mascotState.js), [CustomerAuthPanel.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/auth/CustomerAuthPanel.jsx)
- [AccountPages.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/AccountPages.jsx)
- [seasonalCampaignCatalog.js](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/data/seasonalCampaignCatalog.js), [themeCatalog.js](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/themeCatalog.js)

## 2. Files Modified & Created

**Created:**
- [LoginHeroScene.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/auth/LoginHeroScene.jsx)

**Modified:**
- [HomePage.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/HomePage.jsx)
- [DestinationExplorerCards.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/DestinationExplorerCards.jsx)
- [HomepageSections.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/HomepageSections.jsx)
- [LoginMascot.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/auth/LoginMascot.jsx)
- [AccountPages.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/AccountPages.jsx)
- [test_phase2_trek_discovery.mjs](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_phase2_trek_discovery.mjs)
- [test_destination_explorer.mjs](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_destination_explorer.mjs)

---

## 3. Exact Implementation Details

### Task 1 — Homepage Destination Arrangement (Zero Duplicate Gokarna)
- **Upper section (`HomePage.jsx`):** Promoted `gokarna_ny27` directly below `hero` and **above** `destination_explorer` in both `DEFAULT_HOME_KEYS` and `withSeasonalSpotlightSections(...)` (actively relocating `gokarna_ny27` even if a CMS/theme order placed it lower down).
- **Lower featured strip (`DestinationExplorerCards.jsx`):** Changed `INDIA_DISCOVERY_ORDER` from `['kudremukh', 'kyatanamakki', 'gokarna']` to `['kudremukh', 'kyatanamakki']` and switched the grid to balanced 2-column `md:grid-cols-2`.
- **Duplicate suppression (`HomepageSections.jsx` & `HomePage.jsx`):** Added `excludeGokarna={gokarnaNyVisible}` to `WeekendGetaways` (previously `'gokarna'` appeared as card #4 in the weekend rail!). `TrendingSeasonalTreks` already suppressed Gokarna NY27 via `excludeGokarnaCampaign={gokarnaNyVisible}`.
- **Catalogue & booking preserved:** `src/data/trekCatalog.js` (`TREKS`, 25 core treks) is untouched; `/experiences/gokarna` and `/new-year-gokarna-2027` and all booking/coupon logic remain fully accessible.
- **Verified DOM result:** `gokAboveInd: true`, `cards: ["india-discovery-card-kudremukh", "india-discovery-card-kyatanamakki"]`, `trendingGokPresent: false`, `gokInWeekend: false`, `gokLinkCount: 1`.

### Task 2 — Complete Trail Tracker Redesign (`LoginMascot.jsx`)
- Removed the previous cartoon character SVG (green hat, cartoon face/eyes/mouth, walking stick, magnifying glass) completely.
- Replaced with a **precision anodized field compass & elevation bearing strip**:
  - Circular dark-forest dial (`#0F1F1A`) with 24 engraved azimuth ticks, brass cardinal `N` marker, and split-tone weighted expedition needle.
  - Smooth GPU-only cubic-bezier bearing sweep tracking non-sensitive `emailLength` progress (`idle` → `HDG 352°`, `email` → `HDG 034°`).
  - Minimalist emerald **privacy shutter** (`Lock` icon inside opaque `rgba(15, 31, 26, 0.92)` overlay) engaging smoothly on `password` focus (`Private · SHIELDED`).
  - Honors `prefers-reduced-motion` and hidden-tab visibility. Zero password characters ever enter or log inside the component.

### Task 3 — Redesigned Login / Register Arrival Animation (`LoginHeroScene.jsx` + `AccountPages.jsx`)
- Added a panoramic **upper Western Ghats sunrise arrival scene** (`h-[168px] sm:h-[196px] lg:h-[212px]`) using the **authentic existing photograph** `/images/web/hero-sunrise-1600.webp` (no artificial imagery, no heavy video/WebGL).
- **One-shot entrance choreography (~1.35s, zero distracting infinite loops while typing):**
  - Gentle photograph lens settle (`scale: 1.07 → 1.0`).
  - Subtle dawn horizon glow and single-pass valley mist veil settling softly.
  - Deterministic inline `linear-gradient` forest-night scrim (`rgba(7,19,14,0.88)` → `0.44` → `0.92`) fixing the previous washed-out `BrandLogo` contrast bug. (Caught a Tailwind v3 arbitrary-opacity `/92`, `/62`, `/94`, `/88`, `/82` drop during screenshot QA and replaced with inline CSS styles.)
  - Mode-aware serif arrival headline (`Return to the ridge` / `Begin your next ascent` / `Reset your trail pass` / `Set a new password`) and hairline brass horizon rule directing attention straight into the authentication panel.
- Split layout below the banner on desktop (`#F7F5F0` expedition context rail + crisp white auth panel); clean stacked mobile layout (`scrollW: 390 === innerW: 390`, zero overflow).
- Full `useReducedMotion()` support. Zero delay or changes to Google OAuth, registration, consent checkboxes, PKCE `?code=` exchange, or password reset.

---

## 4. Before-and-After Visual Evidence (Microsoft Edge Headless CDP)

Screenshots saved under `C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/visual_redesign_evidence/`:
- **Before:** [before_home_desktop.png](file:///C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/visual_redesign_evidence/before_home_desktop.png), [before_login_desktop.png](file:///C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/visual_redesign_evidence/before_login_desktop.png), [before_login_mobile.png](file:///C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/visual_redesign_evidence/before_login_mobile.png)
- **After:** [v3_home_upper_gokarna.png](file:///C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/visual_redesign_evidence/v3_home_upper_gokarna.png), [v3_home_lower_kud_kya.png](file:///C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/visual_redesign_evidence/v3_home_lower_kud_kya.png), [v2_login_desktop_idle.png](file:///C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/visual_redesign_evidence/v2_login_desktop_idle.png), [v3_tracker_shielded.png](file:///C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/visual_redesign_evidence/v3_tracker_shielded.png), [v2_login_mobile.png](file:///C:/Users/sk903/.gemini/antigravity/brain/a4471444-18a7-4347-ae33-2756932c5a03/visual_redesign_evidence/v2_login_mobile.png)

---

## 5. Test, Build & Scan Verification

| Check | Result |
| --- | --- |
| Full `scripts/test_*.mjs` suite (`43` scripts) | **`42/43` first pass → fixed `test_destination_explorer.mjs:366` → `43/43` passing (`test_destination_explorer` `22/22`, `test_phase2_trek_discovery` `4/4`, `test_security_mascot_seasonal_protection` `13/13`, `test_trending_gokarna_campaign` `9/9`, `test_ny27_static_availability` `14/14`, `test_seo_sitemap` `16/16`, `test_e2e_platform` `7/7`)** |
| `npm.cmd run build:staging` | **PASS** (`2165` modules, `21.37s`, `217` static SEO pages / `217` sitemap URLs — `index-BQhuuyXS.js`) |
| `npm.cmd run scan:secrets` | **PASS** (`1241` files, `1` `INFO` publishable key, `0` blocking) |
| `git diff --check` | **PASS** (exit `0`) |
| Desktop `1280×960` / `1280×900` overflow | `scrollW <= innerW` (**PASS**) |
| Mobile `390×844` overflow (`/` and `/login`) | `scrollW: 390 === innerW: 390` (**PASS**) |
| Interactive routes (`/register`, `/login?mode=forgot`, `/experiences/gokarna`) | Rendered cleanly (**PASS**) |
| Live Tracker focus states (`email` / `password`) | `email → Tracking · HDG 034°`, `password → Private · SHIELDED` (**PASS**) |

---

## 6. Minor Unrelated Pre-Existing Observations (Not Altered)
1. **Logo prop in `GokarnaNewYearCampaignBanner.jsx:101`:** Uses `light` instead of `tone="light"`, leaving the `"Anthariksha"` wordmark dark over the dark banner card (spotted in `v3_home_upper_gokarna.png`).
2. **Coordinate wrap on `390px` mobile:** In `v2_login_mobile.png`, the eyebrow wraps `E` onto a second line (`75.25°\nE`). Minor cosmetic polish (`whitespace-nowrap` on coordinates) left for next pass.
3. **Production build / live OAuth submit:** Staging build was run; live Google OAuth round-trip / real credential submission was not executed against customer accounts. Sitemap URL count reflects the current pre-existing `destination_discovery` working-tree files (`217` URLs, `test_seo_sitemap` `16/16` passing).

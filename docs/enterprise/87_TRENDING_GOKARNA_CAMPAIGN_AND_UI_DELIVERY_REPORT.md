# Anthariksha Trekkers — Trending Experiences, Gokarna NY 2027 Campaign & Mobile/Liquid Glass Delivery Report

**Document ID:** `87_TRENDING_GOKARNA_CAMPAIGN_AND_UI_DELIVERY_REPORT.md`  
**Owner Scope:** Frontend (`src/` UI/UX, mobile architecture, Liquid Glass styling, catalogue presentation, campaign pages, responsive QA) — backend auth, RLS, Supabase SQL migrations, and Edge Functions remain strictly untouched under Claude ownership.  
**Safety Compliance:** Zero production SQL executed; zero production deployment; zero GitHub push; zero secrets exposed; all 25 static core `TREKS` and 28 existing `public.treks` records preserved intact.

---

## 1. Summary of Completed Work

### Phase 1 & Phase 3 — Trending & Seasonal Experiences (Exact 7 Items)
- Created [src/modules/design_team/home/TrendingSeasonalTreks.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/TrendingSeasonalTreks.jsx) and [src/data/seasonalCampaignCatalog.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/data/seasonalCampaignCatalog.js) integrated cleanly into [HomePage.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/HomePage.jsx), [useLiveTreks](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/treks.js), [useCatalog](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/catalog.js), and [buildUnifiedCatalogue](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/unifiedCatalog.js).
- Renders all seven specified experiences in order with live pricing, availability (`Available`, `Closed`, `Coming Soon`), Explore routes, and booking triggers:
  1. `Kudremukh Peak Trek` (`kudremukh`)
  2. `Kurinjal Peak Trek` (`kurinjal`)
  3. `Gadaikallu Trek` (`gadaikallu`)
  4. `Bandaje Falls & Ballalarayana Durga Fort Trek` (`bandaje-ballalarayana-durga`)
  5. `Valikunja Peak Trek` (`valikunja`)
  6. `Netravati Peak Trek` (`netravati`)
  7. `Gokarna Beachside New Year 2027` (`gokarna-beachside-new-year-2027` — dark coastal NYE framing visually distinct from mountain trek cards)
- Displays dynamic published `promotional_banners` from Supabase CMS (`useCms().promotionalBanners`) with optional `ends_at` expiry badges.

### Phase 2 — Gokarna Beachside New Year 2027 Campaign & Dedicated Route
- Created [GokarnaNewYearCampaignBanner.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx) (shown on homepage & [OffersPage.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/OffersPage.jsx)) and [GokarnaNewYearPage.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/GokarnaNewYearPage.jsx) at canonical route `/new-year-gokarna-2027` (with `/campaigns/gokarna-new-year-2027` redirecting to `/new-year-gokarna-2027` in [AppRouter.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/app/AppRouter.jsx) and configured in [seoRoutes.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/config/seoRoutes.js)).
- **Pricing & Coupon Gate:** Shows regular tariff `₹7,000 / person` and promo code `ATNEWYEAR2027` (`Save ₹1,501` to unlock `₹5,499 / person`). Never displays `₹5,499` as an unconditional pre-applied discount; validates coupons strictly through `validateCouponServer` (`preview_booking_pricing` RPC).
- Fixed a parameter-name mismatch in [BookingModal.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/BookingModal.jsx) (`partySize` instead of `userCount`, `category`, and `res.message || res.error`), and cleared stale coupon quotes whenever traveller count changes.
- Preserves all 11 highlights (marking Honnavara Boat Ride clearly as optional unless admin configuration confirms included), 4 inclusions (`Transport`, `Meals`, `Stay`, `Tour guide`), exclusions, booking conditions, cancellation links, `30 December night from Bangalore` departure reference, contact `9187876375`, and exact Day 0 / Day 1 / Day 2 2D/1N itinerary.

### Phase 4, 5 & 6 — Mobile Homepage, Liquid Glass & Bottom Nav Polish
- Applied consistent Liquid Glass utilities (`.glass-surface`, `.glass-card`, `.glass-header`, `.glass-bottom-nav`, `.glass-pill`) across [AdventureSearchPanel.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/search/AdventureSearchPanel.jsx), [ExperienceCard.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/cards/ExperienceCard.jsx), [OfferCard.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/cards/OfferCard.jsx), [ActivityCard.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/cards/ActivityCard.jsx), [HeritageCard.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/cards/HeritageCard.jsx), [TrekReviews.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/reviews/TrekReviews.jsx), [CustomerAuthModal.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/CustomerAuthModal.jsx), and [BookingModal.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/BookingModal.jsx).
- Added `-webkit-backdrop-filter` fallback coverage and `prefers-reduced-motion: reduce` transition suppression in [src/index.css](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/index.css).
- Fixed mobile bottom nav baseline alignment (`justify-end` across all 5 tabs) in [MobileBottomNav.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/navigation/MobileBottomNav.jsx) and moved the local theme preview bar higher (`bottom-[144px] md:bottom-4`) in [src/lib/theme.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/theme.js) so `"Contact us"` is never occluded on mobile viewports.

### Phase 7, 8 & 10 — Dynamic Admin States, Reviews & Locations
- Created [src/lib/stateAvailability.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/stateAvailability.js) and updated [MainFooter.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/footer/MainFooter.jsx) so desktop dropdown and mobile accordion derive state availability dynamically from `useCatalog()` (`experiences`), `useCms().destinationsById`, and `useCms().sectionsByKey`, displaying `Currently Unavailable` on unconfigured/disabled states while avoiding static imports of `stateTourism.js` (keeping main index chunk at `794.66 kB` vs prior `1,534.97 kB`).
- Added geography category/place mappings for `gadaikallu`, `bandaje-ballalarayana-durga`, and `gokarna-beachside-new-year-2027` in [src/data/trekLocations.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/data/trekLocations.js).

### Step 50 Backend Handoff Integration (`docs/enterprise/87_...` §8 Items 1–7)
- Wired `useLiveCampaign` & `paiseToRupees` ([src/lib/campaigns.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/campaigns.js)) in [GokarnaNewYearPage.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/GokarnaNewYearPage.jsx), [TrendingSeasonalTreks.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/TrendingSeasonalTreks.jsx), [GokarnaNewYearCampaignBanner.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx), and `homepageOnly` flag on [HomePage.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/HomePage.jsx) so promo codes, savings, contact phone, departure note, and homepage visibility come directly from `get_live_campaigns()` (falling back cleanly pre-Step-50).
- Wired `useTripExtras` & `describeTripExtra` ([src/lib/tripExtras.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/tripExtras.js)) into [FeaturedTreks.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/FeaturedTreks.jsx) (`TrekModal`) and [GokarnaNewYearPage.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/GokarnaNewYearPage.jsx) to show admin-configured optional extras cleanly without client-side total mutation.
- Wired `usePublicHomestays`, `homestayBookable`, and `HOMESTAY_PRICE_UNIT_LABELS` ([src/lib/homestays.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/homestays.js)) in [HomestaysPage.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/HomestaysPage.jsx) displaying verified partner homestays and hiding booking buttons with `availability_note` when marked unavailable.
- Wired `useCatalogueStates` ([src/lib/catalogueStates.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/catalogueStates.js)) into [MainFooter.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/footer/MainFooter.jsx) and [src/lib/stateAvailability.js](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/stateAvailability.js) so Step 50 `hidden` / `unavailable` / `enabled` / `auto` state controls govern Footer dropdown & mobile accordion dynamically.
- Wired `BookingModal` `prefilledCoupon` into the coupon input field (`couponInput`) while leaving `couponState.applied` null until the customer clicks `Apply` and `validateCouponServer` confirms it.

---

## 2. Generated Visual Asset Register

| Local Paths (`public/`) | Subject | Provenance | Verification |
| :--- | :--- | :--- | :--- |
| `/images/treks/gadaikallu.webp` (292 KB), `/images/treks/gadaikallu.jpg` (1,031 KB) | Gadaikallu (Jamalabad Fort) monolithic granite cliff & steps | Original AI-generated illustration/visual asset (converted to 1600w WebP via Pillow) — documented honestly as AI-generated, not claimed as a camera photograph of a specific trip | Visually inspected; rendered cleanly in Trending card & verified in `public/` and `dist/` |
| `/images/campaigns/gokarna-new-year-2027.webp` (268 KB), `/images/campaigns/gokarna-new-year-2027.jpg` (969 KB) | Gokarna Beachside New Year 2027 coastal sunset, palms, bonfire & illuminated camps | Original AI-generated campaign artwork (converted to 1600w WebP via Pillow; zero embedded text/logos) | Visually inspected; rendered cleanly in banner, Trending card & campaign page; verified in `public/` and `dist/` |

---

## 3. Build, Test & Browser QA Results

### Production & Staging Builds (`task-7583`, after Step 50 handoff wiring)
- `npm run build:staging` (`vite build --mode staging`): **PASS** (`dist/sitemap.xml` generated `250 URLs`).
- `npm run build:production` (`vite build --mode production`): **PASS** (`dist/assets/index-DFWhLNWg.js` `800.40 kB` / `235.19 kB` gzip).

### Automated Regression Suites (`task-7583`, after final handoff edits; earlier suites from `task-7571`)
| Command | Result | Details |
| :--- | :--- | :--- |
| `node scripts/test_trending_gokarna_campaign.mjs` | **9 passed, 0 failed** | Core-25 preservation, 7 Trending titles, non-unconditional `₹5,499`, `ATNEWYEAR2027` gating, highlights/inclusions/itinerary, dynamic states, `public/` & `dist/` WebP/image audit, Step 50 wiring checks |
| `node scripts/test_mobile_and_ui_redesign.mjs` | **10 passed, 0 failed** | Mobile 3-col grids, bottom nav, Kudremukh 5-section nav, homestays, footer states/policies, SEO `.in`/`.com` |
| `npm run test:catalogue` | **44 passed, 0 failed** | Step 50–54 SQL hygiene, coupon/campaign/homestay/state/extras & lifecycle contracts (1 skipped optional PGlite simulation) |
| `npm run test:site` | **24 passed, 0 failed** | Header/brand accessibility, contact channels, Theme Studio, guidelines, legal policies |
| `npm run test:seo` | **15 passed, 0 failed** | Canonical routing, redirect hygiene (`/campaigns/gokarna-new-year-2027` -> `/new-year-gokarna-2027`), unpublished/Coming Soon exclusions, sitemap XML |
| `npm run test:destinations` | **22 passed, 0 failed** | Explorer placement, state guides, Step 50 state visibility, image licences/attribution |
| `npm run scan:secrets` | **0 blocking findings** | 737 files scanned; 1 INFO publishable/anon key only |
| Additional suites run in `task-7571` (`test_admin_catalogue_and_pricing`, `test:festival`, `test:auth`, `test:reviews`, `test:security`, `test:iam`, `test:p0`) | **All PASS (`0` failed)** | Verified before the final `homepageOnly` & test-file addition |

### Live Browser Responsive & Flow QA (`http://localhost:5173`, real Chromium)
- **Desktop (`1440×900`):** `/` and `/new-year-gokarna-2027` returned `HTTP 200`, `0` console errors, `0` failed network requests, zero horizontal overflow (`scrollWidth <= innerWidth`), all 7 Trending cards & Gokarna NY 2027 banner rendered with verified imagery and `₹7,000 / person` pre-coupon pricing.
- **Tablet & Mobile (`768×1024`, `360×800`, `375×812`, `390×844`, `430×932`):** Zero horizontal overflow across all widths (`352px <= 360px`, `367.2px <= 375px`, `382.4px <= 390px`, `422.4px <= 430px`, `760px <= 768px`). Mobile discovery 9-category layout rendered in a fixed `3×3` grid (`105.06 × 102.35 px` tiles, zero horizontal carousel).
- **Re-verification at `375×812` after final edits:** Confirmed `MobileBottomNav` tabs (`Home`, `Explore`, `Plan`, `Bookings`, `Login`) align on the exact `y = 756..804` baseline (`8px` margin above `812px` edge), floating `"Contact us"` (`y = 682..726`) clears both preview bar (`y = 641.2..659.2`) and bottom nav (`y = 749.2`), and Footer accordion shows 8 active states (including `Himachal Pradesh`) plus 4 `Currently Unavailable` states (`Telangana`, `Rajasthan`, `Meghalaya`, `Sikkim`).

---

## 4. Current Staging & Production Release Status

- Per [89_CONSOLIDATED_RECONCILIATION_REPORT.md](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/enterprise/89_CONSOLIDATED_RECONCILIATION_REPORT.md), **Steps 45, 50, and 52 are now installed on Staging (`uygidabjpzbcmmgwnrku`)**, where Gokarna, Gokarna NY 2027 (`₹7,000` / `ATNEWYEAR2027` -> `₹5,499`), Kudremukh, and Netravati are live and `Gadaikallu` + `Bandaje + Ballalarayana Durga` are `Coming Soon`.
- Remaining owner/approval gates before Production release (untouched per safety rules):
  1. Run Staging verification Step **53** (`53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql`) and approve/run Step **54** as documented in `00_README_EXECUTION_GUIDE.md`.
  2. Owner review & approval of **OI-B1..B4** and **OI-C1..C3** in [89_CONSOLIDATED_RECONCILIATION_REPORT.md](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/enterprise/89_CONSOLIDATED_RECONCILIATION_REPORT.md) (including research-import exclusion/cleanup).
  3. Explicit owner authorization to commit, run Production SQL, and deploy Staging/Production Vercel environments (`https://anthariksha-trekkers.vercel.app/` still serves the earlier deployed build until owner authorizes a deployment).

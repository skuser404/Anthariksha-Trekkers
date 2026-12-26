# 241 — Explore Navigation Rebuild & Technical Completion Report

- **Date:** 2026-12-25
- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Branch / HEAD:** `release/anthariksha-dec-2026` @ `28923aa6d8218eb6f59729a9a0d4c5e5bfb398ac` (all changes remain **uncommitted locally** per owner instruction)
- **Continues from:** [240_FINAL_STAGING_COMPLETION_REPORT.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/240_FINAL_STAGING_COMPLETION_REPORT.md) and [239_MASTER_ADMIN_REVIEW_AND_COMPATIBILITY_REPAIR.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/239_MASTER_ADMIN_REVIEW_AND_COMPATIBILITY_REPAIR.md)
- **Staging Supabase:** `uygidabjpzbcmmgwnrku` (`supabase/.temp/project-ref`; PG `17.12`, snapshot `2026-12-25T08:58:50.823678+00:00`, `164` public tables, `prod_marker_count = 0`)
- **Production Supabase:** `nyeuhreixmpajemmhhwb` (**strictly untouched & read-only**; `39` cols on `public.treks`). Live `https://antharikshatrekkers.com/` still runs `origin/main` (`0aabbc8`), which still mounts `ExperienceModalOverlay`.
- **Project Completion Verdict:** **`FIXED AND LOCALLY VERIFIED` — NOT 100% COMPLETE.** All local Explore navigation rebuild work, previous technical repairs (Reviews, Trip Status, Google Step `100`, LinkedIn, `SupportAndPermitsView`), real headless Edge E2E tests (`8/8`), and the full quality gate (`68/68`) pass locally. Live authenticated Staging testing, owner-executed read-only SQL (`117`/`118`/`81`/`83`/`113AV`), owner configuration (LinkedIn URL confirmation + Google Workspace secrets + encrypted backup tooling), and Edge Function / branch deployment remain pending.

> **Safety Confirmation:** Zero hosted SQL executed, zero `supabase db push`, zero Edge Function deploys, zero commits/pushes, zero Production access or mutations, zero Supabase CLI auth changes, zero ChatGPT Supabase plugin usage, zero fabricated reviews/URLs/credentials/data.

---

## 1. Status Legend (Strictly Enforced)

Only these six statuses are used in this report:
- `FIXED AND LOCALLY VERIFIED`
- `LIVE STAGING VERIFIED`
- `OWNER SQL ACTION REQUIRED`
- `OWNER CONFIGURATION REQUIRED`
- `BLOCKED`
- `NOT VERIFIED`

---

## 2. Root Causes & Repairs Completed

| # | Issue | Root Cause | Resolution | Status |
| --- | --- | --- | --- | --- |
| 1 | **Explore Around & Nearby Explore cards were non-navigable** | `ExploreAround.jsx` and `NearbyExplore.jsx` rendered static `<article>` cards with no route link to verified Western Ghats attraction destination pages in `src/data/demo/geography.demo.js:95–99`. | Added [exploreDestinations.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/exploreDestinations.js) mapping the 5 verified slugs (`horanadu`, `kalaseshwara`, `hanging-bridge`, `samse-tea`, `somavathi-falls`) to real `att-*` IDs. Wired same-tab React Router `<Link to={/destinations/${destId}}>` into [ExploreAround.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/ExploreAround.jsx) and [NearbyExplore.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/NearbyExplore.jsx). Unmapped stops (e.g., Gokarna) stay safe non-linked cards with no fabricated URLs. | `FIXED AND LOCALLY VERIFIED` |
| 2 | **Stay-inclusive card headings on `/homestays` were unlinked** | `HomestaysPage.jsx` linked the `Details` button but left each stay-inclusive experience `<h3>` heading non-clickable. | Wrapped `exp.title` in `<Link to={/experiences/${exp.slug}}>` in [HomestaysPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/HomestaysPage.jsx#L254-L258) for same-tab navigation to the full trek itinerary page. | `FIXED AND LOCALLY VERIFIED` |
| 3 | **Baseline guard conflict on `src/lib/explorePlaces.js`** | `test_modal_nav_and_catalogue.mjs:245` and `test_ny27_static_availability.mjs:271` enforce `git diff --quiet HEAD -- src/lib/explorePlaces.js`. | Restored `src/lib/explorePlaces.js` verbatim to `HEAD` (`exit 0`) and isolated the destination ID mapping in [exploreDestinations.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/exploreDestinations.js). | `FIXED AND LOCALLY VERIFIED` |
| 4 | **Explore modal overlays & dead `/explore?category=` links** | Live `origin/main` (`0aabbc8`) still mounts `ExperienceModalOverlay`. On `release/anthariksha-dec-2026`, it is unmounted, and 7 ignored `/explore?category=` links in `themeCatalog.js` & `ThemeHeroLayouts.jsx` were replaced in Report `240`. | Verified **27** Explore surfaces in [test_master_repair_suite.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_master_repair_suite.mjs) — zero Explore modals, zero `window.open()`, zero `<Link target="_blank">`, zero `/explore?category=`. | `FIXED AND LOCALLY VERIFIED` |
| 5 | **Headless Edge E2E test defects caught & repaired** | (a) `Desktop 1` initially matched `HomeHero` copy instead of active `FestivalSceneHero` CTA, flagged the dated Christmas `homepage-announcement-popup` (`AnnouncementBanner.jsx:350`) as an Explore modal, and compared raw CDP tab count including transient internal Edge targets; (b) `Desktop 3` clicked `[data-explore-cta="international"]` before React finished mounting after `history.back()` and redeclared top-level `const el` in CDP's shared eval scope. | Updated [test_explore_navigation_e2e.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_explore_navigation_e2e.mjs) to match real hero Explore links, explicitly exclude only known global overlays (`homepage-announcement-popup`, cookie, campaign), filter internal `edge://`/`chrome://` pages with ID-diff `assertNoNewTabs()`, wrap eval blocks in IIFEs, and `waitFor` `[data-explore-cta="international"]`. Result: **8/8 PASS**. | `FIXED AND LOCALLY VERIFIED` |
| 6 | **Approved reviews not public (`Approve: done · approved but NOT public`)** *(from 239/240)* | DPDP default `permission_granted = false`, `canPublish` vs `canModerate` gating bug, swallowed `reviewsError` in `cms.js`, missing fallback avg rating on `TrekReviews.jsx`, and unclear guest consent wording on `ReviewPage.jsx`. | Fixed across `ReviewPage.jsx`, `ReviewModerationView.jsx`, `cms.js`, `Testimonials.jsx`, and `TrekReviews.jsx` without bypassing consent or RLS. Staging snapshot has `testimonials = 1` (`pending = 1`, `approved = 0`). | `FIXED AND LOCALLY VERIFIED` / `OWNER SQL ACTION REQUIRED` (`117`) |
| 7 | **Signed-in `/review` dropped `booking_id`** *(from 240)* | `fetchMyReviewEligibility()` returns an array; `ReviewPage.jsx` read `elig?.eligible` (`undefined`). | Fixed in [ReviewPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/reviews/ReviewPage.jsx). Verified by `test_master_repair_suite.mjs`. | `FIXED AND LOCALLY VERIFIED` |
| 8 | **`Could not load trips: column treks.district does not exist`** *(from 239/240)* | Production `public.treks` has `39` cols (lacks `district`, `state`, `country`, `availability_status`, `bookable`); Staging has `69`. | 3-tier schema-adaptive loader (`full` → `no_district` → `baseline`) in [TripStatusView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/TripStatusView.jsx). | `FIXED AND LOCALLY VERIFIED` |
| 9 | **`SupportAndPermitsView` stale closure** *(from 240)* | `loadData()` read stale `migrationMissing` state inside `useCallback`. | Replaced with local `let missingMsg = ''` and updated label to `Step 113A` in [SupportAndPermitsView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/SupportAndPermitsView.jsx). | `FIXED AND LOCALLY VERIFIED` |
| 10 | **Google Workspace Step `100` & Deno strict typing** *(from 239/240)* | Client ID/domain validation gaps, missing live token/scope check, and uncoerced `unknown` error at `operationsOps.ts:1185`. | Hardened `googleIntegrations.js`, `operationsOps.ts`, and `GoogleIntegrationsPanel.jsx`. Stays disabled until Edge secrets are set. | `FIXED AND LOCALLY VERIFIED` / `OWNER CONFIGURATION REQUIRED` |
| 11 | **LinkedIn validation & Footer/Mobile parity** *(from 239/240)* | Bare `linkedin.com/` roots passed; `Footer.jsx` kept `STATIC_LINKS`; mobile drawer skipped extra active links. | Strict path validation in `socialLinks.js`, unified `useSocialLinks()` in `Footer.jsx` & `MainHeader.jsx`, admin hints in `Dashboard.jsx` & `SocialLinksEditor.jsx`. | `FIXED AND LOCALLY VERIFIED` / `OWNER CONFIGURATION REQUIRED` |

---

## 3. Complete File Inventory (All Local, Uncommitted)

### Modified Tracked Files (20)
- **Explore Navigation Rebuild (this pass — 3 files):**
  - [ExploreAround.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/ExploreAround.jsx) — Same-tab `<Link to={/destinations/${destId}}>` cards with `"View destination"`.
  - [NearbyExplore.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/NearbyExplore.jsx) — Same-tab `<Link>` for verified `destinationId` stops; unmapped stops remain safe non-linked cards.
  - [HomestaysPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/HomestaysPage.jsx) — Same-tab `<Link to={/experiences/${exp.slug}}>` on stay-inclusive experience headings.
- **Carried forward from Reports `239` & `240` (17 files):**
  - [Dashboard.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/Dashboard.jsx)
  - [ReviewModerationView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/ReviewModerationView.jsx)
  - [SocialLinksEditor.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/SocialLinksEditor.jsx)
  - [GoogleIntegrationsPanel.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/GoogleIntegrationsPanel.jsx)
  - [SupportAndPermitsView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/SupportAndPermitsView.jsx)
  - [TripStatusView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/TripStatusView.jsx)
  - [Footer.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/Footer.jsx)
  - [Testimonials.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/Testimonials.jsx)
  - [TrekReviews.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/reviews/TrekReviews.jsx)
  - [cms.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/cms.js)
  - [googleIntegrations.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/googleIntegrations.js)
  - [socialLinks.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/socialLinks.js)
  - [themeCatalog.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/themeCatalog.js)
  - [MainHeader.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/header/MainHeader.jsx)
  - [ReviewPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/reviews/ReviewPage.jsx)
  - [ThemeHeroLayouts.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/themes/ThemeHeroLayouts.jsx)
  - [operationsOps.ts](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/supabase/functions/admin-secure-ops/operationsOps.ts)

### New Files Created Across `239` / `240` / `241` (Uncommitted)
- [exploreDestinations.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/exploreDestinations.js)
- [test_explore_navigation_e2e.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_explore_navigation_e2e.mjs)
- [test_master_repair_suite.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_master_repair_suite.mjs)
- [117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql)
- [118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql)
- [00_OWNER_SQL_EXECUTION_CHECKLIST.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/00_OWNER_SQL_EXECUTION_CHECKLIST.md)
- [239_MASTER_ADMIN_REVIEW_AND_COMPATIBILITY_REPAIR.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/239_MASTER_ADMIN_REVIEW_AND_COMPATIBILITY_REPAIR.md)
- [240_FINAL_STAGING_COMPLETION_REPORT.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/240_FINAL_STAGING_COMPLETION_REPORT.md)
- [241_EXPLORE_NAVIGATION_AND_TECHNICAL_COMPLETION.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/241_EXPLORE_NAVIGATION_AND_TECHNICAL_COMPLETION.md) (this file)

*(Pre-existing untracked files — `113A`, `113AV`, `113AR`, `docs/implementation/160–165`, `169–170`, `docs/implementation/evidence/` — preserved untouched. `src/lib/explorePlaces.js` matches `HEAD` cleanly.)*

---

## 4. Explore Navigation Audit & Route Mapping

- **Active modal mounts:** `0` in `AppRouter.jsx` and `App.jsx`.
- **Why legacy modal files remain on disk:** `ExperienceModalOverlay.jsx` and `FeaturedTreks.jsx` (`TrekModal`) are imported by **zero** active files in `src/` (only `ExperienceModalOverlay.jsx:4` imports `TrekModal` from `FeaturedTreks.jsx`). They remain on disk strictly because existing regression scripts reference them (`test_kyatanamakki_ny27_static.mjs`, `test_modal_nav_and_catalogue.mjs`, `test_ny27_static_availability.mjs`, `test_phase2_trek_discovery.mjs`, `test_mobile_and_ui_redesign.mjs`, `test_reviews_routes_transport.mjs`, `test_seo_sprint_a.mjs`, `test_site.mjs`, `test_security_mascot_seasonal_protection.mjs`, `test_trending_gokarna_campaign.mjs`).
- **All 27 verified Explore surfaces (`test_master_repair_suite.mjs`):**
  `HomeHero`, `DestinationExplorerCards`, `TrendingSeasonalTreks`, `MobileHomeDiscovery`, `FeaturedDestinationCard`, `ExperienceCard`, `ActivityCard`, `HeritageCard`, `OfferCard`, `ExplorePage`, `HomestaysPage`, `OffersPage`, `PublicCmsPages`, `MobileBottomNav`, `DestinationCard`, `RegionCard`, `CountryCard`, `DestinationExplorerPage`, `DestinationDiscoveryPage`, `DestinationDetailPage`, `ThemeHeroLayouts`, `ExperienceCampaignBand`, `FestivalHomeSections`, `ExploreAround`, `NearbyExplore`, `ChristmasHomepageAccent`, `themeCatalog.js` — **0** Explore modals, **0** `window.open()`, **0** `<Link target="_blank">`, **0** dead `/explore?category=` links.
- **Route mapping summary:**
  - Explore Treks / Hero Explore CTAs → `/experiences` or `/search?...` (same tab)
  - Explore India / International → `/destinations?view=india` / `/destinations?view=international` (same tab)
  - Trek / Experience cards (incl. `TrendingSeasonalTreks`, `HomestaysPage` titles) → `/experiences/:slug` (same tab)
  - Verified `ExploreAround` / `NearbyExplore` attractions → `/destinations/att-*` (same tab)
  - Camping / Stay themed CTAs → `/search?cat=activities&activity=camping`, `/homestays`, `/experiences?filter=trekking`, `/search?cat=sightseeing`, `/search?cat=activities` (same tab)
- **Legitimate overlays & external links intentionally preserved:** Booking modal (`BookingModal`), customer auth (`CustomerAuthPanel`), cookie consent, campaign offer banner, dated Christmas announcement popup (`AnnouncementBanner.jsx:350`), right alerts drawer (`AnnouncementBanner.jsx:470`), image lightbox (`ImageLightbox.jsx`), legal policy links inside auth/booking forms (to prevent losing typed input), signed PDF downloads (`MyBookingsPage.jsx`), social/WhatsApp links, and external `https://` promotional banners (`rel="noopener noreferrer"`).

---

## 5. `TrekItineraryPage.jsx` Dedicated Page Section Audit (`/experiences/:slug`)

Verified directly against [TrekItineraryPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/TrekItineraryPage.jsx):

| Section Requirement | Implementation Reference | Verification Status |
| --- | --- | --- |
| Name & Hero Image | `<h1>` + `<header> <img>` (`data-testid="trek-itinerary-page"`) | `FIXED AND LOCALLY VERIFIED` (Headless Edge `Desktop 2`) |
| Destination, Location & Breadcrumb | Hero badges & breadcrumb bar | `FIXED AND LOCALLY VERIFIED` |
| Description / Overview | `#itinerary-overview` (L421) | `FIXED AND LOCALLY VERIFIED` (`Desktop 2`) |
| Difficulty, Duration, Distance | Hero stat chips + overview metadata (plus Altitude, Season, From Bangalore) | `FIXED AND LOCALLY VERIFIED` (`Desktop 2`) |
| Starting Price & Transport Variants | `#itinerary-pricing` (L787), `data-testid="itinerary-active-price"`, `data-testid="itinerary-package-selector"` (L815) | `FIXED AND LOCALLY VERIFIED` (`Desktop 2`) |
| Available Dates | Departure/batch picker inside pricing card (real DB data only) | `FIXED AND LOCALLY VERIFIED` |
| Day-Wise Itinerary & Advisory | `#itinerary-plan` (L510), `trek-itinerary-status-badge` (L530), `trek-itinerary-advisory` (L537) | `FIXED AND LOCALLY VERIFIED` (`Desktop 2`) |
| Inclusions, Exclusions & Extras | `#itinerary-inclusions` (L591; lines 178–179, 599–624) | `FIXED AND LOCALLY VERIFIED` (`Desktop 2`) |
| Preparation Guidance | `#itinerary-pickup` (L647, `pickupPoints`), `#itinerary-carry` (L670, `thingsToCarry`), `requirements` (L184, L690) | `FIXED AND LOCALLY VERIFIED` |
| Safety Info & Cancellation Policy | `<TrekGuidelines />` (L704) + Cancellation & Refund Policy section (L707–729) | `FIXED AND LOCALLY VERIFIED` (`Desktop 2`) |
| Gallery & Lightbox | `#itinerary-gallery` (L474) + `<ImageLightbox />` (L1003) | `FIXED AND LOCALLY VERIFIED` |
| Reviews & Group Pictures | `#itinerary-reviews` (L765, `<TrekReviews />`) + `<GroupPicturesGallery />` (L769) | `FIXED AND LOCALLY VERIFIED` (`Desktop 2`) |
| FAQs | `#itinerary-faqs` (L739, rendered when `faqs.length > 0`) | `FIXED AND LOCALLY VERIFIED` |
| Enquiry & Booking CTA | Hero WhatsApp enquiry (L362) & `Book Now` (L372) + sidebar CTA (`itinerary-book-disabled` / `Book Now`, L969–976) | `FIXED AND LOCALLY VERIFIED` (`Desktop 2`) |

---

## 6. Verification & Build Results (2026-12-25)

| Verification Command | Result | Notes |
| --- | --- | --- |
| `node scripts/test_explore_navigation_e2e.mjs` | **8 passed, 0 failed** (`exit 0`) | Real headless Edge CDP against local `dist/` (`127.0.0.1`). Covers `Desktop 1–6` (`1440×900`, hero Explore, Kudremukh full page + Back/Forward + reload, India/International cards + Back, Kyatanamakki card, `/explore` → `/destinations/att-horanadu-temple`, direct `/destinations/in-ka` / `/search?cat=activities&activity=camping` / `/homestays`), `Mobile (390×844)` (`0px` horizontal overflow, bottom nav + discovery tiles), and zero uncaught page / unexpected console errors. |
| `npm.cmd run quality:gate` | **`total=68 pass=68 fail=0 skip=0`** (`exit 0`) | Includes `test_explore_navigation_e2e.mjs` (`21002 ms`), `test_master_repair_suite.mjs` (9/9), `test_modal_nav_and_catalogue.mjs`, `test_ny27_static_availability.mjs`, `scan:secrets`, `check_rpc_contracts`, `audit_platform_health`, and all SEO/security/review/booking suites. Note: `validate:sql` exited `0` (deep SQL parsing skipped locally because `@libpg-query/parser` is not installed). |
| `npm.cmd run build:staging` *(same `src/` tree)* | **PASS** (`22.50s`) | `217` prerendered pages, `217` sitemap URLs, `2180` modules. |
| `npm.cmd run scan:secrets` *(same `src/` tree)* | **PASS** | `1,758` files scanned, `0` blocking findings (`1` `INFO` publishable anon key). Also re-passed inside `quality:gate`. |
| `git diff --quiet HEAD -- src/lib/explorePlaces.js` | **exit 0** | Unmodified vs `HEAD` (satisfies NY27 baseline guard). |
| `git diff --check` | **exit 0** | Zero whitespace errors (only LF→CRLF warnings on 5 files). |

*(All tests above are local against `dist/` and mocks/PGlite — they do **not** constitute live authenticated Staging E2E.)*

---

## 7. Admin Control Centre Audit (All 30 Requested Areas)

`test_master_repair_suite.mjs` programmatically verifies every `NAV_GROUPS` item in [Dashboard.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/Dashboard.jsx) resolves to a mounted `VIEWS` component. Snapshot (`2026-12-25T08:58:50Z`): `81` of `84` admin-queried tables present; remaining `3` (`expense_categories`, `trek_expenses`, `departure_permit_checks`) belong to `113A` (owner-reported PASS `7/7` via `113AV`).

| # | Requested Area | Admin ID / Module | DB Dependency / Notes | Status |
| --- | --- | --- | --- | --- |
| 1 | Dashboard & executive KPIs | `overview` (`Dashboard.jsx`) | `admin_dashboard_summary`, `113A` KPIs, `116` health snapshot | `OWNER SQL ACTION REQUIRED` (`113AV`/`116V`) |
| 2 | Trek Management | `treks` (`TrekManagementView.jsx`) | `treks` (`69` cols present) | `FIXED AND LOCALLY VERIFIED` |
| 3 | Trip Status | `trip_status` (`TripStatusView.jsx`) | 3-tier fallback (`full` → `no_district` → `39`-col baseline) | `FIXED AND LOCALLY VERIFIED` |
| 4 | Pricing & availability | `prices` (`PriceEditor.jsx`) | `trek_pricing`, Step `43`/`111` RPCs | `OWNER SQL ACTION REQUIRED` (`118`) |
| 5 | Pricing history | `prices` (`PriceEditor.jsx`) | `trek_pricing_history` (`43`) | `OWNER SQL ACTION REQUIRED` (`118`) |
| 6 | Trip extras | `trek_extras` (`TrekExtrasView.jsx`) | `trek_add_ons` (present) | `OWNER SQL ACTION REQUIRED` (`118`) |
| 7 | States & regions | `states` (`StateManagerView.jsx`) | `catalogue_states` (present) | `OWNER SQL ACTION REQUIRED` (`118`) |
| 8 | Coupons | `coupons` (`CouponManagerView.jsx`) | `coupons` (`3` rows), server-only RPCs (`50`/`82`) | `OWNER SQL ACTION REQUIRED` (`83`/`118`) |
| 9 | Coupon rules & redemptions | `coupons` / `finance` | `coupon_redemptions`, `coupon_validation_events` | `OWNER SQL ACTION REQUIRED` (`83`/`118`) |
| 10 | Seasonal campaigns | `campaigns` (`CampaignManagerView.jsx`) | `seasonal_campaigns`, `campaign_treks` (`50`/`90`) | `OWNER SQL ACTION REQUIRED` (`118`) |
| 11 | Homestays | `homestays` (`HomestayManagerView.jsx`) | `homestays` (present) | `OWNER SQL ACTION REQUIRED` (`118`) |
| 12 | Review moderation | `reviews` (`ReviewModerationView.jsx`) | `testimonials` (`1` pending), private `review-photos` | `FIXED AND LOCALLY VERIFIED` / `OWNER SQL ACTION REQUIRED` (`117`) |
| 13 | Social Media Links | `social` (`SocialLinksEditor.jsx`) | `social_links` (present; confirm LinkedIn URL) | `FIXED AND LOCALLY VERIFIED` / `OWNER CONFIGURATION REQUIRED` |
| 14 | Google Workspace integrations | `group_updates` (`GoogleIntegrationsPanel.jsx`) | `google_integration_configs` (present), Edge secrets | `OWNER CONFIGURATION REQUIRED` |
| 15 | Reports & exports | `ops_reports` (`OperationsReportsView.jsx`) | Step `76` RPCs | `OWNER SQL ACTION REQUIRED` (`118`) |
| 16 | Trek Lead Operations | `trek_leads` (`TrekLeadManagementView.jsx`) | Step `99` tables/RPCs | `OWNER SQL ACTION REQUIRED` (`118`) |
| 17 | Participant sheets | `trek_leads` (`TrekLeadParticipantSheetPanel.jsx`) | `trek_lead_plans*` | `OWNER SQL ACTION REQUIRED` (`118`) |
| 18 | Attendance | `trek_leads` (`TrekLeadParticipantSheetPanel.jsx`) | `trek_lead_attendance_logs` | `OWNER SQL ACTION REQUIRED` (`118`) |
| 19 | Evidence photos | `trek_leads` (`TrekLeadParticipantSheetPanel.jsx`) | Private `ops-evidence` (`public=false`, `5 MB`) | `OWNER SQL ACTION REQUIRED` (`118`) |
| 20 | Group email | `group_updates` (`GroupUpdatesView.jsx`) | Campaign/email tables present; SMTP/OAuth secrets needed | `OWNER CONFIGURATION REQUIRED` |
| 21 | Booking operations | `ticketing` / `bookings` | `bookings`, `invoices`, `refunds`, `cancellations` | `NOT VERIFIED` (live E2E after `118`) |
| 22 | Enquiries | `bookings` / `planning` | `booking_enquiries`, `planning_requests` | `NOT VERIFIED` (live E2E pending) |
| 23 | Customer management | `customers` (`BusinessFinanceView.jsx`) | `profiles`, Step `80` boundary | `OWNER SQL ACTION REQUIRED` (`81`) |
| 24 | Announcements | `announcements` (`AnnouncementManager.jsx`) | `announcements` (`0` rows in snapshot) | `NOT VERIFIED` (live E2E pending) |
| 25 | Theme & homepage content | `themes`, `page_builder`, `website_cms` | `visual_pages`, `homepage_sections`, `promotional_banners` | `FIXED AND LOCALLY VERIFIED` (Explore links) |
| 26 | Media & gallery management | `media_library`, `gallery`, `group_pictures`, `images` | Public & private (`group-pictures`) buckets | `NOT VERIFIED` (live E2E pending) |
| 27 | Admin users, roles & permissions | `iam`, `roles` | `admin_role_assignments`, `admin_sessions`, MFA | `NOT VERIFIED` (live MFA/IAM E2E pending) |
| 28 | Audit logs | `roles` (`SecurityOperationsView.jsx`) | `audit_log`, Step `80` `audit_log_perm_select` | `OWNER SQL ACTION REQUIRED` (`81`) |
| 29 | Backup & recovery | `backup` (`CloudAndBackupView.jsx`) | Encrypted external `pg_dump` + `7-Zip` pending | `OWNER CONFIGURATION REQUIRED` |
| 30 | Security settings | `security`, `privacy`, `terms` | Security/privacy/consent tables present | `NOT VERIFIED` (live E2E pending) |

---

## 8. Database Dependencies & Owner Actions Required

1. **Ordered Staging SQL Package (`uygidabjpzbcmmgwnrku` ONLY):** Follow [00_OWNER_SQL_EXECUTION_CHECKLIST.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/00_OWNER_SQL_EXECUTION_CHECKLIST.md) — run **read-only** scripts first, one at a time:
   - [117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql)
   - [118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql)
   - `81`, `83`, `113AV` (read-only verifications).
   - Do **not** rerun `113` (superseded by `113A`), and do **not** run optional data repairs (`54`, `64`, `94`) without separate review & approval.
2. **Owner Configuration (`OWNER CONFIGURATION REQUIRED`):**
   - Confirm the live LinkedIn URL row in Staging `public.social_links`.
   - If enabling Google Workspace (`Step 100`), configure server-only Edge secrets (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`) and run **Verify Server Secrets** + **Test Token & Scopes**.
   - Install `pg_dump` + `7-Zip` to produce an encrypted Staging logical backup.
3. **Deployment & Live Staging Acceptance (`NOT VERIFIED`):**
   - Approve commit/push of `release/anthariksha-dec-2026` and deploy `admin-secure-ops` to Staging.
   - Run live authenticated Staging E2E across `/`, `/explore`, `/experiences/:slug`, `/destinations/att-horanadu-temple`, `/homestays`, `/review`, `/my-bookings`, and Admin Control Centre.

---

## 9. Readiness Summary

- **Staging:** `FIXED AND LOCALLY VERIFIED` (code & tests complete locally: `8/8` real browser Explore E2E, `68/68` quality gate, `217` prerendered pages). Awaiting owner read-only SQL outputs, configuration, approved deploy, and live authenticated E2E before moving to `LIVE STAGING VERIFIED`.
- **Production (`nyeuhreixmpajemmhhwb`):** **`BLOCKED`** — strictly untouched and read-only. Live site (`origin/main` @ `0aabbc8`) still mounts `ExperienceModalOverlay` and lacks Step `43` `treks` columns and all `release/anthariksha-dec-2026` updates.

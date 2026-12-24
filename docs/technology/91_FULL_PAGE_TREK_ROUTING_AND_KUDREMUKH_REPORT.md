# 91 — Full-Page Trek Routing & Kudremukh Acceptance Report

**Date:** 2026-12-24  
**Canonical Route Convention:** `/experiences/:slug` (e.g., `/experiences/kudremukh`)  
**Decision:** Kept `/experiences/:slug` as the single canonical route. No competing `/treks/:slug` routes were created (`scripts/test_seo_sitemap.mjs:376` and `scripts/test_site.mjs:100` enforce `/treks/kudremukh` returns 404).

## 1. Why the Live Site Still Shows a Popup

- Live Production (`https://antharikshatrekkers.com/`) is currently deployed from `main` (`0aabbc8`), which still runs the older modal-overlay implementation.
- On **`release/anthariksha-dec-2026`**, `src/app/AppRouter.jsx:188` mounts `<TrekItineraryPage />` directly at `/experiences/:slug` with **zero** `ExperienceModalOverlay` or popup rendering.

## 2. Changes Verified & Applied in This Pass (`TrekItineraryPage.jsx`)

- **Hero unconfigured-option CTA fix:** Previously, selecting an unconfigured option (e.g., `Without Transport` before owner sets a fare) rendered only a disabled button in the hero. Added an active **`Enquire on WhatsApp`** (or `/contact#plan` fallback when WhatsApp is unset) CTA alongside the disabled price-not-configured notice while keeping `data-testid="itinerary-book-disabled"` intact.
- **Sticky jump-bar & sidebar fix:** Replaced hardcoded `sticky top-[68px] lg:top-[76px]` and `lg:top-[136px]` with dynamic header height variables (`--ann-h` + `--anth-header-h`) paired with the sitewide `overflow-x: clip` fix in `src/index.css:33`.
- **Key-facts grid zoom improvement:** Changed `lg:grid-cols-6` → `xl:grid-cols-6` so the 6 stat cards breathe comfortably at `1024px–1279px` (e.g., 125% zoom on 1280px laptop).
- **Modal-free navigation audit:** Verified `ExperienceCard.jsx`, `FeaturedTreks.jsx:60`, `SearchPage.jsx`, `DestinationDetailPage.jsx`, `DestinationExplorerCards.jsx`, `HomestaysPage.jsx`, `PublicCmsPages.jsx` (`PricingPage`), and `NewYear2027CampaignSection.jsx` all link directly to `/experiences/:slug`.

## 3. Section Checklist on `TrekItineraryPage.jsx`

- Hero banner with trek name, location, difficulty badge, availability status, and CTAs — **Verified**
- Breadcrumb navigation (`Home / Experiences / <Trek>`) — **Verified**
- Photo gallery with fullscreen lightbox — **Verified**
- Main overview description & highlights — **Verified**
- Key facts strip (Duration, Difficulty, Altitude, Distance, Best Season, From Bangalore — hidden when empty) — **Verified**
- Complete day-wise itinerary timeline (or honest enquiry notice when unverified) — **Verified**
- Verified package pricing + `With Transport` / `Without Transport` selector (never invents missing fares) — **Verified**
- Inclusions, exclusions & optional extras — **Verified**
- Pickup points — **Verified**
- Things to carry — **Verified**
- Requirements, permits & `TrekGuidelines` (safety / do's & don'ts) — **Verified**
- Cancellation & refund policy links — **Verified**
- FAQs accordion — **Verified**
- Genuine consented customer reviews (`TrekReviews`) & group pictures — **Verified**
- Nearby/related places (`NearbyExplore`) — **Verified**
- Mobile-friendly layout (`0px` overflow at `375x812` across all 25 treks) — **Verified**

## 4. Verification Results (`e2e_78_full.mjs` + `e2e_zoom_and_nav.mjs`, Headless Chrome on `dist/`, Offline)

| Test Case | Status | Result |
|---|---|---|
| Catalogue (`/experiences`) → click Kudremukh | **LOCALLY TESTED — PASS** | Navigated to `/experiences/kudremukh`, `0` `[role="dialog"]` elements, H1 = `Kudremukh Trek` |
| Search (`/search?q=kudremukh`) → click Kudremukh | **LOCALLY TESTED — PASS** | Navigated to `/experiences/kudremukh`, `0` dialogs |
| Destination Guide (`/destinations/dst-kudremukh`) → click Kudremukh | **LOCALLY TESTED — PASS** | Navigated to `/experiences/kudremukh`, `0` dialogs |
| Browser Back & Forward | **LOCALLY TESTED — PASS** | `/experiences` ↔ `/experiences/kudremukh` |
| Kudremukh `Without Transport` unconfigured Hero CTA | **LOCALLY TESTED — PASS** | Active WhatsApp / Contact CTA rendered |
| All 25 static trek routes (direct load, refresh, H1, canonical, `With`/`Without` toggle, `375px` mobile overflow, no unverified claims) | **LOCALLY TESTED — PASS** | **`25/25` PASS**, `0` mobile overflow, `0` page errors, `0` unverified claim hits |
| Unknown / removed trek URLs offline | **LOCALLY TESTED — PASS** | **`4/4` PASS** (`noindex, follow`, `0` canonical/hreflang/og:url/LD+JSON; client nav back to Kudremukh restores canonical) |
| Live Preview / Production verification | **BLOCKED / NOT TESTED** | Preview blocked on Vercel env-var scoping (Report 90); Production untouched on `0aabbc8`. |

## 5. Note on Unused Legacy Code

- `src/modules/design_team/components/ExperienceModalOverlay.jsx` and `TrekModal` export in `src/components/FeaturedTreks.jsx` are **not mounted** by `AppRouter.jsx`; `TrekModal` remains exported only because 4 existing unit/SSR test scripts import it directly (`test_kyatanamakki_ny27_static.mjs`, `test_modal_nav_and_catalogue.mjs`, `test_ny27_static_availability.mjs`, `test_phase2_trek_discovery.mjs`).

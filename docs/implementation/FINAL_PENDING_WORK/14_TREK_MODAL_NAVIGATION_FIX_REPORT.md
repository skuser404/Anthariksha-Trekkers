# 14 — Trek Modal Navigation & Close Behaviour Fix Report

**Project:** Anthariksha Trekkers (`D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`)  
**Branch / Baseline:** `main` (`e49853b`)  
**Status:** Implemented & verified against local staging build (`http://127.0.0.1:4173`) — **not** committed, pushed, or deployed.

---

## 1. Root Causes Identified

Browser reproduction and source inspection identified four interacting causes behind unexpected navigation, page jumps/remounts, scroll loss, and history breakage when closing `TrekModal` (`/experiences/:slug`):

1. **Unconditional `navigate(-1)` on cross-route entries (`src/modules/design_team/pages/ExperiencesPage.jsx`):**  
   `closeDetail()` previously ran `if (window.history.state?.idx > 0) navigate(-1); else navigate('/experiences...', { replace: true })`.
   - Clicking any `ExperienceCard` from `/`, `/packages`, `/pricing`, `/destinations/:placeId`, `/search`, `/homestays`, or `/offers` navigated away from that route to `/experiences/:slug`. Clicking `X` returned to the prior route via `navigate(-1)`, triggering `<PublicErrorBoundary key={pathname}>` + `<motion.div key={pathname.split('/')[1]}>` remounts in `src/app/AppRouter.jsx` and resetting scroll to top (`y = 0`) in `src/app/ScrollManager.jsx`.
   - Pasting or navigating directly to `/experiences/gokarna` in a tab that had unrelated prior history (`idx > 0`, e.g. from `/`) caused `X` to navigate unexpectedly back to `/` instead of staying on `/experiences`.
   - When `idx === 0` (direct load / fresh tab), closing used `{ replace: true }`, overwriting `/experiences/gokarna` in history so Browser Back skipped the detail view.
2. **Whole-route unmount on `/experiences` ⇄ `/experiences/:slug` (`src/app/AppRouter.jsx:132`):**  
   `<PublicErrorBoundary key={pathname}>` forced a full subtree remount whenever `pathname` changed between `/experiences` and `/experiences/:slug`, discarding transient UI state.
3. **Scroll reset outside `/experiences` (`src/app/ScrollManager.jsx`):**  
   `isExpModalTransition()` skipped `window.scrollTo(0, 0)` only for `/experiences` ⇄ `/experiences/:slug`, causing every close from `/`, `/packages`, `/search`, `/destinations`, etc. to jump to `y = 0` (observed `3944px → 0`, `/packages` `4433px → 0`).
4. **Exit-animation unmount + double-click fallthrough (`src/components/FeaturedTreks.jsx`, `src/app/AppRouter.jsx`):**  
   `TrekModal` lacked an `isPresent` / single-close (`closedOnceRef`) guard and `ExperienceModalOverlay` could unmount before exit transitions completed. Rapid `dblclick()` on `Close (X)` allowed the second click (~20 ms later) to pass through onto `MainHeader`'s top-right `Book a Trek` link (`/experiences`), dropping `?filter=weekend` back to `/experiences`. Also, several `<button>` elements in `FeaturedTreks.jsx` (`View More Trips`, `AllTreksModal` close/filter chips, `TrekCard` `Read More`) lacked `type="button"`.

---

## 2. Implemented Changes

- **`src/app/experienceNav.js` (new):**  
  - `experienceModalLinkState(location)`: builds clean non-nested `{ backgroundLocation: { pathname, search, hash } }` state for detail links.
  - `resolveCloseExperienceTarget()` / `performCloseExperience()`: pops the single modal entry (`navigate(-1)`) only when `backgroundLocation` exists (or navigates to `backgroundLocation` if `idx === 0`), and when loaded directly without `backgroundLocation`, pushes `/experiences${search}` (`replace: false`) so `X` never jumps to `/` and Browser Back/Forward reopens/closes the detail view symmetrically.
  - `useModalAwareSearchParams()` and `useModalAwareSearchString()`: preserve active filter/search query parameters underneath the open modal overlay without polluting `/experiences/:slug` URLs.
- **`src/modules/design_team/components/ExperienceModalOverlay.jsx` (new):**  
  URL-driven `<AnimatePresence><TrekModal /></AnimatePresence>` overlay rendered over the preserved background route, with a `closingRef` guard per `slug` and a safe unavailable-trip fallback dialog.
- **`src/app/AppRouter.jsx`:**  
  Updated `PublicLayout` to retain the active background route outlet (`bgOutletRef`) and route boundary/motion keys whenever `isBackgroundModalActive(location)` is true, keeping `<ScrollManager /> <SeoManager /> <Routes>` intact for existing SEO routing invariants. Mounted `ExperienceModalOverlay` lazily once opened and kept it mounted cleanly across exit transitions via `modalMountedRef`.
- **`src/app/ScrollManager.jsx`:**  
  Extended scroll preservation (`isBackgroundModalTransition`) for all `backgroundLocation` ⇄ `/experiences/:slug` open/close and Back/Forward transitions.
- **`src/modules/design_team/pages/ExperiencesPage.jsx`, `SearchPage.jsx`, `DestinationsPage.jsx`, `DestinationsRoutePage.jsx`, `DestinationDiscoveryPage.jsx`:**  
  Migrated to `useModalAwareSearchParams()` / `useModalAwareSearchString()` and updated `ExperiencesPage.closeDetail()` with `closingRef` and `performCloseExperience()`.
- **Modal-aware `<Link>` callers:**  
  Updated `src/modules/design_team/cards/ExperienceCard.jsx` (also adding `e.preventDefault(); e.stopPropagation()` to wishlist button clicks), `src/modules/design_team/home/TrendingSeasonalTreks.jsx`, `src/modules/design_team/pages/PublicCmsPages.jsx` (`PricingPage`), `src/modules/destination_discovery/pages/DestinationDetailPage.jsx`, `src/components/Testimonials.jsx`, and `src/components/CampaignPopup.jsx`.
- **`src/components/FeaturedTreks.jsx` (`TrekModal`, `AllTreksModal`, `TrekCard`):**  
  Added `useIsPresent()`, `closedOnceRef`, `e.stopPropagation()` on close/backdrop clicks, `pointer-events-none` on exiting backdrop (so page cards underneath stay interactive immediately) combined with `pointer-events-auto` on the closing `X` button so rapid double-clicks are swallowed harmlessly, and added `type="button"` to all non-submit buttons.

---

## 3. Verified Interactive & Functional Outcomes

Verified via `scripts/test_modal_nav_and_catalogue.mjs` and interactive Chromium checks on `http://127.0.0.1:4173/`:
- **Homepage `/` (`1280×800`):** Opening `Kudremukh Trek` (`scrollY = 3944`) → `/experiences/kudremukh` (`0` reloads) → `X` returns to `/` with homepage mounted (`scrollY = 3906`, 0 console/network errors).
- **`/packages` (`1280×800` & `375×812`):** Opening `Gokarna Beach Trek` (`scrollY = 4433` desktop / `15405` mobile) → `/experiences/gokarna` → `X` returns directly to `/packages` (`scrollY = 4433` desktop / `15385` mobile, no homepage jump, no horizontal overflow).
- **`/experiences?filter=weekend`:**  
  - Opening `Kudremukh` → `X` preserves `/experiences?filter=weekend` and `Weekend` pressed state.
  - Opening `Gokarna` → `Escape` (single and rapid double `Escape`) preserves `/experiences?filter=weekend` and `scrollY = 1983 → 1983`.
  - Opening `Kyatanamakki` → rapid `dblclick()` on `X` closes once cleanly onto `/experiences?filter=weekend` with `scrollY = 2905 → 2905` and `Weekend 26` active.
  - Immediate re-open of `Gokarna Beach Trek` right after closing worked with no invisible click-blocking overlay.
- **Direct URL, Refresh & Back/Forward:** Navigating directly to `/experiences/gokarna` after `/`, clicking `X` lands on `/experiences` (`0` reloads, not `/`); Browser Back reopens `/experiences/gokarna`; Browser Forward closes back to `/experiences`; full page reload on `/experiences/gokarna` followed by `X` cleanly displays `/experiences`.

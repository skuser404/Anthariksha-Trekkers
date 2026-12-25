# 176 — Phase 10 Final Cross-Device Defect Register

**Date:** 2026-12-25 (IST)  
**Scope:** New defects discovered independently during Phase 10 (beyond Phase 9's `RD-01..RD-07`).

| ID | Severity | Component / File | Defect Identified | Root Cause | Fix Applied | Re-Test Result |
| --- | --- | --- | --- | --- | --- | --- |
| `P10-01` | **HIGH (Mobile UX)** | `src/components/CookieConsent.jsx:58-97` | On `<768px` phones (`320–430px`), the fixed `bottom-4` cookie banner overlapped `MobileBottomNav`, hiding navigation links and growing tall enough on `812×375` landscape phones to intercept clicks on `Book Now`. | Fixed `bottom-4` did not account for `MobileBottomNav` (`~63px` + raised `Plan` icon) and lacked a `dvh` max-height cap. | Changed to `fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:bottom-4`, added `max-h-[min(45dvh,calc(100dvh-6rem))] overflow-y-auto`, tightened mobile padding and button heights (`h-9 sm:h-10`). | **FIXED** (`ccBottom=746 <= bnTop=749`, `ov=0`, visually verified in `cookie-mobile-375.png`; `booking-modal-812x375` clickable & fits). |
| `P10-02` | MEDIUM (Preventive) | `src/modules/design_team/search/DestinationSelector.jsx:137` | `sm:w-[360px]` search popover lacked viewport max-width guard on compact `640px` tablets. | Fixed pixel width without `calc(100vw - 3rem)` cap. | Added `sm:max-w-[calc(100vw-3rem)]`. | **FIXED** (build & `responsive_acceptance.mjs` pass; live popover open test skipped due to selector mismatch). |
| `P10-03` | MEDIUM (Preventive) | `src/modules/design_team/search/TravellerSelector.jsx:54` | `sm:w-[300px]` traveller popover lacked viewport max-width guard. | Fixed pixel width without `calc(100vw - 3rem)` cap. | Added `sm:max-w-[calc(100vw-3rem)]`. | **FIXED** (build & `responsive_acceptance.mjs` pass). |
| `P10-04` | LOW (Mobile polish) | `src/components/PlanTrip.jsx:278` | Submit button used `sm:min-w-[240px]` without explicit `w-full sm:w-auto` on narrow phones. | Missing full-width mobile class inside stacked `flex-col`. | Added `w-full sm:w-auto sm:min-w-[240px]`. | **FIXED** (verified on `contact-375.png` & `quality:gate`). |

### Non-Blocking / Pre-Existing Observations (Not Changed)
- `AccountPages.jsx`: renders two `<h1>` elements (desktop `<aside>` hidden `<1024px`, mobile block hidden `>=1024px`; only one visible at a time). Recommend consolidating to a single `<h1>` in a future accessibility cleanup.
- `ReviewModerationView.jsx:974`: 3-column attachment thumbnail grid (`grid-cols-3 gap-2`) inside an authenticated admin detail dialog — fits thumbnails cleanly (`h-24`) on tablets/desktops; not reachable unauthenticated offline.
- `ThemeStudioView.jsx:1539`: embedded miniature phone/browser sandbox preview (`grid-cols-4`), intentionally compact.
- `tamil-nadu-1366.png` offline test showed alt text for an external hero image blocked by our offline test router.

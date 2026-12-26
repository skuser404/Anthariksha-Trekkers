# 171 — Phase 9 Responsive Design Audit

**Date:** 2026-12-25 (IST)  
**Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Branch / Baseline HEAD:** `release/anthariksha-dec-2026` @ `e7431fb`  
**Prior Work Preserved:** Header/sticky/anchor live-height fixes (`e7431fb`) and untracked reports `160–165`, `169–170`, and `evidence/` untouched.

---

## 1. Codebase-Wide Audit Scope
Inspected shared primitives (`src/design/primitives.jsx`), global header/footer/mobile-nav (`MainHeader.jsx`, `MobileBottomNav.jsx`, `MainFooter.jsx`, `AnnouncementBanner.jsx`), public routes (`src/modules/`), forms & modals (`BookingModal.jsx`, `CustomerAuthModal.jsx`, `CampaignPopup.jsx`, `TermsModal.jsx`, `FeaturedTreks.jsx`, `ImageLightbox.jsx`, `AdventureSearchPanel.jsx`), and admin dashboard/modules/tables (`src/admin/`).

## 2. Actual Responsive Defects Identified (Baseline)

| ID | Location | Defect Found | Evidence |
| --- | --- | --- | --- |
| `RD-01` | `src/modules/design_team/home/HomepageSections.jsx:233,246` | Missing `min-w-0` on `lg:col-span-4` and `lg:col-span-8` grid children in Featured Homestays band; `CardRail` intrinsic width pushed `List your homestay` past viewport right edge on narrow phones (`214..404px`) | Baseline `responsive_acceptance.mjs`: failed at `320`, `360`, `375`, `390px` (and `390px @ 2x` DPR) |
| `RD-02` | `src/modules/design_team/home/HomepageSections.jsx:541-563` | Newsletter grid `sm:grid-cols-[1fr_1.3fr_auto]` lacked `min-w-0` on `<form>` and `<input>` tracks; at `1024×768` two-column card width, `Subscribe` extended `84px` past viewport (`972..1108px`) | Baseline `responsive_acceptance.mjs`: failed at `1024×768` |
| `RD-03` | `src/admin/modules/GroupUpdatesView.jsx:616,993` | Both admin CSV import validation and campaign recipient tables had `overflow-y-auto` without `overflow-x-auto` or `min-w-[...]` | Code audit: only admin file containing `<table>` without `overflow-x-auto` |
| `RD-04` | `src/admin/iam/ActivityPanels.jsx:355` | Hard-coded `w-72` (`288px`) width on cookie policy version field could crowd narrow mobile screens | Code audit |
| `RD-05` | `src/components/BookingModal.jsx:632`, `CTABanner.jsx:10`, `FeaturedTreks.jsx:453`, `TermsModal.jsx:93` | Legacy `vh` viewport units (`68vh`, `90vh`/`100vh`) can clip CTAs behind mobile browser URL bars and on short landscape phones (`812×375`) | Code audit |
| `RD-06` | `src/modules/design_team/header/MainHeader.jsx:337` | Desktop dropdown panel used fixed `w-[340px]` instead of viewport-capped `w-[min(340px,calc(100vw-2rem))]` | Code audit |
| `RD-07` | `scripts/e2e/responsive_acceptance.mjs` (test harness) | Initial `offscreenBtns` check flagged `/pricing`'s `Book` buttons even though they live inside an intentional `overflow-x-auto` table container fitting inside `vw` | Baseline failed `/pricing` @ `375px` (`726..811`) and `768px` (`734..819`) |

## 3. Existing Strengths Verified (Not Modified)
- `MainHeader.jsx`, `AnnouncementBanner.jsx`, `tailwind.config.js` (`header`, `header-gap`, `header-nav`), and `src/index.css` (`scroll-padding-top`): live `ResizeObserver` measurements keep banner/header seam at `0px` and content clearance `+28px`–`+40px` across `320px–3440px`.
- `Dashboard.jsx`: already uses `h-[100dvh]`, independent sidebar (`w-72 max-w-[85vw]`) + workspace scroll containers, and mobile drawer toggle (`hidden lg:flex`).
- Public tables in `PrivacyDashboardPage.jsx`, `PublicCmsPages.jsx`, `DestinationDetailPage.jsx`, and `LegalPages.jsx` already wrap tables in `overflow-x-auto`.
- `Container` primitive cleanly caps content at `max-w-container` (`1320px`) with `px-4 sm:px-6 lg:px-8` gutters on ultrawide monitors (`2560px`, `3440px`).
- `BookingModal.jsx` and `MainFooter.jsx` use responsive grid columns with `min-w-0` where inspected.

## 4. Known Non-Blocking Observations (Preserved)
- `src/admin/modules/ThemeStudioView.jsx:1539` renders an embedded *sandbox preview* (`grid-cols-4` inside a miniature mock phone/browser frame), intentionally compact.
- `AccountPages.jsx` keeps separate desktop `<aside>` and mobile `<h1>` headings (only one visible at any viewport width).
- `src/components/CookieConsent.jsx` covers the lower hero portion on first visit prior to user choice (expected consent banner behavior).

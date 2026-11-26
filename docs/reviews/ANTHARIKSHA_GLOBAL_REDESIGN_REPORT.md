# Anthariksha Trekkers — Global Redesign & QA Completion Report

| | |
|---|---|
| **Project** | Anthariksha Trekkers (`E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`) |
| **Date** | 26 November 2026 |
| **Visual Direction** | Premium Light (`#FAFAF9` / `#FFFFFF` / `#F3F6F4`) with Deep Forest Green (`#14251E`) & Mountain Green (`#1F5132`) accents; Fraunces (serif display) + Manrope (UI sans) |
| **Admin Scope** | Dark base + amber/ember control-room theme on `/control-room` and `/antariksha-control-panel` preserved intentionally (`src/admin/**`, `src/index.css` root) |
| **Git State** | Uncommitted working tree preserved intact (`28` modified tracked files + untracked feature/redesign/docs/media paths; `.env.local` git-ignored; zero commits/resets/pushes) |

---

## 1. Executive Summary

The global public-site redesign transitions Anthariksha Trekkers from the original dark/ember visual styling to a **Premium Light + Forest Green** editorial system while preserving all Sector 01 (`src/modules/design_team/**`), Sector 02 (`src/modules/destination_discovery/**`), Supabase/C1 Realtime fixes, and the dark Admin Control Room (`src/admin/**`).

In this continuation pass, all existing uncommitted work (including `src/design/Modal.jsx`, `src/design/forms.jsx`, `tailwind.config.js`, `src/index.css`, homepage, header, footer, inner pages, booking modal, trip planner, and contact forms) was preserved, audited in headless Edge across **15 routes** and desktop/tablet/mobile viewports, and targeted visual/content/token defects were resolved and re-verified on a fresh production build.

---

## 2. Design System & Architecture Changes

### 2.1 Typography & Palette (`tailwind.config.js`, `src/index.css`, `index.html`)
- **Fonts:** Loaded and wired `Fraunces` (`font-serif` / `.serif`) and `Manrope` (`font-sans`).
- **Light Surface & Brand Tokens:** Added `forest` (`950`/`900`/`800`/`700`), `mountain` (`700`/`600`/`500`/`100`), `charcoal` (`#181E1B`), `sky` (`700`/`500`/`50`), `sand` (`600`/`100`/`50`), `mist` (`50`), `surface` (`stone`/`green`/`warm`), `line` / `line-field`, `muted` / `muted-strong`, and semantic status colors (`success`, `warning`, `error`).
- **Theme Isolation (`src/App.jsx`, `src/index.css`):** `App.jsx` toggles `body.public-site` for non-admin routes, keeping `:root` / `body` dark tokens active for `/control-room` and `/antariksha-control-panel` while applying light surfaces and `.surface-card`, `.btn-*`, `.field-*`, `.modal-scroll`, and `.eyebrow-brand` on public pages.

### 2.2 Accessible Design Primitives (`src/design/`)
- **`src/design/Modal.jsx`** (new): Reusable accessible dialog and mobile bottom-sheet with `role="dialog"`, `aria-modal="true"`, `Tab` focus trapping, capture-phase `Escape` handling, scroll + Lenis lock, and focus restoration without backdrop-blur lag.
- **`src/design/forms.jsx`** (new): Standardized accessible form controls (`FormField`, `FormInput`, `FormSelect`, `FormTextarea`, `FieldGroup`) with `aria-invalid`, `aria-describedby`, and inline validation error messages.
- **`src/design/primitives.jsx`**: Editorial split-layout `PageHero` (keeping `1` `<h1>` per page), `Container`, `SectionHeader`, `SurfaceCard`, `Badge`, `Breadcrumb`, `EmptyState`, `LoadingState`, `ErrorState`, `Button`, `ButtonLink`, and `IconButton`.

### 2.3 Pages & Core Components Redesigned
- **Global Shell:** Solid white fixed `MainHeader` (`src/modules/design_team/header/MainHeader.jsx`) honoring `--ann-h` banner offset, `MobileNavDrawer`, accessible `ProfileMenu` (`src/modules/design_team/header/ProfileMenu.jsx`), and high-contrast `bg-forest-900` `MainFooter` (`src/modules/design_team/footer/MainFooter.jsx`).
- **Homepage & Search:** Rounded hero + overlapping `AdventureSearchPanel` (`HomeHero.jsx`), `AdventureCategoryTabs.jsx`, and light editorial sections (`HomepageSections.jsx`).
- **Discovery & Experiences:** Light card layouts and split `PageHero` / `Breadcrumb` on `DestinationsPage.jsx`, `DestinationDetailPage.jsx`, `ExperiencesPage.jsx`, `SearchPage.jsx`, `ExplorePage.jsx`, and `OffersPage.jsx`.
- **Modals & Lead Forms:** `BookingModal.jsx` rebuilt with `Modal` + `design/forms.jsx`; `PlanTrip.jsx` and `ContactSection.jsx` rebuilt with accessible field primitives and honest Supabase insert feedback; `FeaturedTreks.jsx` (`TrekModal`), `TermsModal.jsx`, `Gallery.jsx`, `Intro.jsx`, `StatsCounters.jsx`, `VideoStory.jsx`, `WhyUs.jsx`, `Testimonials.jsx`, `ExploreAround.jsx`, `TrekGuidelines.jsx`, `AnnouncementBanner.jsx`, and `TrekSlideshow.jsx` harmonized to light surfaces and contrast.
- **Account & Utility Routes:** `AccountPages.jsx` (`/login`, `/register`, `/wishlist`, `*` 404).

---

## 3. File Inventory (Observed in `git status -sb`)

### Modified Tracked Files (`28`)
- Config / Root: `.env.example`, `index.html`, `package.json`, `package-lock.json`, `tailwind.config.js`, `vite.config.js`, `src/index.css`, `src/App.jsx`
- Library / Data: `src/lib/markdown.jsx`, `src/lib/treks.js`
- Components: `src/components/AnnouncementBanner.jsx`, `src/components/BookingModal.jsx`, `src/components/ContactSection.jsx`, `src/components/DriveImage.jsx`, `src/components/ExploreAround.jsx`, `src/components/FeaturedTreks.jsx`, `src/components/Gallery.jsx`, `src/components/Intro.jsx`, `src/components/NearbyExplore.jsx`, `src/components/PlanTrip.jsx`, `src/components/StatsCounters.jsx`, `src/components/TermsModal.jsx`, `src/components/Testimonials.jsx`, `src/components/TrekGuidelines.jsx`, `src/components/TrekSlideshow.jsx`, `src/components/VideoStory.jsx`, `src/components/WhatsAppFloat.jsx`, `src/components/WhyUs.jsx`

### Untracked New Paths (`12` top-level entries)
- Documentation & Screenshots: `docs/` (including `docs/reviews/redesign/before/`, `docs/reviews/redesign/after/`, `docs/reviews/AUTHENTICATION_INTEGRATION_REPORT.md`, `docs/reviews/SUPABASE_CONNECTION_VERIFICATION.md`, and this report)
- Responsive WebP Assets: `public/images/web/` (`*-800.webp` and `*-1600.webp` variants)
- App Routing / Catalog / Auth / Design / Feature Modules: `src/app/`, `src/data/`, `src/design/` (`primitives.jsx`, `Modal.jsx`, `forms.jsx`), `src/lib/auth.js`, `src/lib/catalog.js`, `src/lib/geography.js`, `src/lib/media.js`, `src/lib/plannerHandoff.js`, `src/lib/wishlist.js`, `src/modules/` (`design_team/`, `destination_discovery/`)

---

## 4. Visual Audit & Continuation Fixes Applied

Reviewing `docs/reviews/redesign/after/` and running the token/content audit identified several defects that were resolved in this continuation pass:

1. **Sideways `misty-trees` Image Fixed (`public/images/web/misty-trees-{800,1600}.webp`, `Gallery.jsx`, `TrekSlideshow.jsx`):**
   - **Root Cause:** Source `public/images/misty-trees.jpg` pixels are `1599×899` upright landscape (sky top, tea plantation bottom), but the file carried a bogus `EXIF Orientation=6` tag that rotated generated WebPs 90° sideways on `/about`, `ExploreAround`, and `Gallery`.
   - **Fix:** Regenerated upright WebPs (`1599×899` and `800×450`) from raw pixel orientation without EXIF transpose, and updated `Gallery.jsx` and `TrekSlideshow.jsx` (`optimizedSrc` from `src/lib/media.js`) so local images load the corrected WebPs. Removed accidental duplicate `DriveImage` import in `ExploreAround.jsx`.
2. **Tablet (`768px`) Category Tab Clipping (`src/modules/design_team/search/AdventureCategoryTabs.jsx`):**
   - **Issue:** On `768×1024`, `"INTERNATIONAL"` clipped at the right edge of `[role="tablist"]` due to `min-w-[104px]` + wide letter spacing under `md:justify-center`.
   - **Fix:** Adjusted `md` sizing/padding/tracking so all 6 tabs fit comfortably inside `686px` (`scrollWidth: 686 === clientWidth: 686`, verified zero clipping across all 6 tabs).
3. **WhatsApp Floating Button Overlap on Auth Pages (`src/components/WhatsAppFloat.jsx`):**
   - **Issue:** Fixed bottom-right WhatsApp pill overlapped `"Forgot password?"` and the `"Sign in"` button in `/login` desktop & `360px` mobile captures.
   - **Fix:** Suppressed the floating widget on `/login` and `/register` (`floatWa: 0` verified).
4. **Content & Claim Accuracy Remediation:**
   - `src/components/FeaturedTreks.jsx` (`TrekModal`): Replaced `"All-Inclusive Fee"` with `"Listed Trip Price"`, `"Includes"` summary wording with `"Trip Scope"`, and removed blanket `"Transport · Stay · Meals · Permits · Trek lead · First-aid. No hidden charges."` in favor of itinerary-backed copy (`"See the itinerary and highlights below for pickup, stay, meals, and permit scope on this trip."`).
   - `src/components/Intro.jsx`: Replaced `"Big batches."` with `"Small, guided groups."` and replaced the unverified `<Counter to={25} suffix="+" label="Trek Leaders" />` with `<Counter to={TREKS.length} label="Listed Routes" />` and `<Counter to={2024} label="Founded" />`.
   - `src/components/Testimonials.jsx`: Replaced `"Verified bookings · Reviews collected from our weekend trek WhatsApp groups."` with transparent archive disclosure (`"Archive stories · Curated participant feedback carried over from past trips (booking-verified reviews launch with online checkout)."`).
   - `src/data/trekLocations.js`: Removed `'kayaking'` from `'kunti-betta'` `activityTypes` (now `['night-trek', 'sunrise', 'camping']`) to match `trekCatalog.js` where kayaking is an optional on-site extra.
5. **Legacy Dark/Ember Token Cleanup in Active Public Files:**
   - Replaced remaining `ink`, `cream`, `ember` utility classes with `forest-900`, `charcoal`, `white`, `surface-stone`, and `sky-700` across `Gallery.jsx`, `TrekSlideshow.jsx`, `Testimonials.jsx`, `VideoStory.jsx`, `Intro.jsx`, `FeaturedTreks.jsx` (`Meta`), `src/lib/markdown.jsx`, and `ExplorePage.jsx`.
   - Retained `ember` string keys *strictly as data-alias keys* (mapped to forest/mountain green styling) in `AnnouncementBanner.jsx` (Supabase `announcements.tone` column compatibility) and `OfferCard.jsx` (`tone: 'ember'` chip alias).
   - Intentionally untouched: `src/admin/**`, `src/index.css` base dark root, and retired legacy unmounted components (`Batches.jsx`, `CTABanner.jsx`, `Footer.jsx`, `Hero.jsx`, `Journal.jsx`, `Marquee.jsx`, `Navbar.jsx`, `ParallaxBreak.jsx`, `RotatingTags.jsx`, `SearchWidget.jsx`).

---

## 5. Verification Results (Latest Post-Edit Run)

### 5.1 Production Build (`npm run build`)
Built cleanly via Vite `5.4.21` (`1962 modules transformed`, `18.20s`, exit code `0`).

### 5.2 Bundle Size Comparison
Baseline pre-redesign bundle metrics are documented in `docs/01-repository-assessment.md`; intermediate post-Sector-01/02 split bundle (`baseline-dist`) and final post-redesign `dist` metrics are below:

| Chunk / Asset | Pre-Redesign (`docs/01`) | Intermediate Pre-UI (`baseline-dist`) | Final Post-Redesign (`dist`) |
|---|---|---|---|
| `index.js` (entry) | `236.34 kB` (`64.55 kB` gzip) | `169,655 B` | `173.67 kB` (`54.05 kB` gzip; `174,110 B`) |
| `index.css` | `62.59 kB` (`10.94 kB` gzip) | `89,598 B` | `95.40 kB` (`16.42 kB` gzip; `95,403 B`) |
| `supabase-vendor.js` | `210.49 kB` (`54.55 kB` gzip) | `210,497 B` | `210.49 kB` (`54.55 kB` gzip; `210,497 B`) |
| `react-vendor.js` | `133.94 kB` (`43.13 kB` gzip) | `164,680 B` | `164.68 kB` (`53.80 kB` gzip; `164,680 B`) |
| `motion-vendor.js` | `130.81 kB` (`43.51 kB` gzip) | `123,579 B` | `123.58 kB` (`41.25 kB` gzip; `123,579 B`) |
| Route-split lazy chunks | None (single bundle) | `AdminRouter` (`74.3 kB`), `DestinationsRoutePage` (`36.5 kB`), `InfoPages` (`32.7 kB`), `ExperiencesPage` (`23.9 kB`), `AccountPages` (`11.6 kB`), etc. | `AdminRouter` (`74.22 kB`), `DestinationsRoutePage` (`36.27 kB`), `InfoPages` (`35.61 kB`), `ExperiencesPage` (`24.20 kB`), `AccountPages` (`11.30 kB`), `ExplorePage` (`7.32 kB`), `SearchPage` (`7.40 kB`), `OffersPage` (`2.31 kB`) |

Initial JS entry gzip size dropped from `64.55 kB` (monolithic bundle) to `54.05 kB` while moving admin and secondary public routes behind lazy code-splitting, and adding responsive `public/images/web/` (`*-800.webp`, `*-1600.webp`) media delivery.

### 5.3 Headless Edge Route, Accessibility, Image & Runtime Audit (`qa-and-screenshots.cjs` on `vite preview`)
Tested all **14 public routes** plus `/control-room` (`15` routes total) at `1440×900`, plus tablet (`768×1024`) and mobile (`360×780`):
- **Console Errors / Uncaught Exceptions / Local HTTP >=400:** `0` console errors, `0` uncaught exceptions, `0` failed local requests.
- **Public Accessibility & DOM Checks (`14` routes):**
  - Every public route (`/` through `/no-such-page`): `h1 = 1`, `imgsNoAlt = []`, `brokenLocalImgs = []`, `btnNoName = 0`, `linkNoName = 0`, `unlabelled = []`, `dupIds = []`, `dialogsNoName = 0`, `overflow = 0px`, `lang = "en"`.
  - *(Note: Earlier fixed-sleep `a11y-sweep.cjs` flagged `h1=0` on 5 lazy routes purely because its fixed `6000ms` timer preceded lazy chunk resolution; waiting for route mount confirmed `h1=1` on all 14 public routes.)*
- **Admin Route (`/control-room`, intentionally unedited):** `h1 = 1`, `imgsNoAlt = []`, `overflow = 0px`, dark theme intact; reports `unlabelled: ["email", "password"]` (uppercase label divs without `htmlFor` on the untouched admin login form).
- **Interactive Checks Observed:**
  - `768×1024` Category Tabs: `scrollWidth: 686 === clientWidth: 686`, `overflowX: false`, all 6 tabs inside bounds (`leftOk: true, rightOk: true`).
  - `/about` `misty-trees`: `1599×899` (`landscape: true`) and `800×450` (`landscape: true`).
  - `/experiences/kudremukh`: `TrekModal` displays `"Listed Trip Price"` + `"Trip Scope"`, omits `"All-Inclusive Fee"` and `"No hidden charges"`, and clicking `"Book Now"` opens `BookingModal` (`bookingOpenedCount: 2`).
  - `/login` & `/contact`: Empty submit triggers inline validation errors cleanly with zero crashes; `"Forgot password?"` toggles `"Reset password"`, `"Register"` tab renders `acc-name`, `acc-email`, `acc-pass`; Google OAuth button is absent (`hasGoogleBtn: false`, matching live Supabase Auth config).

### 5.4 Screenshot Coverage (`docs/reviews/redesign/after/`)
`27` screenshots are present in `docs/reviews/redesign/after/` matching the `25` pre-redesign `before/` captures (`01`–`20`, `10b`–`10d`, `14b`–`14c`) plus newly added missing views **`21-wishlist-desktop.png`** and **`22-admin-desktop.png`**. Updated post-fix captures visually verified in this pass:
- `01-home-desktop.png`, `04-experience-detail-desktop.png`, `07-login-desktop.png`, `10-about-desktop.png`, `10c-about-desktop-why-gallery.png`, `12-explore-desktop.png`, `13-home-tablet-768.png`, `19-login-mobile-360.png`, `21-wishlist-desktop.png`, `22-admin-desktop.png`.

---

## 6. Authentication Status Summary

Full technical details are documented in [AUTHENTICATION_INTEGRATION_REPORT.md](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/reviews/AUTHENTICATION_INTEGRATION_REPORT.md):
- **Live Backend Connection:** `.env.local` connects the app to Supabase project `nyeuhreixmpajemmhhwb` (`GET /auth/v1/health` -> `200`; `external.email = true`, `external.google = false`, `mailer_autoconfirm = false`, `flowType = pkce`).
- **Verified Working:** `/login` and `/register` routing, client validation, invalid-credential error reporting against live Supabase Auth, `"Forgot password?"` recovery view toggle, duplicate-email notice handling, and `ProfileMenu` keyboard accessibility.
- **Not Executed End-to-End (Honest Limitation):** Full signup -> email confirmation link (`?code=` PKCE exchange) -> persistent reload -> `Sign out` could not be executed live because `mailer_autoconfirm = false` requires a real confirmation inbox and live user creation on `nyeuhreixmpajemmhhwb` was avoided pending staging / Auth Redirect URL allow-list confirmation in the Supabase Dashboard.

---

## 7. Remaining Observations & Owner Confirmation Items

1. **Camera Watermarks in Source Photography:** Source photos `public/images/hero-sunrise.jpg` (seen in Wishlist `21-wishlist-desktop.png`) and `cliff-summit.jpg` (seen in Offers `11-offers-desktop.png`) bake an `"OPPO Reno12 Pro 5G"` camera stamp in the bottom-left corner of the pixels. Replace or crop the raw JPGs and re-run image optimization if clean shots are desired.
2. **Offline / Headless Map Iframe:** The Google Maps embed in `ContactSection.jsx` (`06-contact-desktop.png`) displays an empty grey container when external map scripts are blocked or offline.
3. **Admin Login Label Association:** Untouched `src/admin/AdminRouter.jsx` / admin login form uses visual labels without `htmlFor` (`unlabelled: ["email", "password"]`); safe to wire `htmlFor` later in a dedicated admin pass if desired.
4. **Supabase Dashboard Redirect URLs & Owner Decision D5:** Confirm localhost/Vercel `/login` and `/login?mode=recovery` redirect URLs in Supabase Dashboard before final sign-up QA, and confirm whether Google OAuth should be enabled.
5. **Unverified Domain Copy Confirmed or Flagged:** Unverified claims (`Big batches`, `25+ trek leaders`, blanket `All-Inclusive Fee` / `Permits included` / `No hidden charges`, `Verified bookings` label, and `kayaking` tag on `kunti-betta`) have been corrected/reframed. Please confirm final preference for any remaining copy in [Intro.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/Intro.jsx) (`"30-40 trekkers per batch"` in `WhyUs.jsx`) if batch size targets change.

# Sector 01 — DESIGN_TEAM

| | |
|---|---|
| **Master chart** | ANTHARIKSHA_MASTER_CONTROL |
| **Sector** | 01 · DESIGN_TEAM |
| **Priority / deadline** | Critical · 28 November 2026 |
| **Status** | **REMEDIATED (C1 + Review Fixes Applied) — pending ChatGPT review & live auth E2E** (see §6 & §9) |
| **Last update** | 26 November 2026 (Priority Remediation Pass) |

---

## 1. Requirements (summary of the brief)

A premium, responsive Anthariksha Trekkers homepage that follows the category-first booking pattern of travel sites like MakeMyTrip, with original branding:

- A full header: logo, Home, Explore, Destinations, Experiences, Offers, About Us, Contact, Wishlist, Login/Register, profile menu, plus a mobile drawer.
- Six category tabs (**TREKKING · ACTIVITIES · SIGHTSEEING · HOMESTAYS · EXPLORE · INTERNATIONAL**), each with its own search fields.
- Cascading destination selection: Country → State/Region → District → City → Destination.
- A search panel with validation, loading and empty states that leads to a real results view.
- Homepage sections A–N, reusable cards, an offers section, and responsive behaviour on desktop, laptop, tablet and mobile.
- Restrained animation.
- No invented prices, ratings, reviews, availability or discounts, and no fake bookings.
- Existing Supabase functionality preserved.

The MakeMyTrip screenshot referred to in the brief was **not attached**. The layout follows MakeMyTrip's public homepage pattern instead: an icon category bar inside a white card that overlaps the hero, large field tiles, and a pill-shaped search button that straddles the bottom edge of the card. No MakeMyTrip branding, assets or code were used.

## 2. What was inspected first

- **Stack:** React 18, Vite 5, Tailwind 3, framer-motion, Lenis, lucide-react and Supabase. There was no router; the admin panel was selected by pathname.
- **Tailwind tokens:** `base`, `cream`, `moss`, `mist`, `ember`, `ink`, `muted`.
- **Global CSS:** `src/index.css` (custom cursor, Lenis, buttons, grain).
- **Components:** all 33 under `src/components`, plus the admin (`src/admin`).
- **Supabase reads:** `treks`, `batches`, `trip_categories`, `social_links`, `announcements`, `gallery_images`, `terms_documents`, `trek_guidelines`.
- **Supabase writes:** `bookings` (enquiries), `planning_requests`, `contact_messages`.
- **Assets:** `public/` holds 132 MB, including photos of up to 12 MB.
- **Hosting:** `vercel.json` already rewrites every path to `/`, so client-side routes work without changes.
- **Testing:** there is no Playwright or other test setup. Browser testing used Claude-in-Chrome, so no second framework was installed.

## 3. Implementation

### 3.1 Architecture decisions

| Decision | Why |
|---|---|
| Added **react-router-dom 6.28** (plan decision D1). This is the only new dependency. | The header has to link to real pages. The admin is still selected by pathname and is untouched. |
| New code lives in `src/app`, `src/design` and `src/modules/design_team`, the layout agreed in `docs/02 §2`. | The existing components stay in `src/components` and are reused. |
| The trek catalogue moved **verbatim** from `FeaturedTreks.jsx` to `src/data/trekCatalog.js`. | Cards, search and the detail view now read one source. `FeaturedTreks.jsx` imports it, so its behaviour is unchanged. |
| Geography is served through `src/lib/geography.js`, reading a **separate demonstration dataset** (`src/data/demo/geography.demo.js`, `status: 'DEMO'`). | The brief requires demo data to be labelled and kept apart from production records, and UI components must not import the dataset directly. Every API function is async, so the DATABASE sector can swap in the real API without touching the UI. |
| Inner pages and the admin panel are code-split with `React.lazy`. | The main bundle dropped from 236 KB to 164 KB, and public visitors no longer download admin code. |
| Web-sized WebP copies of the large photos are in `public/images/web/` (4.5 MB in total; the originals are untouched). `DriveImage` and `lib/media.js` serve them through `srcset`. | Hero images went from 2–12 MB to 37–270 KB, which speeds up existing components too. |

### 3.2 Design system

- **Palette (Tailwind tokens):**
  - `forest-900 #14251E`, `charcoal #18201D`, `mountain-600 #315B43`, `sky-500 #279CC5`, `sand-100 #F1E9D8`, `mist-50 #F7F8F5`.
  - `ember` (brand logo orange) is kept, and `ember-600 #A9561A` is used for CTAs.
  - The existing tokens are unchanged, so older sections render as before.
- **Contrast (checked):**
  - White on `ember-600`: 5.2:1.
  - `forest-900` on `sand-100`: 13.2:1.
  - `charcoal` on `mist-50`: 15.6:1.
  - Link text uses `sky-700 #1A6F8E` (5.7:1). `sky-500` is limited to focus rings and accents, because it measures 3.2:1 on white.
- **Type:** Fraunces for display and Manrope for UI (existing).
- **Motion:**
  - `MotionConfig reducedMotion="user"` at the app root.
  - Lenis smooth scrolling is skipped when the OS asks for reduced motion.
  - Animations are fades and lifts only: hero parallax, card hover lift, tab underline, panel cross-fade, reveal on scroll and page fade.

### 3.3 Components

| Brief name | Implemented as |
|---|---|
| MainHeader / MainNavigation | `modules/design_team/header/MainHeader.jsx` (desktop navigation and the mobile drawer `MobileNavDrawer`), `navConfig.js`, `BrandLogo.jsx` |
| Profile menu | `header/ProfileMenu.jsx` |
| AdventureCategoryTabs | `search/AdventureCategoryTabs.jsx` (WAI-ARIA tabs, roving tabindex, ←/→/Home/End, horizontal scroll on mobile that keeps the active tab in view) |
| AdventureSearchPanel | `search/AdventureSearchPanel.jsx` (separate values per category, validation, focus on the first invalid field, live-region announcements) |
| DestinationSelector | `search/DestinationSelector.jsx` (ARIA combobox with debounce, keyboard navigation, loading, empty and demo-data notices) |
| Cascading selects | `search/controls.jsx` → `CascadeSelect`, `SelectField`, `FieldShell` |
| DateSelector | `search/DateSelector.jsx` (native date input, opens the picker anywhere on the tile, no past dates) |
| TravellerSelector | `search/TravellerSelector.jsx` (counter popover for travellers, participants, guests and rooms) |
| Trekking / Activity / Sightseeing / Homestay / Explore / InternationalSearchFields | `search/fields/index.jsx` (one component per category) |
| Search logic | `search/searchQuery.js` (URL ⇄ state, validation, cascade helpers, inventory matching), `categoryConfig.js`, `plannerDetail.js` |
| ExperienceCard | `cards/ExperienceCard.jsx` |
| FeaturedDestinationCard | `cards/FeaturedDestinationCard.jsx` |
| OfferCard | `cards/OfferCard.jsx` |
| HomepageSections | `home/HomeHero.jsx` (sections A and B) and `home/HomepageSections.jsx` (sections C–M) |
| MainFooter | `footer/MainFooter.jsx` (N) |
| Primitives | `src/design/primitives.jsx` (Container, SectionHeader, CardRail, EmptyState, ButtonLink, Skeleton, PageHero, Reveal) |

### 3.4 Field sets per category

| Category | Fields |
|---|---|
| TREKKING | Destination · Date · Travellers · Country · State · District · Specific trek (filtered by place) · Trek difficulty |
| ACTIVITIES | Activity type · Destination · Date · Participants · Budget |
| SIGHTSEEING | Attraction (autocomplete) · Date · Visitors · Country · State · City |
| HOMESTAYS | Destination · Check-in · Check-out · Guests & rooms |
| EXPLORE | Destination · Experience category · Budget · Travel date |
| INTERNATIONAL | Country · Destination · Departure · Return · Region · City · Travellers |

**Validation rules:**

- Every category needs at least one location (or an activity type, or an experience category).
- No past dates.
- Check-out must be after check-in.
- The return date must be after departure.
- Rooms can't exceed guests.
- Counts must fall within bounds.

### 3.5 Routes

`/` · `/search` · `/experiences` · `/experiences/:slug` (the existing trek detail modal, which now has a shareable URL) · `/destinations?place=` · `/explore` (with `#difficulty`, `#packing` and `#guidelines`) · `/offers` · `/about` · `/contact` (with `#plan`) · `/wishlist` · `/login` · `*` (404). `/control-room` and `/antariksha-control-panel` go to the unchanged admin panel.

### 3.6 Honesty rules applied in the UI

- **Prices:** cards show the published price (the `TREK_PRICES` list or an admin override from the DB). Where there is none, they show "Price on request". The "Offer" badge appears only when an admin has set an `offer_price` lower than the price.
- **Ratings:** shown only from the DB `treks.rating` column. The static catalogue has none, so none are shown today.
- **Dates:** taken only from real `batches` rows. The generated "next 5 weekends" fallback in `lib/batches.js` is **not** used, and cards say "Dates on request".
- **Homestays and International:** there is no inventory yet, so search says so. It shows related listings (trips with a homestay night) and a "Send this request to our planners" hand-off that prefills the existing planner form.
- **Offers:** a card is "Live now" only when the data supports it; everything else is "Coming soon". No discount is calculated in the browser.
- **Activity counts:** computed from each listing's name, tagline, duration and highlights. An activity with no listing shows "On request".

### 3.7 Existing functionality reused, and the fixes made to it

- **Reused unchanged:** `TrekModal` (now exported), `BookingModal`, `PlanTrip`, `ContactSection`, `Testimonials`, `ExploreAround`, `TrekGuidelines`, `Intro`, `StatsCounters`, `VideoStory`, `WhyUs`, `Gallery`, `TermsModal`, `AnnouncementBanner`, `WhatsAppFloat`, `Cursor`, `useLiveTreks` (realtime admin overrides) and the whole admin panel.
- **Fixed in `PlanTrip.jsx` and `ContactSection.jsx`:** both showed "Request received" / "sent" even when nothing was saved (Supabase off, or the insert failed). They now confirm only after a successful insert. Otherwise they show an error that points to WhatsApp or phone.
- **Not used on the new homepage, but kept in the repo:** `Navbar`, `Hero`, `SearchWidget`, `Footer`, `Marquee`, `ParallaxBreak`, `CTABanner`, `Batches`, `Journal`, `NearbyExplore`. These were replaced by the Sector 01 equivalents. `Batches` was left out because its fallback presents generated dates as departures.

## 4. Files affected

**Modified (10):**
- `package.json` and `package-lock.json` (react-router-dom)
- `vite.config.js` (router added to the React chunk)
- `tailwind.config.js` (palette and shadows)
- `index.html` (theme colour, optimized hero preload, favicon)
- `src/App.jsx` (router, lazy admin, reduced-motion Lenis)
- `src/components/FeaturedTreks.jsx` (catalogue moved out, `TrekModal` exported)
- `src/components/DriveImage.jsx` (WebP srcset)
- `src/components/PlanTrip.jsx` (cross-route prefill, honest success)
- `src/components/ContactSection.jsx` (honest success)

**Created:**
- **App shell:** `src/app/` (AppRouter, ScrollManager, usePageTitle)
- **Design primitives:** `src/design/primitives.jsx`
- **Data:** `src/data/trekCatalog.js`, `src/data/trekLocations.js`, `src/data/demo/geography.demo.js`
- **Libraries:** `src/lib/` (catalog, geography, media, wishlist, auth, plannerHandoff)
- **Sector UI:** `src/modules/design_team/` (header, search, cards, home, footer, pages)
- **Images:** `public/images/web/` (26 WebP files and 1 logo PNG)
- **Docs:** this document and `docs/sectors/screenshots/`

## 5. Acceptance criteria and test results

Tested on 26 November 2026 against the Vite dev server (`127.0.0.1:5174`) in Chrome, plus a production build. Supabase environment variables were **not** set locally, so the site ran in static mode.

| # | Criterion | Result |
|---|---|---|
| 1 | Header links all resolve to real routes, with an active state | ✅ Every nav link loads its page, and the active underline follows the route |
| 2 | Mobile drawer | ✅ Opens, moves focus to Close, traps Tab, closes on Escape, locks scroll, lists all links plus Wishlist, Login, Call, WhatsApp and Instagram |
| 3 | Six category tabs: click and keyboard | ✅ ArrowRight moved HOMESTAYS → EXPLORE → INTERNATIONAL with focus following, and the fields changed each time |
| 4 | Only relevant fields per category | ✅ Checked field labels for Homestays, Explore and International |
| 5 | Destination autocomplete and cascade | ✅ Typing "mull" → Mullayanagiri → filled India / Karnataka / Chikkamagaluru, and "Specific trek" narrowed to 1 |
| 6 | Cascading international selection | ✅ Nepal → Bagmati / Gandaki / Koshi → Lukla |
| 7 | Search validation | ✅ An empty submit shows an inline error, focuses the field and announces it. A return date before departure shows "Return date must be after departure." |
| 8 | Search navigates to results | ✅ `/search?cat=trekking&country=in&region=in-ka&district=ka-chikkamagaluru&destination=dst-mullayanagiri&travellers=1` → "1 experience found" |
| 9 | Empty / no-inventory state and planner hand-off | ✅ International search → honest empty state → "Send this request to our planners" → `/contact#plan` prefilled (type, destination, dates, people) |
| 10 | No fake success | ✅ Submitting the planner in static mode shows "Online requests are unavailable…" with no "Request received" |
| 11 | Card navigation and detail URLs | ✅ The card opens `/experiences/kudremukh` (modal and page title). Close returns to `/experiences` with scroll unlocked. Direct links work, and an unknown slug shows the "isn't listed" state |
| 12 | Wishlist | ✅ The heart toggles, the header badge shows "1 saved", `/wishlist` lists the trek, and storage errors are handled |
| 13 | Login navigation | ✅ `/login` loads. Without Supabase it shows "Accounts aren't available here yet". ⚠ The sign-in and register form was **not** exercised against a live backend |
| 14 | Offers | ✅ Five offer types; no live offers in static data, so all show "Coming soon"; the notify CTAs scroll to the newsletter |
| 15 | Responsive: desktop 1440, tablet 768, mobile 390 | ✅ No horizontal overflow (scroll width ≤ viewport width at every size). Card rails scroll on mobile, and the category bar scrolls with the active tab kept visible |
| 16 | Console | ✅ No errors after the fixes. Two dev-time warnings were fixed during testing (a key spread in the offer list, and React Router v7 future flags) |
| 17 | Missing assets | ✅ All optimized images return 200, with 0 broken images on the tested pages |
| 18 | Admin panel still loads | ✅ `/control-room` lazy-loads the existing admin (shows its own "Setup required" state without env vars) |
| 19 | Production build | ✅ `npm run build` passes in about 13–18 s. Main bundle 164 KB (51 KB gzip), down from 236 KB; inner pages are 2–33 KB chunks |

Screenshots: `docs/sectors/screenshots/01-home-desktop-hero.jpg`, `02-home-desktop-trending.jpg`, `03-home-mobile-tablet.jpg`.

## 6. Completion status

**Frontend acceptance criteria: met.** DESIGN_TEAM is **not marked COMPLETED** yet, for two reasons:

1. **Login and register haven't been tested against Supabase.** They use the existing Supabase Auth client (email and password, the same as admin), but this machine has no `.env`. Run one sign-up and one sign-in on staging before closing the sector.
2. **The owner should do a visual sign-off**, since the MakeMyTrip reference screenshot was never received.

Once both are done, change the status to **COMPLETED**.

## 7. Backend dependencies (owned by later sectors)

| Need | Today | Owner |
|---|---|---|
| Real geography tables and `/api/v1/destinations` | Demo dataset behind `lib/geography.js` | DATABASE |
| Verified trek facts (altitude, distance, duration) | Carried over from the old site, unverified | CONTENT_DESTINATIONS |
| Departures with capacity | Only real `batches` rows are shown; none exist locally | DATABASE / BOOKING_PAYMENTS |
| Server-side search (`api.search_experiences`) | Client-side matching over the catalogue | DATABASE |
| `wishlists` table and account sync | Stored on the device only (localStorage) | DATABASE |
| `newsletter_subscribers` table | Sign-ups saved as `contact_messages` (subject "Newsletter subscription") | DATABASE |
| Coupons and offers validation | Display only | OFFERS_PROMOTIONS |
| Customer auth decision (D5: OTP / Google) | Email and password | SECURITY_ANALYTICS |
| Homestay and international inventory | Enquiry hand-off to the planner | CONTENT_DESTINATIONS / OPERATIONS_ADMIN |
| Verified reviews | The existing curated `Testimonials` component is shown unchanged. Its content, including the "from real trekkers" heading and star average, needs provenance confirmed by the owner | OPERATIONS_ADMIN |

## 8. Known issues and remaining work

- `AnnouncementBanner` is fixed at the top and sits over the header when an announcement is active (the same overlap existed with the old navbar). It needs a header offset when the banner shows.
- `PlanTrip`'s destination field still points at a `<datalist id="india-destinations">` that only existed inside the retired `SearchWidget`, so suggestions are empty there. Harmless; it could move to `DestinationSelector`.
- District placement for a few border peaks in the demo dataset is approximate (flagged in the file header).
- There are no automated tests yet. Vitest and Playwright belong to Phase 3 (foundations). The pure functions in `searchQuery.js` and `geography.js` are ready to unit-test.
- Original high-resolution media (132 MB) still ships in `public/`. Moving it to Storage or a CDN is plan stage 3.5.
- The custom cursor (an existing component) still hides the native cursor on desktop. The plan makes it a progressive enhancement later.

---

## 9. Priority Remediation Pass (26 November 2026 — Claude Review Fixes)

In response to [SECTOR_01_CLAUDE_REVIEW.md](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/reviews/SECTOR_01_CLAUDE_REVIEW.md), the following fixes were implemented by Antigravity / Gemini and verified against a production build (`npm run build`, 20.02s) and live Supabase-connected preview (`http://127.0.0.1:4173`, `.env.local` → `nyeuhreixmpajemmhhwb.supabase.co`):

| Finding | Resolution | Verification Status |
|---|---|---|
| **C1 + M5** (Realtime duplicate-channel crash & duplicate catalogue fetches) | Added `CatalogProvider` in `src/lib/catalog.js` and wrapped `<Routes>` in `src/app/AppRouter.jsx`; added unique topic suffix (`treks-live-${++channelSeq}`) and error handling in `src/lib/treks.js`; stabilized `AnnouncementBanner.jsx` Realtime mount. | ✅ Fixed & verified (Node channel test + 0 console errors on live Supabase-enabled `/` and `/search`). |
| **H3** (No public error boundary) | Added `PublicErrorBoundary` around `<Outlet />` in `src/app/AppRouter.jsx` with reload, WhatsApp, and phone fallback. | ✅ Fixed & built cleanly. |
| **H1** (Testimonials fixed `4.9 / 5` & `"verified reviews"` claim) | Removed `4.9 / 5` and `"verified reviews"` from `src/components/Testimonials.jsx`; relabelled `"Stories · Traveller feedback"`. | ✅ Updated in UI; owner still needs to confirm archive provenance or wire DB `testimonials`. |
| **H2** (Auth unverified + duplicate-email message + password recovery) | Configured `.env.local`; added `resetPassword` / `updatePassword` in `src/lib/auth.js` and `Forgot password?` UI + duplicate-email-safe notice in `AccountPages.jsx`. | ⚠ Partial: `/login`, `/register`, validation, and live invalid-login error verified; full signup/email-confirmation/logout blocked by `mailer_autoconfirm = false` & lack of test inbox/redirect allow-list check (see `docs/reviews/AUTHENTICATION_INTEGRATION_REPORT.md`). |
| **M1** (Activity count regex false positives) | Added explicit `activityTypes` per trek in `src/data/trekLocations.js`; updated `categoryConfig.js`, `searchQuery.js`, and `HomepageSections.jsx`. | ✅ Fixed & verified (`Night treks` = `2`, `Camping` = `6`, `Paragliding` = `On request`). |
| **M2** (About stats `10K+ / 500+ / 28+ / 20K+`) | Updated `src/components/StatsCounters.jsx` to display factual catalogue/site numbers (`25` Listed Trail Routes, `5` Nearby Heritage Stops, `2` Days Typical Weekend, `2024` Founded). | ✅ Fixed & verified on `/about`. |
| **M3** (`TrekModal` accessibility & scroll jump) | Added `Escape` close, initial focus on close button, `Tab` focus trap, and focus restore in `src/components/FeaturedTreks.jsx`; skipped scroll-to-top on `/experiences` ⇄ `/experiences/:slug` in `src/app/ScrollManager.jsx`. | ✅ Fixed & verified (`/experiences/kudremukh` focuses close button and closes on `Escape`). |
| **M4** (Low contrast empty field values) | Replaced `text-slate-400` / `placeholder:text-slate-300` with `text-slate-500` / `placeholder:text-slate-500` in `controls.jsx` and `DateSelector.jsx`. | ✅ Fixed & built cleanly. |
| **M6** (Unconfirmed marketing/offer claims) | Softened offer cards in `HomepageSections.jsx` (`"Planned seasonal promotions"`, `"Planned welcome offers... subject to launch terms"`), `"Certified trek leads"` in `HomeHero.jsx`, and `"regular departures"` in `InfoPages.jsx`. | ✅ Updated in UI; final owner copy sign-off still open. |
| **M7** (Sightseeing search ignores `TREK_NEARBY_MAP`) | Updated `matchExperiences` (`searchQuery.js`) to match `TREK_NEARBY_MAP` for attraction queries. | ✅ Fixed & verified (`/search?cat=sightseeing&attraction=att-hanging-bridge` → `5 experiences found`). |
| **M8** (Mobile hero fold & 768px tablet tab clip) | Reduced mobile hero padding in `HomeHero.jsx` and adjusted `AdventureCategoryTabs.jsx` alignment (`md:justify-center`, removed `snap-mandatory` clipping). | ✅ Fixed & verified (`768x1024`: `TREKKING` fully visible at `x=22.5`; `390x844`: `0` overflow). |
| **L1–L8** (`/register` 404, wishlist storage fallback, newsletter consent, drawer `useCallback`, `ProfileMenu` arrow keys & always-present combobox listbox, `ScrollManager` `location.key`, dark contrast, banner header offset) | Implemented across `AppRouter.jsx`, `AccountPages.jsx`, `wishlist.js`, `HomepageSections.jsx`, `MainHeader.jsx`, `ProfileMenu.jsx`, `DestinationSelector.jsx`, `ScrollManager.jsx`, `MainFooter.jsx`, and `AnnouncementBanner.jsx`. | ✅ Fixed (`/register` & dark contrast verified in browser; remaining items verified by build & code inspection). |
| **L9–L12** (Hero preload on inner routes, mixed CRLF/LF + unused legacy files, `BookingModal` fire-and-forget insert, `WhatsAppFloat` mobile focus overlap) | Deferred for dedicated cleanup / Phase 3 foundations. | ⏳ Open (low severity). |

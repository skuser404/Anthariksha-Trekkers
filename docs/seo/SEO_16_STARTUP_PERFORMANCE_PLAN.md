# SEO 16: Startup performance plan

Date: 21 December 2026. For the developer who implements it, and the owner who approves each part. **Nothing in this plan has been implemented.** Each part is a separate change. Each needs owner approval, its own branch from `review/seo-phase-2` (or from `main` after that is merged), and its own preview check (SEO_15 step 9).

It follows the three open items in SEO_10 §5: lower homepage sections, the homepage startup freeze, and the trek details dialog. None of the parts touches the database, SEO addresses, canonicals or the sitemap.

## 1. What the measurements show

All figures come from the local build of `d778a8e` with Staging data:
- **Profile:** phone, 390 px wide, CPU 4x slower, 1.6 Mbps and 150 ms.
- **Runs:** three for the timings, one for the profile and element counts.
- **Not field data:** these are lab figures, not Core Web Vitals.

### Homepage

- **Everything is drawn at once.** The homepage draws 20 sections as soon as the app starts. Only the first is on the first screen.

  | | Value |
  |---|---|
  | Elements inside `<main>` | 2,845 |
  | Of those, in the first section | 245 |
  | Pictures | 71 |
  | Page height | 29,230 px (about 35 phone screens) |
  | Largest sections | "Our most-requested treks" 529 elements, "Monuments, temples…" 288, "Seasonal Western Ghats Trails" 225, "Back in Bangalore by Monday" 223 |

- **One freeze of 2.4–2.8 s** happens after the scripts arrive (3.7–4.0 s). The loading screen goes at 6.0–6.5 s; its CSS fallback fades it out at 5.35 s anyway.
- **Where the CPU time goes (4x slowed, overlapping):** script calls 2.9 s, layout 1.9 s, layerize 1.5 s, style 1.5 s.
- **One line takes 1.17 s:** `AnnouncementBanner`'s height reading (`offsetHeight` inside `useLayoutEffect`). Reading a size forces the browser to lay out the whole new page there and then. Most of that time is the cost of laying out 2,845 elements, not the banner itself.
- **Framer Motion `measureScroll` takes 0.25 s.** `useScroll({ target })` measures its element on mount. On the homepage it is used by `HomeHero` and by `MountainParallax` (`src/design/motion.jsx`) inside `HomepageSections` and `DestinationExplorerCards`.
- **The main script is 833 KB, or 245 KB compressed.** It includes every homepage section, `BookingModal`, `CustomerAuthModal`, `CampaignPopup` and `CookieConsent`, all mounted on every page in `PublicLayout`.

### Trek page (`/experiences/kudremukh`)

- **How it renders:** the route renders `ExperiencesPage`, which is the full catalogue grid, plus `TrekModal` from `src/components/FeaturedTreks.jsx` on top. `TrekModal` is a fixed dialog (`z-[100]`, `aria-modal`, its own scroll area).
- **Timing:** the app is visible at 4.9–5.1 s. LCP is 7.0–7.5 s, and the LCP element is a paragraph inside the dialog, which appears and animates after the app starts.

## 2. Part A: draw lower homepage sections when they are needed

**Goal:** draw the first two visible sections at once and the rest shortly before they scroll into view. Visitors keep every section, the order set in Theme Studio and the CMS, all animations and all links.

**Steps:**

1. **Move shared constants out of the section file.** `PRIORITY_IDS` and `ATTRACTION_FOR_PLACE` are imported from `HomepageSections.jsx` by `ExperiencesPage.jsx` and `SearchPage.jsx`. Move them to `src/modules/design_team/home/homeConstants.js` and re-export them from the old file. Without this, splitting the file still pulls it into the main script.
2. **Add `DeferredSection.jsx`** in `src/modules/design_team/home/`. It shows a placeholder until the section is near the screen:
   - **Placeholder:** a `<div>` with the section's `id`, a reserved `min-height` per section key, and `content-visibility: auto` with `contain-intrinsic-size`.
   - **When it draws:** an `IntersectionObserver` with `rootMargin: '1200px 0px'` (about 1.5 phone screens ahead) renders the real section once and then disconnects. The section then stays drawn.
   - **Draw at once when:**
     - the address has a hash that names this section or anything after it (see step 5);
     - the page is restored to a scroll position below the section (back navigation);
     - `IntersectionObserver` is missing;
     - the visitor uses reduced motion (it doesn't help there).
3. **Split the code** with `React.lazy`. Split `HomepageSections.jsx` (12 sections), `TrendingSeasonalTreks`, `NewYear2027CampaignSection`, `DestinationExplorerCards` and the festival sections into chunks, for example `lazy(() => import('../home/HomepageSections.jsx').then((m) => ({ default: m.PopularTreks })))`. The `Suspense` fallback is the same placeholder, so nothing jumps.
4. **Change `HomePage.jsx`.** Keep the existing `renderedOrder` logic. Wrap only the sections after the first two visible ones (`index >= 2`) in `DeferredSection`. The hero and the next section stay as they are.
5. **Anchors.** `ScrollManager` retries a hash for 1.2 s (20 × 60 ms). `DeferredSection` reads `useLocation().hash`; if it names a section later in the order, that section and every one above it render at once, so the page height is right when the scroll happens.
6. **Placeholder heights.** Measure each section's height at 390 px and 1366 px on the built site, and keep them in one table in `DeferredSection.jsx`. A wrong height causes a layout shift when the section draws. The `content-visibility` fallback keeps scrolling smooth even when a height is a little off.

**Search engines.** The homepage's prerendered HTML already holds the full text and links of all sections, and crawlers read that first. When Google renders the page it uses a very tall window, so `IntersectionObserver` fires for every section. After release, confirm in Search Console URL Inspection (**View crawled page**, **HTML**) that the lower headings ("Questions trekkers ask before booking", "Before you lace up") are there.

**Tests:**
- **New `scripts/test_homepage_deferral.mjs`:**
  - `HomePage` wraps only sections from index 2 onward;
  - the shared constants come from `homeConstants.js`;
  - after the build, the main `index-*.js` no longer contains section-only text (for example `"Our most-requested treks"`);
  - every section key in `DEFAULT_HOME_KEYS` still renders after scrolling to the bottom.
- **`scripts/seo_preview_check.mjs --browser`:** homepage CLS stays at or below 0.1, the page still fits the phone width, and there are no script errors.
- **By hand:** `/#faqs` (or any section id) scrolls to the right place; going back from a trek returns to the same position; a Theme Studio section order still shows in that order.

**Expected effect (estimate, to be measured):** the first app render goes from about 2,850 elements to about 350–500. The 2.4–2.8 s freeze should fall well below 1 s at 4x CPU, and the main script should shrink by the moved sections. Measure with three runs before and after, as in §1.

**Risks:**
- Placeholder height mismatches; measure them.
- `whileInView` animations in sections still run, because they start when the section is drawn.
- `MountainParallax` in a deferred section measures only once drawn, which is an improvement.

## 3. Part B: reduce the startup freeze further

Part A gives the largest gain. These are smaller, independent changes, in order of value.

1. **Banner height without forcing layout.**
   - **Change:** in `AnnouncementBanner.jsx`, remove the synchronous `updateOffset()` call inside `useLayoutEffect`. Set `--ann-h` from the `ResizeObserver` callback using `entry.borderBoxSize[0].blockSize`, and keep the `resize` and `fonts.ready` updates.
   - **Why there is no visible jump:** `ResizeObserver` reports after layout and before paint, so the header gets its offset in the same frame.
   - **Fallback:** without `ResizeObserver`, keep the old reading.
   - **Test:** the existing banner check in `test_seo_performance.mjs` (keyed on `[bannerId]`) plus a check that no `offsetHeight` is read during the effect. On the preview, the banner must not cover the header on first paint (screenshot).
2. **Load the dialogs only when opened.**
   - **What:** `BookingModal`, `CustomerAuthModal` and `CampaignPopup` are imported directly in `AppRouter.jsx` and mounted on every page. Turn each into a small trigger that loads the real dialog with `lazy()` when it first opens.
   - **`CampaignPopup`:** it already waits for `load` and 1.6 s, so it can load its own code then.
   - **Size:** SEO_10 estimated about 80 KB for booking and sign-in.
   - **Tests:** the existing booking, sign-in and popup tests (`test_booking_consent_hardening`, `test_customer_auth`, `test_catalogue_coupons_campaigns`) must pass unchanged. On the preview, the popup must still open, close and lead to sign-in.
3. **Scroll-linked effects.** `HomeHero` uses `useScroll({ target })`, which is needed for the hero effect. Leave it; Part A removes the others from the first render.
4. **The loading screen (owner decision).**
   - **Now:** the splash in `scripts/prerender.mjs` (`.anth-boot-splash`) covers the ready, prerendered page until React replaces it or 5.35 s pass.
   - **Option 1:** keep it, but fade it at about 1.5 s instead of 5 s. Change `5s` in `anthSplashReveal`.
   - **Option 2:** show it only on `/control-room` and `/trek-lead`.

   Either one shows the prerendered page about 4 s earlier on a phone. It's a visual design choice, so it needs the owner's approval.

## 4. Part C: show trek details in the page on direct visits

**Goal:** when someone arrives at `/experiences/<trek>` directly (a Google result, a shared link or a refresh), show the details as a normal page. Clicking a trek card inside the site keeps today's dialog over the current page. The address, canonical, title, description and structured data stay the same.

**Steps:**

1. **Extract the content without changing behaviour.**
   - Move the body of `TrekModal` (the picture slideshow, meta, itinerary, gallery, inclusions, pick-up points, things to carry, FAQ, policies and booking button; `FeaturedTreks.jsx` lines about 455 to 910) into `TrekDetailContent({ trek, variant })`. `variant` is `'dialog'` or `'page'`.
   - `TrekModal` keeps its dialog frame, focus handling, Escape and close, and renders `TrekDetailContent variant="dialog"`.
   - All existing tests must still pass after this step alone.
2. **Add `TrekDetailPage.jsx`** in `src/modules/design_team/pages/`:
   - It renders `TrekDetailContent variant="page"` in the page flow, inside `Container`, with the breadcrumb, a single `<h1>` (the trek name) and an "All experiences" link.
   - It keeps `usePageTitle` and `trekMeta` exactly as `ExperiencesPage` uses them today.
   - There is no scroll lock, no `aria-modal` and no close button. This also removes the dialog's scroll-lock issues from the earlier review on direct visits.
3. **Change `ExperiencesPage.jsx`.**
   - When `slug` is set and the visit is direct (no `location.state.backgroundLocation`; use the existing `isBackgroundModalActive` from `experienceNav.js`), return `<TrekDetailPage>` instead of the grid plus dialog.
   - The unknown-trek message (`slug && !loading && !detail`) stays as it is.
   - An unknown trek keeps the noindex the raw HTML already has. Fixing SEO_09's `/experiences/<unknown>` note can be done here: render `noindex` with the "not found" message.
4. **In-site clicks stay as they are.** `ExperienceModalOverlay` and the `backgroundLocation` flow in `AppRouter.jsx` are not changed.
5. **Booking.** The booking button calls the same `BookingModal` opener in both variants.

**Tests that mention the dialog.** Read each before changing anything: `test_modal_nav_and_catalogue`, `test_phase2_trek_discovery`, `test_mobile_and_ui_redesign`, `test_kyatanamakki_ny27_static`, `test_ny27_static_availability`, `test_security_mascot_seasonal_protection`. Checks of the in-site dialog must keep passing unchanged. A check that says "a direct visit opens a dialog" describes the behaviour being replaced; change it only as part of this approved change, and say so in the commit message. Add checks for:
- a direct visit has one `<h1>`, no `aria-modal` and no scroll lock;
- clicking a card still opens the dialog, and Back closes it;
- the canonical and title are unchanged.

**Expected effect (estimate, to be measured):** the trek page's largest element appears with the app, at about 4.9–5.1 s in the local profile, instead of at 7.0–7.5 s. The catalogue grid (25 or more cards) is no longer drawn behind it.

**Risks:**
- Visitors who arrive by link no longer see the catalogue behind the trek. The "All experiences" link covers that.
- Styles written for the dialog's scroll area (`modal-scroll`) need page equivalents.
- Check every trek on the preview, because content length varies.

## 5. Order and approvals

| Order | Change | Approval needed | Notes |
|---|---|---|---|
| 1 | A: lower homepage sections | Owner | Largest gain, moderate risk (placeholder heights) |
| 2 | B1: banner height | Developer | Small and safe |
| 3 | C: trek details in the page | Owner (visible change for direct visitors) | Second-largest gain |
| 4 | B2: dialogs load when opened | Developer | Medium; touches booking and sign-in, so needs a full test run |
| 5 | B4: loading screen | Owner (design) | Biggest visible gain on phones, smallest code change |

For each change, do all of the following:
- **Before and after measurement:** take three runs of `/` and `/experiences/kudremukh` on the phone profile.
- **Tests:** the full test suite must pass (SEO_15 step 4).
- **Preview check:** `seo_preview_check.mjs --browser` on the preview.
- **No Production release** without its own approval.

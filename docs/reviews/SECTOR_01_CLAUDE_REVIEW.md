# Sector 01 — DESIGN_TEAM · Independent Review (Claude)

| | |
|---|---|
| **Project / chart** | Anthariksha Trekkers · ANTHARIKSHA_MASTER_CONTROL |
| **Sector** | 01 — DESIGN_TEAM |
| **Reviewer role** | Independent senior frontend reviewer and QA |
| **Review date** | 26 November 2026 |
| **Repository** | `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers` (uncommitted working tree on `main` @ `6e05303`) |
| **Mode** | Read-only. No source, dependency or git changes. This file is the only one written. |
| **Recommendation** | **Not ready for approval.** One CRITICAL and three HIGH findings are open (§3). Final approval rests with ChatGPT. |

> **A note on independence.** The implementation was produced in an earlier Claude session, and this review was also done by Claude. Every claim below was re-checked against the code, a fresh build, scripted reproductions and the running app. Nothing was taken from the implementation report on trust.

---

## 1. Scope and method

1. **Documents read.**
   - `docs/01-repository-assessment.md`
   - `docs/02-architecture-and-implementation-plan.md`
   - `docs/sectors/SECTOR_01_DESIGN_TEAM.md`

   **No agent-protocol or master-chart file exists in the repository or in `E:\AT WEBSITE\`.** Those documents could not be reviewed. They should be added under `docs/`.
2. **Git state.**
   - 10 modified files: `index.html`, `package.json`, `package-lock.json`, `src/App.jsx`, `ContactSection.jsx`, `DriveImage.jsx`, `FeaturedTreks.jsx`, `PlanTrip.jsx`, `tailwind.config.js`, `vite.config.js`.
   - New: `docs/`, `public/images/web/`, `src/app`, `src/data`, `src/design`, `src/modules`, and six files in `src/lib`.
   - Nothing is committed.
3. **Code review.** Every new or changed file under `src/app`, `src/design`, `src/modules/design_team`, `src/lib` and `src/data`, plus the reused legacy components.
4. **Builds.** Ran `npm run build` twice. Both passed.
5. **Runtime checks.** Vite dev server (`127.0.0.1:5175`) in Chrome. Supabase was not configured, so the site ran in static mode.
   - Desktop 1440 px.
   - Header at 1024, 1100 and 1280 px (iframes).
   - Mobile at 390 and 360 px (iframes).
6. **Scripted reproduction.** Ran the repo's installed `@supabase/realtime-js@2.106.1` from Node, with no network, for finding C1.
7. **Data checks.**
   - Compared the catalogue in `src/data/trekCatalog.js` with `git show HEAD:src/components/FeaturedTreks.jsx`.
   - Inspected activity-keyword matches.
   - Recomputed the testimonial average.
   - Measured contrast.
8. **Tests.** `package.json` has no `test` script, and no Vitest, Jest, Playwright or ESLint binaries are installed. **No automated tests exist to run.**

---

## 2. Verified features

| Area | Result | Evidence |
|---|---|---|
| Production build | ✅ | `✓ 1956 modules transformed … built in 13.10s`. Main chunk `index-*.js` 163.99 kB (gzip 51.18 kB). Inner pages and admin are separate chunks. |
| Admin code-split, admin untouched | ✅ | `src/App.jsx` lazy-loads `AdminRouter`. `/control-room` rendered the existing "Setup required" screen. `src/admin/*` is unmodified. |
| Router and pages | ✅ | `src/app/AppRouter.jsx:66-77`: `/`, `/search`, `/experiences`, `/experiences/:slug`, `/destinations`, `/explore`, `/offers`, `/about`, `/contact`, `/wishlist`, `/login`, `*`. Every header and footer link resolves. |
| Header and mobile drawer | ✅ | Desktop nav fits at 1024 px (nav ends at x=762, wishlist starts at 777) and above. The drawer opens with focus on Close, traps Tab and lists every link. |
| Six category tabs | ✅ | WAI-ARIA tabs with roving tabindex. ←/→ moved HOMESTAYS → EXPLORE → INTERNATIONAL, with focus following and the field set changing each time. |
| Fields per category match the brief | ✅ | **Trekking:** Destination, Date, Travellers, Country, State, District, Specific trek, Difficulty. **Activities:** type, destination, date, participants, budget. **Sightseeing:** country, state, city, attraction, date, visitors. **Homestays:** destination, check-in, check-out, guests and rooms. **Explore:** destination, category, budget, date. **International:** country, region, city, destination, departure and return, travellers. See `search/fields/index.jsx`. |
| Cascading destinations | ✅ | Picking "Mullayanagiri" filled India / Karnataka / Chikkamagaluru. Nepal → three provinces → Lukla works. Demo data is isolated in `src/data/demo/geography.demo.js` (`status: 'DEMO'`) and is reached only through `src/lib/geography.js`. The UI shows a demo-data notice. |
| Validation | ✅ | Empty submit gives an inline error, focuses the field and announces it through a live region. A return date before departure gives "Return date must be after departure." Past dates are blocked. Check-out must be after check-in. Rooms can't exceed guests. |
| Search results | ✅ | Results load from URL parameters (shareable). Trekking at Mullayanagiri gives 1 result. International shows an honest "planned on request" state. |
| Planner hand-off | ✅ | "Send this request to our planners" opens `/contact#plan`, prefilled with type, destination, dates and people. |
| Trek detail URLs | ✅ | `/experiences/kudremukh` opens the existing `TrekModal`. Direct links work. An unknown slug shows "That experience isn't listed". See M3 for accessibility gaps. |
| Catalogue moved verbatim | ✅ | The `treks` array and the `IMG` map are byte-identical to HEAD after normalizing line endings (38,261 characters each). |
| **Prices not fabricated** | ✅ | Cards use `t.price ?? TREK_PRICES[id]` (`lib/catalog.js`). `lib/treks.js` is unchanged from HEAD. "Per person" matches the existing booking modal ("Listed price: ₹X / person"). |
| **Ratings not fabricated (on cards)** | ✅ | Only the DB `treks.rating` column is used. The static catalogue has none, so no rating badges render. (Testimonials are different: see H1.) |
| **Departure dates not fabricated** | ✅ | `useUpcomingDepartures` (`lib/catalog.js:90`) reads only real `batches` rows. The generated weekend fallback isn't used. Cards say "Dates on request". |
| **Offers not fabricated as live** | ✅ | The "Offer" / "Live now" label requires `offerPrice < price`, set by an admin. Every other offer type is "Coming soon" (wording: see M6). |
| Planner and contact persistence | ✅ (code); ⚠ not tested live | `PlanTrip.jsx:69-79` and `ContactSection.jsx:23-39` show success only after a successful insert. Static mode was confirmed at runtime to show "Online requests are unavailable…". Not exercised against a live database. |
| Image optimization | ✅ | 26 WebP files and 1 PNG in `public/images/web/` (4.5 MB). Every checked URL returned 200 with no broken images. Originals untouched. |
| Responsive layout | ✅ (with notes) | No horizontal overflow at 1024, 1100, 1280, 390 or 360 px (scroll width ≤ viewport width). See M8 and L12. |
| Console | ✅ | No errors on `/`, `/search`, `/destinations`, `/explore` and `/experiences` in static mode. |

---

## 3. Findings

### CRITICAL

#### C1 — With Supabase configured, the homepage and `/search` are expected to crash (blank page)

- **Where:**
  - `src/lib/treks.js:94`: `supabase.channel('treks-live').on('postgres_changes', …).subscribe()` runs inside `useLiveTreks`.
  - That hook runs once per `useCatalog()` call (`src/lib/catalog.js:121`).
  - The homepage mounts two consumers: `pages/HomePage.jsx:15` and `search/AdventureSearchPanel.jsx:27`. `/search` also mounts two: `pages/SearchPage.jsx:37` and the panel.
- **Cause:**
  - `RealtimeClient.channel()` in the installed realtime-js returns the **existing** channel for a topic that is already registered (`node_modules/@supabase/realtime-js/dist/main/RealtimeClient.js:343-355`).
  - `RealtimeChannel.on()` throws if the channel is already joining or joined (`RealtimeChannel.js:389-395`).
  - There is no error boundary on the public tree. Only `src/admin/AdminRouter.jsx` has one. An exception thrown in a `useEffect` therefore unmounts the whole app.
- **Reproduction (done, no network needed):**
  ```
  consumer 1 subscribed, state: joining
  consumer 2 THROWS: cannot add `postgres_changes` callbacks for realtime:treks-live after `subscribe()`.
  ```
  In the app: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` and open `/`. A blank page and this error in the console are expected. (Not run in a browser here, because there is no `.env`. The mechanism is reproduced with the exact library version.)
- **Side effect:** each consumer's cleanup calls `removeChannel` on the shared channel, which also tears down realtime for the other consumers.
- **Why it was missed:** every Sector 01 test ran in static mode, where `supabaseEnabled` is false and this code never runs.
- **Recommended fix:**
  - Load the catalogue once: a `CatalogProvider` (React context) at the layout level, with one `treks` subscription and one `batches` query.
  - Alternatively, use a unique channel name per subscriber.
  - Add an error boundary around `<Outlet />` in `PublicLayout`.
  - Re-test with a staging Supabase project before approval.

### HIGH

#### H1 — Testimonials show a fixed, unverifiable star average and "verified reviews" claim

- **Where:**
  - `src/components/Testimonials.jsx:99`: "Reviews · From real trekkers".
  - `:112`: a hard-coded `4.9 / 5`.
  - `:114`: "`{reviews.length}+ verified reviews`".
  - Twelve reviews are hard-coded with names, dates and ratings (`:4-90`).
- **Rendered on:** homepage section K (`HomepageSections.jsx:356`) and the About page (`InfoPages.jsx:33`).
- **Issues:**
  - The listed ratings average **4.83**, not 4.9. The literal doesn't even match its own data.
  - Nothing verifies the reviews. The `public.testimonials` table exists in `supabase/SETUP_ALL.sql:234` but the component doesn't read it, and nothing links a review to a booking.
  - This conflicts with the brief's "Do not invent ratings, reviews…". The Sector 01 report calls it "needs provenance confirmed", which understates the problem.
- **Fix:**
  - Remove the fixed average and the word "verified".
  - Either read from the `testimonials` table (owner-curated, labelled "Traveller stories") or hide the section until verified reviews exist (DATABASE / OPERATIONS_ADMIN).
  - The owner must confirm where the 12 reviews came from.

#### H2 — Login / Register have not been verified against Supabase

- **Where:**
  - `src/lib/auth.js:38-45` (`signUp` with `emailRedirectTo: ${origin}/login`).
  - `pages/AccountPages.jsx:67` (`exchangeCodeForSession`).
  - Client settings: `detectSessionInUrl: false`, PKCE (`src/lib/supabase.js:13-15`).
- **Status:** no `.env` on this machine, so **no sign-in, sign-up or confirmation flow was executed**. No authentication results are claimed here. Static mode correctly shows "Accounts aren't available here yet".
- **Risks to verify on staging:**
  1. `/login` must be in the Supabase Auth redirect allow-list, or confirmation links fall back to the Site URL.
  2. The PKCE code exchange only works in the same browser that started sign-up.
  3. With email confirmation on, Supabase returns no session (and, for an already-registered address, an obfuscated user). The page then says "We've sent a confirmation link", which can mislead in the duplicate-email case.
  4. Customers and admins share one auth project and storage key (`anth-auth`). That's acceptable, but it must be tested with the admin role check.
  5. **Process:** customer sign-in method is decision **D5 (⚑, owner approval)** in `docs/02 §1`. It is still unapproved, yet public email/password self-registration was implemented.
- **Fix:** get the owner's decision on D5, then run sign-up, confirmation, sign-in and sign-out on a staging project and record the results.

#### H3 — No error boundary on the public site

- **Where:** `src/app/AppRouter.jsx` (`PublicLayout`).
- **Issue:** any render or effect error, C1 included, blanks the entire site with no fallback or contact information.
- **Fix:** add an error boundary around the routed content with a branded fallback (phone and WhatsApp).

### MEDIUM

#### M1 — Activity counts include false positives

- **Where:** `search/categoryConfig.js:82-91` regexes run against `summary` (`lib/catalog.js:84`). Used by homepage section F (`HomepageSections.jsx:165`) and by Activities search.
- **Reproduced matches:**
  - **Kudremukh** counts as **Camping** because its highlight reads "…no rough **camp**ing", and as a **Night trek** because of "Homestay **night**".
  - **Kurinjal** counts as Camping ("Bhagavathi Nature **Camp** start").
  - **Coorg** counts as Camping ("Dubare Elephant **Camp**").
  - **Manali** counts as Paragliding, which is an optional on-site add-on.
  - So "Night treks 3" and "Camping 5" overstate the real inventory.
- **Fix:** tag activity types explicitly per trek (for example `activityTypes` in `trekLocations.js`, later a DB field) instead of keyword matching. Until then, drop the counts.

#### M2 — About page repeats unverified business statistics

- **Where:** `src/components/StatsCounters.jsx:4-7` ("10K+ Happy Trekkers", "500+ Successful Expeditions", "28+ Trekking Destinations", "20K+ Memories Captured"), rendered at `InfoPages.jsx:29`.
- **Issues:** these are fixed numbers. "28+ destinations" doesn't match the 25 listings, and the JSON-LD in `index.html` gives founding year 2024.
- **Fix:** the owner must confirm or replace the figures, or derive them from data.

#### M3 — The routed trek detail view (reused `TrekModal`) is not accessible as a dialog

- **Where:** `src/components/FeaturedTreks.jsx:353` (`TrekModal`), opened from `pages/ExperiencesPage.jsx`.
- **Reproduction:**
  1. Open `/experiences` and choose any card.
  2. Press Escape. The modal stays open (`afterEsc: /experiences/kudremukh`).
  3. `document.activeElement` is `BODY`, so focus never moves into the dialog, and there is no focus trap.
  4. Also, `ScrollManager.jsx:15-34` scrolls the page behind the modal to `0` when the path changes (seen through the translucent backdrop). Position is restored only by the browser's history restoration on close.
- **Fix:**
  - Add Escape-to-close, initial focus, a focus trap and focus return to `TrekModal` (or wrap it).
  - Make `ScrollManager` skip `/experiences` → `/experiences/:slug` transitions.

#### M4 — Empty field values have low contrast and an off-palette colour

- **Where:** `search/controls.jsx:50` and `search/DateSelector.jsx:40` use `text-slate-400` for unselected values ("Any country", "Select the level above", "dd-mm-yyyy").
- **Issues:**
  - `slate-400` isn't in the custom palette, so Tailwind's default `#94a3b8` is used. It measures **2.56:1** on white.
  - Placeholders (`controls.jsx:35`, `placeholder:text-slate-300`) measure **2.18:1**.
  - These strings carry meaning: they are the current value of each field.
- **Fix:** use `slate-500` (5.6:1) for empty values, and keep the lighter tone only for genuinely disabled controls.

#### M5 — Catalogue data is fetched once per consumer

- **Where:** same root cause as C1.
- **Issue:** each `useCatalog()` triggers `treks select *` and a `batches` query, so the homepage and `/search` fetch twice. This compounds with C1.
- **Fix:** a single provider, as in C1.

#### M6 — Marketing and offer promises need owner confirmation

- **Offer types shown as "Coming soon"** (`HomepageSections.jsx:281-335`): "Monsoon & winter specials" (`:300`), "Welcome offer for first-timers … applied and checked at checkout once online booking launches" (`:318`), weekend deals and region spotlights. No discount is applied, but these are public commitments.
- **New hero and About claims:**
  - "Trek leads on every departure" (`HomeHero.jsx:63`). The existing meta description only says "Certified leads".
  - "We lead small groups … every weekend … homestay hosts who know the villages" (`InfoPages.jsx:25`).
- **New editorial guidance:** `ExplorePage.jsx`, the difficulty definitions and the packing list.
- **Fix:** the owner approves or edits the copy, or each unconfirmed offer type is hidden.

#### M7 — Sightseeing search ignores the existing attraction-to-trek map

- **Reproduction:** `/search?cat=sightseeing&attraction=att-hanging-bridge` returns "0 experiences found / No listed experiences match".
- **Issue:** `src/lib/explorePlaces.js` (`TREK_NEARBY_MAP`) already links the hanging bridge to Kudremukh, Kurinjal, Bandaje, Ettina Bhuja and Ballalarayana Durga.
- **Where:** `search/searchQuery.js:213` matches on `placeId` ancestry only.
- **Fix:** include treks whose `TREK_NEARBY_MAP` entry contains the attraction's slug.

#### M8 — Visual sign-off items (see §5)

- **Mobile:** the hero pushes the first search field to about y=660 px on a 390 px-wide viewport, so on short phones (iPhone SE, 667 px) the fields sit at or below the fold (`HomeHero.jsx:36`, `:69`).
- **Tablet (768 px):** the category row can start scrolled with "TREKKING" cut to "ING", and nothing hints that more tabs exist (`AdventureCategoryTabs.jsx:45`; see screenshot `03-home-mobile-tablet.jpg`).

### LOW

| # | Finding | Where | Fix |
|---|---|---|---|
| L1 | `/register` returns 404. Register is only a tab on `/login`. | `app/AppRouter.jsx:76-77` | Add a `/register` route that opens the Register tab |
| L2 | When localStorage is blocked, the wishlist keeps only the last item, because `toggle` rebuilds from storage each time | `lib/wishlist.js:47-52` | Build from in-memory state when storage fails |
| L3 | Newsletter collects name and email with no privacy notice or consent text, and stores them in `contact_messages` with no dedupe or unsubscribe | `HomepageSections.jsx:400+` | Add a notice and a privacy link; add a dedicated table (DATABASE) |
| L4 | The drawer effect depends on an inline `onClose`, so it re-runs on every header render (focus jumps back to Close) | `header/MainHeader.jsx:150` | Use `useCallback` for `onClose`, or a ref |
| L5 | `ProfileMenu` has `role="menu"` but no arrow-key navigation. The combobox's `aria-controls` points to a listbox that only exists when open. | `header/ProfileMenu.jsx:52`, `search/DestinationSelector.jsx:109` | Add arrow keys; always render the listbox (hidden) |
| L6 | Clicking a footer category link while already on `/#search` doesn't re-scroll (the effect only fires when the hash changes) | `footer/MainFooter.jsx:75`, `app/ScrollManager.jsx` | Also key the effect on `location.key` |
| L7 | Small-text contrast: "On request" on forest 4.35:1; footer credit labels 3.4–3.9:1 at 10–10.5 px | `HomepageSections.jsx:165`, `MainFooter.jsx:115-122` | Raise the opacity to ≥ /60 |
| L8 | `AnnouncementBanner` (fixed, `z-[55]`) covers the header (`z-50`) when active. Pre-existing. | `components/AnnouncementBanner.jsx:79`, `MainHeader.jsx:36` | Offset the header when the banner is shown |
| L9 | The hero image is preloaded on every route | `index.html:44` | Preload only on `/`, or accept it |
| L10 | Mixed line endings: new files are LF, the repo is CRLF with `core.autocrlf=true`. Legacy components that are no longer used (Navbar, Hero, SearchWidget, Footer, Batches, Journal…) are retained. | — | Normalize on commit; schedule a dead-code cleanup |
| L11 | The `BookingModal` enquiry insert is still fire-and-forget, so a failed save is silent. Pre-existing; WhatsApp is the real channel. | `components/BookingModal.jsx:57-70` | Log failures to the admin, or retry |
| L12 | The floating WhatsApp button overlaps form fields at the bottom of mobile screens. Evidence screenshots were taken in iframes (369 px usable), not with device emulation. | `components/WhatsAppFloat.jsx`; `docs/sectors/screenshots/*` | Hide or offset the button while the panel is focused; re-test on real devices |

---

## 4. Outstanding items from the brief: status

| Item | Status |
|---|---|
| Login/Register not verified against Supabase (no `.env`) | **Confirmed open.** No credentials were used or invented. See H2. Also blocked on C1, because the homepage is expected to crash once Supabase is configured. |
| MakeMyTrip screenshot unavailable, so visual sign-off is needed | **Confirmed open** (§5) |
| Testimonials and average ratings need source verification | **Confirmed, and worse than reported:** a fixed 4.9 that doesn't match the data's 4.83, plus a "verified reviews" label (H1) |
| Wishlist uses device storage | **Confirmed, and disclosed in the UI** ("Saved on this device only"). Needs a `wishlists` table (DATABASE). L2 edge case. |
| Newsletter uses `contact_messages` | **Confirmed** (`HomepageSections.jsx`). Works, but with no consent text or dedupe (L3). Needs `newsletter_subscribers`. |
| Homestay and international listings unavailable | **Confirmed, and handled honestly:** explicit notices plus the planner hand-off. No fake inventory. |
| No Playwright setup | **Confirmed.** No test runner of any kind exists. Nothing automated was run. The pure functions in `searchQuery.js` and `geography.js` are good first unit-test targets. |

---

## 5. Visual sign-off requirements (owner)

The owner should review these, preferably on a real phone, tablet and laptop:

1. **Reference fidelity:** the category-first pattern (icon tabs in a white card overlapping the hero, a pill "Search Adventures" button), against the MakeMyTrip screenshot that was never received.
2. **Brand:** the palette remapped to forest / sand / mist with ember CTAs, and the new "Anthariksha / TREKKERS" wordmark lockup (`header/BrandLogo.jsx`) next to the existing logo.
3. **Mobile first screen:** whether the search fields should be visible without scrolling (M8).
4. **Copy:** hero claims, About intro, offer types, difficulty guide and packing list (M6).
5. **Content to keep or remove:** testimonials (H1) and statistics (M2).
6. **Retired sections:** the old homepage sections that are no longer shown (marquee, parallax break, CTA banner, departures table) and whether any should return.

---

## 6. Build and test evidence

```
> vite build
✓ 1956 modules transformed.
dist/assets/index-Dj-9rzoP.js   163.99 kB │ gzip: 51.18 kB
✓ built in 13.10s
```

```
# scripts available
"dev": "vite", "build": "vite build", "preview": "vite preview"     → no test/lint script
# node_modules/.bin                                                  → no vitest/jest/playwright/eslint
```

```
# C1 reproduction with installed @supabase/realtime-js 2.106.1
consumer 1 subscribed, state: joining
consumer 2 THROWS: cannot add `postgres_changes` callbacks for realtime:treks-live after `subscribe()`.
```

```
# Catalogue integrity vs HEAD (EOL-normalized)
treks array identical: true 38261 38261 · IMG identical: true
```

```
# Contrast
slate-400 #94a3b8 on white 2.56 · slate-300 #A9B2AC on white 2.18
white on ember-600 5.21 · "On request" (sand/50 on forest-900) 4.35 · footer label (sand/40) 3.38
```

**Runtime checks (static mode, Chrome):**

- Escape on `TrekModal`: not handled. Focus after open: `BODY`.
- `/register` returns the 404 page ("This trail doesn't exist").
- A sightseeing search for the hanging bridge returns 0 experiences.
- Experiences scroll: 1500 before → 0 while the modal is open → 1500 after closing.
- Header fits at 1024, 1100 and 1280 px. No horizontal overflow at 360 or 390 px.
- No console errors on five routes.

---

## 7. Recommended order of corrections

1. **C1 + M5 + H3:** a single `CatalogProvider` and a public error boundary, then a smoke test against a staging Supabase project.
2. **H1:** fix or remove the testimonial average and the "verified" wording, pending the owner.
3. **H2:** owner decision on D5, then an auth test on staging, with results written into the sector doc.
4. **M1, M3, M4, M7:** fix accessibility and data accuracy.
5. **M2, M6, M8 and §5:** owner content and visual sign-off.
6. LOW items as polish.

**Sector 01 status per this review: NOT APPROVED. Corrections required.** Approval authority: ChatGPT.

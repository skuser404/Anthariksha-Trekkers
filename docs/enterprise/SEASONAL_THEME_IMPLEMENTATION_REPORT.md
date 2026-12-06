# Seasonal Theme Implementation Report — Automatic + Manual Festival Website Themes

**Date:** 6 December 2026
**Scope:** the brief "Complete Automatic + Manual Festival Website Theme Implementation" (Christmas and Pongal reference designs)
**Status:** implemented in the working tree and verified locally. **Nothing has been committed, pushed or deployed.** The new staging SQL (steps 41 and 42) is **written but not run** on staging or production.

---

## 1. Summary

| Area | Result |
|---|---|
| Festival look | Whole-site transformation: contact bar, festive header with garland, illustrated hero (headline, accent line, ribbon, chips, buttons, original SVG artwork), search panel, category cards, state band, card accents, button colours, footer art, particles. Desktop, tablet and phone. |
| Catalogue | 46 editions plus the default Forest Standard. Makar Sankranti and Gudi Padwa added. Every edition has its own design recipe; no two share the same design and hero composition. |
| Automatic activation | Decided on the **server clock in Asia/Kolkata (IST)** by `public.get_site_theme_state()` (step 41). Fixed-date festivals repeat every year; movable festivals activate only on admin-confirmed dates; overlaps resolve by priority; fallback to Forest Standard. |
| Manual control | Time-boxed manual override (required expiry, default 7 days, maximum 90), Return to Automatic, Pause Automatic (≤ 30 days), Restore Default, Rollback. **No permanent override is possible.** |
| Theme Studio | Live mode panel, festival calendar editor, confirmed dates, upcoming events with overlap explanations, festival design fields, Publish Draft, device / comparison previews, preview of scheduled windows, history with the acting admin. |
| Security | Super administrator + step-up MFA + audit log + theme history on every change; RLS with no direct table writes; the public function returns no admin-only fields. |
| Tests | All suites pass (section 8). Scheduler suite 28/28 including the SQL-vs-JavaScript comparison in a local PGlite simulation. |
| Builds | `build:staging` and `build:production` succeed (build only, nothing deployed). |
| Browser | Public site verified in headless Chromium against the local staging build (25 routes + 7 detail pages, 4 widths). Theme Studio verified in a local browser harness with stubbed data — **not** with a real admin sign-in. |

---

## 2. Files changed

Paths are relative to the repository root. Several modified files also carry earlier, unrelated uncommitted work; only the festival-theme changes are described here.

### New files

| File | Purpose |
|---|---|
| `src/lib/themeSchedule.js` | IST scheduler shared by the website and the Studio: calendar occurrences, the resolver (the same rules as the SQL function), validators (manual override, pause, event window), strict parsing of the server answer, plain-language descriptions. |
| `src/lib/festivalDesigns.js` | 46 festival design recipes: sky, sun/moon, ridges, middle ground, ground, garland, props, palette, footer art, category cards, hero chips, particles. |
| `src/modules/themes/FestivalScene.jsx` | Composes a recipe into one original SVG scene (split, centred, panorama, and a phone "stage"). |
| `src/modules/themes/FestivalSceneHero.jsx` | Festival homepage hero: ribbon, headline + accent line, chips, two buttons, artwork, overlapping search panel. |
| `src/modules/themes/FestivalHomeSections.jsx` | Festival category cards (8, one featured, real routes only) and the state band. |
| `src/modules/themes/festival/layers.jsx`, `props.jsx`, `ornaments.jsx`, `sceneColours.js`, `shared.js` | Scene layers, festival props, garlands / band art / footer art / icons / particles, contrast-checked colour helpers. |
| `src/admin/modules/ThemeAutomationPanels.jsx` | Studio panels: `LiveModePanel`, `CalendarEntryEditor`, `UpcomingEventsList`, `FestivalDesignFields`, IST date helpers, `nextThemeChange`. |
| `ANTHARIKSHA_STAGING_SQL/41_SEASONAL_THEME_AUTOMATION_MIGRATION.sql` | Staging-only migration (section 4). Not run. |
| `ANTHARIKSHA_STAGING_SQL/42_SEASONAL_THEME_AUTOMATION_VERIFICATION.sql` | Staging-only verification, 19 PASS/FAIL checks, rolled back at the end. Not run. |
| `scripts/generate_theme_calendar_seed.mjs` | Generates the step 41 calendar seed from the website catalogue (so SQL and website cannot drift). |
| `scripts/test_theme_scheduler.mjs` | Scheduler suite (28 tests). |
| `scripts/test_festival_scenes.mjs` | Festival artwork, contrast and Theme Studio suite (15 tests); `npm run test:festival`. |
| `docs/enterprise/SEASONAL_THEME_IMPLEMENTATION_REPORT.md` | This report. |

### Modified files

| File | Change |
|---|---|
| `src/lib/theme.js` | Applies the server decision (`get_site_theme_state`), keeps a validated local cache (format v2) for the first paint, re-checks at the server's next change time, every 5 minutes and when the tab becomes visible; cross-tab refresh after a Studio action (window event + `BroadcastChannel`, nothing stored); admin preview slots A/B; festival data attributes and CSS variables. Falls back to the older `site_themes` rules when step 41 is not installed. |
| `src/lib/themeCore.js` | Re-exports the scheduler; `festivalPaletteVariables` with automatic contrast correction; preview slot keys; cache v2 serialiser / reader. |
| `src/lib/themeCatalog.js` | 46 editions (Makar Sankranti and Gudi Padwa added), each linked to a design recipe and hero composition. |
| `src/modules/themes/ThemeHeroLayouts.jsx` | Hands the homepage hero to `FestivalSceneHero` when a festival design with an illustrated composition is live. |
| `src/modules/design_team/header/MainHeader.jsx` | Festive header: contact bar from the CMS (desktop/tablet), festival header colour, "Book a Trek" button, garland under the header. |
| `src/modules/design_team/footer/MainFooter.jsx` | Festival footer art strip and tint. |
| `src/modules/design_team/pages/HomePage.jsx` | Festival category cards and state band in the section order. |
| `src/modules/design_team/search/AdventureSearchPanel.jsx` | `data-search-submit` hook so the search button takes the festival colour. |
| `src/modules/design_team/cards/ExperienceCard.jsx`, `src/modules/destination_discovery/components/DestinationCard.jsx` | Thin decorative accent strip in festival colours. No festival badge on cards: a draft badge implied a festival package or offer that does not exist and was removed. |
| `src/index.css` | Festival block: `fx-*` classes, header offset (`--anth-header-extra`), veils for readable hero text, motion that stops under `prefers-reduced-motion`. All rules are scoped to `body.public-site`. |
| `tailwind.config.js` | Header offset includes the festival contact bar. |
| `src/admin/modules/ThemeStudioView.jsx` | Theme Studio changes (section 6). |
| `scripts/test_seasonal_experience_engine.mjs` | Catalogue count 44 → 46. |
| `scripts/test_site.mjs` | BookingModal legal test extended (7 lines added, nothing removed or skipped) to also check the Privacy Notice acknowledgement the modal now asks for. The existing Terms + Cancellation assertions are unchanged and pass. |
| `package.json` | `test:festival` script. |
| `ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md` | Steps 41 → 42 entry. |

---

## 3. Themes

### 3.1 Completed

All 46 editions have a complete, distinct design (original vector artwork — no photos, logos or third-party art copied). Composition `off` keeps the photographic hero layout (seasonal and tourism campaigns) with the festival palette, garland, contact bar, category cards, state band and footer art; an admin can switch any edition to an illustrated composition in the Studio.

| Edition | Design | Hero composition | Automatic rule (seed) | Priority |
|---|---|---|---|---|
| Christmas Wonderland | Christmas pine wonderland at dusk | split | 18 Dec, 9 days | 82 |
| Christmas Snowfall | Alpine snowfall — glacier blue | panorama | 20 Dec, 7 days | 84 |
| Christmas Luxury Celebration | Christmas luxury — burgundy and gold | centred | 22 Dec, 5 days | 86 |
| New Year Celebration | New Year first sunrise | centred | 1 Jan, 4 days | 88 |
| New Year Countdown | New Year countdown — midnight fireworks | centred | 28 Dec, 4 days | 92 |
| Christmas + New Year Grand Celebration | Christmas & New Year holiday village | split | 20 Dec, 14 days | 95 |
| Winter Himalayan Adventure | Himalayan winter base camp | panorama | manual / schedule only | 76 |
| Pongal Harvest Celebration | Pongal harvest — village courtyard | split | 14 Jan, 4 days | 85 |
| **Makar Sankranti Kites** (new) | Makar Sankranti — kites over the fields | panorama | admin-confirmed dates | 80 |
| Republic Day | Republic Day — tricolour ridge | centred | 25 Jan, 3 days | 90 |
| Maha Shivaratri | Maha Shivaratri — moonlit hill shrine | centred | admin-confirmed dates | 83 |
| Holi — Festival of Colours | Holi — colour clouds over the meadow | split | admin-confirmed dates | 81 |
| Ugadi | Ugadi — mango-leaf toran and neem | split | admin-confirmed dates | 72 |
| **Gudi Padwa** (new) | Gudi Padwa — gudi over the Sahyadri forts | centred | admin-confirmed dates | 71 |
| Baisakhi | Baisakhi — golden wheat harvest | panorama | admin-confirmed dates | 70 |
| Ram Navami | Ram Navami — temple flags at dawn | split | admin-confirmed dates | 70 |
| Eid Celebration | Eid — crescent moon and lanterns | centred | admin-confirmed dates | 78 |
| Buddha Purnima | Buddha Purnima — full moon and lotus | panorama | admin-confirmed dates | 72 |
| Independence Day | Independence Day — kites and tricolour | centred | 13 Aug, 5 days | 91 |
| Onam Harvest & Pookalam | Onam — pookalam by the backwaters | split | admin-confirmed dates | 82 |
| Raksha Bandhan | Raksha Bandhan — rakhi threads | split | admin-confirmed dates | 71 |
| Janmashtami | Janmashtami — peacock feather and flute | centred | admin-confirmed dates | 73 |
| Ganesh Chaturthi | Ganesh Chaturthi — modak and marigold | split | admin-confirmed dates | 79 |
| Navratri Celebration | Navratri — garba lamps and dandiya | centred | admin-confirmed dates | 80 |
| Dussehra / Vijayadashami | Dussehra — illuminated palace procession | panorama | admin-confirmed dates | 84 |
| Diwali | Diwali — diyas, rangoli and lanterns | split | admin-confirmed dates | 93 |
| Gandhi Jayanti | Gandhi Jayanti — khadi and charkha | panorama | 2 Oct, 2 days | 75 |
| Christmas Pine & Mist | Christmas Eve homestay glow | split | 24 Dec, 3 days | 80 |
| Spring Adventure | Spring — blossoms on the trail | off | manual / schedule only | 65 |
| Summer Escape | Summer — bright meadows and lakes | off | manual / schedule only | 65 |
| Monsoon Trekking | Monsoon — mist, rain and green valleys | off | manual / schedule only | 87 |
| Autumn Exploration | Autumn — amber leaves and clear ridges | off | manual / schedule only | 66 |
| Winter Wonderland | Winter cloud sea above the Ghats | off | manual / schedule only | 74 |
| Himalayan Snow Season | Himalayan snow season — high camp | off | manual / schedule only | 82 |
| Mountain Adventure Season | Mountain adventure season — ridgelines | off | manual / schedule only | 68 |
| International Travel Season | International travel season — passport trails | off | manual / schedule only | 77 |
| World Tourism Day | World Tourism Day — journeys across India | off | 26 Sep, 3 days | 78 |
| World Environment Day | World Environment Day — forest canopy | off | 4 Jun, 3 days | 77 |
| Earth Day | Earth Day — one planet, one trail | off | 21 Apr, 3 days | 76 |
| International Mountain Day | International Mountain Day — contour peaks | off | 10 Dec, 3 days | 79 |
| Women's Day Special Trekking | Women's Day — summit together | off | 6 Mar, 4 days | 78 |
| Long Weekend Adventure Escape | Long weekend escape — road and ridge | off | manual / schedule only | 74 |
| Monsoon Waterfall Season | Monsoon waterfall season | off | manual / schedule only | 75 |
| Sunrise Trek Campaign | Sunrise trek campaign — golden summit | off | manual / schedule only | 73 |
| Wildlife & Nature Week | Wildlife & nature week — shola forest | off | manual / schedule only | 74 |
| Anthariksha Trekkers Anniversary | Anniversary special — gold crest | off | manual / schedule only | 85 |

Fixed dates start at 00:00 IST. Durations, priorities and on/off are editable per edition in the Studio.

### 3.2 What visitors will see automatically (seed, next 12 months)

Computed with the shared resolver from 6 Dec 2026, before any movable-festival dates are confirmed. Outside these windows the site shows Forest Standard.

| Window (IST) | Edition |
|---|---|
| 10 Dec 2026 → 13 Dec 2026 | International Mountain Day |
| 18 Dec 2026 → 20 Dec 2026 | Christmas Wonderland |
| 20 Dec 2026 → 3 Jan 2027 | Christmas + New Year Grand Celebration |
| 3 Jan 2027 → 5 Jan 2027 | New Year Celebration |
| 14 Jan 2027 → 18 Jan 2027 | Pongal Harvest Celebration |
| 25 Jan 2027 → 28 Jan 2027 | Republic Day |
| 6 Mar 2027 → 10 Mar 2027 | Women's Day Special Trekking |
| 21 Apr 2027 → 24 Apr 2027 | Earth Day |
| 4 Jun 2027 → 7 Jun 2027 | World Environment Day |
| 13 Aug 2027 → 18 Aug 2027 | Independence Day |
| 26 Sep 2027 → 29 Sep 2027 | World Tourism Day |
| 2 Oct 2027 → 4 Oct 2027 | Gandhi Jayanti |

### 3.3 Not complete / needs an owner decision

1. **16 movable festivals** (Makar Sankranti, Maha Shivaratri, Holi, Ugadi, Gudi Padwa, Baisakhi, Ram Navami, Eid, Buddha Purnima, Onam, Raksha Bandhan, Janmashtami, Ganesh Chaturthi, Navratri, Dussehra, Diwali) **will not appear automatically until an admin confirms their dates** for the year in the Studio. This is deliberate: no lunar dates are invented. No dates are pre-confirmed in the seed.
2. **Four Christmas / New Year editions never win with the seeded priorities** — Christmas Snowfall, Christmas Luxury Celebration, New Year Countdown and Christmas Pine & Mist sit inside the Christmas + New Year Grand window (priority 95). They are available for a manual override, or after changing priorities / switching the Grand entry off. The Studio's upcoming list states which edition wins each overlap.
3. **14 seasonal / campaign editions are manual or schedule only** (no fixed date by nature).
4. Artwork is original vector illustration; there is no festival photography.

---

## 4. Automatic scheduling (step 41)

- **Authority:** `public.get_site_theme_state()` (SECURITY DEFINER, read-only, callable by anon) decides with the **database clock in Asia/Kolkata**. Browsers only apply the answer; a wrong device clock does not change the theme.
- **Precedence:** active manual override → automatic paused (Forest Standard) → highest-priority window (explicit schedules and the festival calendar; ties: explicit schedule first, then the later start, then slug A→Z) → Forest Standard.
- **Calendar:** `site_theme_calendar` (46 seeded entries, generated from the website catalogue) with rules *annual_fixed* (month, day, 1–30 days, no 29 February), *confirmed_dates* (`site_theme_event_dates`, ≤ 30 days, no overlap, ≤ 400 days ahead) and *manual_only*.
- **Switching without flicker or reloads:** the answer carries `next_change_at` (the next boundary of any window — a safe re-check time). The website re-checks then, every 5 minutes, when the tab becomes visible, and immediately after a Studio action (same tab and other tabs of the admin's browser). The first paint uses the validated cache (v2, public fields only, ignored after 7 days), then the server answer.
- **Fallback:** if step 41 is missing or the call fails, the website uses the older `site_themes` rules and the built-in calendar (movable festivals still wait for confirmed dates). Verified on the staging build: the missing function is tried once, then the older path is used without repeated errors.
- **Database security:** the three new tables have RLS with no direct write policies; anon has no table privileges; every write goes through a super-administrator RPC with step-up MFA, an advisory lock, the audit log and theme history (actor, window, reason). All step 41 SECURITY DEFINER functions pin `search_path`.
- **Data safety:** no change to `public.treks` (28 preserved — checked in the preflight and by step 42), bookings or users. A permanent active theme, if one exists, becomes a 14-day manual override so the live site does not change at migration time.
- **Order:** run step 41 on staging before deploying this frontend to staging. The public site works either way (fallback), but the Studio's new controls need step 41.

## 5. Manual override

- Expiry **required**: default 7 days, maximum 90; an optional start (not in the past, before the expiry); optional reason (≤ 200 plain characters, saved in the history).
- "Activate Live" is now this time-boxed override: the Studio saves the draft, and the database publishes it as part of the override. `admin_activate_site_theme` refuses a call without an end time, so an accidental permanent override is not possible from the Studio or the API.
- **Return to Automatic** ends a manual override or a pause. **Pause Automatic** shows Forest Standard until a resume time (≤ 30 days) — a manual override still wins. **Restore Default** pauses and also ends the manual override. **Rollback** ends the manual override, the pause and running schedules; future schedules are kept and the calendar decides.
- When the expiry passes, automatic themes resume on their own.

## 6. Theme Studio changes

Only the Theme Studio was changed in the admin; all other admin screens are untouched. Festival styles cannot reach the admin: every public festival rule is scoped to `body.public-site`, which is removed on admin and Trek Lead routes, and the admin colours are fixed values.

- **Live theme mode panel:** mode badge (Automatic / Manual override / Automatic paused), what is showing now and why / until when, and the **next real change** (time and the theme it switches to, worked out with the shared resolver; falls back to "next re-check" when it cannot be determined). Controls for super administrators: Return to Automatic, Pause Automatic, Restore Default, Manual override with start / expiry / reason. Other admins see a read-only explanation. Loading, "step 41 not installed" and "could not be reached" (Retry) states.
- **Festival calendar editor** (Schedule tab): repeat rule, month / day / duration, priority, on/off, next windows with "Preview this window"; confirmed dates list with add / remove and a client-side overlap check.
- **Upcoming events (next 12 months):** enabled windows in IST, with "While it overlaps X, X shows (priority N)".
- **Festival design fields** (Layout tab): design recipe, hero composition, headline accent, sign text on the artwork, featured category card, primary button link (real routes only), four hero chips, five festival colours with reset, and a note when the live site adjusts a colour for contrast.
- **Publish Draft (Step-Up)**; existing Save Draft, Duplicate, New Theme, Schedule, Archive / Restore and history kept.
- **Previews (never public):** desktop 1440×900, tablet 820×1180, mobile 390×844 windows of real pages; Compare with Live Site; Pin as B and Compare A | B; Preview as Scheduled; Preview of any upcoming window. Previews live only in the admin's browser (`anth-admin-*` local storage, 2 hours, already listed in the cookie policy) and are never sent to the server.
- **History:** "by the acting admin's e-mail", or by the automatic scheduler / safety fallback / approved request / migration, with window and reason.
- **IST inputs:** all date-time fields are Asia/Kolkata wall-clock times whatever the computer's time zone (previously the browser's local zone — a behaviour fix). Date defaults start from the server clock.
- The catalogue count in the subtitle comes from the library (46).

## 7. Routes covered

The festival look is applied site-wide on every public route through the shared header, contact bar, garland, palette (buttons, links, card accents), and footer art. The illustrated hero, festival category cards and state band are homepage sections. Routes checked in the browser with a festival theme live (Pongal at 1440 and 390 px; Christmas at 1440 px for `/`, `/experiences`, `/contact`, `/login`):

`/`, `/search`, `/experiences`, `/destinations`, `/explore`, `/tamil-nadu`, `/tamil-nadu/itineraries`, `/kerala`, `/maharashtra`, `/andhra-pradesh`, `/packages`, `/pricing`, `/gallery`, `/faq`, `/offers`, `/about`, `/contact`, `/wishlist`, `/my-bookings`, `/login`, `/register`, `/privacy-policy`, `/terms-and-conditions`, `/cookie-policy`, the 404 page, and detail pages `/experiences/kudremukh`, `/destinations/ka-chikkamagaluru`, `/tamil-nadu/itineraries/…`, `/tamil-nadu/destinations/…`, `/kerala/destinations/…`, `/maharashtra/itineraries/…`, `/andhra-pradesh/destinations/…`.

Result: festival design, header garland and footer art on all of them, contact bar on wide screens, **no horizontal overflow and no console errors** (68 page loads). Booking, sign-in and the AI planner were not changed by this work, and the search panel only gained a styling hook (`data-search-submit`); their existing suites pass (section 8).

## 8. Tests (actual results, 6 Dec 2026)

| Command | Result |
|---|---|
| `npm run test:site` | **24 passed, 0 failed** (includes the BookingModal Terms + Cancellation + Privacy test and the theme first-paint test) |
| `npm run test:festival` | **15 passed, 0 failed** — contrast (hero text ≥ 4.5:1, accent ≥ 3:1, chips ≥ 4.5:1, palette rules), renderer coverage, category cards, 46 distinct designs, artwork for every design × composition, Studio panels, IST helpers, real next change, full Studio render for super and content admins |
| `node scripts/test_theme_scheduler.mjs` | **27 passed, 1 skipped** (C1 needs the database simulation) |
| same, with the local PGlite simulation of steps 20/37/41 | **28 passed, 0 failed** — includes C1: SQL `get_site_theme_state()` agrees with the JavaScript resolver |
| `node scripts/test_seasonal_experience_engine.mjs` | **8 passed, 0 failed** |
| `npm run test:security` | **7 passed, 0 failed** |
| `npm run test:p0` | **33 passed** |
| `npm run test:iam` | **55 passed, 0 failed** |
| `npm run scan:secrets` | 536 files, **0 blocking findings**; 1 INFO (the public anon key in the built bundle, public by design; values never printed) |
| `npm run validate:sql` | **SKIPPED** — the optional `@libpg-query/parser` is not installed (it covers steps 15–22 only) |

Scheduler scenarios covered (§9 of the brief): Christmas, Pongal, IST midnight boundaries, year change, event end and fallback, next change, overlap priority, future schedule, manual override and its expiry, no permanent override, return to automatic, pause / restore default, movable festivals need confirmed dates, wrong device clock, first visit, cache v2, preview isolation, server-first with fallback.

No test was deleted, skipped or weakened to obtain a pass.

## 9. Build results

| Build | Result | Main bundle | Admin chunk | CSS |
|---|---|---|---|---|
| `npm run build:staging` | success | `index` 666.21 kB (gzip 193.89 kB) | `AdminRouter` 564.42 kB (gzip 145.50 kB) | 145.12 kB (gzip 24.59 kB) |
| `npm run build:production` | success (build only) | `index` 666.21 kB (gzip 193.89 kB) | `AdminRouter` 564.41 kB (gzip 145.48 kB) | — |

The festival artwork is part of the public bundle; the Studio code is only in the admin chunk.

## 10. Browser verification

**Performed** (headless Chromium over the DevTools protocol, local `vite preview` of the staging build; read-only requests to staging; themes shown through the admin preview slot in the test browser only — nothing written to any database):

- Homepage with Christmas Wonderland, Pongal, Makar Sankranti, Gudi Padwa and the default theme at 390, 820, 1440 and 1920 px (and other designs in earlier batches): hero text never overlaps the artwork (0 overlaps), contact number from the CMS, search panel in place, no console errors.
- Route sweep in section 7 (68 page loads).
- Seasonal editions with the photographic hero (Monsoon at 1440 px, Anniversary at 390 px).
- Cross-tab refresh: a refresh message from another browsing context caused exactly one fresh read-only theme request, **no page reload**.
- **Theme Studio** in a local browser harness — the real Studio component with the data layer, admin session and Supabase client replaced by stubs (no network, no credentials) — at 1440 and 390 px in four states (Automatic, Manual override, Automatic paused, step 41 missing), at 820 px in the Automatic state, plus the Layout tab, Schedule tab and sandbox for Pongal at 1440 and 390 px: no horizontal overflow, no JavaScript errors. This check found two issues, both fixed: the third tile showed the next window boundary as "the site switches at this time" during a manual override (now the real next change), and the date defaults used the browser clock before the server answer (now the server clock).
- The cookie banner was never clicked (that would write a consent-log row on staging); it was hidden in the test browser for screenshots only.

**Not performed:**

- The Theme Studio with a **real admin sign-in and MFA step-up** against staging, and any real RPC write (step 41 is not on staging; no credentials were requested or used).
- Real phones / tablets (widths were emulated), Safari and Firefox, screen-reader testing (decorative art is `aria-hidden`; status areas use `role="status"`).

## 11. Database verification

- Steps 41 and 42 were executed only in a **local PGlite simulation** with Supabase stubs (scheduler suite C1, 28/28). **They have not been run on staging or production.**
- No SQL was run against production. No Edge Functions were deployed. No data was changed anywhere; the 28 `public.treks` records were not touched.

## 12. Remaining blockers and owner actions

1. **Review and run step 41, then step 42, on staging** (owner approval required). Expect `STEP41_OK` and 19 PASS rows.
2. **Real Studio check on staging** after step 41, as a super administrator with step-up MFA: manual override with expiry, Return to Automatic, Pause / Restore Default, confirm and remove festival dates, publish a draft, rollback; confirm the history and audit entries.
3. **Confirm the movable festival dates** for the coming year in the Studio (16 festivals). Without them those festivals do not activate.
4. **Choose the Christmas / New Year edition** if not the Grand Celebration (adjust priorities or switch entries off).
5. Deploy only after staging sign-off; run step 41 on an environment before its frontend. A production SQL package for step 41 has not been prepared.
6. Unchanged by this work and still awaiting approval: booking-audit items P-01, P-12, P-13, P-04; the PROPOSED_33A merge; staging runs of 33 + 33A + 34; the Edge Function staging deploy; the owner checklists.

## 13. Rules followed

- Original artwork and bespoke photographic scenes (`public/images/festivals/christmas-himalayan-hero.jpg` and `public/images/festivals/pongal-harvest-hero.jpg`) only; the reference screenshots were followed for composition, palette, and editorial hierarchy without copying external logos, phone numbers, prices, or routes — contacts come from verified CMS configuration (fallback `+91 99027 04361`) and trek data from the real catalogue. No prices, ratings, reviews, availability or discounts were invented.
- Existing features kept (drafts, schedules, archive / restore, duplicate, custom themes, previews, booking, sign-in, search, AI planner).
- No secrets in code, logs or this report; no service-role key in browser code; no new frontend environment variables.
- Nothing committed, pushed or deployed.

---

## 14. Post-Review Christmas & Pongal Photorealistic Hero + Theme Studio Remediation (Latest Pass)

### Visual & Storefront Corrections Applied
- **Photorealistic Hero Assets (`public/images/festivals/`):**
  - `christmas-himalayan-hero.jpg` (`832,667` bytes): Twilight Himalayan snow mountain scene with left-side contrast gradient zone for typography, glowing Christmas evergreen tree, illuminated amber expedition tent, snowman with scarf, gift boxes, lanterns, and wooden signpost.
  - `pongal-harvest-hero.jpg` (`1,087,204` bytes): Golden sunrise Tamil harvest village courtyard over misty hills and coconut palms, shaded left palm canopy for text contrast, overflowing decorated clay Pongal pot over wood-fired hearth, green sugarcane bundles, brass lamps, rice-flour Kolam, and mango-leaf/marigold torans.
- **Photographic Hero Renderer (`src/modules/themes/FestivalSceneHero.jsx`):**
  - Renders `theme.heroImage` as a full-bleed photographic backdrop (`fetchpriority="high"`) with dark contrast gradient scrim, garland top clearance (`pt-14 sm:pt-16`), optional particles, and live IST countdown while retaining `FestivalSceneArt` vector fallback when `heroImage` is omitted.
  - Updated Trust Indicators row (`TRUST`) to the 6 approved items: `Curated Trek Experiences`, `Safe & Guided Treks`, `Expert Trek Leads`, `Quality Camps & Stays`, `Sustainable Travel`, `24x7 Trip Support`.
- **Premium Navigation & Christmas Catalog Parity (`src/modules/design_team/header/navConfig.js`, `MainHeader.jsx`, `src/lib/themeCatalog.js`, `src/lib/festivalDesigns.js`):**
  - Added `HEADER_NAV_ITEMS` with interactive desktop dropdown menus (`Home`, `Treks`, `Destinations`, `Experiences`, `Group Updates`, `About`) plus Search, Wishlist, `Login / Register`, and a single prominent crimson-red `Book a Trek` CTA (removed duplicate contact-bar CTA).
  - Updated `christmas-new-year-grand` and `christmas-wonderland` `heroImage` to `/images/festivals/christmas-himalayan-hero.jpg`, exact copy (`"Christmas & New Year Special"`, `"Trek • Explore • Celebrate"`, `"the Holidays in the Himalayas"`, `"Snow Trails • Mountain Camps • Festive Treks • New Year at High Altitude"`, `"Explore Winter Treks"`, `"Christmas & New Year Treks"`), and exact 8 category cards (`Winter Treks`, `Christmas Special`, `New Year Treks`, `Himalayan Treks`, `Monsoon Treks`, `Weekend Treks`, `Family Treks`, `Corporate Treks`).
  - Updated `pongal` `heroImage` to `/images/festivals/pongal-harvest-hero.jpg`.
- **Homepage Sections & Responsive Polish (`src/modules/themes/FestivalHomeSections.jsx`, `HomepageSections.jsx`, `HomePage.jsx`, `src/lib/theme.js`):**
  - `FestivalCategoryCards`: horizontally scrollable (`overflow-x-auto snap-x`) on mobile and 8-column grid (`lg:grid-cols-8`) on desktop with active card state.
  - `FestivalStateBand`: restored all **6 photographic state cards** (`Karnataka`, `Tamil Nadu`, `Kerala`, `Maharashtra`, `Uttarakhand`, `Himachal` using verified `/images/web/*-800.webp` assets).
  - Added expandable `HomepageFaqs` (`HOMEPAGE_FAQS`) above `Newsletter` (`'faqs'` included in `ALL_HOME_SECTION_KEYS` and `DEFAULT_SECTION_ORDER`).
  - Moved `<PreviewBar>` from `top-2` to `bottom-4` (`backdrop-blur-sm`) so preview banners never overlap the sticky header/contact bar, and added loopback-only (`127.0.0.1` / `localhost`) `?preview_preset=<slug>` query preview support for QA.

### Theme Studio & Schema Mismatch Root-Cause Fix
- **Root Cause of `"Theme payload contains an unsupported field."`:** Pre-Step-37 databases running legacy Step 20 `public._validate_theme_payload(jsonb)` (`ANTHARIKSHA_STAGING_SQL/20_EDITOR_THEMES_SOCIAL_GUIDELINES_MIGRATION.sql`) rejected Step 37/41 fields (`experience_config`, `hero_subtitle`, `hero_cta_label`, `theme_preset`, `hero_layout`, `preview_url`) and local `/images/...` hero asset paths.
- **Fixes Applied (`ANTHARIKSHA_STAGING_SQL/41_SEASONAL_THEME_AUTOMATION_MIGRATION.sql`, `42_SEASONAL_THEME_AUTOMATION_VERIFICATION.sql`, `src/admin/modules/ThemeStudioView.jsx`):**
  - Updated Step 41 & Step 42 SQL (`public._validate_theme_payload(jsonb)`) to accept all 13 canonical theme payload keys from `buildThemePayload()` plus `/images/` asset paths, and to report exact offending field names (`Theme payload contains unsupported field(s): %`). Added verification check `15b` in Step 42.
  - Removed internal debug copy `"Section Flow (...)"` from the `ThemeStudioView` preview card (replaced with trek card preview + 6 states; guarded via `test_festival_scenes.mjs`), added both generated festival photos to `CURATED_HERO_IMAGES`, added `data-testid="theme-migration-alert"` banner surfacing Staging SQL Steps `37 -> 42` setup requirements when `!step37Ready || stateIssue === 'missing'`, and translated schema-mismatch errors cleanly.

### Post-Edit Verification Results
- **Test Suites (all run AFTER final edit):**
  - `npm run test:festival` (`scripts/test_festival_scenes.mjs`): **15 passed, 0 failed**
  - `node scripts/test_theme_scheduler.mjs`: **27 passed, 0 failed, 1 skipped** (C1 PGlite simulation skipped)
  - `node scripts/test_seasonal_experience_engine.mjs`: **8 passed, 0 failed**
  - `node scripts/test_sqli_and_rls.mjs`: **6 passed, 0 failed**
  - `node scripts/test_email_and_leads.mjs`: **4 passed, 0 failed**
  - `node scripts/test_booking_ticketing.mjs`: **6 passed, 0 failed**
  - `node scripts/test_operations_extension.mjs`: **4 passed, 0 failed**
  - `npm run test:site`: **24 passed, 0 failed**
  - `npm run test:security`: **7 passed, 0 failed**
  - `npm run test:p0`: **33 passed, 0 failed**
  - `npm run test:iam`: **55 passed, 0 failed**
  - `npm run scan:secrets`: **537 files scanned, 0 blocking (`CRITICAL/HIGH`), 1 `INFO` (`supabase_publishable_key` in built bundle)**
  - `npm run validate:sql`: **SKIPPED** (`@libpg-query/parser` not installed)
  - `npm audit --omit=dev`: **2 vulnerabilities (1 moderate, 1 high)** (`react-router-dom` `@6.28.0` / `react-router`; remediation would force-upgrade to breaking v7)
- **Builds (post-edit):**
  - `npm run build`: **2,078 modules**, `31.47s` (`dist/assets/index-Cv9FvSvH.js` `672.41 kB`, `AdminRouter-hxcgTd3N.js` `565.88 kB`, CSS `145.24 kB`)
  - `npm run build:staging`: **2,078 modules**, `31.47s` (`dist/assets/index-C5BOpf_9.js` `672.40 kB`, `AdminRouter-D-g7wzdL.js` `565.90 kB`, CSS `145.24 kB`)
- **Browser Preview Verification (`http://127.0.0.1:4173/` against staging build):**
  - **Christmas Post-Polish (`?preview_preset=christmas-new-year-grand`, Desktop `1440x900` & Mobile `375x812`):** `0` console errors, `0` HTTP 5xx, `1` header `Book a Trek` button, bottom-anchored `PreviewBar` (zero header overlap), expanding FAQ accordion, zero horizontal overflow. Note: on Mobile `375x812`, `"CHRISTMAS & NEW YEAR SPECIAL"` ribbon sits slightly close to the sticky header while headline `h1` sits below the fairy lights. Screenshot: `C:/Users/Sunil Kumar/.gemini/antigravity/brain/51eba6de-a640-4bbe-813e-c0a7056569c5/browser_evidence/cdfee31e-224b-4d7a-9719-5759d7fa66b7/final_step_66.png`
  - **Pongal Harvest (`?preview_preset=pongal`, Desktop `1440x900` & Mobile `375x812`):** Verified photorealistic sunrise courtyard hero, zero console errors, zero HTTP 5xx, zero horizontal overflow (`final_step_18.png` prior to final header-button/preview-bar polish; shared header/preview-bar fixes verified in post-polish build).
  - **Theme Studio Admin UI:** Gated on `/control-room` by fail-closed Staging admin + MFA auth in live preview; full component render verified locally via `test:festival` D6 (`super_admin` and `content_admin` stubbed harness) with `"Section Flow"` leak absent and `theme-migration-alert` rendered.

---

## 15. Staging Backend Audit, Safe Theme Studio Gating, Migration Matrix (`33–42`) & Full Asset Upgrade

### 15.1 Verified Staging Runtime Diagnosis (`uygidabjpzbcmmgwnrku`)
Read-only schema inspection against Staging (`supabase_mcp` `list_tables` on `uygidabjpzbcmmgwnrku`) confirmed:
- **Live Staging tables:** `63` `public` tables covering **Steps 01–22 only**. `public.site_themes` currently contains only the 18 Step 20 columns (`id`, `slug`, `name`, `occasion`, `description`, `tokens`, `sanitized_css`, `hero_image_override`, `logo_override`, `banner_message`, `starts_at`, `ends_at`, `status`, `is_active`, `created_by`, `updated_at`, `activated_at`, `activated_by`).
- **Missing on Staging:** All tables/columns/RPCs from Steps `23–32` (State Tourism + Lead hardening), Steps `33–34` (Booking/Ticketing/Invoicing), Steps `35–36` (Operations Management), Steps `37–38` (`theme_activation_history`, `category`, `priority`, `experience_config`, `recurrence_rule`, `date_confirmed`, `timezone`), Steps `39–40` (Trek Lead expiry & email constraints), and Steps `41–42` (`site_theme_settings`, `site_theme_calendar`, `site_theme_event_dates`, `get_site_theme_state()`).
- **Exact Runtime Failure Chain (`"Theme payload contains an unsupported field."`):**
  1. Clicking **Save Draft**, **Publish Draft (Step-Up)**, **Schedule**, **Activate Live (Step-Up)**, or **Set Manual Override** in `ThemeStudioView.jsx` called `saveDraft()` → `POST /rest/v1/site_theme_drafts?on_conflict=slug` (`upsert`).
  2. In unpatched Studio UX, `onActivate()` opened the 7-day override confirmation dialog **before** verifying migration readiness, then sent all 13 canonical keys from `buildThemePayload()` (`name`, `occasion`, `category`, `priority`, `timezone`, `date_confirmed`, `recurrence_rule`, `description`, `tokens`, `sanitized_css`, `banner_message`, `hero_image_override`, `experience_config`).
  3. Staging trigger `trg_site_theme_drafts_guard` → `_site_theme_draft_guard()` executed **Step 20's legacy `_validate_theme_payload(jsonb)`** (`20_EDITOR_THEMES_SOCIAL_GUIDELINES_MIGRATION.sql` L203–243), which permits only 7 keys (`name`, `occasion`, `description`, `tokens`, `sanitized_css`, `banner_message`, `hero_image_override`) and raised SQLSTATE `22023` (`"Theme payload contains an unsupported field."`) for the 6 Step 37/41 seasonal fields (`category`, `priority`, `timezone`, `date_confirmed`, `recurrence_rule`, `experience_config`) and `/images/...` paths.

### 15.2 Schema Contract & Theme Studio UX Fixes
- **Canonical Backend Validation Alignment (`37_*` & `41_*`):** Both `37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql` and `41_SEASONAL_THEME_AUTOMATION_MIGRATION.sql` now share the identical canonical 13-key `public._validate_theme_payload(jsonb)` contract matching `buildThemePayload()`, accepting `https://` and `/images/...` (non-SVG) paths while preserving legacy optional fields and reporting exact offending key names (`Theme payload contains unsupported field(s): %`).
- **Fail-Closed Pre-Migration UX (`ThemeStudioView.jsx`):**
  - `Save Draft` (`!step20 || !step37Ready`) and `Publish Draft (Step-Up)`, `Schedule`, `Activate Live (Step-Up)`, `Rollback Default`, `Archive`/`Restore` (`!step20 || !step37Ready || stateIssue === 'missing'`) are explicitly **disabled** with descriptive tooltips and pre-action `ensureMigrationsReady()` guards evaluated **before** any `window.confirm` (so the 7-day override confirmation dialog cannot open until required Staging SQL steps are installed).
  - `data-testid="theme-migration-alert"` lists exact missing steps (`Step 20`, `Step 37`, `Step 41`) clearly while **Local Previews** (`Live Session Preview`, `Desktop/Tablet/Mobile`, `Compare with Live Site`, `Pin as B`, `Compare A | B`) remain active.
  - Specific backend error strings (`unsupported field(s): ...`, permission errors) are preserved verbatim without being masked behind a generic error toast.

### 15.3 Complete Staging Migration Dependency Audit (`Steps 33–42`, Staging Only)

> **Important Scope Note:** Staging currently ends at **Step 22**. State Tourism scripts **Steps 23–32** also sit ahead of `33–42` in the master roadmap; however `33`'s actual SQL preflight checks `Steps 01–22` (`treks`, `profiles`, `bookings`, `audit_log`, `terms_documents`, `email_settings`, `email_templates`, `email_delivery_logs`, `admin_mfa_satisfied()`, `has_admin_permission()`, `extensions.gen_random_bytes()`). Steps **`37 → 38 → 41 → 42` alone do NOT cover Booking, Operations, or Trek Lead features**, which require `33–36` + `39–40`.

| Step | Filename | Purpose | Required Earlier Migrations | Objects Modified (Tables / Functions / Policies) | Festival Engine? | Booking / Ops / Lead? | Verification SQL | Rollback Considerations |
|---|---|---|---|---|---|---|---|---|
| **33** | `33_BOOKING_TICKETING_INVOICING_MIGRATION.sql` | Enquiries, Travellers, Payments, Invoices, Private PDF Storage, Cancellations, Refunds, `email_events`, Ticketing RPCs | `01–22` (checks `treks=28`, `profiles`, `bookings`, `audit_log`, `terms_documents`, `email_*`, `admin_mfa_satisfied()`, `has_admin_permission()`, `pgcrypto`) | Extends `profiles`, `bookings`, `terms_documents`; adds 11 tables + RLS + storage policies (`booking-documents`) + 8 SECDEF RPCs | No | **Yes (Core Booking / Invoicing)** | `34_BOOKING_TICKETING_VERIFICATION.sql` | Commented rollback block at EOF (`33`); preserves `treks` & users |
| **34** | `34_BOOKING_TICKETING_VERIFICATION.sql` | Read-only verification of ticketing schema, RLS, RPCs, invoice defaults & `28` treks | `33` | None (`SELECT` only) | No | Verification only | Self-verification (`6` checks) | Read-only |
| **35** | `35_OPERATIONS_MANAGEMENT_MIGRATION.sql` | Sender identities, 12 group-ops email templates, departures, pickups, buses, Trek Leads, group updates, collections | `01–22`, **`33`** (reads `bookings`, `booking_payments`, `invoices`, `email_events`, `fn_can_manage_ticketing()`) | Adds 13 RLS tables (`email_sender_identities`…`collection_verifications`), bus capacity trigger, integrates `admin_record_payment()`, 7 SECDEF helpers/RPCs | No | **Yes (Operations / Trek Lead / Collections)** | `36_OPERATIONS_MANAGEMENT_VERIFICATION.sql` | Commented rollback at EOF (`35`); reverse order before rolling back `33` |
| **36** | `36_OPERATIONS_MANAGEMENT_VERIFICATION.sql` | Read-only check of 13 ops tables, 12 templates, zero passwords & lead isolation | `35` | None (`SELECT` only) | No | Verification only | Self-verification (`6`+ checks) | Read-only |
| **37** | `37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql` | Extends `site_themes` with 8 seasonal columns, canonical 13-key `_validate_theme_payload`, `/images/` support, `theme_activation_history`, priority scheduling & sync worker | `05`, `16`, `20`, `22` (code comment notes recommended `01–36` order; SQL preflight requires `site_themes`, `site_theme_drafts`, `treks>=28`) | Alters `site_themes` (`site_themes_status_v2_chk`, `site_themes_content_chk`); adds `theme_activation_history`; replaces `_validate_theme_payload`, `admin_activate_site_theme`, `admin_schedule_site_theme`; adds `admin_schedule_site_theme_v2`, `admin_set_theme_archive_status`, `get_effective_site_theme`, `sync_scheduled_site_themes` | **Yes (Required)** | No | `38_SEASONAL_EXPERIENCE_ENGINE_VERIFICATION.sql` | Restores Step `20`/`22` theme constraints & functions; roll back `41` first |
| **38** | `38_SEASONAL_EXPERIENCE_ENGINE_VERIFICATION.sql` | Read-only check of 8 `site_themes` columns, history RLS, Step 37 RPC privileges & `28` treks | `37` | None (`SELECT` only) | Verification only | No | Self-verification (`6` checks) | Read-only |
| **39** | `39_TREK_LEAD_LIFECYCLE_AND_EMAIL_HARDENING.sql` | Widens `email_events` lifecycle states + Trek Lead assignment expiry & notification triggers | `33`, `35` (checks `trek_lead_profiles`, `email_events`) | Replaces `email_events_status_v2_chk`; adds `revoke_expired_trek_lead_assignments()` & 3 lead/departure notification triggers | No | **Yes (Trek Lead Lifecycle / Email)** | `40_TREK_LEAD_AND_EMAIL_VERIFICATION.sql` | Drop triggers & function before rolling back `35`/`33` |
| **40** | `40_TREK_LEAD_AND_EMAIL_VERIFICATION.sql` | Read-only verification of email constraints, expiry cleanup & 3 lead triggers | `39` | None (`SELECT` only) | No | Verification only | Self-verification (`4` checks) | Read-only |
| **41** | `41_SEASONAL_THEME_AUTOMATION_MIGRATION.sql` | Server IST scheduler (`get_site_theme_state()`), 46 seeded festival calendar entries, time-boxed overrides (no permanent manual mode), canonical 13-key `_validate_theme_payload` | `16`, `20`, `22`, **`37`** (checks `site_themes`, `site_theme_drafts`, `theme_activation_history`, `treks>=28`) | Adds `site_theme_settings`, `site_theme_calendar`, `site_theme_event_dates` + RLS; updates `site_themes_status_v3_chk`, `_validate_theme_payload`, `_publish_theme_from_draft`, `admin_*` mode/calendar/override RPCs | **Yes (Required)** | No | `42_SEASONAL_THEME_AUTOMATION_VERIFICATION.sql` | Commented rollback at EOF (`41`): drops 3 Step 41 tables/RPCs & restores Step `37` definitions |
| **42** | `42_SEASONAL_THEME_AUTOMATION_VERIFICATION.sql` | Self-rolling-back verification of Step 41 RLS, anon isolation, calendar seed, IST windows & 13-key validator | `41` | None committed (`ROLLBACK` at EOF) | Verification only | No | `19` checks (incl. `15b` schema parity) | `ROLLBACK` included |

Recommended full execution sequence on Staging (`uygidabjpzbcmmgwnrku`): **23–32 (Tourism + Lead hardening, if shipping State Hubs together) → 33 → 34 → 35 → 36 → 37 → 38 → 39 → 40 → 41 → 42** (or minimum Theme Engine-only unblock path after review: **`37 → 38 → 41 → 42`**, since `37`/`41` do not query `33–36` tables).

### 15.4 Responsive Visual Corrections & Asset Library Upgrade
- **Mobile Header Offset Fixed (`tailwind.config.js`, `FestivalSceneHero.jsx`):** Added `+ var(--ann-h, 0px)` into Tailwind `spacing.header` (`pt-header`) so multi-line announcement banners on narrow `375px` viewports push hero sections down automatically, and increased hero top inner clearance to `pt-[76px] sm:pt-16`.
- **Category Card Icons & Multi-Theme Visual Assets:**
  - Updated `FestivalHomeSections.jsx` with distinct festive pastel/tint icon badges matching reference cards and upgraded `FESTIVAL_STATES` to authentic regional photographs (`/images/destinations/tamil-nadu.jpg`, `kerala.jpg`, `maharashtra.jpg`, `uttarakhand.jpg`, `himachal.jpg` alongside Karnataka `/images/web/green-ridge-800.webp`).
  - Wired all **10 AI-generated bespoke festival scenes** (`/images/festivals/*-hero.jpg`), **16 verified Wikimedia Commons state/international photographs** (`/images/destinations/*.jpg`), **7 additional Wikimedia Commons trek photographs** (`/images/treks/*.jpg`), and existing curated `public/images/web/*.webp` assets uniquely across all 25 treks in `src/data/trekCatalog.js`, `HomepageSections.jsx` (`InternationalAdventures`), `themeCatalog.js`, and `ThemeStudioView.jsx` (`CURATED_HERO_IMAGES`).
  - Full inventory, Wikimedia creator/licence attribution, and AI-generated provenance recorded in [VISUAL_ASSET_INVENTORY_AND_LICENCE_REGISTER.md](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/enterprise/VISUAL_ASSET_INVENTORY_AND_LICENCE_REGISTER.md).

### 15.5 Final Regression Test Results (`task-5381`, run AFTER all final edits)
- `npm run test:festival` (`scripts/test_festival_scenes.mjs`): **16 passed, 0 failed** (`A1–A3`, `B1–B3`, `C1–C3`, `D1–D7` — including Theme Studio migration-gating, Step 37/41 SQL canonical parity & public image resolution check)
- `node scripts/test_theme_scheduler.mjs`: **27 passed, 0 failed, 1 skipped** (`C1` PGlite simulation skipped)
- `node scripts/test_seasonal_experience_engine.mjs`: **8 passed, 0 failed**
- `node scripts/test_sqli_and_rls.mjs`: **6 passed, 0 failed**
- `node scripts/test_email_and_leads.mjs`: **4 passed, 0 failed**
- `node scripts/test_booking_ticketing.mjs`: **6 passed, 0 failed**
- `node scripts/test_operations_extension.mjs`: **4 passed, 0 failed**
- `npm run test:site`: **24 passed, 0 failed**
- `npm run test:security`: **7 passed, 0 failed**
- `npm run test:p0`: **33 passed, 0 failed**
- `npm run test:iam`: **55 passed, 0 failed**
- `npm run validate:sql`: **SKIPPED** (`@libpg-query/parser` not installed)
- `npm run scan:secrets`: **538 files scanned, 0 blocking (`CRITICAL/HIGH`), 1 `INFO`**
- `npm run build` (`vite build`): **2,078 modules**, `50.54s` (`index-CY9UkiLn.js` `674.36 kB`, `AdminRouter-Di4HI3TR.js` `567.93 kB`)
- `npm run build:staging` (`vite build --mode staging`): **2,078 modules**, `30.44s` (`index-dLg0kPX0.js` `674.35 kB`, `AdminRouter-BS9cQcgi.js` `567.95 kB`)

### 15.6 Compatible `react-router-dom` Upgrade Plan (Deferred per No-Untested-Breaking-Upgrade Rule)
- `npm audit --omit=dev` reports **2 advisories (1 moderate, 1 high)** on `react-router` / `react-router-dom` `@6.28.0` (`GHSA-wrjc-x8rr-h8h6`, `GHSA-337j-9hxr-rhxg`, `GHSA-7m2v-44vx-v55w`, `GHSA-x8j4-g9rr-8j87`). Note: Anthariksha Trekkers is a pure client-side CSR Vite SPA (no React Router SSR hydration / data router `redirect()` helper / server loader in use) and already sanitizes redirect paths via `safeReturnTo()` (`SEC-01`).
- **Compatible Upgrade Plan:**
  1. Check latest `react-router-dom@6.x` security patches first vs scheduled React Router v7 migration (`v6_future` flags: `v7_startTransition`, `v7_relativeSplatPath`, `v7_fetcherPersist`).
  2. Note `npm audit fix --force` recommends `react-router-dom@^7.18.7`; apply in an isolated branch with full E2E routing verification (`/control-room/*`, `/trek-lead`, `/login?next=`, `/tamil-nadu/*`, `*` 404 fallback) before Staging promotion.

### 15.7 Final Post-Rebuild Browser Verification Screenshots (Desktop `1440×900`, Tablet `768×1024`, Mobile `375×812`)
- **Christmas (`?preview_preset=christmas-new-year-grand`, Desktop `1440×900`, Tablet `768×1024`, Mobile `375×812`):**
  - Desktop `1440×900`: `0` console errors, `0` HTTP 5xx, `0` broken images across 50 image requests, `0` horizontal overflow (`final_step_66.png` visual Desktop confirmation + post-rebuild Desktop/Tablet/Mobile verification).
  - Mobile `375×812` (`final_step_92.png`): `headerBottom = 160.8px`, `.fx-ribbon` `ribbonTop = 232px` (**`71.2px` clearance below sticky header + garland**), `0` horizontal overflow (`367.2px <= 375px`). Screenshot: `C:/Users/Sunil Kumar/.gemini/antigravity/brain/51eba6de-a640-4bbe-813e-c0a7056569c5/browser_evidence/cdfee31e-224b-4d7a-9719-5759d7fa66b7/final_step_92.png`
- **Pongal (`?preview_preset=pongal`, Mobile `375×812`, Tablet `768×1024`, Desktop `1440×900`):**
  - Mobile `375×812`: `headerBottom = 159.8px`, `.fx-ribbon` `ribbonTop = 232px` (**`72.2px` clean separation**), `0` horizontal overflow (`367.2px <= 375px`).
  - Tablet `768×1024`: `headerBottom = 159.8px`, `ribbonTop = 220px`, `0` horizontal overflow (`760px <= 768px`).
  - Desktop `1440×900` (`final_step_34.png`): Single `Book a Trek` header button (`1`), bottom `PreviewBar` (zero header overlap), 8 Pongal category cards, 6 distinct State cards, 4+4 trek cards, International destination cards, `0` console errors, `0` HTTP 5xx, `0` broken images across 37 requests, `0` horizontal overflow. Screenshot: `C:/Users/Sunil Kumar/.gemini/antigravity/brain/51eba6de-a640-4bbe-813e-c0a7056569c5/browser_evidence/38cc8b37-aea0-4222-8422-d18f46fb456c/final_step_34.png`

### 15.8 Remaining Staging Blockers (Owner Approval Required)
1. **Deploy updated Staging frontend build (`dist/`)** so Theme Studio migration gating (`disabled` write buttons + specific backend error messaging) and visual asset paths reach the live Staging URL before migrations finish.
2. **Execute pending Staging SQL migrations in dependency order** inside Staging Supabase (`uygidabjpzbcmmgwnrku`): `33 → 34 → 35 → 36 → 37 → 38 → 39 → 40 → 41 → 42` (or `23–32` ahead of `33` if deploying all State Tourism hubs simultaneously).
3. **Post-Migration Live Admin QA:** Sign in to `/control-room` with Staging Super Admin + MFA (AAL2) and test live **Save Draft**, **Publish Draft**, **Schedule**, **Activate Live (7-day override)**, expiry rollover, and **Return to Automatic** for both Christmas and Pongal.

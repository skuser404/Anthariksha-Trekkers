# 242 — Premium Design System, Emoji Cleanup & Karnataka-First Regional Festival Engine

- **Date:** 2026-12-25
- **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers`
- **Branch / HEAD:** `release/anthariksha-dec-2026` @ `28923aa6d8218eb6f59729a9a0d4c5e5bfb398ac` (all changes remain **uncommitted locally** per owner instruction)
- **Continues from:** [241_EXPLORE_NAVIGATION_AND_TECHNICAL_COMPLETION.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/241_EXPLORE_NAVIGATION_AND_TECHNICAL_COMPLETION.md)
- **Coordination:** Claude's SEO/SMO files remain untouched. Booking, enquiry, review, authentication, and existing admin modules remain intact. Zero hosted SQL executed, zero commits/pushes/deploys, Production (`nyeuhreixmpajemmhhwb`) untouched.
- **Verification Verdict:** **`FIXED AND LOCALLY VERIFIED`** — `build:staging` passed (`18.84s`, `217` prerendered pages), `quality:gate` passed **`69/69`**, `test_regional_festival_engine.mjs` passed **`9/9`**, real headless Edge screenshots captured (`clsDeltaPx: 0`, `overflowPx: 0` on both `1440×900` and `390×844`). Live authenticated Staging deployment & optional SQL `119` remain owner actions.

---

## 1. Visual Audit & Defect Register

| ID | Area | Defect Found | Severity | Resolution | Status |
| --- | --- | --- | --- | --- | --- |
| **VD-01** | Public Search (`SearchWidget.jsx`) | 15 hard-coded decorative emojis (`🏔 🌄 🏕 🏖 🚌 🎒 🧳 🌏 ❤️ 👨‍👩‍👧 🎓 🏢 🛕 🚐 ✨`) in fallback category tabs. | Medium | Replaced with cohesive Lucide icons (`CAT_ICONS` mapping 15 categories + `Compass` fallback). | Fixed & Verified |
| **VD-02** | Admin Views (`MessagesView.jsx`, `PlanningRequestsView.jsx`, `CategoryManager.jsx`) | Decorative emojis in status dropdowns (`🆕`, `💬`, `✅`), WhatsApp reply template (`👋`), and placeholder (`🏍`). | Low–Med | Replaced with clean plain labels (`New`, `Replied`, `Closed`), professional greeting copy, and `"Icon / Short Tag"`. | Fixed & Verified |
| **VD-03** | Marketing & Editorial Components (`VideoStory.jsx`, `CTABanner.jsx`, `Marquee.jsx`, `RotatingTags.jsx`) | Template-like decorative `✦` Unicode glyph repeated across eyebrows and marquee separators. | Low | Replaced with crisp brand geometric dot accents (`rounded-full bg-sand-100` / `bg-ember`). | Fixed & Verified |
| **VD-04** | Experience Card Festival Accent (`ExperienceCard.jsx`, `index.css`) | Festival cards rendered a heavy 4px 3-stop dark gradient bar (`from-forest-900 via-mountain-600 to-forest-900`). | Low | Refined into a calm `3px` single-direction hairline using `--anth-fest-cta` → `--anth-fest-highlight`. | Fixed & Verified |
| **VD-05** | Festival Scope & Karnataka Priority | Existing 46-theme catalogue (`themeCatalog.js`) picks one global winner (e.g., Pongal P85 shadows Makara Sankranti P80 on Jan 14 even for Karnataka). Missing a Karnataka-first regional cultural registry covering all major Indian states. | High | Added [regionalFestivals.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/regionalFestivals.js) (42 festivals across 14 states/regions + Pan-India, Karnataka **first priority**), keeping all 46 Step-41-parity themes untouched. | Fixed & Verified |
| **VD-06** | Greeting Animation & Cultural Attribution | No typewriter/erase greeting rotator, no Kannada/Tamil/Malayalam/Telugu greeting sequence, and no region label preventing region-specific greetings from looking pan-Indian. | High | Built [FestivalGreetingRotator.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/FestivalGreetingRotator.jsx) with zero-CLS grid reservation (`clsDeltaPx: 0`), region badge pill, Pause/Play, Prev/Next, region switcher (no geolocation), and `prefers-reduced-motion` support. | Fixed & Verified |
| **VD-07** | Regional Festival Admin UI & DB | Theme Studio managed the 46 site themes, but lacked an editor/simulator for state-level regional festivals, multi-language greetings, and movable lunar overrides. | Medium | Added [RegionalFestivalPanel.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/RegionalFestivalPanel.jsx) inside Theme Studio + optional SQL `119`/`119V`/`119R`. | Fixed & Verified |
| **VD-08** | Missing Image Asset Caught by Automated Gate | Initial `regionalFestivals.js` referenced `/images/destinations/andhra-pradesh.jpg`, which does not exist in `public/images/destinations/` (caught by `test_trending_gokarna_campaign.mjs`). | Medium | Replaced with verified existing local assets (`/images/web/monument-hampi-1600.webp`, `/images/web/ridge-peak-1600.webp`, `/images/web/horanadu-temple-view-1600.webp`). | Fixed & Verified |
| **VD-09** | Mobile Announcement Banner Height *(caught in real browser screenshot)* | `AnnouncementBanner.jsx` rendered the full itinerary notice body across ~7 lines (~220px) on `390×844` phones, pushing the hero down. | Medium | Clamped mobile banner copy to `ann.shortMessage \|\| ann.body` (`line-clamp-1 sm:line-clamp-none`, `py-2 sm:py-2.5`), shrinking the mobile banner to ~65px while keeping full text on desktop and in the Alerts drawer. | Fixed & Verified |
| **VD-10** | Residual Overlap & First-Visit Popup Stack *(documented from real screenshots)* | (a) On `390×844`, the floating `Contact us` pill overlaps the right edge of `COUNTDOWN · IST 06d 0...`; (b) on first visit on Dec 25, top banner + Christmas popup + Cookie bar stack simultaneously, followed by `Gokarna` campaign modal after closing Christmas. | Low–Med | Left popup logic untouched to preserve Phase 13 / Gokarna campaign tests; flagged below as owner UX tuning decision (optional single-modal queue / bottom offset for mobile `Contact us`). | Owner UX Decision |

---

## 2. Premium Design Direction & Token System

- Preserved Anthariksha Trekkers' **Mist Light (`#F7F8F5`) + Deep Forest (`#14251E`) + Mountain Green (`#315B43`) + Sand (`#F1E9D8`)** visual identity and `Fraunces` + `Manrope` typography pairing.
- Kept existing WCAG contrast guards in `src/lib/themeCore.js` (`primary ≥ 7:1`, `accent ≥ 4.5:1`, `surface ≥ 12:1`) and `src/modules/themes/festival/sceneColours.js`.
- Refinements added in [index.css](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/index.css):
  - `.fx-card-accent`: crisp `3px` festival hairline instead of heavy dark gradients.
  - `@keyframes fxCursorBlink` + `.fx-typewriter-cursor`: enabled strictly inside `@media (prefers-reduced-motion: no-preference)`.
- Verified translucent glass surface consistency on `FestivalGreetingRotator`'s region selector pill (`bg-black/35 backdrop-blur-sm`) so it harmonizes across Christmas navy, Pongal green, Sankranti blue, Diwali burgundy, and standard forest themes.

---

## 3. Emoji & Decorative Symbol Cleanup

| File | Before | After |
| --- | --- | --- |
| [SearchWidget.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/SearchWidget.jsx) | 15 hard-coded category emojis | 15 Lucide icons via `CAT_ICONS` + `Compass` fallback |
| [MessagesView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/MessagesView.jsx) | `🆕 New`, `💬 Replied`, `✅ Closed` | `New`, `Replied`, `Closed` |
| [PlanningRequestsView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/PlanningRequestsView.jsx) | `🆕/💬/✅` + `👋` in WhatsApp draft | Plain professional labels & greeting |
| [CategoryManager.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/editors/CategoryManager.jsx) | Label `Emoji`, placeholder `🏍` | Label `Icon / Short Tag`, placeholder `Optional` |
| [VideoStory.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/VideoStory.jsx) | `✦ Now Showing` | Clean `sand-100` geometric dot + `Now Showing` |
| [CTABanner.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/CTABanner.jsx) | `✦ Let's Get You On A Trail` | Clean `ember` dot + `Let's Get You On A Trail` |
| [Marquee.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/Marquee.jsx) | `✦` text separator | Rounded `h-2 w-2` geometric dot |
| [RotatingTags.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/RotatingTags.jsx) | `✦ Pick Your Next` | Clean `ember` dot + `Pick Your Next` |

*(Culturally meaningful festival icons inside `src/modules/themes/festival/ornaments.jsx` and verified brand logo/SVG assets were preserved.)*

---

## 4. Karnataka-First Regional Festival Data Model

Implemented in [regionalFestivals.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/lib/regionalFestivals.js) (pure JS, zero React/Supabase dependencies) and [useRegionalFestival.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/hooks/useRegionalFestival.js):

- **Coverage:** **`14` states/regions** (`15` entries including `ALL_INDIA`) and **`42` festivals** (`8` tagged `KA`, **`21`** `fixed_annual`, **`21`** `lunar_confirm`).
  - **Karnataka (Priority Rank 1 — Default):** Makara Sankranti (`ಮಕರ ಸಂಕ್ರಾಂತಿ`), Ugadi (`ಯುಗಾದಿ`), Mysuru Dasara (`ಮೈಸೂರು ದಸರಾ`), Deepavali (`ದೀಪಾವಳಿ`), Kannada Rajyotsava (`ಕನ್ನಡ ರಾಜ್ಯೋತ್ಸವ`), Bengaluru Karaga (`ಬೆಂಗಳೂರು ಕರಗ`), Hampi Utsava (`ಹಂಪಿ ಉತ್ಸವ`), plus shared Ganesh Chaturthi.
  - **Tamil Nadu:** Pongal / Thai Pongal, Tamil New Year (`தமிழ் புத்தாண்டு`), Karthigai Deepam.
  - **Kerala:** Onam (`ഓണം`), Vishu (`വിഷു`), Thrissur Pooram.
  - **Andhra Pradesh & Telangana:** Sankranti (`సంక్రాంతి`), Ugadi (`ఉగాది`), Bathukamma, Bonalu.
  - **Maharashtra & Goa:** Gudi Padwa, Ganesh Chaturthi, Shigmo, Goa Carnival.
  - **Gujarat, Rajasthan, Punjab:** Uttarayan, Navratri, Teej, Gangaur, Lohri, Baisakhi.
  - **West Bengal & Odisha:** Durga Puja, Poila Boishakh, Rath Yatra, Raja Parba.
  - **Himalayan & Northeast:** Kullu Dussehra (HP), Uttarayani & Phool Dei (UK), Magh Bihu & Bohag Bihu (Assam), Hornbill Festival (Nagaland).
  - **Pan-India:** Christmas, New Year, Republic Day, Independence Day, Gandhi Jayanti.
- **Verified Date Policy:** Every movable/lunar festival (`21` entries) carries `dateMode: 'lunar_confirm'`, `startDate: null`, `endDate: null` — **zero unverified lunar dates are hardcoded**. Admins supply verified IST dates per year. Fixed solar observances carry `dateNotes` flagging panchangam day-shift checks where applicable (e.g., Jan 14 vs Jan 15).
- **Schema per entry:** `id`, `name`, `localName`, `states`, `regionLabel`, `language`, `dateMode`, `month`, `day`, `durationDays`, `startDate`, `endDate`, `dateNotes`, `greetings` (with `lang` + `regionLabel`), `themeSlug`, `festivalDesign`, `accentPalette`, `heroImage`, `culturalNote`, `priority`, `enabled`.

---

## 5. Regional Priority Rules & Multi-Festival Selection

`resolveActiveRegionalFestivals()` & `buildGreetingSequence()` enforce:
1. **No forced geolocation:** defaults to configured website region **`KA` (Karnataka)**; visitors may optionally switch region manually (`localStorage` key `anth-festival-region`).
2. **Exact regional match first** (`KA` leads under both `KA` and `ALL_INDIA`; switching to `TN` elevates `Pongal` first; switching to `AP_TS` elevates Telugu `Sankranti` first).
3. **Simultaneous regional festivals preserved:** on Jan 14 IST under `KA`, active sequence cycles **Pass 1 (primary greetings):** `Happy Makara Sankranti` (Karnataka) → `Happy Sankranti` (AP & Telangana) → `Happy Pongal` (Tamil Nadu) → `Happy Uttarayan` (Gujarat) → `Happy Magh Bihu` (Assam) → `Happy Uttarayani` (Uttarakhand) → **Pass 2 (verified regional/local-language greetings):** `ಮಕರ ಸಂಕ್ರಾಂತಿ ಹಬ್ಬದ ಶುಭಾಶಯಗಳು` (`kn`), `Happy Thai Pongal`, `இனிய பொங்கல் நல்வாழ்த்துகள்` (`ta`), etc.
4. **Honest attribution:** every greeting displays its own `regionLabel` badge (`Karnataka`, `Tamil Nadu`, `Kerala`, `Seasonal`, etc.) — never presenting a state festival as pan-Indian.
5. **Graceful fallback:** outside configured festival windows (e.g., Feb 10, 2027), returns `hasActiveFestival: false` and `greetings: []`, displaying the standard Anthariksha Forest theme with zero empty bar or clutter.

---

## 6. Typewriter & Erase Greeting Animation

Built in [FestivalGreetingRotator.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/components/FestivalGreetingRotator.jsx) and mounted cleanly inside:
- [FestivalSceneHero.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/themes/FestivalSceneHero.jsx) (when a festival scene hero is live — e.g., Christmas, Pongal, Makara Sankranti, Onam).
- [HomePage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/HomePage.jsx) (compact top bar **only** when `!usesSceneHero && regional.hasActiveFestival` — e.g., Kannada Rajyotsava Nov 1 — preventing duplicate greetings).

**Timing & guarantees:**
- `TYPE_MS = 58`, `HOLD_MS = 1900`, `ERASE_MS = 28`, `GAP_MS = 320`.
- **Zero CLS:** invisible CSS Grid stack (`invisible col-start-1 row-start-1`) reserves the longest greeting string's exact box height. **Measured in headless Edge:** `heightAtT1 = 28px`, `heightAtT2 = 28px`, **`clsDeltaPx = 0`**.
- **Accessibility:** `aria-live="off"` on animated characters, static `.sr-only` summary of active greetings, `lang` attribute per phrase (including `kn`, `ta`, `ml`, `te`), `Pause/Play` toggle (`aria-pressed`), `Prev/Next` buttons.
- **Reduced motion:** `useReducedMotion()` displays the primary greeting statically with manual `Prev/Next` controls; CSS stops cursor blink.

---

## 7. Admin Panel & Optional Database Dependencies

- **[RegionalFestivalPanel.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/RegionalFestivalPanel.jsx)** embedded directly in [ThemeStudioView.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/admin/modules/ThemeStudioView.jsx):
  - Enable/disable, edit name/local name, language selector (`13` languages), multi-state toggle chips, IST start/end date override (with lunar warning notes), priority (`0–100`), linked theme slug, multi-line greetings editor.
  - **Live Greeting Sequence Simulator** (date presets: Today, 14 Jan 2027 Harvest Week, 1 Nov 2026 Kannada Rajyotsava, 25 Dec 2026 Christmas, 10 Feb 2027 Default + region selector).
  - **Save Local Preview** (`localStorage` immediate preview), **Save to DB (SQL 119)** (super-admin + MFA step-up gated), and **Restore Defaults**.
- **Optional SQL Package (prepared locally — NOT executed):**
  - [119_REGIONAL_FESTIVAL_ENGINE.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/119_REGIONAL_FESTIVAL_ENGINE.sql) — Staging-guarded (`v_treks >= 28` + Step 41 helper checks `_theme_publisher_ok`, `_require_admin_step_up`, `_audit(text,text,text,text,jsonb,uuid)`), creates `public.site_regional_festivals` with RLS (anon/authenticated read enabled rows only) + 2 MFA-guarded RPCs (`admin_upsert_site_regional_festival`, `admin_delete_site_regional_festival`).
  - [119V_REGIONAL_FESTIVAL_VERIFICATION.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/119V_REGIONAL_FESTIVAL_VERIFICATION.sql) — strictly read-only (6 checks).
  - [119R_REGIONAL_FESTIVAL_ROLLBACK.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/119R_REGIONAL_FESTIVAL_ROLLBACK.sql) — drops RPCs and table cleanly.

---

## 8. Seasonal Themes & Existing Campaigns Preservation

- **All `46` themes in `src/lib/themeCatalog.js` preserved unchanged**, maintaining 100% parity with Step 41 SQL generated calendar seed (`test_theme_scheduler.mjs` B2 PASS) and `test_festival_scenes.mjs` B3 PASS.
- **Christmas (`2026-12-25`):** `christmas-new-year-grand` (P95) + `ChristmasHomepageAccent` (auto-expires `2026-12-27T00:00+05:30`) + regional `in-christmas` greetings all coordinate cleanly.
- **New Year (`2026-12-28` → `2027-01-03`):** `christmas-new-year-grand` transitions automatically to `new-year-celebration` (P88) then `forest-standard`.
- **Makara Sankranti & Pongal (`2027-01-14`):** Both themes remain preserved; Pongal P85 wins the global site theme unless an admin raises Makara Sankranti's priority, while the **Regional Greeting Rotator** guarantees Karnataka's `"Happy Makara Sankranti"` + Kannada greeting leads first by default for Karnataka visitors!

---

## 9. Verification, Build & Browser Evidence (2026-12-25)

| Check | Result | Evidence |
| --- | --- | --- |
| `node scripts/test_regional_festival_engine.mjs` | **9 passed, 0 failed** (`exit 0`) | Covers KA priority, Pongal, Makara Sankranti, Sankranti, Onam confirmed dates, IST boundaries, quiet fallback, validation, typewriter/zero-CLS/reduced-motion, emoji cleanup, SQL 119/119V/119R safety. |
| `npm.cmd run build:staging` | **PASS** (`18.84s`, `2184` modules) | `217` prerendered static SEO pages & `217` sitemap URLs. |
| `npm.cmd run quality:gate` | **`total=69 pass=69 fail=0 skip=0`** (`exit 0`) | Includes `test_regional_festival_engine.mjs`, `test_festival_scenes.mjs`, `test_theme_scheduler.mjs`, `test_phase13_christmas_announcements.mjs`, `test_seasonal_experience_engine.mjs`, `test_trending_gokarna_campaign.mjs` (all `/images/` verified in `public/` & `dist/`), `test_explore_navigation_e2e.mjs`, `test_master_repair_suite.mjs`, `scan:secrets`. |
| **Headless Edge live render (`1440×900` desktop)** | `clsDeltaPx: 0`, `overflowPx: 0` | `heightAtT1: 28px`, `heightAtT2: 28px`, live typing `"Merry"` → `"Merry Chri"` → `"Merry Christmas"`. Screenshot: [242_desktop_home_festival_hero_clean.png](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/evidence/242_desktop_home_festival_hero_clean.png) |
| **Headless Edge live render (`390×844` mobile)** | `overflowPx: 0`, `regionBadge: "SEASONAL"` | Mobile banner compacted from ~220px to ~65px; rotator controls wrap neatly with readable translucent `Karnataka` pill. Screenshot: [242_mobile_home_festival_hero_clean.png](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/evidence/242_mobile_home_festival_hero_clean.png) |

---

## 10. Remaining Owner Actions

1. **Optional SQL `119` (`uygidabjpzbcmmgwnrku` ONLY):** Review and execute [119_REGIONAL_FESTIVAL_ENGINE.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/119_REGIONAL_FESTIVAL_ENGINE.sql) followed by read-only `119V` **only** if you want database persistence for custom regional festival edits (built-in 42-festival registry and local preview work immediately without it).
2. **Annual Movable Festival Dates:** Enter verified IST dates in Admin → Theme Studio → **Regional Festival & Greeting Engine** for Ugadi, Mysuru Dasara, Deepavali, Onam, Karaga, Hampi Utsava, Bathukamma, Bonalu, Gudi Padwa, Ganesh Chaturthi, Durga Puja, etc.
3. **Optional UX Polish Decision (VD-10):** Decide whether to raise the floating mobile `Contact us` pill above the hero countdown chip and whether to sequence the Christmas popup + Gokarna campaign popup so only one modal appears per session.
4. **Release Approval:** Approve commit/push of `release/anthariksha-dec-2026` and Staging deploy before live authenticated Staging acceptance. (Production remains untouched.)

# Anthariksha Trekkers — Complete Festival & Seasonal Website Experience Engine

**Date:** 2026-12-05  
**Scope:** Local Staging-Ready Implementation (`Anthariksha-Trekkers`)  
**Safety Guarantee:** Production database (`nyeuhreixmpajemmhhwb`) untouched; zero remote SQL run; zero commits/pushes; all 28 `public.treks` / 25 static `TREKS`, booking/ticketing, operations extension, AI planners, and SEO metadata preserved.

---

## 1. Phase 1 Audit Summary — Why the Previous System Only Changed Colours

Prior to this upgrade, the Theme Studio (`src/lib/themeCore.js`, `src/lib/theme.js`, `src/admin/modules/ThemeStudioView.jsx`) drove only:
1. Four CSS colour variables (`primary`, `accent`, `surface`, `sand`), derived RGB triplets, and WCAG AA adjustments.
2. `hero_image_override` on `HomeHero.jsx`, a single dismissible `banner_message` on `AnnouncementBanner.jsx`, and allow-listed `sanitized_css`.
3. `HomePage.jsx`, `MainHeader.jsx`, `MainFooter.jsx`, and trek cards did not consume any structural composition, vector artwork, header trim, section ordering, button/card treatment, or ambient overlay metadata.
4. Step 20 `admin_schedule_site_theme` unconditionally rejected overlapping schedules (`23P01`), had no `priority`, no annual recurrence calculator (`Asia/Kolkata`), no server cron reconciliation (`sync_scheduled_site_themes`), and no persistent `theme_activation_history` table.

Instead of building a second disconnected theme system, we extended the existing `ThemeContext` / `themeCore` / `site_themes` / `ThemeStudioView` architecture additively.

---

## 2. Implemented File Inventory

| Component | Path | Responsibility |
|---|---|---|
| **Theme Catalog** | `src/lib/themeCatalog.js` | Complete 44-theme festival, seasonal, and tourism campaign catalog across 4 categories, layout archetypes, IST recurrence rules, section orders, and artwork/attribution metadata. |
| **Core Resolver & Validation** | `src/lib/themeCore.js` | Preserves 11 legacy `THEME_PRESETS` contracts + exports catalog themes, priority-aware `resolveEffectiveTheme()`, `analyzeScheduleConflicts()`, `computeAnnualRecurrenceWindow()` (Asia/Kolkata), `computeCountdownParts()`, `sanitizeExperienceConfig()`, and verified `/images/...` local asset allow-listing. |
| **Public Runtime Provider** | `src/lib/theme.js` | Reads Step 37 columns (`PUBLIC_COLUMNS_V2`) with graceful fallback pre-migration; binds `data-anth-theme`, `data-experience-layout`, `data-card-variant`, `data-btn-variant`, `data-typography-variant`, `data-motif`, and `data-animation` onto `<html>`. |
| **Original SVG Artwork** | `src/modules/themes/ThemeIllustrations.jsx` | 100% original inline vector illustrations (Christmas Tree/Baubles, Snow Peaks, Harvest Pongal Clay Pot/Kolam/Sun, Shiva Trishul/Crescent, Tricolour Dharma-inspired Wheel, Diwali Diya, Onam Pookalam, Holi Splashes, Monsoon Clouds/Cascades, Crescent Lantern) + `ThemeHeaderStrip`. |
| **Overlays & Countdown** | `src/modules/themes/ThemeDecorations.jsx` | GPU-light snowfall, rain streaks, diya embers/firework sparkles, Holi confetti (`prefers-reduced-motion` compliant), and live IST `CountdownWidget`. |
| **Multi-Layout Hero Engine** | `src/modules/themes/ThemeHeroLayouts.jsx` | Renders 6 distinct responsive Hero architectures: `editorial_left` (default `HomeHero`), `split_festive_stage`, `centered_celebration_countdown`, `cultural_panoramic_arch`, `patriotic_tricolour_frame`, and `alpine_expedition_banner` with local image `onError` fallback. |
| **Campaign Spotlight Band** | `src/modules/themes/ExperienceCampaignBand.jsx` | Dynamic `festival_campaign` section placed by theme `sectionOrder`, with regional state hub links for national events. |
| **Public Shell Integration** | `src/app/AppRouter.jsx`, `HomePage.jsx`, `MainHeader.jsx`, `MainFooter.jsx`, `src/index.css` | Binds global atmosphere overlays, dynamic homepage section order/visibility, decorative header ribbons, footer notes/artwork watermarks, and CSS card/button/typography attributes scoped to `body.public-site`. |
| **Admin Control Studio** | `src/admin/modules/ThemeStudioView.jsx` | Upgraded into **Seasonal Experience Studio**: 5 telemetry summary widgets, category/status filters, search bar, 45-entry visual library, Duplicate & New Theme actions, tabbed experience/layout/schedule editor, IST conflict & priority winner preview, lunar confirmation gate, responsive Sandbox (`Desktop` / `Tablet` / `Mobile` + route selector), and `theme_activation_history` view. |
| **Staging SQL Package** | `ANTHARIKSHA_STAGING_SQL/37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql`, `38_SEASONAL_EXPERIENCE_ENGINE_VERIFICATION.sql`, `00_README_EXECUTION_GUIDE.md` | Transactional staging migration (`site_themes` additive columns, `theme_activation_history` RLS table, `/images/` content check widening, `admin_schedule_site_theme_v2`, `admin_set_theme_archive_status`, `get_effective_site_theme`, `sync_scheduled_site_themes`, optional 5-min `pg_cron` setup). |
| **Automated Test Suite** | `scripts/test_seasonal_experience_engine.mjs` | Covers catalog completeness (44 themes + default), contrast compliance, distinct flagship layouts, IST countdown math, IST fixed recurrence & lunar confirmation blocking, priority overlap resolution, XSS sanitization, fallback behavior, and Step 37–38 SQL safety. |

---

## 3. Complete 44-Theme Catalog & Maturity Matrix

### Flagship Multi-Layout Themes (`full_custom_layout` — 19 Themes)
1. **Winter & Christmas (7):** `christmas-wonderland`, `christmas-snowfall`, `christmas-luxury`, `new-year-celebration`, `new-year-countdown` (live IST countdown), `christmas-new-year-grand` (combined flagship + P95), `winter-himalayan-adventure`.
2. **Indian Festivals (8):** `pongal`, `republic-day`, `maha-shivaratri`, `holi`, `independence-day`, `onam`, `diwali-festival`, `christmas-winter`.
3. **Seasonal (3):** `monsoon-treks`, `winter-cloud-sea`, `himalayan-snow-season`.
4. **Campaigns (1):** `anniversary-special`.

### Curated Experience Archetype Variants (`themed_variant` — 25 Themes)
5. **Indian Festivals (11):** `ugadi`, `baisakhi`, `ram-navami`, `eid-celebration`, `buddha-purnima`, `raksha-bandhan`, `janmashtami`, `ganesh-chaturthi`, `navratri`, `dussehra`, `gandhi-jayanti`.
6. **Seasonal (5):** `spring-adventure`, `summer-meadows`, `autumn-exploration`, `mountain-adventure-season`, `international-travel-season`.
7. **Tourism Campaigns (9):** `world-tourism-day`, `world-environment-day`, `earth-day`, `international-mountain-day`, `womens-day-trekking`, `long-weekend-escape`, `monsoon-waterfall-season`, `sunrise-trek-campaign`, `wildlife-nature-week`.

*Total = 44 Seasonal / Festival / Campaign Themes + Default `forest-standard` = 45 Studio Presets.*

### Date & Recurrence Policy
- **Fixed Solar Observances (`annual_fixed`):** `christmas-*`, `new-year-*`, `pongal`, `republic-day`, `independence-day`, `gandhi-jayanti`, `womens-day-trekking`, `earth-day`, `world-environment-day`, `world-tourism-day`, `international-mountain-day` compute exact `Asia/Kolkata` (`+05:30`) windows via `computeAnnualRecurrenceWindow()`.
- **Movable / Lunar Festivals (`lunar_confirm`):** `diwali-festival`, `holi`, `maha-shivaratri`, `ugadi`, `baisakhi`, `ram-navami`, `eid-celebration`, `buddha-purnima`, `onam`, `raksha-bandhan`, `janmashtami`, `ganesh-chaturthi`, `navratri`, `dussehra` set `dateRequiresConfirmation: true` and block automatic speculative scheduling until an admin confirms verified calendar dates.

### Image & Asset Copyright Status
- Zero external unverified or copyrighted stock assets were introduced. Every theme uses Anthariksha Trekkers' existing verified local trail & heritage photography (`/images/web/*.webp`) combined with 100% original inline SVG vector art (`ThemeIllustrations.jsx`).

---

## 4. Database Scheduling, Priority, Fallback & Security Design (Staging Only)

- **Staging Migration Required:** Run `37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql` then `38_SEASONAL_EXPERIENCE_ENGINE_VERIFICATION.sql` on Staging (`uygidabjpzbcmmgwnrku`) after owner review.
- **Server-Authoritative Transitions (`sync_scheduled_site_themes`):**
  - Acquires `pg_advisory_xact_lock(hashtext('anth_site_themes_live'))`.
  - Auto-deactivates expired active themes when `ends_at <= now()`, logging `'auto_deactivated'`.
  - Evaluates in-window scheduled rows ordered by `priority DESC, starts_at DESC`; validates tokens; promotes winning theme or falls back cleanly if none active.
  - Wraps promotion in `EXCEPTION WHEN OTHERS`, incrementing `failure_count`, writing `last_error`, appending `'failed'` to `theme_activation_history`, and **preserving the previous valid active theme**.
  - `sync_scheduled_site_themes()` execute privilege is granted strictly to `service_role` / `pg_cron`, revoked from `public`, `anon`, and `authenticated`.
- **Admin Authorization:** Live activation, scheduling, archiving, and rollback remain strictly restricted to `super_admin` (`_theme_publisher_ok()`) + server AAL2 step-up (`_require_admin_step_up()`). Direct table writes to `site_themes` remain forbidden.

---

## 5. Verification Ledger

### Tested & Passing Locally
1. `node scripts/test_seasonal_experience_engine.mjs` — **8 / 8 passed** (catalog counts, WCAG AA contrast across all 45 themes, flagship distinct archetypes/motifs/cards, IST countdown accuracy, IST fixed recurrence & lunar gate, priority conflict resolution, XSS & fallback guards, SQL Step 37–38 checks).
2. `npm run test:p0` — **33 / 33 passed**.
3. `npm run test:iam` — **55 / 55 passed**.
4. `node scripts/test_booking_ticketing.mjs` — **6 / 6 passed**.
5. `node scripts/test_operations_extension.mjs` — **4 / 4 passed**.
6. `npm run scan:secrets` — **509 files scanned, 0 blocking findings**.
7. `npm run build` & `npm run build:staging` — verified passing zero errors (see Step 5 build check).
8. `npm run test:site` — **23 / 24 passed** (all 7 Theme Studio / Theme Flash / Step 20 / Step 22 SQL tests passed; the single mismatch is a pre-existing regex check in `test_site.mjs` for `BookingModal.jsx`'s state variable name `policyAccepted` vs Booking module's `termsAccepted`).

### Pending Manual Staging Execution
- Executing `37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql` and `38_SEASONAL_EXPERIENCE_ENGINE_VERIFICATION.sql` on Staging (`uygidabjpzbcmmgwnrku`) via Supabase SQL Editor (and confirming whether `pg_cron` extension is enabled or invoking `sync_scheduled_site_themes()` via scheduled Supabase Edge Function).
- End-to-end live database smoke test (saving drafts, priority overlap scheduling, cron auto-promotion, and `theme_activation_history` readout) once Step 37 is applied on Staging.

# 68 — Homepage Trek Card Grid (3 Columns) & Badge Overlap Fix

**Date:** 2026-12-20
**Status:** Implemented and verified locally across `1440×900`, `1280×800`, `768×900`, and `390×844`. Not committed, pushed, or deployed.
**Note:** Existing report `68_ADMIN_CONTROL_ROOM_INDEPENDENT_SCROLL_FIX_REPORT.md` was preserved untouched.

## Root Cause

1. **Compressed 4-column desktop grid:** `TrendingSeasonalTreks.jsx` rendered `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`, squeezing 4 cards into a single desktop row (`>=1280px`). `ExperienceRail` in `HomepageSections.jsx` defaulted to `CardRail`'s `lg:grid-cols-4`.
2. **Colliding absolute badge containers:** On `TrendingSeasonalTreks.jsx`, the category/difficulty group used `absolute top-3 left-3` while the availability badge (`Available` / `Coming Soon` / `Closed`) sat independently at `absolute top-3 right-3`. Measured before-fix bounding-box collisions on **6 of 6** cards at `1440×900`:
   - `trending-card-kudremukh`: `Moderate` vs `Available` (`31×25 px` overlap)
   - `trending-card-kurinjal`: `Moderate` vs `Available` (`8×25 px` overlap)
   - `trending-card-gadaikallu`: `Moderate` vs `Coming Soon` (`72×25 px` overlap)
   - `trending-card-bandaje-ballalarayana-durga`: `Difficult` vs `Coming Soon` (`58×25 px` overlap)
   - `trending-card-valikunja`: `Moderate` vs `Available` (`10×25 px` overlap)
   - `trending-card-netravati`: `Difficult` vs `Available` (`46×25 px` overlap)
3. **Wishlist clearance on `ExperienceCard.jsx`:** The top-left badge strip did not reserve right-side clearance for the `top-3 right-3` wishlist heart button.

## Files Changed

- `src/modules/design_team/home/TrendingSeasonalTreks.jsx`
  - Changed grid to `grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-6` (and skeleton grid to 3 columns).
  - Replaced dual colliding `absolute` badge blocks with a single `absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-1.5` container so badges wrap cleanly onto a second row on narrower widths without ever merging.
  - Added `whitespace-nowrap leading-none` to category, difficulty, and status pills.
  - Added `shrink-0` to the `Explore` / `Book` action group for consistent bottom baseline alignment.
  - Updated image `sizes` attribute and animation stagger (`index % 3`) to match 3 columns.
- `src/modules/design_team/cards/ExperienceCard.jsx`
  - Added `right-14` clearance on the top-left badge row so badges wrap before touching the wishlist button.
  - Added `whitespace-nowrap leading-none` on difficulty/offer/status badges, updated `sizes` and `index % 3` stagger.
- `src/modules/design_team/home/HomepageSections.jsx`
  - Added `cols = 'lg:grid-cols-3'` support to `ExperienceRail` and passed `cols="lg:grid-cols-3"` to `WeekendGetaways` while keeping all 4 weekend cards intact.

No trek cards were removed and no pricing, availability, or catalogue data was altered.

## Verification (Edge CDP against `dist/` preview)

| Section / Viewport | Columns | Cards | Badge Overlaps | Horizontal Overflow |
| --- | :---: | :---: | :---: | :---: |
| `#trending-treks` @ `1440×900` | `3` | `6` | `0` | `false` |
| `#trending-treks` @ `1280×800` | `3` | `6` | `0` | `false` |
| `#trending-treks` @ `768×900` | `2` | `6` | `0` (wrapped cleanly) | `false` |
| `#trending-treks` @ `390×844` | `1` | `6` | `0` | `false` |
| `#weekend-title` @ `1440×900` | `3` | `4` | `0` (vs wishlist heart) | `false` |

All 6 trending card images decoded cleanly in the spotless capture (`ok: true`, `natW > 0`).

## Screenshots

Artifact folder: `C:\Users\sk903\.gemini\antigravity\brain\a4471444-18a7-4347-ae33-2756932c5a03\task56_evidence\`

- Before: `before_home_trending_1440.png`, `before_home_trending_390.png`
- After: `spotless_home_trending_row1_1440.png`, `spotless_home_trending_row2_1440.png`, `spotless_home_trending_768.png`, `spotless_home_trending_390.png`, `spotless_home_weekend_1440.png`

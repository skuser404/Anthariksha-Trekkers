# 289 — Final Functionality and Bug Closure Report

- **Date / Time (IST):** 2026-12-26 20:52 IST
- **Scope:** All defects closed during the final sprint (`287` → `288`), plus cumulative verified functional closures across the release branch.

---

## 1. Defects Closed in Final Pass (Verified After Final Rebuild)

| ID | Defect | Root Cause | Exact Files Fixed | Verification Evidence |
| --- | --- | --- | --- | --- |
| **UI-IMG-01** | Unwanted third-party photos & visible photographer attribution labels on Explore India / International Adventures / Country & Region explorer cards | `<ExplorerPhoto>` and `<PhotoCredit>` rendered Wikimedia Commons photos and credit labels directly on 4 explorer components *(note: no new screenshot attachments arrived in the 20:40/20:42 prompts; matched cleanly via codebase `<PhotoCredit>` + `<ExplorerPhoto>` audit)* | [DestinationExplorerCards.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/home/DestinationExplorerCards.jsx), [CountryCard.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/destination_discovery/components/CountryCard.jsx), [RegionCard.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/destination_discovery/components/RegionCard.jsx), [DestinationExplorerPage.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/destination_discovery/pages/DestinationExplorerPage.jsx) | Replaced with clean dark forest/midnight gradient & typographic header cards (preserving `FeaturedIndianTrekCard` DriveImages for Kudremukh/Kyatanamakki). `test_destination_explorer.mjs` (`22/22 PASS`, updated to assert `!<PhotoCredit\|<ExplorerPhoto`). `dist/index.html` & `dist/destinations.html`: `PHOTOCREDIT=False`. Edge 12/12 checks: `explorerImgCount=0`, `photoCreditText=false`. |
| **UI-TIME-01** | `CountdownWidget` silently wrapped expired dates forward by 365 days instead of hiding like `CountdownPill` | `computeCountdownParts` in `src/lib/themeCore.js` rolls expired targets to `nextYear`; `CountdownPill` guarded `target > now`, whereas `CountdownWidget` did not | [ThemeDecorations.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/themes/ThemeDecorations.jsx#L253-L289) | Added explicit `isExpired = Number.isFinite(targetMs) && targetMs <= now` early `return null` and stopped interval when expired. `test_seasonal_experience_engine.mjs` (`8/8 PASS`) asserts expiry guard in both `CountdownWidget` and `CountdownPill`. |
| **A11Y-TAP-01** | Footer links (e.g., `FAQ` at `26.5 × 19 px`) fell below `28×28 px` mobile tap target at `390x844` | Plain inline `<a>` link style had no minimum interactive hit box (`text-[14.5px]`) | [MainFooter.jsx](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/footer/MainFooter.jsx#L80-L125) | Added `inline-flex min-h-[28px] min-w-[28px] items-center` to `link` and tightened `space-y-2.5` → `space-y-1.5` to keep visual rhythm. Re-verified across all 6 mobile `390x844` routes on Edge: **`smallTaps: 0`** on every route (previously `2`). |
| **TEST-DOM-01** | False-positive `smallTaps` count on visually hidden `sr-only` `Skip to content` anchor (`1×1 px`) | CDP audit script did not exclude `.sr-only` skip link | Scratch `audit_281_a11y_perf.mjs` | Excluded `.sr-only` skip link; added `oldPhoneSnippet`, `consoleErrors`, `exceptions`, `brokenImgs`, `photoCreditText`, `explorerImgCount`. |

---

## 2. Previously Closed Core Release-Branch Fixes (Re-Verified in `72/72` Gate)
- **Official business contact (`+91 91878 76375`):** `0` hits for `99027` / `9902704361` across `index.html`, `src/`, and `dist/` (customer & placeholder `9876543210` preserved). **Live finding:** Staging Supabase DB (`uygidabjpzbcmmgwnrku`) still returns `+91 99027 04361` on desktop `1440x900` views until owner runs `02_CONTACT_NUMBER_UPDATE.sql`.
- **Skandagiri `COMING SOON` 10-layer lockdown:** Frontend (`pricingRules`, `pricing`, `treks`, `unifiedCatalog`, `BookingModal`, `bookingService`, `TrekItineraryPage`) + Admin (`tripLifecycle`, `TripStatusView`, `PriceEditor`, `ItineraryEditor`, `useAdminCatalogue`). `dist/experiences/skandagiri.html`: `1899=False`, `Book Now=False`, `old_phone=False`.
- **Gokarna NY27 expiry cutoff:** `endsAt = '2026-12-30T23:59:59+05:30'` + `isGokarnaNy27Expired()` in `seasonalCampaignCatalog.js`, wired into banner & campaign page (`test_trending_gokarna_campaign.mjs` test #10 PASS).
- **`ADM-RBAC-03`:** Scoped `cms.create` / `cms.edit` / `cms.publish` checks in `AnnouncementManager.jsx`.
- **`EH-05` mobile hero double download:** `TrekItineraryPage.jsx` responsive `sizes="(max-width: 640px) 260px, 100vw"` (`332 KB → 65 KB` on mobile Kudremukh).
- **`SEO-P1` & `SEO-P2`:** Applied cleanly (`0` truncated descriptions across `217` prerendered pages).
- **Security dependency upgrades:** `react-router-dom@7.18.8` (`react-router@7.18.8`) + `vite@6.4.6` (`esbuild@0.25.12`), `@vitejs/plugin-react@4.7.0` kept (`npm audit`: `0` prod + `0` dev).

---

## 3. Open Items Explicitly NOT Auto-Changed (Owner / Content Decisions)
- **`HomepageSections.jsx:274` (`InternationalAdventures` — "Beyond the Ghats"):** Still passes `destinationPhoto(p.id)?.src` (Wikimedia CC BY assets) to `FeaturedDestinationCard` **with no visible `<PhotoCredit>`** — flagged in Reports `290` & `294` for owner copyright decision (do not remove credit silently without choosing owned/typographic replacement).
- **`D-M7`:** 4 swim phrases + Kodachadri `"dangerously awesome"` in `src/data/trekCatalog.js:87,89,94,300,598`.
- **`D-M21`:** KP overnight wording in `trekCatalog.js:138,143-144`.
- **`D-M27`:** Netravati difficulty mismatch (`cms.js:53` Easy-Moderate vs `trekCatalog.js:153` Difficult).
- **`D-M8`:** Manali `18999` vs hosted DB tariff.
- **`D-M16`:** Retire `/new-year-gokarna-2027` after 2 Jan 2027.
- **`EH-19`:** Bandaje (`ka-dakshina-kannada` vs missing `ettina-bhuja` link — district border needs owner confirmation).
- **`EH-04`:** 10 unescaped state itinerary titles (`61–68` chars).
- **`EH-03`:** Single-segment soft-404 on live host.

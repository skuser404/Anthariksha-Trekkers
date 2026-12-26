# 249 — SEO Engineering Handover Validation

- **Date:** 2026-12-26 IST
- **Source Handover:** `D:\AT\anthariksha-marketing-drafts\docs\marketing\FINAL_HANDOVER_FOR_ANTIGRAVITY.md` (`EH-01..EH-19`), `patches/SEO-P1_trek_metadata.patch`, `patches/SEO-P2_state_descriptions.patch`, `workbooks/seo_issue_register_pass3.csv` (`TS-31..TS-41`).
- **Rule Respected:** Neither `SEO-P1` nor `SEO-P2` was applied to `src/config/seoMeta.js` (awaiting explicit owner approval `D-M17` / `D-M19`).

---

## 1. Independent Verification of Built `dist/` (217 Prerendered HTML Pages)

| Metric | Live Site (`0aabbc8`, per Claude) | Current Release `dist/` (`28923aa` + local) | Status |
| --- | :---: | :---: | :---: |
| Total prerendered HTML pages | 217 | **217** | Verified |
| Descriptions ending in `…` | 176 | **176** (`23` trek, `124` stateDest, `29` stateItn, `0` other) | Confirmed — awaiting `SEO-P1` + `SEO-P2` |
| Titles `> 60` chars | 27 (old build) | **10** (all AP/KL/TN itineraries, `61–68` chars) | Confirmed (`EH-04`) |
| Duplicate descriptions / titles | 0 / 0 | **0 / 0** | Pass |
| Pages with `<h1>` count `!= 1` | 0 | **0** | Pass |
| `<img>` missing `alt` | 0 | **0** | Pass |
| `og:image` using `logo.png` (1.5 MB) | 38 | **0** | **Fixed in release (`TS-38`)** |
| `og:image` using Wikimedia thumbnails | 160 | **160** | Confirmed (`EH-06`) |
| Trek page static word count (median) | ~272 | **249** (`min 232 kurinjal`, `max 408 netravati`) | Confirmed (`EH-07`) |
| `sameAs` includes LinkedIn | Missing | **Present** (`instagram.com/anthariksha_trekkers/` + `linkedin.com/company/anthariksha-trekkers/`) | **Already fixed in release (`EH-17`)** |
| State landing pages link to `/itineraries` | Missing (per Claude) | **All 4 `true`** (`TN`, `KL`, `MH`, `AP`) | **Already present in release (`EH-19` partial)** |
| Bandaje links (`/destinations/ka-chikkamagaluru`, `/experiences/ettina-bhuja`) | Missing | **Both `false`** (note: `trekLocations.js` maps `bandaje` to `ka-dakshina-kannada`) | Confirmed (`EH-19` partial — owner/geo check) |
| Skandagiri static HTML (`Book Now` / `₹1,899` / `Year-round`) | Present (live) | **`false` / `false` / `false`** | **Fixed in release (`EH-14` code side)** |

---

## 2. Patch Validation (Read-Only — NOT Applied)

| Patch | Target | `git apply --check` | Findings | Owner Decision |
| --- | --- | :---: | --- | --- |
| `SEO-P1_trek_metadata.patch` | `src/config/seoMeta.js` | **Exit `0` (clean)** | Adds sentence-boundary clamp and `Coming Soon` branch for `availabilityStatus === 'coming_soon'`, eliminating all 23 cut trek descriptions and fixing Skandagiri title/description. | **`D-M17` + Skandagiri title choice** |
| `SEO-P2_state_descriptions.patch` | `src/config/seoMeta.js` (stacks on top of P1) | Stacked on P1 (`ABBREVIATION_END` + `GUIDE_KIND` + `shortSeason`) | Fixes remaining 153 cut state descriptions + prevents `"St."`/`"Dr."`/`"c."` mid-sentence cuts. Not yet full-built in repo until P1+P2 are authorized together. | **`D-M19`** |

---

## 3. Complete `EH-01..EH-19` Disposition Table

| ID | Priority | Engineering Classification | Notes / Next Step |
| --- | :---: | --- | --- |
| `EH-14` | P0 | **Implemented in release branch (pending deploy + DB check + `D-M28` notice copy)** | `trekCatalog.js:259` already `coming_soon` / `bookable: false`; add owner-approved 1 Jan 2027 notice after `D-M28`. |
| `EH-13` | P1 | **Pending Owner Approval (`D-M7`, `D-M21`, `D-M27`, `D-M8`, `D-M16`)** | Confirmed `4` swim lines + `"dangerously awesome"` + Shesha overnight line in `trekCatalog.js`, and `Netravati` FAQ vs listing mismatch (`cms.js:53` vs `trekCatalog.js:153`). |
| `EH-15` | P1 | **Partially Resolved in Release (Verify Post-Deploy)** | On `412×823` mobile `dist/`, `"Book Now"` (Kudremukh) / `"Opening Soon"` (Skandagiri) already render at **`topPx: 331` (first screen)**, not 6,800px down. Optional persistent sticky enquiry/WhatsApp bar can follow `D-M9`. |
| `EH-08` | P1 | **Pending Owner Approval (`D-M9`)** | Account-free enquiry requires owner sign-off on spam/rate-limit rules and Supabase policy update. |
| `EH-01` | P1 | **Pending Owner Approval (`D-M17`)** | `SEO-P1` dry-runs cleanly (`exit 0`). |
| `EH-02` | P1 | **Pending Owner Approval (`D-M19`)** | `SEO-P2` reviewed; apply after `SEO-P1`, then run full `build:staging` + `quality:gate`. |
| `EH-11` | P1 | **Pending Owner Approval (`D-M3`)** | Consent-gated first-touch UTM/referrer capture + SQL prepared on approval. |
| `EH-19` | P2 | **State Landings Already Fixed / Bandaje Pending** | All 4 state pages link to `/itineraries`. Verify whether Bandaje should cross-link `ka-dakshina-kannada` (actual `trekLocations.js` district) or `ka-chikkamagaluru`, plus `ettina-bhuja`. |
| `EH-03` | P2 | **Pending Routing Change Approval (`TS-31`)** | Confirmed `vercel.json` catch-all rewrites (`/:section(experiences|destinations)/:slug`, `/:state(...)/:kind/:slug` → `/app-shell`) produce HTTP `200` soft 404s. Fix = build-time known-slug rewrite list falling through to `404.html`. |
| `EH-05` | P2 | **FIXED in this pass** | Root cause proven (`TrekItineraryPage.jsx:310` `sizes="100vw"` vs `prerender.mjs` `HERO_SIZES`). Updated to `sizes="(max-width: 640px) 260px, 100vw"`. See Report 247 for before/after numbers. |
| `EH-07` | P2 | **Pending Verified Facts (`D-M21`)** | Static trek word median `249`; expand `prerender.mjs` to emit itinerary days/inclusions/FAQs once verified facts arrive. |
| `EH-12` | P2 | **Pending Owner Approval (`D-M6`)** | Skandagiri notify-me CTA (`WEB-SKA` or consented form). |
| `EH-16` | P2 | **Admin Data Issue (Not Code — `D-M29`)** | Confirmed `+91 91878 76375` does NOT exist in `src/`; source is hosted DB campaign record. Owner to confirm or update in Admin. |
| `EH-04` | P3 | **Pending Owner Approval (`D-M19`)** | `10` itinerary titles `61–68` chars verified. |
| `EH-06` | P3 | **Pending Future Build Pipeline (`TS-37`)** | `160` Wikimedia `og:image` URLs verified. |
| `EH-09` | P3 | **Blocked on GBP Verification (`D-19`)** | Update `share.google` link after GBP verification. |
| `EH-17` | P3 | **Already Fixed in Release Branch** | `dist/index.html` `sameAs` already includes both Instagram and LinkedIn. |
| `EH-10` | P3 | **Pending Owner Choice (`D-SEETHA`)** | `Seethabumi` vs `Seethabhumi` + 301 redirect. |
| `EH-18` | P3 | **Hosting Setting (Owner — Vercel)** | `http://www` two-hop redirect is configured in Vercel Domain settings, not repository code. |

*(No ranking or traffic improvement is claimed from local metadata checks or patches.)*

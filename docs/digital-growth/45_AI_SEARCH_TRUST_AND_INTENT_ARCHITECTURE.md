# 45 — AI Search, Trust Framework & Search-Intent Architecture

**Date:** 2026-12-24  
**Integrity Rule:** Zero fabricated search volumes, keyword difficulties, rankings, reviews, certifications, or "best in Bangalore" claims. AI search readiness focuses strictly on factual clarity, structured entity consistency, and verifiable trust — never manipulative schema or hidden text.

## 1. Intent-Led Mapping (Target Queries → Existing Pages)

| Search Intent | Primary Existing Page | Current Verification / Gap | New Page Needed? |
|---|---|---|---|
| Best trekking company in Bangalore / Safe genuine operators | `/` + `/about` + `/contact` | Shows team hierarchy (`R. Manoj`, `G. Sunil Kumar`, `Anushka`, `S Priyanshi`), phone `+91 99027 04361`. **Gaps:** unverified *"Certified trek leads"* (`D-24`), legal entity/address/email still `[PENDING]`. | No — strengthen verified proof on `/about` & `/contact`. |
| Best treks near Bangalore | `/experiences` + `/destinations/in-ka` | 25 published treks linked cleanly to full-page `/experiences/:slug`. | Optional `/guides/*` only after owner sign-off (`E-16`). |
| Weekend trekking trips from Bangalore | `/packages` + `/experiences?filter=weekend` | Dedicated weekend section exists on `/packages`. | No — add factual Friday-night-to-Sunday breakdown from verified batch notes. |
| One-day / Two-day trekking trips from Bangalore | `/experiences` (filter/duration) | Individual trek pages show verified `duration` & `fromBangalore`. **Gap:** reconcile `Kyatanamakki` `1 Day` static vs `2 Day` DB (`D-04`). | Optional curated guide once durations are reconciled (`E-16`). |
| Best monsoon treks in Karnataka | `/destinations/in-ka` + trek `bestSeason` | Needs owner-verified season windows (`C-14`) and Forest Dept notice accuracy (Skandagiri suspended **on** `01-01-2027` only, per 19 Dec 2026 notice). | Optional seasonal guide after `C-14`. |
| Kudremukh trek from Bangalore | `/experiences/kudremukh` + `/destinations/dst-kudremukh` | Full-page experience verified (`25/25` E2E, `₹4,499` With Transport, `Without Transport` = `On enquiry`). | No — single canonical page prevents cannibalisation. |
| Netravati trek from Bangalore | `/experiences/netravati` | Static shows `Samse · Karnataka`; DB conflict vs Charmadi flagged (`D-05`). | No — resolve `D-05` first. |
| Genuine trekking packages & verified prices | `/pricing` + `/experiences/:slug` | Live integer-paise matrix; zero invented `Without Transport` fares. | No. |
| Trekking packages with transport / without transport | `/experiences/:slug` | Selector present on all 25 treks; `Without Transport` honestly displays `On enquiry` until owner configures fares in Admin (`trek_pricing`). | No. |
| Beginner-friendly / Moderate / Difficult treks | `/explore#difficulty` + `/experiences?difficulty=...` | Clear difficulty guide on `/explore#difficulty`. | No. |

## 2. Verifiable Trust Framework (Evidence vs Pending Owner Input)

| Trust Signal | Current Evidence in Codebase | Status |
|---|---|---|
| Real company & leadership identity | `R. Manoj` (Founder & Lead Organizer), `G. Sunil Kumar` (Technology & Operations Lead), `Anushka` (Data & Operations Coordinator), `S Priyanshi` (Finance & Accounts Coordinator) in `complianceConfig.js:43-80` | **VERIFIED** |
| Real contact phone & WhatsApp | `+91 99027 04361` (main). *Conflict:* `GOKARNA_NY27_CAMPAIGN` uses `9187876375` (`D-07`). | **PARTIAL — Owner to confirm `D-07`** |
| Official support/privacy email & street address | Currently empty / `[PENDING BUSINESS CONFIRMATION]` in `complianceConfig.js` | **OWNER ACTION REQUIRED** |
| Legal entity, CIN/Udyam/GSTIN & legal sign-off | `POLICY_VERSIONS.approvedForPublication = false` | **OWNER ACTION REQUIRED** |
| Transparent fares & unconfigured honesty | All 25 treks show verified `With Transport` fare; `0/25` invent a `Without Transport` fare (`On enquiry`). | **VERIFIED** |
| Genuine consented reviews only | Step `110` excludes editorial, guest, and unconsented rows from rating summary; no fake `AggregateRating` schema. | **VERIFIED (Local/SQL; hosted `110` pending approval)** |
| Certification & safety claims | *"Certified trek leads"* appears across `index.html`, `cms.js`, `InfoPages.jsx`, `HomeHero.jsx`, `themeCatalog.js` without naming a certifying body; swim/cliff-jump copy remains in `trekCatalog.js`. | **OWNER ACTION REQUIRED (`D-24`, `C-15`)** |

## 3. AI Search Eligibility Checklist

- **Factual structured headings:** Improved on `/experiences`, `/faq`, `/pricing`, `/contact`, and full-page `TrekItineraryPage` (`<h2>` per section).
- **Consistent entity (`@id`):** `TravelAgency` and `WebSite` `@id` refs intact in `index.html` and `prerender.mjs`; `sameAs` still needs verified LinkedIn & GBP URLs added after owner check.
- **Crawler access:** `public/robots.txt` allows crawling of all public routes and disallows only the 4 staff portals; private/account routes use `X-Robots-Tag: noindex`.
- **No manipulative signals:** Zero fake `llms.txt` instructions, zero hidden text, zero fabricated `AggregateRating`/`Product` review markup.
- **Ranking disclaimer:** Neither #1 rankings nor AI recommendation selection can be promised for Kudremukh or any query.

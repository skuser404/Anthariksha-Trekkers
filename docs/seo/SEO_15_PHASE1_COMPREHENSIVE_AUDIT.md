# SEO 15: Phase 1 comprehensive SEO audit

**Date:** 22 December 2026. **Type:** audit only. No application code, database, configuration or deployment was changed.
**Skills followed:** technical-seo, seo-content-strategy, local-seo, web-performance, it-governance.
**Live site checked:** https://antharikshatrekkers.com (Production deployment of commit `0aabbc8`).
**Code checked:** branch `main` at `0aabbc8`, including the five uncommitted files left untouched (`package.json`, `package-lock.json`, `src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`, `src/admin/editors/ReviewModerationView.jsx`). Also compared with the unmerged branch `review/seo-phase-2` (commits `9d1cbc9`, `d9acc3c`, `d778a8e`; reports SEO_09 to SEO_14 on that branch).

## 1. How this audit was done

| Check | Method | Result source |
|---|---|---|
| Routes | `src/app/AppRouter.jsx`, `src/config/seoRoutes.js`, `vercel.json` rewrites | Code |
| Live crawl files and redirects | Read-only `GET`/`HEAD` requests to the live site, 22 Dec 2026 | Live |
| All 217 prerendered pages | Local staging build written to a scratch folder (not `dist/`), then a script read every page's title, description, canonical, H1, robots, JSON-LD, images and links | Local build |
| SEO tests | `npm run test:seo` → **16 passed, 0 failed**; `node scripts/test_seo_content.mjs` → **12 passed, 0 failed** | Local |
| Core Web Vitals | Google PageSpeed Insights API was called for three pages and **refused with error 429 (shared daily quota exceeded)**. No new performance figures were measured. Figures below are quoted from SEO_06 (20 Dec 2026) and SEO_10 (21 Dec 2026), lab tests, labelled as such | Earlier reports |
| Competitors | Three web searches on 22 Dec 2026. Only **which sites appeared** is reported. The search tool is not Google India and its order is not a ranking | Web search |

**Not measured:** search volumes, rankings, impressions, clicks, traffic, field Core Web Vitals (real users), competitor traffic or rankings. None are given in this report.

## 2. Existing SEO architecture (verified)

The site is a React single-page app on Vercel. Search visibility comes from a build-time pipeline:

1. `scripts/sitemapPlugin.mjs` runs after `vite build` and calls `scripts/sitemap.mjs` (writes `sitemap.xml`) and `scripts/prerender.mjs` (writes one static HTML file per sitemap URL with title, description, canonical, `hreflang="en-IN"`, Open Graph, JSON-LD and a text `<main>` with an H1 and links).
2. `vercel.json` serves those files first; other SPA paths are rewritten to `/app-shell`, which carries `noindex, follow`.
3. In the browser, `src/app/SeoManager.jsx` + `src/lib/seo.js` keep canonical, robots meta and breadcrumb JSON-LD in step with the route; `src/app/usePageTitle.js` updates title and social tags.
4. `src/config/seoRoutes.js` is the single route classification for all of the above.

Verified on the live site, 22 Dec 2026:

| Item | Result |
|---|---|
| `https://antharikshatrekkers.com/` | 200 |
| `www.` and `http://` | 308 → `https://antharikshatrekkers.com/` (single hop) |
| `anthariksha-trekkers.vercel.app` | 308 → canonical domain |
| Trailing slash `/experiences/` | 308 → `/experiences` |
| `/refund-policy` | 308 → `/cancellation-refund-policy` |
| `/no-such-page` | 404 |
| `/login` | 200 with `X-Robots-Tag: noindex, nofollow` |
| `robots.txt` | Allows public pages, blocks the four staff portals, names the sitemap |
| `sitemap.xml` | 217 URLs. **Corrected 22 Dec 2026:** the live sitemap has `<lastmod>` on 178 of 217 URLs (25 × 2026-07-17, 153 × 2026-12-06, from database `updated_at`); the 39 static and explorer URLs have none. The original "no `<lastmod>`" came from a local staging build, which uses the static catalogue only and writes no dates |
| `antharikshatrekkers.in` | **Does not resolve (DNS: non-existent domain)** |

Local build of all 217 sitemap pages:

| Check | Result |
|---|---|
| Duplicate titles / descriptions | 0 / 0 |
| Canonical equals sitemap URL | 217 of 217 |
| Exactly one H1 | 217 of 217 |
| Images without alt text / without width | 0 of 258 / 0 of 258 |
| Titles over 60 characters | 27 (all state-guide pages, 61–65 characters) |
| Descriptions under 120 / over 160 characters (raw HTML length) | 13 / 31 |
| Words in static `<main>` | min 115, median 143, max 1,122 |
| JSON-LD types | TravelAgency, PostalAddress, WebSite (home only), BreadcrumbList, TouristTrip, TouristDestination. **No FAQPage, no Organization `sameAs` beyond Instagram** |

Sitemap composition: 20 fixed pages, 25 treks, 11 Karnataka explorer guides, and **161 URLs for Tamil Nadu, Kerala, Maharashtra and Andhra Pradesh guides**. The core business (Karnataka treks from Bengaluru) is 36 of 217 URLs.

## 3. Findings

Priority scale: **Critical** = blocks safe promotion or measurement; **High** = clear loss of visibility, trust or bookings; **Medium** = worthwhile improvement; **Low** = tidy-up.
"DB?" = whether a database change is needed. "No" = code or content only. No finding needs a schema migration.

### Critical

| ID | Finding | Evidence | Affected files / routes | Business impact | Recommended solution | External dependencies | DB? |
|---|---|---|---|---|---|---|---|
| C1 | **No search data source is confirmed.** Search Console verification is an owner action and its status is unknown; no analytics is installed | `docs/seo/SEO_07`, SEO_12 (phase 2 branch); no verification token or analytics ID in the repo (by design); CSP allows `'self'` scripts only | Whole site | Indexing, queries and Core Web Vitals (field) cannot be confirmed; every later decision is a guess | Owner verifies the Domain property by DNS TXT, submits `sitemap.xml`, shares the Page indexing and Performance reports. Decide on analytics separately (digital-marketing-analytics skill) | Google account, DNS provider | No |
| C2 | **Trek facts with safety or legal risk are being promoted.** Phase 2 review lists conflicts: Kumara Parvatha overnight-stay ban and online booking (reported Mar 2026), Kudremukh division trail closure from 14 Jan 2026, Skandagiri permit slots and start time, Mullayanagiri online booking from Sep 2025, mandatory nature guides | SEO_09 Part B, Priority 1 (phase 2 branch), with its sources. **Not re-verified in this audit** | `/experiences/kumara-parvatha`, `/experiences/kudremukh`, `/experiences/netravati`, `/experiences/kodachadri`, `/experiences/narasimha-parvatha`, `/experiences/skandagiri`, `/experiences/kunti-betta`, `/experiences/mullayanagiri`, related `/destinations/*`; `src/data/trekCatalog.js` | Customers booking trips that cannot run as described; legal and safety exposure; loss of trust signals Google evaluates for travel content | Trek leads confirm each fact with a dated official source; correct the catalogue (code) or Control Room rows (data); add "last checked" dates and permit notes to trek pages | Karnataka Forest Department / Aranya Vihaara notices, trek leads | Data only, if the Control Room copy is used |
| C3 | **SEO Phase 2 is unmerged and overlaps Phase 1 files.** | `git diff main...review/seo-phase-2`: 100 files, including `scripts/prerender.mjs`, `src/lib/media.js`, `src/components/CampaignPopup.jsx`, `src/modules/design_team/home/HomeHero.jsx`, `src/components/AnnouncementBanner.jsx` | Build pipeline, homepage | Two parallel edits to the same files cause conflicts or silently undo Phase 2 performance work (phone downloads down 8–76 % in SEO_10) | Owner decides Phase 2 first (merge to `main` after Preview approval, or abandon). Start Phase 1 code only on top of that decision | Owner approval, Vercel Preview | No |

### High

| ID | Finding | Evidence | Affected files / routes | Business impact | Recommended solution | External dependencies | DB? |
|---|---|---|---|---|---|---|---|
| H1 | **Homepage logo and brand name do nothing when clicked on the homepage.** The logo is `<Link to="/">`. On `/` the pathname does not change, and `ScrollManager` only scrolls to the top when the pathname changes or a hash is present. A visitor scrolled down the homepage, or on `/#section`, clicks the logo or "Anthariksha TREKKERS" and nothing visible happens. Same in the mobile drawer (the click only closes the drawer) | `src/modules/design_team/header/BrandLogo.jsx` (`Link to="/"`); `src/app/ScrollManager.jsx` (`changedPage` check); `MainHeader.jsx:122` and `:455` | `/` (header, mobile drawer, footer logo) | Broken expected behaviour ("logo = top of home"); looks unresponsive; small engagement loss | In `BrandLogo`, when already on `/`, scroll to top (through Lenis when active) and clear any hash; keep normal navigation elsewhere. Respect `prefers-reduced-motion` | None | No |
| H1b | **Homepage campaign banner passes props `BrandLogo` does not support.** `light` and `showTagline` are ignored, so the logo renders in the dark tone (dark wordmark) on the dark campaign card, and adds another home link on the homepage | `src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx:101`; first noted in `docs/implementation/FINAL_PENDING_WORK/66_…REPORT.md` item 1, still present | `/`, `/offers` | Brand name hard to read on the banner; confusing extra "home" link | Use `tone="light"`; consider a non-link logo variant inside promotional cards | None | No |
| H1c | **Legacy header still in the code with `href="#"` logo.** Not rendered anywhere, but easy to re-import by mistake | `src/components/Navbar.jsx` (no importers); also unused `Hero.jsx`, `Journal.jsx`, `RotatingTags.jsx`, `ParallaxBreak.jsx`, `Footer.jsx` | None live | Maintenance risk; these files reference 10–20 MB media | Remove after owner approval (separate tidy-up change) | None | No |
| H2 | **Phone loading is slow on trek and listing pages** (lab). Phone LCP 7.3 s `/experiences`, 7.8 s `/experiences/kudremukh`, 7.3 s `/destinations/ka-chikkamagaluru` after Phase 2 (SEO_10, 21 Dec 2026, 390 px, 4× CPU, 1.6 Mbps). Main entry script 830.6 kB (244.7 kB gzip) in today's local build plus five vendor chunks preloaded on every page; `BookingModal`, `CampaignPopup`, `CustomerAuthModal`, theme overlays and `HomePage` are in the entry bundle; trek details open in a dialog after the app loads; a branded loading screen can hide the page for up to 5 s | `src/app/AppRouter.jsx` lines 7–26 (eager imports); build output 22 Dec 2026; SEO_06 and SEO_10 | All public pages, most on `/experiences/*` and `/destinations/*` | Slower first view on mid-range phones; likely poor field LCP/INP (unconfirmed until Search Console data exists) | Lazy-load modals and overlays on first use; render trek details in the page on direct visits; owner decision on the loading screen; measure with the SEO_10 method before and after | Owner decision (loading screen) | No |
| H3 | **Offer popup opens automatically 1.6 s after load** (Phase 2 delays the start until the page has loaded, but keeps auto-open) | `src/components/CampaignPopup.jsx:251` | All public pages not suppressed | Google's guidance treats intrusive interstitials on mobile as a negative page-experience signal; covers content on the first visit | Owner decision: open after scroll or a second page view, or replace with an inline banner on mobile | Owner decision | No |
| H4 | **The visible homepage H1 has no search terms and differs from the static H1.** Static HTML: "Curated Treks Across the Western Ghats & Beyond". After the app starts: CMS `hero_headline`, default "Born to Trek. Built to Explore." Neither mentions Bengaluru, Bangalore or Karnataka. The CMS can also replace the homepage title (`usePageTitle.js`) | `src/config/seoMeta.js` `'/'`; `src/modules/design_team/home/HomeHero.jsx:61`; `src/app/usePageTitle.js` | `/` | Weaker relevance for "weekend treks from Bangalore", the core commercial query; inconsistent signals between static and rendered page | Keep the slogan as styled tagline; make the H1 descriptive, e.g. "Weekend Treks from Bengaluru in the Western Ghats" (wording owner-approved); use the same text in static and rendered HTML; stop the CMS from overriding the SEO title, or show the CMS title only as an on-page heading | Owner wording approval | Optional: CMS text is data |
| H5 | **Weak brand entity.** An exact search for "Anthariksha Trekkers" on 22 Dec 2026 returned no page from the site (only similarly named "Antariksh" clubs). `.in` alias in config does not resolve. Structured data: `sameAs` lists only Instagram (LinkedIn link exists in the header); no `alternateName`; `logo` is the 1.5 MB `/images/logo.png`; no Google Business Profile link | Web search (note: not Google India); `nslookup`; `index.html` JSON-LD; `src/config/seoRoutes.js` `ALTERNATE_ORIGINS`; `public/images/logo.png` 1.5 MB | `/`, all pages (TravelAgency block) | Customers who hear the name on Instagram or WhatsApp may not find the site; spelling variants (Antariksha, Anthariksh) split brand searches | Add `alternateName` (owner-confirmed variants), `sameAs` (Instagram, LinkedIn, GBP when live), a 512 px optimised logo; create and verify a Google Business Profile; register or drop `antharikshatrekkers.in` | Owner: GBP, domain registrar | No |
| H6 | **Thin static content on key pages.** FAQ page static `<main>` is 188 words with no questions; 14 trek pages have 230–249 words; 7 Tamil Nadu place pages 117–137 words; fixed pages ~180–205 words | Scan of the local build (section 2) | `/faq`, `/experiences/kodachadri`, `/tadiandamol`, `/skandagiri`, `/kunti-betta`, `/ettina-bhuja`, `/mullayanagiri`, `/kurinjal`, `/valikunja`, `/seethabumi`, `/kemmangundi-z-point`, `/deviramma-betta`, `/kyatanamakki`, `/coorg`, `/wayanad`; seven `/tamil-nadu/destinations/*` | Risk of "Crawled – currently not indexed"; less to rank for | Put real FAQ questions and answers in the static HTML; expand trek pages with verified, practical details (pickup points, permits, fitness, what to carry, cancellation link) | Owner and trek leads supply facts | Optional (catalogue rows) |
| H7 | **Some trek pages get very few internal links.** Links from other prerendered pages: `wayanad` 1, `manali` 1, `valikunja` 3, `seethabumi` 3, `baba-budangiri` 3, `kemmangundi-z-point` 3, `deviramma-betta` 3, `chikmagalur-backpacking` 3, `coorg` 4, `kyatanamakki` 4 (versus 47 for `kudremukh`) | Scan of the local build | Those trek pages | Google crawls and values these pages less | Link them from their region guides (`/destinations/ka-chikkamagaluru`, `ka-kodagu`), related-trek blocks and the planned guides section | None | No |

### Medium

| ID | Finding | Evidence | Affected files / routes | Business impact | Recommended solution | External dependencies | DB? |
|---|---|---|---|---|---|---|---|
| M1 | **Unknown trek addresses lose their noindex once the app runs.** `/experiences/no-such-trek` answers 200 with static `noindex, follow`, but `routeSeo()` treats any slug as public, so the app removes the robots tag and adds a self-canonical while showing the trek list | Live request; `src/config/seoRoutes.js` `isIndexablePath`; `src/lib/seo.js`; `ExperiencesPage.jsx` | `/experiences/<any>`, `/destinations/<any>` | Low for Google (it obeys the static noindex and skips rendering); other engines or link previews may treat it as a duplicate of `/experiences` | After the catalogue loads, if the slug is unknown, show the not-found view and keep `noindex` (treks that exist only in the database must still work, as SEO_09 warns) | None | No |
| M2 | **~~Sitemap has no `<lastmod>`.~~ Corrected 22 Dec 2026: already implemented.** Live production sitemap: 178/217 URLs carry `lastmod` (`scripts/sitemap.mjs` `lastmodOf(updated_at)`); only the 39 static/explorer URLs have none. The original finding was a staging-build observation (staging builds read no database). Remaining option, LOW: a date for static pages. | Live `sitemap.xml` (re-checked 22 Dec) vs local staging build | `scripts/sitemap.mjs` | Google re-crawls changed pages less promptly | Add `lastmod` from catalogue `updated_at` (production build already reads the public catalogue read-only) or the build date for static pages; only when the content really changed | None | No (reads existing columns) |
| M3 | **Structured data could say more, truthfully.** `TouristTrip` has name, description, URL, image, provider only. Organization data lacks `contactPoint`, `sameAs`, `alternateName` | Kudremukh page JSON-LD | `scripts/prerender.mjs`, `index.html` | Richer understanding of trips and the business; no rich-result guarantee | Add `itinerary`, `touristType`, duration where verified. Do **not** add `offers`, prices or `aggregateRating` unless real, visible and owner-approved. FAQ rich results are limited by Google to certain sites, so FAQ markup is optional | None | No |
| M4 | **Large, oddly named media in `public/`.** Largest: `Kudremukh Trek.mp4` 19.8 MB, `green_hilltop.mp4` 13.4 MB, `images/blue-sky-ridge.jpg` 11.5 MB, `tags-background.mp4` 10.5 MB (no references), `Horanadu GOD VIEW.webp` 6.8 MB (no references), `images/logo.png` 1.5 MB (used in `index.html`, schema and social defaults). 19 files have spaces or capitals in their names | `find public -size +500k`; reference search | `public/`, `index.html` | Deployment size; if reused, very slow pages; poor image URLs for image search | Optimised 512 px logo for schema/social; remove unreferenced files after owner approval; lowercase-hyphen names for any file that stays public | Owner approval to delete | No |
| M5 | **Title and description lengths.** 27 state-guide titles of 61–65 characters (known in SEO_09); 31 descriptions over 160 and 13 under 120 characters (raw length) | Build scan | State-guide pages; `src/config/seoMeta.js`, state data files | Truncated or rewritten snippets | Shorten when the state guides are next edited | None | No |
| M6 | **Keyword coverage gaps for the core market.** A keyword map exists (SEO_13 on the phase 2 branch). Gaps found today: no guides/articles section; no pages answering permit, pickup-point and cancellation questions that competing listings show; day-trek queries near Bengaluru (editorial lists name Makalidurga, Savandurga, Nandi Hills, Kabbal Durga, Handi Gundi) have no page | SEO_13; web search results (section 5) | New `/guides/*` section, `/faq`, trek pages | Missed informational and commercial searches | Build the guides section first (SEO_13 prerequisite); create day-trek pages **only for trips the business actually runs** | Owner decision on offerings | No |
| M7 | **Competitor-driven opportunities** (see section 5) | Web search | Off-site | Aggregators and media lists hold most result slots | Owner decides on listing departures on aggregator/event platforms and on outreach to travel editors for inclusion in "treks near Bangalore" lists | Third-party platforms (commission, terms) | No |

### Low

| ID | Finding | Evidence | Recommendation |
|---|---|---|---|
| L1 | Legal pages are linked only from the React footer, not from the static HTML | Scan: 0 inbound links in static pages | Add footer links to the static template in `prerender.mjs` |
| L2 | `hreflang="en-IN"` with no `x-default` | Page heads | Optional; harmless for a single-language site |
| L3 | `meta name="keywords"` in `index.html` | `index.html` | Ignored by Google; leave or remove |
| L4 | `/login`, `/register`, `/profile` show two H1s | SEO_09 | Noindex pages; tidy when touched |

## 4. Mobile SEO summary

| Item | Status | Evidence |
|---|---|---|
| Viewport tag | Present | `index.html` |
| Same content on phone and desktop | Yes (one responsive app) | Code |
| Intrusive popup on first visit | **Yes** (H3) | `CampaignPopup.jsx` |
| Loading screen up to 5 s | Present, owner decision | SEO_09/SEO_10 |
| Phone LCP on trek/listing pages | 7–8 s lab (H2) | SEO_10 |
| Mobile navigation | Header drawer + bottom bar; logo no-op on `/` (H1) | Code |
| Tap targets, font sizes | **Not measured today** (PageSpeed quota error) | — |

## 5. Competitor observations (22 Dec 2026, presence only)

| Search | Sites that appeared | Type |
|---|---|---|
| weekend treks from Bangalore | Thrillophilia, Outlook Traveller, MakeMyTrip (Trip Ideas), Playo blog, The Better India, Tripoto, Homegrown, Klook | Aggregator + editorial lists |
| Kudremukh trek booking from Bangalore | Thrillophilia, Tripoto, Insider, BMC Adventures, Trodly, Bajaj Finserv, Indiahikes blog, Banbanjara, Townscript | Aggregators, event platforms, operators |
| "Anthariksha Trekkers" | No page from the site; "Antariksh" clubs and unrelated groups | Brand gap |

What the result snippets emphasise (and what the site can answer truthfully): price per person, pickup points, permit handling ("no organisation can book permits for individuals" per one listing), booking windows, cancellation terms, documents. **No ranking, traffic or performance figures for competitors were collected.**

Sources: [Thrillophilia weekend treks](https://thrillophilia.com/weekend-treks-from-bangalore), [Outlook Traveller](https://www.outlooktraveller.com/experiences/adventure/short-treks-around-bangalore-you-must-check-out-this-weekend), [MakeMyTrip](https://www.makemytrip.com/tripideas/trek-january-weekend-getaway-destinations-from-bengaluru), [Playo](https://blog.playo.co/10-must-do-long-weekend-treks-from-bangalore), [The Better India](https://thebetterindia.com/279628/8-best-treks-around-bengaluru-for-a-weekend-amid-nature/amp), [Tripoto](https://www.tripoto.com/karnataka/trips/10-trekking-near-bangalore), [Insider Kudremukh](https://insider.in/kudremukh-trek-chikmagalur-oct4-2024/event), [BMC Adventures](https://bmcadventures.com/kudremukh-trek), [Trodly](https://www.trodly.com/activity-1299-kudremukh-trek), [Indiahikes](https://indiahikes.com/blog/5-things-you-must-know-before-doing-the-kudremukh-trek), [Banbanjara](https://banbanjara.com/tours/kudremukh-trek-camping-in-the-western-ghats).

## 6. What can be done without database changes

Everything in Phase 1 except optional content edits made through the Control Room:

| No database change | Data edit only (no schema change), optional |
|---|---|
| H1 logo/home fix, H1b banner props, H1c dead code; H2 lazy loading and inline trek details; H3 popup timing; H4 static H1/title; H5 schema `sameAs`/`alternateName`/logo; H6 FAQ and trek copy in `src/data`; H7 internal links; M1 unknown-slug handling; M2 `lastmod` (reads existing columns); M3 schema; M4 media; M5 titles; L1–L4 | C2 trek facts if the Control Room copy is the source; H4 if the CMS `hero_headline` text is changed; H6 if trek copy lives in Control Room rows |

No item needs a migration, RLS change or new table.

## 7. Recommended implementation sequence

1. **Owner decisions and actions (parallel, no code):** Phase 2 merge decision (C3); Search Console verification and sitemap submission (C1); trek-fact confirmation (C2); popup and loading-screen choices (H2, H3); H1 wording (H4); GBP and `.in` domain (H5); delete-unused-media approval (M4).
2. **Branch from `main` after the Phase 2 decision** (never edit the five uncommitted review files).
3. **Sprint A — navigation and signals (small, low risk):** H1, H1b, H4, H5 (schema), M1, M2, L1.
4. **Sprint B — performance:** H2 (lazy modals, inline trek details), H3 per decision, M4 logo and media.
5. **Sprint C — content (after C2 facts are settled):** H6, H7, M3, M5, then the guides section and SEO_13 roadmap (M6).
6. **Release:** Vercel Preview (staging data) → owner review → owner-approved Production deploy → Search Console URL inspection of changed pages.
7. **Measure after 4–6 weeks** in Search Console; adjust the keyword map with real queries.

## 8. Files expected to change (when approved)

| File | Findings | Overlaps Phase 2? |
|---|---|---|
| `src/modules/design_team/header/BrandLogo.jsx` | H1 | No |
| `src/app/ScrollManager.jsx` (only if the fix is placed there) | H1 | No |
| `src/modules/design_team/header/MainHeader.jsx` (drawer handler) | H1 | No |
| `src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx` | H1b | No |
| `src/modules/design_team/home/HomeHero.jsx` | H4 | **Yes** |
| `src/config/seoMeta.js` | H4, M5 | No |
| `src/app/usePageTitle.js` | H4 | No |
| `index.html` | H5, L3 | No |
| `src/config/seoRoutes.js` (`ALTERNATE_ORIGINS`, unknown slugs) | H5, M1 | No |
| `src/modules/design_team/pages/ExperiencesPage.jsx` | M1, H2 (inline details) | No |
| `src/modules/destination_discovery/pages/DestinationsRoutePage.jsx` | M1 | No |
| `src/app/AppRouter.jsx` | H2 (lazy modals) | No |
| `src/components/CampaignPopup.jsx` | H3 | **Yes** |
| `scripts/prerender.mjs` | H6, H7, M3, L1 | **Yes** |
| `scripts/sitemap.mjs` | M2 | No |
| `src/modules/design_team/pages/PublicCmsPages.jsx` | H6 (FAQ) | No |
| `src/data/trekCatalog.js`, `src/data/destinationGuides.js` | C2, H6, H7 | No |
| `public/images/` (new optimised logo; removals only with approval) | H5, M4 | Partly (new WebP files) |
| `src/components/Navbar.jsx`, `Hero.jsx`, `Journal.jsx`, `RotatingTags.jsx`, `ParallaxBreak.jsx`, `Footer.jsx` (deletion, optional) | H1c | No |
| `scripts/test_seo_sitemap.mjs`, `scripts/test_seo_content.mjs`, new `scripts/test_brand_navigation.mjs` | Tests | No |

**Not changed:** `package.json`, `package-lock.json`, `src/lib/reviews.js`, `src/modules/reviews/ReviewPage.jsx`, `src/admin/editors/ReviewModerationView.jsx`, any SQL, `vercel.json` (unless a later approved item needs it), environment files.

## 9. Testing strategy

1. **Existing suites before and after each sprint:** `npm run test:seo`, `node scripts/test_seo_content.mjs`, `npm run test:site`, `npm run test:security`; Phase 2's `scripts/test_seo_performance.mjs` once merged. Report exact pass/fail counts.
2. **New automated checks:**
   - logo click on `/` scrolls to top and clears the hash; on other routes it navigates home; drawer closes;
   - `BrandLogo` receives only supported props (banner uses `tone="light"`);
   - unknown `/experiences/<slug>` keeps `noindex` after the catalogue loads, while a database-only trek stays indexable;
   - homepage static H1 equals rendered H1;
   - TravelAgency JSON-LD has `sameAs`, `alternateName`, a logo under 100 KB; no `offers`/`aggregateRating`;
   - `lastmod` is a valid W3C date wherever present (production builds: database-backed URLs; staging builds have none by design — corrected 22 Dec 2026).
3. **Build scan:** staging build into a scratch folder and the page scan used in this audit (titles, descriptions, canonical, H1, JSON-LD, alt text, internal links, word counts), compared with today's baseline.
4. **Rendered check:** headless browser on the local preview, phone and desktop, keyboard navigation of header and drawer, `prefers-reduced-motion`.
5. **Performance:** SEO_06/SEO_10 method (390 px, 4× CPU, 1.6 Mbps/150 ms; 1366×768 desktop), three runs, median, before/after, lab-labelled.
6. **Structured data:** Rich Results Test and Schema.org validator on the Vercel Preview (owner or manual).
7. **After release:** Search Console URL Inspection of changed URLs; Page indexing and Core Web Vitals reports after 4–6 weeks.

## 10. Limits of this audit

- No Lighthouse or PageSpeed run was possible today (429 quota error); performance numbers are from earlier lab reports.
- Trek-fact conflicts (C2) are taken from SEO_09 and were not re-verified.
- The web search tool is not Google India; result lists show presence, not rank.
- No Search Console, analytics or Google Business Profile data was available.

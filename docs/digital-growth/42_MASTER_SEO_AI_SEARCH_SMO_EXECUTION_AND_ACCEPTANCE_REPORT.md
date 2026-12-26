# 42: Master SEO, AI search and SMO execution and acceptance report

| | |
|---|---|
| Prepared | 24 Dec 2026, afternoon IST |
| Consolidates | docs 21–41. Those documents stay the detailed references; this report records what changed today, the evidence, and the task register (§19) |
| Engineering context | Antigravity reports 78–85 (read). The main checkout (`release/anthariksha-dec-2026` @ `0aabbc8`, 275 uncommitted entries) now carries **Phase 2 + Sprint A + Sprint B1** integrated by Antigravity, with trek SEO wired into its new `TrekItineraryPage` (doc 41 E-22 done by Antigravity, not yet committed) |
| Claude's code this round | In the SEO worktree `D:\AT\anthariksha-seo-sprint-a` only, plus one handoff patch: [patches/SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch](patches/SEO_42_STATE_NOINDEX_SITEMAP_GUARD.patch) (sha256 `172a4166d2124b9f…`). `git apply --check` passes against main's current working tree |
| Not done, by rule | No commit, push, merge or deploy. No edits in the main checkout's application code. No SQL. No account changes or publishing. No spend. No new tracking scripts |

---

## 1. Executive summary

1. **New real defect found and fixed (not yet published).** On the live site, an unknown state-guide address such as `/tamil-nadu/destinations/no-such-place` or `/kerala/itineraries/no-such-trail` drops the static `noindex` after JavaScript runs and shows a **self-canonical**. That is an indexable soft-404 pattern for 4 states × 2 page types. The integrated stack in main did not fix it. Claude's patch makes these pages report "listed" or "missing" to the SEO layer, using the same mechanism as treks. Verified in Chrome on a local build: all four unknown-slug types now stay `noindex, follow` with no canonical. All 217 real pages are still indexable, self-canonical and have one H1.
2. **The most likely cause of Google's "Excluded by 'noindex' tag (pages in a sitemap)" is now identified in code.** The prerender step silently skips any sitemap URL it cannot build from the static catalogue (`if (!payload) continue;`). Production builds read the database, so a database-only state place, or a trek whose database slug differs from its static slug, ends up **listed in the sitemap while serving the noindex app shell**. Claude's patch drops such URLs from the sitemap after prerendering and names them in the build log. That guarantees "sitemap = pages that exist and are indexable". Confirmation per URL still needs the Search Console export.
3. **Crawl paths.** Live, **7 policy pages** (privacy, terms, cancellation and refund, booking, cookies, data protection, sub-processors) have **no static inbound link**, so crawlers that don't run JavaScript can't reach them. The 153 state pages have a median of **1** static inbound link. In the integrated stack, the policy orphans fall to **0** and the state-page median rises to **5**.
4. **Search Console:** still no URL-level export. The only file on hand covers data to **18 Dec** (65 indexed, 193 not indexed). The owner's **167 / 94** has no stated period. The 94 URLs therefore remain **unclassified**: blocked, not guessed. The classifier and the pre-filled tracker are ready (doc 35).
5. **Honest content architecture.** The catalogue has **no same-day trips**. Its "1 Day" treks leave Bengaluru on Friday night and return around midnight on Saturday, and the two "1 Night" treks are night climbs. So no "one-day trips" page will be built that implies a day return. §6 maps each high-intent query to one page, and §7 lists the exact facts the owner must supply.

## 2. Baseline and reporting dates

| Metric | Value | Period | Source | Status |
|---|---|---|---|---|
| Indexed / not indexed | 65 / 193 | Chart ends **18 Dec 2026** | `antharikshatrekkers.com-Coverage-2026-12-23.xlsx` (owner's file, read 24 Dec) | Measured |
| Not-indexed reasons (18 Dec) | Discovered 154 · Duplicate, Google chose a different canonical 30 · Alternate canonical 5 · Redirect 3 · Blocked by robots 1 · Crawled, not indexed 0 (validation passed) | Same | Same | Measured |
| Impressions (Page indexing overlay) | 123 | 13–18 Dec 2026 | Same | Measured |
| Indexed / not indexed | 167 / 94 (7 reasons) | **Not stated** | Owner report | Owner-reported; do not mix with the row above |
| Clicks / impressions | 34 / about 240 | Not stated | Owner report | Owner-reported |
| New reason | "Excluded by 'noindex' tag", one email worded "pages in a sitemap" | 24 Dec 2026 | Search Console emails | Measured (no counts or URLs) |
| Sitemap URLs | 217 (pages 20, treks 25, explorer 11, state hubs 8, state places 124, itineraries 29) | 24 Dec 2026 | Live `sitemap.xml` + local build | Measured; the count is read from the sitemap, not hard-coded |

**Owner input needed (D-02):** the Indexing → Pages export for each reason, plus Performance for the last 28 days, **downloaded on the same day**. Steps are in doc 35 §2.

## 3. Keyword cluster architecture

Doc 36 holds the editable map. This section adds the intent split the brief asks for and maps every query in the brief to exactly one page. **No volumes, difficulty scores or rankings are used**; priority is a judgement **(J)**.

| Intent | Queries (from the brief and related phrasing) | Owner page | Priority (J) | Status |
|---|---|---|---|---|
| Transactional | Kudremukh / Netravati / Kyatanamakki / Skandagiri trek from Bangalore; Kudremukh trekking package; book trek Bangalore; last-minute trek (only where a batch really exists) | The trek page `/experiences/<slug>` (packages are a section of it, not separate pages) | High | Live; facts conflicts A-2/A-3 (doc 36 §4) |
| Commercial | best trekking company in Bangalore; best trekking packages from Bangalore; safe and genuine trekking packages; affordable trekking packages; group trekking packages | `/` (brand + organiser); `/experiences` (catalogue with price); `/guides/how-to-check-a-trekking-operator` (trust; draft written); `/guides/group-and-corporate-treks` | High | Partly live; guides **awaiting approval** |
| Commercial: format | best weekend trips from Bangalore; two-day trekking trips; overnight trekking packages; one-day trekking trips | `/guides/weekend-treks-from-bengaluru` (draft exists: sections for one night, one day plus overnight travel, two days) | High | Draft; awaiting approval |
| Commercial: audience | beginner-friendly treks; couple-friendly weekend trips; family-friendly adventure trips; corporate trekking | Beginner: `/guides/beginner-treks-near-bengaluru` (draft). Couple and family: **no page** until the owner confirms which trips suit them (age limits, stay type). Corporate: the group guide | Medium | Beginner draft; others need owner facts |
| Local | trekking groups in Bangalore; trek organisers near me; weekend trek Bengaluru | `/` + Google Business Profile | High | GBP awaiting D-15 |
| Informational | best places for trekking in Karnataka; best adventure trips in Karnataka; Kudremukh permit; best time to trek | `/destinations/in-ka` (Karnataka hub, live); destination guides `/destinations/dst-*` (live); `/guides/karnataka-trekking-permits`, `/guides/best-time-for-trekking-in-karnataka` | High | Hubs live; guides not started |
| Comparison | Kudremukh vs Kumara Parvatha; Netravati or Kudremukh; one-day vs two-day trek | `/guides/kudremukh-vs-netravati` (after D-05); the format guide covers one-day vs two-day | Medium | Hold (facts) |
| AI conversational | "Which is the best two-day trek from Bangalore?"; "Is Netravati OK for first-timers?"; "What happens if the forest department closes the route?"; "How do I verify a genuine trekking operator?" | Answer-first blocks on the trek pages and guides (§8.3) | High | One draft written; others listed in §11 |

**Competitor positioning** (doc 22 §4, observed 23 Dec, unchanged). Aggregators and large national operators hold the generic "treks near Bangalore" lists. Indiahikes-style documentation holds the informational queries. Local operators compete on price. **Our realistic gaps:** current, sourced Forest Department rules; honest trip formats ("one day plus overnight travel"); named trek leads; and transparent policies. These are exactly the trust signals that generic list pages lack.

## 4. Technical SEO findings (24 Dec 2026)

"Live" = https://antharikshatrekkers.com. "Stack" = a local build of the SEO worktree. Its SEO files (`seoRoutes`, `seo.js`, `seoMeta`, `SeoManager`, `prerender`, `sitemap`, state pages) equal main's integrated tree **plus this round's patch**. One difference: the worktree still shows trek detail through the listing-page modal, while main uses Antigravity's `TrekItineraryPage`. Trek-page rendering in main is therefore covered by Antigravity's own checks (Report 82) and must be re-checked on the preview (doc 41 R-1). Every row was measured; the tools are listed in §17.

| # | Check | Live | Stack | Action |
|---|---|---|---|---|
| F-1 | Sitemap URLs: 200, self-canonical, no noindex (static HTML) | 217/217 | 217/217 | — |
| F-2 | The same after JavaScript (Chrome, mobile) | 216/216 (1 timeout) | **217/217**, one H1 each | — |
| F-3 | Static vs runtime title / description differ | 160 / 162 | 0 (B1) | Release |
| F-4 | Sitemap pages with no static inbound link | **7** (all policy pages) | **0** | Release |
| F-5 | State places and itineraries: median static inbound links | 1 | 5 | Release |
| F-6 | Click depth from the homepage (static links) | max 3 (the 4 itinerary indexes); 7 unreachable | max 3; 0 unreachable | — |
| F-7 | Broken internal links in static HTML | 0 | 0 | — |
| F-8 | Duplicate titles / descriptions | 0 / 0 | 0 / 0 | — |
| F-9 | Titles over 60 characters (decoded) | — | 10 (long itinerary names, 61–68 characters) | Accepted: they are the real names; Google truncates the display |
| F-10 | Descriptions over 160 characters | — | 0 | — |
| F-11 | Pages with no OG image / no Twitter card | 0 / 0 | 0 / 0 | — |
| F-12 | Static H2 missing | 4 itinerary indexes | **0** (patch) | Release |
| F-13 | Rendered trek, listing, pricing and FAQ pages without H2 | 28 | Trek pages are now Antigravity's `TrekItineraryPage`: verify on the preview (doc 41 R-1) | E-20 |
| F-14 | **Unknown state slugs after JavaScript** | **noindex dropped, self-canonical** | **noindex, follow; no canonical** (patch) | Release |
| F-15 | Unknown trek slugs after JavaScript | noindex dropped, self-canonical | noindex, follow (Sprint A hook, measured in the worktree; in main the same hook is wired into `TrekItineraryPage`, 4/4 offline checks per Report 82) | Release; re-check on the preview |
| F-16 | Unknown explorer places (`/destinations/<x>`) | noindex, follow | Same | — |
| F-17 | Database-only treks `/experiences/gadaikallu`, `/experiences/bandaje-ballalarayana-durga` | Static: app shell (noindex). After JavaScript: full trek page, self-canonical. Not in the sitemap | Same | **D-27**: real packages? If yes, add them to the static catalogue so they are prerendered and listed; if not, unpublish them |
| F-18 | Sitemap URL with no prerendered page (production database builds) | Possible: skipped silently | **Dropped and logged** (patch) | Release |
| F-19 | `lastmod` missing | 39 | 31 in production builds (the 8 state hubs and indexes now take their newest item's date); 39 in offline builds (no item dates) | The rest: leave out on purpose (CMS-driven pages have no reliable date) |
| F-20 | Parameter URLs (`?utm_*`, `?place=`, `?filter=`) | Canonicalised to the clean URL; **no parameter links in static HTML** | Same | The app links `?place=` in the footer and home sections at runtime (Report 82 item 3): E-23 |
| F-21 | Redirects | http, www and `vercel.app` → 308 to the apex. `/refund-policy`, `/campaigns/gokarna-new-year-2027` → 308 | + trailing-slash variants (Antigravity, uncommitted) | Verify `.in` and www in the Vercel dashboard (Report 82 item 5) |
| F-22 | Retired or invalid paths | `/treks/kudremukh`, `/admin`, `/no-such-page` → **404** | Same | — |
| F-23 | robots.txt | Allows all; disallows 4 staff portals; sitemap declared | Same | — |
| F-24 | Images | 0 `<img>` without `alt`; 452 with `alt=""` (decorative) | — | Owner: alt text for real trip photos as they are added |
| F-25 | Structured data | `TravelAgency` (name, logo, phone, city, Instagram `sameAs`, foundingDate), `WebSite`, `BreadcrumbList` (216 pages), `TouristTrip` (no offers, no ratings), `TouristDestination` | Same | Compliant. **No** `Offer` until live prices are in the static HTML; **no** `AggregateRating` |
| F-26 | Core Web Vitals | **Not measured this round.** No field data (CrUX) access; lab runs would not represent users | — | Owner: PageSpeed Insights field data for `/` and 3 trek pages after the release (T-21) |

## 5. Indexing recovery register

| Measure (brief §3D) | Count | Basis |
|---|---:|---|
| URLs inspected | **257** | 217 sitemap (static + rendered, live and stack) + 31 host, parameter, redirect and private variants + 9 unknown or retired probes |
| Correctly indexed | **Unknown per URL** | Owner total: 167 (period not stated) |
| Requiring action (site side) | **3 patterns + 2 URLs** | F-14 (unknown state slugs), F-18 (unprerendered sitemap URLs), F-4/F-5 (crawl paths); F-17 (2 database-only treks) |
| Fixed (implemented, not published) | **3 patterns** | F-14 and F-18 by this patch; F-4/F-5/F-3 by B1 (in main, uncommitted) |
| Submitted for validation | **0** | Nothing is live yet; no Search Console access |
| Waiting for Google | — | Starts at the release |
| Intentionally excluded | **34** (pre-filled, "expected, not confirmed by Google") | [templates/gsc_94_tracker.csv](templates/gsc_94_tracker.csv) |
| Unresolved | **94 unclassified** (needs the export) + 2 (D-27) | doc 35 |

**URL-level tracker:** the columns the brief requires are written by [tools/gsc_classify.mjs](tools/gsc_classify.mjs):

- URL;
- reason;
- Google status;
- current HTTP status;
- canonical;
- robots;
- sitemap inclusion;
- correction;
- responsible person;
- validation;
- date checked.

**Internal links** and **search intent** are added from `scratchpad/dg42/graph_live.json` and doc 36 when the export is classified (T-02).

## 6. High-intent landing-page architecture

**Rule:** one query group, one page. A page is built only from the real catalogue and only where the owner confirms the facts. No near-identical keyword pages.

| Query group (brief §6) | Page | Built from | Exists? | Owner input needed |
|---|---|---|---|---|
| Best treks near Bangalore; adventure trips from Bangalore | `/experiences` (catalogue) + `/` | Live catalogue | Live | Season and grade check for every trek (C-14) |
| Weekend treks; two-day trips; overnight packages; one-day trips | `/guides/weekend-treks-from-bengaluru`, sections "If you only have Saturday night" (night treks), "If you can leave on Friday evening" (one trek day plus overnight travel), "If you have the whole weekend" | Catalogue durations + itineraries | Draft (`docs/seo/drafts/`) | Confirm the travel times in each itinerary; the batch calendar |
| One-day trips (same-day return) | **Not built.** The catalogue has none | — | — | Build only if the owner adds a real same-day trip |
| Beginner packages | `/guides/beginner-treks-near-bengaluru` | Catalogue "Easy" grades | Draft | Our grading definitions; which easy treks run this season |
| Moderate and challenging treks | A section of `/guides/trek-difficulty-levels` | Catalogue grades | Not started | Grade definitions (ascent, hours, terrain) |
| Group packages; corporate | `/guides/group-and-corporate-treks` → `/contact` | Owner process | Not started | Group sizes, leader ratio, process, invoice terms |
| Karnataka trekking destinations | `/destinations/in-ka` and the 10 district or peak guides | Live | Live | — |
| Kudremukh / Netravati / Kyatanamakki packages | **The trek pages themselves** (no separate "package" pages) | Catalogue + live price | Live | §7 facts |
| Couple- or family-friendly | No page yet | — | — | Which trips suit couples and families (stay type, age limits) |
| Genuine-operator check | `/guides/how-to-check-a-trekking-operator` | Portal rules + our policies | **Draft written** ([drafts/how-to-check-a-trekking-operator-is-genuine.md](drafts/how-to-check-a-trekking-operator-is-genuine.md)) | The bracketed fields (D-12, D-22, D-24, D-15) |

The `/guides/*` route, seoMeta entries, sitemap and prerender are one engineering ticket (E-16). The route lives in `AppRouter.jsx`, which Antigravity owns.

## 7. Destination SEO implementation

Fact status codes:

- **C** = catalogue (static, unverified);
- **⚠** = conflict;
- **O** = owner must supply;
- **P** = official portal (dated).

| Field | Kudremukh | Netravati | Kyatanamakki | Skandagiri | Gokarna |
|---|---|---|---|---|---|
| Duration / format | C: 2 days, Fri 9:30 pm Majestic → Sun | C: 2 days | ⚠ static "1 Day" vs database "2 Day" (D-04) | C: 1 night (11 pm pickup, back by noon) | C: 2 days, Fri 9 pm → Sun midnight |
| Difficulty / distance | C: Moderate, 22 km | C: Difficult, 20 km | ⚠ Easy 5 km vs moderate 14 km | C: Easy, 8 km | C: Easy, 14 km |
| Base / start point | C: Mullodi / Kalasa homestay | ⚠ Samse vs Charmadi (D-05) | C: jeep point, Kalasa | C: Papagani temple base | C: Gokarna beach |
| Season | C: "Sept–Feb" (C-14 unverified) | C: "Aug–Feb" | C: "Sept–Feb" | **P:** suspended **on 1 Jan 2027** (notice 19 Dec); "Year-round" needs owner confirmation | C: "Oct–Mar" |
| Permits | P: Aranya Vihaara rules; per-trail check O | P + O | O | P | Not a Forest Department trail (O to confirm) |
| Inclusions / exclusions | O (D-12; the static list is empty, the database holds the package) | O | O | O | O |
| Pickup | C: Majestic | O | O | O | O |
| Safety | O: trek-lead process | O | O | O: night trek specifics | **Remove "cliff jumping" (C-15)** |
| Price | Live database (shown on the page) | Same | Same | Same | Same |
| FAQ (answer-first) | Drafted in doc 28 §5, needs facts | Same | Same | Same | Same |
| Customer experiences | Only with consent (doc 38 §5) | Same | Same | Same | Same |
| Related links | Live + B1 | Live + B1 | B1 adds 19 static inbound links (4 → 23) | Live | Live |

**Implementation path:** for each destination, the owner answers the O cells once, in one sheet. Claude writes the copy and the "Checked on [date]" lines. Antigravity adds them to the catalogue and the trek page (E-19). No fact is changed before it is verified.

## 8. AI search visibility

### 8.1 How each system finds content (eligibility, not guarantees)

| System | Retrieval it relies on | What we control |
|---|---|---|
| Google AI Overviews / AI Mode | Google's index and quality systems; no special markup needed | Indexing (doc 35), helpful content, structured data that matches the page |
| Bing / Copilot, ChatGPT search | Bing's index (ChatGPT search also crawls with OAI-SearchBot) | Bing Webmaster Tools + sitemap (D-26); robots.txt allows both |
| Perplexity | Its own crawler (PerplexityBot) plus search partners | robots.txt allows it |

**No placement is promised.** `llms.txt` has no demonstrated effect on these products; it is not planned.

### 8.2 Entity identity

| Item | State | Action |
|---|---|---|
| Name "Anthariksha Trekkers", site, phone +91 99027 04361, Bangalore | Consistent in JSON-LD, the footer and `cms.js` | — |
| `sameAs` | Instagram only | Add the other profiles once they exist and are verified (E-17) |
| `TravelAgency` vs `LocalBusiness` | `TravelAgency` (a LocalBusiness subtype) with a city-level address | Keep it. No street address may be invented; the profile is a service-area business |
| Policies | All live and indexable; orphaned in static HTML (F-4), fixed in the stack | Release |

### 8.3 Answer-first questions to publish (owner facts needed where marked)

| Question | Where | Facts |
|---|---|---|
| Which is the best two-day trek from Bangalore? | Weekend guide | Our grades + season (O) |
| Which treks suit beginners? | Beginner guide | Grade definitions (O) |
| How far is Kudremukh from Bangalore? | Kudremukh trek page | C: about 330 km; travel time from the itinerary |
| Is Netravati suitable for first-timers? | Netravati page | Grade "Difficult" (C) + owner view |
| What should I carry for a monsoon trek? | Preparation guide | Our checklist |
| What is included in a trekking package? | Each trek page + pricing | D-12 |
| How do I verify a genuine operator? | **Draft written** | Bracketed fields |
| What is the difference between a one-day and a two-day trek? | Weekend guide | Catalogue itineraries |
| What happens if the Forest Department closes the route? | Booking policy + FAQ | D-22 |
| How do I book a verified package? | FAQ + trek page | Booking flow (live) |

## 9. Trust architecture

Each pre-booking question from the brief, where the site answers it today, and what is missing:

| Customer question | Answered today? | Missing |
|---|---|---|
| Is the company genuine? | `/about` (named founder and team), policies, phone | GBP and reviews (D-15); `sameAs` |
| Is the package real and available now? | Trek page with live data | A "batch status" line with dates (owner) |
| What is the complete price? Hidden charges? | The trek page shows the price; `/pricing` | Itemised inclusions per trek (D-12) |
| Transport, meals, stay, permits included? | Generic text | D-12 per trek |
| Who coordinates the trek? | `/about` roles | Trek-lead profiles (D-24, with consent) |
| What if the trip is cancelled or the forest closes? | `/cancellation-refund-policy`, `/booking-policy` | A plain-language summary on each trek page (D-22) |
| Safe for beginners? | Grade label | Grade definitions; safety process |
| Genuine customer experiences? | Moderated review system (reviews module, protected) | Consented testimonials; GBP reviews |

**Never fabricated:** ratings, counts, certifications, awards, affiliations, guarantees, availability, discounts or urgency. "Certified trek leads" stays flagged until D-24.

## 10. Internal-linking matrix

**Implemented** = in the integrated stack (B1 or this patch), not yet live. **Proposed** = ticket E-16 / E-23.

| # | Source | Target | Anchor (pattern) | Intent | Reason | Status |
|---|---|---|---|---|---|---|
| L-1 | Every page (static footer) | 7 policy pages | Privacy / Terms / Cancellation & refunds / … | Trust | F-4: they were orphans | Implemented (Sprint A) |
| L-2 | State place page | Itineraries that include it | Itinerary title | Planning | F-5 | Implemented (B1) |
| L-3 | State place page | Nearby places in the state | Place name | Planning | F-5 | Implemented (B1) |
| L-4 | State itinerary page | Each stop's place page | Place name | Planning | F-5 | Implemented (B1) |
| L-5 | Fixed pages' trek list | Kudremukh, Netravati, Kyatanamakki | Trek name | Booking | Priority destinations | Implemented (B1) |
| L-6 | State itinerary index | State hub; `/contact` | "[State] travel guide and destinations"; "Ask us to plan a custom trip from Bangalore" | Planning → enquiry | F-12 / F-6 | Implemented (patch) |
| L-7 | Trek page | Its destination guide | "Plan your [place] visit" | Planning | Trek ↔ guide pairs (R2 duplicates) | Proposed (E-16) |
| L-8 | Destination guide | Its trek page | "Book the [trek] trek" | Booking | Same | Proposed |
| L-9 | Every trek page | Permits, difficulty and preparation guides | "How forest permits work" | Informational | Topical cluster | Proposed |
| L-10 | Weekend guide | The 2-day trek pages running this season | Trek name | Booking | Format hub | Proposed |
| L-11 | Beginner guide | Easy-grade trek pages + preparation guide | Trek name | Booking | Audience hub | Proposed |
| L-12 | Operator-check guide | Policy pages, `/about`, `/experiences` | Descriptive | Trust → booking | Trust cluster | Proposed (draft has them) |
| L-13 | Footer and home cards | `/destinations/<id>` instead of `/destinations?place=<id>` | Place name | Planning | F-20 (fewer R3 variants) | Proposed (E-23) |
| L-14 | Homepage | Guides hub | "Trek guides" | Informational | Discovery | Proposed |

**Anchor rule:** use the trek or place name, or a descriptive phrase. Never repeat the same exact-match keyword anchor sitewide.

## 11. Content production plan

**Pipeline** (the status column used in the content log): Brief → Draft → Fact check (sources dated) → Owner approval → Media approval → Implementation (E-16) → Published → Indexed (Search Console).

| # | Piece | Search intent | Status |
|---|---|---|---|
| CP-1 | Weekend treks from Bengaluru | Format / commercial | Draft → **fact check** |
| CP-2 | Beginner treks near Bengaluru | Audience | Draft → fact check |
| CP-3 | How to check a trekking operator is genuine | Trust | **Draft (new)** → owner fields |
| CP-4 | Karnataka trekking permits (Aranya Vihaara) | Informational | Brief (doc 36 §3) |
| CP-5 | Best time to trek in Karnataka | Informational | Brief |
| CP-6 | Trek difficulty levels | Informational | Brief (needs grade definitions) |
| CP-7 | Trek preparation checklist (incl. monsoon) | Informational | Brief |
| CP-8 | Trekking safety | Informational / trust | Brief |
| CP-9 | Kudremukh vs Netravati | Comparison | Hold (D-05) |
| CP-10 | Group and corporate treks | Commercial | Brief (owner process) |
| CP-11 | Trek cost and transport from Bengaluru | Commercial | Brief (dated fares) |

Every piece carries: target and related queries, a unique title, an answer in the first paragraph, dated sources, our own insight, real images, internal links (§10), a named reviewer, an update date and one CTA. **No AI-written filler, and no article without a verified fact base.**

## 12. SMO implementation

The detail is in docs 38 and 39. New this round: [templates/social_calendar_30d.csv](templates/social_calendar_30d.csv), with **26 posts** (28 Dec – 2 Feb). Each post has:

- platform and format;
- pillar and topic;
- opening hook;
- main message;
- caption (the full Instagram captions are referenced in doc 31 §4);
- CTA;
- destination;
- a UTM-tagged URL;
- hashtags;
- media requirement;
- facts dependency;
- publication status.

**Status: nothing published; no profile updated.** Claude has no account access. Channel strategies (positioning, bio, pillars, cadence, visual direction, hashtags, CTA, repurposing, measurement) are in doc 38 §1–§9 and doc 31 §2, §6 and §7.

## 13. Local SEO

Doc 37 §5, unchanged:

- service-area business;
- no invented address;
- claim an existing GBP, never create a duplicate (D-15);
- reviews requested personally, never incentivised or gated;
- UTMs `gbp_profile` / `gbp_post`.

## 14. Analytics and KPI system

Doc 40, unchanged:

- weekly Search Console tab;
- per-reason tracker;
- monthly organic, social and local view;
- conversion measurement without new scripts (WhatsApp codes, "How did you hear?", stored UTM: E-21).

**Not tested this round:** no Search Console or Analytics access, and no analytics installed. The precise inputs needed are D-02 and the monthly Insights exports.

## 15. Engineering handoffs (new or changed; earlier ones in docs 33 and 34 stand)

| # | Ticket | Files | Owner | Acceptance |
|---|---|---|---|---|
| **E-24** | **Apply the doc 42 patch**: unknown state slugs stay noindex at runtime; the sitemap lists only prerendered pages; hub lastmod; itinerary-index H2s | `src/config/seoRoutes.js`, `src/lib/seo.js`, 2 state detail pages, `scripts/sitemap.mjs`, `scripts/sitemapPlugin.mjs`, `scripts/prerender.mjs` (3 lines), new `src/app/useCatalogueItemSeo.js`, new `scripts/test_seo_42.mjs` | Antigravity (`git apply`; Claude does not touch main) | `node scripts/test_seo_42.mjs dist` 14/14; doc 41 R-1 and R-4 on the preview |
| E-22 | SEO stack integration | — | Antigravity | **Done in main's working tree** (Report 82 §3); commit pending owner approval |
| E-23 | Replace runtime `?place=` links with `/destinations/<id>` (footer, home, search) | `MainFooter.jsx`, home sections | Antigravity | 0 `?place=` hrefs in the rendered home and footer |
| E-16 | `/guides/*` route + seoMeta + sitemap + prerender for approved guides | `AppRouter.jsx`, `seoMeta.js`, `sitemap.mjs`, `prerender.mjs` | Antigravity (route) + Claude (content, metadata) | Each guide prerendered, in the sitemap, unique title, passes R-1 |
| E-20 | ≥ 1 H2 on rendered trek, listing, pricing and FAQ pages | `TrekItineraryPage.jsx` and others | Antigravity | R-1 |
| E-14 | Unknown slugs → real 404 (optional; noindex is now consistent) | Vercel rewrites | Antigravity | Deferred: noindex is an accepted signal |
| E-15 | Pages finish loading with Supabase unreachable | data hooks | Antigravity | doc 41 A-T11 |

## 16. Owner decisions (new; D-01 to D-26 stand)

| # | Decision | Why |
|---|---|---|
| **D-02** | Search Console exports (each reason + Performance, 28 days, same day) | Unblocks the 94-URL classification |
| **D-27** | `gadaikallu` and `bandaje-ballalarayana-durga`: real, bookable packages? | Today they send mixed signals (F-17). If yes, add them to the static catalogue with verified facts. If no, unpublish them in the database |
| D-28 | Approve E-24 (apply the patch) and the release path for the integrated stack | Nothing reaches Google until it is released |
| D-29 | One sheet of destination facts (§7 O cells) for the 5 priority destinations | Destination pages and answer-first copy |
| D-30 | Couple- and family-suitable trips: which, and on what basis | Before any audience page is built |

## 17. Validation evidence (this round)

| Check | Result | Where |
|---|---|---|
| `node scripts/test_seo_42.mjs dist` | **14 passed, 0 failed** | SEO worktree |
| B1, Sprint A, sitemap, content, explorer, route crawler, security, modal/catalogue, Kyatanamakki/NY27 suites | All pass (12, 22, 16, 12, 22, 7, 7, 8, 12) | SEO worktree |
| `test_site` | 23/24; Step 22 SQL line-ending failure, which also fails on the baseline (doc 18) | SEO worktree |
| Build (staging mode, offline sitemap) | Exit 0; 217 pages, 217 sitemap URLs | SEO worktree `dist/` (not committed) |
| Chrome render, all sitemap URLs, local stack | 217/217: 0 noindex, 0 foreign canonicals, 1 H1 | `scratchpad/dg42/rendered_local.json` |
| Chrome render, unknown and retired probes, live vs stack | F-14 to F-17 as stated | `scratchpad/pw/dg42_unknown.mjs` |
| Link graph, live vs stack | F-4 to F-7 | `scratchpad/dg42/graph_live.json`, `graph_dist.json` |
| Metadata audit, stack | F-8 to F-12 | `scratchpad/dg42/meta_audit.mjs` |
| Patch applies to main's working tree | `git apply --check`: no errors (read-only) | patch file above |

Scratch paths are under `C:\Users\sk903\AppData\Local\Temp\claude\s\843669063258\scratchpad\`.

## 18. Remaining blockers and 30-day continuation plan

**Blockers:**

- D-02 (export);
- D-28 (release);
- D-27, D-29, D-12, D-22 and D-24 (facts);
- D-15 (GBP access);
- D-14 (which social accounts exist).

| Week | Claude | Antigravity | Owner |
|---|---|---|---|
| 1 (25–31 Dec) | Classify the export the day it arrives; update docs 35 and 40 | E-24, commit after approval, preview, R-1 to R-6 | D-02, D-03 (B-1R), D-27, D-28 |
| 2 (1–7 Jan) | Finalise CP-1 to CP-3 from the owner's fact sheet | Production release; E-23 | Resubmit the sitemap; request indexing for the 9 P0/P1 URLs; start the calendar |
| 3 (8–14 Jan) | Weekly Search Console report; CP-4, CP-7 | E-16 (guides route) | D-29 facts; GBP posts |
| 4 (15–24 Jan) | Publish-ready CP-5, CP-6, CP-8; 30-day review | E-20 | Consented testimonials; Insights exports |

## 19. Task register

| ID | Priority | Description | Owner | Dependency | Status | Evidence | Completion date |
|---|---|---|---|---|---|---|---|
| T-01 | P0 | Obtain the Search Console URL-level exports and the reporting date | Owner | — | Blocked | doc 35 §2 | — |
| T-02 | P0 | Classify every excluded URL from real data | Claude | T-01 | Blocked (tool ready) | `tools/gsc_classify.mjs` | — |
| T-03 | P0 | Unknown state places and itineraries stay noindex after JavaScript | Claude → Antigravity | E-24 | **Implemented but not published** | §4 F-14; test_seo_42 T-03a–g | 24 Dec 2026 (code) |
| T-04 | P0 | The sitemap lists only prerendered pages | Claude → Antigravity | E-24 | **Implemented but not published** | F-18; T-04a–d | 24 Dec 2026 (code) |
| T-05 | P2 | State hub and itinerary-index lastmod from their items | Claude → Antigravity | E-24 | Implemented but not published | F-19; T-05 | 24 Dec 2026 (code) |
| T-06 | P2 | H2 sections on the itinerary index pages | Claude → Antigravity | E-24 | Implemented but not published | F-12 | 24 Dec 2026 (code) |
| T-07 | P1 | Release the integrated stack (Phase 2 + A + B1) | Owner → Antigravity | D-28 | Awaiting owner approval | Report 82 §3 | — |
| T-08 | P1 | Policy pages reachable by static links | Claude (Sprint A) | T-07 | Implemented but not published | F-4 | — |
| T-09 | P1 | State pages' internal links | Claude (B1) | T-07 | Implemented but not published | F-5 | — |
| T-10 | P1 | Database-only treks: index or unpublish | Owner | D-27 | Awaiting owner approval | F-17 | — |
| T-11 | P1 | Destination fact sheet for the 5 priority destinations | Owner | D-29 | Awaiting owner approval | §7 | — |
| T-12 | P1 | Skandagiri notice post B-1R | Owner | Portal re-check | Awaiting owner approval | doc 39 §2 | — |
| T-13 | P1 | Guides route and pages | Antigravity + Claude | E-16, owner facts | Not started | §6 | — |
| T-14 | P1 | Operator-check guide (answer-first) | Claude | Owner fields | Implemented but not published (draft) | drafts/ | 24 Dec 2026 (draft) |
| T-15 | P2 | `?place=` runtime links → clean URLs | Antigravity | E-23 | Not started | F-20 | — |
| T-16 | P2 | Rendered H2 on trek and listing pages | Antigravity | E-20 | Not started | F-13 | — |
| T-17 | P1 | Claim the GBP / confirm it exists | Owner | D-15 | Awaiting owner approval | doc 37 L-1 | — |
| T-18 | P1 | 30-day social calendar, per-post detail | Claude | — | **Completed** (plan); publishing awaiting approval | `templates/social_calendar_30d.csv` | 24 Dec 2026 |
| T-19 | P2 | Bing Webmaster Tools | Owner | D-26 | Awaiting owner approval | §8.1 | — |
| T-20 | P2 | Conversion source capture (codes, field, UTM) | Antigravity + owner | E-21, D-16 | Awaiting owner approval | doc 40 §5 | — |
| T-21 | P2 | Core Web Vitals field data after the release | Owner | T-07 | Not started | F-26 | — |
| T-22 | P1 | After the release: resubmit the sitemap; request indexing for P0/P1 | Owner | T-07 | Not started (then awaiting external platform processing) | doc 35 §6 | — |
| T-23 | P2 | Swim and cliff-jump copy removed | Owner → Antigravity | C-15 | Awaiting owner approval | doc 36 A-6 to A-9 | — |
| T-24 | P0 | Technical audit with live vs stack evidence | Claude | — | **Completed** | §4 | 24 Dec 2026 |
| T-25 | P1 | Internal-linking matrix | Claude | — | **Completed** (plan); L-1 to L-6 implemented, not published | §10 | 24 Dec 2026 |

## 20. Acceptance against the brief (§18)

| Criterion | Met? |
|---|---|
| Every important commercial URL has one search intent | **Yes** (plan, §3 and §6); 2 audience pages wait for owner facts |
| Technical SEO checks pass | **Yes in the stack** (F-1 to F-18); live only after the release |
| No accidental noindex or canonical defects | **Live: no** (F-14, F-15). **Stack: yes** (with the patch) |
| Internal links support important destinations | Stack: yes (F-5, L-5); guides pending |
| Content factually verified | **Not yet**: the conflicts (D-04, D-05, C-08, C-14, C-15) are open; nothing unverified has been added |
| Destination pages have useful, unique information | Partly: unique, yes (0 duplicates); the facts need D-29 |
| Structured data valid and appropriate | Yes (F-25) |
| Social content prepared for the platforms | Yes (calendar and CSV); publishing awaits approval |
| Analytics defined and tested where access permits | Defined; **not tested** (no access) |
| Indexing problems classified from real URL-level data | **No**: blocked on D-02 |
| Owner dependencies explicit | Yes (§16, §19) |
| No fake claims or customer evidence | Yes ("certified" flagged, D-24) |
| No unapproved application or production changes | Yes |

**Overall: not yet acceptable as complete.** The code work that Claude is authorised to do is implemented and tested. Acceptance is blocked on the export (D-02), the release (D-28) and the owner's facts (D-27, D-29).

---

**Pointer, 25 Dec 2026:** the Master SEO & SMO Completion Programme continued this work in docs [49](49_COMPLETE_SEO_AUDIT_AND_TECHNICAL_REGISTER.md)–[53](53_OWNER_INPUTS_AND_FINAL_SEO_SMO_ACCEPTANCE.md). F-1 to F-26 are carried into [templates/technical_seo_issues.csv](templates/technical_seo_issues.csv) as TS-01 to TS-30. The root-cause correction for the sitemap-noindex alert is in doc 48 (N-8).

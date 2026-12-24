# 29: Search Console URL-level recovery tracker

**Date:** 24 December 2026
**Builds on:** doc 21 (method and classification rules). This document applies those rules to the reason breakdown the owner supplied and to a fresh crawl of the live site.

## 0. Evidence and its limits

| Source | What it gives | Date | Measured by |
|---|---|---|---|
| Owner's Search Console screenshots | 65 indexed, 193 not indexed (154 / 30 / 5 / 3 / 1 by reason), 34 clicks, about 240 impressions | Report date not shown | Owner |
| Search Console e-mails in the owner's Gmail (5 messages, read-only) | Domain property verified about 12 Dec 2026. Impressions collected from **13 Dec 2026**. New reasons on 14 Dec: "Duplicate, Google chose different canonical than user" and "**Indexed, though blocked by robots.txt**". "Crawled – currently not indexed" (14 pages) validated as fixed on 20 Dec | 12–20 Dec 2026 | Claude |
| Live crawl, static HTML, all 217 sitemap URLs plus 31 other URLs | Status, robots, canonical, title, description, H1, words, internal links, near-duplicate score | 24 Dec 2026, 00:55–01:20 IST | Claude |
| Live rendered pages, headless Chrome, 23 sample URLs plus all 25 trek pages | What the page says after the app starts (what Google renders) | 24 Dec 2026 | Claude |
| Local build of `review/seo-sprint-a` with Sprint B1 | Static links after the B1 change (not live) | 24 Dec 2026 | Claude |

**Not available:** the URL lists behind each Search Console reason, Google-selected canonicals, crawl stats and query data. There is no Search Console connector in this session, and no export was found in the owner's Drive. **Every "Search Console reason" in §6 is either "Unknown" or a labelled hypothesis.** No URL has been submitted for indexing by Claude.

**Reporting window:** impressions started on 13 Dec 2026. So the 34 clicks and about 240 impressions cover **at most 11 days** (13–23 Dec). The owner should confirm the exact range shown on the screenshot. For an 11-day-old property, a large "Discovered – currently not indexed" backlog is normal and is not, by itself, a defect.

## 1. Where the 258 come from

65 + 193 = 258 URLs known to Google. The sitemap has 217. So **at least 41 known URLs are not in the sitemap.**

- Three reasons can only be non-sitemap URLs: redirect (3), alternate with proper canonical (5) and blocked by robots.txt (1). That's 9 of the 41.
- **At least 32 more non-sitemap URLs are therefore inside "Discovered", "Duplicate" or "Indexed".**
- The most likely sources are the URL families in §4 that return 200 without a redirect, especially unknown `/experiences/<slug>` addresses (see §3 B).
- No "Excluded by 'noindex' tag" reason appears in the owner's list. So either Google has not yet found the customer pages, or the list was cropped. **Owner: confirm whether the screenshot showed every row.**

## 2. Counts by hypothesis

| Search Console reason (owner's count) | Hypothesis | URLs that fit (live crawl) | Confidence | Test with the export |
|---|---|---|---|---|
| Discovered – currently not indexed (154) | **H-1:** mostly the other-state travel guides | 157 state destination and itinerary pages plus 4 itinerary index pages. Median 139 static words. **1 static inbound link each** (live) | Medium: the counts are close, and these pages are the least linked and furthest from the core offer | Count exported URLs under `/tamil-nadu`, `/kerala`, `/maharashtra`, `/andhra-pradesh` |
| Duplicate, Google chose different canonical (30) | **H-D1:** fixed and policy pages whose static HTML is mostly shared<br>**H-D2:** unknown or old `/experiences/<slug>` URLs that show the `/experiences` listing after the app loads, with a self-canonical and no noindex (§3 B) | H-D1: 17 to 20 pages with static-HTML similarity of 0.64 to 0.80 to another page<br>H-D2: unknown number, outside the sitemap | Low to medium; both may contribute | For each exported URL, compare "User-declared canonical" with "Google-selected canonical" in URL Inspection |
| Alternate page with proper canonical (5) | Query-string variants (`?utm_*`, `?place=`, `?filter=`) whose canonical is the clean URL | Verified in §4 | High | Accept. This count will **grow** once the UTM links of doc 25 are used on social media; that's expected |
| Page with redirect (3) | `http://`, `www.`, trailing slash, `/refund-policy`, `/campaigns/gokarna-new-year-2027`, `/index.html` | Verified in §4 (all single 308s) | High | Accept |
| Blocked by robots.txt (1) | One staff-portal URL. The 14 Dec e-mail reports "Indexed, though blocked by robots.txt", so a staff-portal address may be **in Google's index** | 4 disallowed prefixes | High for the reason; URL unknown | Identify the URL. Remedy in §3 E |

## 3. Reason-by-reason findings and actions

### A. Discovered – currently not indexed (154)

- **Observed (live):**
  - The 157 state-guide pages each have 1 static inbound link, from their state landing page.
  - Their static text is 120–160 words (median 139).
  - Rendered pages are longer (sample: 478 and 630 words).
  - They are not near-duplicates of one another: nearest-neighbour similarity is at most 0.09.
  - So thin unique content and weak linking are the likely causes; duplication is not.
- **Done (Sprint B1, branch only):** static destination pages now link their "Nearby stops" and "Itineraries covering this place", and itinerary stops link their destination guides. The app already shows those links, so the static page now matches it.
  - **Result:** median static inbound links for the 153 state destination and itinerary pages go from 1 to 5 (local build).
- **Owner decision (D-09):** whether these out-of-state guides are part of the business. Options (doc 21 §5):
  - (a) improve them;
  - (b) keep them but deprioritise them;
  - (c) take them out of the sitemap.
- **Not to do:** request indexing for these pages one by one, or bulk-generate text for them.

### B. Duplicate, Google chose different canonical (30)

- **H-D1 (fixed pages):** before the app starts, `/about`, `/faq`, `/contact`, `/pricing`, `/packages` and the others differ only by an H1 and two sentences. The rest is the same three link lists and the same nav.
  - After the app starts they are distinct pages (about 250 to 2,600 words).
  - Google normally renders these, so H-D1 is plausible but not proven.
  - **Action:** engineering tickets E-06 and E-07 (doc 33) add page-specific static content and align the headings. Do not change any canonical.
- **H-D2 (live defect):** `https://antharikshatrekkers.com/experiences/no-such-trek-xyz` is served with `noindex, follow` in the static HTML. After the app loads it has:
  - **no robots tag;**
  - **a self-canonical;**
  - the `/experiences` listing content, with title "Experiences | Anthariksha Trekkers".

  This is a soft duplicate of `/experiences`. It is fixed on `review/seo-sprint-a` (A5), but **not live**. Merging it overlaps with Antigravity's guard in `TrekItineraryPage.jsx`; doc 77 finding B4 and doc 33 E-02 cover this.
- **Not to do:** force self-canonicals or noindex on sitemap pages until the export shows which URLs are affected.

### C. Alternate page with proper canonical (5)

Correct and intentional. `/?utm_source=instagram` → canonical `/`; `/experiences?filter=offers` → `/experiences`; `/destinations?place=…` → `/destinations`. **No action.**

### D. Page with redirect (3)

All redirects checked are single-hop 308s to a 200 page, with no chains or loops:

- `http://` and `www.` → `https://antharikshatrekkers.com/`;
- `anthariksha-trekkers.vercel.app` → canonical;
- trailing slash → no slash;
- `/index.html` → `/`;
- `/refund-policy` → `/cancellation-refund-policy`;
- `/campaigns/gokarna-new-year-2027` → `/new-year-gokarna-2027`.

None of these is in the sitemap. The static HTML of the 217 sitemap pages links no redirecting URL (0 non-sitemap links; `test_seo_sprint_b1` built-page check). **No action.**

### E. Blocked by robots.txt (1), possibly indexed

`robots.txt` disallows `/antariksha-control-panel`, `/control-room`, `/trek-lead` and `/lead-portal`. `/control-room` also sends `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet`. But Google cannot see that header on a disallowed URL. That's why a disallowed URL can stay "Indexed, though blocked".

The fix needs owner approval and engineering (doc 33, D-11 and E-05):

1. Owner removes it now with Search Console → Removals → Temporary removal (about 6 months).
2. Engineering lets crawlers fetch the four staff-portal prefixes, removing the `Disallow` lines, so Google sees the noindex header and drops the URL for good.
   - The paths are already public in `robots.txt`, so this reveals nothing new.
   - Access stays protected by login, MFA and the admin session registry.

Until then, record it as "intentionally blocked".

### F. Indexed (65)

Unknown which. Export "View data about indexed pages" (doc 21 §4) and check that the priority pages (§5 of doc 28) are among them.

## 4. URL families outside the sitemap (verified 24 Dec 2026)

| Request | Response | Expected reason | Index? |
|---|---|---|---|
| `http://antharikshatrekkers.com/`, `https://www.antharikshatrekkers.com/` | 308 → `https://antharikshatrekkers.com/` | Page with redirect | No |
| `https://anthariksha-trekkers.vercel.app/` | 308 → canonical | Separate host; not in the Domain property | No |
| **`antharikshatrekkers.in`, `www.` and `http://`** | **Does not resolve.** The `.in` registry returns NXDOMAIN (checked against Google and Cloudflare public DNS) | — | **Owner D-08:** the repository still names `.in` as an alias (`src/config/seoRoutes.js:15`), but the domain is not live |
| `/experiences/kudremukh/` | 308 → `/experiences/kudremukh` | Page with redirect | No |
| `/index.html` | 308 → `/` | Page with redirect | No |
| `/refund-policy`, `/campaigns/gokarna-new-year-2027` | 308 → current page | Page with redirect | No |
| `/app-shell` | 200, `noindex, follow` | Excluded by noindex | No |
| `/experiences/<unknown>` | 200, static `noindex, follow`; **after the app loads: no noindex, self-canonical, listing content** | Excluded by noindex, or Duplicate (H-D2) | No. Fix with Sprint A A5 |
| `/destinations/<unknown>`, `/tamil-nadu/destinations/<unknown>` | 200, `noindex, follow` | Excluded by noindex | No |
| `/destinations?place=…`, `/experiences?filter=…`, `/?utm_source=…` | 200, canonical to the clean URL | Alternate page with proper canonical | No |
| `/login`, `/register`, `/my-bookings`, `/wishlist`, `/search`, `/review`, `/unsubscribe`, `/account/privacy`, `/verify-certificate` | 200, `X-Robots-Tag: noindex, nofollow` plus meta `noindex, follow` | Excluded by noindex | No |
| `/control-room` (and the 3 other staff prefixes) | Disallowed in `robots.txt`; header `noindex, nofollow, noarchive, nosnippet` | Blocked by robots.txt / Indexed, though blocked | No (§3 E) |
| `/admin`, `/treks/kudremukh`, `/no-such-page` | 404 with `noindex` | Not found (404) | No |

## 5. Recovery procedure (once the export arrives)

1. Paste each exported reason CSV into the sheet of doc 32 §4, tab `gsc_urls`, one row per URL.
2. Join on the path with §6 below. Every URL gets: reason, class (doc 21 §3), action and owner.
3. Target: **0 URLs left "Unknown"**, and every fixable defect assigned.
4. **Request indexing** in URL Inspection only for P1 pages, at most about 10 a day, once Sprint A and Sprint B1 are live. Never request the same URL twice in a week without a change.
5. Record each request with its date in the `gsc_requests` tab. Track Google's decision separately as indexed, still discovered or crawled-not-indexed, re-checked weekly.
6. Re-crawl the live site after each release with `crawl2.mjs` (the method in §0) and re-run `node scripts/test_seo_sprint_b1.mjs dist` on the release build.

## 6. Per-URL classification: the 217 sitemap URLs (live, 24 Dec 2026)

**Columns:**

- **Static words:** text in the prerendered HTML.
- **Rendered words:** text in `<main>` after the app starts (sampled pages only).
- **Static inbound live → B1:** number of other sitemap pages whose static HTML links here, on the live site and in the local Sprint B1 build.
- **Nearest duplicate:** the most similar other page by 5-word shingles, after removing text shared by more than 40 % of pages. Shown only when the similarity is 0.30 or more.

All 217 URLs return 200, are self-canonical, carry no noindex, and have exactly one H1. No two have the same title or the same description.

**Search Console reason** is unknown for every row until the export arrives (§0). "Likely" and "Candidate" are the hypotheses of §2.

| # | URL path | Type | HTTP | Robots | Canonical | Static words | Rendered words | Static inbound live → B1 | Nearest duplicate (similarity) | Search Console reason | Action | Priority |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `/` | home | 200 | index | self | 211 | 2197 | 216 → 216 | /privacy-policy (0.64) | Unknown (needs export) | Priority page: URL Inspection; request indexing once Sprint A + B1 are live | P1 |
| 2 | `/experiences` | trek-hub | 200 | index | self | 291 | 767 | 216 → 216 | /privacy-policy (0.43) | Unknown (needs export) | Priority page: URL Inspection; request indexing once Sprint A + B1 are live | P1 |
| 3 | `/destinations` | ka-hub | 200 | index | self | 204 | 361 | 216 → 216 | /privacy-policy (0.69) | Unknown (needs export) | Keep; request indexing for Karnataka guides after release | P2 |
| 4 | `/explore` | fixed | 200 | index | self | 207 | — | 216 → 216 | /privacy-policy (0.68) | Candidate: Duplicate, Google chose different canonical (H-D1) | Static HTML ~70 % shared with other fixed pages; unique static content (E-06/E-07); confirm with export | P2 |
| 5 | `/homestays` | fixed | 200 | index | self | 203 | 1435 | 216 → 216 | /privacy-policy (0.7) | Candidate: Duplicate, Google chose different canonical (H-D1) | Static HTML ~70 % shared with other fixed pages; unique static content (E-06/E-07); confirm with export | P2 |
| 6 | `/packages` | fixed | 200 | index | self | 212 | 1066 | 216 → 216 | /privacy-policy (0.67) | Candidate: Duplicate, Google chose different canonical (H-D1) | Static HTML ~70 % shared with other fixed pages; unique static content (E-06/E-07); confirm with export | P2 |
| 7 | `/pricing` | fixed | 200 | index | self | 203 | 602 | 216 → 216 | /privacy-policy (0.7) | Candidate: Duplicate, Google chose different canonical (H-D1) | Static HTML ~70 % shared with other fixed pages; unique static content (E-06/E-07); confirm with export | P2 |
| 8 | `/offers` | fixed | 200 | index | self | 205 | 347 | 216 → 216 | /privacy-policy (0.69) | Candidate: Duplicate, Google chose different canonical (H-D1) | Static HTML ~70 % shared with other fixed pages; unique static content (E-06/E-07); confirm with export | P2 |
| 9 | `/new-year-gokarna-2027` | fixed | 200 | index | self | 211 | 444 | 1 → 1 | /privacy-policy (0.67) | Candidate: Duplicate, Google chose different canonical (H-D1) | Static HTML ~70 % shared with other fixed pages; unique static content (E-06/E-07); confirm with export | P2 |
| 10 | `/gallery` | fixed | 200 | index | self | 198 | 246 | 216 → 216 | /privacy-policy (0.72) | Candidate: Duplicate, Google chose different canonical (H-D1) | Static HTML ~70 % shared with other fixed pages; unique static content (E-06/E-07); confirm with export | P2 |
| 11 | `/faq` | fixed | 200 | index | self | 194 | — | 216 → 216 | /privacy-policy (0.73) | Candidate: Duplicate, Google chose different canonical (H-D1) | Static HTML ~70 % shared with other fixed pages; unique static content (E-06/E-07); confirm with export | P2 |
| 12 | `/about` | fixed | 200 | index | self | 204 | 509 | 216 → 216 | /privacy-policy (0.69) | Candidate: Duplicate, Google chose different canonical (H-D1) | Static HTML ~70 % shared with other fixed pages; unique static content (E-06/E-07); confirm with export | P2 |
| 13 | `/contact` | fixed | 200 | index | self | 203 | 455 | 216 → 216 | /privacy-policy (0.7) | Candidate: Duplicate, Google chose different canonical (H-D1) | Static HTML ~70 % shared with other fixed pages; unique static content (E-06/E-07); confirm with export | P2 |
| 14 | `/privacy-policy` | policy | 200 | index | self | 184 | 2626 | 0 → 216 | /terms-and-conditions (0.78) | Candidate: Duplicate, Google chose different canonical (H-D1) | Keep indexable; low search value; Sprint A A7 adds static links | P3 |
| 15 | `/terms-and-conditions` | policy | 200 | index | self | 184 | — | 0 → 216 | /cancellation-refund-policy (0.8) | Candidate: Duplicate, Google chose different canonical (H-D1) | Keep indexable; low search value; Sprint A A7 adds static links | P3 |
| 16 | `/cancellation-refund-policy` | policy | 200 | index | self | 187 | — | 0 → 216 | /terms-and-conditions (0.8) | Candidate: Duplicate, Google chose different canonical (H-D1) | Keep indexable; low search value; Sprint A A7 adds static links | P3 |
| 17 | `/booking-policy` | policy | 200 | index | self | 190 | 372 | 0 → 216 | /privacy-policy (0.75) | Candidate: Duplicate, Google chose different canonical (H-D1) | Keep indexable; low search value; Sprint A A7 adds static links | P3 |
| 18 | `/cookie-policy` | policy | 200 | index | self | 189 | — | 0 → 216 | /privacy-policy (0.75) | Candidate: Duplicate, Google chose different canonical (H-D1) | Keep indexable; low search value; Sprint A A7 adds static links | P3 |
| 19 | `/data-protection` | fixed | 200 | index | self | 191 | — | 0 → 216 | /privacy-policy (0.75) | Candidate: Duplicate, Google chose different canonical (H-D1) | Static HTML ~70 % shared with other fixed pages; unique static content (E-06/E-07); confirm with export | P2 |
| 20 | `/subprocessors` | fixed | 200 | index | self | 184 | — | 0 → 216 | /privacy-policy (0.78) | Candidate: Duplicate, Google chose different canonical (H-D1) | Static HTML ~70 % shared with other fixed pages; unique static content (E-06/E-07); confirm with export | P2 |
| 21 | `/experiences/kudremukh` | trek | 200 | index | self | 353 | 1471 | 47 → 47 | — (0.11) | Unknown (needs export) | Priority page: URL Inspection; request indexing once Sprint A + B1 are live | P1 |
| 22 | `/experiences/kodachadri` | trek | 200 | index | self | 256 | — | 32 → 32 | — (0.17) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 23 | `/experiences/tadiandamol` | trek | 200 | index | self | 256 | — | 32 → 32 | — (0.15) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 24 | `/experiences/kumara-parvatha` | trek | 200 | index | self | 303 | — | 32 → 32 | — (0.14) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 25 | `/experiences/netravati` | trek | 200 | index | self | 412 | 1637 | 47 → 47 | — (0.1) | Unknown (needs export) | Resolve the database/static fact conflict (doc 33 D-04/D-05); B1-5 links; request indexing after Sprint A + B1 are live | P1 |
| 26 | `/experiences/skandagiri` | trek | 200 | index | self | 253 | — | 31 → 31 | — (0.17) | Unknown (needs export) | Correct "Year-round" before 1 Jan 2027 (claim C-05); then keep indexable | P0 |
| 27 | `/experiences/kunti-betta` | trek | 200 | index | self | 243 | — | 22 → 22 | — (0.17) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 28 | `/experiences/ettina-bhuja` | trek | 200 | index | self | 255 | — | 35 → 35 | — (0.21) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 29 | `/experiences/mullayanagiri` | trek | 200 | index | self | 255 | — | 36 → 36 | — (0.19) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 30 | `/experiences/narasimha-parvatha` | trek | 200 | index | self | 268 | — | 23 → 23 | — (0.17) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 31 | `/experiences/gokarna` | trek | 200 | index | self | 275 | — | 23 → 23 | — (0.15) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 32 | `/experiences/bandaje` | trek | 200 | index | self | 280 | — | 23 → 23 | — (0.14) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 33 | `/experiences/kurinjal` | trek | 200 | index | self | 237 | — | 16 → 16 | — (0.21) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 34 | `/experiences/ballalarayana-durga` | trek | 200 | index | self | 271 | — | 16 → 16 | — (0.16) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 35 | `/experiences/gangadikal` | trek | 200 | index | self | 264 | — | 9 → 9 | /experiences/seethabumi (0.32) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 36 | `/experiences/valikunja` | trek | 200 | index | self | 254 | — | 3 → 3 | — (0.28) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 37 | `/experiences/seethabumi` | trek | 200 | index | self | 251 | — | 3 → 3 | /experiences/gangadikal (0.32) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 38 | `/experiences/baba-budangiri` | trek | 200 | index | self | 259 | — | 3 → 3 | — (0.23) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 39 | `/experiences/kemmangundi-z-point` | trek | 200 | index | self | 245 | — | 3 → 3 | — (0.23) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 40 | `/experiences/deviramma-betta` | trek | 200 | index | self | 249 | — | 3 → 3 | — (0.23) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 41 | `/experiences/kyatanamakki` | trek | 200 | index | self | 247 | 1435 | 4 → 23 | — (0.18) | Unknown (needs export) | Resolve the database/static fact conflict (doc 33 D-04/D-05); B1-5 links; request indexing after Sprint A + B1 are live | P1 |
| 42 | `/experiences/chikmagalur-backpacking` | trek | 200 | index | self | 267 | — | 3 → 3 | — (0.17) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 43 | `/experiences/coorg` | trek | 200 | index | self | 254 | — | 4 → 4 | — (0.15) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 44 | `/experiences/wayanad` | trek | 200 | index | self | 250 | — | 1 → 1 | — (0.15) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 45 | `/experiences/manali` | trek | 200 | index | self | 320 | — | 1 → 1 | — (0.12) | Unknown (needs export) | Keep; claim-register review of copy (doc 23) | P2 |
| 46 | `/destinations/in-ka` | ka-guide | 200 | index | self | 593 | — | 46 → 46 | — (0.16) | Unknown (needs export) | Keep; request indexing for Karnataka guides after release | P2 |
| 47 | `/destinations/ka-chikkamagaluru` | ka-guide | 200 | index | self | 478 | — | 42 → 42 | — (0.16) | Unknown (needs export) | Keep; request indexing for Karnataka guides after release | P2 |
| 48 | `/destinations/dst-kudremukh` | ka-guide | 200 | index | self | 380 | 607 | 26 → 26 | — (0.18) | Unknown (needs export) | Priority page: URL Inspection; request indexing once Sprint A + B1 are live | P1 |
| 49 | `/destinations/ka-shivamogga` | ka-guide | 200 | index | self | 315 | — | 26 → 26 | — (0.07) | Unknown (needs export) | Keep; request indexing for Karnataka guides after release | P2 |
| 50 | `/destinations/ka-kodagu` | ka-guide | 200 | index | self | 289 | — | 24 → 24 | — (0.07) | Unknown (needs export) | Keep; request indexing for Karnataka guides after release | P2 |
| 51 | `/destinations/ka-dakshina-kannada` | ka-guide | 200 | index | self | 345 | — | 24 → 24 | — (0.07) | Unknown (needs export) | Keep; request indexing for Karnataka guides after release | P2 |
| 52 | `/destinations/dst-netravati` | ka-guide | 200 | index | self | 332 | — | 25 → 25 | — (0.18) | Unknown (needs export) | Priority page: URL Inspection; request indexing once Sprint A + B1 are live | P1 |
| 53 | `/destinations/dst-mullayanagiri` | ka-guide | 200 | index | self | 287 | — | 25 → 25 | — (0.03) | Unknown (needs export) | Keep; request indexing for Karnataka guides after release | P2 |
| 54 | `/destinations/ka-uttara-kannada` | ka-guide | 200 | index | self | 311 | — | 24 → 24 | — (0.05) | Unknown (needs export) | Keep; request indexing for Karnataka guides after release | P2 |
| 55 | `/destinations/dst-gokarna` | ka-guide | 200 | index | self | 323 | — | 22 → 22 | — (0.05) | Unknown (needs export) | Keep; request indexing for Karnataka guides after release | P2 |
| 56 | `/destinations/dst-kyatanamakki` | ka-guide | 200 | index | self | 311 | — | 25 → 25 | — (0.03) | Unknown (needs export) | Priority page: URL Inspection; request indexing once Sprint A + B1 are live | P1 |
| 57 | `/tamil-nadu` | state-hub | 200 | index | self | 1093 | 1972 | 216 → 216 | — (0.02) | Unknown (needs export) | Keep; owner decides state-guide scope (D-09) | P3 |
| 58 | `/tamil-nadu/itineraries` | state-guide | 200 | index | self | 294 | — | 46 → 46 | — (0.02) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 46 → 46); owner decides scope (D-09); no indexing requests | P3 |
| 59 | `/tamil-nadu/destinations/marina-beach-chennai` | state-guide | 200 | index | self | 123 | 478 | 1 → 4 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 60 | `/tamil-nadu/destinations/government-museum-egmore-chennai` | state-guide | 200 | index | self | 128 | — | 1 → 3 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 61 | `/tamil-nadu/destinations/shore-temple-mahabalipuram` | state-guide | 200 | index | self | 142 | — | 1 → 6 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 62 | `/tamil-nadu/destinations/gingee-fort-villupuram` | state-guide | 200 | index | self | 139 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 63 | `/tamil-nadu/destinations/pancha-rathas-mahabalipuram` | state-guide | 200 | index | self | 136 | — | 1 → 3 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 64 | `/tamil-nadu/destinations/kanchipuram-kailasanathar-silk-city` | state-guide | 200 | index | self | 122 | — | 1 → 5 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 65 | `/tamil-nadu/destinations/vellore-fort-jalakandeswarar` | state-guide | 200 | index | self | 137 | — | 1 → 4 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 66 | `/tamil-nadu/destinations/arunachaleswarar-temple-girivalam-tiruvannamalai` | state-guide | 200 | index | self | 137 | — | 1 → 3 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 67 | `/tamil-nadu/destinations/pichavaram-mangrove-forest` | state-guide | 200 | index | self | 127 | — | 1 → 6 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 68 | `/tamil-nadu/destinations/tranquebar-fort-dansborg` | state-guide | 200 | index | self | 133 | — | 1 → 4 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 69 | `/tamil-nadu/destinations/point-calimere-wildlife-sanctuary` | state-guide | 200 | index | self | 135 | — | 1 → 1 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 1); owner decides scope (D-09); no indexing requests | P3 |
| 70 | `/tamil-nadu/destinations/thanjavur-brihadeeswarar-temple` | state-guide | 200 | index | self | 130 | — | 1 → 8 | — (0.09) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 8); owner decides scope (D-09); no indexing requests | P3 |
| 71 | `/tamil-nadu/destinations/gangaikonda-cholapuram` | state-guide | 200 | index | self | 123 | — | 1 → 5 | — (0.09) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 72 | `/tamil-nadu/destinations/srirangam-ranganathaswamy-trichy` | state-guide | 200 | index | self | 133 | — | 1 → 4 | — (0.09) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 73 | `/tamil-nadu/destinations/sittanavasal-cave-temple-pudukkottai` | state-guide | 200 | index | self | 125 | — | 1 → 4 | — (0.09) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 74 | `/tamil-nadu/destinations/karaikudi-chettinad-mansions` | state-guide | 200 | index | self | 124 | — | 1 → 5 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 75 | `/tamil-nadu/destinations/madurai-meenakshi-amman-temple` | state-guide | 200 | index | self | 132 | — | 1 → 9 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 9); owner decides scope (D-09); no indexing requests | P3 |
| 76 | `/tamil-nadu/destinations/rameswaram-pamban-island` | state-guide | 200 | index | self | 139 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 77 | `/tamil-nadu/destinations/dhanushkodi-arichal-munai` | state-guide | 200 | index | self | 140 | — | 1 → 3 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 78 | `/tamil-nadu/destinations/kodaikanal-palani-hills` | state-guide | 200 | index | self | 146 | — | 1 → 6 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 79 | `/tamil-nadu/destinations/palani-murugan-hill-temple` | state-guide | 200 | index | self | 137 | — | 1 → 5 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 80 | `/tamil-nadu/destinations/meghamalai-high-wavy-mountains` | state-guide | 200 | index | self | 129 | — | 1 → 3 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 81 | `/tamil-nadu/destinations/ooty-botanical-garden-udhagamandalam` | state-guide | 200 | index | self | 129 | — | 1 → 7 | — (0.09) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 7); owner decides scope (D-09); no indexing requests | P3 |
| 82 | `/tamil-nadu/destinations/doddabetta-peak-nilgiris` | state-guide | 200 | index | self | 130 | — | 1 → 7 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 7); owner decides scope (D-09); no indexing requests | P3 |
| 83 | `/tamil-nadu/destinations/coonoor-nilgiri-mountain-railway` | state-guide | 200 | index | self | 129 | — | 1 → 6 | — (0.09) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 84 | `/tamil-nadu/destinations/kotagiri-catherine-falls` | state-guide | 200 | index | self | 133 | — | 1 → 6 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 85 | `/tamil-nadu/destinations/mudumalai-tiger-reserve-theppakadu` | state-guide | 200 | index | self | 143 | — | 1 → 3 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 86 | `/tamil-nadu/destinations/valparai-tea-estates-shola` | state-guide | 200 | index | self | 129 | — | 1 → 4 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 87 | `/tamil-nadu/destinations/topslip-anamalai-tiger-reserve` | state-guide | 200 | index | self | 136 | — | 1 → 4 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 88 | `/tamil-nadu/destinations/yercaud-shevaroy-hills` | state-guide | 200 | index | self | 132 | — | 1 → 4 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 89 | `/tamil-nadu/destinations/kolli-hills-agaya-gangai` | state-guide | 200 | index | self | 138 | — | 1 → 4 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 90 | `/tamil-nadu/destinations/hogenakkal-falls-dharmapuri` | state-guide | 200 | index | self | 140 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 91 | `/tamil-nadu/destinations/courtallam-main-falls-tenkasi` | state-guide | 200 | index | self | 143 | — | 1 → 3 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 92 | `/tamil-nadu/destinations/manimuthar-falls-kmtr` | state-guide | 200 | index | self | 135 | — | 1 → 5 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 93 | `/tamil-nadu/destinations/kanniyakumari-triveni-sangam` | state-guide | 200 | index | self | 149 | — | 1 → 5 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 94 | `/tamil-nadu/destinations/padmanabhapuram-wooden-palace` | state-guide | 200 | index | self | 131 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 95 | `/tamil-nadu/itineraries/chennai-mahabalipuram-kanchipuram-heritage-circuit` | state-guide | 200 | index | self | 154 | — | 2 → 7 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 7); owner decides scope (D-09); no indexing requests | P3 |
| 96 | `/tamil-nadu/itineraries/nilgiris-ooty-coonoor-kotagiri-mudumalai-loop` | state-guide | 200 | index | self | 186 | — | 2 → 7 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 7); owner decides scope (D-09); no indexing requests | P3 |
| 97 | `/tamil-nadu/itineraries/madurai-rameswaram-dhanushkodi-coastal-temple-trail` | state-guide | 200 | index | self | 144 | — | 2 → 5 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 98 | `/tamil-nadu/itineraries/chola-temples-thanjavur-gangaikonda-trichy-karaikudi` | state-guide | 200 | index | self | 173 | — | 2 → 7 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 7); owner decides scope (D-09); no indexing requests | P3 |
| 99 | `/tamil-nadu/itineraries/kodaikanal-palani-meghamalai-western-ghats-escape` | state-guide | 200 | index | self | 165 | — | 2 → 6 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 100 | `/tamil-nadu/itineraries/eastern-ghats-yercaud-kolli-hills-hogenakkal-trail` | state-guide | 200 | index | self | 152 | — | 2 → 5 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 101 | `/tamil-nadu/itineraries/valparai-topslip-anamalai-rainforest-drive` | state-guide | 200 | index | self | 149 | — | 2 → 4 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 102 | `/tamil-nadu/itineraries/southern-tip-kanniyakumari-padmanabhapuram-manimuthar` | state-guide | 200 | index | self | 142 | — | 2 → 6 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 103 | `/tamil-nadu/itineraries/east-coast-gingee-pichavaram-tranquebar-explorer` | state-guide | 200 | index | self | 141 | — | 2 → 7 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 7); owner decides scope (D-09); no indexing requests | P3 |
| 104 | `/tamil-nadu/itineraries/grand-tamil-nadu-heritage-hills-coast-expedition` | state-guide | 200 | index | self | 218 | — | 2 → 12 | — (0.03) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 12); owner decides scope (D-09); no indexing requests | P3 |
| 105 | `/kerala` | state-hub | 200 | index | self | 852 | — | 216 → 216 | — (0.02) | Unknown (needs export) | Keep; owner decides state-guide scope (D-09) | P3 |
| 106 | `/kerala/itineraries` | state-guide | 200 | index | self | 209 | — | 34 → 34 | — (0.03) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 34 → 34); owner decides scope (D-09); no indexing requests | P3 |
| 107 | `/kerala/destinations/munnar-tea-estates-idukki` | state-guide | 200 | index | self | 139 | — | 1 → 6 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 108 | `/kerala/destinations/eravikulam-national-park-rajamalai` | state-guide | 200 | index | self | 139 | — | 1 → 4 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 109 | `/kerala/destinations/vagamon-pine-meadows-idukki` | state-guide | 200 | index | self | 124 | — | 1 → 6 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 110 | `/kerala/destinations/periyar-tiger-reserve-thekkady` | state-guide | 200 | index | self | 140 | — | 1 → 3 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 111 | `/kerala/destinations/alleppey-alappuzha-backwaters` | state-guide | 200 | index | self | 134 | — | 1 → 8 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 8); owner decides scope (D-09); no indexing requests | P3 |
| 112 | `/kerala/destinations/kumarakom-vembanad-bird-sanctuary` | state-guide | 200 | index | self | 125 | — | 1 → 5 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 113 | `/kerala/destinations/fort-kochi-mattancherry-heritage` | state-guide | 200 | index | self | 139 | — | 1 → 6 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 114 | `/kerala/destinations/athirappilly-vazhachal-waterfalls` | state-guide | 200 | index | self | 143 | — | 1 → 6 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 115 | `/kerala/destinations/thrissur-vadakkunnathan-cultural-capital` | state-guide | 200 | index | self | 140 | — | 1 → 4 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 116 | `/kerala/destinations/guruvayur-sri-krishna-temple` | state-guide | 200 | index | self | 135 | — | 1 → 3 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 117 | `/kerala/destinations/silent-valley-national-park-palakkad` | state-guide | 200 | index | self | 146 | — | 1 → 4 | — (0.03) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 118 | `/kerala/destinations/parambikulam-tiger-reserve-palakkad` | state-guide | 200 | index | self | 126 | — | 1 → 6 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 119 | `/kerala/destinations/palakkad-fort-tipu-citadel` | state-guide | 200 | index | self | 130 | — | 1 → 5 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 120 | `/kerala/destinations/nelliyampathy-hills-palakkad` | state-guide | 200 | index | self | 126 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 121 | `/kerala/destinations/edakkal-caves-neolithic-wayanad` | state-guide | 200 | index | self | 140 | — | 1 → 5 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 122 | `/kerala/destinations/banasura-sagar-chembra-wayanad` | state-guide | 200 | index | self | 134 | — | 1 → 6 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 123 | `/kerala/destinations/muthanga-tholpetty-wayanad-wildlife` | state-guide | 200 | index | self | 144 | — | 1 → 5 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 124 | `/kerala/destinations/bekal-fort-beach-kasaragod` | state-guide | 200 | index | self | 135 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 125 | `/kerala/destinations/ranipuram-hills-kasaragod` | state-guide | 200 | index | self | 127 | — | 1 → 3 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 126 | `/kerala/destinations/muzhappilangad-drive-in-beach-kannur` | state-guide | 200 | index | self | 145 | — | 1 → 5 | — (0.03) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 127 | `/kerala/destinations/kappad-beach-kozhikode` | state-guide | 200 | index | self | 139 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 128 | `/kerala/destinations/varkala-cliff-papanasam-beach` | state-guide | 200 | index | self | 134 | — | 1 → 6 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 129 | `/kerala/destinations/kovalam-lighthouse-beach` | state-guide | 200 | index | self | 125 | — | 1 → 5 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 130 | `/kerala/destinations/padmanabhaswamy-temple-thiruvananthapuram` | state-guide | 200 | index | self | 135 | — | 1 → 4 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 131 | `/kerala/destinations/napier-museum-kuthiramalika-trivandrum` | state-guide | 200 | index | self | 139 | — | 1 → 6 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 132 | `/kerala/destinations/ponmudi-hills-thiruvananthapuram` | state-guide | 200 | index | self | 133 | — | 1 → 4 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 133 | `/kerala/destinations/ashtamudi-backwaters-jatayu-kollam` | state-guide | 200 | index | self | 136 | — | 1 → 4 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 134 | `/kerala/destinations/palaruvi-falls-thenmala-kollam` | state-guide | 200 | index | self | 138 | — | 1 → 4 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 135 | `/kerala/itineraries/kochi-munnar-thekkady-alleppey-classic-kerala-loop` | state-guide | 200 | index | self | 186 | — | 2 → 7 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 7); owner decides scope (D-09); no indexing requests | P3 |
| 136 | `/kerala/itineraries/kozhikode-wayanad-kannur-bekal-malabar-loop` | state-guide | 200 | index | self | 187 | — | 2 → 9 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 9); owner decides scope (D-09); no indexing requests | P3 |
| 137 | `/kerala/itineraries/athirappilly-parambikulam-silent-valley-rainforest-loop` | state-guide | 200 | index | self | 161 | — | 2 → 8 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 8); owner decides scope (D-09); no indexing requests | P3 |
| 138 | `/kerala/itineraries/trivandrum-kovalam-varkala-ashtamudi-south-kerala-trail` | state-guide | 200 | index | self | 177 | — | 2 → 9 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 9); owner decides scope (D-09); no indexing requests | P3 |
| 139 | `/kerala/itineraries/kumarakom-vagamon-idukki-slow-retreat` | state-guide | 200 | index | self | 145 | 630 | 2 → 4 | — (0.03) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 140 | `/kerala/itineraries/grand-kerala-wayanad-kochi-munnar-alleppey-varkala-7d` | state-guide | 200 | index | self | 205 | — | 2 → 12 | — (0.02) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 12); owner decides scope (D-09); no indexing requests | P3 |
| 141 | `/maharashtra` | state-hub | 200 | index | self | 938 | — | 216 → 216 | — (0.01) | Unknown (needs export) | Keep; owner decides state-guide scope (D-09) | P3 |
| 142 | `/maharashtra/itineraries` | state-guide | 200 | index | self | 218 | — | 37 → 37 | — (0.03) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 37 → 37); owner decides scope (D-09); no indexing requests | P3 |
| 143 | `/maharashtra/destinations/gateway-of-india-colaba-mumbai` | state-guide | 200 | index | self | 130 | — | 1 → 4 | — (0.08) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 144 | `/maharashtra/destinations/csmt-victorian-heritage-mumbai` | state-guide | 200 | index | self | 134 | — | 1 → 5 | — (0.08) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 145 | `/maharashtra/destinations/elephanta-caves-island-mumbai` | state-guide | 200 | index | self | 136 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 146 | `/maharashtra/destinations/kanheri-caves-sanjay-gandhi-national-park` | state-guide | 200 | index | self | 139 | — | 1 → 2 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 2); owner decides scope (D-09); no indexing requests | P3 |
| 147 | `/maharashtra/destinations/matheran-vehicle-free-hill-station` | state-guide | 200 | index | self | 152 | — | 1 → 5 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 148 | `/maharashtra/destinations/murud-janjira-alibaug-coastal-forts` | state-guide | 200 | index | self | 153 | — | 1 → 4 | — (0.03) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 149 | `/maharashtra/destinations/lonavala-karla-bhaja-caves` | state-guide | 200 | index | self | 145 | — | 1 → 4 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 150 | `/maharashtra/destinations/lohagad-fort-lonavala` | state-guide | 200 | index | self | 135 | — | 1 → 6 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 151 | `/maharashtra/destinations/sinhagad-fort-pune` | state-guide | 200 | index | self | 133 | — | 1 → 6 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 152 | `/maharashtra/destinations/pune-shaniwar-wada-palaces` | state-guide | 200 | index | self | 133 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 153 | `/maharashtra/destinations/bhimashankar-jyotirlinga-wildlife` | state-guide | 200 | index | self | 140 | — | 1 → 5 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 154 | `/maharashtra/destinations/tamhini-ghat-devkund-mulshi` | state-guide | 200 | index | self | 152 | — | 1 → 6 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 155 | `/maharashtra/destinations/raigad-fort-capital` | state-guide | 200 | index | self | 150 | — | 1 → 6 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 156 | `/maharashtra/destinations/mahabaleshwar-pratapgad-hills` | state-guide | 200 | index | self | 132 | — | 1 → 5 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 157 | `/maharashtra/destinations/panchgani-table-land-satara` | state-guide | 200 | index | self | 136 | — | 1 → 4 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 158 | `/maharashtra/destinations/kaas-plateau-thoseghar-satara` | state-guide | 200 | index | self | 152 | — | 1 → 6 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 159 | `/maharashtra/destinations/kolhapur-panhala-mahalaxmi` | state-guide | 200 | index | self | 136 | — | 1 → 4 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 160 | `/maharashtra/destinations/ganpatipule-konkan-coast` | state-guide | 200 | index | self | 138 | — | 1 → 4 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 161 | `/maharashtra/destinations/sindhudurg-fort-tarkarli-malvan` | state-guide | 200 | index | self | 142 | — | 1 → 4 | — (0.03) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 162 | `/maharashtra/destinations/kalsubai-peak-bhandardara-sahyadri` | state-guide | 200 | index | self | 151 | — | 1 → 5 | — (0.03) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 163 | `/maharashtra/destinations/harishchandragad-konkan-kada` | state-guide | 200 | index | self | 139 | — | 1 → 5 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 164 | `/maharashtra/destinations/malshej-ghat-sahyadri` | state-guide | 200 | index | self | 144 | — | 1 → 5 | — (0.03) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 165 | `/maharashtra/destinations/trimbakeshwar-brahmagiri-nashik` | state-guide | 200 | index | self | 148 | — | 1 → 4 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 166 | `/maharashtra/destinations/pandavleni-caves-nashik` | state-guide | 200 | index | self | 134 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 167 | `/maharashtra/destinations/ajanta-caves-sambhajinagar` | state-guide | 200 | index | self | 138 | — | 1 → 7 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 7); owner decides scope (D-09); no indexing requests | P3 |
| 168 | `/maharashtra/destinations/ellora-kailasa-sambhajinagar` | state-guide | 200 | index | self | 149 | — | 1 → 5 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 169 | `/maharashtra/destinations/daulatabad-devagiri-fort` | state-guide | 200 | index | self | 131 | — | 1 → 4 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 170 | `/maharashtra/destinations/lonar-meteorite-crater-lake` | state-guide | 200 | index | self | 150 | — | 1 → 5 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 171 | `/maharashtra/destinations/tadoba-andhari-tiger-reserve` | state-guide | 200 | index | self | 150 | — | 1 → 4 | — (0.03) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 172 | `/maharashtra/destinations/chikhaldara-melghat-amravati` | state-guide | 200 | index | self | 134 | — | 1 → 3 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 173 | `/maharashtra/itineraries/ajanta-ellora-daulatabad-lonar-deccan-heritage` | state-guide | 200 | index | self | 163 | — | 2 → 6 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 174 | `/maharashtra/itineraries/mumbai-elephanta-kanheri-matheran-alibaug-circuit` | state-guide | 200 | index | self | 171 | — | 2 → 8 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 8); owner decides scope (D-09); no indexing requests | P3 |
| 175 | `/maharashtra/itineraries/pune-lonavala-lohagad-tamhini-bhimashankar-loop` | state-guide | 200 | index | self | 160 | — | 2 → 8 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 8); owner decides scope (D-09); no indexing requests | P3 |
| 176 | `/maharashtra/itineraries/satara-kaas-panchgani-mahabaleshwar-raigad-circuit` | state-guide | 200 | index | self | 150 | — | 2 → 6 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 177 | `/maharashtra/itineraries/malshej-harishchandragad-kalsubai-trimbakeshwar-trail` | state-guide | 200 | index | self | 156 | — | 2 → 7 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 7); owner decides scope (D-09); no indexing requests | P3 |
| 178 | `/maharashtra/itineraries/kolhapur-panhala-ganpatipule-tarkarli-sindhudurg-coast` | state-guide | 200 | index | self | 152 | — | 2 → 5 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 179 | `/maharashtra/itineraries/nagpur-tadoba-chikhaldara-melghat-wilderness-circuit` | state-guide | 200 | index | self | 155 | — | 2 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 180 | `/andhra-pradesh` | state-hub | 200 | index | self | 931 | — | 216 → 216 | — (0.02) | Unknown (needs export) | Keep; owner decides state-guide scope (D-09) | P3 |
| 181 | `/andhra-pradesh/itineraries` | state-guide | 200 | index | self | 213 | — | 36 → 36 | — (0.03) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 36 → 36); owner decides scope (D-09); no indexing requests | P3 |
| 182 | `/andhra-pradesh/destinations/rk-beach-ins-kursura-visakhapatnam` | state-guide | 200 | index | self | 137 | — | 1 → 5 | — (0.08) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 183 | `/andhra-pradesh/destinations/kailasagiri-hill-park-visakhapatnam` | state-guide | 200 | index | self | 126 | — | 1 → 6 | — (0.09) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 184 | `/andhra-pradesh/destinations/simhachalam-varaha-narasimha-temple` | state-guide | 200 | index | self | 120 | — | 1 → 3 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 185 | `/andhra-pradesh/destinations/yarada-bheemili-coast-visakhapatnam` | state-guide | 200 | index | self | 134 | — | 1 → 3 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 186 | `/andhra-pradesh/destinations/araku-valley-coffee-eastern-ghats` | state-guide | 200 | index | self | 141 | — | 1 → 5 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 187 | `/andhra-pradesh/destinations/borra-caves-ananthagiri` | state-guide | 200 | index | self | 129 | — | 1 → 5 | — (0.09) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 188 | `/andhra-pradesh/destinations/lambasingi-kothapalli-eastern-ghats` | state-guide | 200 | index | self | 135 | — | 1 → 4 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 189 | `/andhra-pradesh/destinations/maredumilli-eco-forest-waterfalls` | state-guide | 200 | index | self | 129 | — | 1 → 4 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 190 | `/andhra-pradesh/destinations/papikondalu-godavari-gorge` | state-guide | 200 | index | self | 137 | — | 1 → 3 | — (0.07) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 191 | `/andhra-pradesh/destinations/coringa-mangrove-wildlife-sanctuary` | state-guide | 200 | index | self | 132 | — | 1 → 6 | — (0.08) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 192 | `/andhra-pradesh/destinations/annavaram-satyanarayana-temple` | state-guide | 200 | index | self | 130 | — | 1 → 4 | — (0.08) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 193 | `/andhra-pradesh/destinations/konaseema-godavari-delta` | state-guide | 200 | index | self | 137 | — | 1 → 7 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 7); owner decides scope (D-09); no indexing requests | P3 |
| 194 | `/andhra-pradesh/destinations/kolleru-lake-bird-sanctuary` | state-guide | 200 | index | self | 127 | — | 1 → 3 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 195 | `/andhra-pradesh/destinations/kanaka-durga-prakasam-vijayawada` | state-guide | 200 | index | self | 135 | — | 1 → 6 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 6); owner decides scope (D-09); no indexing requests | P3 |
| 196 | `/andhra-pradesh/destinations/kondapalli-fort-vijayawada` | state-guide | 200 | index | self | 141 | — | 1 → 3 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 197 | `/andhra-pradesh/destinations/undavalli-rock-cut-caves` | state-guide | 200 | index | self | 126 | — | 1 → 7 | — (0.08) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 7); owner decides scope (D-09); no indexing requests | P3 |
| 198 | `/andhra-pradesh/destinations/amaravati-maha-stupa-palnadu` | state-guide | 200 | index | self | 141 | — | 1 → 5 | — (0.08) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 199 | `/andhra-pradesh/destinations/ethipothala-waterfalls-nagarjunasagar` | state-guide | 200 | index | self | 138 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 200 | `/andhra-pradesh/destinations/suryalanka-beach-bapatla` | state-guide | 200 | index | self | 129 | — | 1 → 3 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 201 | `/andhra-pradesh/destinations/srisailam-mallikarjuna-nallamala` | state-guide | 200 | index | self | 153 | — | 1 → 3 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 202 | `/andhra-pradesh/destinations/ahobilam-nava-narasimha-nallamala` | state-guide | 200 | index | self | 150 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 203 | `/andhra-pradesh/destinations/belum-caves-nandyal` | state-guide | 200 | index | self | 151 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 204 | `/andhra-pradesh/destinations/gandikota-canyon-fort-kadapa` | state-guide | 200 | index | self | 149 | — | 1 → 5 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 205 | `/andhra-pradesh/destinations/horsley-hills-annamayya` | state-guide | 200 | index | self | 135 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 206 | `/andhra-pradesh/destinations/lepakshi-veerabhadra-temple` | state-guide | 200 | index | self | 158 | — | 1 → 3 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 3); owner decides scope (D-09); no indexing requests | P3 |
| 207 | `/andhra-pradesh/destinations/tirumala-venkateswara-tirupati` | state-guide | 200 | index | self | 146 | — | 1 → 5 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 208 | `/andhra-pradesh/destinations/chandragiri-fort-tirupati` | state-guide | 200 | index | self | 145 | — | 1 → 4 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 209 | `/andhra-pradesh/destinations/talakona-waterfall-sri-venkateswara` | state-guide | 200 | index | self | 145 | — | 1 → 5 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 5); owner decides scope (D-09); no indexing requests | P3 |
| 210 | `/andhra-pradesh/destinations/pulicat-lake-bird-sanctuary` | state-guide | 200 | index | self | 151 | — | 1 → 4 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 211 | `/andhra-pradesh/destinations/srikalahasti-shrine-tirupati` | state-guide | 200 | index | self | 144 | — | 1 → 4 | — (0.05) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 1 → 4); owner decides scope (D-09); no indexing requests | P3 |
| 212 | `/andhra-pradesh/itineraries/visakhapatnam-araku-borra-lambasingi-eastern-ghats` | state-guide | 200 | index | self | 173 | — | 2 → 9 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 9); owner decides scope (D-09); no indexing requests | P3 |
| 213 | `/andhra-pradesh/itineraries/rajahmundry-papikondalu-maredumilli-coringa-konaseema` | state-guide | 200 | index | self | 154 | — | 2 → 7 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 7); owner decides scope (D-09); no indexing requests | P3 |
| 214 | `/andhra-pradesh/itineraries/vijayawada-kondapalli-undavalli-amaravati-ethipothala-loop` | state-guide | 200 | index | self | 169 | — | 2 → 9 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 9); owner decides scope (D-09); no indexing requests | P3 |
| 215 | `/andhra-pradesh/itineraries/srisailam-ahobilam-belum-gandikota-lepakshi-trail` | state-guide | 200 | index | self | 180 | — | 2 → 7 | — (0.03) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 7); owner decides scope (D-09); no indexing requests | P3 |
| 216 | `/andhra-pradesh/itineraries/tirupati-tirumala-chandragiri-talakona-horsley-srikalahasti` | state-guide | 200 | index | self | 170 | — | 2 → 8 | — (0.06) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 8); owner decides scope (D-09); no indexing requests | P3 |
| 217 | `/andhra-pradesh/itineraries/visakhapatnam-araku-coringa-vijayawada-coastal-highway-open-jaw` | state-guide | 200 | index | self | 187 | — | 2 → 12 | — (0.04) | Likely: Discovered – currently not indexed (H-1) | B1 links (static inbound 2 → 12); owner decides scope (D-09); no indexing requests | P3 |

**Summary of the priorities:**

- **P0:** 1 URL, Skandagiri (claim C-05).
- **P1:** 8 URLs: home, the listing page, and the trek and guide pages for the three priority destinations.
- **P2:** 42 URLs: other treks, Karnataka guides and fixed pages.
- **P3:** 166 URLs: 157 state-guide pages, 4 state landing pages and 5 policy pages.

**Evidence files** (scratchpad, not in the repository): `scratchpad/dg28/rows.json`, `families.json`, `rendered.json`, `treks_rendered.json`, `sitemap.xml`, `robots.txt`.

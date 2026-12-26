# 35: Search Console 94-URL recovery tracker

| | |
|---|---|
| Prepared | 24 Dec 2026 |
| Property | Domain property `antharikshatrekkers.com` |
| Builds on | doc 21 (indexing analysis), doc 29 (217-row sitemap tracker). Neither is changed by this document. |
| Tool | [tools/gsc_classify.mjs](tools/gsc_classify.mjs), a read-only classifier for the per-reason exports |
| Template | [templates/gsc_94_tracker.csv](templates/gsc_94_tracker.csv) |

## 1. What is known, and from where

Claude has no Search Console access: no login, no API and no connector. Every Google number below comes from a source named in the table. **None of it is a ranking or a traffic estimate.**

| # | Source | Date of the data | What it says | Verified? |
|---|---|---|---|---|
| S-1 | Coverage export `antharikshatrekkers.com-Coverage-2026-12-23.xlsx` (owner's Downloads, saved 23 Dec 01:28) | Chart runs to **18 Dec 2026** | **193 not indexed, 65 indexed** (258 known). Reasons: Discovered – currently not indexed 154; Duplicate, Google chose different canonical than user 30; Alternative page with proper canonical tag 5; Page with redirect 3; Blocked by robots.txt 1; Crawled – currently not indexed 0 (validation **Passed**); Indexed, though blocked by robots.txt 0 | Yes. Read directly from the file |
| S-2 | Owner report in the 74-hour brief | **Period not stated** | **167 indexed, 94 not indexed** (261 known), **7 reasons**; earlier 34 clicks and about 240 impressions | No. Reported, not seen |
| S-3 | Search Console email, 20 Dec 22:46 UTC | 20 Dec | The fix for "Crawled – currently not indexed" (14 pages) was validated | Yes (Gmail) |
| S-4 | Two Search Console emails, **24 Dec 02:36 UTC** | 24 Dec | New reason: **"Excluded by 'noindex' tag"**. One is titled "New reasons prevent **pages in a sitemap** from being indexed". No URLs or counts are given | Yes (Gmail) |
| S-5 | Claude's live crawl and render | 24 Dec, 00:55 and about 09:15 IST | See §3 | Yes |

**What changed between S-1 and S-2 (if S-2 is current):** indexed rose by 102 (65 → 167). Not indexed fell by 99 (193 → 94). Known pages rose by 3 (258 → 261). Most of the 154 "Discovered" pages have moved to Indexed. The live site has had no deployment since 21 Dec 02:52 GMT (homepage `Last-Modified`). So the movement is Google working through its queue, not a site change.

**The seven reasons.** Six are known by name from S-1 and S-4. The seventh is **unknown** until the owner exports it.

| # | Reason (Google's wording) | Source | Count on 18 Dec | Count now |
|---|---|---|---:|---|
| R1 | Discovered – currently not indexed | Google systems | 154 | Needs export |
| R2 | Duplicate, Google chose different canonical than user | Google systems | 30 | Needs export |
| R3 | Alternative page with proper canonical tag | Website | 5 | Needs export |
| R4 | Page with redirect | Website | 3 | Needs export |
| R5 | Blocked by robots.txt | Website | 1 | Needs export |
| R6 | Excluded by 'noindex' tag | Website | — (new on 24 Dec) | Needs export |
| R7 | Unknown. Likely candidates: "Crawled – currently not indexed" reappearing, "Not found (404)", "Soft 404" or "Duplicate without user-selected canonical" | — | — | Needs export |

## 2. What the owner exports (hour 0–8 task, about 15 minutes)

1. Search Console → **Indexing → Pages**. Note the date shown on the chart: that is the reporting period.
2. Under "Why pages aren't indexed", click each reason in turn, then **Export → Download CSV**. Each download is a zip.
3. Unzip each into its own folder inside one parent folder, for example `gsc_2026-12-24\noindex\`. Each folder holds `Table.csv` (URL, Last crawled) and `Metadata.csv` (the issue name).
4. Optionally export **Indexing → Sitemaps** as well. It shows which sitemap and which read date Google used.
5. Put the parent folder in the repository's `docs/digital-growth/` folder or in Downloads, and tell Claude. **Do not paste any credentials. None are needed.**

Then run (read-only; plain GETs to the public site only):

```
node docs/digital-growth/tools/gsc_classify.mjs <parent-folder> --out docs/digital-growth/gsc_out
```

It writes `tracker.csv`, with the columns in §5, and `summary.md`, with counts and the P0–P2 action list. **It was tested on 24 Dec with a synthetic export of seven URLs across three reasons.** It classified a redirect variant, a customer page, an unknown slug, a parameter URL, a sitemap URL and a state index page correctly. It has not yet run on a real export.

## 3. Live evidence gathered on 24 Dec (S-5)

| Check | Result |
|---|---|
| 217 sitemap URLs, static HTML | All 200, self-canonical, **0 noindex**, one H1 each, no duplicate titles or descriptions. Identical to the 00:55 crawl (0 differences); `sitemap.xml` and `robots.txt` unchanged |
| 217 sitemap URLs, **rendered in Chrome** (mobile viewport, 4.5 s after load) | 216 rendered; 1 timed out twice (`/kerala/itineraries/trivandrum-kovalam-varkala-ashtamudi-south-kerala-trail`). It rendered in the next test. **0 runtime noindex, 0 multiple robots tags, 0 non-self canonicals** |
| 14 sample pages rendered with the **Googlebot smartphone user-agent** | 0 noindex, all self-canonical |
| The same 14 with **all Supabase requests blocked** (a database outage) | 0 noindex on the 7 that finished. The other 7 hit the 45 s `load` timeout; slow loading without the database is itself worth a handoff (E-15) |
| Static vs runtime title | **160 of 217 differ** (156 state-guide pages and 4 state hubs); descriptions differ on 162 (the same pages plus 2 treks). Google may use either. Sprint B1 makes them identical (local test, doc 30) |
| Pages without H2 when rendered | 28: `/experiences`, `/pricing`, `/faq` and all 25 trek pages |
| Rendered word counts (median) | state guides 508, Karnataka guides 545, treks 1,213, fixed pages 493 (minimum 154) |
| Sitemap URLs without `lastmod` | 39: home, the 11 fixed pages, the 5 policy pages, the 2 hubs, the 11 Karnataka guides, the 4 state hubs and the 4 state itinerary indexes |
| Non-sitemap URLs that serve `noindex` (200) | Customer pages (`/login`, `/register`, `/my-bookings`, `/wishlist`, `/search`, `/review`, `/unsubscribe`, `/account/privacy`, `/verify-certificate`; they also send `X-Robots-Tag: noindex, nofollow`), `/app-shell`, and **every unknown slug** (`/experiences/<any>`, `/destinations/<any>`, `/<state>/destinations/<any>`) |
| Unknown trek slug, rendered | Static HTML says `noindex, follow`. **After JavaScript, the noindex is gone and the page shows the `/experiences` listing with a self-canonical.** Google normally honours the static noindex, but these mixed signals invite "Soft 404" (a candidate for R7) |

### 3.1 Why "Excluded by 'noindex' tag (pages in a sitemap)" appeared on 24 Dec

Today no sitemap URL serves a noindex, statically or at runtime. These are the hypotheses, in order of likelihood; the export decides between them.

| ID | Hypothesis | Evidence for | Evidence against | How the export settles it |
|---|---|---|---|---|
| H-N1 | Google is still processing **an older sitemap version**. The build-time sitemap reads published database rows (`scripts/sitemap.mjs`, lines 21–24 and 235–247). A slug that was published earlier and later renamed or unpublished now resolves to the unknown-slug shell, which carries `noindex, follow` | 258/261 known pages vs 217 in the sitemap; the S-4 email names "pages in a sitemap" | Unknown which slugs changed | The URLs in R6 are **not** in today's sitemap → expected; let them drop out. Offer redirects for any that earned links |
| H-N2 | During a deployment or database outage window, a real sitemap URL briefly served the shell (noindex) | Production 404s on `get_live_campaigns`, `get_campaign_popup`, `get_hidden_trek_ids` and `catalogue_states` (E-03) | The static HTML for sitemap URLs does not depend on the database at request time | An R6 URL **is** in today's sitemap and "Last crawled" falls in a deployment window → URL Inspection → Test live URL → Validate fix |
| H-N3 | The email counts customer pages (`/login` and the others) that Google found through links | They do serve noindex | The "in a sitemap" wording; none of them is in the sitemap | All R6 URLs are customer or shell pages → expected, no action |
| H-N4 | Another sitemap is submitted (for example an old `/sitemap-index.xml`, or a `.vercel.app` one) | None | Only `/sitemap.xml` is referenced in robots.txt | Sitemaps report shows more than one file → remove the extra one |

**Until the export arrives, nothing on the site should be changed for R6.** The live evidence says the sitemap is clean.

## 4. Reason-by-reason plan

| Reason | Should these URLs be indexed? | Likely URL families (from the crawl) | Technical cause | Content cause | Corrective action | Agent | Validation |
|---|---|---|---|---|---|---|---|
| R1 Discovered – not indexed | **Yes**, for sitemap URLs | Mostly state-guide pages (156): **1 static inbound link each** today; thin static body (≈139 words) | Low crawl priority: weak internal links; no `lastmod` on 39 URLs | Template-similar state pages | Release **Sprint A + B1** (static inbound median 1 → 5; static title = runtime title; distinct descriptions). Add `lastmod` to the 39 (E-08). Request indexing only for P0/P1 | Antigravity (release), owner (approval) | Weekly export: R1 count falls; the pages appear under Indexed |
| R2 Duplicate, Google chose another canonical | **Yes**, if a sitemap URL | Candidates: the 4 `/<state>/itineraries` indexes, the fixed and policy pages (static similarity 0.64–0.80), and trek vs guide pairs (`/experiences/kudremukh` vs `/destinations/dst-kudremukh`) | Google sees too little unique text in the static HTML | Shared boilerplate; short intros | URL Inspection on each: record the **Google-selected canonical**. Pairs: give each page a distinct job (trek = book a batch; guide = plan and permits) and cross-link (doc 36 §3). State pages: B1 | Claude (briefs), Antigravity (release) | URL Inspection: Google-selected canonical = user canonical |
| R3 Alternative page with proper canonical | **No** | `?utm_*`, `?place=`, `?filter=` variants (verified: they canonicalise to the clean URL) | Working as intended | — | None. Use UTM links in social posts as before | — | — |
| R4 Page with redirect | **No** | `http://`, `www.`, `anthariksha-trekkers.vercel.app`, trailing slash, `/index.html`, `/refund-policy`, `/campaigns/gokarna-new-year-2027` (all 308 to the right target) | Working as intended | — | None. Internal links already point to the targets | — | `curl -I` |
| R5 Blocked by robots.txt | **No** | `/control-room`, `/antariksha-control-panel`, `/trek-lead`, `/lead-portal` | Intended (staff portals) | — | None. Note: robots.txt blocks crawling, so Google cannot see these pages' noindex. If one ever shows as "Indexed, though blocked", remove its inbound links rather than unblocking it | — | — |
| R6 Excluded by noindex | Customer and shell pages **No**; any sitemap URL **Yes** | See §3.1 | See §3.1 | — | Per §3.1. Separately: unknown slugs should return a real 404, or at least keep the noindex after JavaScript (E-14) | Antigravity (E-14), owner (export) | URL Inspection → Test live URL → "Indexing allowed: Yes" for any sitemap URL |
| R7 Unknown | — | — | — | — | Classify with the tool once exported | Claude | — |

## 5. Tracker columns and pre-filled rows

The tool writes these columns, as the brief requires: **URL · Google exclusion reason · whether the URL should be indexed · technical cause · content-quality cause · corrective action · responsible agent · validation method · submission date · latest observed Google status**. It also adds the in-sitemap flag, priority, and today's live status, robots and canonical.

**URL-level reasons need the export.** None of the 94 can be named with Google's reason today. To be ready, [templates/gsc_94_tracker.csv](templates/gsc_94_tracker.csv) is pre-filled with the **34 URLs the crawl proved are not meant to be indexed**. Each has its *expected* reason, marked "Expected, not confirmed by Google". When the export arrives, the tool's output replaces these rows.

| Expected reason | Pre-filled URLs | Should index |
|---|---|---|
| Page with redirect | 7 (`http://`, `www.`, `vercel.app`, trailing slash, `/index.html`, `/refund-policy`, `/campaigns/gokarna-new-year-2027`) | No |
| Alternative page with proper canonical tag | 3 (`?place=`, `?filter=offers`, `?utm_source=`) | No |
| Excluded by 'noindex' tag | 13 (9 customer pages, `/app-shell`, 3 unknown-slug examples) | No |
| Blocked by robots.txt | 4 staff portals (`/control-room` also sends noindex) | No |
| Not a live host | 3 (`antharikshatrekkers.in`, with and without `www.`, and over `http://`: NXDOMAIN) | No |
| Not found (404) | 3 (`/admin`, `/treks/kudremukh`, `/no-such-page`) | No |
| Not a page (sitemap file) | 1 (`/sitemap.xml`) | No |

**Sitemap URLs to watch first** (from doc 29 §6, unchanged): **P0** `/experiences/skandagiri` (claim C-05; see doc 34 §4 for the corrected reading). **P1**: `/`, `/experiences`, `/experiences/kudremukh`, `/experiences/netravati`, `/experiences/kyatanamakki`, `/destinations/dst-kudremukh`, `/destinations/dst-netravati`, `/destinations/dst-kyatanamakki`.

## 6. Submission rules

- **Validate fix** applies only to the Website-sourced reasons (R3–R6), and only when the site has really changed for the listed URLs. R3–R5 need no validation, because they are working as intended.
- **Request indexing**: P0/P1 URLs only, after Sprint A + B1 are live, at most about 10 a day. Google sets a daily quota and does not publish it. Never request the same URL twice in a week without a change.
- **Resubmit the sitemap** in the Sitemaps report after the release. Google retired the sitemap "ping" endpoint, so resubmitting in Search Console is the remaining manual signal.
- Fill in the "Submission date" column on the day of each request. Record the "Latest observed Google status" from each weekly export, with the export date.
- **No claim of indexing success** without the Search Console status showing it.

## 7. Status of this tracker

| Item | Status | Evidence |
|---|---|---|
| Reason list and S-1 counts | **Completed** | §1, from the xlsx |
| Live crawl and render of all sitemap pages | **Completed** | §3 |
| R6 (noindex) investigation | **Completed as far as the evidence allows**; confirmation **blocked** on the export | §3.1 |
| Classifier tool | **Completed** (tested on a synthetic export) | [tools/gsc_classify.mjs](tools/gsc_classify.mjs) |
| 94 URLs classified by Google's reason | **Blocked**: owner export (D-02) | §2 |
| Corrective releases (B1, lastmod, unknown-slug 404) | **Implemented but not published** (B1) / **Awaiting approval** (E-08, E-14) | doc 30, doc 33 |

## 8. Update, 24 Dec 2026 afternoon (doc 42)

- **H-N1 / H-N2 now have a code-level mechanism.** `prerenderSitemapRoutes` skips any sitemap URL it cannot build from the static catalogue, so in a production (database) build such a URL is listed but served the noindex app shell. **Fix:** the sitemap now lists only prerendered pages (doc 42 T-04, patch E-24). It is implemented, not published. When the export arrives, check whether the R6 URLs are database-only state places or renamed trek slugs; that would confirm it.
- **New pattern:** unknown state slugs (`/<state>/destinations/<x>`, `/<state>/itineraries/<x>`) lose noindex after JavaScript, and get a self-canonical, on the live site (doc 42 F-14). **Fixed in the patch** (T-03). Candidate reason in the export: "Soft 404" or "Crawled – currently not indexed" (R7).
- **Database-only treks** `/experiences/gadaikallu` and `/experiences/bandaje-ballalarayana-durga`: static noindex, runtime indexable, not in the sitemap. Expect them under R6. Owner decision **D-27**.
- Still **blocked**: no URL-level export (D-02).

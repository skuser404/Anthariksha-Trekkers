# 34: 74-hour SEO and SMO execution report

| | |
|---|---|
| Prepared | 24 Dec 2026 (hour 0 = 24 Dec, about 08:00 IST) |
| Deliverables | docs 34–41, `tools/gsc_classify.mjs`, `templates/gsc_94_tracker.csv`, two new rows in `templates/weekly_gsc.csv` |
| Earlier documents | Not overwritten. Docs 23, 24, 27, 28, 31 and 33 each gained **one dated correction note at the top** (Skandagiri, §4). Their text is otherwise unchanged |
| Not touched | Application code in the main checkout (Antigravity's), SQL, env files, the Phase 2 and Sprint A worktrees (beyond read-only `git diff`), any external account |
| Not done, by rule | No commit, push, merge or deploy; no publishing; no accounts; no spend; no tracking scripts; no indexing claims |

## 1. Summary

1. **The site is technically indexable today.** All 217 sitemap URLs pass in the static HTML **and** after JavaScript rendering: 0 noindex and 0 foreign canonicals. The same holds with the Googlebot user-agent and with the database blocked. No deployment since 21 Dec.
2. **The Search Console figures found locally are from 18 Dec:** 65 indexed and 193 not indexed (`antharikshatrekkers.com-Coverage-2026-12-23.xlsx`). The owner's newer **167 / 94 with 7 reasons has no export yet and no stated period.** Six reasons are known by name; the seventh is not. **No URL-level reasons exist anywhere we can read.** Classifying the 94 URLs is therefore blocked on one owner export (about 15 minutes, doc 35 §2). The tool that classifies them is ready and tested.
3. **The new "Excluded by 'noindex' tag (pages in a sitemap)" email (24 Dec)** does not match the live site. The most likely cause is Google still processing an older, database-driven sitemap whose retired slugs now serve the noindex shell (doc 35 §3.1, H-N1). Nothing should change on the site for it until the export confirms which URLs are involved.
4. **Skandagiri was misread earlier.** The portal says trekking is suspended **on** 01-01-2027, not "from". The corrected post and the actions are in §4.
5. **Antigravity has started changing SEO-relevant files** in the main checkout today: a new dedicated trek page with an unknown-slug noindex guard, trailing-slash redirects, and og:url cleanup. They are compatible with the SEO stack except for **two files** (doc 41 §6). One release test is added for the new guard (doc 41 R-3).

## 2. The 74-hour schedule

The deadline covers **our** work. Google's crawling and indexing decisions take their own time and are not promised.

| Hours | Block | Work | Status | Where |
|---|---|---|---|---|
| 0–8 | Inspect; obtain exports | Reports, worktrees and Gmail checked; xlsx found and read; live crawl and full render; Skandagiri re-verified | **Completed**, except the **owner's per-reason exports** (Blocked: D-02) | doc 35 §1, §3 |
| 8–20 | Indexing diagnosis and tracker | Seven-reason plan; noindex hypotheses; classifier tool; pre-filled tracker | **Completed** as far as the data allows; URL-level classification **Blocked** | doc 35 |
| 20–32 | Keywords and content | Clusters for commercial, destination and additional intents; seven guide briefs; destination audit A-1 to A-11 | **Completed** (plans); page builds **Awaiting approval** (E-16) | doc 36 |
| 32–44 | Trust, AI search, local | E-E-A-T audit E-1 to E-11; eligibility checklist; local plan L-1 to L-8 | **Completed** (plans); fixes **Awaiting approval** | doc 37 |
| 44–56 | SMO | Platform status, pillars, roadmap, consent, UTMs, engagement, lead generation; 30-day calendar; B-1R | **Completed** (plans and copy); publishing **Awaiting approval** (D-01) | docs 38, 39 |
| 56–66 | Analytics | Verified baseline; organic KPIs; monthly view; conversion plan without scripts | **Completed** (plans); C-1 to C-3 **Awaiting approval** | doc 40 |
| 66–74 | Acceptance and handover | Checklist; release tests; merge-state check; this report | **Completed** | docs 41, 34 |

**The rest of the 74 hours is waiting time:** for the owner's exports and decisions (§6), and for Antigravity's release (§7). When the export arrives, Claude runs the tool, fills doc 35's tracker and updates doc 41 within the same day.

## 3. Findings new in this pass

| # | Finding | Evidence | Action |
|---|---|---|---|
| F-14 | 217/217 sitemap pages indexable after rendering; 0 runtime noindex | Full render, 24 Dec | None |
| F-15 | Static vs runtime titles differ on **160** pages (state guides and hubs) | Render vs crawl | Sprint B1 (implemented, not published) |
| F-16 | With the database unreachable, half the sampled pages never reach `load` within 45 s | Supabase-blocked render | E-15 |
| F-17 | Search Console export of 18 Dec: 65 / 193; impressions 123 over 13–18 Dec | xlsx | Baseline updated (doc 40 §1) |
| F-18 | New Search Console reason, "Excluded by noindex" (24 Dec) | Gmail | doc 35 §3.1 |
| F-19 | Skandagiri notice: "suspended **on** 01-01-2027" | Portal, 24 Dec | §4 |
| F-20 | About page counters render "0" until scrolled into view | Render | E-18 |
| F-21 | "Certified trek leads" names no certifying body | About, CMS default, meta description | D-24 |
| F-22 | Kunti Betta "lake … swim" and Kodachadri "swim stop", in addition to Gokarna cliff jumping and Kemmangundi | Catalogue | C-15 (doc 36 A-6 to A-9) |
| F-23 | The "1 Day" treks are mostly 260–350 km from Bangalore (overnight travel) | Catalogue | One-day guide lists only same-day trips (doc 36 §2.3) |
| F-24 | Antigravity's new `TrekItineraryPage` with an unknown-slug guard (uncommitted) | Main checkout | Release test R-3 |
| F-25 | The SEO stack conflicts with Antigravity's tree in 2 files only | `git apply --check` (read-only) | E-22 |

## 4. Skandagiri: corrected reading

**Source:** https://aranyavihaara.karnataka.gov.in/, read 24 Dec 2026 (web-fetch agent; the cache age of the snapshot is not known). Under "LATEST NOTIFICATIONS & TREK UPDATES", dated 19 Dec 2026:

> "Due to administrative reason, trekking at Skandagiri and Kaiwara is temporarily suspended on 01-01-2027."

- The notice names **one day** and gives no end date or reopening date. It does **not** say "from 1 Jan".
- Bookability on other dates could not be confirmed from the fetched page.
- **What changes:** B-1 (doc 31 §3) is replaced by **B-1R** (doc 39 §2). D-03 becomes: "no batch on 1 Jan 2027; tell anyone booked for that day; replace 'Year-round' with 'Subject to Forest Department notices'." Claim C-05 (doc 23) should be re-graded by the owner.
- **The trek is not declared open or closed** on any other date. The owner re-checks the portal before any post.

## 5. Status by task

| Task (brief) | Status | Evidence |
|---|---|---|
| Latest Search Console data and reporting period | **Blocked** (owner export). The 18 Dec data **Completed** | doc 35 §1 |
| Identify and classify the 94 URLs | **Blocked** (export); tool **Completed** | doc 35 §2, §5 |
| Technical SEO audit | **Completed** | doc 35 §3, doc 41 §1 |
| Technical fixes (B1 titles and links) | **Implemented but not published** | doc 30, doc 41 A-T3 to A-T5 |
| Technical fixes (lastmod, unknown-slug 404s, H2s, outage resilience) | **Awaiting approval** (E-08, E-14, E-20); E-15 **Not started** | doc 41 |
| Keyword clusters (editable) | **Completed** | doc 36 |
| New content pages | **Awaiting approval** (briefs done) | doc 36 §3 |
| Destination content audit | **Completed** (audit); corrections **Awaiting approval** or **Blocked: owner** | doc 36 §4 |
| Trust, E-E-A-T, AI search | **Completed** (audit and plan) | doc 37 |
| Local SEO | **Completed** (plan); GBP **Awaiting approval** | doc 37 §5 |
| SMO implementation | **Implemented but not published** (copy); accounts and publishing **Awaiting approval** | doc 38 |
| 30-day calendar | **Completed** | doc 39 |
| Analytics and conversion measurement | **Completed** (plan); C-1 to C-3 **Awaiting approval** | doc 40 |
| Acceptance checklist | **Completed** | doc 41 |

## 6. Owner decisions (new; D-01 to D-23 in doc 33 still stand)

| # | Decision | Why it matters | Default if no answer |
|---|---|---|---|
| **D-02 (now urgent)** | Export Indexing → Pages, each reason as a CSV, and Performance for the last 28 days, on the same day | Unblocks the 94-URL classification | Nothing can be classified |
| D-03 (revised) | Skandagiri: batch on 1 Jan? Publish B-1R? Change "Year-round"? | §4 | No 1 Jan batch is promoted |
| D-24 | "Certified trek leads": name the certification, or say "trained" | Unverifiable claim | Recommend "trained" |
| D-25 | Block AI **training** crawlers (GPTBot, Google-Extended, CCBot)? Search crawlers stay allowed either way | Content-use preference; no effect on Google Search | Leave robots.txt as it is |
| D-26 | Verify the site in Bing Webmaster Tools (free; can import from Search Console) | Reach in Bing, Copilot and ChatGPT search | Not done |

## 7. Handoffs to Antigravity (new; E-01 to E-13 in doc 33 still stand)

**Claude does not edit these files.** Each item is for Antigravity, after the owner approves it.

| # | Change | Files (likely) | Acceptance |
|---|---|---|---|
| E-14 | Unknown destination and state slugs: real 404, or noindex kept after JavaScript (treks already covered by the new page) | state_tourism pages, destination pages | doc 41 R-4 |
| E-15 | Pages should finish loading when Supabase is unreachable (timeouts on RPCs) | `src/lib/*` data hooks | doc 41 A-T11 |
| E-16 | `/guides/*` route, seoMeta entries, sitemap and prerender for the approved guides | router, `seoMeta.js`, `sitemap.mjs`, `prerender.mjs` | Each guide in the sitemap, indexable, unique title |
| E-17 | `sameAs` with the verified profiles | JSON-LD builder | Valid in the Rich Results Test |
| E-18 | About counters: real numbers in the HTML | About page | Static HTML shows the year and the route count |
| E-19 | "Checked on [date] against [source]" field for permit sections | trek data and page | Shown on the priority trek pages |
| E-20 | At least one H2 on the 25 trek pages, `/experiences`, `/pricing` and `/faq` | page components | doc 41 A-T9 |
| E-21 | Enquiry source: "How did you hear?" plus a stored `utm_*` (first-party) | booking and enquiry forms, Supabase column (SQL for the owner to run) | doc 40 C-2, C-3 |
| E-22 | Bring the SEO stack (Phase 2 → Sprint A → B1) onto the current tree. Resolve `ExperiencesPage.jsx` (move the trek SEO hook to `TrekItineraryPage`) and `test_ny27_static_availability.mjs` | 2 files | doc 41 §5 R-1 to R-6 all pass on the preview |

## 8. Files created or changed in this pass

All of them are in `docs/digital-growth/`.

- **New:**
  - `34_…` to `41_…`
  - `tools/gsc_classify.mjs`
  - `templates/gsc_94_tracker.csv` (34 pre-filled rows, marked "expected, not confirmed by Google")
- **Appended:** `templates/weekly_gsc.csv`, with 2 rows: the measured 18 Dec export and the owner-reported 167/94. The original row is kept.
- **One correction note added at the top of each:** docs 23, 24, 27, 28, 31 and 33.

**Verification:**

- `npm run scan:secrets` (main checkout): **0 blocking**.
- No personal e-mail address in the new files.
- The classifier was tested on a synthetic 7-URL export.

**Scratch evidence (not part of the repository):**

- `C:\Users\sk903\AppData\Local\Temp\claude\s\843669063258\scratchpad\dg34\rendered_all.json`
- `C:\Users\sk903\AppData\Local\Temp\claude\s\843669063258\scratchpad\dg34\families.json`
- `C:\Users\sk903\AppData\Local\Temp\claude\s\843669063258\scratchpad\dg34\p2_a_b1_text.patch` (used for the read-only merge check)

## 9. Next steps

1. **Owner, today:** the D-02 exports. Re-check the Skandagiri notice and decide D-03.
2. **Claude, the same day:** run the classifier, fill doc 35's tracker and update docs 40 and 41 with the dated figures.
3. **Antigravity, after approval:** E-22, then the release with B1. Claude runs doc 41 R-1 to R-4 on the preview.
4. **After the production release:** resubmit the sitemap and request indexing for the 9 P0/P1 URLs (doc 35 §6), then follow the weekly cycle in doc 40.

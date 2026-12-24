# 37: AI search, trust (E-E-A-T) and local SEO

| | |
|---|---|
| Prepared | 24 Dec 2026 |
| Builds on | doc 06 (local SEO), doc 23 (claim register), doc 36 (content audit). They are unchanged. |
| Scope | What makes the site **eligible** to be understood, trusted and cited, by Google Search, AI Overviews and AI assistants that search the web |

## 1. What can and cannot be promised

- **No system can be made to select or recommend Anthariksha Trekkers.** Google AI Overviews, ChatGPT search, Gemini, Copilot and Perplexity choose their sources themselves. This plan covers eligibility only: being crawlable, indexed, unambiguous and backed by evidence.
- Google states that AI Overviews and AI Mode rely on the same indexing and quality systems as Search, and need **no special markup** to appear. A page that is not indexed cannot be cited. **So the indexing work in doc 35 comes first.**
- ChatGPT search and Copilot draw heavily on **Bing's index**. Bing Webmaster Tools and IndexNow are therefore the cheapest extra reach (§3, T-6).
- There is no evidence that `llms.txt` affects any major AI search product. It is optional and low priority; not recommended now.

## 2. Trust audit of the live site (24 Dec 2026)

Evidence: live crawl and render on 24 Dec (doc 35 §3); `src/lib/cms.js` defaults (read-only).

| # | Signal | Found | Assessment | Action | Owner of the fix | Status |
|---|---|---|---|---|---|---|
| E-1 | Organisation identity | `TravelAgency` JSON-LD on every page: name, logo, phone +91-9902704361, Bangalore, Karnataka. `sameAs`: Instagram only | Good base. `sameAs` should list every **real** profile | Add Facebook, YouTube, LinkedIn and the GBP URL to `sameAs` **once they exist and are verified** | Antigravity (E-17) after the profiles exist | Awaiting approval |
| E-2 | People behind the business | `/about` names the founder (R. Manoj) and the technology and operations lead, with roles | Strong, first-hand signal | Add trek-lead profiles (name, years leading, first-aid training) **with each person's consent** | Owner | Not started |
| E-3 | "Certified trek leads" (About, meta description and CMS default) | No certifying body named | Unverifiable claim (doc 36 A-11) | Name the certificate, or say "trained" | Owner (D-24) | Awaiting approval |
| E-4 | Founding year | Static About: "Founded in Bangalore in 2024". The rendered counters show "0 founded / 0 listed routes" until scrolled into view | Crawlers that do not scroll may read "0" | Render the real numbers in the HTML; animate from there (E-18) | Antigravity | Awaiting approval |
| E-5 | Reviews | A moderated first-party review system exists (protected files; not changed). `/reviews` returns 404 | Reviews are a trust signal only if genuine and visible | Keep moderation. **No review markup for stars**: Google does not show self-serving review stars for a LocalBusiness or Organization on its own site. Ask real customers for Google reviews on GBP (§5) | Owner | Not started |
| E-6 | Policies | Privacy, terms, cancellation and refund, booking, cookie, data protection and sub-processors pages are all live and indexable | Strong | Keep the dates on them current | — | Completed |
| E-7 | Facts with sources | Trek pages state permits, seasons and difficulty without saying where the facts come from or when they were checked | The weakest point for AI citation and for users | Add a "Checked on [date] against [Aranya Vihaara / Forest Department notice]" line to each trek page's permit section (E-19) | Claude (copy), Antigravity (field) | Not started |
| E-8 | First-hand experience | Real photos with captions such as "KUDREMUKH RIDGE · NOV 2025" | Good. AI systems and Google reward first-hand detail | Add "From our batch on [date]" notes: conditions, timings, leeches, water points | Owner + Claude | Not started |
| E-9 | Safety-sensitive copy | Swim stops and cliff jumping in four catalogue entries (doc 36 A-6 to A-9) | A trust and liability risk | Remove from marketing | Owner (C-15) | Awaiting approval |
| E-10 | Consistency | Kyatanamakki and Netravati facts conflict between the static and database versions (A-2, A-3) | Contradictory facts make citation less likely | One source of truth | Owner (D-04, D-05) | Blocked: owner |
| E-11 | Crawl access for AI crawlers | robots.txt allows all user-agents except the staff portals; no block on Googlebot, Bingbot, OAI-SearchBot or PerplexityBot | Eligible | Keep. Optional owner decision: whether to block **training** crawlers (GPTBot, Google-Extended, CCBot). Blocking them does **not** affect Google Search or AI Overviews, nor ChatGPT search, which uses OAI-SearchBot | Owner (D-25) | Awaiting decision |

## 3. Technical eligibility checklist

| # | Item | Status | Evidence |
|---|---|---|---|
| T-1 | Every sitemap page returns 200, is self-canonical and has no noindex (static **and** rendered) | **Completed** (live) | doc 35 §3: 217/217 static; 216/216 rendered |
| T-2 | Static title and description match the runtime ones | **Implemented but not published** (Sprint B1) | 160 differ live; 0 differ in the B1 build (doc 30) |
| T-3 | Key facts in the static HTML (price, duration, grade, permit route) | Partly live | Trek pages: 1,123–1,471 rendered words; static trek copy is shorter |
| T-4 | Headings structure | Partly live: 28 pages have no H2 when rendered | doc 35 §3; handoff E-20 |
| T-5 | `lastmod` on all sitemap URLs | 39 missing | E-08 |
| T-6 | Bing Webmaster Tools: verify the site (it can import from Search Console) and submit the sitemap; consider IndexNow | **Not started**. Needs the owner's login; free | Owner (D-26) |
| T-7 | Structured data only where eligible: `TravelAgency` (live), `BreadcrumbList` (live), `TouristTrip` on trek pages (live; no Google rich result, but it is valid description), `TouristDestination` on guides (live) | **Completed** (live) | Render 24 Dec. **Do not add** `AggregateRating` (self-serving), `Event` for open-ended trips, or `Product` stars |

## 4. Content patterns that are easy to cite

These follow from doc 36 §3, and they are what an AI summary can quote accurately:

1. **One clear answer near the top.** For example: "Kudremukh is a 2-day trek from Bangalore. The trail needs a Forest Department booking on Aranya Vihaara; we arrange it. Checked 24 Dec 2026." Facts only, with a date.
2. **A facts table** on every trek page: distance, ascent, grade, season, permit route, start point, travel time. Taken from one source of truth.
3. **Stated sources.** Link the official notice when a permit or closure is mentioned.
4. **Questions answered in visible text** (visible FAQ). The markup is optional (doc 36 §3).
5. **No hedge-free superlatives** ("best", "safest", "No. 1") without evidence.

## 5. Local SEO plan

**Model: a service-area business.** `cms.js` gives `office_address: ''` and `office_city: 'Bangalore, Karnataka'`. There is no public street address, and none may be invented.

| # | Task | Detail | Who | Status |
|---|---|---|---|---|
| L-1 | Google Business Profile | Check whether one exists (search the business name on Google Maps from the owner's account). **If one exists, claim it; never create a second.** Category: "Tour operator" (primary), with "Travel agency" as a candidate secondary. Service area: Bengaluru. **Hide the address** unless customers visit an office | Owner (D-15) | Awaiting approval |
| L-2 | GBP description, services and products | Copy ready in doc 31 §1.6. Services = the trek formats; products = individual treks, each with a link carrying `utm_source=google&utm_medium=organic&utm_campaign=gbp_profile` (doc 25 §2; posts use `gbp_post`) | Owner (publishes); copy done | Implemented but not published |
| L-3 | NAP | Name "Anthariksha Trekkers"; phone **+91 99027 04361** (cms.js, JSON-LD); city Bangalore, Karnataka. Gokarna campaign phone 9187876375: D-07 | Owner | Partly done (A-5 open) |
| L-4 | GBP posts | One post a week, mirroring the calendar's main post (doc 39) | Owner | Not started |
| L-5 | Reviews | Ask every customer after a trek, by a personal WhatsApp message with the GBP review link. **No incentives, no gating** (asking only happy customers), no staff or family reviews. Reply to every review, including negative ones | Owner | Not started |
| L-6 | Citations | Only real, free listings the owner controls: Justdial, Sulekha, IndiaMART (only if relevant), Tripadvisor (as an attraction or tour operator, if eligible), Facebook page, Instagram. The same name, phone and website everywhere | Owner | Not started |
| L-7 | Links | Earn, don't buy: trek reports on community forums, local news coverage of a clean-up trek, a homestay partner linking to the trek page (a genuine relationship). **No paid links, no link exchanges at scale, no PBNs** | Owner + Claude (pitches) | Not started |
| L-8 | Measure | GBP Insights monthly: searches, calls, website clicks, direction requests (doc 40 §4) | Owner | Not started |

## 6. Status summary

| Area | Completed | Implemented but not published | Awaiting approval | Blocked | Not started |
|---|---:|---:|---:|---:|---:|
| Trust signals E-1 to E-11 | 1 | 0 | 5 | 1 | 4 |
| Technical T-1 to T-7 | 2 | 1 | 0 | 0 | 1 |
| Local L-1 to L-8 | 0 | 1 | 1 | 0 | 5 |

Partial, so not counted in the columns: T-3, T-4 and T-5 (partly live, with a handoff) and L-3 (partly done). E-11 is counted as awaiting approval (an owner decision).

# 51 · Content Strategy, Local SEO, AI Search and Off-page Plan

**Programme:** Phases 4–7 (deliverables 6, 7, 8 and 9)
**Prepared:** 25 Dec 2026, by Claude. Nothing has been published and no external account was touched.
**Extends rather than repeats:** doc 05 / 08 / 27 (content), doc 06 (local SEO, 22 Dec), doc 37 and doc 45 (AI search and trust), doc 23 (claim register).

---

## 1. Content strategy (Phase 4)

### 1.1 What each content type is for

| Type | Purpose | Owner page(s) | Pieces in the 90-day plan |
|---|---|---|---|
| Destination guides | Answer permits, season and grade; feed trek pages | `/destinations/dst-*`, `/destinations/ka-*` | W5, W8 |
| Trek itineraries | Day-by-day plan, fare, inclusions, booking | `/experiences/*` | W3, W7, W9, W10, W12, W13, W15, W16 |
| Seasonal guides | Season windows and closures, monsoon | planned `/guides/*` | W6, W21 |
| Beginner guides | First-trek confidence | planned `/guides/beginner-treks-near-bangalore` | W4 |
| Preparation guides | Fitness, packing | planned `/guides/how-to-prepare-for-a-trek` | W17 |
| Safety guides | Responsible trekking, briefings | planned `/guides/responsible-trekking-karnataka` | W18 |
| Comparison articles | Pick between two treks | trek-page sections + guide | W19 |
| FAQs | Short factual answers (AI-friendly) | `/faq` (157 words today) | W20 |
| Group / corporate | B2B enquiry | `/packages` section | W11 (only if D-36) |
| Trust | Show the operator is genuine | planned guide; draft exists | W14 ([drafts/how-to-check-a-trekking-operator-is-genuine.md](drafts/how-to-check-a-trekking-operator-is-genuine.md)) |

**Rules.**
- No page per keyword variant.
- No new city pages: the business has one base, Bengaluru.
- Each guide links to the trek page that sells it, and the trek page links back once.
- Facts come only from [templates/fact_verification_register.csv](templates/fact_verification_register.csv) entries the owner has confirmed. Unconfirmed values are left as `[OWNER: …]` placeholders.

### 1.2 90-day editorial calendar

[templates/content_calendar_90d.csv](templates/content_calendar_90d.csv) has 21 pieces from 4 Jan to 4 Apr 2027. Each row carries keyword IDs, target URL, business value, intent fit, impression evidence, priority, the facts the owner must confirm, media, drafter, implementer and status.

**Priority logic.** P1 means high business value and high intent fit, with facts available or a single owner answer away. The impressions column reads "No query-level data (D-02)" in every row rather than guessing.

| Status in calendar | Count |
|---|---|
| Blocked on an owner decision | 9 (W3, W9, W10, W11, W13, W15, W16, W19, W21) |
| Draft ready | 1 (W14) |
| Planned | 11 |

### 1.3 Owner-verification register

[templates/fact_verification_register.csv](templates/fact_verification_register.csv) has 18 rows. Each row puts the static catalogue value next to the runtime database value and any external evidence (with source tier), and names the decision ID that settles it. It covers:
- price, distance, grade, duration and base village;
- permits and operating status;
- transport, accommodation and season windows;
- safety copy;
- the certification and trade-registration claims.

---

## 2. Local SEO plan (Phase 5)

### 2.1 Google Business Profile audit

**Status: blocked.** There is no access (D-15), so nothing below was observed inside the profile. The checklist is for the owner to run, which takes about 20 minutes. Claude will not change the profile.

| # | Check in GBP | What "good" looks like | Record |
|---|---|---|---|
| 1 | Verification status | Verified | Yes / No |
| 2 | Business name | "Anthariksha Trekkers" exactly, with no keywords added | as shown |
| 3 | Primary category | The most accurate category Google offers for a guided-trek organiser (look at "Tour operator" / "Tour agency"-type options in the list). Do not choose categories for services not offered | category |
| 4 | Address mode | Service-area business (address hidden) unless customers visit an office. Never a virtual office | mode |
| 5 | Service areas | Bengaluru (base). Add more only where customers actually come from | list |
| 6 | Phone | +91 99027 04361 | as shown |
| 7 | Website | `https://antharikshatrekkers.com/?utm_source=google&utm_medium=organic&utm_campaign=gbp` | as shown |
| 8 | Hours | The hours when someone answers the phone or WhatsApp; leave blank rather than guess | hours |
| 9 | Services | Only trips listed on `/experiences` | list |
| 10 | Description | Draft in §2.3; ≤750 characters | — |
| 11 | Photos | Real trip photos (with consent), logo, cover. No stock | count |
| 12 | Reviews | Count, average, and how many have replies | numbers + date |
| 13 | Q&A | Remove or answer outdated questions | count |

### 2.2 NAP consistency

| Field | Canonical value | Where it differs (verified 22–25 Dec) | Action |
|---|---|---|---|
| Name | Anthariksha Trekkers | Consistent | — |
| Phone | +91 99027 04361 | JSON-LD writes `+91-9902704361` (same number, different format). **Gokarna campaign copy uses 9187876375** | Confirm D-07. Then make one format everywhere (E-item for Antigravity) |
| Address | Bengaluru, Karnataka (locality only) | Legal address `[PENDING]` in the compliance config | Owner supplies or keeps locality-only. **Never invent** |
| Email | none published | `[PENDING]` | Owner provides an official mailbox |
| Website | https://antharikshatrekkers.com | `.in` does not resolve (D-08) | — |

### 2.3 Draft GBP description (awaiting owner approval, 518 characters)

> Anthariksha Trekkers organises guided weekend treks from Bengaluru to the Western Ghats of Karnataka, including Kudremukh, Netravati, Kumara Parvatha and the Gokarna coastal trail. Small groups travel with a trek lead who briefs every batch on the route, turnaround time, water and waste. Fares are listed on our website with and without transport from Bengaluru. Where the Forest Department requires an online permit, we tell you how it is handled before you pay. Book or ask a question on our website or on WhatsApp.

The sentence about trek leads and briefings must not be published until the owner confirms the briefing practice. Do not add "certified" unless D-24 names the certification.

### 2.4 Review acquisition and response

- **Acquisition (doc 06 §4, unchanged).** Ask every participant after every trip, with the same neutral message, the GBP link and the `/review` link. Do not offer incentives, select only happy customers, or have staff write reviews. Owner adoption: D-23.
- **Response templates.** Personalise each one. Never reveal booking or personal data.

| Situation | Template |
|---|---|
| Positive | "Thank you, [first name]. We're glad the [trek] weekend went well, and thanks for mentioning [specific point they raised]. Hope to see you on another trail." |
| Positive, short (no detail) | "Thank you for trekking with us, [first name], and for taking the time to review." |
| Mixed | "Thank you, [first name]. Glad you enjoyed [positive point]. You're right about [issue]; we have [specific change, only if true]. If you're happy to share more, please message us on WhatsApp at +91 99027 04361." |
| Negative (service) | "[First name], we're sorry the trip fell short on [issue]. We'd like to understand what happened. Please message us on WhatsApp at +91 99027 04361 so we can look at your booking privately." |
| Safety concern | "[First name], thank you for raising this. Safety on the trail is our first responsibility and we are reviewing what happened with the trek lead. Please contact us at +91 99027 04361 so we can follow up directly." Then escalate to the owner the same day; do not argue facts in public |
| Not a customer / wrong business | "We couldn't find a booking matching this review. If you trekked with us, please message +91 99027 04361 so we can help." Flag through Google's process only if it breaks Google's policies |

### 2.5 Local citations

These are real platforms only, tracked in [templates/backlink_prospects.csv](templates/backlink_prospects.csv) (BL-03 to BL-07: GBP, Bing Places, Apple Business Connect, Justdial, Tripadvisor). For each one, record the platform, the URL, the NAP exactly as listed, and the date checked. Do not create a listing with an address that has not been confirmed.

### 2.6 Local keywords and pages

- Local intent is "from Bangalore / Bengaluru" plus the destination. It is mapped in [50](50_KEYWORD_STRATEGY_AND_URL_MAP.md) §2.
- No new location pages are justified.
- Pickup points should appear on each trek page (real locations only), as in doc 06 §6.

---

## 3. AI search optimisation (Phase 6)

Doc 37 (trust audit and eligibility) and doc 45 (Antigravity's intent architecture) already cover the method. This section records the **25 Dec state** and the gaps that remain. Eligibility does not guarantee that Google AI features or any other AI system will show or cite the site.

| Area | State (evidence) | Gap | Owner / ID |
|---|---|---|---|
| Crawl accessibility | All 217 pages prerendered with full HTML; robots allows search crawlers (TS-17) | Live site not yet on the release (TS-20) | C-2, D-28 |
| Structured information | TravelAgency, WebSite, BreadcrumbList, TouristTrip and TouristDestination present; no fake ratings | `sameAs` incomplete; no `logo` / `alternateName` decision | D-19 |
| Entity consistency | Name consistent; phone format varies; one conflicting phone on the Gokarna campaign | Unify | D-07 |
| Factual consistency | 18 open conflicts between static and database values | AI answers may repeat whichever value they saw | D-04, D-05, D-29, D-31 |
| Destination expertise | Guides of about 545 words with rules sections | No first-hand GPS data or named trek-lead authorship on guides | D-29, W14 fields |
| Author / organisation info | Team listed on `/about` | No bylines or "reviewed by" lines on guides | Owner names + consent |
| FAQ content | `/faq` has 157 words | Expand (W20) with short, self-contained answers | D-22 |
| Trust signals | "Certified trek leads" claim not substantiated; trade registration status unknown | Name the certification or soften; confirm registration | D-24, D-32 |
| Source attribution | Wikimedia photos credited | Cite the Forest Department / portal by name and date in rules sections | Content drafts |

**Writing pattern for AI-friendly pages (applies to all W-pieces).**
- Open with a one-sentence answer.
- Give a facts table: grade, distance, duration, season, permit, fare.
- Add a dated "rules as of [date] — source" line.
- Then give the detail.

This helps human readers as much as machines, and it introduces no hidden text, no schema for content that is not visible, and no keyword stuffing.

---

## 4. Off-page and backlink strategy (Phase 7)

**Baseline.** Unknown. No Search Console Links export was supplied, and no backlink counts were invented. Ask for the Links report export together with D-02.

**Principles.** Every link comes from a real relationship: a listing the business qualifies for, a partner it actually works with, or content worth citing. There are no paid links, no private blog networks and no link exchanges. Every outreach message needs owner approval.

| Track | Prospects in [backlink_prospects.csv](templates/backlink_prospects.csv) | Prerequisite |
|---|---|---|
| Government and tourism | BL-01 Karnataka Tourism trade section; BL-02 Ministry of Tourism adventure-tour-operator recognition | D-32 (registration status); recognition needs at least 1 year of operation, per the published guidelines |
| Business listings | BL-03 to BL-07 | D-15, confirmed NAP |
| Trail and travel platforms | BL-08 Wikiloc (own GPS tracks), BL-09 Tripoto (trip write-ups) | D-29 GPS tracks; real photos |
| Event marketplaces | BL-10 (commission), BL-11 Meetup / Luma | D-33 (commission accepted?) |
| Editorial | BL-12 Deccan Herald, BL-13 Outlook Traveller, BL-14 Karnataka.com | A genuinely useful asset first, such as W2 (permits explained) or W6 (season closures) |
| Community | BL-15 Team-BHP thread (participate as the business, disclosed; no link-dropping) | Owner account |
| Partners | BL-16 homestays and transport; BL-17 college and corporate groups | D-37, D-36 |
| Own profiles | BL-18 LinkedIn page | D-19 |

The `follow_up_date` column is blank on purpose. It is filled in only when the owner approves and sends a first contact.

**Assets worth linking to** (from the content calendar):
- W2 permits explained;
- W6 season and fire closures;
- W14 genuine-operator checklist;
- W18 responsible trekking.

These are the pieces press and community sites cite. Trek sales pages are not.

# 66 · SEO Execution and Content Authority Plan

**Prepared:** 25 Dec 2026, Claude. Plan only. Nothing published.
**Builds on:**
- doc 49 audit and [technical_seo_issues.csv](templates/technical_seo_issues.csv) (TS-01..30);
- doc 50 keywords and [keyword_workbook.csv](templates/keyword_workbook.csv) (KW-01..14);
- doc 51 content / local / AI search / off-page;
- [content_calendar_90d.csv](templates/content_calendar_90d.csv) (W1–W21).

This doc turns those into one **execution order** and full **article briefs**. It does not restate the audit.

**Baseline (DOC 21, 44):**
- Search Console: 34 clicks and 123 impressions over 13–18 Dec 2026.
- Coverage: 65 indexed, 193 not indexed.
- No ranking data is claimed.

**Rule.** No doorway pages, no "trek from <every city>" pages, no fake location pages, no keyword stuffing. One page per real trek, one hub per real intent.

## 1. SEO execution backlog (priority order)

| # | ID | Action | Status (25 Dec) | Owner / dependency | Done when |
|---|---|---|---|---|---|
| 1 | TS-20 | Release the SEO 42 build to production (fixes TS-01 indexable unknown slugs on live) | BLOCKED: C-2 Vercel scoping, H-1 | Owner approval → Antigravity | Live HEAD contains the SEO 42 patch; `test_seo_42` passes on live URLs |
| 2 | TS-07 | Skandagiri: show the suspension notice, take Book Now off affected dates | OWNER APPROVAL REQUIRED (D-03) | Owner → Antigravity | Page shows status; no bookable dates in the suspension |
| 3 | TS-06 | Reconcile static vs database facts (Kyatanamakki, Manali, fares) | OWNER APPROVAL REQUIRED (D-04, D-05, D-31) | Owner facts → Antigravity | Static = database on every listed field (test) |
| 4 | TS-03 | Classify the 94 / 193 not-indexed URLs from a fresh Coverage export | BLOCKED (D-02 export) | Owner export → Claude | Every URL has a reason and an action in doc 35 |
| 5 | TS-02 | DB-only treks (Gadaikallu, Bandaje–Ballalarayana Durga): prerender or keep noindex | OWNER APPROVAL REQUIRED (D-27, D-35) | Owner | One canonical page each, or deliberately excluded |
| 6 | TS-27 / TS-26 | Sticky booking CTA visible at ≤1440×900 | PROPOSED | Antigravity | Playwright: CTA in viewport on 15 sampled trek pages |
| 7 | TS-08 | Homepage H1 descriptive ("Weekend treks from Bengaluru in the Western Ghats" or owner wording) | OWNER APPROVAL REQUIRED (D-06) | Owner → Antigravity | Rendered H1 matches the approved text |
| 8 | TS-09 / TS-10 | Static internal links to weak pages; replace `?place=` links with clean paths | PROPOSED | Antigravity | ≥ 2 static inbound links per indexable trek page |
| 9 | TS-05 / TS-14 | Real `og:image` per page (not Drive view URLs); add `og:site_name` and `og:locale` | OWNER APPROVAL REQUIRED (D-20 photos) | Owner photos → Antigravity | Facebook debugger and LinkedIn inspector show the image |
| 10 | TS-15 | `sameAs`: add verified profiles only; remove `?viewAsMember=true` | OWNER APPROVAL REQUIRED (D-19) | Owner | JSON-LD validates; every URL resolves |
| 11 | TS-21 | `test_seo_42` in CI | PARTIALLY COMPLETE: wired in `scripts/quality_gate.mjs`, run by `ci.yml`, but both files uncommitted (CODE, 25 Dec) | Antigravity | Committed and green on CI |
| 12 | TS-30 | Bing Webmaster Tools verification (feeds Copilot / ChatGPT search) | OWNER APPROVAL REQUIRED (D-26) | Owner | Verified; sitemap submitted |
| 13 | TS-22 | Core Web Vitals field data; media weight | PROPOSED | Antigravity | PageSpeed / CrUX baseline recorded |
| 14 | TS-19 / TS-28 | `.in` domain; hreflang (optional) | OWNER APPROVAL REQUIRED (D-08, D-34) | Owner | — |
| 15 | GBP | Google Business Profile: verify, categories, the 518-character description (doc 51), photos | OWNER APPROVAL REQUIRED (D-19) | Owner | Profile verified; NAP matches the site |

**Off-page.** Work through [backlink_prospects.csv](templates/backlink_prospects.csv) (BL-01..18) in its order: government and tourism listings, homestays, partners, local media. No paid links, no PBNs, no link exchanges.

## 2. Content authority plan: article briefs

These are the **12 unblocked** calendar items. The 9 blocked items (W3, W9, W10, W11, W13, W15, W16, W19, W21) wait for their decision (§3).

**Every article:**
- needs an author or reviewer line (real person and role, D-24 wording);
- needs a "Last checked" date;
- cites the Forest Department / Aranya Vihaara for any rule;
- leaves `[OWNER]` facts unpublished until confirmed.

### W1 · Weekend treks from Bengaluru (hub copy on `/experiences`)
- **Intent / audience:** commercial-informational; Bengaluru working professionals and students choosing a weekend trek.
- **Keywords:** KW-11 *weekend treks from bangalore*; *treks near bangalore for weekend*; *2 day trek from bangalore*.
- **Title (≤ 60):** Weekend Treks from Bengaluru | Anthariksha Trekkers
- **Outline:** how to choose (distance, difficulty, permit) → comparison table (trek, drive time, days, difficulty, permit needed, from-fare, all from the database) → what's included → how booking works → FAQ.
- **Internal links:** every live trek page; `/guides/karnataka-trek-permits` (W2); `/faq`.
- **CTA:** "See dates" per row (opens the trek); "Ask about this trek" (CRO-01).
- **Facts to verify:** drive times; difficulty; which treks run Jan–Mar; fares (D-31).

### W14 · How to check a trekking operator is genuine
- **Intent / audience:** informational trust; first-time trekkers and parents.
- **Keywords:** *genuine trekking company bangalore*; *trek booking scam*; *aranya vihaara fake agents*.
- **Title:** How to Check a Trekking Operator Is Genuine (Karnataka)
- **Outline:** draft ready in [drafts/how-to-check-a-trekking-operator-is-genuine.md](drafts/how-to-check-a-trekking-operator-is-genuine.md). Add the official warning against unauthorised slot sellers (doc 65 §3).
- **Internal links:** `/about`, legal pages, `/guides/karnataka-trek-permits`.
- **CTA:** "Ask us anything on WhatsApp".
- **Facts to verify:** `[OWNER]` registration, insurance, lead training (D-24, D-29).

### W2 · Karnataka trek permits explained
- **Intent / audience:** informational; anyone planning Netravati, Kudremukh, Kumara Parvatha or Kurinjal.
- **Keywords:** KW-09, KW-10; *aranya vihaara booking*; *netravati trek permit*; *kumara parvatha online booking*.
- **Title:** Karnataka Trek Permits: How Aranya Vihaara Booking Works
- **Outline:**
  - what the portal is (official link);
  - which treks need it;
  - booking window and ID rules (dated, cited);
  - group size per booking;
  - what happens if a slot is not secured (our policy, CRO-05);
  - closures and seasons (link W6).
- **Internal links:** affected trek pages, W6, W14.
- **CTA:** "Check dates for <trek>".
- **Facts to verify:** every rule against the portal on the publishing date; our "no slot" refund rule (D-F2).

### W17 · Trek preparation guide: fitness, packing, first-aid basics
- **Intent / audience:** informational; beginners.
- **Keywords:** *how to prepare for a trek*; *trekking packing list india*; *first trek tips*.
- **Title:** How to Prepare for Your First Western Ghats Trek
- **Outline:** fitness timeline (4 weeks) → packing list (monsoon vs dry) → footwear → food and water → leeches and weather → basic first aid (refer to a doctor for conditions) → what we provide.
- **Internal links:** W4, trek pages, `/faq`.
- **CTA:** "Find a beginner trek".
- **Facts to verify:** inclusions (D-12); first-aid content reviewed by a qualified person (D-24). No medical claims.

### W4 · Beginner treks near Bengaluru (one hub)
- **Intent / audience:** commercial-informational; beginners.
- **Keywords:** *beginner treks near bangalore*; *easy treks near bangalore*.
- **Title:** Beginner-Friendly Treks Near Bengaluru
- **Outline:** what "beginner" means here (distance, ascent, hours) → 5–7 treks from the catalogue rated Easy in the **database** → who should not choose them → preparation (W17).
- **Internal links:** those trek pages, W17, W1.
- **CTA:** "See dates".
- **Facts to verify:** difficulty ratings (TS-06); Skandagiri status (D-03).

### W20 · FAQ expansion (currently 157 words)
- **Intent / audience:** pre-booking questions.
- **Keywords:** KW-13; question queries.
- **Title:** Trekking FAQ | Anthariksha Trekkers
- **Outline:** 15–20 Q&As in five groups: booking and payment, cancellation (link to the policy once D-F2 is set), permits, transport options, safety and age. `FAQPage` markup only for questions visibly on the page.
- **Internal links:** policy pages, W2, W17.
- **CTA:** WhatsApp.
- **Facts to verify:** D-F2, D-F6, D-12, D-O3.

### W18 · Responsible trekking in Karnataka
- **Intent / audience:** informational and brand values.
- **Keywords:** *leave no trace india*; *plastic ban trekking karnataka*.
- **Title:** Responsible Trekking in Karnataka: Rules and Habits
- **Outline:** Forest Department rules (plastic, ID, guides; cite) → Leave No Trace adapted → wildlife → fire season → what we do on our treks (only verified practices).
- **Internal links:** W2, W6.
- **CTA:** "Trek with us".
- **Facts to verify:** our own practices (D-29). **No promotion of cliff jumping or unsafe swimming.**

### W5 · Chikkamagaluru district guide update
- **Intent / audience:** informational destination.
- **Keywords:** KW-01, KW-03; *treks in chikmagalur*.
- **Title:** Treks in Chikkamagaluru: Kudremukh to Kyatanamakki
- **Outline:** region overview → treks list (database) → best months (cited) → stays (only the homestays we use, D-29) → getting there.
- **Internal links:** each Chikkamagaluru trek; W2.
- **CTA:** "See dates".
- **Facts to verify:** Kyatanamakki facts (D-04).

### W6 · Trekking seasons and fire closures in Karnataka
- **Intent / audience:** informational, time-sensitive.
- **Keywords:** KW-12 adjacent; *karnataka trekking closed*; *fire season trek ban*.
- **Title:** When Are Karnataka Treks Open? Seasons and Closures
- **Outline:** general pattern (monsoon, fire season) → known annual closures with source and date (for example Kumara Parvatha closed 1 Mar – 30 Sep per press reports) → "always check the portal" → how we handle closures.
- **Internal links:** W2, affected treks.
- **CTA:** "Check open dates".
- **Facts to verify:** every closure date against the official notice. Re-check monthly.

### W7 · Mullayanagiri update
- **Intent / audience:** commercial.
- **Keywords:** *mullayanagiri trek*.
- **Title:** Mullayanagiri Trek from Bengaluru | Anthariksha Trekkers
- **Outline:** route, difficulty, best months, permit or entry rules (cite), itinerary, inclusions, FAQ.
- **Internal links:** W5, Baba Budangiri, Deviramma Betta.
- **CTA:** "Request booking".
- **Facts to verify:** entry or vehicle rules; fares.

### W8 · Western Ghats trekking in Karnataka (pillar)
- **Intent / audience:** informational pillar.
- **Keywords:** KW-10 *trekking in karnataka*.
- **Title:** Trekking in Karnataka's Western Ghats: A Practical Guide
- **Outline:** regions (Chikkamagaluru, Kodagu, Dakshina Kannada, Uttara Kannada, Shivamogga) → trek types → permits (W2) → seasons (W6) → preparation (W17) → responsible trekking (W18).
- **Internal links:** hub to all guides and `/destinations/in-ka`.
- **CTA:** "Weekend treks" (W1).
- **Facts to verify:** region lists; avoid unverified superlatives ("highest", "best").

### W12 · Kudremukh deep update with a rules section
- **Intent / audience:** commercial, top keyword.
- **Keywords:** KW-01 *kudremukh trek from bangalore*; *kudremukh trek package*; *kudremukh trek difficulty*.
- **Title:** Kudremukh Trek from Bengaluru: Itinerary, Permit and Fare
- **Outline:**
  - overview;
  - day plan (existing itinerary);
  - distance and difficulty (one verified figure; competitor listings quote 18–22 km, doc 70);
  - permit and guide rules (cited);
  - inclusions and exclusions;
  - fare and what it covers;
  - cancellation (D-F2);
  - FAQ.
- **Internal links:** W2, W5, Netravati.
- **CTA:** "Request booking".
- **Facts to verify:** distance, homestay, permit inclusion (D-05).

## 3. Blocked content (waiting on decisions)

| Item | Blocked by |
|---|---|
| W3, W10 Gokarna | D-07, D-13 |
| W9 Kyatanamakki | D-04 |
| W11 Group / corporate | D-36 |
| W13 Kumara Parvatha | D-10 |
| W15 Gadaikallu | D-27 |
| W16 Bandaje / Ballalarayana Durga | D-35 |
| W19 Kudremukh vs Netravati | D-05 |
| W21 Monsoon guide | D-21 |

## 4. AI search and answer engines

Docs 37, 45 and 51 already cover this:
- answer-first paragraphs;
- visible FAQs;
- consistent NAP;
- Bing verification (TS-30);
- `llms.txt` not relied on.

**No promise** of inclusion in AI Overviews, ChatGPT or Perplexity answers is made.

# 22: Destination keyword and competitor map

**Date:** 23 December 2026

**Builds on:** `04_KEYWORD_RESEARCH.md` (URL policy: keep `/experiences/<slug>`, new guides at `/guides/<slug>`) and `09_COMPETITOR_ANALYSIS.md`. This document adds the per-destination map and fresh competitor evidence. It does not repeat those documents.

## 0. Evidence labels used

| Label | Meaning |
|---|---|
| **Verified** | Checked by Claude on 23 Dec 2026 (live site, sitemap, source code, or a cited web page) |
| **Web result** | Appeared in a standard web search run on 23 Dec 2026. Search order is not a Google ranking and varies by user and location, so **no ranking is claimed** |
| **Estimate** | Claude's judgement of intent or priority. No search-volume tool was used |
| **Not measured** | Search volume, difficulty, CPC and our own positions. They come from Keyword Planner (doc 26 §2) and Search Console (doc 21 §4) |

**No search volumes, rankings or traffic figures appear in this document, because none were measured.** Priority is set by business fit, the strength of our page, and seasonality.

## 1. Our assets per destination (verified, live sitemap and catalogue)

| Trek (catalogue `id`) | Trek page | Explorer guide | Catalogue season / grade |
|---|---|---|---|
| Kudremukh | `/experiences/kudremukh` | `/destinations/dst-kudremukh` | Sept–Feb / Moderate |
| Netravati | `/experiences/netravati` | `/destinations/dst-netravati` | Aug–Feb / Difficult |
| Kyatanamakki | `/experiences/kyatanamakki` | `/destinations/dst-kyatanamakki` | Sept–Feb / Easy |
| Kumara Parvatha | `/experiences/kumara-parvatha` | **none** | Oct–Feb / Tough |
| Mullayanagiri | `/experiences/mullayanagiri` | `/destinations/dst-mullayanagiri` | Sept–Mar / Easy-Moderate |
| Gokarna | `/experiences/gokarna` | `/destinations/dst-gokarna` | Oct–Mar / Easy |
| Kodachadri, Tadiandamol, Skandagiri, Kunti Betta, Ettina Bhuja, Narasimha Parvatha, Bandaje, Kurinjal, Ballalarayana Durga, Gangadikal, Valikunja, Seethabumi, Baba Budangiri, Kemmangundi Z-Point, Deviramma Betta, Chikmagalur Backpacking, Coorg, Wayanad, Manali | `/experiences/<id>` | Only district-level (`ka-chikkamagaluru`, `ka-shivamogga`, `ka-kodagu`, `ka-dakshina-kannada`, `ka-uttara-kannada`) | See catalogue |

The catalogue season windows are **not yet checked against official closures**. The Kudremukh Wildlife Division closed trails for fire season from mid-January in 2026 (doc 23, C-07). Season text must come from the claim register, not from the catalogue.

## 2. Intent clusters (the same pattern for every trek)

| Cluster | Example query pattern (illustrative; volumes not measured) | Intent | Best page | Status |
|---|---|---|---|---|
| A. Package | "<trek> trek from bangalore", "<trek> trek package" | Commercial / transactional | `/experiences/<id>` | Exists |
| B. Plan / info | "<trek> trek distance", "difficulty", "best time" | Informational, near purchase | Trek page FAQ, then a `/guides/<id>` guide | Partly (thin static text, doc 21) |
| C. Rules | "<trek> trek booking", "permit", "aranya vihaara", "open now" | Informational, time-sensitive | Guide section "How booking works", **with the official link and a last-checked date** | Missing |
| D. Logistics | "how to reach <trek> from bangalore", "<trek> base village stay" | Informational | Guide | Missing |
| E. Comparison | "kudremukh vs netravati", "best treks near chikmagalur" | Research | Comparison guide (1 page, not one per pair) | Missing |
| F. Brand | "anthariksha trekkers", "anthariksha trekkers reviews" | Navigational | `/`, GBP | Exists; reviews depend on GBP (doc 24 §6) |
| G. Local | "trekking group bangalore", "weekend treks from bangalore" | Commercial | `/experiences`, home page, GBP | Exists; H1 decision pending (doc 19 P1) |

## 3. Priority destinations

| Trek | Primary target (cluster A) | Secondary (B–D) | Content gap on our site | Differentiation we can honestly claim | Priority (estimate) |
|---|---|---|---|---|---|
| **Kudremukh** | Kudremukh trek from Bangalore | Distance and difficulty, best time, booking rules, Mullodi homestay | No rules section; no dated facts; static page ~250 words | Homestay night, not rough camping (catalogue). Weekend format. Dated rule notes, once verified | 1 |
| **Netravati** | Netravati peak trek from Bangalore | Booking cap, ID rules, Netravati vs Kudremukh | Rules (daily cap, ID requirement); comparison | Pairing with exploration day (catalogue). Terms form before departure (catalogue) | 1 |
| **Kumara Parvatha** | Kumara Parvatha trek from Bangalore | Day-trek rules (overnight ban), routes, fitness | **No explorer guide. Catalogue itinerary possibly conflicts with the 2026 overnight-stay ban (doc 23, C-03)** | Only after the itinerary is corrected: honest "one-day rule" preparation content | 1, but **fix the claim first** |
| **Kyatanamakki** | Kyatanamakki trek | How to reach Kalasa, Kalasa itinerary | Little content anywhere. Only one operator page appeared in web results (NammaTrip) | Easy-grade, first-trek angle (catalogue "Easy"). Low competition, an estimate based on the few results | 2 (low-competition opportunity) |
| Mullayanagiri, Baba Budangiri, Deviramma Betta, Kemmangundi | <trek> trek from Bangalore | "Chikmagalur treks for beginners" (one hub) | Hub page links exist on `ka-chikkamagaluru`; depth is thin | Single-day formats from Bengaluru | 3 |
| Gangadikal, Valikunja, Seethabumi, Kurinjal | <trek> trek | "Kudremukh national park permit treks" (one hub) | Permit claims unverified (doc 23) | Only after verification | 3 (blocked by claims) |
| Gokarna | Gokarna beach trek | New Year campaign (seasonal) | Campaign page exists | — | Seasonal |
| Skandagiri, Kunti Betta | <trek> night trek from Bangalore | Sunrise timing, safety | Night-trek rules are unverified (doc 23) | — | 3 (blocked by claims) |

**Rule:** no new page per keyword variant. One trek page plus at most one guide per destination, and hubs instead of near-duplicate pages. This is the Master Programme's "no thin pages" rule.

## 4. Competitors seen in web results (23 Dec 2026)

**Source:** 8 standard web searches covering the four priority treks, generic "weekend treks from Bangalore" queries, and the official rules. Labelled **Web result**. Prices and claims below are what the listing snippets showed. They are not verified and must not be copied.

| Competitor / type | Seen for | Strengths observed | Weakness / opening observed |
|---|---|---|---|
| Thrillophilia (marketplace) | Kudremukh, Netravati, Kumara Parvatha, "weekend treks" list | Broad coverage, list pages ("20 weekend treks from Bangalore"), reviews UI | Generic itineraries; facts differ between listings (e.g. Kudremukh "18 km" vs "22 km") |
| BanBanjara, NammaTrip, Tripoto, Tripbae, HighApe, Townscript, Meetup, District, Playo (listing platforms) | All four | Volume of departure listings; event aggregators reach Bangalore audiences | Inconsistent pricing and inclusions across pages; little original guidance |
| Muddie Trails, Bikat Adventures, Adventure Nation, Backpackers United, BMC Adventures, Universal Adventures, Logout.world, Trekup India, Jalaparva (operators) | Kudremukh, Netravati, Kumara Parvatha | Own itineraries, pickup points, some DIY guides (Bikat, Trekup, Backpackers United "how to book Aranya Vihaara") | Peak heights, distances and grades conflict between operators (e.g. Netravati "1,520 m" vs "1,250 m") |
| Indiahikes (content brand) | Kudremukh, Kunti Betta documentation, permit-process article | Deep, trusted documentation | Not a Bangalore weekend operator for these routes, as far as the results show |
| Karnataka Tourism (official) | Kumara Parvatha, Skandagiri | Official authority | Not a booking or itinerary competitor |
| News sites (Deccan Herald, Udayavani, Asianet, Outlook Traveller, NewsKarnataka) | Rules queries | Fresh rule changes | Fragmented; no single current summary |

### Gaps we can fill without copying anyone

1. **Rule clarity with dates.** Results contradict each other: 50 vs 150 vs 300 trekkers a day, refund rules, overnight stays. A page section that says "As of <date>, the official portal shows…", with the link and a recheck date, is a real differentiator. It must be fed only by the claim register (doc 23).
2. **Consistent facts.** One authoritative figure per trek for distance, elevation gain and grade, measured or sourced. **Owner input needed:** the GPS tracks from our own treks.
3. **Kumara Parvatha day-trek preparation** under the overnight ban: fitness, start time, water. Needs owner-verified operating practice.
4. **Kyatanamakki and Kalasa-area content:** few results, so low competition. This is an estimate from the small number of results, not a measured difficulty score.
5. **Authentic proof.** Our own photos, leader names and batch stories (with consent). Marketplaces cannot copy them.

### Local SEO opportunities

- GBP category, services and products listing the real treks (doc 24 §6).
- "Trekking group Bangalore" intent: GBP plus home page plus the H1 decision (doc 19).
- Pickup-point content, if the owner confirms the fixed pickup points (owner input needed).
- Citations only on legitimate directories with consistent name, address and phone (NAP). **Blocked by the phone mismatch** (doc 24 §6.2).

## 5. Measurement to replace the estimates

| Step | Tool | When |
|---|---|---|
| Our real queries and positions per trek page | Search Console Performance, filtered by page (doc 21 §4) | After the export |
| Search volume and seasonality per cluster A query | Google Ads Keyword Planner (free with an Ads account; no spend needed) | When the owner opens the account (doc 26) |
| Competitor overlap | Manual: incognito search from Bengaluru, recorded monthly with date and device. Recorded as "observed", never as "ranking" | Monthly |

The table in §3 is re-prioritised once real data exists.

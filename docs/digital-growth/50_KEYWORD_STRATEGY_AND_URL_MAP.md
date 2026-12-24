# 50 · Keyword Strategy, Keyword-to-URL Map and Cannibalisation

**Programme:** Phase 2 (deliverables 2 and 3)
**Prepared:** 25 Dec 2026, by Claude
**Builds on:** doc 04 §3 (the trek-vs-guide rule), doc 22 (intent clusters and competitors) and doc 36 (keyword map, 24 Dec). This doc adds the 14 programme topics, the per-keyword workbook and the cannibalisation cases found in the 25 Dec render crawl.

> **Search volume and difficulty: no data.** No Search Console query export (D-02) and no Keyword Planner access were available. The workbook says so in every row rather than estimating. Prioritisation below uses business value, intent fit and observed competition, which is qualitative and taken from public web results on 22–25 Dec 2026. Nothing here promises a ranking.

## 1. Keyword workbook

Full detail is in [templates/keyword_workbook.csv](templates/keyword_workbook.csv), 14 rows × 16 columns. Each row covers:
- intent;
- primary, secondary and long-tail keywords;
- geography;
- competition observed;
- volume evidence;
- target and supporting URL;
- cannibalisation risk;
- content requirements;
- conversion objective;
- fact dependencies;
- status.

## 2. Keyword-to-URL map

Each keyword cluster has exactly one owner URL. A supporting URL may answer a narrower sub-intent and must link to the owner.

| ID | Topic | Primary keyword | Owner URL | Supporting URL | Conversion | Status |
|---|---|---|---|---|---|---|
| KW-01 | Kudremukh | kudremukh trek from bangalore | `/experiences/kudremukh` | `/destinations/dst-kudremukh` | Booking | Live |
| KW-02 | Netravati | netravati peak trek from bangalore | `/experiences/netravati` | `/destinations/dst-netravati` | Booking | Live; base village conflict (D-05) |
| KW-03 | Kyatanamakki | kyatanamakki trek | `/experiences/kyatanamakki` | `/destinations/dst-kyatanamakki` | Booking | Live; duration/grade/fare conflict (D-04, D-31) |
| KW-04 | Gadaikallu | gadaikallu trek | `/experiences/gadaikallu` (database only, not in sitemap) | — | Enquiry | Blocked (D-27) |
| KW-05 | Bandaje + Ballalarayana Durga | bandaje ballalarayana durga trek | **To be chosen (D-35)** | — | Booking | Blocked (D-35) |
| KW-06 | Gokarna beach trek | gokarna beach trek from bangalore | `/experiences/gokarna` | `/destinations/dst-gokarna` | Booking | Live |
| KW-07 | Gokarna New Year | gokarna new year trip from bangalore | `/new-year-gokarna-2027` | `/experiences/gokarna` | Booking | Live (seasonal) |
| KW-08 | Skandagiri | skandagiri trek | `/experiences/skandagiri` | — | Booking only for permitted dates | Status conflict (D-03) |
| KW-09 | Kumara Parvatha | kumara parvatha trek | `/experiences/kumara-parvatha` | `/destinations/ka-dakshina-kannada` | Booking | Rules copy blocked (D-10) |
| KW-10 | Karnataka trekking | trekking in karnataka | `/destinations/in-ka` | `/experiences` | Browse → trek | Live |
| KW-11 | Weekend treks | weekend treks from bangalore | `/experiences` | `/packages` | Browse → booking | Live |
| KW-12 | Monsoon treks | monsoon treks in karnataka | Planned guide (W21) | `/destinations/in-ka` | Notify-me lead | Blocked (D-21) |
| KW-13 | Packages | trekking packages from bangalore | `/packages` | `/pricing` | Booking | Live |
| KW-14 | Corporate / group | corporate trekking bangalore | `/packages` (section). A new page only if the offer is real | `/contact` | Group enquiry | Blocked (D-36) |

Brand and trust queries ("anthariksha trekkers", "anthariksha trekkers reviews", "is anthariksha trekkers genuine") belong to `/`, `/about` and the planned genuine-operator guide (W14). This follows doc 36 §2.

## 3. Cannibalisation analysis

| # | Overlap | Evidence (25 Dec render crawl) | Risk | Rule / fix | Decision |
|---|---|---|---|---|---|
| C-1 | **Bandaje / Ballalarayana Durga across 3 URLs**: `/experiences/bandaje` and `/experiences/ballalarayana-durga` (static, in the sitemap, 24 km Difficult ₹4,100 and 22 km Moderate ₹4,299) and `/experiences/bandaje-ballalarayana-durga` (database only, 22–24 km, Opening Soon) | Combined route is sold and documented by Karnataka Tourism, Indiahikes, Thrillophilia and BMC | High | **Option A:** one combined canonical page, with the other two redirected (301) to it. **Option B:** two distinct routes, each saying how it differs and linking to the other, with the database-only combined record removed. Either way, do not leave three | D-35 |
| C-2 | **Gadaikallu vs Gangadikal**: different places (Jamalabad Fort near Belthangady vs a Kudremukh National Park peak) with similar names | `/experiences/gangadikal` is static; Gadaikallu is database only | High (name confusion; wrong-intent visits) | First paragraph of each page says what it is *not*, with a link to the other. Use "Jamalabad Fort" in the Gadaikallu title | D-27 |
| C-3 | Trek page vs destination guide (Kudremukh, Netravati, Kyatanamakki, Gokarna) | Titles already differ: "…Itinerary & Price" vs "…Guide: Route & Best Season" | Medium, controlled | Price, itinerary and booking stay on `/experiences/*`. Permits, season and grade go on `/destinations/dst-*`. Each links to the other once (doc 04 §3) | — (rule holds) |
| C-4 | `/experiences` vs `/packages` vs `/pricing` | Titles: "All Treks & Trips from Bangalore" / "Trek Packages & Private Group Trips" / "Trek Prices & Inclusions" | Medium | `/experiences` owns the catalogue intent, `/packages` owns group and private formats, and `/pricing` is the fares table only. No keyword-swapping in titles | — |
| C-5 | `/experiences/gokarna` vs `/new-year-gokarna-2027` | NY27 page has ≤1 inbound internal link (TS-09) | Low | NY27 owns "gokarna new year" only. After 1 Jan 2027, keep the page with a "next season" note and link it to the evergreen page, or redirect (301) it to `/experiences/gokarna` | Owner after the event |
| C-6 | Out-of-state guide pages (161) vs Karnataka focus | Not competing for Karnataka queries | Low | Scope decision only | D-09 |

## 4. Copy briefs for priority pages

These are briefs only. Rewritten copy waits for the facts listed against each, so that nothing unverified is published.

| Page | What the page must answer in its first 100 words | Facts the owner must confirm first |
|---|---|---|
| `/experiences/kudremukh` | Where it is, the grade, 2 days from Bengaluru, that the permit comes through the Aranya Vihaara portal, the fare and what it includes | GPS distance and elevation; inclusions (D-12); homestay |
| `/experiences/netravati` | Base village, the grade, the permit, the fare | Samse or Charmadi (D-05) |
| `/experiences/kyatanamakki` | That it is near Kalasa, the jeep section, duration, the fare | D-04 (1 day / easy / 5 km or 2 days / moderate / 14 km); D-31 fare |
| `/experiences/skandagiri` | Current status first (a suspension from 1 Jan 2027 is reported) | D-03. Until then, remove "Year-round" and Book Now for affected dates (TS-07) |
| `/experiences/kumara-parvatha` | Online booking is mandatory; overnight stays are reported banned; reported 5:30 am start | D-10 itinerary; D-22 who books the permit |
| `/experiences/gokarna` | Coastal trail beach by beach, Friday night to Sunday, no swimming or cliff-jumping promotion | D-07 phone; D-13 wording; D-12 inclusions |
| `/faq` | Permits, With vs Without Transport, refunds, first trek, fitness, what to carry | D-22; refund policy wording |

## 5. Sources

- Competition and route evidence: the public pages cited in [templates/keyword_workbook.csv](templates/keyword_workbook.csv) and [templates/fact_verification_register.csv](templates/fact_verification_register.csv). These include Karnataka Tourism (karnatakatourism.org), karnataka.com, Deccan Herald, Indiahikes, Nammatrip and Thrillophilia, all accessed 22–25 Dec 2026.
- On-site evidence: [templates/onpage_register.csv](templates/onpage_register.csv), the 25 Dec render crawl.

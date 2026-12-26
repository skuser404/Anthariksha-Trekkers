# 12 — SEM and paid advertising readiness

**Prepared:** 22 December 2026 · **No campaign is to be created, and no money spent, without explicit owner approval.** No CPC, CPA or ROAS forecasts are given: none were measured, and published benchmarks would not describe this business.

## 1. Readiness assessment

| Requirement | State | Ready? |
|---|---|---|
| Conversion measurement (site) | None installed (doc 10) | **No** |
| Lead source capture | No source/UTM stored with enquiries | **No** |
| Landing-page speed (phone) | Trek/listing pages 7–8 s LCP in lab (SEO_10) | **No** |
| Landing-page content accuracy | Trek facts unverified (SEO_09) | **No** |
| Offer clarity | No price shown on trek pages | Partial |
| Seasonal availability | Kudremukh-division fire closures reported for Jan–Mar | Risk |
| Consent and CSP for ad tags | Not prepared | **No** |
| Unit economics (margin per booking, enquiry→booking rate) | Unknown | **No** |
| Brand protection need | Brand searches return unrelated "Antariksh" results | Possible early use case |

**Verdict:** not ready for paid acquisition. Earliest sensible start: after Stage 2 attribution and Sprint A/B fixes, with 4+ weeks of baseline data.

## 2. Channel evaluation

| Channel | Fit | Notes |
|---|---|---|
| Google Search Ads | Good for high-intent trek + Bengaluru queries and brand protection | Needs fast, accurate landing pages and conversion tracking |
| Performance Max | **Not now** | Needs conversion data volume and feeds; opaque placements |
| Instagram / Facebook ads (Meta) | Good for awareness and retargeting of engaged Instagram audiences | Engagement-based audiences can work without a pixel; website retargeting needs Meta Pixel under marketing consent |
| YouTube ads | Later | Requires video library (doc 07) |
| Retargeting (web) | Later | Needs consented tracking; small audiences |

## 3. Campaign structures (proposals, inactive)

For every campaign the economic gate is the same and must be filled with **owner data**:

> Maximum affordable cost per qualified lead = (average contribution margin per booking) × (enquiry-to-booking rate). Both inputs are **unknown** today.

| Campaign | Objective | Audience | Keyword / targeting | Landing page | Budget assumption | Conversion target | Measurement | Risks |
|---|---|---|---|---|---|---|---|---|
| Brand protection (Search) | Capture people searching the name | Bengaluru + 50 km | Exact/phrase: "anthariksha trekkers", variants | `/` | Small fixed test budget set by owner | Booking requests from brand | Ads conversion on `submit_booking_request` | Low volume; may be unnecessary once GBP/brand signals improve |
| Bengaluru weekend treks (Search) | Qualified enquiries | Bengaluru, 21–40 (where targeting allows) | Phrase: "weekend treks from bangalore", "trekking groups in bangalore" | `/guides/weekend-treks-from-bengaluru` | Owner-set test with stop rule | Requests ≤ max affordable CPL | Conversion + UTM + WhatsApp code | Aggregators bid on same terms; head terms costly |
| Destination treks (Search) | Bookings for confirmed-open trips | Bengaluru | "<trek> trek from bangalore" for trips confirmed running | `/experiences/<slug>` | Per-trip test | Requests per batch | Same | Closures/permit changes → pause immediately |
| Seasonal (Meta) | Fill specific batches (e.g. Gokarna) | Engaged IG audience + lookalikes (if consented data) | Interest + engagement | Campaign or trek page | Fixed per batch | Requests per batch | UTM + WhatsApp code | Creative fatigue; claims must be true |
| Group/corporate (LinkedIn or Search) | Group enquiries | HR/admin roles, Bengaluru | "corporate trek bangalore" | `/guides/group-and-corporate-treks` | Pilot only | Contact submissions | UTM | High cost per click on LinkedIn (assumption) |
| Brand awareness (Meta/YouTube) | Reach in Bengaluru | Bengaluru 18–40 | Video views | Instagram profile | Only after organic content library exists | Profile visits, follows | Platform metrics | Vanity-metric risk |

## 4. Policy and compliance notes
- Ads must not imply that Anthariksha sells forest permits or guarantees slots (reported 2026 rules on bookings via Aranya Vihaara and anti-resale) — owner/legal to confirm wording.
- No fabricated urgency, prices or reviews in ads.
- Ad tags only after the doc 10 privacy review; marketing consent required.

## 5. Go/no-go checklist
- [ ] Margin per booking and enquiry→booking rate known (owner)
- [ ] Conversion tracking live and tested (consented)
- [ ] Landing pages verified and fast enough (lab LCP improved, field data available)
- [ ] Budget, stop rules and weekly review owner named
- [ ] Owner written approval for spend

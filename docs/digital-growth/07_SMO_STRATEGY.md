# 07 — Social media optimisation strategy

**Prepared:** 22 December 2026 · Applies the `social-media-optimization` skill. Claude never posts, schedules, boosts, messages or replies; the owner publishes.

## 1. Platform discovery (what exists)

| Platform | Account | Evidence | Status | Not known |
|---|---|---|---|---|
| Instagram | `@anthariksha_trekkers` | Published site link; `index.html` `sameAs`; URL answers 200 | **Active channel (assumed primary)** | Followers, posting frequency, engagement, bio text, highlights — not inspected (login wall) |
| WhatsApp | +91 99027 04361 | Published link; booking flow hands off to WhatsApp; edge function for WhatsApp Cloud API exists | Core sales channel | Whether it is a WhatsApp Business app / API number; catalogue use |
| LinkedIn | `linkedin.com/company/anthariksha-trekkers` | Owner-supplied; in code fallback; URL answers 200 | Exists | Followers, activity; **not linked from the live site** |
| Google Business Profile | Share link on site | Published link | Exists (status unknown) | See doc 06 |
| YouTube | — | Not found in code, published links or web search | **Unknown / not found** | Owner to confirm |
| Facebook | — | Not found | **Unknown / not found** | Owner to confirm |

**Action 0 (owner):** confirm the list of official accounts and who has admin access; export 90 days of Instagram Insights and LinkedIn analytics as the baseline (doc 14).

## 2. Brand identity across platforms

| Element | Standard |
|---|---|
| Name | Anthariksha Trekkers (never abbreviated differently per platform) |
| Handle | `anthariksha_trekkers` where available; same on any new platform |
| Profile image | The round logo mark from the site (`/images/web/logo-192.png` family); same file everywhere |
| Tagline | "Born to Trek. Built to Explore." |
| Bio formula | What + where from + proof + CTA: "Guided Western Ghats treks from Bengaluru · small groups · certified nature guides where required · Book: <link>" — only claims the owner confirms |
| Link | `https://antharikshatrekkers.com/?utm_source=<platform>&utm_medium=social&utm_campaign=profile` |
| Colours/type | Site palette (forest greens, sand, ember accent) and Fraunces-style serif headings for covers and carousels |

## 3. Voice

Professional, adventurous, trustworthy, human, community-oriented, authentic. Write like a trek lead talking to a first-timer: specific, warm, practical. Avoid: generic AI phrasing ("embark on a journey"), stacked emojis, the same 30 hashtags on every post, invented urgency ("only 2 seats left") unless true at posting time.

## 4. Platform roles

| Platform | Role | Primary CTA | Cadence (start) |
|---|---|---|---|
| Instagram | Discovery, trust, community | DM / link to trek page | 3 feed posts + 4–5 stories per week |
| WhatsApp | Conversion and service | Booking questions, confirmations, reminders, feedback | Event-driven; broadcasts only to opted-in contacts |
| LinkedIn | Credibility, partners, corporate groups | Corporate/group enquiry | 1 post per week |
| Google Business Profile | Local search, reviews | Website / call | 1 post per week (batches, guides) |
| YouTube | Long-form trust and search (optional) | Trek page | Start only when there is capacity: 1 video per month + Shorts from Reels |
| Facebook | Optional | — | Do not start a new platform until the four above run consistently |

## 5. Instagram content pillars (with share of posts)

| Pillar | Share | Examples (real trips only) |
|---|---|---|
| Destination discovery | 20% | What the trail looks like by season |
| Trek experiences | 15% | Day-by-day of a real batch |
| Participant stories | 10% | With written consent only |
| Trek preparation | 15% | Kit list, fitness, what to eat |
| Safety education | 10% | Leech season, heat, hydration, why guides are mandatory |
| Behind the scenes | 5% | Recce trips, planning, permits |
| Team and community | 5% | Trek leads (consenting) |
| Upcoming trips | 10% | Dates, pickup, what's included (verified) |
| Customer testimonials | 5% | Real reviews with permission, quoted exactly |
| Responsible tourism | 5% | Plastic rules, Leave No Trace, local communities |

## 6. LinkedIn
Company milestones (real), partnerships, team achievements, responsible adventure tourism, community building, organisational updates (e.g. team structure published 20 Dec 2026), corporate/college group trips.

## 7. YouTube (if approved)
Trek documentaries (10–15 min, one trek per episode), destination guides, preparation explainers, safety explainers, participant experiences (consented), Shorts cut from Reels. Titles mirror search queries from doc 04 ("Kudremukh trek from Bengaluru — full route").

## 8. WhatsApp
- Booking enquiries → fast human replies; saved replies for top questions (taken from FAQ).
- Confirmations and reminders → transactional, to the participant only.
- Post-trip feedback → review request (doc 06).
- Promotions → **only** to contacts who opted in (the booking form already has a separate, unticked opt-in), with an opt-out line; Meta-approved templates for API sends.
- **No unsolicited bulk messages. No buying or importing contact lists.**

## 9. Conversion pathways

```
Reel / carousel → profile → link (UTM) → trek page → booking request
                → DM → WhatsApp → booking
Story with link sticker (UTM) → trek page
GBP post → trek page / call
LinkedIn post → /guides/group-and-corporate-treks → contact
```
Each link uses the UTM standard (doc 10); WhatsApp prefilled texts include a short source code (e.g. `IG-KUD`) so enquiries can be counted without collecting extra data.

## 10. Consent and safety rules
Media only with consent from people shown (written for minors via guardians); no identifying customers without permission; no risky-behaviour imagery (edges, restricted water bodies, campfires where banned, off-trail); music and images licensed.

## 11. Measurement
Per platform: reach, engagement rate (interactions ÷ reach), saves, shares, video retention (3-s and average watch), profile visits, link clicks, website referrals (UTM), WhatsApp enquiries by source code, bookings by source. Baselines first (doc 14).

## Sources
Platform presence observed via public HTTP status and the site's published links (22 Dec 2026). Community competitors' social approaches: see doc 09.

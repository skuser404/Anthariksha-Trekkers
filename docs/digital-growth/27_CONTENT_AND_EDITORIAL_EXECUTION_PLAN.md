# 27: Content and editorial execution plan (90 days)

> **Correction, 24 Dec 2026 (doc 34 §4).** The Aranya Vihaara homepage notice dated 19 Dec 2026 reads: "Due to administrative reason, trekking at Skandagiri and Kaiwara is temporarily suspended **on** 01-01-2027." It names one date and gives no end date. It does not say "from 1 Jan 2027". Wherever this document says Skandagiri is suspended "from 1 Jan 2027", read it as "on 1 Jan 2027", and keep "Year-round" off the page until the owner confirms the position. Do not publish post B-1 in its current wording. The replacement is in doc 39 §2. The text below is kept unchanged.

**Period:** 4 January – 4 April 2027. Website items W1–W13 follow `08_90_DAY_CONTENT_CALENDAR.md` and `SEO_13_90_DAY_CONTENT_ROADMAP.md`; social items follow doc 24.

**Purpose:** for every item, separate four things:

- what **Claude** can draft;
- which **facts** the owner must confirm;
- what **media** the owner must supply;
- what **website work** Antigravity must do.

## 1. Editorial workflow (every piece)

1. **Brief** (Claude): target query cluster (doc 22), intent, page, claim IDs needed (doc 23), internal links.
2. **Fact check:** every regulated statement maps to a claim-register row marked "Publish". Anything else is removed or sent to the owner as a question.
3. **Draft** (Claude), in `docs/seo/drafts/`, marked "DRAFT — not reviewed".
4. **Editorial review** (owner): accuracy, tone, operating practice. AI-drafted text is never published without this review.
5. **Implementation** (Antigravity) for website pages. The owner publishes social and GBP posts.
6. **Post-publish check** (Claude): live URL returns 200; canonical, title and description correct; listed in the sitemap; links work; URL Inspection requested for priority pages (doc 21 §6).
7. **Log** in the Content log tab (doc 25 §5).

**Quality bar for website pages:**

- Unique, useful text (no keyword-variant duplicates).
- One trek page plus at most one guide per destination (doc 22 §3 rule).
- A "Last checked" date on any rules section.
- Original photos with descriptive alt text.

## 2. Website items

| ID (doc 08) | Piece | Week | Claude drafts | Owner confirms (facts) | Owner supplies (media) | Antigravity (website work) |
|---|---|---|---|---|---|---|
| W1 | Weekend treks from Bengaluru (hub copy on `/experiences`) | 1 | Intro, FAQ, H1 per doc 19 choice | H1 choice; which treks run Jan–Mar | 1 hero photo per trek (own) | Copy into the page or CMS; H1 change (doc 19 P1) |
| W2 | Karnataka trek permits explained (guide) | 1–2 | Full guide from C-01 to C-04 with dates | Whether we book on the trekkers' behalf; our ID collection practice | Screenshot of the portal flow (no personal data) | New `/guides/karnataka-trek-permits` route in `seoRoutes.js` (single source) |
| W3 | Gokarna weekend trip (trek-page copy) | 2 | Trek-page rewrite | **Gokarna phone (doc 24 §6.2)**; current inclusions; cliff-jump/swim decision (C-15) | Beach and trail photos | Catalogue or CMS update; fix the phone if it is an error |
| W4 | Beginner treks near Bengaluru | 3 | Guide (a hub, not one page per trek) | Which treks we grade as beginner; minimum age | 3–5 photos of easy-grade trails | `/guides/beginner-treks-near-bangalore` |
| W5 | Chikkamagaluru guide update | 5 | Expanded copy for `ka-chikkamagaluru` | Treks currently running there | Photos | Update explorer data |
| W6 | Season and fire closures | 6 | Guide: general, portal-linked, no 2027 dates unless a T1 notice exists (C-07) | Our policy on closed dates (refund or reschedule) | — | `/guides/trekking-season-karnataka` |
| W7 | Mullayanagiri update | 6 | Trek-page copy | Current itinerary and timings | Photos | Catalogue update |
| W8 | Western Ghats trekking in Karnataka (pillar) | 7 | Pillar page linking every trek and guide | — | 5 photos | New guide route |
| W9 | Kyatanamakki update | 9 | Trek page and explorer copy (low-competition opportunity, doc 22) | Distance and duration from our GPS; jeep section; cave-temple access | GPS track; photos | Catalogue update |
| W10 | Gokarna beach trek | 10 | Seasonal update | As W3 | As W3 | As W3 |
| W11 | Group and corporate treks | 11 | Landing copy | **Whether we offer it**; group sizes; invoicing | Group photos (consented) | New page only if the offer is real |
| W12 | Kudremukh or Netravati deep update | 12 | Trek-page rewrite with a rules section | Distance, elevation and grade from our GPS; homestay details; inclusions (C-17) | GPS tracks; 10 photos | Catalogue update; `useTrekPageSeo` in `TrekItineraryPage` (handover H1, doc 20) |
| W13 | Kumara Parvatha | 13 | Trek-page rewrite **after C-08 is resolved** | **What we do overnight; the one-day rule**; route used | Photos | Catalogue update; optional explorer guide `dst-kumara-parvatha` |

**Blocked until the owner answers:**

- W3 and W10: phone, cliff-jump and swim decision.
- W11: whether the offer exists.
- W13: overnight rule.
- Any Skandagiri piece: C-05 suspension.

## 3. Social items (summary; detail in doc 24)

| Item | Claude drafts | Owner confirms | Owner supplies |
|---|---|---|---|
| C1 permits carousel | Slides and caption | Booking-on-behalf practice | — (graphics; Claude can supply text layouts) |
| R1 weekend Reel | Script, caption | Return times per trek | Night bus, trail, homestay and summit clips |
| R7 homestay Reel | Script | Homestay still used this season | Room, meal and host clips (host consent) |
| R8 leader Reel | Questions and script | Leader's real experience and any certificates | Leader to camera |
| R9 first-trek Reel | Script | Beginner grade list | Easy-trail clips |
| C7 Kudremukh carousel | Slides | Facts or omissions | 5 photos |
| C4 fire-season carousel | Slides | Closed-date policy | 2 photos (no fire imagery that is not ours) |
| GBP weekly posts | 13 drafts | Hours, services, prices if shown | Photo per post |
| Review requests and replies | Templates (doc 24 §6.3) | — | — |

## 4. Media brief for the owner (one shoot list, reused everywhere)

**Per active trek** (from upcoming batches; consent forms for identifiable people):

- 1 wide landscape (horizontal);
- 3 vertical clips of 10–15 s: trail, summit, a group moment;
- 1 food or homestay shot;
- 1 leader clip;
- the GPS track file (GPX) from the leader's phone.

**File naming:** `<trek>_<yyyymmdd>_<type>_<n>`, e.g. `kudremukh_20270110_vertical_1.mp4`. Upload to a shared folder the owner controls. **Do not add files to the repository.**

## 5. Handovers to Antigravity (consolidated; no code changed by Claude)

| # | Change | Reason | Reference |
|---|---|---|---|
| A1 | Skandagiri: remove "Year-round" and pause dates from 1 Jan 2027 (owner decision) | Portal suspension notice | doc 23 C-05 |
| A2 | Kumara Parvatha itinerary text | Possible conflict with the overnight ban | C-08 |
| A3 | Season fields rewritten as "post-monsoon, subject to Forest Department closures" | Unverified windows | C-14 |
| A4 | Gokarna phone (only if the owner says it is an error) | NAP consistency | doc 24 §6.2 |
| A5 | `/guides/*` routes registered in `seoRoutes.js` (W2, W4, W6, W8) | New content | doc 04 URL policy |
| A6 | WhatsApp source codes (after approval) | Attribution | docs 19, 25 |
| A7 | `useTrekPageSeo` in `TrekItineraryPage` | Unknown-slug noindex after hydration | doc 20 H1 |

## 6. Done criteria for this 90-day plan

Reported with evidence, never asserted:

- Each published piece has a Content log row: URL, publish date, claim IDs, reviewer.
- Each website piece passes the post-publish check in §1, step 6.
- No published statement lacks a claim-register row.
- Search Console clicks and impressions for the piece's page are reported at 4 and 8 weeks, with date ranges. No outcome is promised.

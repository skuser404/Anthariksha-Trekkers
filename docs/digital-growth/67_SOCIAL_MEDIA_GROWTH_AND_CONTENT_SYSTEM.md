# 67 · Social Media Growth and Content System

**Prepared:** 25 Dec 2026, Claude. Plan only. Nothing posted or scheduled; no account touched.
**Builds on:**
- doc 52 §1: rules and per-platform plans for Instagram, Facebook, YouTube, LinkedIn, Pinterest and WhatsApp. Not repeated here.
- doc 38: pillars P1–P5.
- doc 31 §6: hashtags.
- doc 47: LinkedIn kit.
- doc 39: 30-day calendar.
- [social_calendar_90d.csv](templates/social_calendar_90d.csv): 74 drafted posts, 28 Dec 2026 – 28 Mar 2027.

This doc adds the **system** that makes those plans run every week: pipeline, approvals, media consent, repurposing, Google Business Profile and measurement.

## 1. Verified account baseline

| Platform | Evidence | Status |
|---|---|---|
| Instagram | `instagram.com/anthariksha_trekkers/` in site code (CODE `src/config`) | Exists. Follower and reach numbers not provided (owner export needed) |
| LinkedIn | `linkedin.com/company/anthariksha-trekkers/` in site code | Exists. Metrics not provided |
| Facebook, YouTube | Not linked from the site | Unknown (D-14) |
| Pinterest | None | Optional new account (D-14) |
| WhatsApp Business | +91 99027 04361 on site | Exists. Broadcast lists / API not enabled (`whatsapp_api_enabled` false, SCHEMA) |
| Google Business Profile | Not verified in this audit (TS-15) | D-19 |

**No follower, reach or engagement figure is stated anywhere in docs 64–73.** None has been supplied.

## 2. Weekly content pipeline

| Day | Step | Who (role) | Output | Tool |
|---|---|---|---|---|
| Mon | Plan: pick next week's 3 feed posts + 1 Short + LinkedIn post from the 90-day calendar; check facts and trail status | Marketing (D-T1) | Rows marked "In production" in [content_production_tracker.xlsx](templates/content_production_tracker.xlsx) | Tracker |
| Tue | Media pull: select clips and photos **from the consented library only** (§3) | Marketing | Asset IDs in the tracker | Drive / library |
| Wed | Draft captions and on-screen text from the calendar copy; add UTM links from the [UTM register](templates/utm_register.xlsx) | Marketing / Claude drafts | Draft | Tracker |
| Thu | **Owner approval** (D-38): facts, tone, claims, faces | Owner | Approved / changes | Tracker status |
| Fri–Sun | Publish manually or with the platform's native scheduler (owner's choice, D-G6). Stories live on trip days | Marketing | Post URL logged | Platform |
| Next Mon | Log the week's results from native insights (reach, saves, link clicks, DMs) | Marketing | KPI tracker rows | [growth_kpi_tracker.xlsx](templates/growth_kpi_tracker.xlsx) |

**Approval gates.** A post cannot move to "Scheduled" in the tracker unless all of these are true:
- `facts_checked` = Yes;
- `media_consent` = Yes, or no faces in it;
- `owner_approved` = Yes.

The workbook formula shows the status as BLOCKED otherwise.

## 3. Media library and consent

- **Library structure:** `/<year>/<yyyy-mm-dd>_<trek>/raw | selects | consent`. Asset ID format: `A-<yyyymmdd>-<trek>-<nn>`.
- **Consent:**
  - Faces of customers need a recorded opt-in. Capture it in the booking consent (marketing photo opt-in, separate and not pre-ticked) or by a signed or WhatsApp-confirmed release per trip.
  - Children are never featured without guardian consent (`guardian_consents`, SCHEMA).
- **Proposal (AG-GR-07).** A per-traveller `media_consent` flag on `booking_travellers` that the trek lead sees on the manifest. Until it exists, record consent per trip in the tracker.
- **Never:**
  - stock images presented as our batches;
  - customer photos without consent;
  - re-posting another operator's content;
  - edited "testimonials".
- **User-generated content:** reshare only with the creator's written permission (DM screenshot kept in `consent/`), with credit.

## 4. Repurposing chain (one trip → a week of content)

1 trek weekend produces:
- 1 Reel, re-cut as the YouTube Short and the Facebook Reel;
- 1 carousel (route + facts), adapted as Pinterest pins (2 vertical) and a LinkedIn document post if relevant;
- 3–5 Stories (trip day, live);
- 1 WhatsApp Status;
- 1 GBP photo update.

The long YouTube video (monthly) follows the doc 27 §4 shot list.

## 5. Google Business Profile (not in doc 52's platform table)

| Element | Plan |
|---|---|
| Verification | Owner verifies with the real business address or as a service-area business (Bengaluru), whichever is truthful (D-19). No virtual-office address |
| Description | 518-character text in doc 51 (approved wording only) |
| Categories | Primary: the truthful trekking / tour operator category. Secondary only if the service is actually offered |
| Posts | 1 a week: upcoming departures and guides (W-series), with a `gbp/organic-local` UTM link |
| Photos | Real trip photos from the library, 2–4 a month |
| Reviews | Ask every completed traveller once, with the same link for everyone; no incentives, no gating, no staff-written reviews. Reply to every review, including negative ones, within 3 working days (D-O3) |
| Q&A | Seed only genuine frequently asked questions, answered from the FAQ (W20) |

## 6. Growth levers (organic, no spend)

| Lever | How | Measure |
|---|---|---|
| Search-led captions | Trek name + "from Bangalore" in the first line; YouTube titles mirror the KW-01..14 phrasing | Profile and search impressions (native) |
| Collaborations | Homestays and partner pages from `backlink_prospects.csv` (BL); Instagram Collab posts only with real partners | Collab reach; referral UTM |
| Community | Answer permit and closure questions publicly (P1). A useful, cited rule post is the most shareable format in this niche (observation from the competitor scan, doc 70) | Saves, shares |
| Post-trip | Group photo drop (consented) + review request + "share with friends" link (CRO-12) | Review count; referral enquiries |
| WhatsApp | Status on trip weeks. Broadcast only to opted-in contacts, ≤ 2 a month, with "STOP" honoured (doc 69) | Replies; opt-outs |

## 7. Measurement

Platform-native insights are logged weekly into [growth_kpi_tracker.xlsx](templates/growth_kpi_tracker.xlsx) (doc 71 G-14). Website effect is measured only through UTM-tagged links once M1 attribution exists (doc 64 §2). **Do not** report follower growth as business growth: the north star is enquiries and bookings with `utm_medium=organic-social`.

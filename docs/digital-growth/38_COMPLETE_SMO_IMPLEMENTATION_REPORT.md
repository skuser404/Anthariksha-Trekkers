# 38: Social media (SMO) implementation report

| | |
|---|---|
| Prepared | 24 Dec 2026 |
| Builds on | doc 07 (strategy), doc 24 (90-day plan, consent and review rules), doc 25 (UTMs), doc 31 (publish-ready copy). They are unchanged, except for the dated Skandagiri correction note at the top of docs 24 and 31. |
| Access | Claude has **no access** to any social account or to Google Business Profile, and does not log in to them. **Nothing has been created, published or scheduled.** Every item below is ready for the owner, or waits on an owner decision |

## 1. Platform status

| Platform | Exists? (owner to confirm) | Profile copy | Content plan | Status | Blocking decision |
|---|---|---|---|---|---|
| Instagram `@anthariksha_trekkers` | Yes (linked in the site's JSON-LD `sameAs`) | doc 31 §2.1 | doc 31 §4, doc 39 | **Implemented but not published** | D-01 (publishing approval) |
| Facebook page | Unknown | doc 31 §2.2 | Mirrors Instagram feed posts (doc 39) | Awaiting approval | D-14 (create or not) |
| YouTube | Unknown | doc 31 §2.3 | Shorts = the Reels; 1 long video a month (§4) | Awaiting approval | D-14 |
| LinkedIn page | Unknown | doc 31 §2.4 | 1 post a week: corporate or group treks, team, safety (doc 39) | Awaiting approval | D-14 |
| WhatsApp Business | Number +91 99027 04361 (site) | doc 31 §2.5: about, greeting, away and quick replies, catalogue | Status updates; **no bulk broadcasts** to people who have not opted in | Implemented but not published | D-16 (source codes), D-01 |
| Google Business Profile | **Unknown: check before anything else** (doc 37 L-1) | doc 31 §2.6 | 1 post a week (doc 39) | Awaiting approval | D-15 (claim existing; never create a duplicate) |

**Rule for every platform:** the same name ("Anthariksha Trekkers"), the same phone and the same website. Each link carries a UTM (§6).

## 2. Content pillars

| # | Pillar | Share of posts | Purpose | Fact rules |
|---|---|---|---|---|
| P1 | Official rules made simple (permits, booking, closures) | 20 % | Trust; saves and shares | Quote the Forest Department, with the date checked (doc 23) |
| P2 | Our weekends (real batches, homestays, food) | 30 % | Desire; proof | Real photos and dates only; consent for faces (§5) |
| P3 | Preparation and safety | 20 % | Usefulness; beginners | No swim or cliff-jump content (C-15) |
| P4 | Destination stories (one trail at a time) | 20 % | Search and discovery | Only destinations with settled facts (doc 36 §2.2) |
| P5 | People (trek leads, participants with consent) | 10 % | E-E-A-T; connection | Real names and roles; consent kept in writing |

## 3. 90-day roadmap (summary; detail in doc 24)

| Phase | Dates | Focus | Exit check |
|---|---|---|---|
| 0: Bridge | 26 Dec – 3 Jan | Profiles updated; corrected Skandagiri notice (doc 39 §2); Gokarna New Year recap if footage exists | Profiles live; D-01 decided |
| 1: Foundation | 4 Jan – 2 Feb | The doc 39 calendar: 3 Instagram feed posts a week, Stories daily, GBP weekly | 30 days of posts logged in `templates/social_log.csv` |
| 2: Proof | 3 Feb – 3 Mar | Batch recaps, consented testimonials, trek-lead profiles, first YouTube long video | ≥ 5 consented testimonials on file |
| 3: Scale what works | 4 Mar – 2 Apr | Repeat the top 20 % of formats by saves and enquiries; fire-season updates (official only) | Monthly dashboard (doc 40 §4) shows the enquiry source for ≥ 50 % of enquiries |

## 4. Format inventory

| Format | Count planned (30 days) | Where the copy is | Asset needed |
|---|---:|---|---|
| Reels | 5 (R1, R7, warm-up, R8, R9) + 1 participant clip | doc 31 §4 | Owner's footage; shot lists in doc 31 |
| Carousels | 6 (C1, packing, C7, C4, Leave No Trace, January recap) + 1 on hold (Kudremukh vs Netravati, D-05) | doc 31 §4 | Templates per doc 31 §7 |
| Stories | Daily; recurring sequences in doc 31 §5 | doc 31 §5 | Phone photos |
| GBP posts | 4 | doc 31 §4 (week 1 and 2 entries) and doc 39 | One photo each |
| YouTube | Shorts = the Reels; 1 long video (proposal: "Kudremukh weekend, start to finish", 8–12 min) in phase 2 | doc 39 | Owner's footage |
| LinkedIn | 4 posts | doc 39 | — |

## 5. Testimonials and consent

1. **Only real customers, only with written consent** (a WhatsApp message saying "Yes, you can use my photo and words" counts). Keep it in the consent log (doc 24 §1).
2. Quote people **word for word**; correct spelling only. No AI-written or "improved" testimonials, and no composite people.
3. Name format: first name and city unless they ask for more. Faces only with consent; blur or crop the others.
4. Google reviews may be screenshotted only with the reviewer's name cropped, unless they agree.
5. A testimonial is removed within 24 hours if the person asks.

## 6. UTMs and social conversion tracking (no new scripts)

**Convention (doc 25 §2):** `utm_source=<instagram|facebook|youtube|linkedin|whatsapp|google>&utm_medium=<social|organic|messaging>&utm_campaign=<theme>_<mmmyy>&utm_content=<creative id>`. Evergreen links use the campaign `profile`; GBP uses `gbp_profile` and `gbp_post`. The ready links are in doc 31 §4.

**The limit:** the site has **no analytics** (doc 32 §1; the CSP allows `'self'` scripts only), so UTM visits are not counted today. Three steps measure social conversions without adding tracking scripts:

| # | Method | What it measures | Change needed | Status |
|---|---|---|---|---|
| M-1 | **"How did you hear about us?"** on the booking or enquiry form (choices: Instagram, Google search, Google Maps, WhatsApp, friend, other) | Enquiry source, self-reported | Form field + Supabase column (Antigravity; a booking-flow change, **after its current fixes**) | Awaiting approval (E-21) |
| M-2 | **WhatsApp source codes**: each social CTA opens WhatsApp with a pre-filled first line carrying the channel code from doc 25 §2, for example "Hi! [IG]" | Enquiries by channel and post | Only the links; no site change | Awaiting approval (D-16) |
| M-3 | **Store the UTM with the enquiry**: when a visitor arrives with `utm_*`, keep it in `sessionStorage` and save it with the enquiry row (first-party, Supabase) | Enquiry source by campaign | Code change (Antigravity) + privacy-policy wording check | Awaiting approval (E-21) |

Platform-side numbers (reach, saves, profile visits, link clicks) come from **Instagram Insights, Meta Business Suite, YouTube Studio and GBP Insights**, exported monthly by the owner (doc 40 §4).

## 7. Engagement playbook

| Situation | Response time | What to do |
|---|---|---|
| A question in comments or DMs | Same day (9 am – 9 pm) | Answer with facts; link to the trek page with a UTM; move bookings to WhatsApp |
| A complaint | Within 4 hours | Acknowledge publicly once, then move to DM or WhatsApp. Never delete honest criticism |
| A safety question (weather, closure) | Same day | Point to the official portal notice; never guess |
| Spam or abuse | — | Hide or delete; report |
| Community | 15 minutes a day | Reply to comments; engage with homestay partners and local trekking communities **as a person, not with bulk tags** |

**Not allowed:** buying followers, likes or views; follow-unfollow; engagement pods; unsolicited bulk WhatsApp messages; tagging people who were not in the photo.

## 8. Hashtags and creative briefs

- **Hashtags:** five to eight per post from the sets in doc 31 §6, rotated, with one place tag. No banned or irrelevant trending tags.
- **Creative briefs:** doc 31 §7 (carousel template, Reel structure, cover style). Real photos first. AI-generated images are **never** presented as real trips or places.

## 9. Lead generation

1. Every post ends with **one** call to action: "Plan yours: link in bio" or "Message us on WhatsApp".
2. The bio link goes to `/` with a UTM. When the guides exist (doc 36 §3), Story links go to the matching guide or trek page.
3. WhatsApp quick replies give the trek page link, the next real batch date, and what is included (doc 31 §2.5).
4. **No lead magnets that collect personal data** (for example a "download the checklist" form) until the consent and privacy wording is reviewed (doc 25 §4 gates).

## 10. Status summary

| Item | Status | Evidence |
|---|---|---|
| Profile copy, all 6 platforms | Implemented but not published | doc 31 §2 |
| Pillars, roadmap, formats | Completed (plan) | §2–§4 |
| 30-day calendar | Completed (plan); publishing awaiting approval | doc 39 |
| Corrected Skandagiri post (B-1R) | Completed (copy); awaiting the owner's check | doc 39 §2 |
| Consent process | Completed (process); no testimonials collected yet | §5, doc 24 §1 |
| Social conversion tracking | Awaiting approval (M-1 to M-3) | §6 |
| Monthly dashboard | Completed (template) | doc 40 §4 |
| Accounts created or published | **Not started, by design**: needs owner approval | — |

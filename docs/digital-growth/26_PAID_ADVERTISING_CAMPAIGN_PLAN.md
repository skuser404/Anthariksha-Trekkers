# 26: Paid advertising campaign plan (Google Ads and Meta Ads)

**Date:** 23 December 2026

**Status:** plan only. **No account changes, no spend, no launch.** Every launch, budget and creative needs explicit owner approval.

**Builds on:** `12_SEM_READINESS_PLAN.md`, which concluded "not ready".

**This document contains no CPC, CPA, ROAS or conversion forecasts.** None were measured, and inventing them is prohibited. Budget scenarios are spending caps for the owner to choose, not predictions of results.

## 1. Launch gates (all must be true)

| # | Gate | Status (23 Dec 2026) | Reference |
|---|---|---|---|
| G1 | Conversion tracking live: `submit_booking_request` and `submit_enquiry`, consent-gated | **Not met.** No analytics installed | doc 25 §4 |
| G2 | Every claim in ads and landing pages has a "Publish" row in the claim register | **Not met.** Kumara Parvatha, Skandagiri and permit inclusions are open | doc 23 |
| G3 | Landing pages are fast and current (Sprint A merged and deployed; trek-page H1 and copy reviewed) | **Not met.** Sprint A is not merged | docs 17–19 |
| G4 | Trek is bookable on the portal for the advertised dates (fire season checked) | Checked per campaign, weekly | doc 23 C-07 |
| G5 | 4 weeks of Search Console data, to choose keywords from real queries | **Not met.** Export pending | doc 21 |
| G6 | Owner approves budget, accounts, billing and the privacy-policy update (marketing cookies) | Pending | — |

**Earliest sensible launch:** after G1–G3. For Kudremukh-division treks, avoid the January–March fire season (C-07); the natural first window is the post-monsoon season of 2027, with dates set by the portal. Skandagiri is excluded while C-05 stands.

## 2. Google Ads (Search)

**Structure:** one campaign per intent; ad groups by destination.

| Campaign | Intent | Ad groups (keyword themes, phrase or exact match) | Landing page |
|---|---|---|---|
| `src_trek_packages_blr` | Commercial: "<trek> trek from bangalore", "<trek> trek package" | Kudremukh, Netravati, Kumara Parvatha (after C-08 is resolved), Kyatanamakki, Chikmagalur day treks | `/experiences/<id>` |
| `src_weekend_treks_blr` | Generic commercial: "weekend treks from bangalore", "trekking group bangalore", "western ghats trek package" | Generic | `/experiences` |
| `src_brand` | Navigational: "anthariksha trekkers" and misspellings | Brand | `/` |

**Keyword selection:** Keyword Planner (free; no spend needed) supplies volume and bid ranges per theme. Those figures go into the Paid tab (doc 25 §5) with their date. They are **not** written here as forecasts.

**Shared negative list** (initial; extended weekly from the search-terms report):

```text
free, solo, alone, map, wallpaper, photos, images, drawing, jobs, salary,
news, accident, death, missing, closed, ban, government, official,
aranya vihaara, aranya vihara, forest department booking, permit download,
iron ore, mine, kiocl, distance from, weather today, pdf, quora, reddit,
hotel, resort (unless a package targets it), bike ride, self drive
```

"Official", "aranya vihaara" and "forest department booking" are negatives on purpose. People searching for the government portal must not be shown an operator ad that could be mistaken for it.

**Ads (responsive search ad drafts; claims limited to verified rows):**

- **Headlines:**
  - "Kudremukh Trek From Bangalore"
  - "Weekend Western Ghats Treks"
  - "Homestay Night, Home-Cooked Food" (catalogue; owner to confirm for the current season)
  - "Small Guided Batches" (only if the owner confirms the batch size)
  - "Book on WhatsApp in Minutes"
  - "Anthariksha Trekkers, Bengaluru"
- **Descriptions:**
  - "Friday-night departures from Bangalore. Trek, homestay and return. See dates and inclusions."
  - "Treks run only on Forest Department–open dates. Check batches and book with us." (needs owner confirmation of this policy)
- **Prohibited in ads:** "#1", "best" (unproven), ratings or review counts unless taken from GBP with a date, "permits guaranteed", "open year-round", invented discounts or countdowns.
- **Assets:** sitelinks (Treks, FAQ, Contact, Cancellation policy); call asset +91 99027 04361; location asset only once GBP is verified and consistent (doc 24 §6).

**Conversion actions:** primary `submit_booking_request`; secondary `submit_enquiry`; micro `click_whatsapp` (observed, not bid on).

**Bidding:** Manual CPC or Maximise Clicks with a CPC cap for the first 2–4 weeks, until enough conversions exist. Then Maximise Conversions. No Target CPA is set until real data exists.

## 3. Meta Ads (Instagram first)

| Campaign | Objective | Audience | Creative | Landing / destination | Conversion |
|---|---|---|---|---|---|
| `meta_awareness_reels` | Engagement (ThruPlay) | Bengaluru + 25 km, ages 20–40 (owner to confirm the customer profile), interests: trekking, hiking, camping, Western Ghats | Our best-performing organic Reels (authentic footage, doc 24) | Instagram profile | Profile visits (platform-reported) |
| `meta_retarget_site` | Leads / Sales | Site visitors, 30 days (**requires Pixel or CAPI and marketing consent**, so blocked until G1 and G6) | Carousel per trek | Trek page with UTM (doc 25) | `submit_booking_request` |
| `meta_whatsapp_enquiry` | Engagement → Messages (click-to-WhatsApp) | Same as awareness | Short Reel + "Message us" | WhatsApp, prefilled with the code `META` (needs approval) | Conversations (platform-reported) |

**Meta policy notes:**

- No before/after or body-image content.
- No implied personal attributes ("Are you unfit?").
- Ads featuring identifiable participants need their consent for advertising use (stricter than organic).

## 4. Budget scenarios (owner chooses; no outcome predicted)

| Scenario | Monthly cap (example tiers) | Split | Duration | Purpose |
|---|---|---|---|---|
| S0 | ₹0 | — | — | Organic only, until the gates are met (current recommendation) |
| S1 test | Owner-set; e.g. ₹10,000 | 70 % Google brand + packages, 30 % Meta click-to-WhatsApp | 4 weeks | Learn real CPC, search terms and enquiry rate |
| S2 grow | Owner-set; e.g. ₹25,000 | Shifted to whatever S1 showed works | 8 weeks | Scale proven ad groups |
| S3 season | Owner-set; e.g. ₹50,000 | Peak post-monsoon months only | Seasonal | Peak demand |

The rupee figures are placeholders showing scale, not recommendations. Daily cap = monthly cap ÷ 30.4. Billing alerts at 50 / 80 / 100 % of the cap.

## 5. Testing and stopping rules

- **One variable at a time** per ad group (headline set **or** landing page **or** audience), for at least 2 weeks or ~1,000 impressions per variant, whichever is later.
- **Stop an ad group** when either:
  - it spends 2× the owner-set test cap per ad group with **zero** enquiries; or
  - more than 30 % of its search terms are irrelevant after negatives are added.
- **Stop all ads immediately** if:
  - an advertised trek is closed by a Forest Department notice;
  - a claim in an ad is found unverified;
  - conversion tracking breaks;
  - spend exceeds the cap.
- **Review weekly:** search terms → negatives; enquiries by code; landing-page issues to Antigravity.
- **Report:** platform-reported figures only, labelled "Google Ads / Meta-reported, <dates>". Each conversion source is labelled separately; enquiries are not double-counted across platforms.

## 6. Account hygiene

- Accounts are owned by the business's Google and Meta accounts (owner as admin). Agencies or Claude never hold billing.
- Credentials are never shared in chat or in documents. Access is granted through the platforms' user-management features if needed.
- Auto-applied recommendations off; Display and Search Partners off for search campaigns at launch; location set to "Presence" (people in or regularly in Bengaluru).

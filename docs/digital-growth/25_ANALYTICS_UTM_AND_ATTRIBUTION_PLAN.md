# 25: Analytics, UTM and attribution plan

**Date:** 23 December 2026

**Extends:** `10_ANALYTICS_TRACKING_PLAN.md`. Doc 10 holds the stages, events and UTM values (§5). This document makes those values concrete per channel and specifies the tracking sheet. It changes no code and installs nothing.

## 1. Current state (verified 23 Dec 2026)

| Item | State |
|---|---|
| Site analytics (GA4, Vercel Analytics, pixels) | **None installed.** CSP allows `'self'` scripts only (`CLAUDE.md` §2) |
| UTM capture in the app | **None.** No `utm_` handling in `src/`. Canonical tags ignore query strings, so UTMs cause no SEO duplication |
| Search Console | Owner has access (baseline in doc 21); export pending |
| WhatsApp source codes | Proposed in doc 19 (`W-HDR`, `W-FLT`, …, `IG`, `GBP`). **Not live**; needs owner approval, then Antigravity |

**Consequence:** until Stage 2(b) or Stage 3 of doc 10 is live, UTM parameters are **not recorded anywhere on our side**. Until then:

- clicks per link come from each platform's own insights (Instagram link clicks, GBP website clicks, YouTube end-screen clicks);
- enquiries per channel come from the WhatsApp prefilled codes and from staff asking "How did you hear about us?";
- bookings per channel come from the staff log (§5, Leads tab).

UTMs are still applied now, so the data is ready the day site analytics is approved.

## 2. Naming convention

- Lowercase; words joined with `_`; no spaces, no personal data, no customer names.
- `utm_campaign`: `<theme>_<mmmyy>`, or `profile` for evergreen links.
- `utm_content`: the creative id from the content calendar (doc 24), e.g. `reel_r1`, `car_c1`, `story_0112`.

| Channel / placement | utm_source | utm_medium | utm_campaign | utm_content | WhatsApp code |
|---|---|---|---|---|---|
| Instagram bio link | `instagram` | `social` | `profile` | `bio` | `IG` |
| Instagram Reel (caption says "link in bio") | Use the bio link; record the Reel in the sheet | — | — | — | `IG` |
| Instagram Story link sticker | `instagram` | `social` | `<theme>_<mmmyy>` | `story_<mmdd>` | `IG` |
| Facebook post (if a page exists) | `facebook` | `social` | `<theme>_<mmmyy>` | `<creative id>` | `FB` (new; needs approval) |
| GBP website button | `google` | `organic` | `gbp_profile` | `website` | `GBP` |
| GBP post button | `google` | `organic` | `gbp_post` | `post_<mmdd>` | `GBP` |
| WhatsApp message to an opted-in contact containing a site link | `whatsapp` | `messaging` | `<theme>_<mmmyy>` | `bcast_<mmdd>` or `reply` | — |
| YouTube Shorts / description (if a channel exists) | `youtube` | `social` | `<theme>_<mmmyy>` | `short_<id>` | `YT` (new; needs approval) |
| LinkedIn (if used) | `linkedin` | `social` | `<theme>_<mmmyy>` | `<creative id>` | `LI` |
| Google Ads (future) | `google` | `cpc` | `<campaign name from doc 26>` | `{creative}` ValueTrack, set in Ads | — |
| Meta Ads (future) | `meta` | `paid_social` | `<campaign name from doc 26>` | `<ad id>` | — |
| Partners / influencers (future) | `<partner_slug>` | `referral` | `<theme>_<mmmyy>` | `<asset>` | `P-<code>` |

Doc 10 §5 lists `cpc` for paid search. This document adds `paid_social` for Meta, so paid search and paid social stay separate, and `facebook` and `meta` as sources.

### Examples

```text
https://antharikshatrekkers.com/?utm_source=instagram&utm_medium=social&utm_campaign=profile&utm_content=bio
https://antharikshatrekkers.com/experiences/kudremukh?utm_source=instagram&utm_medium=social&utm_campaign=firsttrek_jan27&utm_content=story_0125
https://antharikshatrekkers.com/?utm_source=google&utm_medium=organic&utm_campaign=gbp_profile&utm_content=website
```

**Link hygiene:**

- Always link to the final canonical URL: no trailing slash, `https://antharikshatrekkers.com` host. This avoids 308 hops (doc 21 §2).
- Never shorten links with a third-party shortener that adds its own tracking.

## 3. Attribution model

- **Primary:** last non-direct touch, per enquiry. Sources in order of reliability: WhatsApp code, then the staff question, then UTM (once captured).
- **Reported metrics:** enquiries, confirmed bookings and completed trips per channel, per month.
- **No revenue attribution** until booking records hold a source field. That needs a schema decision and Antigravity, with owner approval; it is not proposed here as code.
- **Search Console** is reported separately (clicks and impressions), because Google does not pass UTMs for organic results.

## 4. Gates to real site analytics (decisions, not actions)

| Step | Owner approval | Implementer |
|---|---|---|
| A. Approve the WhatsApp source codes (doc 19) | Owner | Antigravity |
| B. Choose doc 10 Stage 3a (Vercel Web Analytics) or 3b (GA4 with Consent Mode) | Owner, plus privacy review | Antigravity (`package.json` and CSP are protected) |
| C. Update the Subprocessor Register and privacy policy | Owner | Claude drafts, owner approves |
| D. Define conversions (`submit_booking_request`, `submit_enquiry`) per doc 10 §4 | Owner | Antigravity |
| E. Only after D: ads conversion tracking (doc 26) | Owner | Antigravity |

## 5. Campaign-tracking spreadsheet specification

One Google Sheet owned by the owner, shared with staff as needed. **It contains no customer personal data**: no names, phone numbers or e-mails. Booking references only if they are not personal.

| Tab | Columns | Filled by | Frequency |
|---|---|---|---|
| **Links** | link_id, date_created, channel, placement, destination_url, utm_source, utm_medium, utm_campaign, utm_content, full_url, whatsapp_code, creative_id (doc 24), owner_initials, status (draft / live / retired) | Claude drafts; owner confirms | Per new link |
| **Content log** | post_date, channel, format (reel / carousel / story / gbp / short), creative_id, topic, claim_ids used (doc 23), link_id, approved_by, published (y/n) | Owner | Per post |
| **Channel weekly** | week_start, channel, reach, impressions, saves, shares, profile_visits, link_clicks, followers_end (as shown by the platform), source_screenshot (y/n) | Owner from Insights; Claude summarises | Weekly (Mon) |
| **Leads (aggregate)** | week_start, source_code (IG / GBP / W-… / staff answer), enquiries, bookings_confirmed, trips_completed | Staff (counts only) | Weekly |
| **Search Console** | week_start, date_range, clicks, impressions, ctr, avg_position, top_query, top_page | Owner export; Claude | Weekly |
| **Paid** (inactive until approved) | date, platform, campaign, ad_group / ad_set, spend, impressions, clicks, conversions (platform-reported), notes | Owner | Daily while live |
| **Notices** | check_date, source (portal URL), notice_text, treks_affected, action_taken | Claude / owner | Weekly Jan–Mar; else monthly (doc 23 §4) |

**Validation rules:**

- `utm_*` values only from the dropdown lists in §2.
- `full_url` built by formula: `=B&"?utm_source="&…`.
- Fail visibly (red) if `destination_url` ends with `/` or uses `www`.

## 6. Reporting

**Monthly one-page report.** For each channel: link clicks (platform), enquiries (codes), bookings (staff). Plus the Search Console summary and the notices log. Every figure carries its source and date range; anything missing is shown as "not measured".

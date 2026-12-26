# 10 — Analytics and conversion tracking plan

**Prepared:** 22 December 2026 · Applies `digital-marketing-analytics` and `it-governance`. **This is a specification. Nothing is installed until the privacy, security and consent review below is completed and the owner approves.**

## 1. Current state (verified)

- No analytics, tag manager, pixel or Vercel Analytics installed.
- CSP: `script-src 'self'`, `connect-src` Supabase only → any third-party tag needs a CSP change.
- Cookie banner has Analytics and Marketing categories; their text says no tool is installed. `runWithConsent()` exists but is unused.
- Enquiries/bookings do not store source or campaign. WhatsApp and phone leads leave the site unmeasured.
- Search Console: verification status unknown.

## 2. Principles

1. Least data first: Search Console and first-party counts before any third-party tool.
2. No personal data in analytics (no names, phones, e-mails, booking references, free-text fields, IDs in URLs).
3. Consent before non-essential tracking; "Reject" equally easy (already the case in the banner).
4. One tool per purpose; no duplicate tags.
5. No database schema or RPC change in this plan's first two stages.
6. Legal basis under India's DPDP Act 2023 and DPDP Rules 2025 (notified Nov 2025, phased over 18 months; notice/consent obligations in the last phase — owner to confirm timing with legal adviser).

## 3. Staged architecture

| Stage | Tool / method | Data | Code? | DB? | Approval |
|---|---|---|---|---|---|
| **1. Search data** | Google Search Console (DNS verification) | Queries, clicks, impressions, CTR, position, indexing, Core Web Vitals (field) | No | No | Owner action |
| **2. Lead attribution without cookies** | (a) UTM links on all owned channels; (b) WhatsApp prefilled text includes a short source code (`IG-KUD`, `GBP`, `LI`, `WEB-KUD`) generated from the page/UTM; (c) staff log source in their booking sheet/Control Room notes | Channel → enquiry → booking counts | Small front-end change for (b) | No | Code approval |
| **3a. Privacy-light site analytics (option A)** | Vercel Web Analytics (first-party endpoint, no cookies per Vercel's description — **verify current docs before choosing**) | Page views, referrers, UTM, device class | Yes (`@vercel/analytics` dependency → touches `package.json`, which is currently protected) | No | Owner + privacy review |
| **3b. Full analytics (option B)** | GA4 via direct gtag (no GTM unless a marketer needs it) with Consent Mode, loaded only through `runWithConsent('analytics', …)`; IP and ads signals off | Events below | Yes + CSP change | No | Owner + privacy review + Subprocessor Register + privacy policy update |
| **4. Ads measurement** | Google Ads conversion / Meta Pixel — only if paid ads are approved (doc 12), under `marketing` consent | Conversion events only | Yes + CSP | No | Separate approval |

**Recommendation:** Stage 1 now; Stage 2 in Sprint A/B; decide between 3a and 3b after 4 weeks of Search Console data. Avoid GTM unless there is a clear need (it adds a third-party script surface and CSP complexity).

## 4. Event specification (for Stage 3)

| Event | Trigger | Parameters (no personal data) | Conversion? |
|---|---|---|---|
| `view_trek` | Trek page view | `trek_slug`, `trek_region` | No |
| `select_batch` | Batch/date chosen | `trek_slug`, `batch_month` | No |
| `begin_booking` | Booking modal opened | `trek_slug`, `entry_point` (page/section) | No |
| `submit_booking_request` | RPC success response | `trek_slug`, `party_size_band` (1, 2–4, 5+) | **Yes** |
| `submit_enquiry` | Enquiry RPC success | `form` (booking/state/contact) | **Yes** |
| `click_whatsapp` | WhatsApp link click | `location` (float/header/trek page), `trek_slug` | Micro |
| `click_call` | `tel:` click | `location` | Micro |
| `view_guide` | Guide page view | `guide_slug` | No |
| `submit_review` | Review submitted | — | Micro |

Excluded: form field values, names, phone numbers, e-mails, booking codes, query strings with personal data, admin and trek-lead portals (never tracked).

## 5. UTM standard

| Parameter | Values |
|---|---|
| `utm_source` | `instagram`, `whatsapp`, `linkedin`, `google` (GBP), `youtube`, `newsletter`, `<partner-name>` |
| `utm_medium` | `social`, `messaging`, `organic` (GBP), `email`, `referral`, `cpc` (paid only) |
| `utm_campaign` | `<theme>_<mmmyy>` e.g. `opentrails_feb27`, `gokarna_ny27`, `profile` |
| `utm_content` | creative id, e.g. `reel_r1` |

Lowercase, underscores, no personal data. Keep a campaign register (sheet): link, owner, date, channel. Canonical tags already ignore UTMs (SEO_09).

## 6. Conversion funnel definition

`Landing (any) → Trek page → Batch selected → Booking modal opened → Request submitted → Staff confirmed → Paid → Trip completed → Review`
Website stages measured by Stage 3; staff stages from the Control Room (aggregate counts, exported by the owner — never row-level personal data).

## 7. Pre-implementation review checklist

- [ ] Purpose and data list approved (this document)
- [ ] Tool chosen (3a or 3b) and vendor terms reviewed; data region noted
- [ ] CSP diff prepared and reviewed (`vercel.json`) — security reviewer
- [ ] Consent gating via `runWithConsent`; banner text updated; withdrawal works
- [ ] `docs/SUBPROCESSOR_REGISTER.md` and privacy policy updated (legal review)
- [ ] Data-retention setting chosen (shortest useful)
- [ ] No tracking on `/control-room`, `/antariksha-control-panel`, `/trek-lead`, `/lead-portal`, `/login`, `/profile`, `/my-bookings`, `/account/*`
- [ ] Test plan: tag fires only after consent; no personal data in payloads (inspect network requests)
- [ ] Owner sign-off

## Sources
- PIB backgrounder, DPDP Rules 2025: https://pib.gov.in/PressReleasePage.aspx?PRID=2190655
- Phased timeline reporting: https://www.deccanherald.com/amp/story/india%2Fcentre-notifies-dpdp-rules-implementation-planned-in-phases-spread-over-12-18-months-3798465
- Vercel Web Analytics documentation (verify current privacy description before use): https://vercel.com/docs/analytics
- Google Analytics Consent Mode documentation: https://developers.google.com/tag-platform/security/guides/consent

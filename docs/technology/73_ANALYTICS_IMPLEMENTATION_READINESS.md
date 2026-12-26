# 73 — Analytics & Attribution Implementation Readiness

**Date:** `2026-12-23` · **Status:** **`PREPARED — NOT ACTIVATED`** (blocked by CSP, Cookie/Privacy Policy disclosures, consent gate, and written owner approval).

## 1. Verified Current Tracking State in Codebase

- **Zero analytics/ad pixels installed:** Confirmed zero `gtag`, `googletagmanager`, `google-analytics`, `fbq`, `clarity.ms`, `posthog`, or `dataLayer` references in `src/`.
- **Explicit legal disclosures currently live:**
  - `src/modules/design_team/pages/LegalPages.jsx:210` states: *"No analytics, advertising or social-media tracking pixels are installed (no Google Analytics, Google Tag Manager…)"*.
  - `src/modules/design_team/pages/LegalPages.jsx:905` confirms CSP blocks analytics/monitoring scripts.
- **Active CSP block (`vercel.json:91`):**
  - `script-src 'self'`
  - `connect-src 'self' https://*.supabase.co wss://*.supabase.co`
  - *Will block GA4/GTM/Meta/Google Ads until explicitly allowlisted after privacy approval.*
- **Clean incidental finding:** `src/data/andhraPradeshImages.js` contains Wikimedia image URLs with `?utm_source=commons.wikimedia.org` query strings (cosmetic external-referrer artefact — strip on next data cleanup).

## 2. Implementation Architecture (Ready Once Approved)

| Component | Recommended Implementation | Gating Requirement |
|---|---|---|
| **GA4 (direct `gtag.js`, no GTM needed initially)** | Env-gated `VITE_GA4_MEASUREMENT_ID` (unset on Staging/Preview); `anonymize_ip`, no PII in event params | Opt-in consent (DPDP Act 2023) + update `LegalPages.jsx` + add `https://www.googletagmanager.com` / `https://*.google-analytics.com` to `vercel.json` CSP |
| **Google Search Console** | DNS TXT domain property verification (`sc-domain:antharikshatrekkers.com`); submit `https://antharikshatrekkers.com/sitemap.xml` | Owner GSC access |
| **WhatsApp Attribution** | Non-PII visible channel code in prefilled message (`Ref: W-HDR`, `W-FLT`, `W-FTR`, `W-CNT`, `W-PLN`, `W-MYB`, `W-ERR`, `IG`, `GBP`; leave `BookingModal` unchanged since it carries booking ref) | **Zero cookies/scripts required**; owner approval of code scheme (coordinated with Sprint A doc `19_`) |
| **UTM Convention** | `utm_source` (`google`, `instagram`, `facebook`, `gbp`, `linkedin`, `youtube`) · `utm_medium` (`cpc`, `organic_social`, `referral`, `email`) · `utm_campaign` (`<yyyy-mm>-<trek-slug>-<theme>`) | Store first-touch UTM in `sessionStorage` only (no cross-site tracking); pass non-PII attribution on enquiry only after privacy review |

## 3. Recommended Event Schema (Zero PII — Never Send Email/Phone/Name)

| Event Name | Trigger | Non-PII Parameters |
|---|---|---|
| `view_trek` | `TrekItineraryPage` loaded (`detail` resolved) | `trek_slug`, `region`, `difficulty`, `availability_status` |
| `apply_coupon` | Server coupon check in `TrekItineraryPage` / `BookingModal` | `trek_slug`, `result` (`valid`, `invalid`, `not_needed`) |
| `begin_booking` | `BookingModal` opened | `trek_slug`, `party_size_bucket`, `variant` |
| `generate_lead` | `submitBookingEnquiry` returns `ok: true` | `trek_slug`, `booking_mode`, `source_channel` |
| `whatsapp_click` | Any WhatsApp CTA click | `placement` (`header`, `float`, `footer`, `itinerary`, `contact`) |
| `phone_click` | Any `tel:` CTA click | `placement` |
| `view_review_page` | `/review` visit | *(none — keep `Referrer-Policy: no-referrer`)* |

## 4. Mandatory Pre-Activation Gate Checklist

1. Written owner approval to activate GA4 (and/or Google Ads / Meta Pixel).
2. Legal/privacy review updating `LegalPages.jsx` lines `210` and `905` + Cookie Policy table + DPDP consent banner wiring.
3. Exact minimal CSP update in `vercel.json` (staging Preview test first; never add `'unsafe-eval'`).
4. Confirm zero PII leakage in network requests via Playwright/DevTools before Production enablement.
5. Confirm Google Ads / Meta retargeting stays **OFF** until consent mode & conversion volume meet requirements.

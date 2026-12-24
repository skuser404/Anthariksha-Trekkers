# 64 · Analytics and Measurement Architecture

**Phase 4**, Digital Growth, Analytics, Revenue Optimisation and Customer Acquisition
**Prepared:** 25 Dec 2026, by Claude. Read-only. No tracking was installed, no consent or CSP setting changed, nothing published.
**Builds on:** docs 10, 14, 25, 32, 40 (analytics plans), 52 §3 and the `kpi_framework.csv` (measurement), 57 (management KPIs), and Antigravity's in-progress `src/lib/analytics.js` (02:36 IST, 25 Dec, uncommitted).

Evidence labels: **CODE / SCHEMA / LIVE / DOC / AGENT / OWNER / PROPOSED**, as in [business-operations/54](../business-operations/54_BUSINESS_OPERATING_MODEL.md) §0.

## 1. Verified baseline

| Item | State | Evidence |
|---|---|---|
| Google Search Console | Property verified. Only exports so far: 34 clicks / 123 impressions (13–18 Dec 2026) and Coverage of 65 indexed / 193 not indexed (to 18 Dec) | DOC 21, 44; xlsx export 23 Dec |
| GA4, GTM, Google Ads, Meta Pixel | **None installed** | CODE: no tag in `index.html` or `src/` |
| CSP | `script-src 'self'`; `connect-src 'self' https://*.supabase.co wss://*.supabase.co`. Any third-party tag is blocked until the CSP changes | CODE `vercel.json` |
| Consent | Categories necessary / functional / analytics / marketing, versioned; banner live | CODE `src/lib/consentCore.js` |
| Analytics foundation | 14 named events, allow-listed properties, PII key/value scrubber (e-mail, phone, PAN, Aadhaar-like numbers, cards, tokens), 3-second dedupe, UTM extraction, local buffer only. **No vendor, no network call, not imported by any page yet** | CODE `src/lib/analytics.js` (AGENT, in progress); test `scripts/test_phase3b_phase4.mjs` #04 |
| Lead source on records | **None.** `booking_enquiries` and `bookings` have no source, UTM or landing-page column. `source_enquiry_id` only links a booking to its enquiry | SCHEMA (all migrations searched) |
| Contact channel | `preferred_contact_channel` (WhatsApp / e-mail) on enquiries | SCHEMA 68/70 |
| First-party funnel data | Enquiries, booking requests, stages, payments, cancellations, refunds, campaigns/coupons, all in Postgres with 20 reports | SCHEMA 62/70/76 (staging) |
| Traffic, sessions, conversion rates | **No data exists.** None is estimated here | — |

**Conclusion.** Booking and enquiry *outcomes* are already measured first-party in the database (staging). What is missing is (a) **where each enquiry came from** and (b) **on-site behaviour before the enquiry**.

## 2. Recommended architecture (staged)

| Stage | What | Why | Third party? | Needs |
|---|---|---|---|---|
| **M1: first-party attribution** (recommended first) | Capture `utm_*`, first landing path, referrer domain (not the full URL) and `entry_surface` at session start (sessionStorage), and attach them to the enquiry and booking-request RPC payload. Store them on `booking_enquiries` (new columns). WhatsApp click-outs get a source code in the prefilled text (doc 10 Stage 2, D-16) | Answers "which channel produces enquiries and bookings" with no tracking script and no cookie banner change. Necessary-category, functional data tied to a request the customer chose to send | No | Antigravity: migration + RPC field (AG-GR-01); owner approval of privacy-notice wording (**D-G2**) |
| **M2: first-party event log** | `analytics.js` sends allow-listed events, **only with analytics consent**, to a Supabase RPC `track_event` (rate-limited, no IP stored, a hashed day-session id, no user id) into `web_events` with a 13-month retention | Funnel steps (trek view → booking initiated → submitted) without Google or Meta. CSP already allows Supabase | No | AG-GR-02; privacy-policy update; owner approval (D-G2) |
| **M3: Google Search Console** | Weekly export routine (owner) or the Search Console API to a sheet (approval needed for API credentials) | Organic queries, pages, CTR | Google (already verified) | D-02 |
| **M4: GA4 (optional)** | Only if the owner wants Google's audience and attribution reports. Load **after** analytics consent, with Consent Mode v2 denied by default; mirror the same event names; IP anonymised by default in GA4 | Benchmarking and Ads integration | Google | CSP change (`script-src` + `connect-src` for Google domains), subprocessor register, cookie policy update, owner approval (D-G1) |
| **M5: GTM** | **Not recommended.** One developer-maintained codebase; GTM adds a second, unreviewed code path, and CSP would need `unsafe-eval`-style allowances for custom HTML tags | — | — | — |
| **M6: Google Ads conversion tag** | Only when a Search campaign is approved (doc 68). Prefer importing the GA4 key event "booking_request_submitted" or uploading offline conversions (confirmed bookings) over a page tag | Paid measurement | Google | D-G1 + D-G3 |
| **M7: Meta Pixel / CAPI** | **Not justified now.** No paid Meta activity is approved, and the audience is reachable organically on Instagram. Revisit only with an approved Meta campaign; marketing consent required | — | Meta | D-G4 |

**Privacy-conscious alternative to GA4.** M1 + M2 give channel → enquiry → booking → revenue from data the business already holds. A hosted privacy-first tool such as Plausible, or a self-hosted one such as Umami, is an alternative for page analytics. Either still needs CSP and subprocessor changes, so M2 is simpler.

## 3. Event specification

Event names follow `ANALYTICS_EVENTS` in `src/lib/analytics.js`, so nothing is renamed. Common properties: `page_path` (path only, query stripped), `trek_slug`, `region`, `source_surface`, UTMs (from session, M1).

**Source matters.**
- **Browser** events are behaviour.
- **Server** events are business truth, fired once from the database by RPC or trigger.

Payment, confirmation, cancellation, refund and feedback must be **server** events, never browser events. Staff confirm bookings, and a browser cannot know that a payment was verified.

| # | Business event | Event name | Trigger | Key parameters (allow-listed) | Source | Consent | Dedupe | Validation |
|---|---|---|---|---|---|---|---|---|
| 1 | Homepage visit | `page_view` (path `/`) | Route render complete | page_path | Browser | analytics | One per route change (SPA) | Playwright: one event per navigation; none before consent |
| 2 | Trek detail view | `trek_detail_view` | Trek page or modal visible ≥ 1 s | trek_slug, region, package_variant | Browser | analytics | Per trek per session | Same |
| 3 | Search and filtering | `search_filter` | Filter applied (debounced 800 ms) | filter_key, result_count | Browser | analytics | Debounce | Unit: no free-text search terms sent (they could contain PII) |
| 4 | Enquiry button click | `enquiry_initiated` | Booking / enquiry modal opened | trek_slug, source_surface | Browser | analytics | 3 s window | — |
| 5 | WhatsApp enquiry click | `whatsapp_cta_click` | Click on a `wa.me` link | trek_slug, source_surface | Browser | analytics | 3 s | Link carries a source code (M1) even without consent |
| 6 | Booking initiation | `booking_initiated` | First field interaction in the booking modal | trek_slug, package_variant | Browser | analytics | Once per modal open | — |
| 7 | Participant details submission | `participant_details_completed` | Traveller step valid | traveller_count | Browser | analytics | Once per modal open | No names, ages or contacts in the payload (scrubber + allow-list) |
| 8 | Booking request submitted (**primary conversion**) | `booking_request_submitted` (**add** to the allow-list) | RPC success returns enquiry_ref | trek_slug, traveller_count, amount_band | Browser **and** server (enquiry row + M1 source) | analytics (browser); server row needs none | Keyed on enquiry id | Count equals new `booking_enquiries` rows |
| 9 | Payment initiation | `payment_initiated` | Gateway order created | amount_band | Server (`payment_gateway_orders`) | — | Order id | Only once online payments are live (step 60) |
| 10 | Successful verified payment | `payment_verified_success` | `booking_payments` row → verified | amount_band, payment_stage | **Server only** | — | Payment id | Equals the verified ledger |
| 11 | Booking confirmation | `booking_confirmed` | Booking status → confirmed (`booking_status_history`, step 112) | trek_slug, traveller_count | **Server only** | — | Booking id | Equals the K-02 count |
| 12 | Booking abandonment | `booking_abandoned` | Modal closed after `booking_initiated` without submit, or 30 min idle | step (last completed) | Browser | analytics | Once per modal open | Never fires after a submit |
| 13 | Cancellation | `booking_cancelled` | Cancellation approved | policy tier, notice band | **Server only** | — | Cancellation id | Equals the cancellations report |
| 14 | Refund | `refund_processed` | Refund → refunded | amount_band | **Server only** | — | Refund id | Equals the refunds report |
| 15 | Feedback submission | `feedback_submitted` | Review submitted | rating band (only after moderation rules) | **Server only** | — | Review id | Equals review rows |

**Never sent anywhere:** names, e-mails, phone numbers, PAN, Aadhaar or other ID numbers, payment references, card or UPI details, free-text notes, exact amounts (bands only, for example `<2k`, `2–5k`, `5–10k`, `>10k`), or user ids to third parties. `analytics.js` already rejects most of these. Add a test that `page_path` query strings are stripped.

## 4. UTM management

- Register: [templates/utm_register.xlsx](templates/utm_register.xlsx), with a formula that builds each tagged URL.
- Rules:
  - lower-case only;
  - `utm_source` = platform (instagram, facebook, youtube, linkedin, pinterest, whatsapp, gbp, google, meta, email, partner-<name>);
  - `utm_medium` = organic-social / social-paid / cpc / email / referral / organic-local / messaging;
  - `utm_campaign` = `<yyyy-mm>_<topic>`;
  - `utm_content` = post id or creative id.
- Every link in a bio, post, GBP post, partner page or campaign must come from the register. Internal links never carry UTMs.

## 5. Validation plan (before any number is reported)

1. **Staging test-mode run:** one scripted journey per event; assert one event each and zero before consent.
2. **Tie-out:**
   - `booking_request_submitted` (browser) vs new enquiry rows (server). Tolerated gap = consent refusals; a larger gap signals a bug.
   - Server events vs the doc 60 reports: exact match required.
3. **PII test:** a fuzz payload containing an e-mail, phone or PAN in every property is dropped (`scripts/test_phase3b_phase4.mjs` #04 covers part of this).
4. **Dedupe test:** double-click and StrictMode double-mount produce one event.

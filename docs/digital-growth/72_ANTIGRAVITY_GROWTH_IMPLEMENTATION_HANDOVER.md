# 72 · Antigravity Growth Implementation Handover

**For:** Antigravity (engineering). **From:** Claude, 25 Dec 2026.
**Scope:** specification only. Claude changed no code.

**Every task is gated:**
- no third-party script, tracking activation, CSP change, migration on a hosted database, message send or ad spend without the named owner approval;
- all SQL goes to `PENDING_EXECUTION/` as new numbered steps (after 113), each with rollback and verification files, per the existing convention.

**Related handover:** [business-operations/62](../business-operations/62_ANTIGRAVITY_IMPLEMENTATION_HANDOVER.md) (AG-113-FIX, AG-DASH, AG-SEC, AG-OPS). Several growth tasks depend on it.

## 1. Do not rebuild: review of the existing analytics foundation

`src/lib/analytics.js` (02:36 IST, 25 Dec, uncommitted) and test #04 in `scripts/test_phase3b_phase4.mjs` are a good base.

**Keep:**
- the consent check on every call;
- the allow-list plus PII key/value scrubber;
- dedupe;
- UTM extraction with the PII filter;
- local-only buffer;
- the test asserting no GA, GTM or Pixel in `index.html`.

Corrections before it is wired to any page:

| # | Finding | Evidence | Required change |
|---|---|---|---|
| AN-1 | Server-truth events are in the **browser** list: `payment_initiated`, `payment_verified_success`, `booking_confirmed`, `booking_cancelled`, `refund_processed`, `feedback_submitted`. A browser cannot know a payment was verified or a booking confirmed by staff | CODE `ANALYTICS_EVENTS` | Split into `BROWSER_EVENTS` (1–8, 12 in doc 64 §3) and `SERVER_EVENTS` (9–11, 13–15). `trackEvent()` rejects server events with `reason: 'server_only_event'`. Server events are emitted from the database (AG-GR-02) |
| AN-2 | The primary conversion `booking_request_submitted` is missing | CODE | Add it to `BROWSER_EVENTS`; fire only on RPC success, with `dedupKey = enquiry id` (the id itself is **not** sent) |
| AN-3 | `page_path` is not normalised: query strings and hashes pass (for example `?place=…`, `?ref=…`). Only e-mail, phone and PAN-like values are caught | CODE `sanitizeAnalyticsPayload` | Strip `?…` and `#…`. Replace any path segment matching a booking or enquiry reference pattern with `:ref` |
| AN-4 | `amount_band` accepts numbers, so an exact amount can be sent | CODE (numbers bypass the value check) | Enum: `lt2k`, `2to5k`, `5to10k`, `gt10k` |
| AN-5 | Not imported by any page, so no events fire | CODE (grep) | Correct for now. Wire it under AG-GR-04 only after AN-1..AN-4 |
| AN-6 | Test #04 does not cover AN-1..AN-4 | TEST | Add the cases listed under AG-GR-04 |

## 2. Task list

**Priorities:**
- **P1:** before any growth spend or campaign.
- **P2:** next.
- **P3:** after the basics.
- **P4:** optional.

---

### AG-GR-01 · First-party attribution (M1) · P1
- **Objective:** know which channel produced every enquiry and booking, without third-party tracking.
- **Status:** PROPOSED. No source columns exist (SCHEMA, all migrations searched).
- **Requirement:**
  - On the first page load of a session, store `{utm_source, utm_medium, utm_campaign, utm_term, utm_content, landing_path, referrer_domain, entry_at}` in `sessionStorage`. Use the existing `extractUtmAttribution`. `referrer_domain` is the host only. `landing_path` is normalised as AN-3.
  - The booking request and enquiry RPC payloads carry an `attribution` object.
  - The server validates it: lower-case, ≤ 80 characters, allow-listed keys, PII regex reject.
  - The server stores it on `booking_enquiries` as new nullable columns `src_utm_*`, `src_landing_path`, `src_referrer_domain`, plus `src_channel` derived server-side: organic / organic-social / referral / direct / cpc / social-paid / email / messaging / unknown.
  - WhatsApp click-out links append a short source code to the prefilled text (for example `[ig-2027-01_bio]`).
- **Frontend:** `src/lib/attribution.js` (new); `BookingModal.jsx` payload; `integrations.js` WhatsApp URL builder.
- **Backend:** new step 114 (additive columns + RPC parameter) + 114R / 114V.
- **Data:** see the columns above. Bookings inherit through `source_enquiry_id`.
- **Privacy / security:** necessary-purpose data tied to a customer-initiated request. No cookie; session storage only; no IP; no full referrer URL. Privacy-policy sentence (D-G2).
- **Acceptance:** an enquiry from `?utm_source=instagram&utm_medium=organic-social&utm_campaign=2027-01_bio` stores those values. Payloads with an e-mail in any UTM are dropped field by field. Old clients without `attribution` still succeed.
- **Tests:** unit (normalisation, PII reject); SQL verification (columns, constraint, RPC); Playwright (full flow on staging).
- **Dependencies:** none (CRO-01 / AG-GR-03 should send the same object).
- **Owner approval:** D-G2 (privacy wording); H-1 for staging SQL.

### AG-GR-02 · First-party event log (M2) · P2
- **Objective:** funnel steps without Google or Meta.
- **Status:** PROPOSED.
- **Requirement:**
  - `web_events(id, day_session_hash, event, props jsonb, created_at)`.
  - RPC `track_event(p_event, p_props, p_session_hash)`: security definer; anon allowed; rate-limited per session hash (for example 120 per hour); allow-list enforced **server-side** (the same list as AN-1); props size ≤ 1 KB.
  - `day_session_hash` is a random id per tab per day, created client-side. Never derived from IP or user id.
  - Retention job: delete rows older than 13 months.
  - Server events (doc 64 §3 #9–11, 13–15) are inserted by triggers on the existing tables (`booking_payments`, `booking_status_history`, `cancellations`, `refunds`, reviews) with **no personal data**, only ids hashed and bands.
- **Frontend:** `analytics.js` sink (after consent) → RPC; batching and back-off.
- **Backend:** step 115 + R/V.
- **Privacy / security:** analytics consent required for browser events; RLS: insert via RPC only, select for `analytics.view`.
- **Acceptance:** no row is written without consent; server events match the doc 60 reports exactly over a test period.
- **Tests:** RLS tests (anon cannot select); rate-limit test; tie-out test.
- **Dependencies:** AN-1..AN-4.
- **Owner approval:** D-G2, H-1.

### AG-GR-03 · Guest enquiry path, no account (CRO-01) · P1
- **Objective:** remove the sign-in wall before a first question.
- **Status:** PROPOSED. Sign-in is currently forced (CODE `BookingModal.jsx` ≈ L153–167).
- **Requirement:**
  - "Ask about this trek" form: name, WhatsApp number, preferred date, travellers, message (≤ 500), service-consent checkbox.
  - Submits to a new RPC `submit_guest_enquiry` that creates a `booking_enquiries` row with `request_kind='enquiry'` and attribution (AG-GR-01).
  - Spam guard: honeypot field, a per-number and per-session rate limit (re-use the step 98 guest rate-limit pattern), length limits.
  - "Request booking" keeps the signed-in flow.
- **Privacy / security:** minimum fields. Phone stored as the existing enquiry fields. No marketing opt-in pre-ticked.
- **Acceptance:** guest enquiry appears in the admin enquiries list with source; 6th submission in an hour from the same number is rejected; signed-in path unchanged.
- **Tests:** unit + SQL + Playwright (mobile).
- **Dependencies:** AG-GR-01.
- **Owner approval:** D-G5.

### AG-GR-04 · Wire browser events · P2
- **Objective:** fire the doc 64 §3 browser events.
- **Status:** PROPOSED (foundation exists).
- **Requirement:**
  - Instrument these events: `page_view` (router), `trek_detail_view`, `search_filter` (debounced; `filter_key` and `result_count` only, never free text), `enquiry_initiated`, `whatsapp_cta_click`, `booking_initiated`, `participant_details_completed`, `booking_request_submitted`, `booking_abandoned`.
  - Abandonment fires on modal close after initiation without submit, once.
- **Tests (add to #04):**
  - server-only events rejected (AN-1);
  - query string stripped (AN-3);
  - numeric `amount_band` rejected (AN-4);
  - no event before consent;
  - one event per navigation;
  - `booking_abandoned` never after a submit.
- **Dependencies:** AN-1..AN-4. AG-GR-02 is needed for events to leave the browser.
- **Owner approval:** D-G2.

### AG-GR-05 · Offline conversion export (for Google Ads) · P3
- **Objective:** optimise Search campaigns on **confirmed** bookings without a page tag.
- **Status:** BLOCKED (no campaign approved).
- **Requirement:**
  - Capture `gclid` with the attribution object **only when marketing consent is granted**.
  - Admin export (MFA + `analytics.export`, audited) of confirmed bookings with `gclid`, conversion time and net value band, in Google's offline-conversion CSV format.
- **Privacy:** no e-mail or phone in the export (no enhanced conversions unless separately approved).
- **Owner approval:** D-G1, D-G3.

### AG-GR-06 · Marketing lifecycle controls · P2
- **Objective:** enforce consent, suppression, frequency and quiet hours for every marketing message (doc 69 §3).
- **Status:** PARTIALLY COMPLETE. Consent events, the STOP keyword and suppression exist (SCHEMA step 68, staging). There is no frequency cap, no quiet-hours rule, and no automation key on `notification_jobs` (doc 62 review).
- **Requirement:**
  - Add `purpose`, `campaign_id`, `automation_key` and `scheduled_for` to `notification_jobs`.
  - Before enqueue **and** before dispatch, check: latest consent event for (recipient hash, channel, marketing) = granted; not in `marketing_suppression_list`; marketing count in the rolling 30 days < the cap setting; current IST time inside the allowed window, else reschedule.
  - Every marketing template includes an unsubscribe line.
- **Privacy / security:** settings editable by super_admin only, audited.
- **Acceptance:** a test recipient with withdrawn consent is never queued; a third message in 30 days is held; a 21:30 IST job is moved to the next morning.
- **Tests:** SQL unit tests per rule.
- **Dependencies:** AG-AUT-01 (doc 62).
- **Owner approval:** D-A1 (quiet hours, cap).

### AG-GR-07 · Media consent per traveller · P3
- **Requirement:** `booking_travellers.media_consent` (`granted` / `declined` / `unknown`, default `unknown`) collected at traveller-details time (separate, not pre-ticked), shown on the trek-lead manifest. Guardian consent is required for minors.
- **Acceptance:** the manifest shows the flag; an export of photo-consented travellers is impossible without bookings.view.
- **Owner approval:** D-20.

### AG-GR-08 · Two-step booking form; emergency contact moved (CRO-02, CRO-11) · P2
- **Requirement:**
  - Step 1 "Trip": date, package, travellers. Step 2 "You": contact and consents.
  - Emergency contact moves to the traveller-details or ticketing stage. Ticket issue stays blocked without it (existing operations rule).
  - Values are kept between steps; focus moves to the step heading.
- **Tests:** a11y (axe) + Playwright mobile; `booking_abandoned{step}` correct.
- **Owner approval:** none beyond release.

### AG-GR-09 · Permit explainer + wording guard (CRO-05) · P1
- **Requirement:**
  - A `PermitNotice` component on every trek that has a row in the existing `trek_permits` catalogue (SCHEMA; no new flag needed) with owner-approved copy and the official portal link.
  - CI grep test: no "guaranteed slot", "confirmed permit" or "100% booking" strings in `src/` or `public/`.
- **Owner approval:** D-F2 (no-slot rule), copy.

### AG-GR-10 · Group enquiry path (CRO-07) · P3
`source_surface=group` on the guest enquiry form with group-size and organisation-type fields (no extra PII). Owner approval: D-36.

### AG-GR-11 · Notify-me for "Opening Soon" treks (CRO-09) · P3
WhatsApp opt-in recorded as a `communication_consent_events` marketing grant scoped to the trek. One message when dates open, through AG-GR-06 controls. Owner approval: D-A1.

### AG-GR-12 · Share-with-group link (CRO-12) · P3
Native share / WhatsApp share of the trek URL with UTM from the register (`whatsapp / messaging / 2027-01_share`). No PII in the URL.

### AG-GR-13 · Referral codes (doc 69 §4) · P3
Generate per-customer codes through the existing coupon tables and RPCs, with reward on the friend's **completed** trek, a yearly cap and audit. Owner approval: D-G7.

### AG-GR-14 · Growth reporting · P2
- **Requirement:**
  - **(a)** Coded `closed_reason_code` on `booking_enquiries` (spam, duplicate, non_trip, price, dates, permit_unavailable, no_response, booked_elsewhere, other) alongside the existing free-text `closed_reason`.
  - **(b)** `first_response_at`, set by the first staff action in `booking_enquiry_events`.
  - **(c)** Admin "Growth" view: doc 71 panels, aggregates only, "No data yet" when empty, source date on each tile.
  - **(d)** Report `growth_channel_monthly` (enquiries, qualified, bookings, net booking value, verified cash, by `src_channel`) via `admin_operations_report`, MFA + export audit.
- **Acceptance:** channel report totals equal the bookings report totals for the same filter (tie-out like AG-REP-07).
- **Dependencies:** AG-GR-01.

### AG-GR-15 · Quick wins already specified elsewhere · P1
Do not duplicate:
- legal-page placeholder Playwright test (CRO-03): zero `[CONFIGURABLE` / `[PENDING` strings once D-F2 / D-F4 are set;
- TS-26 / TS-27 sticky CTA;
- TS-09 / TS-10 internal links;
- TS-05 / TS-14 og:image;
- commit `scripts/quality_gate.mjs` + `test_seo_42` (TS-21).

### AG-GR-16 · GA4 with Consent Mode (optional) · P4
- **Status:** BLOCKED.
- **Requirement:**
  - Load `gtag` only after analytics consent, with default denied.
  - Mirror the browser event names; IP not stored by GA4 by default.
  - CSP: add only the exact Google domains needed to `script-src` / `connect-src`.
  - Subprocessor register + cookie policy update.
- **Owner approval:** D-G1. Recommended only if the owner wants Google audience reports or Ads integration beyond AG-GR-05.

## 3. Suggested order

1. AN-1..AN-4.
2. AG-GR-01, AG-GR-03, AG-GR-09, AG-GR-15. These are P1, and AG-GR-01 and AG-GR-03 share one migration step.
3. AG-GR-14, AG-GR-08, AG-GR-04, AG-GR-02, AG-GR-06.
4. P3 tasks, as their owner decisions arrive.
5. AG-GR-16 only if approved.

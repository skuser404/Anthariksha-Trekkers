# 73 · Growth Owner Approvals and Acceptance (Phase 4)

**Prepared:** 25 Dec 2026, by Claude.

**What was not done:**
- No tracking installed.
- No consent or CSP setting changed.
- No content published or scheduled.
- No messages sent.
- No ad spend.
- No prices changed.
- No code modified.
- Nothing committed.

**Customer data:** no customer data was accessed. Only public live pages were read.

## 1. Verdict

**Measurement is the bottleneck, not ideas.** The business can measure booking *outcomes* in its database: staging has the full model, production a simpler one. It cannot tell **where any enquiry came from**, because no source, UTM or landing-page field exists anywhere (doc 64 §1). Search Console holds the only traffic figures: 34 clicks and 123 impressions over 13–18 Dec 2026.

**Three conversion blockers are verified:**
1. **A sign-in is required before a visitor can even ask a question.** Evidence: CRO-01, CODE.
2. **About 20 placeholders on the live cancellation policy.** Evidence: CRO-03, LIVE.
3. **No reply-time promise.** Evidence: CRO-04.

**What to do first:**
1. Fix those blockers.
2. Add first-party attribution (AG-GR-01).
3. Run the SEO and content backlog.
4. Only then consider paid tests.

**Paid spend recommendation:** stay at ₹0 for now (doc 68).

**Competitors** sell the same Kudremukh / Netravati weekends at about ₹2,400–4,600 on public listings. Several of them use event marketplaces we don't use. The 2026 Aranya Vihaara permit regime is the biggest market change (doc 70).

## 2. Completion with defined denominators

**Phase 4 capability requirements** (classification from the brief):

| Domain (denominator) | VERIFIED COMPLETE | PARTIALLY COMPLETE | PROPOSED | OWNER APPROVAL REQUIRED | BLOCKED | Doc |
|---|---|---|---|---|---|---|
| Measurement events (15) | 1 (booking confirmed: production `bookings.status`) | 13 (8 browser events named in `analytics.js` but not wired, no sink; booking-request submission exists as a server row but its browser event is missing; verified payment, cancellation, refund and feedback records exist on staging only) | 0 | 0 | 1 (payment initiation: online payments, step 60, pending) | 64 §3 |
| Measurement capabilities (6: consent gating, GSC, M1 attribution, M2 event log, GA4, Ads conversions) | 2 (consent categories; GSC property) | 0 | 2 | 1 (GA4) | 1 (Ads conversions: no campaign) | 64 §2 |
| CRO items (12) | 0 | 0 | 5 | 6 | 1 (CRO-10: reviews pending) | 65 |
| SEO backlog (15) | 0 | 1 (TS-21: wired, uncommitted) | 3 | 9 | 2 (TS-20 release, TS-03 export) | 66 §1 |
| Content calendar items (21) | 0 | 1 (W14 draft ready) | 11 (briefed) | 0 | 9 | 66 §2–3 |
| Social / local platforms (7) | 3 (Instagram, LinkedIn, WhatsApp number exist) | 0 | 0 | 4 (Facebook, YouTube, Pinterest, GBP) | 0 | 67 §1 |
| Paid campaigns (6) | 0 | 0 | 0 | 0 | 6 (gates G-A..G-D unmet) | 68 |
| Lifecycle journeys (8) | 0 | 0 | 4 | 4 | 0 | 69 §3 |
| Growth KPIs (15) | 3 (G-03..05 from Search Console) | 5 | 7 | 0 | 0 | 71 |
| Engineering tasks (16 AG-GR) | 0 | 2 (AG-GR-06, AG-GR-15) | 12 | 0 | 2 (AG-GR-05, AG-GR-16) | 72 |
| **Total (121)** | **9 (7.4 %)** | **22 (18.2 %)** | **44 (36.4 %)** | **24 (19.8 %)** | **22 (18.2 %)** | — |

**Claude's Phase 4 deliverables (16 = 10 docs + 6 workbooks): 16 of 16 created.**
- That is a documentation measure.
- No traffic, ranking, enquiry, conversion or revenue figure was invented anywhere in docs 64–73 or the workbooks.

## 3. Owner approvals required

| # | ID | Decision | Unblocks |
|---|---|---|---|
| 1 | **D-F2** (doc 63) | Cancellation tiers, or an honest interim sentence on the live policy page | CRO-03, CRO-05, every campaign |
| 2 | **D-G5** | Allow guest enquiries without an account (rate-limited) | CRO-01, AG-GR-03 |
| 3 | **D-G2** | Approve first-party attribution and event log, plus the privacy-policy sentence (no third parties) | AG-GR-01, -02, -04 |
| 4 | **D-O3** (doc 63) | Reply-time target that can actually be met | CRO-04, G-15 |
| 5 | **D-31 / D-12** | Fares and inclusions (database = page) | CRO-08, ads, comparison row |
| 6 | **D-02** | Fresh Search Console exports (Performance + Coverage), weekly | TS-03, G-01..05 |
| 7 | **D-03 / D-10** | Skandagiri suspension; Kumara Parvatha overnight rule | Page copy, campaign eligibility |
| 8 | **D-19 / D-14** | Verify Google Business Profile; confirm which Facebook / YouTube / Pinterest accounts exist or should be created | Doc 67 |
| 9 | **D-38 / D-20 / D-23** | Post approvals; real photos with consent; review programme | Social pipeline, CRO-10 |
| 10 | **D-A1** (doc 63) | Marketing quiet hours and monthly frequency cap (proposed 09:00–20:00 IST, ≤ 2 per channel per month) | AG-GR-06, doc 69 |
| 11 | **D-G7** | Referral programme: reward, cap, combinability | AG-GR-13 |
| 12 | **D-G8** | List departures on event marketplaces (Playo, Meetup, District, Logout): yes / no; fees; terms | Doc 70 §3 |
| 13 | **D-G3** | Paid search: account, billing, S1 budget. **Only after** gates G-A..G-D | C1–C3, C6 |
| 14 | **D-G4** | Meta ads + Pixel / CAPI + marketing-consent update | C4, C5 |
| 15 | **D-G1** | GA4 + Consent Mode + CSP change (optional) | AG-GR-16, AG-GR-05 |
| 16 | **D-G6** | Post scheduling: manual or a platform's native scheduler | Doc 67 |
| 17 | **D-G9** | Kannada-language content: yes / no; who writes and reviews | Doc 70 §4 |
| 18 | **D-G10** | Growth targets, set after one quarter of baseline | Doc 71 |
| 19 | **D-24 / D-29** | "Certified" wording; operating facts for guides | W14, W17, W18 |
| 20 | **H-1 / C-2** | Staging SQL rollout and release scoping | Everything engineering |

## 4. Priority backlog (growth)

| Rank | Item | Who |
|---|---|---|
| 1 | D-F2 decision, or interim policy text; remove placeholders (CRO-03) | Owner |
| 2 | Fix the `analytics.js` findings AN-1..AN-4 before wiring | Antigravity |
| 3 | AG-GR-01 attribution + AG-GR-03 guest enquiry (one migration step) | Antigravity, after D-G2 / D-G5 |
| 4 | AG-GR-09 permit notice + wording guard; AG-GR-15 quick wins (TS-26/27, TS-09/10) | Antigravity |
| 5 | Weekly Search Console export into `growth_kpi_tracker.xlsx` | Owner |
| 6 | Publish W2 (permits), W14 (genuine operator), W1 (hub), W20 (FAQ) after fact checks | Owner approval → Antigravity |
| 7 | Run the weekly social pipeline with `content_production_tracker.xlsx` and the UTM register | Marketing + owner |
| 8 | GBP verification and weekly posts | Owner |
| 9 | AG-GR-14 growth reporting; AG-GR-08 two-step form; AG-GR-04 / -02 events; AG-GR-06 lifecycle controls | Antigravity |
| 10 | Referral programme; marketplace test; then the S1 paid test only if the gates are met | Owner decisions |

## 5. Deliverables

**Docs:**

| Doc | File |
|---|---|
| 64 | [64_ANALYTICS_AND_MEASUREMENT_ARCHITECTURE.md](64_ANALYTICS_AND_MEASUREMENT_ARCHITECTURE.md) |
| 65 | [65_CONVERSION_RATE_OPTIMIZATION_PLAN.md](65_CONVERSION_RATE_OPTIMIZATION_PLAN.md) |
| 66 | [66_SEO_EXECUTION_AND_CONTENT_AUTHORITY_PLAN.md](66_SEO_EXECUTION_AND_CONTENT_AUTHORITY_PLAN.md) |
| 67 | [67_SOCIAL_MEDIA_GROWTH_AND_CONTENT_SYSTEM.md](67_SOCIAL_MEDIA_GROWTH_AND_CONTENT_SYSTEM.md) |
| 68 | [68_PAID_ACQUISITION_AND_CAMPAIGN_STRATEGY.md](68_PAID_ACQUISITION_AND_CAMPAIGN_STRATEGY.md) |
| 69 | [69_CUSTOMER_ACQUISITION_AND_RETENTION.md](69_CUSTOMER_ACQUISITION_AND_RETENTION.md) |
| 70 | [70_COMPETITOR_AND_MARKET_RESEARCH.md](70_COMPETITOR_AND_MARKET_RESEARCH.md) |
| 71 | [71_GROWTH_DASHBOARD_AND_KPI_DICTIONARY.md](71_GROWTH_DASHBOARD_AND_KPI_DICTIONARY.md) |
| 72 | [72_ANTIGRAVITY_GROWTH_IMPLEMENTATION_HANDOVER.md](72_ANTIGRAVITY_GROWTH_IMPLEMENTATION_HANDOVER.md) |
| 73 | this doc |

**Workbooks in [templates/](templates/)** (formulas in blue, assumptions and samples in yellow):

| Workbook | Contents |
|---|---|
| `content_calendar_90d.xlsx` | The 21 content items and 74 social posts from the existing CSVs. Adds gates, days-until and a stage drop-down |
| `campaign_budget_model.xlsx` | Break-even CAC and CPC; scenarios S0–S3. Every input is labelled ASSUMPTION |
| `utm_register.xlsx` | Builds each tagged URL and checks it: domain, format, case and duplicates |
| `growth_kpi_tracker.xlsx` | G-01..G-15 dictionary and log. Only the Search Console baseline is real data; one row is marked SAMPLE |
| `competitor_comparison.xlsx` | 8 cited competitor rows plus our row (left blank for the owner). Calculates price including GST and flags rows due for a recheck |
| `content_production_tracker.xlsx` | Approval gate formula; flags anything scheduled while still blocked |

**Location note:** the brief named `templates/digital-growth/`. These workbooks sit in `docs/digital-growth/templates/`, alongside the Phase 2–3 CSVs.

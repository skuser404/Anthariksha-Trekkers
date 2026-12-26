# 69 · Customer Acquisition and Retention

**Prepared:** 25 Dec 2026, Claude. Plan only. No messages sent, no automation enabled, no customer data exported.
**Builds on:**
- [business-operations/59](../business-operations/59_AUTOMATION_AND_NOTIFICATION_SPECIFICATION.md): service automations A-01..A-11; marketing kept separate.
- [business-operations/61](../business-operations/61_CUSTOMER_EXPERIENCE_AND_RETENTION_AUDIT.md): CX and retention findings.
- docs 64–68.

## 1. What already exists for consent and suppression (verified)

| Mechanism | Evidence | Environment |
|---|---|---|
| `communication_consent_events`: append-only history, channel × purpose (**service** vs **marketing**), granted / withdrawn, hashed recipient, policy version, source (booking form, account settings, WhatsApp STOP keyword, staff on request, unsubscribe link) | SCHEMA step 68 ≈ L400–418 | Staging |
| `customer_contact_preferences.whatsapp_marketing_opt_in`; the STOP keyword withdraws marketing consent and marks queued or held marketing messages `suppressed` | SCHEMA step 68 ≈ L1738–1745 | Staging |
| `marketing_suppression_list` (e-mail, reason, source, timestamp) | SCHEMA step 01 | Staging and production (production recovery 01) |
| Booking form: essential WhatsApp messages separate from offers; neither pre-ticked | CODE `BookingModal.jsx` ≈ L116 | Code |
| Messages `held_disabled` until an owner enables the template; message retention job removes text and full numbers | SCHEMA step 68 | Staging |
| Homepage "Get notified" CTAs → `/offers#newsletter` | CODE `HomepageSections.jsx` ≈ L339 | Form behaviour not verified in this audit |
| Referral programme / codes per customer | **None** (no table) | — |

The consent foundation is good. What is missing is the **marketing lifecycle**: who receives what, when, how often, and who never does.

## 2. Acquisition channel plan (priority order, no spend)

| # | Channel | Role | Main action | Measure (doc 71) | Doc |
|---|---|---|---|---|---|
| 1 | Organic search | Highest-intent demand | SEO backlog + 12 article briefs | G-01..G-05, enquiries `utm_medium=organic` (M1 infers from referrer) | 66 |
| 2 | WhatsApp (inbound) | Main conversation channel | Source codes in prefilled text; reply-time promise (D-O3) | G-15 lead response time; enquiries by source | 64, 65 |
| 3 | Instagram + Reels → WhatsApp / trek page | Discovery for 22–35 Bengaluru audience | Weekly pipeline | G-14; `organic-social` enquiries | 67 |
| 4 | Google Business Profile | Local and brand trust | Verify, weekly posts, review requests | GBP calls / clicks (native); reviews | 67 §5 |
| 5 | Referrals (past customers) | Cheapest trusted channel | Share link + optional referral credit (§4) | G-13 referral rate | — |
| 6 | Partners (homestays, colleges, corporate HR) | Groups | BL list; group enquiry path (CRO-07) | Group enquiries | 51, 65 |
| 7 | Paid search / Meta | Only after gates | S1 test | G-09, G-10 | 68 |

## 3. Lifecycle journeys

**Rule.** Service messages are about the customer's own booking: they are allowed with service consent and governed by doc 59. Marketing messages need **marketing** consent per channel. This table covers marketing and relationship messages only.

| Stage | Trigger (server event) | Message (draft wording owner-approved) | Channel | Consent needed | Frequency control | Suppress when |
|---|---|---|---|---|---|---|
| L1 Enquired, not booked | Enquiry ≥ 72 h old, no booking request, not lost | One helpful follow-up: answers to common questions + "reply if you'd like dates" | WhatsApp (service, about their own enquiry) | Service | **Once** per enquiry | Enquiry closed / lost; customer said no; STOP |
| L2 Abandoned request | Booking request in awaiting_payment > hold expiry (D-O2) | Reminder of hold expiry (service, A-05 in doc 59) | Per doc 59 | Service | Per doc 59 | Paid / cancelled |
| L3 Pre-trip | Departure T-7 / T-1 | Doc 59 A-03/A-04 (service) | WhatsApp / e-mail | Service | Per doc 59 | — |
| L4 Post-trip thanks + review | Departure completed + 24 h (= doc 59 **A-09**, not a second message) | Thanks + photo link (consented) + one review request (same link for all; no incentive) | WhatsApp / e-mail | Doc 59 treats A-09 as transactional-adjacent. Confirm with the owner and legal advice, else treat as marketing | **Once** per trip (A-09: no retry beyond 1) | Complaint or incident open on that booking (**proposed** rule, add to A-09 conditions) |
| L5 Next-trek suggestion | Completed + 21 days | 2–3 treks of a different difficulty or region with open dates | WhatsApp / e-mail | **Marketing** | ≤ 2 marketing messages per channel per month (all campaigns combined) | No marketing consent; STOP / unsubscribe; booking already made |
| L6 Seasonal openings | Owner-launched campaign (e.g. post-monsoon openings) | Dates for treks with confirmed permits | WhatsApp broadcast / e-mail | Marketing | Same cap; quiet hours (D-A1) | Same; plus last message < 7 days ago |
| L7 Dormant | No booking for 12 months | One "still trekking?" message with an easy opt-out | E-mail | Marketing | Once a year | Same |
| L8 Referral | After L4 | "Share with a friend" link (UTM + referral code if §4 approved) | WhatsApp / e-mail | Marketing (if a reward is involved) | Inside the L5 cap | Same |

**Controls.** These are the requirements for AG-GR-06, extending `notification_jobs` / `communication_messages`:
1. **Suppression precedence:** withdrawn consent, the STOP keyword or the e-mail suppression list **always** wins over any campaign, including manual sends.
2. **Global frequency cap:** marketing messages per recipient per channel per rolling 30 days ≤ owner setting (proposed 2). The check runs at enqueue **and** at dispatch.
3. **Quiet hours:** no marketing before 09:00 or after 20:00 IST (proposed; D-A1).
4. **Unsubscribe in every marketing message:** e-mail link, WhatsApp "Reply STOP". Processed automatically (exists for WhatsApp, step 68).
5. **Audit:** every send records template, consent event id and campaign id.
6. **No list buying, no scraping, no adding numbers from WhatsApp groups to broadcast lists.**

## 4. Referral programme (proposed, OWNER APPROVAL REQUIRED, D-G7)

| Element | Proposal |
|---|---|
| Mechanism | Each completed traveller gets a personal code (`REF-<6 chars>`), created through the existing coupon system (coupon RPCs re-check server-side; doc 48) |
| Reward | Owner-set, e.g. a fixed rupee credit on the **next** booking for the referrer once the friend's trek is **completed**. No cash, so no refund gaming |
| Friend benefit | Optional, the same or smaller; shown before payment |
| Limits | Max N rewards per referrer per year; not combinable with campaign prices unless the owner says so |
| Disclosure | Referrers posting publicly should say they get a credit (honest-promotion norms) |
| Data | Store referrer booking id → referee booking id. No contact uploads |
| Measure | G-13 referral rate = bookings with a referral code ÷ all bookings |

## 5. Retention measures (doc 71)

- Repeat customer rate (G-12).
- Referral rate (G-13).
- Review count and average (only once the review programme reaches an owner-set minimum sample; review steps 96–110 are mostly pending, doc 61 CX-10).
- Unsubscribe / STOP rate per campaign (guardrail: pause a campaign whose opt-out rate jumps).

**No retention figures exist yet.** The baseline is the first full quarter after the operations stack reaches production.

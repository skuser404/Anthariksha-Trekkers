# 61 · Customer Experience and Retention Audit

**Phase 3B** · 25 Dec 2026 · Claude. Evidence labels as in [54](54_BUSINESS_OPERATING_MODEL.md) §0, plus **LIVE** (observed on https://antharikshatrekkers.com on 25 Dec 2026 with a read-only browser render).

**Scope.** The journey from enquiry to post-trek feedback. Search-to-trek-page conversion is covered in doc 52 §2 and will be extended in Phase 4 (doc 65). No conversion rates exist (no analytics, doc 49 TS-29), so improvements are stated with the **measure that will prove them**, not with a predicted uplift.

## 1. Findings

| # | Area | Finding | Evidence | Customer impact | Recommendation | Measure | Owner / task |
|---|---|---|---|---|---|---|---|
| CX-1 | **Cancellation confusion** | The live Cancellation & Refund Policy shows about 20 placeholders, including "[CONFIGURABLE FEE]" ×6, "[CONFIGURABLE — owner to set]" ×3, "[PENDING BUSINESS CONFIRMATION]" (several, including the support e-mail and credit validity) and "[PENDING LEGAL REVIEW]". The Booking Policy and Terms also show placeholders, such as the advance/full payment rule and the registered legal entity name | LIVE render; CODE `src/config/cancellationPolicy.js` (`approved: false`) | Customers cannot tell what they would get back; this is a trust and dispute risk | Owner and legal approve the tiers, payment rule, entity name and support e-mail (D-F2, D-F4, D-F6). Until then, replace the placeholders with one plain sentence: "Cancellation charges are confirmed in writing before you pay." Placeholders on a public page are worse than a short honest statement | Cancellation-related grievances (`customer_grievances` category cancellation/refund); pre-booking policy questions on WhatsApp | OWNER (urgent) |
| CX-2 | Confusing booking steps | "Book" creates a **request**. A booking is confirmed only when a coordinator confirms availability, price and payment in writing, and the site takes no payment | CODE `LegalPages.jsx:179, 457`; `BookingModal` → `booking_enquiries` | Customers may believe they have booked | Show a three-step strip in the modal and on the confirmation screen: "1 Request sent → 2 We confirm seats and price (within [OWNER: hours]) → 3 You pay and get your ticket". Send `customer_enquiry_ack` once automation is approved (doc 59 A-01) | Share of requests that reach confirmed; "did I book?" support messages | AG-CX-01 |
| CX-3 | Unclear pricing | Without Transport shows "On enquiry" on 25 of 25 treks. Static and database fares differ (Kyatanamakki ₹3,299 vs ₹4,499; Manali ₹18,999 vs ₹25,999). Inclusions, exclusions and tax are "[PENDING]" in the Terms | AGENT report 100; LIVE Terms | Price distrust; a quote changes at confirmation | D-31 fares; a published inclusions list (D-12); state whether taxes are included (D-F3) | Quote-change rate (quoted ≠ confirmed price) | OWNER |
| CX-4 | Missing information | Trek pages lack verified permit, pickup and grade facts on some treks (doc 50 §4; fact register FV-01..18) | DOC | Questions move to WhatsApp | Owner fact sheet D-29 | Pre-booking WhatsApp questions per booking | OWNER |
| CX-5 | Incomplete notifications | All 33 customer/admin/lead templates exist, but sending is held (`held_disabled`); there is no scheduler | SCHEMA 68; doc 59 | Customers get nothing automatically: no acknowledgement, reminder or refund update | Approve A-01, A-05, A-07, A-08 first (transactional) | Job sent / failed counts; "where is my…" messages | OWNER D-A1; AG-AUT-01 |
| CX-6 | Document submission friction | Traveller details and guardian consent are collected, but there is no reminder when they are missing, and no per-traveller permit tracking (permits must be in each trekker's name with the same photo ID) | SCHEMA; CODE `LegalPages.jsx:192`; Step 113 permits per departure only | Gate refusals; last-minute scrambles | A-03 reminder; per-traveller permit status (AG-OPS-03). Never collect ID images on the site | Bookings complete at T-5; permit failures at the gate | AG-OPS-03/06 |
| CX-7 | Payment recovery | No online checkout and no payment reminders; outstanding balances are visible to staff only | doc 100 §5; SCHEMA 62 receivables | Late payments; seats held unpaid | Deposit rule (D-F6) + A-02 reminders + a hold expiry (doc 55 §5) | Outstanding at T-3; seats released | OWNER; AG-AUT-01 |
| CX-8 | Cancellation / reschedule | The customer can request cancellation and see every refund (fixed). There is **no date change or seat transfer flow**, although the policy text offers transfer before a cutoff that is still unset | AGENT report 100; CODE `cancellationPolicy.js` `transferCutoffHours: null` | Customers cancel instead of moving dates, which loses revenue | AG-OPS-11 transfer/reschedule request; approve the cutoff (D-F2) | Reschedules vs cancellations | AG-OPS-11 |
| CX-9 | Support response gaps | Grievance timelines (48 h / 1 month) are tracked. Enquiries have no first-response timestamp, and the contact inbox has no assignment | SCHEMA 74; doc 55 §11 | Slow replies are invisible | AG-OPS-10 first-response timestamp; daily summary of unanswered items | Median first response; % answered within [OWNER: 2 h] in working hours | AG-OPS-10 |
| CX-10 | Feedback collection gaps | Review system steps 96–110 are mostly pending; there are 0 published reviews on the site (doc 06) | SCHEMA-PENDING; DOC | No social proof; no learning loop | Roll out the review system; A-09 one request per trip, no incentives, no gating | Response rate; reviews per completed departure | H-1; OWNER |
| CX-11 | Trust gaps | No official support e-mail published; legal entity pending; "certified trek leads" claim unverified (D-24) | LIVE Terms; doc 23 | Larger and corporate groups hesitate | D-F4, D-24 | Group enquiries | OWNER |

## 2. Retention: what to build (PROPOSED; in detail in Phase 4, doc 69)

| Mechanism | Rule | Data needed | Status |
|---|---|---|---|
| Completed-trekker recognition | Certificates already exist (steps 92/101/105) | `trek_certificates` | PARTIALLY COMPLETE |
| Next-trek suggestion | One message 7–14 days after a trip, **only with marketing consent** | `user_marketing_preferences`, completed bookings | PROPOSED |
| Repeat-customer flag | A customer with more than one completed booking; shown to staff | bookings | PROPOSED (AG-REP-05) |
| Referral | Referral code or "who referred you" field; reward only if the owner approves and it is disclosed | new field | PROPOSED · OWNER |
| Credit notes | `credit_due_paise` exists on bookings; credit validity is "[PENDING]" on the live policy | SCHEMA; LIVE | OWNER |

## 3. Priority order (customer impact first)

1. **CX-1** policy placeholders (owner, a few hours of decisions).
2. CX-2 request-vs-booking clarity.
3. CX-3 fares and inclusions.
4. CX-5 transactional notifications.
5. CX-7 deposit and reminders.
6. CX-6 permits and details.
7. CX-8 transfer/reschedule.
8. CX-9 response time.
9. CX-10 reviews.
10. CX-11 trust facts.

# 11 — Conversion optimisation

**Prepared:** 22 December 2026 · Applies `conversion-optimization`. No price, policy, consent text, booking RPC or payment change is proposed.

## 1. Conversion definitions (to agree with the owner)

| Conversion | Definition | Measured today? |
|---|---|---|
| Booking request | Successful `customer_submit_booking_request` / `customer_submit_booking_enquiry*` response | Counted in the database only; source unknown |
| Contact message | Row in `contact_messages` | Database only |
| WhatsApp enquiry | Conversation started from a site link | No |
| Confirmed booking | Staff-confirmed booking | Control Room |
| Review submitted | `/review` success | Database |

## 2. Funnel map (verified in code)

`Any page → trek page (/experiences/<slug>, details shown in a dialog after app load) → batch → BookingModal (contact choice, WhatsApp service consent unticked, terms/refund/privacy consents) → request submitted → staff follow-up (WhatsApp/phone) → payment outside the public flow → trip`

## 3. Findings (heuristic; label = observed / reported / hypothesis)

| # | Finding | Label | Impact | Recommendation | Change type |
|---|---|---|---|---|---|
| F1 | Phone LCP 7–8 s on trek/listing pages (lab) | Reported (SEO_10) | Visitors may leave before the CTA | Doc 03 Sprint B | Code |
| F2 | Offer popup auto-opens 1.6 s after load on all public pages | Observed | Interrupts first visit, competes with the trek CTA | Show after scroll/second page, or inline banner on mobile | Owner decision + code |
| F3 | Logo click does nothing on `/` | Observed | Navigation feels broken | Doc 03 Sprint A | Code |
| F4 | Trek page titles promise "Price" — page shows no price | Observed | Expectation mismatch; possible drop-off | Show verified "from" price per batch, or retitle | Owner decision |
| F5 | Permit/guide/ID/pickup details missing or unverified on trek pages | Observed (SEO_09/15) | Buyers compare exactly these (competitor snippets) | Content upgrade (doc 05) | Content |
| F6 | No published genuine reviews on the site; GBP reviews unknown | Observed | Low social proof | Review programme (doc 06) | Process |
| F7 | No official e-mail published; legal entity pending | Observed | Trust gap for larger/corporate groups | Publish official e-mail and entity details | Owner + code/content |
| F8 | WhatsApp is the main close channel but unmeasured | Observed | Cannot see which pages sell | Source codes in prefilled text (doc 10 Stage 2) | Small code |
| F9 | Booking requires many consents (correct legally) | Observed | Some friction | Keep; improve microcopy and grouping only, never pre-tick | Copy only, legal review |
| F10 | Homepage H1 is a slogan | Observed | Unclear value proposition above the fold | Descriptive H1 + slogan as tagline (doc 03 H4) | Code |

## 4. Trust-signal plan (genuine only)

| Signal | Source | Where |
|---|---|---|
| Certified nature guide arrangements (where mandated) | Official SOP + how Anthariksha complies (owner) | Trek pages, guides |
| Real trip photos with consent | Trek leads | Trek pages, gallery |
| Reviews | `/review` and GBP, moderated | Trek pages (after enough genuine reviews) |
| Clear cancellation policy | `/cancellation-refund-policy` | Next to CTA |
| Team | Real roles (published org structure) | `/about` |
| Certificates | `/verify-certificate` exists | Footer/about mention |

## 5. Experiment approach

Traffic level is unknown; small traffic makes A/B tests unreliable. Start with **before/after changes with clear caveats**, one change at a time, measured on: booking requests per 100 trek-page visits (after Stage 3 analytics) or per week (before). Guardrails: refund requests, complaint volume, support load.

## 6. Prioritised CRO backlog

| Order | Item | Depends on |
|---|---|---|
| 1 | F3, F10 (Sprint A) | Approval |
| 2 | F8 WhatsApp source codes | Approval |
| 3 | F5 trek page facts | Trek leads |
| 4 | F2 popup | Owner decision |
| 5 | F1 performance | Sprint B |
| 6 | F4 price display | Owner decision |
| 7 | F6, F7 trust | Owner |

## 7. Checklist before any CRO change ships
- [ ] Conversion definition agreed
- [ ] No dark patterns (fake scarcity, pre-ticked boxes, hidden fees)
- [ ] Consent and legal text unchanged unless legal-reviewed
- [ ] Mobile + keyboard tested
- [ ] `npm run test:site`, `npm run test:hardening` results reported

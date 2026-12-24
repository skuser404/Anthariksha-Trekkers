# 68 · Paid Acquisition and Campaign Strategy

**Prepared:** 25 Dec 2026, Claude. **Strategy only.**
- No ad account touched, no spend, no tag installed.
- No historical ad performance exists, and none is invented.

**Builds on:**
- doc 12: readiness and channel evaluation.
- doc 26: launch gates G1–G6, campaign structures, S0–S3 scenarios, stop rules.

**Recommendation: stay at S0 (₹0) until these gates are met.**
- **G-A:** fares and inclusions are fixed (D-31, D-12).
- **G-B:** the cancellation policy is published (D-F2).
- **G-C:** first-party attribution M1 is live (doc 64), so a paid enquiry can be told apart from an organic one.
- **G-D:** someone answers enquiries within the promised time (D-O3).

Paying for clicks into a page with policy placeholders, or into a sign-in wall (CRO-01, CRO-03), wastes money.

## 1. Unit economics: how much a booking may cost (break-even)

This is the core of the model in [campaign_budget_model.xlsx](templates/campaign_budget_model.xlsx).

```
Contribution per booking (C) = average net booking value per booking − direct cost per booking   (from trek_profitability_model, actual data)
Max affordable CAC           = C × target share (owner sets, e.g. 30 %)                           (ASSUMPTION)
Break-even CPC               = Max CAC × click→enquiry rate × enquiry→booking rate
```

- **None of the inputs is known today.** C comes from the doc 56 profitability workbook once real expenses are recorded.
- The two rates come from a 4-week S1 test plus M1 attribution.
- The workbook ships with **illustrative assumptions in yellow cells marked ASSUMPTION**. They show how the maths works and are **not a forecast**.

**What the illustrative numbers show.**
- With the workbook's placeholder inputs, break-even search CPC = ₹1,600 contribution × 30 % × 3 % × 25 % = **₹3.60**. The placeholder CPC is ₹15.
- So at those rates, search would not pay back.
- The point is not the figures. It is that **the click→enquiry and enquiry→booking rates decide everything**, which is why CRO (doc 65) and attribution (doc 64) come before spend.

## 2. Campaign specifications (all INACTIVE, owner approval required)

| | C1 · Google Search: brand | C2 · Google Search: trek / destination intent | C3 · Google Search: weekend-trek category | C4 · Meta: click-to-WhatsApp (Instagram first) | C5 · Retargeting | C6 · Seasonal bursts |
|---|---|---|---|---|---|---|
| **Objective** | Own brand searches; block resellers | Capture "<trek> trek from bangalore / package" demand | Test generic demand | Reach Bengaluru weekend trekkers with real trip video; start a WhatsApp chat | Bring back trek-page visitors | Peak windows: post-monsoon openings (Oct–Feb), New Year, long weekends |
| **Audience** | People searching "anthariksha trekkers" | Searchers for KW-01, 02, 03, 06, 13 | KW-11, KW-13 | Bengaluru + 25 km, age 21–40, interests trekking / outdoors; exclude existing customers (consented list only) | Site visitors in the last 30 days **with marketing consent** | As C2–C4, limited to treks with open, permitted dates |
| **Landing page** | Home or `/experiences` | The matching trek page (exactly one per ad group) | `/experiences` (W1 hub) | WhatsApp chat (prefilled source code) or the trek page | Last trek viewed | The specific departure page |
| **Targeting / keywords** | Exact + phrase on the brand; negatives: jobs, login | Phrase / exact per trek; negatives: free, solo, government, permit booking, aranya vihaara, job | Phrase: weekend treks from bangalore, 2 day trek near bangalore | Interests + lookalike only from a consented seed list (≥ 100, D-G4) | Consent-based remarketing list | Date-bounded |
| **Conversion event** | `booking_request_submitted` (GA4 import) or offline upload of confirmed bookings | Same | Same | Conversations started (Meta) → enquiries with `utm_source=meta` | Same as C2 | Same |
| **Budget assumption** | Small fixed daily cap; brand clicks are usually cheap. **ASSUMPTION, verify in S1** | Main share of S1 (doc 26: 70 % Google) | Only after C2 shows a positive CAC | Doc 26: 30 % of S1 | Only when audience ≥ the platform minimum | Re-use the S2/S3 envelope, never added on top without approval |
| **Measurement** | Search terms report; enquiries by `utm_campaign` | CAC = spend ÷ confirmed bookings (doc 71 G-09) | Same | Cost per conversation; conversation → enquiry rate (tag chats) | Incremental bookings vs a holdout, if volume allows | Bookings per departure vs the same window last year (once data exists) |
| **Risks** | Paying for clicks that would come anyway | Permit-sold-out dates; ads promising slots | Broad, low-intent clicks | Low-intent likes; WhatsApp workload | Needs a pixel + marketing consent + CSP; privacy risk | Promoting closed or permit-limited dates |
| **Approvals** | D-G3 budget, account, billing | D-G3 | D-G3 | D-G4 (Meta account, CAPI or Pixel, privacy update) | D-G4 + D-G1 + privacy notice | D-G3 + facts per date |

**Ad copy rules:**
- Fares exactly as on the page.
- No "guaranteed permit", no "only N seats" unless computed live, no "certified" until D-24, no "best / No. 1".
- Disclose inclusions.
- Brand name as in the legal entity (D-F4).

## 3. Scenario budgets (labelled assumptions)

| Scenario | Monthly budget | Split | Duration | Purpose | Status |
|---|---|---|---|---|---|
| S0 | ₹0 | — | Now | Organic only until gates G-A..G-D | **Recommended now** |
| S1 test | Owner-set (doc 26 example ₹10,000) | C1 10 % · C2 60 % · C4 30 % | 4 weeks | Learn real CPC, search terms, chat-to-enquiry rate | OWNER APPROVAL REQUIRED |
| S2 grow | Owner-set (example ₹25,000) | Shift to what S1 proved; add C3 only if CAC < Max CAC | 8 weeks | Scale proven ad groups | After S1 review |
| S3 season | Owner-set (example ₹50,000) | C6 on open, permitted departures | Peak windows only | Fill peak departures | After S2 |

The example amounts are doc 26's own illustrations, **not recommendations of spend**.

**Stop rules (from doc 26 §5, kept):**
- Pause an ad group after an owner-set spend with zero enquiries.
- Pause the whole account if refund or complaint rates rise.

## 4. Destination campaigns: which treks are eligible

A trek may be advertised only when **all** of these are true:
1. It is live, with a fare in the database (D-31).
2. It has dated departures.
3. Its permit position is known: CRO-05 wording; Aranya Vihaara treks are advertised only for dates where slots are obtainable.
4. Its static and database facts match (TS-06).

Applied today:
- Skandagiri: **excluded** (D-03 suspension).
- Kumara Parvatha: **excluded** (seasonal closure, D-10).
- Gadaikallu and Bandaje: **excluded** (D-27, D-35).
- The rest need D-31 / TS-06 first.

## 5. Tracking needed before C1–C6 (doc 64)

| Capability | Needed for | Gate |
|---|---|---|
| M1 first-party attribution | All campaigns (C1–C6) | AG-GR-01 |
| Offline conversion upload (confirmed bookings, with `gclid` stored with consent) | C1–C3 optimisation without a page tag | AG-GR-05, D-G1 |
| GA4 + Consent Mode | Optional alternative | D-G1, CSP change |
| Meta CAPI / Pixel | C4 optimisation, C5 | D-G4, CSP, marketing consent |

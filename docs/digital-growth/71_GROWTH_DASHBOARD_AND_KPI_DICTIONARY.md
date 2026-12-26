# 71 · Growth Dashboard and KPI Dictionary

**Phase 4** · 25 Dec 2026 · Claude. Definitions only. **No value is calculated where the data does not exist.**
**Relationship to doc 57:** doc 57 defines the 19 *management* KPIs (bookings, cash, refunds, operations). This doc defines the 15 *growth* KPIs the Phase 4 brief requires. Where they overlap, doc 57's definition governs the booking/cash side; for example G-11 uses doc 56 §2 terms.

Generated from one source (`growth_kpis.json`), the same one that builds [templates/growth_kpi_tracker.xlsx](templates/growth_kpi_tracker.xlsx), so the doc and the workbook cannot drift.

## 1. Availability today (denominator: 15 KPIs)

| Status | Count | Meaning |
|---|---|---|
| Needs new data / spend | 7 | Needs M1/M2 attribution (doc 64), GA4 approval, ad spend, or a referral programme |
| Available now | 6 | Source exists: Search Console exports (real data), owner logs, or tables on **staging** (schema only; real bookings sit in production, which lacks steps 33+, so these become real only after the production package) |
| Partially available | 2 | Some data exists; a field or tagging rule is missing |

**Baseline values that exist (DOC 21):** Search Console 13–18 Dec 2026: 34 clicks, 123 impressions (CTR 27.6 % from those two figures; small sample). No other growth figure exists.

## 2. Dictionary

| ID | KPI | Definition | Formula | Source | Period | Availability | Limitations |
|---|---|---|---|---|---|---|---|
| G-01 | **Organic sessions** | Visits that arrived from an unpaid search engine result. | COUNT(sessions WHERE channel = organic search) | M2 first-party event log (page_view with referrer = search engine) or GA4 if approved | Weekly; monthly trend | Needs M2 or GA4 | Only consented visitors are counted (consent-gated). Not comparable with Search Console clicks. |
| G-02 | **Top landing pages** | Pages where visits start, ranked by entrances and by enquiries they lead to. | COUNT(first page_view per session) GROUP BY page_path; enquiries GROUP BY first_landing_path (M1) | M1 landing path on enquiries (all enquiries); M2 for entrances | Monthly | Needs M1 (enquiry side) / M2 (entrances) | M1 covers every enquiry regardless of analytics consent; entrances only consented visits. |
| G-03 | **Search impressions** | Times a site URL appeared in Google results. | SUM(impressions) from Search Console Performance | Google Search Console export / API | Weekly (Search Console lags ~2 days) | Available (owner export) | Baseline only 13–18 Dec 2026 (123 impressions, doc 21). Anonymised queries are hidden. |
| G-04 | **Search clicks** | Clicks from Google results to the site. | SUM(clicks) from Search Console Performance | Google Search Console | Weekly | Available (owner export) | Baseline 34 clicks (13–18 Dec 2026). Bing not included until TS-30. |
| G-05 | **Search CTR** | Share of impressions that became clicks. | G-04 ÷ G-03 (same period, same filter) | Search Console | Weekly; by page and by query | Available (owner export) | Dominated by position; compare like-for-like pages only. Do not average CTRs across pages. |
| G-06 | **Qualified enquiries** | Enquiries that are real trip interest: not spam, not duplicate, not job/vendor/partnership messages. | COUNT(booking_enquiries) − spam − duplicates − non-trip; by source (M1) | booking_enquiries (status, closed_reason) + M1 source columns | Weekly; monthly | Partially available (count, staging) / Needs coded reasons + M1 (by channel) | closed_reason is free text (step 70), so spam / duplicate / non-trip need a coded reason list (AG-GR-14) and consistent staff tagging. WhatsApp chats that never become a form enquiry are not counted unless logged. |
| G-07 | **Enquiry → booking rate** | Share of qualified enquiries that became a confirmed booking. | COUNT(bookings confirmed WHERE source_enquiry_id IN cohort) ÷ COUNT(qualified enquiries in cohort); cohort = enquiry month | booking_enquiries + bookings.source_enquiry_id | Monthly cohort, read after 60 days | Available (staging) | Cohort-based to avoid >100 % (doc 62 K1). Bookings made without an enquiry are excluded from this rate. |
| G-08 | **Booking conversion (site)** | Share of trek-page visitors who submitted a booking request. | COUNT(booking_request_submitted) ÷ COUNT(sessions with trek_detail_view) | M2 events (consented) or GA4 | Weekly; by trek | Needs M2 or GA4 | Consent-gated on both sides; low traffic makes weekly rates noisy (use 4-week rolling). |
| G-09 | **Customer acquisition cost (CAC)** | Marketing spend per new confirmed booking, by channel. | Spend in channel ÷ COUNT(confirmed bookings attributed to channel, same period) | Ad platform spend (export) + M1 attribution + bookings | Monthly | Needs spend (none) + M1 | Not calculated while spend = 0. Organic CAC would need staff-time costing (not proposed). |
| G-10 | **Paid campaign return (ROAS / contribution return)** | Value returned per rupee of ad spend. | ROAS = net booking value of attributed confirmed bookings ÷ spend; contribution return = (attributed contribution) ÷ spend | M1 + bookings + profitability workbook + ad spend | Per campaign, monthly | Needs spend (none) + M1 + expenses | Use net booking value (after discounts, excluding GST), not gross; use contribution once real expenses exist. |
| G-11 | **Revenue by channel** | Net booking value and cash collected from bookings, split by acquisition source. | SUM(final_amount_paise of confirmed bookings) GROUP BY M1 source; cash: SUM(verified booking_payments) GROUP BY source | bookings + booking_payments + M1 | Monthly | Needs M1 | Booking value ≠ cash ≠ recognised revenue (doc 56 §2). Bookings before M1 go to 'unknown'. |
| G-12 | **Repeat customer rate** | Share of customers with a confirmed booking who had a previous completed trek. | COUNT(distinct customers with ≥2 bookings, the earlier one completed) ÷ COUNT(distinct customers with a confirmed booking), rolling 12 months | bookings (user_id / verified email hash) | Quarterly | Available (staging), once enough history | Guest bookings without an account may split one person into two; matching must use a hashed identifier, never exported emails. |
| G-13 | **Referral rate** | Share of bookings that came from a customer referral. | COUNT(bookings with referral code or 'referred by customer' source) ÷ COUNT(confirmed bookings) | Referral codes (D-G7) or M1 source = referral | Quarterly | Needs referral programme or M1 field | Word-of-mouth without a code is under-counted; an optional 'how did you hear' answer can supplement but is self-reported. |
| G-14 | **Social engagement** | Interactions per post relative to reach, per platform. | (likes + comments + shares + saves) ÷ reach, per post; median per month | Platform native insights (manual weekly log) | Weekly log; monthly median | Available (owner logs; no export yet) | Platform definitions differ; compare within a platform only. Engagement is not a business outcome — pair with UTM enquiries. |
| G-15 | **Lead response time** | Time from enquiry creation to the first staff response. | MEDIAN(first_response_at − created_at) over enquiries in period; also % within target (D-O3) | booking_enquiry_events (first staff event per enquiry) + booking_enquiries.created_at (step 33/70); last_contacted_at holds only the latest contact | Weekly | Partially available (staging); dedicated first_response_at proposed (AG-GR-14) | WhatsApp replies made outside the system are invisible unless staff log them. Measured in working hours once D-O3 is set. |

## 3. Dashboard layout (proposed admin view, AG-GR-14)

| Panel | KPIs | Default filter | Access |
|---|---|---|---|
| Search | G-03, G-04, G-05, G-01 | Last 28 days vs previous 28 | Owner, marketing (analytics.view) |
| Funnel | G-02, G-08, G-06, G-07 | Month, trek | Owner, marketing |
| Channels | G-11, G-09, G-10, G-13 | Month, source/medium | Owner (finance figures need finance.view) |
| Customers | G-12, G-13, G-15 | Quarter / week | Owner, support lead |
| Social | G-14 | Month, platform | Marketing |

**Rules:**
- **Aggregates only.** No names, phones or e-mails on growth panels. Drill-down to bookings needs bookings.view and is audited.
- Each tile shows its source and "data from <date>". A tile with no data says **"No data yet"**, never 0.
- **Period comparisons** require the same day-count and the same consent conditions.
- **Targets:** none are set here. The owner sets targets after one full quarter of baseline (D-G10).

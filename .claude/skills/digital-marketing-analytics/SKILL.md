---
name: digital-marketing-analytics
description: Digital marketing analytics for Anthariksha Trekkers — measurement plans, KPI definitions, Google Search Console analysis, privacy-compliant consent-gated analytics design, UTM conventions, funnel and campaign reporting from owner-provided exports or first-party Supabase aggregates. Use when planning tracking, interpreting Search Console/Instagram/booking data, building a marketing report, or evaluating whether to add an analytics tool.
---

# Digital Marketing Analytics — Anthariksha Trekkers

## Purpose

Measure marketing honestly: clear definitions, consented data collection, and reports built only from real data with stated sources.

## Project context

- **No analytics tag is installed today.** No analytics ID is stored in the repo (`docs/seo/SEO_07_SEARCH_CONSOLE_SETUP_GUIDE.md`).
- The CSP in `vercel.json` allows scripts from `'self'` only and `connect-src` to Supabase only — a third-party analytics script would currently be blocked.
- Consent framework exists: `src/lib/consent.js` (`COOKIE_CATEGORIES`, `hasConsent`, `runWithConsent`) and `src/components/CookieConsent.jsx` with `analytics` and `marketing` categories.
- Privacy documentation: `docs/SUBPROCESSOR_REGISTER.md`, `docs/PRIVACY_SDK_AUDIT.md`, `docs/DATA_RETENTION_POLICY.md`, privacy-policy route `/privacy-policy`.
- First-party business data lives in Supabase (bookings, enquiries/leads, reviews, campaigns). It contains personal data.
- Search Console is the main search data source once the owner verifies the domain (SEO_07).

## Hard limits

- **Never fabricate data**: no invented sessions, conversion rates, CTRs, rankings, ROAS, benchmarks presented as the site's figures. If data is missing, say "not measured" and give the method to measure it.
- Every number in a report carries: source, date range, extraction date, and any filters.
- Do not install tracking scripts, pixels or SDKs, change the CSP, or add a subprocessor without owner approval. Any proposal must include: consent gating via `runWithConsent('analytics'|'marketing', …)`, CSP diff, Subprocessor Register entry, privacy-policy wording, data-retention setting, IP anonymisation/region considerations.
- Do not query Production directly. Aggregates from Supabase are prepared as read-only SQL for the owner to run, returning counts only — never names, e-mails, phones or booking references.
- Do not send customer data to ad platforms (customer-match uploads, server-side conversions) without explicit owner approval and a lawful basis under India's DPDP Act 2023.

## Workflow

### 1. Measurement plan
1. Business goals → KPIs → metrics → data source → owner.
   - Example: Fill batches → booking requests per trek per week → Supabase `bookings` count (aggregate) → owner runs query.
   - Organic visibility → clicks/impressions for non-brand queries → Search Console → monthly export.
2. Define each KPI precisely (numerator, denominator, time window, exclusions such as test bookings and staff).
3. Choose the least invasive source first: Search Console, platform insights, first-party aggregate counts; third-party analytics only if needed.

### 2. UTM convention
- Lowercase, underscores, no spaces or personal data.
- `utm_source` = platform (`instagram`, `whatsapp`, `google_business`, `newsletter`)
- `utm_medium` = `social`, `messaging`, `email`, `referral`, `cpc`
- `utm_campaign` = `<trek_or_theme>_<mmmyy>` e.g. `gokarna_ny27`
- `utm_content` = creative variant (optional)
- Keep a campaign register (sheet) of every link issued.

### 3. Analysis
1. Confirm the data's period, filters and completeness before analysing.
2. Segment: brand vs non-brand queries, page type (trek, destination, state guide), device.
3. Look for changes against the previous comparable period; check seasonality (monsoon, long weekends, New Year).
4. State confidence: small samples → no strong conclusions.

### 4. Reporting
- Structure: summary (3–5 bullets) → KPIs table with sources → insights → recommended actions with owners → data gaps.
- Charts only from supplied data; label axes, periods and sources.

## Quality checklist

- [ ] Every metric has source, period and extraction date
- [ ] No invented or "estimated" figures presented as measured
- [ ] KPIs defined unambiguously; test/staff data excluded
- [ ] No personal data in reports, queries or exports
- [ ] Any tracking proposal includes consent gating, CSP, subprocessor and privacy-policy changes, and is marked "pending owner approval"
- [ ] UTM links follow the convention and use the canonical domain
- [ ] Data gaps and next measurement steps listed

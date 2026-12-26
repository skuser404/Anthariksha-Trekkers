---
name: local-seo
description: Local SEO for Anthariksha Trekkers — Google Business Profile optimisation, NAP (name, address, phone) consistency, local citations and directories, LocalBusiness/TravelAgency schema, location pages for Bengaluru and Western Ghats searches, and ethical review acquisition and responses. Use for "near me" / Bengaluru visibility, Google Maps presence, business listings, or replying to reviews.
---

# Local SEO — Anthariksha Trekkers

## Purpose

Make Anthariksha Trekkers easy to find for local searches ("trekking groups in Bangalore", "weekend treks near Bangalore") with consistent, truthful business information everywhere.

## Project context

- Business: travel agency / trek organiser based in Bengaluru, Karnataka. `index.html` declares `TravelAgency` JSON-LD with locality Bangalore, region Karnataka, country IN, `foundingDate` 2024, Instagram as `sameAs`.
- Contact sources in code: `src/config/complianceConfig.js` (WhatsApp click-to-chat), `index.html` (telephone), `src/lib/contactChannels.js`, `src/lib/socialLinks.js`.
- Canonical site: https://antharikshatrekkers.com.
- Reviews: on-site reviews flow through the moderated review system (`src/lib/reviews.js`, `/review`); public display only after moderation and consent.

## Hard limits

- Claude cannot and must not log in to Google Business Profile, Maps, directories or review sites. Prepare exact text and steps; the owner applies them.
- Never invent an address, opening hours, service areas, categories, licences or awards. A home-based business may hide its street address on GBP — ask the owner.
- **Reviews**: never write fake reviews, never offer incentives for positive reviews, never gate reviews (asking only happy customers), never post reviews on behalf of customers. Follow Google's review policies.
- Never add `aggregateRating` / review schema unless it reflects real, visible, first-party reviews and the owner approves.
- Never quote or publish reviewer personal data (e-mail, phone, booking details) in responses or reports.
- No invented local ranking data. Report only owner-supplied GBP Insights / Search Console numbers with dates.

## Workflow

### 1. NAP audit
1. Collect the business name, phone, e-mail, website and (if public) address from the owner and from code (`index.html`, `complianceConfig.js`, footer, contact page).
2. List every mismatch (spacing, `+91` format, old numbers, Instagram handle) in a table: location → current value → proposed value.
3. Propose one canonical format, e.g. `+91 99027 04361`, and the code locations to update (as a diff, not applied without approval).

### 2. Google Business Profile plan (owner executes)
- Primary category suggestion (e.g. "Tour agency" / "Adventure sports center" — owner picks the most accurate), secondary categories.
- Service area: Bengaluru plus destinations actually served — owner confirms.
- Description (≤ 750 chars), services/products list mirroring real trek offerings, photo guidance (real trip photos, permission from people shown).
- Posts cadence for upcoming batches, linking with UTM parameters (see `digital-marketing-analytics`).
- Q&A seeds based on real FAQs.

### 3. Citations
- Prioritise relevant, reputable listings (tourism directories, Karnataka tourism listings if eligible, travel platforms the owner already uses). No paid link schemes or spam directories.
- Track in a sheet: site, URL, NAP exactly as listed, status, date checked.

### 4. On-site local signals
- Keep `TravelAgency` JSON-LD accurate (coordinate with `technical-seo`).
- Contact page: visible phone/WhatsApp, area served, embedded map only if the CSP `frame-src` allows it (Google Maps is allowed).
- Location-relevant copy on pages ("from Bengaluru", pickup points) — owner-confirmed only.

### 5. Reviews
- Ask every customer after the trek through the same neutral message (e-mail/WhatsApp) with the review link; no filtering by satisfaction.
- Draft responses: thank by first name only, address the issue factually, move details to private channels, never reveal booking or personal data, never argue.

## Quality checklist

- [ ] One canonical NAP used across site, schema, GBP and citations
- [ ] Every business fact confirmed by the owner (no invented address/hours/categories)
- [ ] Review requests are neutral and sent to all customers; no incentives
- [ ] Review responses contain no personal data
- [ ] Schema matches visible page content
- [ ] All metrics in reports carry source and date
- [ ] Every external change delivered as owner instructions; nothing published by Claude

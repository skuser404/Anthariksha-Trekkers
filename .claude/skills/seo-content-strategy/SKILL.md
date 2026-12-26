---
name: seo-content-strategy
description: SEO content strategy and writing for Anthariksha Trekkers — keyword mapping, search-intent analysis, page briefs, trek and destination page copy, state travel guides, blog drafts, FAQs, titles/meta descriptions and internal linking. Use when planning or writing content for antharikshatrekkers.com, improving thin or duplicate pages, creating content calendars, or reviewing drafts in docs/seo/drafts.
---

# SEO Content Strategy — Anthariksha Trekkers

## Purpose

Plan and write accurate, helpful content that matches what trekkers search for, and that earns trust — without invented facts or metrics.

## Project context

- Audience: mainly Bengaluru-based working professionals and students looking for weekend treks; also travellers using the state guides (Tamil Nadu, Kerala, Maharashtra, Andhra Pradesh).
- Core offer: curated weekend treks in Karnataka's Western Ghats (Kudremukh, Netravati, Bandaje, Kumara Parvatha, Tadiandamol, Kodachadri, Kurinjal, Skandagiri and others), camping, homestays and seasonal campaigns (e.g. Gokarna New Year).
- Content sources in code:
  - Treks: `src/data/trekCatalog.js`, `src/data/trekLocations.js` (plus Supabase catalogue rows)
  - Destinations and guides: `src/data/destinationGuides.js`, `src/data/*Destinations.js`, `src/data/*Itineraries.js`
  - Metadata: `src/config/seoMeta.js`; route list: `src/config/seoRoutes.js`
- Existing strategy: `docs/seo/SEO_02_KEYWORD_AND_CONTENT_STRATEGY.md`, `SEO_04_DESTINATION_PAGE_OPTIMIZATION.md`; drafts in `docs/seo/drafts/`.
- Brand line: "Born to Trek. Built to Explore." Tone: warm, practical, safety-aware, no hype.

## Hard limits

- **Never invent facts**: trek distances, altitudes, difficulty, durations, permits, forest-department rules, prices, dates, inclusions, safety records, guide certifications, customer counts or testimonials. Use only data in the repo or supplied by the owner; mark anything else `[OWNER TO CONFIRM]`.
- **Never invent keyword data**: no made-up search volumes, difficulty scores or rankings. If no tool data was provided, rank keywords by intent and business fit and say volumes are "not measured".
- Do not copy competitors' or government sites' text. Paraphrase and cite official sources (e.g. Karnataka Forest Department booking pages) by link.
- Do not publish. Content changes to `src/data/*` or pages are code changes: show the diff and get approval. Drafts go in `docs/seo/drafts/`.
- Forest/park rules change often: every rule-related sentence needs a source and a "last checked" date.

## Workflow

1. **Brief intake** — goal (bookings, enquiries, awareness), target page or new page, season, audience.
2. **Inventory** — list existing pages for the topic (sitemap / `seoRoutes.js`) to avoid cannibalisation; one primary intent per URL.
3. **Keyword map** — group queries by intent:
   - Transactional: "Kudremukh trek booking from Bangalore", "weekend trek package Bangalore"
   - Informational: "Kudremukh trek difficulty", "best time for Kumara Parvatha"
   - Navigational/local: "trekking group Bangalore"
   Record source of any volume figures (tool + date) or write "not measured".
4. **Page brief** — URL, primary/secondary queries, H1, outline (H2/H3), questions to answer, facts needed from the owner, internal links (to/from), CTA (booking or WhatsApp enquiry), schema type (see `technical-seo`).
5. **Draft** — lead with the answer; include practical details (how to reach, what to carry, fitness level, season, permits with sources); short paragraphs; descriptive image alt text; no keyword stuffing.
6. **Metadata** — title ≤ ~60 chars, brand via `brandTitle()`; description 120–160 chars; unique across the site.
7. **Internal links** — trek ↔ destination ↔ state guide ↔ FAQ; descriptive anchor text; no orphan pages.
8. **Review** — run the checklist, list open `[OWNER TO CONFIRM]` items, hand over as draft.

## Content types and standards

| Type | Must include |
|---|---|
| Trek page | Overview, difficulty and fitness (owner-confirmed), itinerary, inclusions/exclusions, what to carry, best season, permits (sourced), safety and cancellation link, FAQ, booking CTA |
| Destination / place guide | Where it is, how to reach from Bengaluru, nearby treks, season, local etiquette and Leave No Trace |
| State guide / itinerary | Day plan, travel times stated as approximate, sources for attractions |
| Blog / guide | One clear search question answered; links to relevant treks |
| FAQ | Real customer questions only; visible on page if `FAQPage` schema is used |

## Quality checklist

- [ ] One primary intent per URL; no overlap with existing pages
- [ ] Every factual claim is from repo data, owner input or a cited source with date
- [ ] No invented metrics, reviews, ratings, prices or safety claims
- [ ] Title and meta description unique and within length
- [ ] One H1; logical H2/H3 structure; answer near the top
- [ ] Internal links added both ways; descriptive anchors
- [ ] Images have meaningful alt text; no uncredited third-party images
- [ ] Responsible-tourism and safety messaging present where relevant
- [ ] Open `[OWNER TO CONFIRM]` items listed in the handover
- [ ] Delivered as draft/diff; nothing published or committed without approval

---
name: social-media-optimization
description: Social media optimisation for Anthariksha Trekkers — Instagram content plans, reels and carousel concepts, captions, hashtags, WhatsApp broadcast/community messages, link-in-bio and Open Graph/Twitter card previews for shared links, UTM-tagged links and campaign calendars for trek batches. Use when drafting social posts, planning a campaign launch, fixing link previews, or reviewing social performance data the owner provides.
---

# Social Media Optimisation — Anthariksha Trekkers

## Purpose

Produce on-brand, accurate social content drafts and make shared links look right — while the owner keeps full control over what is published.

## Project context

- Main channel: Instagram `@anthariksha_trekkers` (listed in `index.html` `sameAs` and `src/lib/socialLinks.js`).
- Conversations close on WhatsApp: click-to-chat link in `src/config/complianceConfig.js`; message templates in `src/lib/whatsappTemplates.js`; server-side sending via `supabase/functions/whatsapp-messaging` (WhatsApp Cloud API).
- Link previews come from Open Graph / Twitter tags: global defaults in `index.html`, per-page tags written by `scripts/prerender.mjs` from `src/config/seoMeta.js`.
- Campaign pages exist (e.g. `/new-year-gokarna-2027`); campaign data in `src/lib/campaigns.js`, `src/data/seasonalCampaignCatalog.js`.
- Trek videos and photos: `public/*.mp4`, `public/images/`.

## Hard limits

- **Approval before publishing**: Claude never posts, schedules, boosts, sends broadcasts, DMs or replies on any platform. Deliver drafts; the owner publishes.
- No fabricated engagement figures, follower counts, reach, "X people booked", scarcity ("only 2 seats left") or testimonials. Seat counts and prices come from the owner or live batch data at the time of posting.
- People in photos/videos: use only media the owner confirms has consent from the people shown; never identify customers by name without written permission; never use minors' images without guardian consent.
- WhatsApp: send only to contacts who opted in; respect opt-outs; promotional messages need an approved template. No exporting customer phone lists into third-party tools.
- No copyrighted music, images or other creators' content without licence.
- Safety: never glamorise risky behaviour (edges, unguided off-trail, swimming in restricted waters, littering, campfires where banned). Respect forest-department rules.

## Workflow

1. **Brief** — objective (fill a batch, launch campaign, brand awareness), dates, trek/batch details from the owner or catalogue, CTA destination URL.
2. **Calendar** — plan posts per week: teaser → details → social proof (real, consented) → last call; align with batch deadlines.
3. **Content per post** — format (reel / carousel / story), hook (first 1–2 seconds or first line), caption (value first, details, CTA), on-screen text, alt text, 5–15 relevant hashtags (mix of trek-specific and regional; no banned or irrelevant tags), location tag.
4. **Links** — build UTM links (see `digital-marketing-analytics` for naming), e.g. `?utm_source=instagram&utm_medium=social&utm_campaign=kudremukh_jan27`. Use the canonical domain only.
5. **Link previews** — for the destination URL, check prerendered `og:title`, `og:description`, `og:image` (absolute HTTPS URL, ≥ 1200×630 recommended), `twitter:card`. Propose `seoMeta.js` changes as a diff if needed.
6. **WhatsApp copy** — short, clear, includes opt-out line for broadcasts; templates follow Meta template categories.
7. **Review** — run the checklist; hand over as a draft pack (captions, assets list, links, schedule).

## Reporting

- Use only numbers the owner exports from Instagram Insights / WhatsApp Business, with the export date.
- Compare like with like (same format, same period length). State sample sizes; avoid conclusions from one post.

## Quality checklist

- [ ] Facts (dates, price, inclusions, difficulty) match owner/catalogue data
- [ ] No fabricated metrics, testimonials or urgency claims
- [ ] Media consent confirmed; no personal data of customers exposed
- [ ] Safety and Leave No Trace respected in visuals and copy
- [ ] UTM links on the canonical domain; naming follows the convention
- [ ] Link preview checked for the target URL
- [ ] Alt text and readable on-screen text provided
- [ ] Delivered as drafts; nothing published, scheduled or sent by Claude

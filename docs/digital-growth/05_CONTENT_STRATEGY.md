# 05 — Content strategy

**Prepared:** 22 December 2026 · Applies the `seo-content-strategy` skill.

## 1. Content mission

Help people in Bengaluru choose, prepare for and safely complete a Western Ghats trek — with information that is **current, sourced and written by people who lead the treks** — and make it easy to book one with Anthariksha Trekkers.

## 2. Content architecture (adapted to existing routes)

```
/                                   brand + "Western Ghats treks from Bengaluru"
/experiences                        all trips (booking intent)
/experiences/<trek>                 25 trip pages (booking intent)
/destinations/in-ka                 Karnataka trekking guide
/destinations/ka-<district>         5 district guides
/destinations/dst-<place>           5 place guides
/guides                             NEW hub (questions and planning)
/guides/<slug>                      NEW articles
/faq                                visible Q&A (currently thin)
/about                              people, safety approach, how trips work
```

No `/treks/*` duplicates (see doc 02 §4).

## 3. Content types and standards

| Type | Must contain | Owner of facts |
|---|---|---|
| Trek page | Overview; verified grade, distance, altitude, duration; pickup points and times; itinerary; inclusions/exclusions; permit and guide arrangements (with "last checked" date); closure/season notes; what to carry; cancellation link; batch dates; booking CTA | Trek lead + owner |
| Destination guide | Location, access from Bengaluru, nearby treks, season, rules with sources, responsible-tourism notes | Content writer + trek lead review |
| Guide article | One question answered fully; sources; author name; published and updated dates; links to relevant trips | Writer + trek lead review |
| FAQ | Real customer questions from WhatsApp/phone logs (anonymised) | Operations |
| About | Real team roles, how groups are led, safety practices actually followed | Owner |

## 4. Fact-checking workflow (mandatory before publication)

1. Writer drafts in `docs/seo/drafts/` (or Google Doc) with every factual claim footnoted.
2. **Rules, permits, closures, overnight stays, guide requirements:** only from official sources (Karnataka Forest Department / Aranya Vihaara portal, district administration orders, Karnataka Tourism) or, where unavailable, at least two reputable news reports with dates — marked "reported".
3. Trek lead confirms route facts (distance, grade, timings, pickup) from their own trips.
4. Owner approves; publish date and "last checked" date recorded.
5. Re-check rule-dependent pages **monthly** and before every season (Jan fire season, Jun monsoon).
6. Conflicts are never resolved by guessing: the page says "confirm before booking" and links the official source.

## 5. Priority content (first 90 days)

Aligned with `SEO_13` (phase 2 branch) and the calendar in doc 08.

| # | Piece | URL | Status / dependency |
|---|---|---|---|
| 1 | Karnataka trekking permits explained (Aranya Vihaara, guides, IDs, slot windows) | `/guides/karnataka-trekking-permits` | Needs official-source check of July 2026 rule changes |
| 2 | Weekend treks from Bengaluru | `/guides/weekend-treks-from-bengaluru` | Draft exists; update with running trips |
| 3 | Beginner treks near Bengaluru | `/guides/beginner-treks-near-bengaluru` | Draft exists; Skandagiri/Kunti Betta facts to settle |
| 4 | Trekking season, fire closures and monsoon | `/guides/best-time-for-trekking-in-karnataka` | Needs closure orders |
| 5 | Trekking preparation checklist | `/guides/trekking-preparation-checklist` | Trek leads' real kit list |
| 6 | Trek difficulty levels (how we grade) | `/guides/trek-difficulty-levels` | Owner defines grading |
| 7 | Trekking safety and our safety practices | `/guides/trekking-safety` | Only practices actually followed |
| 8 | Trek page upgrades: Kudremukh, Netravati, Kodachadri, Mullayanagiri, Gokarna, Skandagiri | `/experiences/*` | SEO_09 facts |
| 9 | FAQ rebuild | `/faq` | Real questions |
| 10 | About page rebuild | `/about` | Owner |
| 11 | Group and corporate treks | `/guides/group-and-corporate-treks` | Owner offer details |
| 12 | Kudremukh or Netravati? | `/guides/kudremukh-vs-netravati` | Facts settled |

**Hold:** Kumara Parvatha promotion until the overnight-stay and booking rules are confirmed (SEO_09).

## 6. Current rule landscape (sources to verify, not to copy)

These are **reported** items found on 22 Dec 2026. Each must be confirmed against the official portal or order before it appears on the site.

| Topic | Reported state | Source |
|---|---|---|
| Online permits | Aranya Vihaara portal launched Oct 2024 for regulated treks | https://newskarnataka.com/karnataka/aranya-vihaara-new-online-portal-for-regulated-trekking-in-karnataka/05102024/ |
| Booking window, refunds, ID | July 2026: slots bookable up to 30 days ahead (was 15); cancellation/refund revised to curb resale by agents; original ID used in booking required at the trailhead; bookings and payments only through Aranya Vihaara | https://newskarnataka.com/karnataka/mangaluru/karnataka-forest-department-revises-trekking-booking-rules/23072026/ |
| Nature guides | Certified nature guides mandatory on approved routes; 1 guide per 10 trekkers; max 150 per batch | https://www.outlooktraveller.com/News/karnataka-makes-certified-nature-guides-mandatory-for-all-official-trekking-routes · https://www.deccanchronicle.com/amp/southern-states/karnataka/trekking-without-nature-guide-wont-be-allowed-karnataka-forest-minister-releases-sop-1951020 |
| Chikkamagaluru | Mandatory online registration and app tracking | https://newsable.asianetnews.com/amp/karnataka-news/karnataka-chikkamagaluru-trekking-rules-tightened-mandatory-registration-app-tracking-introduced-articleshow-8zg31pe |
| Kudremukh division | Trails closed from 14 Jan 2026 for fire risk (check for a 2027 order) | Reported in SEO_09: https://www.deccanherald.com/india/karnataka/trekking-temporarily-banned-in-kudremukh-wildlife-division-to-prevent-forest-fires-3862929 |
| Kumara Parvatha | Overnight stays banned, online booking, 150/day (Mar 2026 report) vs Karnataka Tourism camping text | Reported in SEO_09 |
| Third-party guide (older) | Indiahikes permit guide lists a 15-day window — **outdated vs July 2026 report** | https://indiahikes.com/blog/karnataka-treks-permit-process |

**Business implication (owner decision, doc 15 R3):** if bookings must be made by each trekker with their own ID through Aranya Vihaara, trip pages must explain who books the permit, and packages must not imply that Anthariksha sells forest permits.

## 7. Editorial voice

Professional, adventurous, trustworthy, human, community-oriented, authentic. Short paragraphs; answer first; Indian English; "Bengaluru" in prose, "Bangalore" where people search it (both are used); no hype words ("ultimate", "best ever"); no invented superlatives or numbers.

## 8. Quality checklist (per piece)

- [ ] One primary intent and URL (doc 04)
- [ ] Every rule/fact sourced and dated; trek lead sign-off
- [ ] No invented metrics, ratings, prices, testimonials
- [ ] Title ≤ ~60 chars, description 120–160, one H1
- [ ] Links to and from relevant trek and guide pages
- [ ] Real photos with consent and descriptive alt text
- [ ] Responsible-tourism note where relevant (Leave No Trace, plastic rules)
- [ ] Owner approval recorded before publishing

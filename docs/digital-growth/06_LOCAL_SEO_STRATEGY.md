# 06 — Local SEO strategy (Bengaluru)

**Prepared:** 22 December 2026 · Applies the `local-seo` skill. Claude does not log in to Google or any directory; every external step is an owner action.

## 1. Current state

| Item | State | Evidence |
|---|---|---|
| Google Business Profile | A share link is published on the site (`share.google/ufuKbaOOrvE3GrxJg`) | Verified link exists; **verification status, category, address mode, hours, reviews: Unknown** |
| Business name | "Anthariksha Trekkers" used consistently in code, schema and Instagram handle | Verified |
| Phone / WhatsApp | +91 99027 04361 on site, schema and published links | Verified (format varies: `+91-9902704361` in JSON-LD, `+91 99027 04361` in links) |
| Address | Locality only (Bangalore, Karnataka) in JSON-LD; legal address `[PENDING]` | Verified |
| E-mail | None published (`[PENDING]`) | Verified |
| Service area | Not documented | Unknown |
| Reviews | 0 published on site; GBP reviews unknown | Verified / Unknown |
| Citations | Not audited (no directory access) | Unknown |

## 2. Google Business Profile plan (owner executes)

### Eligibility and address mode
- Google allows hiding the address **only for service-area businesses** — businesses that visit or deliver to customers and do not serve customers at their address. Service areas are set by city/postal area, up to 20.
- **Decision for the owner:** do customers visit an office? If not, use a service-area profile (address hidden) with Bengaluru as the base area. If yes, show the real address with staffed hours (hybrid). **Never** use a virtual office or an address the business does not operate from.
- Do not invent opening hours. Use hours when someone answers phone/WhatsApp.

### Profile content
| Field | Recommendation | Rule |
|---|---|---|
| Name | "Anthariksha Trekkers" exactly | No keywords added to the name (guideline violation risk) |
| Primary category | Choose the most accurate available category (e.g. tour operator / tour agency type) — owner checks the list in GBP | Do not pick categories for services not offered |
| Description | ≤ 750 characters: who, where from (Bengaluru), what (guided Western Ghats treks, small groups), how to book; no URLs or promotional claims | Draft in doc 08 production queue |
| Website | `https://antharikshatrekkers.com/?utm_source=google&utm_medium=organic&utm_campaign=gbp` | UTM standard, doc 10 |
| Phone | +91 99027 04361 | Same format everywhere |
| Services/Products | Real trips only, mirroring `/experiences` | No prices unless current |
| Photos | Real trip photos (consent from people shown), logo, cover | No stock images |
| Posts | Upcoming batches, guide articles | Weekly at most; owner approves |

## 3. NAP consistency

Canonical format proposal (owner to confirm):
- Name: **Anthariksha Trekkers**
- Phone: **+91 99027 04361**
- Website: **https://antharikshatrekkers.com**
- Locality: **Bengaluru, Karnataka** (prose may say "Bangalore")

Places to align: `index.html` JSON-LD (`+91-9902704361` → canonical format), footer and contact page, Instagram bio, LinkedIn page, GBP, any directory listing. Code changes are part of doc 03 Sprint A (approval needed).

## 4. Reviews (genuine only)

- Ask **every** participant after every trip with the same neutral message and the GBP review link (and the on-site `/review` link). No incentives, no selecting only happy customers, no staff-written reviews.
- Respond to every review within a week: thank by first name, address the point, move details to private channels, never reveal booking or personal data.
- Site schema: no `AggregateRating` until there is a meaningful body of genuine, visible first-party reviews and the owner approves (doc 03).

## 5. Citations and local partnerships

Prioritise relevance and genuineness over volume:

| Type | Examples to evaluate (owner decides) |
|---|---|
| Event/experience platforms used by Bengaluru trekkers | Meetup, Insider/District, Townscript, HighApe, Playo, Luma (observed hosting trek events, 22 Dec 2026) |
| Local listings | LBB Bangalore club lists (editorial inclusion request) |
| Partners | Homestays used on trips (e.g. Mullodi village stay for Kudremukh — only if a real partnership) linking to trip pages; outdoor gear stores; college and corporate clubs |
| Government/tourism | Karnataka Tourism listings, only if eligible |

Track each citation: platform, URL, NAP as listed, date checked.

## 6. Location-specific pages

No fake city pages. The relevant local pages already exist (homepage, `/experiences`, Karnataka guides). Add:
- **Pickup points** information on each trek page and a short "How our trips work from Bengaluru" section on `/about` (real pickup locations only — e.g. the Kudremukh page currently states a Majestic pickup).
- A `/guides/weekend-treks-from-bengaluru` article (doc 04).

## 7. Checklist

- [ ] Owner confirms GBP ownership and verification; shares current categories, address mode, review count
- [ ] Address mode decided per Google's service-area rule
- [ ] NAP canonical format confirmed and applied everywhere
- [ ] Review request message approved and sent after every trip
- [ ] Citations tracked in a sheet
- [ ] No invented address, hours, reviews, awards or categories

## Sources
- Google Business Profile Help — service areas: https://support.google.com/business/answer/9157481
- Google Business Profile Help — guidelines for representing your business: https://support.google.com/business/answer/3038177
- Event platforms observed: https://www.meetup.com/bangalore-travel-trekking-club · https://insider.in/kudremukh-trek-chikmagalur-oct4-2024/event · https://www.townscript.com/e/kudremukh-trek-104302 · https://highape.com/bangalore/events/netravathi-trek-myhikes-Q7wV81dVrM · https://playo.co/experience-details/trek-to-skandagiri-by-bmc-bengaluru-every-weekend · https://lbb.in/bangalore/trekking-clubs-bangalore

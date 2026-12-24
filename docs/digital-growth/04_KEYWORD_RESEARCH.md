# 04 — Keyword research and keyword-to-URL map

**Prepared:** 22 December 2026

## 1. Data limits (read first)

- **No search volumes, keyword difficulty scores or rankings were available.** None are given. Columns that would hold them say "not measured".
- "Competition" below is a qualitative observation of **who appeared** in web searches on 22 Dec 2026 (search tool is not Google India; order is not a ranking).
- Commercial value is a judgement (High / Medium / Low) based on intent and the trips the business sells.
- Replace this map with real Search Console queries after 4–6 weeks of data (doc 14).
- Builds on `SEO_13_90_DAY_CONTENT_ROADMAP.md` (branch `review/seo-phase-2`); differences are noted.

## 2. Cluster analysis

| Cluster | Example queries (research starting points) | Intent | Geo relevance | Commercial value | Competition observed | Volume | Existing page | Content gap |
|---|---|---|---|---|---|---|---|---|
| Brand | Anthariksha Trekkers; Anthariksha trekking; Anthariksha Trekkers Bengaluru; misspellings (Antariksha, Anthariksh) | Navigational | Bengaluru | High (people who already heard of you) | Results dominated by unrelated "Antariksh" clubs; "Anthargange" (a trek near Bengaluru) is phonetically close | Not measured | `/` | Brand entity signals weak (doc 03, H5); GBP and social profiles must point to one site |
| Local organiser | trekking groups in Bangalore; trekking organisers in Bangalore; weekend treks from Bangalore; adventure trips from Bangalore | Commercial | Bengaluru | High | Thrillophilia, Meetup groups, LBB club lists, Tribe, Playo, Tripbae, BMC, media lists | Not measured | `/`, `/experiences` | No page answering "who we are, how a weekend trip works from Bengaluru" in depth; `/about` thin (~198 words static) |
| Near Bangalore | trekking near Bangalore; one-day trek near Bangalore; night trek near Bangalore | Informational/commercial | Bengaluru | Medium | Karnataka Tourism list, media lists, Indiahikes documented treks | Not measured | Skandagiri, Kunti Betta pages | Only 2 near-city trips in the catalogue; night treks face restrictions (SEO_09) — publish only verified options |
| Destination treks | Kudremukh trek; Netravati Peak trek; Kumara Parvatha trek; Kodachadri trek; Skandagiri trek; Mullayanagiri trek; Gokarna beach trek | Commercial + informational | Karnataka | High | Aggregators (Thrillophilia, Trodly, Tripoto, Banbanjara), operators (BMC), Indiahikes documentation, event platforms | Not measured | `/experiences/<slug>` + `/destinations/dst-*` | Trek pages thin (230–250 words static for many); permit/closure facts unverified (SEO_09) |
| Out-of-state | Wayanad trekking; Manali trekking | Commercial | Kerala / Himachal | Low–Medium for a Bengaluru brand | National operators dominate | Not measured | `/experiences/wayanad`, `/experiences/manali` | Low priority |
| Informational — preparation | trekking preparation checklist; what to pack for a trek; beginner trekking guide; trek difficulty levels | Informational | National, Bengaluru framing possible | Medium (top-of-funnel, builds trust) | Indiahikes and media | Not measured | None | New `/guides/*` |
| Informational — rules | trekking permits in Karnataka; Aranya Vihaara booking; best time for trekking in Karnataka; trekking safety guidelines | Informational | Karnataka | High trust value | Indiahikes permit guide (partly outdated vs July 2026 rules), news sites | Not measured | None | New `/guides/*` — highest-value informational gap, **requires official-source verification** |

## 3. Keyword-to-URL map (one primary owner per query group)

| Primary query group | Target URL | Secondary queries | Do not target on |
|---|---|---|---|
| Anthariksha Trekkers (+ variants) | `/` | Anthariksha Trekkers Bengaluru | Any other page title |
| weekend treks from Bangalore / Bengaluru; trekking groups in Bangalore | **New** `/guides/weekend-treks-from-bengaluru` (draft exists: `docs/seo/drafts/weekend-treks-from-bengaluru.md`) | trekking organisers in Bangalore | `/` (homepage targets brand + "Western Ghats treks from Bengaluru") |
| Western Ghats treks from Bengaluru | `/` | guided weekend treks Karnataka | — |
| all treks / two-day treks from Bangalore | `/experiences` | trek packages from Bangalore | `/packages` (keep `/packages` for bundled trips only) |
| beginner treks near Bengaluru | **New** `/guides/beginner-treks-near-bengaluru` (draft exists) | easy treks near Bangalore | `/experiences` |
| Kudremukh trek (from Bangalore, booking) | `/experiences/kudremukh` | Kudremukh trek itinerary | `/destinations/dst-kudremukh` |
| Kudremukh guide / how to reach / permits | `/destinations/dst-kudremukh` | Kudremukh National Park trekking | `/experiences/kudremukh` |
| Netravati Peak trek | `/experiences/netravati` | Netravati trek from Bangalore | `/destinations/dst-netravati` |
| Kumara Parvatha trek | `/experiences/kumara-parvatha` | KP trek Kukke Subramanya | — (**hold promotion until SEO_09 facts are settled**) |
| Kodachadri trek | `/experiences/kodachadri` | | |
| Skandagiri trek | `/experiences/skandagiri` | Skandagiri sunrise trek | — (permit slot facts first) |
| Mullayanagiri trek | `/experiences/mullayanagiri` | | `/destinations/dst-mullayanagiri` (guide intent) |
| Gokarna beach trek / Gokarna trip from Bangalore | `/experiences/gokarna` | | `/destinations/dst-gokarna` (travel-guide intent); campaign page `/new-year-gokarna-2027` (seasonal only) |
| Chikmagalur / Chikkamagaluru treks | `/destinations/ka-chikkamagaluru` | Chikmagalur backpacking | `/experiences/chikmagalur-backpacking` (trip intent) |
| Karnataka trekking | `/destinations/in-ka` | Western Ghats trekking Karnataka | |
| trekking permits in Karnataka | **New** `/guides/karnataka-trekking-permits` | Aranya Vihaara booking | trek pages (link to the guide instead) |
| best time for trekking in Karnataka | **New** `/guides/best-time-for-trekking-in-karnataka` | monsoon treks Karnataka; fire-season closures | |
| trekking preparation / what to pack | **New** `/guides/trekking-preparation-checklist` | what to pack for a 2-day trek | |
| trekking safety | **New** `/guides/trekking-safety` | | |
| trek difficulty levels | **New** `/guides/trek-difficulty-levels` | how Anthariksha grades treks | trek pages (link) |
| corporate / group treks from Bangalore | **New** `/guides/group-and-corporate-treks` → CTA `/contact` | | |

### Cannibalisation rules
1. One query group, one URL. Other pages link to it with descriptive anchors.
2. Trek pages (`/experiences/*`) = booking intent. Destination guides (`/destinations/*`) = place information. Guides (`/guides/*`) = questions and planning.
3. Seasonal campaign pages never target evergreen trek queries.
4. Titles must reflect what the page shows (e.g. "Itinerary & Price" only if a price is shown).

## 4. Internal linking opportunities

| From | To | Anchor idea |
|---|---|---|
| Every trek page | Permits guide, difficulty guide, preparation checklist | "how forest permits work", "how we grade difficulty" |
| `/destinations/ka-chikkamagaluru` | `valikunja`, `seethabumi`, `baba-budangiri`, `kemmangundi-z-point`, `deviramma-betta`, `kyatanamakki`, `chikmagalur-backpacking` | trek names |
| `/destinations/ka-kodagu` | `coorg`, `tadiandamol` | |
| Weekend-treks guide | Top trips actually running that season | |
| Homepage | Guides hub, top 6 treks | |

## 5. Conversion opportunity by cluster

| Cluster | Conversion path |
|---|---|
| Brand, destination treks | Trek page → batch dates → booking request / WhatsApp |
| Local organiser | Guide → shortlist of running trips → trek page → booking |
| Informational | Guide → related trek → WhatsApp question (low-commitment CTA) |

## Sources (competition observed, 22 Dec 2026)
Thrillophilia https://thrillophilia.com/weekend-treks-from-bangalore · Outlook Traveller https://www.outlooktraveller.com/experiences/adventure/short-treks-around-bangalore-you-must-check-out-this-weekend · LBB clubs https://lbb.in/bangalore/trekking-clubs-bangalore · Meetup https://www.meetup.com/bangalore-travel-trekking-club · Karnataka Tourism https://karnatakatourism.org/trekking-places-near-bangalore · Indiahikes permits https://indiahikes.com/blog/karnataka-treks-permit-process · Indiahikes Kudremukh https://www.indiahikes.com/documented-trek/kudremukh-trek · Trodly https://www.trodly.com/activity-1299-kudremukh-trek · BMC https://bmcadventures.com/kudremukh-trek

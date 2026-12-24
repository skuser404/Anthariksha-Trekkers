# 36: Keyword clusters and search-intent map

| | |
|---|---|
| Prepared | 24 Dec 2026 |
| Builds on | doc 04 (keyword-to-URL map; its cannibalisation rules apply here) and doc 22 (destination competitor map). Both are unchanged. |
| Editable | **Yes.** The owner adds keywords in §6, and Claude maps each one to a URL using the rules in §1 |

## 1. Rules and data limits

- **No search volumes, difficulty scores or rankings are given, because none were measured.** The "Priority" column is a judgement, labelled **(J)**. It weighs commercial value, how well we can serve the query, and whether the facts are verified. It is not a volume.
- Real demand will come from **Search Console → Performance → Queries** once impressions build up (doc 40 §3). Re-rank clusters every month from that data. Google Keyword Planner gives ranges only with an active Ads account, and that needs owner approval (no spend implied).
- **One query group, one URL.** Trek pages `/experiences/*` are for **booking**; destination guides `/destinations/*` and state guides are for **planning a place**; new guides `/guides/*` are for **questions and comparisons**.
- A page is created only if it has a **distinct job**, at least one fact we can verify, and something a visitor can do next. No city × trek permutation pages, and no near-identical "near me" pages.
- Schema only where the content qualifies (doc 37 §4).

## 2. Cluster map

### 2.1 Commercial: "I want to book a trip"

| Cluster | Example queries (starting points, not measured) | Owner URL | Priority (J) | What the page must show to deserve the query | Status |
|---|---|---|---|---|---|
| Brand | Anthariksha Trekkers; Antariksha trekkers; Anthariksha trek Bangalore | `/` | High | Consistent NAP; links to the social profiles; a real founding story | Live; brand entity is weak (doc 37 §2) |
| Organiser | trekking groups in Bangalore; trekking organisers Bangalore; trek company Bangalore | `/` → `/experiences` | High | Who leads the batches, group size, what is included, how booking works | Partly live |
| Weekend trips | weekend treks from Bangalore; weekend trip from Bangalore; 2 day trek from Bangalore | **New** `/guides/weekend-treks-from-bengaluru` (draft in `docs/seo/drafts/`) | High | Only trips actually running that season, each with its real travel pattern (Friday night out, Sunday night back) | Draft; awaiting approval |
| Two-day treks | two day trek near Bangalore; 2D1N trek Karnataka | `/experiences` (filter section) | Medium | The catalogue's 2-day trips: Kudremukh, Kodachadri, Kumara Parvatha*, Netravati, Narasimha Parvatha, Gokarna, Bandaje, Ballalarayana Durga | Live as a listing |
| Group or corporate | corporate trek Bangalore; team outing trek; college trek group | **New** `/guides/group-and-corporate-treks` → `/contact` | Medium | Real group sizes and process. **No client logos unless the client agrees** | Not started |
| Price | Kudremukh trek price; trek package cost Bangalore | trek pages + `/pricing` | High | The current price shown on the page; "from ₹X" only if it is true for every batch | Live; doc 23 claims apply |

*Kumara Parvatha is on hold for promotion until claims C-08/C-09 (overnight stay rules) are settled. See §4.

### 2.2 Destination: "tell me about this trek or place"

The same pattern applies to each destination (doc 22 §2): **[name] trek** → trek page; **[name] trek from Bangalore** → trek page; **[name] how to reach / permit / best time / difficulty** → destination guide; **[name] vs [name]** → comparison guide (§3).

| Destination | Trek page (book) | Guide page (plan) | Priority (J) | Facts to settle before promotion |
|---|---|---|---|---|
| Kudremukh | `/experiences/kudremukh` | `/destinations/dst-kudremukh` | High | Permit and slot rules (Aranya Vihaara); season window (C-14) |
| Netravati | `/experiences/netravati` | `/destinations/dst-netravati` | High | **Base village: the catalogue says Samse, other sources say a different base (D-05)**; difficulty; season |
| Kyatanamakki | `/experiences/kyatanamakki` | `/destinations/dst-kyatanamakki` | High | **The catalogue says "1 Day, easy, 5 km"; the database says "2 Day, moderate, 14 km" (D-04).** Pick one before writing copy |
| Kumara Parvatha | `/experiences/kumara-parvatha` | — | Hold | Overnight stay, booking and day-trip rules (C-08 conflicts with C-09) |
| Skandagiri | `/experiences/skandagiri` | — | Medium | Notice of 19 Dec: suspended **on** 01-01-2027 (doc 34 §4). "Year-round" needs the owner's confirmation |
| Kodachadri, Mullayanagiri, Gokarna, Kemmangundi, Kunti Betta | `/experiences/<slug>` | `dst-mullayanagiri`, `dst-gokarna` | Medium | **Swim and cliff-jump lines (C-15)** before any promotion |
| Chikmagalur region | `/experiences/chikmagalur-backpacking` | `/destinations/ka-chikkamagaluru` | Medium | — |
| Kudremukh NP permit trails (Gangadikal, Valikunja, Seethabhumi, Kurinjal) | `/experiences/<slug>` | `/destinations/dst-kudremukh` | Medium | Which trails are open on Aranya Vihaara this season |
| Out-of-state (Wayanad, Manali) and the state guides | `/experiences/wayanad`, `/experiences/manali`, `/<state>` pages | 156 state-guide pages | Low | National operators dominate; the state pages need B1 first |

### 2.3 Additional intents: questions, comparisons, planning

| Cluster | Example queries | Owner URL | Priority (J) | Fact source required |
|---|---|---|---|---|
| One-day trips | one day trek near Bangalore; same day trek from Bangalore | **New** `/guides/one-day-treks-near-bengaluru` | High | Only treks that return the **same day**. In the catalogue today that is Skandagiri and Kunti Betta (marked "1 Night", 60 km and 125 km). **The other "1 Day" treks are 260–350 km away and need overnight travel, so they must be listed as "1 trek day + overnight bus", not as day trips** |
| Beginner treks | easy treks near Bangalore; first trek Karnataka | **New** `/guides/beginner-treks-near-bengaluru` (draft) | High | Our own grading (`/guides/trek-difficulty-levels`); catalogue "Easy" entries, checked |
| Comparisons | Kudremukh vs Kumara Parvatha; Netravati or Kudremukh; Skandagiri vs Nandi Hills | **New** `/guides/kudremukh-vs-kumara-parvatha`, `/guides/netravati-vs-kudremukh` | Medium | Distance, ascent, permits and season from official or our own trip data. **Only when both sides are verified** |
| Preparation | what to pack for a trek; trek fitness plan; trekking shoes for Western Ghats | **New** `/guides/trekking-preparation-checklist` | Medium | Our trek leads' own checklist |
| Safety | is it safe to trek in monsoon; leeches; fire season closure Karnataka | **New** `/guides/trekking-safety` | Medium (high trust value) | Forest Department notices; our own safety process. **No promotion of swimming at falls or cliff jumping** |
| Permits and booking | Aranya Vihaara booking; Karnataka trekking permit | **New** `/guides/karnataka-trekking-permits` | High (trust) | The portal's own pages, quoted and dated, with a re-check date |
| Season | best time to trek in Karnataka; monsoon treks Karnataka | **New** `/guides/best-time-for-trekking-in-karnataka` | Medium | Official closure notices + our own batch history |
| Cost and transport | Bangalore to Kudremukh bus; trek cost breakdown; self-drive vs package | **New** `/guides/trek-cost-and-transport-from-bengaluru` | Medium | **Our own current prices plus the operators' published fares, dated.** No invented fares |
| Night treks | night trek near Bangalore | Do **not** create | — | Restricted at many sites; publish only a verified option (doc 04) |

## 3. The seven new page types: briefs

Each page has one job, one primary query group and one next step. They are built in Antigravity's code path (`/guides/*` needs a route, seoMeta entry, sitemap entry and prerender: handoff E-16), after the owner approves the copy.

| Page | Job (distinct intent) | Must contain | Must not contain | Internal links | Schema |
|---|---|---|---|---|---|
| One-day treks near Bengaluru | Same-day options only | Distance, start time, return time, permit route, grade, current status (dated) | Overnight trips presented as day trips | Skandagiri, Kunti Betta; "If you can do one night" → weekend guide | BreadcrumbList; ItemList of the trek URLs |
| Weekend treks from Bengaluru | The Friday-to-Sunday format | Travel pattern, what is included, batches running this season | Treks with no batch this season | 2-day trek pages, `/experiences` | BreadcrumbList; ItemList |
| Beginner treks near Bengaluru | A first trek | How we grade; 4–6 easy options; what fitness is needed | "Anyone can do it" claims | Difficulty guide, preparation checklist | BreadcrumbList |
| Comparisons (2 pages) | Choosing between two treks | Side-by-side table from verified facts; "who should pick which" | Unverified distances or ascent | Both trek pages and both guides | BreadcrumbList |
| Preparation checklist | Getting ready | Packing list; fitness plan; footwear; rain gear | Affiliate links (no approval) | Beginner guide, safety guide | BreadcrumbList |
| Safety | Staying safe | Our safety process; monsoon and fire season; leeches; water; emergency contacts **as published by the authorities** | Swim or cliff-jump encouragement; medical claims | Permits guide, season guide | BreadcrumbList |
| Cost and transport | Budgeting | Our package vs self-arranged, with dated sources for every fare | Made-up fares; "cheapest" claims | Trek pages, `/pricing` | BreadcrumbList |

**FAQ schema:** keep FAQ content as visible text. Since 2023 Google shows FAQ rich results only for well-known government and health sites, so `FAQPage` markup brings no rich result here. Valid markup is harmless, but it is not a ranking lever.

## 4. Destination content audit (24 Dec 2026)

Evidence: the live trek pages (rendered 24 Dec), `src/data/trekCatalog.js` (main checkout, read-only), doc 23 claim register, and the Aranya Vihaara homepage (read 24 Dec by the web-fetch agent).

| # | Destination | Claim on the site | Problem | Evidence | Recommended action | Who | Status |
|---|---|---|---|---|---|---|---|
| A-1 | Skandagiri | "Year-round" (`bestSeason`) | The portal notice of 19 Dec reads "temporarily suspended **on** 01-01-2027" (Skandagiri and Kaiwara). The earlier reading "from 1 Jan" was wrong; docs 23–33 now carry a correction note | Aranya Vihaara homepage, "LATEST NOTIFICATIONS & TREK UPDATES" | Owner: no batch on 1 Jan 2027; tell anyone booked. Change "Year-round" to "Subject to Forest Department notices (check Aranya Vihaara)". **Do not mark the trek closed** | Owner (D-03); Antigravity (E-10) | Awaiting approval |
| A-2 | Kyatanamakki | "1 Day · Easy · 5 km · Kalasa" (static) vs "2 Day · moderate · 14 km" (database) | Two different trips under one URL | doc 28 F-list; render 24 Dec | Owner says which trip runs. One source of truth | Owner (D-04); Antigravity | Blocked: owner |
| A-3 | Netravati | Base "Samse" | Base village unverified (D-05) | Catalogue line 151–158 | Confirm from the Aranya Vihaara trek page or our own trip records | Owner (D-05) | Blocked: owner |
| A-4 | Kumara Parvatha | Day 1 "Climb to Bhattara Mane" (overnight on the trail) | Reports say overnight stay in the sanctuary is banned and online booking is mandatory (C-08); Karnataka Tourism describes designated camping (C-09). The sources conflict | doc 23 C-08, C-09 | **Hold all promotion.** Owner confirms where our batch stays | Owner (C-08) | Blocked: owner |
| A-5 | Gokarna | Campaign phone 9187876375 (`seasonalCampaignCatalog.js` 374–375) differs from the main number | NAP consistency; possibly deliberate | doc 33 D-07 | If deliberate, label it "on-ground contact (Gokarna batch)". If not, use the main number | Owner (D-07) | Blocked: owner |
| A-6 | Gokarna | "Bonfires + cliff jumping at Half-Moon Beach" | Safety-sensitive activity; bonfire rules on beaches vary | Catalogue line 395 | **Remove "cliff jumping"** from marketing. Keep bonfires only if the stay permits them | Owner (C-15); Antigravity | Awaiting approval |
| A-7 | Kodachadri | "Hidlumane Falls mid-route swim stop", "swim break" | Swimming at falls is a recognised drowning risk; often prohibited | Catalogue lines 87, 94 | Replace with "short stop at Hidlumane Falls (no swimming)" | Owner (C-15) | Awaiting approval |
| A-8 | Kunti Betta | "Lake at base for coracle ride / swim" | The same issue | Catalogue line 297 (the Kunti Betta entry) | Remove "swim"; keep a coracle ride only if it is licensed | Owner (C-15) | Awaiting approval |
| A-9 | Kemmangundi | "Hebbe Falls swim break" (doc 23 C-15) | Same issue | doc 23 | Same fix | Owner (C-15) | Awaiting approval |
| A-10 | All | Season windows ("Sept–Feb", "Oct–May") | Unverified; Forest Department closures change them | doc 23 C-14 | "Post-monsoon, subject to Forest Department closures" until verified | Owner | Awaiting approval |
| A-11 | About page | "Certified trek leads" | No certifying body named | `/about`, rendered 24 Dec | Name the certification (for example a mountaineering course or first-aid course) **only if real**; otherwise "trained trek leads" | Owner (D-24) | Awaiting approval |

## 5. Internal-link plan (adds to doc 04 §4)

| From | To | Anchor | Delivered by |
|---|---|---|---|
| Each state destination page | Itineraries covering it; other places in the state | Place names | **Sprint B1** (implemented, not published) |
| Home and the first 12 trek cards | + Kudremukh, Netravati, Kyatanamakki | Trek names | **Sprint B1** (`featuredTreks()`) |
| Trek page ↔ destination guide | Each other | "Plan your Kudremukh visit" / "Book the Kudremukh trek" | E-16 (with the guides release) |
| Every trek page | Permits, difficulty, preparation guides | "How forest permits work" | E-16 |
| Comparison guides | Both trek pages | Trek names | E-16 |

## 6. Owner keyword intake (editable)

Add rows here. Claude maps each one using §1 and moves it into §2 with an owner URL.

| Date added | Keyword (as the owner wrote it) | Why it matters (owner) | Proposed owner URL | Existing page or new? | Facts needed | Mapped by | Status |
|---|---|---|---|---|---|---|---|
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |

When Search Console shows a query with impressions that no page targets, add it here with the source "GSC, [period]".

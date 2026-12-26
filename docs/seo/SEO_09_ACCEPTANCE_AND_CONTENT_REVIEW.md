# SEO 09: Acceptance audit and content review

Date: 21 December 2026. Part A is for the developer and owner. Part B is the owner's and trek leads' workbook.

The SEO work from phase 1 is already live: the production deployment is commit `0aabbc8` (20 December 2026). Every check in Part A was run on the live site and on a local build of the phase 2 branch, with the same results.

## Part A: Acceptance audit

### Results

| Check | Result |
|---|---|
| Sitemap | 217 addresses. All answer 200 and none is marked noindex |
| Canonical | Exactly one per page, and it matches the sitemap address |
| Titles, descriptions, H1 | Unique on all 217 pages. One H1 per page, and no skipped heading levels |
| Structured data | 623 blocks, all valid JSON. The names they use are visible on the page. No offers, prices or ratings |
| Internal links in the static HTML | 210 distinct links, none broken |
| Images | No broken local images. All 123 remote images load. Every image has alt text after the app starts |
| Rendered check (121 pages in a browser) | No script errors. Canonical and noindex stay correct after the app starts. Titles do not change |
| The 33 place pages removed from search | All open for visitors, with at least 246 words and noindex. Spot check of 103 unlisted place addresses: all 200, noindex and working |
| Trek pages | Every listed trek is in the sitemap |
| Private pages | Sign-in, account, bookings and search send `X-Robots-Tag: noindex`. Staff portals also send nofollow, noarchive and nosnippet, and robots.txt blocks them |
| Unknown address | 404 with noindex |
| Old addresses | `/refund-policy`, `/gallery/` and `/index.html` redirect permanently (308) |
| Tracking parameters | `?utm_source=` keeps the clean canonical |

### Fixed in phase 2

- **State guide titles.** On 4 page types the app showed a different title from the static HTML, for example "Shore Temple, Chengalpattu — Tamil Nadu" instead of "Shore Temple, Chengalpattu". The app now uses the same text.
- **A trap in page generation.** If the generator ran twice over the same build, every page would get a second canonical pointing to the homepage. This never reached the live site, but it happened in a local test. The build now stops with an error instead, and a test checks this.

### Known, not changed

| Item | Why it stays |
|---|---|
| 27 state-guide titles are 61 to 65 characters | Google shortens them in results. Shorten them when the state guides are rewritten |
| `/destinations/dst-gokarna` and `/destinations/dst-kyatanamakki` breadcrumbs link to place pages that are noindex | Harmless: they still work for visitors |
| `/experiences/<unknown>` shows the trek list without noindex once the app starts | The static HTML already sends noindex, which Google obeys without running the app. Treks published only in the database use the same address, so changing this needs care. Developer option |
| `/login`, `/register`, `/profile` show two H1 headings | They are noindex |
| Loading screen | It hides the page for up to 5 seconds while the app starts. It was added on purpose, so it is an owner decision. See SEO_10 |

## Part B: Content review workbook

**Rule for this review:** nothing below was corrected automatically. Where the site disagrees with itself or with a public source, both figures are shown. A trek lead who knows the route must decide. The trek catalogue itself says its figures "were never independently verified".

The 11 guides take distance, duration, grade and season from the trek listing. Correct the listing (Control Room or `src/data/trekCatalog.js`) and the guide follows.

### Priority 1: safety and legal, settle before promoting

| Trip | Issue | Sources |
|---|---|---|
| **Kumara Parvatha** (listing, and the Dakshina Kannada guide) | The listing sells a two-day trip with a night at a camp or rest house near Shesha. A March 2026 report says the forest department banned overnight stays, made online booking mandatory, moved the start to 5:30 am, limited numbers to 150 a day, and closes the trail in monsoon and summer. Karnataka Tourism still says camping is allowed at designated points with permission. Confirm the current rule before selling another departure | [Asianet Newsable](https://newsable.asianetnews.com/karnataka-news/kumara-parvatha-trek-from-kukke-subramanya-now-requires-online-booking-overnight-stays-banned-articleshow-cdgrnes), [Inshorts](https://inshorts.com/en/news/online-booking-for-kumara-parvatha-trek-now--overnight-stay-banned-1773405759553), [Karnataka Tourism](https://karnatakatourism.org/en/attractions/kumara-parvatha) |
| **Kudremukh division**: Kudremukh, Netravati, Kodachadri, Narasimha Parvatha | In January 2026 the division closed all trails "from January 14 until further notice" because of fire risk. Two of the listed seasons run to February. Check whether a 2027 order exists before taking bookings for January to March | [Deccan Herald](https://www.deccanherald.com/india/karnataka/trekking-temporarily-banned-in-kudremukh-wildlife-division-to-prevent-forest-fires-3862929) |
| **Skandagiri** (listing, Karnataka guide, both drafts) | The listing starts the climb at 1:30 AM. Karnataka Tourism describes mandatory online permits, about 150 to 200 people per slot and a 4:00 to 4:15 AM start | [Karnataka Tourism](https://www.karnatakatourism.org/skandagiri-trek/) |
| **Kunti Betta** night trek | Night trekking is restricted at several hills near Bengaluru. No current rule was found for Kunti Betta | Unverified |
| **Mullayanagiri** | Since 1 September 2025 visitors need an online booking, in two time slots (6 am to 12 noon and 1 pm to 6 pm), with a fee per vehicle. The guide does not mention this. Status in 2027 not confirmed | [Deccan Herald](https://www.deccanherald.com/india/karnataka/online-booking-for-mullayyanagiri-bababudangiri-from-sept-1-3703974) |
| **All forest treks** | A Karnataka forest department procedure requires a trained nature guide on trails | [Deccan Chronicle](https://www.deccanchronicle.com/amp/southern-states/karnataka/trekking-without-nature-guide-wont-be-allowed-karnataka-forest-minister-releases-sop-1951020) |

### Priority 2: figures that disagree

**Netravati**

| Item | Values found |
|---|---|
| Height | Listing 1,513 m. Listing highlights 1,520 m. Other operators 1,250 to 1,526 m |
| Distance | Listing 20 km. The listing's own FAQ says 13 to 14 km and "around 14 km". Operators 12 to 18 km |
| Grade | Listing "Difficult". The listing's own FAQ says "easy to moderate… ideal for first-time trekkers". The guide follows the listing |
| Stay | Highlights: tents with mattresses. Elsewhere: shared homestay rooms |
| Pickup points | Indiranagar, Domlur, Yeshwanthpur, Goraguntepalya in one place; Decathlon Brigade Road, Yeshwanthpur Metro, Goraguntepalya in another |
| Lunch | On the peak in one place, at the homestay in another |
| Region | Listing "Samse". The live database shows "Charmadi" |

Operator figures: [Backpackers United](https://backpackersunited.in/tour/nethravathi-trek), [TrekUp India](https://www.trekupindia.com/?p=6099).

**Mullayanagiri**

| Item | Values found |
|---|---|
| Distance | Listing 8 km. Its own itinerary says 3 to 4 km one way, about 3 hours up |
| Height | Listing 1,930 m. Confirm against [Karnataka Tourism](https://karnatakatourism.org/top-5-mountains-of-karnataka) |
| Breakfast | The itinerary reaches Sarpadhari at 6 AM, then has "breakfast at the homestay" |

**Kyatanamakki**

| Item | Values found |
|---|---|
| Distance | Listing 5 km, "Easy", with jeep. Another operator lists 11 km both ways |
| Height | 1,400 m: no source found |
| Timing | Pickup 10 PM, arrival at the jeep point 4:30 AM, for about 300 km |
| Access | Jeep access and any permit for 2027 are unconfirmed |

Sources: [Namma Trip](https://nammatrip.in/events/kyatanamakki-trek-from-bangalore), [Outlook Traveller](https://www.outlooktraveller.com/destinations/india/kyatanamakki-offbeat-hill-station-in-karnataka).

**Other trips named in the guides**

| Trip | Issue |
|---|---|
| Kumara Parvatha | Listing 26 km. The itinerary adds up to about 20 km. Karnataka Tourism says 25 to 28 km |
| Narasimha Parvatha | Listing 826 m and 24 km. Published figures are about 1,150 m and 13 to 15 km. A permit is needed |
| Tadiandamol | Tag says "Second-highest in Karnataka". The catalogue's own heights are lower than Mullayanagiri (1,930 m), Baba Budangiri (1,895 m) and Kudremukh (1,894 m): Tadiandamol is 1,748 m |
| Kodachadri | Base Kollur in one place, Nittur and Karigatte in another. 18 km although the descent is by jeep |
| Gokarna | A listing highlight offers cliff jumping at Half Moon Beach; the guide warns about swimming. Stay is "camp or shack" |
| Gangadikal, Valikunja, Seethabumi | Season "October to May", which runs through the usual fire-closure months |
| Deviramma Betta | Access may be limited to the Deepavali climb. Not verified |
| Coorg trip | Rafting and the elephant camp are seasonal. The guide already says so |
| Bandaje | Overnight camping permission not verified |

Height sources: [Karnataka Tourism](https://karnatakatourism.org/top-5-mountains-of-karnataka), [Indiahikes: Narasimha Parvatha](https://www.indiahikes.com/documented-trek/narasimha-parvatha-trek).

### Approval checklist for each guide

For every guide, a trek lead initials each line or writes the correction. Publish changes only after the whole guide is signed.

**Common to all 11 guides**

- [ ] Permit: who books it, where, and whether the price includes it
- [ ] Guide requirement: does the forest department's nature guide come with the group?
- [ ] Safety advice is right for this route
- [ ] Season, including fire-season and monsoon closures
- [ ] Reporting point and time
- [ ] Transport: vehicle type and pickup points in Bengaluru
- [ ] Photographs show this place, not a similar one
- [ ] Trek lead name: ______ Date: ______

**Extra items for each guide**

| Guide | Address | Also confirm |
|---|---|---|
| Karnataka | `/destinations/in-ka` | Skandagiri and Kunti Betta night climbs are allowed, and at what time |
| Chikkamagaluru | `/destinations/ka-chikkamagaluru` | Mullayanagiri registration. Advice on staying at Kalasa or Samse |
| Dakshina Kannada | `/destinations/ka-dakshina-kannada` | Kumara Parvatha overnight rule and start time. Bandaje camping permission |
| Shivamogga | `/destinations/ka-shivamogga` | Kodachadri base (Kollur or Nittur). Narasimha Parvatha height, distance and permit |
| Kodagu | `/destinations/ka-kodagu` | Tadiandamol monsoon closure. Whether rafting and the elephant camp run |
| Uttara Kannada | `/destinations/ka-uttara-kannada` | Swimming advice. Optional stops at Mirjan Fort and Yana |
| Kudremukh | `/destinations/dst-kudremukh` | 22 km, 1,894 m, "moderate", September to February. The jeep to Mullodi. Homestay, not camping |
| Netravati | `/destinations/dst-netravati` | Every item in the Netravati table above |
| Mullayanagiri | `/destinations/dst-mullayanagiri` | Distance. Registration and slot. No water on the ridge |
| Kyatanamakki | `/destinations/dst-kyatanamakki` | Distance with and without the jeep. Arrival time. Health warning for the jeep ride |
| Gokarna | `/destinations/dst-gokarna` | Camp or shack. Cliff jumping. Walking direction and beaches visited |

### The two article drafts

Both are in `docs/seo/drafts/` and are **not published**. The site has nowhere to publish them yet (see SEO_13).

| Draft | Words | Before it can be published |
|---|---|---|
| `weekend-treks-from-bengaluru.md` | 434 | Every figure in its table depends on the conflicts above. It recommends Skandagiri and Kunti Betta night climbs. It needs an author name and a date |
| `beginner-treks-near-bengaluru.md` | 414 | It recommends trips whose grade is disputed (Netravati, Kyatanamakki) and night climbs. Confirm minimum ages and fitness advice. It needs an author name and a date |

### Mertigutta: no guide written

The site has no listing or place page for Mertigutta. The code mentions "Merthi Gudda" only once. A guide needs:

1. Agreed name and spelling, and any other names used locally
2. District and nearest village, with map coordinates for the trailhead and summit
3. Distance (one way or both ways), walking time and height gain
4. Summit height, with its source
5. Grade, and who it is not suitable for
6. Season and closure months
7. Permit: needed or not, where to book, and whether a forest guide is required
8. Base village, reporting point and time
9. Transport from Bengaluru and pickup points
10. Day-by-day itinerary, stay and meals
11. Price and what it includes, entered in the Control Room
12. At least three of your own photographs
13. A trek lead who has walked the route and signs the guide

With these, the listing can be published first and the guide written after it.

# 98 — Route-Level SEO Acceptance Matrix (217 Sitemap URLs + Edge & Private Routes)

**Date:** 24 Dec 2026 · **Branch / HEAD:** `release/anthariksha-dec-2026` @ `9c5dda3350de68f2ec9eac688228a34c51873d4e`
**Evidence source:** `audit_217_routes_seo.mjs` executed against offline `build:staging` `dist/` (`217` prerendered HTML files, `217` sitemap URLs). Static `SEO_CHECK_DIST=1` suites (`test_seo_sitemap`, `test_seo_content`, `test_seo_performance`, `test_seo_sprint_a`, `test_seo_sprint_b1`) additionally re-verified the final offline `build:production` `dist/` after adding `data-lenis-prevent` (no head/metadata change).

> [!NOTE]
> Every row in the 217-URL matrix checks: file exists, `lang="en-IN"`, unique `<title>` (≥12 chars), unique `<meta name="description">` (70–160 chars), exact 1 `<h1>`, zero heading-level skips, exact 1 `canonical` === `<loc>`, `og:url` === `<loc>`, `hreflang="en-IN"` === `<loc>`, zero `noindex`, `og:site_name="Anthariksha Trekkers"`, `og:locale="en_IN"`, `og:image:alt === title`, `twitter:card="summary_large_image"`, `twitter:image:alt === title`, local `og:image` file exists in `dist/`, valid JSON-LD with allowed `@type` only (`TravelAgency`, `BreadcrumbList`, `WebSite`, `TouristTrip`, `TouristDestination`), zero `Offer`/`aggregateRating`/`review`/`InStock`, and zero emails/secrets/internal API paths in `<head>`.

## 1. Summary Counts

| Metric | Result |
|---|---|
| Sitemap URLs / Prerendered HTML files | **217 / 217** |
| Routes passing all technical SEO + OG checks | **217 / 217** |
| Failures | **0** |
| Local `og:image` assets verified on disk | **57** (0 missing) |
| External verified Wikimedia `og:image` URLs | **160** |
| Routes using `logo.png` fallback `og:image` | **1** (`/tamil-nadu/destinations/point-calimere-wildlife-sanctuary` — ledger intentionally empty `[]`, no verified landmark photo) |
| JSON-LD parse / forbidden-field errors | **undefined** |
| Heading-level skip issues | **undefined** |
| Emails / secrets / internal API paths in `<head>` | **undefined** |

### Section Breakdown

| Section | Count | PASS | FAIL |
|---|---|---|---|
| Static / Fixed Pages | 20 | 20 | 0 |
| Trek & Experience Detail Pages | 25 | 25 | 0 |
| Explorer Destination Guides | 11 | 11 | 0 |
| State Guides & Indexes | 8 | 8 | 0 |
| State Destinations | 124 | 124 | 0 |
| State Itineraries | 29 | 29 | 0 |

## 2. Utility Shells, Unknown Slugs, Invalid State Routes, DB-Only Trips & Private Portals

### 2.1 Build Utility Shells

| File | `robots` | Canonical | `og:url` | Prerender body | Status |
|---|---|---|---|---|---|
| `dist/404.html` | `noindex` | NONE | NONE | NO | **PASS** |
| `dist/app-shell.html` | `noindex, follow` | NONE | NONE | NO | **PASS** |

### 2.2 Live Headless-Chrome Post-Hydration Matrix (SPA + `app-shell.html` / `404.html`)

| Route | HTTP (SPA sim) | Post-hydration `robots` | Post-hydration Canonical | `og:url` | `hreflang` | JSON-LD `@type` | Verdict / Owner Dependency |
|---|---|---|---|---|---|---|---|
| `/experiences/no-such-trek-xyz` | 200 | `noindex, follow` | NONE | NONE | NONE | TravelAgency | PASS (`noindex, follow`) |
| `/tamil-nadu/destinations/no-such-place` | 200 | `NONE` | self | self | self | TravelAgency, BreadcrumbList | **FAIL (S-1 — fixed by unapplied `SEO_42` patch; owner decision D-28)** |
| `/kerala/itineraries/no-such-trail` | 200 | `NONE` | self | self | self | TravelAgency, BreadcrumbList | **FAIL (S-1 — fixed by unapplied `SEO_42` patch; owner decision D-28)** |
| `/experiences/gadaikallu` | 200 | `NONE` | self | self | self | TravelAgency, BreadcrumbList | **OWNER DECISION (S-3 / D-27): static shell `noindex`, runtime indexable, absent from sitemap** |
| `/experiences/bandaje-ballalarayana-durga` | 200 | `NONE` | self | self | self | TravelAgency, BreadcrumbList | **OWNER DECISION (S-3 / D-27): static shell `noindex`, runtime indexable, absent from sitemap** |
| `/destinations/dst-tadiandamol` | 200 | `noindex, follow` | NONE | NONE | NONE | TravelAgency | PASS (`noindex, follow`) |
| `/login` | 200 | `noindex, nofollow` | NONE | NONE | NONE | TravelAgency | PASS (`noindex, nofollow`) |
| `/my-bookings` | 200 | `noindex, nofollow` | NONE | NONE | NONE | TravelAgency | PASS (`noindex, nofollow`) |
| `/review` | 200 | `noindex, nofollow` | NONE | NONE | NONE | TravelAgency | PASS (`noindex, nofollow`) |
| `/control-room` | 200 | `noindex, nofollow` | NONE | NONE | NONE | TravelAgency | PASS (`noindex, nofollow`) |
| `/trek-lead` | 200 | `noindex, nofollow` | NONE | NONE | NONE | TravelAgency | PASS (`noindex, nofollow`) |
| `/completely-unknown-route` | 404 | `noindex` | NONE | NONE | NONE | TravelAgency | PASS (404 + `noindex`) |

> [!WARNING]
> Note on soft-404 status codes: `vercel.json` rewrites `/:section(experiences|destinations)/:slug` and `/:state(...)/:kind(itineraries|destinations)/:slug` to `/app-shell` (HTTP `200`), so unknown slugs under those prefixes return HTTP `200` with `noindex, follow` (once `SEO_42` is applied for state slugs) rather than HTTP `404`. Truly unknown top-level paths return HTTP `404` (`dist/404.html`).

### 2.3 Private / Staff Portal Protection (`public/robots.txt` + `vercel.json`)

| Path prefix | `robots.txt` | `vercel.json` `X-Robots-Tag` | `Cache-Control` / `Referrer-Policy` |
|---|---|---|---|
| `/control-room`, `/antariksha-control-panel`, `/trek-lead`, `/lead-portal` (+ subpaths) | `Disallow:` | `noindex, nofollow, noarchive, nosnippet` | `no-store, max-age=0` / `no-referrer` |
| `/login`, `/register`, `/profile`, `/my-bookings`, `/account`, `/wishlist`, `/unsubscribe`, `/search`, `/verify-certificate` (+ subpaths) | Crawlable (so crawler sees `noindex`) | `noindex, nofollow` | Default |
| `/review`, `/review/*` | Crawlable | `noindex, nofollow` | Default / `no-referrer` |

### 2.4 Notable Data / Owner Dependencies Affecting Route Content

- **N-4 / D-31 (Prices — unchanged in this pass):** Per Report 48 (production DB-mode probe), `Kyatanamakki` renders ₹4,499 (DB) vs ₹3,299 (static fallback) and `Manali` renders ₹25,999 (DB) vs ₹18,999 (static fallback). The other 23 treks match. No price was altered.
- **Without Transport pricing:** All 25 regular treks remain `On enquiry` (checkout blocked) until verified fares are supplied by the owner.
- **Point Calimere Wildlife Sanctuary (`/tamil-nadu/destinations/point-calimere-wildlife-sanctuary`):** Only 1 of 217 routes using `logo.png` as `og:image`, because `tamilNaduImages.js` intentionally keeps `[]` pending a verified copyright-safe landmark photograph.
- **Image `alt` audit (5 rendered pages in live Chrome):** `0` missing `alt` attributes and `0` broken images across `/` (70 imgs), `/experiences` (37), `/experiences/kudremukh` (7), `/new-year-gokarna-2027` (4), and `/tamil-nadu` (38). Remaining `alt=""` tags are strictly decorative `BrandLogo` marks beside visible `"Anthariksha Trekkers"` text (`logo-192.png`) and decorative hero background texture on `/experiences`.

## 3. Complete 217-Route Matrix

### 3.1 Static / Fixed Pages (20)

| Route | Lang | Title (len) | Desc len | H1 | Canon/OG/Hreflang | `og:image` | Alt & Site/Locale | JSON-LD `@type` | Status |
|---|---|---|---:|---:|---|---|---|---|---|
| `/` | en-IN | Anthariksha Trekkers: Western Ghats Treks from Bangalore (56) | 153 | 1 | OK | local `.webp` | OK | TravelAgency, WebSite | **PASS** |
| `/experiences` | en-IN | All Treks & Trips from Bangalore \| Anthariksha Trekkers (55) | 147 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/destinations` | en-IN | Trekking Destinations in India \| Anthariksha Trekkers (53) | 149 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/explore` | en-IN | Explore Trips by Category \| Anthariksha Trekkers (48) | 126 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/homestays` | en-IN | Malnad & Coorg Homestays \| Anthariksha Trekkers (47) | 120 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/packages` | en-IN | Trek Packages & Private Group Trips \| Anthariksha Trekkers (58) | 138 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/pricing` | en-IN | Trek Prices & Inclusions \| Anthariksha Trekkers (47) | 119 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/offers` | en-IN | Trek Offers & Seasonal Deals \| Anthariksha Trekkers (51) | 136 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/new-year-gokarna-2027` | en-IN | Gokarna Beach New Year 2027 Trip \| Anthariksha Trekkers (55) | 136 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/gallery` | en-IN | Trek Photo Gallery \| Anthariksha Trekkers (41) | 105 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/faq` | en-IN | Trekking FAQs: Fitness, Pickup, Refunds \| Anthariksha (53) | 115 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/about` | en-IN | About Anthariksha Trekkers, Bangalore (37) | 118 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/contact` | en-IN | Contact & Plan a Custom Trek \| Anthariksha Trekkers (51) | 125 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/privacy-policy` | en-IN | Privacy Policy \| Anthariksha Trekkers (37) | 103 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/terms-and-conditions` | en-IN | Terms & Conditions \| Anthariksha Trekkers (41) | 112 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/cancellation-refund-policy` | en-IN | Cancellation & Refund Policy \| Anthariksha Trekkers (51) | 120 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/booking-policy` | en-IN | Booking Policy \| Anthariksha Trekkers (37) | 90 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/cookie-policy` | en-IN | Cookie Policy \| Anthariksha Trekkers (36) | 96 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/data-protection` | en-IN | Data Protection & Retention \| Anthariksha Trekkers (50) | 103 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/subprocessors` | en-IN | Subprocessors \| Anthariksha Trekkers (36) | 93 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList | **PASS** |

### 3.2 Trek & Experience Detail Pages (25)

| Route | Lang | Title (len) | Desc len | H1 | Canon/OG/Hreflang | `og:image` | Alt & Site/Locale | JSON-LD `@type` | Status |
|---|---|---|---:|---:|---|---|---|---|---|
| `/experiences/kudremukh` | en-IN | Kudremukh Trek from Bangalore: Itinerary & Price (48) | 152 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/kodachadri` | en-IN | Kodachadri Trek from Bangalore: Itinerary & Price (49) | 156 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/tadiandamol` | en-IN | Tadiandamol Trek from Bangalore: Itinerary & Price (50) | 154 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/kumara-parvatha` | en-IN | Kumara Parvatha Trek from Bangalore: Itinerary & Price (54) | 155 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/netravati` | en-IN | Netravati Peak Trek from Bangalore: Itinerary & Price (53) | 151 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/skandagiri` | en-IN | Skandagiri Sunrise Trek from Bangalore: Itinerary & Price (57) | 157 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/kunti-betta` | en-IN | Kunti Betta Night Trek from Bangalore: Itinerary & Price (56) | 154 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/ettina-bhuja` | en-IN | Ettina Bhuja Trek from Bangalore: Itinerary & Price (51) | 151 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/mullayanagiri` | en-IN | Mullayanagiri Trek from Bangalore: Itinerary & Price (52) | 155 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/narasimha-parvatha` | en-IN | Narasimha Parvatha Trek from Bangalore: Itinerary & Price (57) | 155 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/gokarna` | en-IN | Gokarna Beach Trek from Bangalore: Itinerary & Price (52) | 152 | 1 | OK | local `.jpg` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/bandaje` | en-IN | Bandaje Falls Trek from Bangalore: Itinerary & Price (52) | 153 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/kurinjal` | en-IN | Kurinjal Peak Trek from Bangalore: Itinerary & Price (52) | 155 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/ballalarayana-durga` | en-IN | Ballalarayana Durga Trek from Bangalore: Itinerary & Price (58) | 154 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/gangadikal` | en-IN | Gangadikal Peak Trek from Bangalore: Itinerary & Price (54) | 157 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/valikunja` | en-IN | Valikunja Trek from Bangalore: Itinerary & Price (48) | 151 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/seethabumi` | en-IN | Seethabumi Peak Trek from Bangalore: Itinerary & Price (54) | 157 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/baba-budangiri` | en-IN | Baba Budangiri Trek from Bangalore: Itinerary & Price (53) | 156 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/kemmangundi-z-point` | en-IN | Kemmangundi Z-Point Trek from Bangalore: Itinerary & Price (58) | 154 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/deviramma-betta` | en-IN | Deviramma Betta Trek from Bangalore: Itinerary & Price (54) | 155 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/kyatanamakki` | en-IN | Kyatanamakki Hill Trek from Bangalore: Itinerary & Price (56) | 151 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/chikmagalur-backpacking` | en-IN | Chikmagalur Backpacking from Bangalore: Itinerary & Price (57) | 152 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/coorg` | en-IN | Coorg Adventure Trek from Bangalore: Itinerary & Price (54) | 151 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/wayanad` | en-IN | Wayanad Expedition from Bangalore: Itinerary & Price (52) | 158 | 1 | OK | local `.jpg` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/experiences/manali` | en-IN | Manali Adventure Expedition: Itinerary & Price (46) | 157 | 1 | OK | local `.jpg` | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |

### 3.3 Explorer Destination Guides (11)

| Route | Lang | Title (len) | Desc len | H1 | Canon/OG/Hreflang | `og:image` | Alt & Site/Locale | JSON-LD `@type` | Status |
|---|---|---|---:|---:|---|---|---|---|---|
| `/destinations/in-ka` | en-IN | Karnataka Trekking Destinations by District (43) | 139 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/destinations/ka-chikkamagaluru` | en-IN | Chikmagalur Trekking Guide: Peaks & Trails (42) | 148 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/destinations/dst-kudremukh` | en-IN | Kudremukh Trek Guide: Permit, Season & Grade (44) | 136 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/destinations/ka-shivamogga` | en-IN | Shivamogga Treks: Kodachadri & Agumbe Guide (43) | 141 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/destinations/ka-kodagu` | en-IN | Coorg Treks: Tadiandamol & Kodagu Guide (39) | 144 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/destinations/ka-dakshina-kannada` | en-IN | Dakshina Kannada Treks: Kumara Parvatha & Bandaje (49) | 144 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/destinations/dst-netravati` | en-IN | Netravati Peak Trek Guide: Route & Season (41) | 127 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/destinations/dst-mullayanagiri` | en-IN | Mullayanagiri Trek Guide: Highest Peak in Karnataka (51) | 128 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/destinations/ka-uttara-kannada` | en-IN | Uttara Kannada Treks: Gokarna Coast Guide (41) | 143 | 1 | OK | local `.jpg` | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/destinations/dst-gokarna` | en-IN | Gokarna Beach Trek Guide: Route & Best Season (45) | 134 | 1 | OK | local `.jpg` | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/destinations/dst-kyatanamakki` | en-IN | Kyatanamakki Hills Guide: Jeep, Trek & Sunrise (46) | 138 | 1 | OK | local `.webp` | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |

### 3.4 State Guides & Indexes (8)

| Route | Lang | Title (len) | Desc len | H1 | Canon/OG/Hreflang | `og:image` | Alt & Site/Locale | JSON-LD `@type` | Status |
|---|---|---|---:|---:|---|---|---|---|---|
| `/tamil-nadu` | en-IN | Tamil Nadu Travel Guide & Itineraries \| Anthariksha Trekkers (60) | 144 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/tamil-nadu/itineraries` | en-IN | Tamil Nadu Itineraries \| Anthariksha Trekkers (45) | 139 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/kerala` | en-IN | Kerala Travel Guide & Itineraries \| Anthariksha Trekkers (56) | 139 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/kerala/itineraries` | en-IN | Kerala Itineraries \| Anthariksha Trekkers (41) | 135 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/maharashtra` | en-IN | Maharashtra Travel Guide & Itineraries (38) | 144 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/maharashtra/itineraries` | en-IN | Maharashtra Itineraries \| Anthariksha Trekkers (46) | 140 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/andhra-pradesh` | en-IN | Andhra Pradesh Travel Guide & Itineraries (41) | 147 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList | **PASS** |
| `/andhra-pradesh/itineraries` | en-IN | Andhra Pradesh Itineraries \| Anthariksha Trekkers (49) | 143 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList | **PASS** |

### 3.5 State Destinations (124)

| Route | Lang | Title (len) | Desc len | H1 | Canon/OG/Hreflang | `og:image` | Alt & Site/Locale | JSON-LD `@type` | Status |
|---|---|---|---:|---:|---|---|---|---|---|
| `/tamil-nadu/destinations/marina-beach-chennai` | en-IN | Marina Beach & Coastal Promenade, Chennai (41) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/government-museum-egmore-chennai` | en-IN | Government Museum & Art Gallery, Egmore, Chennai (48) | 149 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/shore-temple-mahabalipuram` | en-IN | Mamallapuram Shore Temple & Monuments, Chengalpattu (51) | 148 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/pancha-rathas-mahabalipuram` | en-IN | Pancha Rathas Monolithic Rock Shrines, Chengalpattu (51) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/kanchipuram-kailasanathar-silk-city` | en-IN | Kanchipuram Temple Precinct & Silk Town, Tamil Nadu (51) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/vellore-fort-jalakandeswarar` | en-IN | Vellore Fort & Jalakandeswarar Temple, Tamil Nadu (49) | 149 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/arunachaleswarar-temple-girivalam-tiruvannamalai` | en-IN | Arunachaleswarar Temple & Girivalam Hill, Tiruvannamalai (56) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/gingee-fort-villupuram` | en-IN | Gingee Fort (Senji Citadel), Villupuram (39) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/pichavaram-mangrove-forest` | en-IN | Pichavaram Mangrove Forest & Backwaters, Cuddalore (50) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/tranquebar-fort-dansborg` | en-IN | Tharangambadi (Tranquebar) & Fort Dansborg, Mayiladuthurai (58) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/point-calimere-wildlife-sanctuary` | en-IN | Point Calimere (Kodiakkarai) Wildlife Sanctuary, Tamil Nadu (59) | 155 | 1 | OK | `logo.png` | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/thanjavur-brihadeeswarar-temple` | en-IN | Thanjavur Brihadeeswarar Temple & Maratha Palace, Tamil Nadu (60) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/gangaikonda-cholapuram` | en-IN | Gangaikonda Cholapuram Temple, Ariyalur (39) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/srirangam-ranganathaswamy-trichy` | en-IN | Srirangam & Tiruchirappalli Rockfort, Tamil Nadu (48) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/sittanavasal-cave-temple-pudukkottai` | en-IN | Sittanavasal Cave Temple & Jain Beds, Pudukkottai (49) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/karaikudi-chettinad-mansions` | en-IN | Karaikudi & Chettinad Heritage Villages, Sivaganga (50) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/madurai-meenakshi-amman-temple` | en-IN | Madurai Meenakshi Temple & Historic Core, Tamil Nadu (52) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/rameswaram-pamban-island` | en-IN | Rameswaram & Pamban Sea Bridge, Ramanathapuram (46) | 143 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/dhanushkodi-arichal-munai` | en-IN | Dhanushkodi & Arichal Munai, Ramanathapuram (43) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/kodaikanal-palani-hills` | en-IN | Kodaikanal & Palani Hills, Dindigul \| Anthariksha Trekkers (58) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/palani-murugan-hill-temple` | en-IN | Palani Dhandayuthapani Swamy Hill Temple, Dindigul (50) | 151 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/meghamalai-high-wavy-mountains` | en-IN | Meghamalai (High Wavy Mountains), Theni (39) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/ooty-botanical-garden-udhagamandalam` | en-IN | Udhagamandalam (Ooty) Botanical Gardens & Lake, Nilgiris (56) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/doddabetta-peak-nilgiris` | en-IN | Doddabetta Peak & Shola Trail, Nilgiris (39) | 157 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/coonoor-nilgiri-mountain-railway` | en-IN | Coonoor, Sim’s Park & Dolphin’s Nose, Nilgiris (46) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/kotagiri-catherine-falls` | en-IN | Kotagiri, Catherine Falls & Elk Falls, Nilgiris (47) | 149 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/mudumalai-tiger-reserve-theppakadu` | en-IN | Mudumalai Tiger Reserve (Theppakadu), Nilgiris (46) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/valparai-tea-estates-shola` | en-IN | Valparai Plateau & 40 Hairpin Bends, Coimbatore (47) | 157 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/topslip-anamalai-tiger-reserve` | en-IN | Topslip — Anamalai Tiger Reserve, Coimbatore (44) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/yercaud-shevaroy-hills` | en-IN | Yercaud & Shevaroy Hills, Salem \| Anthariksha Trekkers (54) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/kolli-hills-agaya-gangai` | en-IN | Kolli Hills & Agaya Gangai Waterfall, Namakkal (46) | 157 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/hogenakkal-falls-dharmapuri` | en-IN | Hogenakkal Falls & Cauvery Gorge, Dharmapuri (44) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/courtallam-main-falls-tenkasi` | en-IN | Courtallam (Kutralam) Waterfalls, Tenkasi (41) | 151 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/manimuthar-falls-kmtr` | en-IN | Manimuthar Falls & KMTR Buffer Trail, Tirunelveli (49) | 148 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/kanniyakumari-triveni-sangam` | en-IN | Kanniyakumari & Vivekananda Rock Memorial, Tamil Nadu (53) | 149 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/tamil-nadu/destinations/padmanabhapuram-wooden-palace` | en-IN | Padmanabhapuram Wooden Palace, Kanniyakumari (44) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/munnar-tea-estates-idukki` | en-IN | Munnar Tea Highlands & Top Station Corridor, Idukki (51) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/eravikulam-national-park-rajamalai` | en-IN | Eravikulam National Park (Rajamalai), Idukki (44) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/vagamon-pine-meadows-idukki` | en-IN | Vagamon Pine Valley & Barren Meadows, Idukki (44) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/periyar-tiger-reserve-thekkady` | en-IN | Periyar Tiger Reserve & Thekkady Lake, Idukki (45) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/alleppey-alappuzha-backwaters` | en-IN | Alappuzha (Alleppey) Backwaters & Kuttanad Canals, Kerala (57) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/kumarakom-vembanad-bird-sanctuary` | en-IN | Kumarakom & Vembanad Bird Sanctuary, Kottayam (45) | 150 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/fort-kochi-mattancherry-heritage` | en-IN | Fort Kochi, Chinese Fishing Nets & Mattancherry Palace (54) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/athirappilly-vazhachal-waterfalls` | en-IN | Athirappilly & Vazhachal Waterfalls, Thrissur (45) | 149 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/thrissur-vadakkunnathan-cultural-capital` | en-IN | Thrissur Heritage Core & Vadakkunnathan Temple, Kerala (54) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/guruvayur-sri-krishna-temple` | en-IN | Guruvayur Sri Krishna Temple & Anakotta, Thrissur (49) | 151 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/silent-valley-national-park-palakkad` | en-IN | Silent Valley National Park (Sairandhri Safari), Palakkad (57) | 157 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/parambikulam-tiger-reserve-palakkad` | en-IN | Parambikulam Tiger Reserve & Bamboo Rafting, Palakkad (53) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/palakkad-fort-tipu-citadel` | en-IN | Palakkad Fort (Tipu’s Citadel) & Malampuzha, Kerala (51) | 157 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/nelliyampathy-hills-palakkad` | en-IN | Nelliyampathy Cloud Hills & Seetharkundu, Palakkad (50) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/edakkal-caves-neolithic-wayanad` | en-IN | Edakkal Caves & Ambukuthi Mala Petroglyphs, Wayanad (51) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/banasura-sagar-chembra-wayanad` | en-IN | Banasura Sagar Dam, Lakkidi & Chembra Foothills, Wayanad (56) | 157 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/muthanga-tholpetty-wayanad-wildlife` | en-IN | Wayanad Wildlife Sanctuary (Muthanga & Tholpetty), Kerala (57) | 148 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/bekal-fort-beach-kasaragod` | en-IN | Bekal Fort & Coastal Promenade, Kasaragod (41) | 150 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/ranipuram-hills-kasaragod` | en-IN | Ranipuram Shola Hills & Trek Trail, Kasaragod (45) | 148 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/muzhappilangad-drive-in-beach-kannur` | en-IN | Muzhappilangad Drive-in Beach & Kannur Coast, Kerala (52) | 151 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/kappad-beach-kozhikode` | en-IN | Kappad Historic Beach & Beypore Heritage (Kozhikode), Kerala (60) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/varkala-cliff-papanasam-beach` | en-IN | Varkala Red Laterite Cliff & Papanasam Beach, Kerala (52) | 151 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/kovalam-lighthouse-beach` | en-IN | Kovalam Crescent Bays & Vizhinjam Lighthouse, Kerala (52) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/padmanabhaswamy-temple-thiruvananthapuram` | en-IN | Sree Padmanabhaswamy Temple & East Fort Heritage, Kerala (56) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/napier-museum-kuthiramalika-trivandrum` | en-IN | Napier Museum & Sree Chitra Art Gallery, Thiruvananthapuram (59) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/ponmudi-hills-thiruvananthapuram` | en-IN | Ponmudi Golden Ridge & Kallar Forest Valley, Kerala (51) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/ashtamudi-backwaters-jatayu-kollam` | en-IN | Ashtamudi Backwaters, Munroe Island & Jatayu Belt, Kollam (57) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/kerala/destinations/palaruvi-falls-thenmala-kollam` | en-IN | Palaruvi Waterfalls & Thenmala Ecotourism, Kollam (49) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/gateway-of-india-colaba-mumbai` | en-IN | Gateway of India & Colaba Waterfront, Mumbai City (49) | 150 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/csmt-victorian-heritage-mumbai` | en-IN | CSMT UNESCO Terminus & Victorian Precinct, Mumbai City (54) | 151 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/elephanta-caves-island-mumbai` | en-IN | Elephanta Caves (Gharapuri Island), Raigad (42) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/kanheri-caves-sanjay-gandhi-national-park` | en-IN | Kanheri Caves & Sanjay Gandhi National Park, Mumbai Suburban (60) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/matheran-vehicle-free-hill-station` | en-IN | Matheran Vehicle-Free Hill Station, Raigad (42) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/murud-janjira-alibaug-coastal-forts` | en-IN | Murud-Janjira Sea Island Fort & Alibaug Coast, Raigad (53) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/lonavala-karla-bhaja-caves` | en-IN | Karla & Bhaja Rock-Cut Buddhist Caves, Lonavala, Pune (53) | 148 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/lohagad-fort-lonavala` | en-IN | Lohagad Fort & Vinchu Kata Ridge Trek, Pune (43) | 157 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/sinhagad-fort-pune` | en-IN | Sinhagad Fort & Khadakwasla Ridge, Pune (39) | 149 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/pune-shaniwar-wada-palaces` | en-IN | Shaniwar Wada, Kelkar Museum & Aga Khan Palace, Pune (52) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/bhimashankar-jyotirlinga-wildlife` | en-IN | Bhimashankar Jyotirlinga & Wildlife Sanctuary, Pune (51) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/tamhini-ghat-devkund-mulshi` | en-IN | Tamhini Ghat & Devkund Waterfall Trail, Pune (44) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/raigad-fort-capital` | en-IN | Raigad Fort (Swarajya Capital Citadel), Maharashtra (51) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/mahabaleshwar-pratapgad-hills` | en-IN | Mahabaleshwar, Venna Lake & Pratapgad Fort, Satara (50) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/panchgani-table-land-satara` | en-IN | Panchgani Volcanic Table Land & Sydney Point, Satara (52) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/kaas-plateau-thoseghar-satara` | en-IN | Kaas Plateau Valley of Flowers & Thoseghar Falls, Satara (56) | 148 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/kolhapur-panhala-mahalaxmi` | en-IN | Kolhapur Mahalaxmi Temple, New Palace & Panhala Fort (52) | 157 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/ganpatipule-konkan-coast` | en-IN | Ganpatipule Coastal Shrine & Jaigad Peninsula, Ratnagiri (56) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/sindhudurg-fort-tarkarli-malvan` | en-IN | Sindhudurg Sea Fort, Malvan & Tarkarli Coast, Maharashtra (57) | 150 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/kalsubai-peak-bhandardara-sahyadri` | en-IN | Mount Kalsubai (1,646 m) & Bhandardara Lake, Ahilyanagar (56) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/harishchandragad-konkan-kada` | en-IN | Harishchandragad & Konkan Kada Cliff, Ahilyanagar (49) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/malshej-ghat-sahyadri` | en-IN | Malshej Ghat Mountain Pass & Flamingos Reservoir, Thane (55) | 150 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/trimbakeshwar-brahmagiri-nashik` | en-IN | Trimbakeshwar Jyotirlinga & Brahmagiri Hill, Nashik (51) | 151 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/pandavleni-caves-nashik` | en-IN | Pandavleni (Trirashmi) Caves & Vineyard Valley, Nashik (54) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/ajanta-caves-sambhajinagar` | en-IN | Ajanta Caves (UNESCO Monasteries & Murals), Maharashtra (55) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/ellora-kailasa-sambhajinagar` | en-IN | Ellora Caves & Kailasa Monolith, Chhatrapati Sambhajinagar (58) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/daulatabad-devagiri-fort` | en-IN | Daulatabad (Devagiri) Citadel & Chand Minar, Maharashtra (56) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/lonar-meteorite-crater-lake` | en-IN | Lonar Meteorite Impact Crater & Daitya Sudan, Buldhana (54) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/tadoba-andhari-tiger-reserve` | en-IN | Tadoba-Andhari Tiger Reserve (Moharli & Kolara), Chandrapur (59) | 157 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/maharashtra/destinations/chikhaldara-melghat-amravati` | en-IN | Chikhaldara Hill Station, Gavilgad & Melghat Reserve (52) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/rk-beach-ins-kursura-visakhapatnam` | en-IN | RK Beach & INS Kursura Submarine Museum, Visakhapatnam (54) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/kailasagiri-hill-park-visakhapatnam` | en-IN | Kailasagiri Hilltop Park & Ropeway, Visakhapatnam (49) | 149 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/simhachalam-varaha-narasimha-temple` | en-IN | Simhachalam Varaha Lakshmi Narasimha Temple, Visakhapatnam (58) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/yarada-bheemili-coast-visakhapatnam` | en-IN | Yarada Bay & Bheemunipatnam Coast, Visakhapatnam (48) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/araku-valley-coffee-eastern-ghats` | en-IN | Araku Valley, Tribal Museum & Coffee Plantations (48) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/borra-caves-ananthagiri` | en-IN | Borra Caves & Gosthani Karst Gorge, Alluri Sitharama Raju (57) | 149 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/lambasingi-kothapalli-eastern-ghats` | en-IN | Lambasingi Cold Ridge & Kothapalli Falls, Andhra Pradesh (56) | 157 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/maredumilli-eco-forest-waterfalls` | en-IN | Maredumilli Eco-Forest, Jalatarangini & Amruthadhara (52) | 157 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/papikondalu-godavari-gorge` | en-IN | Papikondalu (Papi Hills) Godavari Cruise, Andhra Pradesh (56) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/coringa-mangrove-wildlife-sanctuary` | en-IN | Coringa Mangrove Wildlife Sanctuary, Kakinada (45) | 149 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/annavaram-satyanarayana-temple` | en-IN | Annavaram Sri Veera Venkata Satyanarayana Temple, Kakinada (58) | 149 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/konaseema-godavari-delta` | en-IN | Konaseema Coconut Delta & Dindi Backwaters, Andhra Pradesh (58) | 150 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/kolleru-lake-bird-sanctuary` | en-IN | Kolleru Freshwater Lake & Atapaka Sanctuary, Eluru (50) | 151 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/kanaka-durga-prakasam-vijayawada` | en-IN | Kanaka Durga Temple & Prakasam Barrage, NTR (43) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/kondapalli-fort-vijayawada` | en-IN | Kondapalli Hill Fort & Wooden Toy Village, NTR (46) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/undavalli-rock-cut-caves` | en-IN | Undavalli Multi-Storey Sandstone Caves, Guntur (46) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/amaravati-maha-stupa-palnadu` | en-IN | Amaravati Buddhist Maha Stupa & Museum, Palnadu (47) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/ethipothala-waterfalls-nagarjunasagar` | en-IN | Ethipothala Waterfalls & Macherla Gorge, Palnadu (48) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/suryalanka-beach-bapatla` | en-IN | Suryalanka (Bapatla) Golden Bay Coast, Andhra Pradesh (53) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/srisailam-mallikarjuna-nallamala` | en-IN | Srisailam Jyotirlinga, Dam & Nallamala Hills, Nandyal (53) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/ahobilam-nava-narasimha-nallamala` | en-IN | Ahobilam Nava Narasimha Forest Shrines, Nandyal (47) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/belum-caves-nandyal` | en-IN | Belum Underground Caves, Nandyal \| Anthariksha Trekkers (55) | 151 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/gandikota-canyon-fort-kadapa` | en-IN | Gandikota Fort & Penna River Gorge, YSR Kadapa (46) | 151 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/horsley-hills-annamayya` | en-IN | Horsley Hills Forest Retreat, Annamayya (39) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/lepakshi-veerabhadra-temple` | en-IN | Lepakshi Veerabhadra Temple & Monolithic Nandi (46) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/tirumala-venkateswara-tirupati` | en-IN | Tirumala Sri Venkateswara Temple & Silathoranam, Tirupati (57) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/chandragiri-fort-tirupati` | en-IN | Chandragiri Fort & Raja Mahal Palace, Tirupati (46) | 149 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/talakona-waterfall-sri-venkateswara` | en-IN | Talakona Waterfall & Sri Venkateswara Forest Trail, Tirupati (60) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/pulicat-lake-bird-sanctuary` | en-IN | Pulicat Lake Bird Sanctuary & Nelapattu, Tirupati (49) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |
| `/andhra-pradesh/destinations/srikalahasti-shrine-tirupati` | en-IN | Srikalahasti Vayu Linga Temple, Tirupati (40) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristDestination | **PASS** |

### 3.6 State Itineraries (29)

| Route | Lang | Title (len) | Desc len | H1 | Canon/OG/Hreflang | `og:image` | Alt & Site/Locale | JSON-LD `@type` | Status |
|---|---|---|---:|---:|---|---|---|---|---|
| `/tamil-nadu/itineraries/chennai-mahabalipuram-kanchipuram-heritage-circuit` | en-IN | Chennai, Mamallapuram & Kanchipuram Heritage Loop (49) | 145 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/tamil-nadu/itineraries/nilgiris-ooty-coonoor-kotagiri-mudumalai-loop` | en-IN | Nilgiris Hill Stations, Heritage Rail & Mudumalai Loop (54) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/tamil-nadu/itineraries/madurai-rameswaram-dhanushkodi-coastal-temple-trail` | en-IN | Madurai, Rameswaram & Dhanushkodi Peninsula Trail (49) | 150 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/tamil-nadu/itineraries/chola-temples-thanjavur-gangaikonda-trichy-karaikudi` | en-IN | Great Living Chola Temples, Rockfort & Chettinad Mansions (57) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/tamil-nadu/itineraries/kodaikanal-palani-meghamalai-western-ghats-escape` | en-IN | Palani, Kodaikanal Sholas & Meghamalai Cloud Hills (50) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/tamil-nadu/itineraries/eastern-ghats-yercaud-kolli-hills-hogenakkal-trail` | en-IN | Eastern Ghats Hairpins, Kolli Waterfall & Hogenakkal Gorge (58) | 151 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/tamil-nadu/itineraries/valparai-topslip-anamalai-rainforest-drive` | en-IN | Anamalai Topslip Reserve & Valparai 40-Hairpin Rainforest Loop (62) | 150 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/tamil-nadu/itineraries/southern-tip-kanniyakumari-padmanabhapuram-manimuthar` | en-IN | Kanniyakumari Sangam, Timber Palace & KMTR Waterfalls (53) | 151 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/tamil-nadu/itineraries/east-coast-gingee-pichavaram-tranquebar-explorer` | en-IN | Citadels, Sacred Hills & Coromandel Mangrove Coast (50) | 157 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/tamil-nadu/itineraries/grand-tamil-nadu-heritage-hills-coast-expedition` | en-IN | Grand Tamil Nadu Overland Loop (Coast, Chola, Hills & Wildlife) (63) | 148 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/kerala/itineraries/kochi-munnar-thekkady-alleppey-classic-kerala-loop` | en-IN | Fort Kochi, Munnar Tea Hills, Thekkady & Alleppey Circuit (57) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/kerala/itineraries/kozhikode-wayanad-kannur-bekal-malabar-loop` | en-IN | Wayanad Hills, Kappad Coast, Kannur & Bekal Malabar Arc (55) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/kerala/itineraries/athirappilly-parambikulam-silent-valley-rainforest-loop` | en-IN | Athirappilly Falls, Parambikulam & Silent Valley Forest Circuit (63) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/kerala/itineraries/trivandrum-kovalam-varkala-ashtamudi-south-kerala-trail` | en-IN | Trivandrum Temples, Kovalam Bays, Ponmudi & Varkala Cliffs Trail (64) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/kerala/itineraries/kumarakom-vagamon-idukki-slow-retreat` | en-IN | Kumarakom Bird Sanctuary, Vembanad & Vagamon Hills Slow Escape (62) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/kerala/itineraries/grand-kerala-wayanad-kochi-munnar-alleppey-varkala-7d` | en-IN | Grand Kerala Open-Jaw Expedition (Wayanad to Varkala) (53) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/maharashtra/itineraries/ajanta-ellora-daulatabad-lonar-deccan-heritage` | en-IN | Ajanta, Ellora, Daulatabad & Lonar Crater UNESCO Loop (53) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/maharashtra/itineraries/mumbai-elephanta-kanheri-matheran-alibaug-circuit` | en-IN | Mumbai Heritage, Elephanta, Matheran & Murud-Janjira Coast (58) | 157 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/maharashtra/itineraries/pune-lonavala-lohagad-tamhini-bhimashankar-loop` | en-IN | Pune Sahyadri Forts, Karla Caves, Tamhini & Bhimashankar (56) | 152 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/maharashtra/itineraries/satara-kaas-panchgani-mahabaleshwar-raigad-circuit` | en-IN | Kaas Plateau, Panchgani, Mahabaleshwar & Raigad Citadel (55) | 153 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/maharashtra/itineraries/malshej-harishchandragad-kalsubai-trimbakeshwar-trail` | en-IN | Malshej Ghat, Harishchandragad, Kalsubai & Trimbakeshwar (56) | 147 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/maharashtra/itineraries/kolhapur-panhala-ganpatipule-tarkarli-sindhudurg-coast` | en-IN | Kolhapur, Panhala Fort, Ganpatipule & Sindhudurg Konkan (55) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/maharashtra/itineraries/nagpur-tadoba-chikhaldara-melghat-wilderness-circuit` | en-IN | Vidarbha Tiger Trail: Tadoba-Andhari & Chikhaldara Melghat (58) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/andhra-pradesh/itineraries/visakhapatnam-araku-borra-lambasingi-eastern-ghats` | en-IN | Visakhapatnam Coast, Araku Valley, Borra Caves & Lambasingi (59) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/andhra-pradesh/itineraries/rajahmundry-papikondalu-maredumilli-coringa-konaseema` | en-IN | Godavari Gorge (Papikondalu), Maredumilli, Coringa & Konaseema (62) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/andhra-pradesh/itineraries/vijayawada-kondapalli-undavalli-amaravati-ethipothala-loop` | en-IN | Krishna Heritage Arc: Kondapalli, Undavalli, Amaravati & Ethipothala (68) | 155 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/andhra-pradesh/itineraries/srisailam-ahobilam-belum-gandikota-lepakshi-trail` | en-IN | Nallamala & Rayalaseema: Srisailam, Belum, Gandikota & Lepakshi (63) | 156 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/andhra-pradesh/itineraries/tirupati-tirumala-chandragiri-talakona-horsley-srikalahasti` | en-IN | Tirupati Seven Hills, Talakona Falls, Horsley Hills & Pulicat (61) | 151 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |
| `/andhra-pradesh/itineraries/visakhapatnam-araku-coringa-vijayawada-coastal-highway-open-jaw` | en-IN | Grand Andhra NH-16 Open-Jaw: Vizag, Araku, Godavari & Amaravati (63) | 154 | 1 | OK | Wikimedia | OK | TravelAgency, BreadcrumbList, TouristTrip | **PASS** |

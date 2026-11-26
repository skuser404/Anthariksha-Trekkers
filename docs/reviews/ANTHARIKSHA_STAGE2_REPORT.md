# Anthariksha Trekkers — Stage 2 Visual Experience & Motion Report

| | |
|---|---|
| **Project** | Anthariksha Trekkers (`E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`) |
| **Stage** | Stage 2 — Premium Visual Experience & Advanced Motion Design |
| **Date** | 26 November 2026 |
| **Typography & Theme** | Fraunces (serif display) + Manrope (UI sans); Premium Light (`#FAFAF9` / `#FFFFFF` / `#F3F6F4`) + Forest Green (`#14251E` / `#1F5132`); Admin dark theme preserved (`src/admin/**`) |
| **Git Policy** | All work preserved uncommitted and unpushed; zero commits, resets, or cleans |

---

## 1. Visual Asset Audit & Optimization (`Phase A`)

### 1.1 Watermark Elimination & Unused Raw Media Integration
- Trimmed the bottom camera watermark strip (`"OPPO Reno12 Pro 5G"`) from the generated WebPs `public/images/web/hero-sunrise-{800,1600}.webp` and `public/images/web/cliff-summit-{800,1600}.webp` (`4096×2580` source crop).
- Converted `9` clean, unused high-resolution landscape and portrait Western Ghats photos from `E:\AT WEBSITE\` into `800w` and `1600w` WebP variants inside `public/images/web/` and registered them in `src/lib/media.js` (`VARIANTS`):
  - `sunset-trekker`, `kumara-valley`, `twin-falls`, `river-crossing`, `mist-ridge`, `mist-peak`, `cliff-mist`, `shola-creek`, `trail-climb`.
- Updated `src/data/trekCatalog.js` (`IMG` + 7 catalog entries: `kumara-parvatha`, `skandagiri`, `kunti-betta`, `bandaje`, `coorg`, `manali`, `ballalarayana-durga`) so featured Western Ghats cards display distinct imagery without duplicating photos across adjacent cards.

### 1.2 Authentic Karnataka Heritage & Activity Assets
Downloaded, visually verified for framing/absence of watermarks, and converted to `public/images/web/*-{800,1600}.webp`:
- **Monuments (Wikimedia Commons CC BY-SA 3.0 / 4.0 / GFDL):**
  - `monument-hampi` (Stone Chariot of Vitthala Temple, Hampi)
  - `monument-mysore` (Mysore Palace / Amba Vilas Morning facade)
  - `monument-chitradurga` (Chitradurga Fort stone ramparts)
  - `monument-badami` (Badami Cave Temples pillared interior)
  - `monument-belur` (Chennakesava Temple, Belur)
  - `monument-halebidu` (Hoysaleswara Temple, Halebidu)
  - `monument-shravanabelagola` (Vindhyagiri Hill & Pushkarni, Shravanabelagola)
- **Activities (Wikimedia Commons CC BY-SA / Public Domain):**
  - `activity-camping`, `activity-night-stars`, `activity-paragliding`, `activity-group-trek`.

---

## 2. Stage 2 UI & Motion Implementations (`Phases B–G`)

### Phase B — Full-Width Immersive Hero (`src/modules/design_team/home/HomeHero.jsx`)
- Replaced the boxed horizontal-margin card hero with an **edge-to-edge full-browser-width hero** (`w-full`, `min-h-[540px] sm:min-h-[600px] lg:min-h-[660px]`, `left=0, width=window.innerWidth` verified).
- Kept exact headline `"Born to Trek. / Built to Explore."`, directional forest-green scrims for high readability across viewports, overlapping `AdventureSearchPanel`, and layered `green-ridge-1600.webp` photography with slow zoom, scroll-linked parallax, `<CloudMistLayer />`, and `<SunriseAtmosphere />`.

### Phase C — Motion System & Restrained Animated Nature (`src/design/motion.jsx`, `src/index.css`)
- Added GPU-composited CSS keyframes (`heroSlowZoom`, `cloudDrift`, `cloudDriftReverse`, `mistBreath`, `foliageSway`, `leafDrift`) with `@media (prefers-reduced-motion: reduce)` disabling all continuous motion cleanly.
- Created reusable `src/design/motion.jsx` exporting `EASE_EDITORIAL`, `VIEWPORT_ONCE`, `MountainParallax`, `CloudMistLayer`, `SunriseAtmosphere`, `FoliageSway`, `DriftingLeaves`, and `RidgeHorizon` section dividers.

### Phase D — Indian Monuments & Heritage Discovery (`src/data/heritageMonuments.js`, `src/modules/design_team/cards/HeritageCard.jsx`)
- Added curated records for all 7 Karnataka landmarks (`Hampi Monuments`, `Mysore Palace`, `Chitradurga Fort`, `Badami Cave Temples`, `Belur Chennakesava Temple`, `Halebidu Hoysaleswara Temple`, `Shravanabelagola`) plus corresponding district/attraction nodes in `src/data/demo/geography.demo.js`, `src/modules/destination_discovery/data/destinationAdapter.js`, and `src/modules/design_team/pages/SearchPage.jsx`.
- Rendered in `SightseeingDestinations` (`HomepageSections.jsx`) via `HeritageCard` (`aspect-[4/3]` + featured lead `col-span-2`, scroll reveal, hover zoom, location, era badge, short description, `"View destination →"` route to `/destinations/att-...`) above the 5 trailhead nearby stops carousel.

### Phase E — Premium Activity Cards (`src/modules/design_team/search/categoryConfig.js`, `src/modules/design_team/cards/ActivityCard.jsx`)
- Created `PREMIUM_ACTIVITY_CARDS` and uniform `<ActivityCard>` components for all 8 requested styles: `Trekking`, `Sightseeing`, `Camping`, `Adventure Activities`, `Nature Trails`, `Photography Trips`, `Corporate Outings`, and `Custom Experiences`.
- Rendered on both Homepage Band F (`AdventureActivities`) and [ExplorePage.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/ExplorePage.jsx), preserving honest catalogue counts and custom-request wording. Added `?topic=corporate` banner support in [InfoPages.jsx](file:///E:/AT%20WEBSITE/Anthariksha-Trekkers/Anthariksha-Trekkers/src/modules/design_team/pages/InfoPages.jsx).

### Phase F — Destination Discovery & Smooth Carousel (`src/design/primitives.jsx`, `src/modules/destination_discovery/components/DestinationCard.jsx`, `HomepageSections.jsx`)
- Upgraded `CardRail` with accessible Prev/Next smooth-scroll carousel controls (`carousel` mode on `PopularTreks` moved `scrollLeft: 0 -> 945` on click).
- Updated `PRIORITY_IDS` (`kudremukh`, `tadiandamol`, `mullayanagiri`, `netravati`, `skandagiri`, `kumara-parvatha`, `kodachadri`, `bandaje`, `kurinjal`, `gangadikal`) and registered `dst-bawali-betta` (`Bawali Betta`, Chikkamagaluru, `Demo · On request` with zero invented price/duration/difficulty).
- Enhanced `DestinationCard.jsx` with linked difficulty badge, duration chip, verified price where present, and interactive wishlist toggle.

### Phase G — Two-Column Login & Registration Refinement (`src/modules/design_team/pages/AccountPages.jsx`)
- Rebuilt `/login` & `/register` into a centered balanced two-column desktop showcase (`lg:grid-cols-12`, mobile responsive stack) pairing `mist-ridge-1600.webp` photography with a compact card (`h-11` inputs), Sign in / Register tab switch, and Forgot password toggle.
- Preserved Supabase Auth + validation + PKCE flow; Google OAuth stays non-operational unless `VITE_GOOGLE_AUTH_ENABLED === 'true'` (`external.google` is currently `false` on `nyeuhreixmpajemmhhwb`).

---

## 3. Production Build & Verification Results (`Phases H & I`)

- **`npm run build`:** Passed (`1966 modules transformed`, built in `18.58s`). Entry JS: `192.50 kB` (`59.42 kB` gzip); CSS: `100.85 kB` (`17.36 kB` gzip). Admin chunk remains separate (`AdminRouter`: `74.22 kB`).
- **Headless Edge Audit across `16` Routes (`/`, `/explore`, `/destinations`, `/destinations/dst-kudremukh`, `/destinations/att-hampi`, `/experiences`, `/experiences/kudremukh`, `/search?cat=trekking&country=in`, `/search?cat=sightseeing&country=in`, `/offers`, `/about`, `/contact`, `/wishlist`, `/login`, `/register`, `/control-room`):**
  - `h1 = 1` on all `16` routes; `brokenLocalImgs = []`; `imgsNoAlt = []`; `btnNoName = 0`; `linkNoName = 0`; `overflow = 0px` across desktop (`1440×900`), tablet (`768×1024`), and mobile (`390×844` / `360×780`).
  - `consoleErrors: []`, `exceptions: []`, `failedLocalReqs: []`.
- **Stage 2 Functional Checks:**
  - `heroFullWidth: true`, `all7MonumentsPresent: true`, `all8ActivitiesPresent: true`, `carouselMoved: true` (`0 -> 945px`), `bawaliPresent: true`, wishlist heart toggle + `/wishlist` persistence (`"["kudremukh"]"`, `wishlistPageSavedVisible: true`), and `loginCheck` verified (`mistRidgeLoaded: true`, `hasOperationalGoogleBtn: false`, `twoCol: true`).
- **Visual Screenshots (`12` captures in `docs/reviews/redesign/stage2/`):**
  - `01-stage2-hero-desktop.png` through `12-stage2-search-sightseeing.png` visually reviewed and verified.

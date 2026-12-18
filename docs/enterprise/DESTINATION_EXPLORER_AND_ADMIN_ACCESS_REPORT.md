# Destination Explorer, Admin Access and Environment Fix — Implementation Report

**Workspace (npm root):** `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`
**Production Supabase:** `nyeuhreixmpajemmhhwb` — read-only checks only; no SQL, no deploy, no credential or role change.
**Staging Supabase:** `uygidabjpzbcmmgwnrku` — read-only anon checks only; no SQL executed.
**Work dates:** 2026-12-06 (implementation, tests, browser checks) and 2026-12-09 (re-verification, this report).
**Code state:** the implementation is in commit `e3ace29` ("Complete Anthariksha Trekkers website improvements", committed by the owner on 2026-12-06). This report is new and uncommitted, and its screenshot folder is git-ignored (§12). A separate, uncommitted catalogue-and-pricing change set by another contributor (SQL 43/44, report 81) was present on 2026-12-09; it was not modified, and the full test battery was re-run on top of it.

---

## 1. Summary

| Brief item | Outcome |
|---|---|
| §1 Navigation | Header is Home · Explore · Destinations ▾ · Experiences ▾ · Offers · About Us · Contact, then Wishlist · Login / Register · Book a Trek. The Destinations menu has the four requested entries. State links left the header; state pages, routes and content are unchanged and stay linked from the footer and the explorer. |
| §2 Homepage cards | "Explore India" and "International Adventures" sit directly below the hero search panel and above Trending Destinations — side by side on desktop and tablet, stacked on mobile — in the default layout and in every festival theme. |
| §3 Explorer | `/destinations?view=india | international | popular` with tabs, search, zone and status filters, a separate Union Territories section, loading/empty/error states, accessible controls and light motion. Built on the existing route, directory, catalogue and state-guide services — no second destination system. |
| §4 Admin error | Root cause confirmed: production has no Stage 6 RBAC table, so its refusal is correct and is kept. A latent preview-uses-production defect was found and closed in code; Vercel Preview variables need an owner change (§14). Diagnostics are now environment-specific and never show secrets or table names. |
| §5 npm ENOENT | Caused by running npm outside the app folder. Verified from the correct root; no parent `package.json` created. |
| §6 Images | 46 genuine, subject-accurate Wikimedia Commons photographs (55 local WebP files), licence-checked through the Commons API, each credited on screen. No photo is repeated. Christmas and Pongal artwork untouched. |
| §8 Tests | All suites pass; builds verified for both environments, including two deliberately failing isolation builds. Browser checks at 1440×900, 768×1024 and 375×812 (plus 1280 and 1024 for navigation): no overflow, broken images or blank pages. |

---

## 2. Files changed

New:

- `src/modules/destination_discovery/data/indiaRegions.js` — 28 states and 8 union territories (reference data).
- `src/modules/destination_discovery/data/explorerData.js` — builds explorer records from the existing directory, catalogue and state guides.
- `src/modules/destination_discovery/data/destinationPhotos.js` — photo registry with licence and attribution data.
- `src/modules/destination_discovery/components/ExplorerPhoto.jsx` — responsive lazy WebP, fallback artwork on error, `PhotoCredit`.
- `src/modules/destination_discovery/components/ExplorerTabs.jsx`, `RegionCard.jsx`, `CountryCard.jsx`.
- `src/modules/destination_discovery/pages/DestinationExplorerPage.jsx`.
- `src/modules/design_team/home/DestinationExplorerCards.jsx` — the two homepage cards.
- `src/lib/environment.js` — environment description, masked refs, admin diagnostics.
- `src/admin/EnvironmentNotice.jsx` — environment badge and diagnostic panel.
- `scripts/build.mjs` — chooses the build mode from `VERCEL_ENV`.
- `scripts/test_destination_explorer.mjs` — `npm run test:destinations` (21 tests).
- `public/images/destinations/explorer/*.webp` — 55 files.
- `docs/enterprise/DESTINATION_EXPLORER_AND_ADMIN_ACCESS_REPORT.md` (this report) and `docs/enterprise/evidence/2026-12-06_destination_explorer/` (17 screenshots, git-ignored).

Modified:

- Navigation: `src/modules/design_team/header/navConfig.js`, `header/MainHeader.jsx`, `footer/MainFooter.jsx`.
- Routing and directory: `src/modules/destination_discovery/pages/DestinationsRoutePage.jsx`, `DestinationDiscoveryPage.jsx`.
- Homepage: `src/modules/design_team/pages/HomePage.jsx`, `home/HomepageSections.jsx`, `src/lib/themeCatalog.js`, `src/lib/themeCore.js`, `src/admin/modules/EnterpriseCmsViews.jsx` (one default section entry so admins can hide the cards).
- Environment and admin: `scripts/envGuard.mjs`, `vite.config.js`, `package.json`, `src/lib/supabase.js`, `src/admin/AdminRouter.jsx`, `src/admin/Login.jsx`, `src/admin/adminAccess.js`.
- Tests: `scripts/test_seasonal_experience_engine.mjs` (one Pongal assertion, see §13).
- `docs/enterprise/VISUAL_ASSET_INVENTORY_AND_LICENCE_REGISTER.md` — pointer to the inventory in §7.

No database, SQL, Edge Function, credential or deployment file was changed.

---

## 3. Navigation

- `PRIMARY_NAV`: Home, Explore, Destinations, Experiences, Offers, About Us, Contact. Actions: Wishlist (`/wishlist`), Login / Register (`/login`), Book a Trek (`/experiences`).
- Destinations menu:
  - Explore India → `/destinations?view=india`
  - Indian States & Union Territories → `/destinations?view=india#states-and-uts`
  - International Destinations → `/destinations?view=international`
  - Popular Destinations → `/destinations?view=popular`
  - footer link "Open the destination explorer" → `/destinations`
- Individual state links (Tamil Nadu, Kerala, Maharashtra, Andhra Pradesh) were removed from the header only. Their routes, pages and data are unchanged; they stay in the footer's link column (`STATE_GUIDE_LINKS`, alongside the existing itinerary links) and on the matching explorer cards.
- Desktop menu (≥1280 px) is a disclosure button with `aria-expanded`/`aria-controls`; Escape closes it and returns focus. Below 1280 px the header shows the menu button (`aria-controls="mobile-nav"`) and a drawer with Destinations and Experiences as accordion groups, plus Wishlist, Login / Register and Book a Trek.
- The existing `ScrollManager` brings `#states-and-uts` into view below the sticky header (measured 112 px from the top at all sizes).

## 4. Homepage cards

| | Card A | Card B |
|---|---|---|
| Title | Explore India | International Adventures |
| Subtitle | Discover trekking destinations across India’s diverse landscapes. | Explore breathtaking trekking and travel experiences beyond India. |
| Button | Explore Indian States → `/destinations?view=india` | Explore International Trips → `/destinations?view=international` |
| Photo | Chandra Taal, Lahaul and Spiti (Adarsh Patel, CC BY-SA 4.0) | Machhapuchhre from Annapurna Base Camp (Bijay Chaurasia, CC BY-SA 4.0) |
| Eyebrow | 28 states · 8 union territories | 6 countries · planned on request |
| Chips | Western Ghats, Himalaya, North-East, Coast & islands | Nepal, Bhutan, Sri Lanka, Vietnam, Bali, Thailand (from the directory) |

- **Placement.** Section key `destination_explorer`, inserted after the hero lead-in (the hero, plus a festival's slim category strip when it has one). Measured on the staging build: the cards always follow the hero search panel / category strip and come before Trending Destinations. Default order: `hero, destination_explorer, trending, …`. The top padding of the Trending band that left the empty gap was reduced (`pt-24/28/32` → `pt-12/14/16`).
- **Festival themes.** Photos and layout stay the same; the cards take the festival accent strip and button colour through the existing theme tokens (verified with Christmas + New Year — active on staging during testing — Christmas Wonderland and Pongal).
- **Admin control.** Theme Studio lists the section automatically (`ALL_HOME_SECTION_KEYS`), and an explicit position chosen there is kept. The CMS homepage editor's defaults include the section so it can be hidden.
- The "International adventures" homepage rail now uses a distinct photo per destination (EBC, ABC, Kathmandu Valley, Tiger's Nest) instead of repeating `nepal.jpg`.

## 5. Explorer

- **India view.** States and Union Territories as separate sections inside `#states-and-uts`.
  - Search covers names, common aliases (e.g. Orissa, Pondicherry, J&K), trailheads from the catalogue and state-guide place names.
  - Zone chips: North, North-East, East, Central, West, South, Islands.
  - Status chips: Trips listed, State guides, On request.
  - A live summary ("Showing X of 36 states and union territories · …") is announced to screen readers.
  - Each card: photo, description, status chips, links (state guide, directory page, trips) or "Plan a trip", which pre-fills the existing planner at `/contact#plan`.
- **International view.** One card per directory country: photo, description, links to each destination's detail page (`/destinations/dst-…`) and "Plan this trip".
- **Popular view.** Regions and trailheads ranked by published trips from the catalogue.
- **All places.** The existing directory, now reached with `?view=all` (its filter links keep working; clearing filters stays in the directory).
- **States.** Loading ("counting places…"), error with Retry ("State guide counts could not be loaded"), no-results with reset, and a fallback image if a photo ever fails to load.

## 6. Data sources (no invented destinations or counts)

**States and union territories.** `indiaRegions.js` holds the official list of 28 states and 8 union territories with a one-line description each. It contains no counts. Figures on cards come only from:

| Figure | Source | Values at the time of testing |
|---|---|---|
| Trips listed | Published catalogue (`useCatalog()`), mapped through `TREK_LOCATIONS` place ids | Karnataka 23, Kerala 1, Himachal Pradesh 1 (all 25 catalogue trips accounted for) |
| State guide places / itineraries | `fetchStateCatalog()` — the same cached Supabase + verified-local pipeline as the state pages — counting only places with `verification_status = verified` | Tamil Nadu 32 / 10, Kerala 23 / 6, Maharashtra 28 / 7, Andhra Pradesh 30 / 6 |
| Directory links | Geography directory (`src/lib/geography.js`) | Goa, Himachal Pradesh, Karnataka, Kerala, Tamil Nadu, Uttarakhand |

Published-but-unverified guide places are not counted (Tamil Nadu has 36 published, 4 still `needs_verification`; Kerala 28/5; Maharashtra 30/2). The demo directory's own place totals are never shown as figures. The 30 regions with nothing published show "Planned on request".

**International.** Countries and destinations come from the existing geography directory: Nepal (Everest Base Camp, Annapurna Base Camp, Kathmandu Valley heritage), Bhutan (Tiger's Nest), Sri Lanka (Kandy & hill country, Ella Rock), Vietnam (Fansipan), Indonesia/Bali (Mount Batur sunrise) and Thailand (Doi Inthanon). The catalogue has no international departures, so every country shows "Planned on request" with a trip count of 0.

## 7. Image inventory and licences

All photos were chosen by subject, checked by eye, and re-verified through the Wikimedia Commons API (licence name, licence URL, author, attribution flag) immediately before download. They were encoded locally to WebP (800 px; 1080–1600 px for large cards), with lazy loading and written alt text. Every card shows "Photo: creator · licence · Wikimedia Commons" with links to the file page and licence. Rejected: the trout photo previously labelled Kashmir and a signboard photo for Meghalaya; neither is referenced.

| # | Used for | Subject in photo | File(s) in `public/images/destinations/explorer/` | Creator | Licence | Attribution required | Source |
|---|---|---|---|---|---|---|---|
| 1 | State: Andhra Pradesh | Araku Valley, Visakhapatnam district | explorer/andhra-pradesh-800.webp | Maina Tudu | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | No (credited anyway) | [Commons](https://commons.wikimedia.org/wiki/File:Araku_Valley,_Visakhapatnam.jpg) |
| 2 | State: Arunachal Pradesh | Tawang Monastery, Tawang | explorer/arunachal-pradesh-800.webp | Vikramjit Kakati | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Tawang_Monastery_(Tibetan_Buddhist).jpg) |
| 3 | State: Assam | Tea garden, Assam | explorer/assam-800.webp | Vikramjit Kakati | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Tea_garden_of_Assam.jpg) |
| 4 | State: Bihar | Mahabodhi Temple, Bodh Gaya | explorer/bihar-800.webp | Sumita Roy Dutta | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Mahabodhi_Temple_DSCN8010_1.jpg) |
| 5 | State: Chhattisgarh | Chitrakote Falls, Bastar | explorer/chhattisgarh-800.webp | Shaswat Nimesh | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:The_Chitrakote_Falls.jpg) |
| 6 | State: Goa | Dudhsagar Falls | explorer/goa-800.webp | soumyajit pramanick | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Dudhsagar_falls_(4266264965).jpg) |
| 7 | State: Gujarat | Girnar, Junagadh | explorer/gujarat-800.webp | Sachinvenga | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Dattatreya_Temple_of_Girnar.JPG) |
| 8 | State: Haryana | Tikkar Taal, Morni Hills | explorer/haryana-800.webp | Manojkhurana | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Tikkar_Taal,_Panchkula_District,_Haryana.jpeg) |
| 9 | State: Himachal Pradesh | Triund and the Dhauladhar range | explorer/himachal-pradesh-800.webp | Kiran Jonnalagadda | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Triund_sunrise_over_the_Dhauladhars_(8680900740).jpg) |
| 10 | State: Jharkhand | Netarhat | explorer/jharkhand-800.webp | Ujjawalagrawal2 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Sunset_in_netarhatt,_jharkhand.jpg) |
| 11 | State: Karnataka | Netravati Peak trail, Western Ghats | explorer/karnataka-800.webp<br>explorer/karnataka-1600.webp | iMahesh | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Trekking_trail_of_Netravati_peak_from_the_summit.jpg) |
| 12 | State: Kerala | Munnar | explorer/kerala-800.webp | Bimal K C | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Munnar_hillstation_kerala.jpg) |
| 13 | State: Madhya Pradesh | Pachmarhi, Satpura range | explorer/madhya-pradesh-800.webp | Abhayashok | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Pachmarhi_valley_Madhya_Pradesh_INDIA.jpg) |
| 14 | State: Maharashtra | Konkan Kada, Harishchandragad | explorer/maharashtra-800.webp | Vikram Bhimbar | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | No (credited anyway) | [Commons](https://commons.wikimedia.org/wiki/File:Kokankada.jpg) |
| 15 | State: Manipur | Loktak Lake | explorer/manipur-800.webp | ch_15march | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Loktak_Lake_Manipur_01.jpg) |
| 16 | State: Meghalaya | Nohkalikai Falls, Sohra | explorer/meghalaya-800.webp | Vikramjit Kakati | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:NohKaLikai_Falls_V2_Wiki.jpg) |
| 17 | State: Mizoram | Phawngpui National Park | explorer/mizoram-800.webp | Garima Singh | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Phawngpui_national_park.jpg) |
| 18 | State: Nagaland | Dzükou Valley | explorer/nagaland-800.webp | Samudra Bikash Hazarika (edit: UnpetitproleX) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Breathtaking_beauty_of_Dzukou_Valley_in_Manipur-Nagaland_border_(edit).jpg) |
| 19 | State: Odisha | Konark Sun Temple | explorer/odisha-800.webp | Joydeep Chakraborty | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Konark_Sun_Temple_Puri_district,_Odisha,_India_3.jpg) |
| 20 | State: Punjab | Golden Temple, Amritsar | explorer/punjab-800.webp | Bernard Gagnon | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Golden_Temple,_Amritsar_03.jpg) |
| 21 | State: Rajasthan | Sand dunes near Jaisalmer | explorer/rajasthan-800.webp | Timothy A. Gonsalves | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Sunset_Sand_Dunes_Jaisalmer_Dec14_DSC_6540.jpg) |
| 22 | State: Sikkim | Yumthang Valley | explorer/sikkim-800.webp | soumyajit pramanick | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:A_view_of_Yumthang_valley,_Sikkim_India,.jpg) |
| 23 | State: Tamil Nadu | Kodaikanal, Palani Hills | explorer/tamil-nadu-800.webp | Geetha Grandhe | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Kodaikanal-India.jpg) |
| 24 | State: Telangana | Golconda Fort, Hyderabad | explorer/telangana-800.webp | Bernard Gagnon | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Golconda_Fort_013.jpg) |
| 25 | State: Tripura | Neermahal, Rudrasagar Lake | explorer/tripura-800.webp | Kingshuk Mondal | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Neer_Mahal,_the_water_palace_of_Tripura_02.jpg) |
| 26 | State: Uttar Pradesh | Taj Mahal, Agra | explorer/uttar-pradesh-800.webp | Antrix3 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Aks_The_Reflection_Taj_Mahal.jpg) |
| 27 | State: Uttarakhand | Valley of Flowers National Park | explorer/uttarakhand-800.webp | Rohit Sharma | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Valley_of_flowers_national_park,_Uttarakhand,_India_01.jpg) |
| 28 | State: West Bengal | Kangchenjunga from Sandakphu | explorer/west-bengal-800.webp | Rajat63ghosh | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:A_VIEW_OF_MT.KANCHANJUNGA_FROM_SANDAKPHU.jpg) |
| 29 | Union territory: Andaman and Nicobar Islands | Havelock Island, Andaman Islands | explorer/andaman-nicobar-800.webp | Vyacheslav Argenberg | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Havelock_Island,_Mangrove_tree_on_the_beach,_Andaman_Islands.jpg) |
| 30 | Union territory: Chandigarh | Sukhna Lake | explorer/chandigarh-800.webp | Unpetitprole | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Sunrise_over_Sukhna.jpg) |
| 31 | Union territory: Dadra and Nagar Haveli and Daman and Diu | Diu Fort | explorer/dnh-dd-800.webp | Sumit sharma | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Diu_fort_Diu_india.jpg) |
| 32 | Union territory: Delhi | Humayun’s Tomb | explorer/delhi-800.webp | VijayRajawat00 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Tomb_Humayun.jpg) |
| 33 | Union territory: Jammu and Kashmir | Gangabal and Nundkol lakes | explorer/jammu-kashmir-800.webp | Rohit Sharma | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Nundkol_and_Gangabal_Lakes_of_Kashmir.jpg) |
| 34 | Union territory: Ladakh | Pangong Tso | explorer/ladakh-800.webp | Gktambe (English Wikipedia) | Public domain | No (credited anyway) | [Commons](https://commons.wikimedia.org/wiki/File:Ladakh_-_Pangong_Tso_1.jpg) |
| 35 | Union territory: Lakshadweep | Kavaratti, Lakshadweep | explorer/lakshadweep-800.webp | Thejas | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:A_beach_at_Kavaratti,_Lakshadweep.jpg) |
| 36 | Union territory: Puducherry | Promenade Beach, Puducherry | explorer/puducherry-800.webp | P Jeganathan | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Promenade_Beach_Puducherry_IMG_20180609_084012736_HDR.jpg) |
| 37 | Country: Bhutan | Paro Taktsang (Tiger’s Nest) | explorer/bhutan-800.webp<br>explorer/bhutan-1600.webp | Gerd Eichmann | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Bhutan-Paro-136-Taktshang-Tigernest-gje.jpg) |
| 38 | Country: Indonesia (Bali) | Mount Batur, Kintamani | explorer/bali-800.webp<br>explorer/bali-1600.webp | Jorge Franganillo | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Kintamani_-_Gunung_Batur_-_49817610343.jpg) |
| 39 | Country: Nepal | Khumbu Glacier and Ama Dablam, Everest region | explorer/nepal-800.webp<br>explorer/nepal-1600.webp | McKay Savage | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Nepal_-_Sagamartha_Trek_-_205_-_Khumbu_Gl,_Ama_Dablam_and_peaks_(497790201).jpg) |
| 40 | Country: Sri Lanka | Nine Arch Bridge, Ella | explorer/sri-lanka-800.webp<br>explorer/sri-lanka-1080.webp | Kaushiru90 | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Ella_Nine_Arch_Bridge_Sri_Lanka.jpg) |
| 41 | Country: Thailand | Doi Inthanon National Park | explorer/thailand-800.webp<br>explorer/thailand-1500.webp | Nejumy | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Mountains_of_Doi_Inthanon_national_park.jpg) |
| 42 | Country: Vietnam | Rice paddies around Sa Pa | explorer/vietnam-800.webp<br>explorer/vietnam-1600.webp | Jakub Hałun | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Road_and_paddy_fields_in_Sa_Pa,_Vietnam,_20240126_1203_3590.jpg) |
| 43 | Homepage card: Explore India card | Chandra Taal, Lahaul and Spiti | explorer/card-india-800.webp<br>explorer/card-india-1600.webp | Adarsh Patel | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Chandra_Taal_(Lake),_HP,_India,_D35_7324nx-01.jpg) |
| 44 | Homepage card: International Adventures card | Machhapuchhre from Annapurna Base Camp | explorer/card-international-800.webp<br>explorer/card-international-1600.webp | Bijay Chaurasia | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Machhapuchhre_or_Fishtail_Mountain_6,993_m_(22,943_ft)-_IMG_5246.jpg) |
| 45 | Destination: Annapurna Base Camp | Annapurna Base Camp | explorer/dst-abc-800.webp | Samdesherpa | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Annapurna_Base_Camp_with_snow.jpg) |
| 46 | Destination: Kathmandu Valley heritage | Kathmandu Durbar Square | explorer/dst-kathmandu-valley-800.webp | Bijay Chaurasia | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | Yes | [Commons](https://commons.wikimedia.org/wiki/File:Shiva_Parvati_Temple,_Kathmandu_Durbar_Square-070A1279.jpg) |

Licence totals: CC BY-SA 4.0 × 28, CC BY 2.0 × 5, CC BY-SA 3.0 × 4, CC BY 4.0 × 3, CC BY-SA 2.0 × 3, CC0 1.0 × 2, Public domain × 1.

Aliases (a directory destination shown with the photo of the same subject): `dst-ebc` → `nepal`, `dst-tigers-nest` → `bhutan`, `dst-batur` → `bali`, `dst-doi-inthanon` → `thailand`, `dst-dudhsagar` → `goa`.

Photos: 46. WebP files: 55.

## 8. Admin "Access denied" — root cause

> **Update 2026-12-11:** item 1 below is out of date. A read-only check found that production now has the admin access tables (and the review, booking and theme tables). See `82_BACKEND_SECURITY_AUDIT_AND_REVIEW_FIX_REPORT.md`, finding H-2.

1. **The production message is correct.** The live site (`nyeuhreixmpajemmhhwb`) has no Stage 6 RBAC table: a single read-only anon request returned `PGRST205` for `admin_role_assignments`. The role check therefore fails closed. That restriction is preserved; no SQL was run and no role was granted.
2. **Latent defect, now fixed in code.** The Vercel variables for the Supabase URL and key were set for both Production and Preview, and the build always ran in production mode. Git preview deployments therefore connected to the production database. Fixes:
   - `scripts/build.mjs` builds in staging mode when `VERCEL_ENV` is `preview` or `development`.
   - `envGuard.mjs` refuses a staging build that targets production, and a production build that targets staging.
   - `supabase.js` refuses to create a client at runtime if a staging build is configured with production, so there is no silent fallback.
3. **Clearer diagnostics.** The Control Room now shows which environment and database it is connected to (masked ref, e.g. `uygi…nrku`). On denial it explains the situation. For production: "Admin access is not enabled on the live site yet … Administrator access has not been set up on the production database yet, so the Control Room refuses every sign-in here … Admin accounts created on staging do not exist on production." Reasons no longer contain table names or raw database errors (codes such as `ADMIN_RBAC_MISSING` instead).
4. **Staging.** Stage 6 / IAM is installed on staging (verified earlier), so no staging migration package was needed.
5. **Admin page clean-up (2026-12-06).**
   - The anonymous pre-sign-in probe of the admin table was removed. It told any visitor whether admin access exists and logged a 401 or 404 on every visit; the diagnostic now appears at the role check after sign-in.
   - The existing connectivity check now sends the public anon key, which removes its 401.
   - MFA (assurance level, enrol and challenge), RLS, role checks and the server-side admin session are unchanged; `test:iam` (55), `test:p0` (33) and the explorer suite's admin checks pass.

## 9. Production vs staging verification

| Check | Result |
|---|---|
| `npm run build:production` | exit 0 · only the production project in the bundle · `{mode:"production", appEnv:null, refKind:"production"}` |
| `npm run build` (no `VERCEL_ENV`) and `VERCEL_ENV=production npm run build` | exit 0 · production project only |
| `VERCEL_ENV=preview npm run build` | exit 0 · staging project only · `{mode:"staging", appEnv:"staging", refKind:"staging"}` |
| `npm run build:staging` | exit 0 · staging project only |
| Negative: production build with the staging URL | exit 1 · "Production isolation error: production build cannot target the configured staging Supabase project." |
| Negative: Preview build with the production URL | exit 1 · "Staging isolation error: staging mode cannot target production Supabase project …" |
| Browser, staging build | every Supabase request went to `uygidabjpzbcmmgwnrku.supabase.co`; the Control Room shows "Staging environment — Connected to the staging database (uygi…nrku)" |

The production project ref also appears once as plain text in the staging bundle, inside an existing data-processor note (`src/services/platform/contracts.js`); it is not a connection target. The production Control Room was not opened in a browser (that would send requests to production); its diagnostic is covered by unit tests.

## 10. npm ENOENT

The error came from running npm outside the app folder. `E:\AT WEBSITE` has no `package.json`. `E:\AT WEBSITE\Anthariksha-Trekkers` holds an older standalone copy of the app (dated 2026-07-19, only `dev`/`build`/`preview` scripts, no `node_modules`), so the newer scripts are missing there. That copy was left untouched and no parent `package.json` was created. Verified in PowerShell:

```
PS> Get-Location            → E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers
PS> Test-Path package.json  → True
PS> npm run                 → dev, dev:staging, build, build:staging, build:production, preview,
                              test:p0, test:iam, scan:secrets, validate:sql, test:site,
                              test:festival, test:security, test:destinations
```

## 11. Tests — actual results (re-run 2026-12-09 on the current working tree)

| Suite | Result |
|---|---|
| `npm run test:destinations` (navigation, India data, guide counts, international data, popular view, photos and licences, inventory, homepage and themes, routes and accessibility, builds, runtime guard, admin fail-closed) | 21 / 21 passed |
| `npm run test:site` | 24 / 24 |
| `npm run test:security` | 7 / 7 |
| `npm run test:iam` | 55 / 55 |
| `npm run test:p0` | 33 / 33 |
| `npm run test:festival` | 16 / 16 |
| `test_seasonal_experience_engine` | 8 / 8 |
| `test_theme_scheduler` | 27 passed, 1 skipped (PGlite simulation not installed) |
| `test_booking_ticketing` | 6 / 6 |
| `test_email_and_leads` | 4 / 4 |
| `test_operations_extension` | 4 / 4 |
| `test_sqli_and_rls` (28 treks protected) | 6 / 6 |
| `test_admin_catalogue_and_pricing` (other contributor's suite) | 9 / 9 |
| `validate_round5_remediation` | 10 / 10 negative-defect tests |
| `validate_sql` | skipped — optional parser `@libpg-query/parser` not installed |
| `scan_secrets` | 0 blocking findings; 1 INFO (public anon key inside the local, git-ignored `dist/` build) |

## 12. Browser evidence

Headless Chromium against `vite preview` of the staging build. The run was read-only: the cookie banner was never clicked (it was hidden with CSS only for screenshots), and there was no sign-in and no form submission. Staging was running the Christmas + New Year theme; Pongal and Christmas Wonderland were checked through the local admin preview slot.

| Viewport | Records | Horizontal overflow | Broken images | Blank pages | Console errors |
|---|---|---|---|---|---|
| 1440×900 | 16 (12 pages, search/filter run, navigation run, Christmas Wonderland and Pongal homepages) | 0 | 0 | 0 | only the staging 400 in §14 |
| 768×1024 | 14 (12 pages, search/filter run, drawer run) | 0 | 0 | 0 | only the staging 400 in §14 |
| 375×812 | 16 (12 pages, search/filter run, drawer run, Christmas Wonderland and Pongal homepages) | 0 | 0 | 0 | only the staging 400 in §14 |
| 1280 and 1024 wide | 2 (navigation run at 1280, drawer run at 1024) | 0 | 0 | 0 | only the staging 400 in §14 |

48 records in total. The 12 pages at each size: homepage, India, international, popular, all places (`?view=all`), Everest Base Camp detail, Karnataka directory page, Tamil Nadu guide, wishlist, login, Control Room (`/control-room`) and the `#states-and-uts` deep link. Every Supabase request went to the staging host. Measured behaviour:

- **Homepage.** Cards follow the category strip and precede Popular (Christmas themes) or Sightseeing (Pongal); side by side at 1440 and 768, stacked at 375; both photos load; 2 credits and 2 festival accents.
- **India view.** 36 cards (28 + 8), 36 photos loaded; Karnataka "23 trips listed"; Tamil Nadu "State guide · 32 verified places · 10 itineraries".
- **International view.** 6 countries, 6 photos.
- **Search and filters.** "munnar" → Kerala; "zzzz-nowhere" → empty state; North-East → 8; State guides → 4.
- **Navigation.**
  - Desktop (1440 and 1280): 7 items; dropdown opens by mouse and Enter, closes with Escape and returns focus; "Indian States & Union Territories" lands on the anchor.
  - Drawer (1024, 768, 375): opens, shows the 4 destination links and Book a Trek, no overflow.
- **Control Room.** Staging badge shown; 0 console errors.

Screenshots in `docs/enterprise/evidence/2026-12-06_destination_explorer/` (17 WebP files, about 0.95 MB). `.gitignore` excludes `docs/enterprise/evidence/`, so these stay on the local machine and the links below work only there. They show public pages and the Control Room sign-in screen only, with no personal data or secrets. To keep them in the repository, the owner can add them explicitly (`git add -f`).

- **Homepage cards:** [desktop](evidence/2026-12-06_destination_explorer/01-home-cards-desktop-1440.webp) · [tablet](evidence/2026-12-06_destination_explorer/02-home-cards-tablet-768.webp) · [mobile](evidence/2026-12-06_destination_explorer/03-home-cards-mobile-375.webp) · [Pongal](evidence/2026-12-06_destination_explorer/04-home-cards-pongal-desktop.webp) · [Christmas Wonderland mobile](evidence/2026-12-06_destination_explorer/05-home-cards-christmas-wonderland-mobile.webp)
- **Explorer:** [India](evidence/2026-12-06_destination_explorer/06-explorer-india-desktop.webp) · [India grid desktop](evidence/2026-12-06_destination_explorer/07-explorer-india-grid-desktop.webp) · [tablet](evidence/2026-12-06_destination_explorer/08-explorer-india-grid-tablet.webp) · [mobile](evidence/2026-12-06_destination_explorer/09-explorer-india-grid-mobile.webp) · [International desktop](evidence/2026-12-06_destination_explorer/10-explorer-international-desktop.webp) · [mobile](evidence/2026-12-06_destination_explorer/11-explorer-international-mobile.webp) · [Popular](evidence/2026-12-06_destination_explorer/12-explorer-popular-desktop.webp)
- **Navigation:** [dropdown](evidence/2026-12-06_destination_explorer/13-nav-destinations-dropdown-1440.webp) · [drawer 768](evidence/2026-12-06_destination_explorer/14-nav-drawer-768.webp) · [drawer 375](evidence/2026-12-06_destination_explorer/15-nav-drawer-375.webp)
- **Control Room:** [desktop](evidence/2026-12-06_destination_explorer/16-control-room-staging-badge-desktop.webp) · [mobile](evidence/2026-12-06_destination_explorer/17-control-room-staging-badge-mobile.webp)

## 13. Decisions worth reviewing

1. **Card position in festival themes.** The cards go straight after the hero lead-in in every theme, so they are below the search panel even when a festival is active. This moves Pongal's Sightseeing band from third to fourth place; it is still the first festival section. `test_seasonal_experience_engine` was updated to state that order rather than a fixed index. To restore a festival's original opening, move the section in Theme Studio (its position is then kept).
2. **Verified counts only.** Guide figures exclude places still marked `needs_verification`, per "where verified". An earlier draft of the new test expected published totals; it was corrected and now checks both numbers.
3. **No anonymous admin probe** before sign-in (§8.5).
4. **Bali photo.** The directory's Bali destination is "Mount Batur sunrise", but the existing `/images/destinations/bali.jpg` shows Pura Ulun Danu Bratan, a lake temple in another part of the island. The explorer uses a Mount Batur photograph instead. `bali.jpg` was not changed or deleted and is still the homepage fallback for Indonesia.
5. **Two existing photos not used.** `/images/destinations/kashmir.jpg` shows three trout on river stones, and `/images/destinations/meghalaya.jpg` shows the Nohkalikai Falls viewpoint signboard in fog (the falls are not visible). The asset register describes them as "Pahalgam Valley" and "Nohkalikai Falls". The explorer uses Gangabal–Nundkol lakes and Nohkalikai Falls photographs instead. The two files remain on disk; correcting their register entries is left to the owner.

## 14. Remaining blockers and owner actions

1. **Vercel environment variables (owner).**
   - Add Preview-only variables: the staging `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, `VITE_APP_ENV=staging` and `VITE_EXPECTED_SUPABASE_REF=uygidabjpzbcmmgwnrku`.
   - Restrict the existing production values to the Production target only.
   - Until this is done, Preview deployments fail at the guard by design rather than connecting to production.
2. **Production Control Room.** It stays locked until the reviewed production RBAC/IAM package is approved and applied by the owner. Nothing was run on production.
3. **Staging schema gap (pre-existing).** Staging `public.destinations` has no `state_code` column (re-checked 2026-12-09: `42703`). The state-tourism migration (`ANTHARIKSHA_STAGING_SQL/23_TAMIL_NADU_TOURISM_MIGRATION.sql` onwards) is not applied there. The state pages and the explorer fall back to the verified local data, but the browser logs one 400 per guide state on those pages. Applying steps 23–32 on staging (owner approval) clears it.
4. **Old copy in the parent folder.** `E:\AT WEBSITE\Anthariksha-Trekkers` contains an outdated standalone copy with its own `package.json`. Always run npm from the inner folder; archive the old copy if it is no longer needed (not done — no data deleted).
5. **Privacy in a public repo.** `docs/enterprise/SEASONAL_THEME_IMPLEMENTATION_REPORT.md` (earlier work) cites local screenshot paths that include a Windows user-profile name. Consider replacing them with relative paths. This report uses relative paths only.
6. **No international departures exist yet.** International cards say "Planned on request" until trips are added to the catalogue; the counts will then appear automatically.
7. **To commit.** This report and the register addition (`VISUAL_ASSET_INVENTORY_AND_LICENCE_REGISTER.md` §3) are uncommitted. The evidence folder is git-ignored (see §12). Nothing was committed, pushed or deployed.

## 15. Safety confirmations

- No production SQL; no production or Edge Function deployment; no change to credentials or admin roles; no push.
- No data deleted; all 28 `public.treks` records untouched.
- RLS, MFA and role checks not weakened. Production's refusal is preserved, and staging can never silently fall back to production.
- No secrets in code, logs or this report. Project refs are public identifiers; the Control Room shows them masked.
- Approved Christmas and Pongal artwork and the festival engine unchanged.

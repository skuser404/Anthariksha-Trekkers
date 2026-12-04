/**
 * Curated Original Kerala Itineraries.
 *
 * Route & Fact Integrity:
 * - Stops follow strict geographical sequence (South/Central Kerala lagoons-to-ghats OR
 *   North Malabar hills-to-coast without zig-zagging across the state).
 * - Preserves existing `trekCatalog.js` Wayanad trek separately (zero overwrites).
 * - Incorporates verified official caveats: Eravikulam Feb-Mar calving closure,
 *   Periyar 1h Anavachal boat check-in, Parambikulam Topslip TN transit gate,
 *   Edakkal/Mattancherry/Napier weekly closures, and NH-766 night wildlife bans.
 * - Pricing is NEVER fabricated (`pricing_status: 'coming_soon'`, `booking_enabled: false`).
 */

import { buildOrderedGoogleMapsRouteUrl } from './tamilNaduItineraries.js';

const RAW_KERALA_ITINERARIES = [
  {
    id: 'kl-itn-classic-kochi-munnar-thekkady-alleppey',
    slug: 'kochi-munnar-thekkady-alleppey-classic-kerala-loop',
    title: 'Fort Kochi, Munnar Tea Hills, Thekkady & Alleppey Circuit',
    subtitle: 'Kerala’s signature highlands-to-backwaters progression from colonial harbour lanes to Cardamom Hills & Vembanad canals',
    theme: 'Backwaters, Tea Hills & Wildlife',
    difficulty: 'Easy',
    duration_days: 5,
    duration_nights: 4,
    starting_point: 'Kochi (COK Airport / Ernakulam)',
    ending_point: 'Kochi',
    total_distance_km_estimate: 505,
    total_duration_estimate: '5 Days · Balanced ghat & coastal highways',
    best_season: 'September to May',
    ideal_for: ['Families', 'First-Time Kerala Visitors', 'Couples'],
    primary_destination_slug: 'munnar-tea-estates-idukki',
    districts_covered: ['Ernakulam', 'Idukki', 'Alappuzha'],
    overview: 'Engineered cleanly along a clockwise High-Ranges-then-Backwaters arc starting in Fort Kochi, climbing NH-85 to Munnar & Eravikulam, contouring south via cardamom hills to Periyar Lake in Thekkady, descending rubber belts to Alappuzha canals, and gliding north right back to Kochi Airport.',
    highlights: [
      'Chinese Fishing Nets & Mattancherry Palace murals in Fort Kochi',
      'Eravikulam National Park Nilgiri Tahr slopes & Munnar tea valleys',
      'Periyar Tiger Reserve lake cruise / guided bamboo nature walk',
      'Peaceful Kuttanad shikara / certified houseboat channels in Alappuzha'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Kochi / Fort Kochi', to_label: 'Munnar via Neriamangalam', distance_km_estimate: 130, duration_estimate: '~4 hrs 15 min', road_highway: 'NH-85 Kochi–Munnar Ghat Highway', route_notes: 'Passes Cheeyappara & Valara waterfall overlooks en route up to 1,600 m.' },
      { segment_order: 2, from_label: 'Munnar', to_label: 'Thekkady via Pooppara & Nedumkandam', distance_km_estimate: 94, duration_estimate: '~3 hrs 15 min', road_highway: 'Gap Road / SH-19 Spice Belt', route_notes: 'Scenic ridge transition from tea bushes into shaded cardamom slopes.' },
      { segment_order: 3, from_label: 'Thekkady', to_label: 'Alappuzha via Mundakayam & Changanassery', distance_km_estimate: 140, duration_estimate: '~4 hrs 15 min', road_highway: 'NH-183 & State Lagoon Links', route_notes: 'Smooth descent from Western Ghats rubber estates onto sea-level rice polders.' },
      { segment_order: 4, from_label: 'Alappuzha', to_label: 'Kochi Airport / Ernakulam', distance_km_estimate: 85, duration_estimate: '~2 hrs', road_highway: 'NH-66 Coastal Highway', route_notes: 'Direct northern return avoiding urban backtracking.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Fort Kochi Maritime Heritage to Munnar Foothills',
        overnight_location: 'Fort Kochi or Munnar (early arrival)',
        day_summary: 'Start with quiet morning walks past Fort Kochi’s fishing nets, St. Francis Church & Mattancherry Palace murals before climbing east toward Munnar tea valleys.',
        distance_km_estimate: 135,
        drive_time_estimate: '~4.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'fort-kochi-mattancherry-heritage', stop_name: 'Fort Kochi Chinese Nets & Mattancherry Palace', stop_category: 'heritage_forts', arrival_note: '09:30 AM — Closed Fridays (Palace)', duration_note: '2.5 hrs', activity_summary: 'Explore historic spice quarter and colonial waterfront.', map_query: 'Fort Kochi, Ernakulam, Kerala' },
          { stop_order: 2, destination_slug: 'munnar-tea-estates-idukki', stop_name: 'Munnar Tea Highlands Evening Arrival', stop_category: 'hill_stations', arrival_note: '05:00 PM', duration_note: 'Evening check-in', activity_summary: 'Ascend NH-85 ghat valley past Neriamangalam before dusk.', map_query: 'Munnar, Idukki, Kerala' }
        ]
      },
      {
        day_number: 2,
        title: 'Eravikulam Tahr Meadows & Kannan Devan Tea Heritage',
        overnight_location: 'Munnar',
        day_summary: 'Catch morning Forest shuttle slots inside Eravikulam National Park (verify Feb–Mar calving closure), tour Nullatanni Tea Museum, and drive Mattupetty–Kundala reservoir.',
        distance_km_estimate: 52,
        drive_time_estimate: '~2 hrs local hills',
        stops: [
          { stop_order: 1, destination_slug: 'eravikulam-national-park-rajamalai', stop_name: 'Eravikulam National Park (Rajamalai)', stop_category: 'wildlife_nature', arrival_note: '08:00 AM — Pre-book official pass', duration_note: '3 hrs', activity_summary: 'Spot endangered Nilgiri Tahr on cool high grassland ridges.', map_query: 'Eravikulam National Park, Munnar, Kerala' },
          { stop_order: 2, destination_slug: 'munnar-tea-estates-idukki', stop_name: 'Kannan Devan Tea Museum & Mattupetty Lake', stop_category: 'hill_stations', arrival_note: '02:00 PM', duration_note: '3 hrs', activity_summary: 'Learn tea processing and enjoy crisp mountain reservoir views.', map_query: 'Mattupetty Dam, Munnar, Kerala' }
        ]
      },
      {
        day_number: 3,
        title: 'Cardamom Hills to Periyar Lake & Kumily Spices',
        overnight_location: 'Thekkady (Kumily)',
        day_summary: 'Travel south along scenic Gap Road & Nedumkandam spice hills, check in at Kumily, and join the afternoon Periyar Tiger Reserve boat cruise (arrive Anavachal parking 1 hr prior).',
        distance_km_estimate: 96,
        drive_time_estimate: '~3.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'periyar-tiger-reserve-thekkady', stop_name: 'Periyar Tiger Reserve Lake Cruise, Thekkady', stop_category: 'wildlife_nature', arrival_note: '02:30 PM — Report 1 hr prior at Anavachal', duration_note: '2.5 hrs', activity_summary: 'Spot wildlife herds grazing along lake inlets; carry original Govt Photo ID.', map_query: 'Anavachal Boating Parking, Thekkady, Kerala' }
        ]
      },
      {
        day_number: 4,
        title: 'Cardamom Ridge Descent to Alappuzha Backwaters',
        overnight_location: 'Alappuzha Backwaters',
        day_summary: 'Leave hills behind across Mundakayam and Kuttanad paddy fields for an afternoon & sunset canal cruise gliding through palm-lined waterways.',
        distance_km_estimate: 142,
        drive_time_estimate: '~4.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'alleppey-alappuzha-backwaters', stop_name: 'Alappuzha Punnamada Jetty & Kuttanad Canals', stop_category: 'family_sightseeing', arrival_note: '01:00 PM', duration_note: 'Half day & Overnight', activity_summary: 'Gliding through quiet village canals beside sunken emerald paddy fields.', map_query: 'Alappuzha Finishing Point, Kerala' }
        ]
      },
      {
        day_number: 5,
        title: 'Morning Canal Dawn & Kochi Departure',
        overnight_location: 'Tour concludes in Kochi',
        day_summary: 'Enjoy misty sunrise birds along Alappuzha backwaters before cruising effortlessly north along NH-66 back to Ernakulam or Cochin Airport.',
        distance_km_estimate: 85,
        drive_time_estimate: '~2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'alleppey-alappuzha-backwaters', stop_name: 'Alappuzha Morning Boat Disembarkation', stop_category: 'family_sightseeing', arrival_note: '09:00 AM', duration_note: 'Morning disembark', activity_summary: 'Calm breakfast cruise back to Punnamada jetty.', map_query: 'Alappuzha, Kerala' },
          { stop_order: 2, destination_slug: 'fort-kochi-mattancherry-heritage', stop_name: 'Kochi Airport / Ernakulam Rail Departure', stop_category: 'family_sightseeing', arrival_note: '12:30 PM', duration_note: 'Transfer out', activity_summary: 'Clean coastal highway return.', map_query: 'Cochin International Airport, Kerala' }
        ]
      }
    ],
    sources: [
      { title: 'Kerala Tourism Munnar–Thekkady–Alappuzha Circuit Reference', organization: 'Kerala Tourism / Forest Dept.', url: 'https://www.keralatourism.org/', source_type: 'research_reference', verified_at: '2026-12-02', notes: 'Checked Eravikulam Feb–Mar calving closure and Periyar 1-hr check-in protocol.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-02',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 1
  },
  {
    id: 'kl-itn-north-malabar-explorer',
    slug: 'kozhikode-wayanad-kannur-bekal-malabar-loop',
    title: 'Wayanad Hills, Kappad Coast, Kannur & Bekal Malabar Arc',
    subtitle: 'Climb Thamarassery’s nine hairpins to Neolithic caves & wildlife, then glide north along Muzhappilangad Drive-in sands to Bekal’s sea fortress',
    theme: 'Malabar Forts, Wayanad & Coastal Beaches',
    difficulty: 'Easy',
    duration_days: 5,
    duration_nights: 4,
    starting_point: 'Kozhikode (CLT / CCJ)',
    ending_point: 'Kannur / Kasaragod / Mangaluru Airport',
    total_distance_km_estimate: 410,
    total_duration_estimate: '5 Days · Unidirectional Northward Coast-to-Hills Arc',
    best_season: 'October to March',
    ideal_for: ['Explorers', 'Families', 'Road Trippers'],
    primary_destination_slug: 'edakkal-caves-neolithic-wayanad',
    districts_covered: ['Kozhikode', 'Wayanad', 'Kannur', 'Kasaragod'],
    overview: 'Traversing Malabar strictly south-to-north so you never backtrack mountain ghats: begin with Kozhikode’s spice shore at Kappad, scale Thamarassery’s famous 9 hairpins onto Wayanad’s plateau (covering Edakkal Caves, Banasura Dam & Muthanga safaris), and descend north into Kannur’s driving beach and Kasaragod’s seaside Bekal Fort.',
    highlights: [
      'Kappad historic Malabar spice coast & Kozhikode SM Street',
      'Thamarassery 9-hairpin climb to Lakkidi & Banasura Sagar Dam',
      'Prehistoric 6000 BCE petroglyphs inside Edakkal Caves',
      'Wayanad Wildlife Jeep Safari & Bekal Keyhole Sea Fortress'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Kozhikode / Kappad', to_label: 'Kalpetta / Wayanad via Lakkidi', distance_km_estimate: 85, duration_estimate: '~2 hrs 45 min', road_highway: 'NH-766 Thamarassery Ghat', route_notes: '9 picturesque tight ghat hairpins emerging at Lakkidi View Point.' },
      { segment_order: 2, from_label: 'Sulthan Bathery / Mananthavady (Wayanad)', to_label: 'Muzhappilangad & Kannur', distance_km_estimate: 118, duration_estimate: '~3 hrs 30 min', road_highway: 'Periya / Nedumpoyil Mountain Descent', route_notes: 'Smooth forest descent from Wayanad plateau directly toward Kannur coast.' },
      { segment_order: 3, from_label: 'Kannur', to_label: 'Bekal Fort (Kasaragod)', distance_km_estimate: 88, duration_estimate: '~2 hrs 15 min', road_highway: 'NH-66 Coastal Highway', route_notes: 'Uninterrupted North Malabar coastal run.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Kappad Spice Coast & Thamarassery Climb to Wayanad',
        overnight_location: 'Kalpetta / Wayanad',
        day_summary: 'Pause on Blue-Flag sands at Kappad before ascending the lush Thamarassery Ghat passes to Lakkidi View Point and lakeside twilight in Wayanad.',
        distance_km_estimate: 92,
        drive_time_estimate: '~3 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'kappad-beach-kozhikode', stop_name: 'Kappad Historic Beach, Kozhikode', stop_category: 'beaches_coastal', arrival_note: '10:00 AM', duration_note: '1.5 hrs', activity_summary: 'Walk coastal monument boardwalk before heading inland.', map_query: 'Kappad Beach, Kozhikode, Kerala' },
          { stop_order: 2, destination_slug: 'banasura-sagar-chembra-wayanad', stop_name: 'Lakkidi View Point & Pookode / Banasura Edge', stop_category: 'hill_stations', arrival_note: '03:30 PM', duration_note: '2 hrs', activity_summary: 'Climb 9 ghat bends into cool mist and emerald hills.', map_query: 'Lakkidi View Point, Wayanad, Kerala' }
        ]
      },
      {
        day_number: 2,
        title: 'Edakkal Neolithic Caves & Muthanga Wildlife Track',
        overnight_location: 'Sulthan Bathery / Kalpetta',
        day_summary: 'Hike up Ambukuthi Mala early to avoid daily entry cap cutoffs at Edakkal Caves (avoid Mondays), and take an afternoon Forest Jeep safari in Muthanga Wildlife Sanctuary.',
        distance_km_estimate: 72,
        drive_time_estimate: '~2.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'edakkal-caves-neolithic-wayanad', stop_name: 'Edakkal Caves, Ambalavayal', stop_category: 'heritage_forts', arrival_note: '08:45 AM — Closed Mondays', duration_note: '3 hrs', activity_summary: 'Moderate rocky ascent to Stone Age petroglyph chambers.', map_query: 'Edakkal Caves, Wayanad, Kerala' },
          { stop_order: 2, destination_slug: 'muthanga-tholpetty-wayanad-wildlife', stop_name: 'Muthanga Wildlife Sanctuary Afternoon Safari', stop_category: 'wildlife_nature', arrival_note: '02:45 PM — Pre-book via Kerala Ecotourism', duration_note: '2.5 hrs', activity_summary: 'Guided forest jeep loop watching wild elephants and bison.', map_query: 'Muthanga Wildlife Sanctuary, Wayanad, Kerala' }
        ]
      },
      {
        day_number: 3,
        title: 'Banasura Sagar Reservoir Morning & Descent to Kannur Coast',
        overnight_location: 'Kannur / Thalassery Coast',
        day_summary: 'Spend quiet morning hours atop India’s largest earthen dam before winding down the Western Ghats slopes straight to Muzhappilangad’s hard coastal sands for sunset.',
        distance_km_estimate: 135,
        drive_time_estimate: '~3.8 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'banasura-sagar-chembra-wayanad', stop_name: 'Banasura Sagar Earthen Dam, Padinharethara', stop_category: 'hill_stations', arrival_note: '09:00 AM', duration_note: '2 hrs', activity_summary: 'Walk reservoir crest lined by misted green peaks.', map_query: 'Banasura Sagar Dam, Wayanad, Kerala' },
          { stop_order: 2, destination_slug: 'muzhappilangad-drive-in-beach-kannur', stop_name: 'Muzhappilangad Drive-in Beach Sunset', stop_category: 'beaches_coastal', arrival_note: '04:45 PM', duration_note: '1.5 hrs', activity_summary: 'Sunset walk/slow coastal drive looking out to Dharmadam Island.', map_query: 'Muzhappilangad Beach, Kannur, Kerala' }
        ]
      },
      {
        day_number: 4,
        title: 'Kannur Coast North to Bekal Keyhole Fortress',
        overnight_location: 'Bekal / Nileshwar',
        day_summary: 'Visit Kannur’s St. Angelo Fort before cruising smoothly north along NH-66 into Kasaragod for golden light over Bekal’s sea-facing bastions.',
        distance_km_estimate: 92,
        drive_time_estimate: '~2.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'bekal-fort-beach-kasaragod', stop_name: 'Bekal Fort & Seaside Walk, Kasaragod', stop_category: 'heritage_forts', arrival_note: '03:30 PM — ASI Gate closes 5:30 PM', duration_note: '2 hrs', activity_summary: 'Explore keyhole laterite ramparts projecting over roaring surf.', map_query: 'Bekal Fort, Kasaragod, Kerala' }
        ]
      },
      {
        day_number: 5,
        title: 'Ranipuram Morning Mist Hike & Northward Exit',
        overnight_location: 'Departure via Mangaluru or Kannur Airport',
        day_summary: 'Optional morning run inland to Ranipuram’s airy green Kodagu-border grasslands before concluding at Kannur or Mangaluru Rail/Air hubs.',
        distance_km_estimate: 95,
        drive_time_estimate: '~2.8 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'ranipuram-hills-kasaragod', stop_name: 'Ranipuram Shola Ridge Walk', stop_category: 'trekking', arrival_note: '08:00 AM', duration_note: '3 hrs', activity_summary: 'Refreshing 2.5 km shola-meadow summit trail.', map_query: 'Ranipuram Hills, Kasaragod, Kerala' }
        ]
      }
    ],
    sources: [
      { title: 'North Malabar & Wayanad–Bekal Circuit Reference', organization: 'Kerala Tourism / Wayanad DTPC', url: 'https://www.keralatourism.org/', source_type: 'research_reference', verified_at: '2026-12-02', notes: 'Sequenced NH-766 and NH-66 stops respecting Edakkal Monday off and Wayanad curfew rules.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-02',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 2
  },
  {
    id: 'kl-itn-palakkad-thrissur-wilderness',
    slug: 'athirappilly-parambikulam-silent-valley-rainforest-loop',
    title: 'Athirappilly Falls, Parambikulam & Silent Valley Forest Circuit',
    subtitle: 'Unspoiled central Kerala rainforests linking Chalakudy hornbill falls, Guruvayur culture, bamboo rafting & Silent Valley canopy',
    theme: 'Waterfalls, Tiger Reserves & Rainforest Ecology',
    difficulty: 'Moderate',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Kochi or Coimbatore / Thrissur',
    ending_point: 'Palakkad Junction or Kochi',
    total_distance_km_estimate: 380,
    total_duration_estimate: '4 Days · Forest-permit anchored circuit',
    best_season: 'October to April (Silent Valley clearest Dec–Apr)',
    ideal_for: ['Wildlife Conservation Enthusiasts', 'Birders', 'Offbeat Travellers'],
    primary_destination_slug: 'silent-valley-national-park-palakkad',
    districts_covered: ['Thrissur', 'Palakkad'],
    overview: 'Built for nature lovers seeking quiet wilderness away from lake houseboats: pair Athirappilly’s thundering Chalakudy cascade and Thrissur/Guruvayur cultural core with Palakkad Fort, Silent Valley National Park’s Mukkali jeep expedition, and an extension south into Parambikulam via Topslip.',
    highlights: [
      'Athirappilly & Vazhachal hornbill waterfalls on day-1 morning',
      'Thrissur Vadakkunnathan & Palakkad Gap Tipu laterite fort',
      'Silent Valley National Park jeep expedition from Mukkali up to Sairandhri Tower',
      'Optional extension to Parambikulam Tiger Reserve bamboo rafting (via Topslip gate)'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Kochi / Thrissur', to_label: 'Athirappilly Waterfalls', distance_km_estimate: 58, duration_estimate: '~1 hr 35 min', road_highway: 'Chalakudy–Athirappilly SH-21', route_notes: 'Arrive at 8 AM gate opening before day-trip coaches.' },
      { segment_order: 2, from_label: 'Thrissur', to_label: 'Mannarkkad / Mukkali (Silent Valley Base)', distance_km_estimate: 96, duration_estimate: '~2 hrs 30 min', road_highway: 'Shoranur–Mannarkkad Route', route_notes: 'Start 6 AM from Thrissur/Palakkad to catch morning Mukkali jeep batch.' },
      { segment_order: 3, from_label: 'Palakkad', to_label: 'Parambikulam Gate via Pollachi & Topslip', distance_km_estimate: 88, duration_estimate: '~2 hrs 30 min', road_highway: 'NH-83 Pollachi then Sethumadai Forest Highway', route_notes: 'Note interstate Topslip check-post fee and 8 AM–2 PM bus safari schedule.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Athirappilly Dawn Falls to Thrissur Cultural Round',
        overnight_location: 'Thrissur',
        day_summary: 'Reach Athirappilly right at 08:00 AM opening, continue briefly to Vazhachal riparian canopy, then arrive in Thrissur for Sakthan Palace and Vadakkunnathan twilight.',
        distance_km_estimate: 112,
        drive_time_estimate: '~3 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'athirappilly-vazhachal-waterfalls', stop_name: 'Athirappilly & Vazhachal Falls', stop_category: 'waterfalls_rivers', arrival_note: '08:00 AM — VSS Check-post', duration_note: '3 hrs', activity_summary: 'Walk upper and lower plunge decks in cool morning spray.', map_query: 'Athirappilly Waterfalls, Thrissur, Kerala' },
          { stop_order: 2, destination_slug: 'thrissur-vadakkunnathan-cultural-capital', stop_name: 'Thrissur Swaraj Round & Vadakkunnathan', stop_category: 'temples_pilgrimage', arrival_note: '04:30 PM', duration_note: '2 hrs', activity_summary: 'Inspect centuries-old Nalukettu timber temple gables.', map_query: 'Vadakkunnathan Temple, Thrissur, Kerala' }
        ]
      },
      {
        day_number: 2,
        title: 'Guruvayur Dawn or Straight to Palakkad Citadel & Nelliyampathy Base',
        overnight_location: 'Palakkad / Mannarkkad',
        day_summary: 'Optional morning darshan in Guruvayur (or straight drive up NH-544 to Palakkad Fort), settling near Mannarkkad foothills ready for dawn Silent Valley dispatch.',
        distance_km_estimate: 110,
        drive_time_estimate: '~2.8 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'guruvayur-sri-krishna-temple', stop_name: 'Guruvayur Temple Precinct (Morning Slot)', stop_category: 'temples_pilgrimage', arrival_note: '07:00 AM — Strict dress code', duration_note: '1.5 hrs', activity_summary: 'Witness lamp-lit Nadas; mind 1:30–4:30 PM break.', map_query: 'Guruvayur Temple, Thrissur, Kerala' },
          { stop_order: 2, destination_slug: 'palakkad-fort-tipu-citadel', stop_name: 'Palakkad Fort Ramparts', stop_category: 'heritage_forts', arrival_note: '04:00 PM', duration_note: '1.5 hrs', activity_summary: 'Explore Tipu’s laterite bastions across Palakkad Gap.', map_query: 'Palakkad Fort, Kerala' }
        ]
      },
      {
        day_number: 3,
        title: 'Silent Valley National Park Canopy Expedition',
        overnight_location: 'Palakkad / Pollachi Foothills',
        day_summary: 'Report early at Mukkali Reception for the authorized Forest Jeep trek deep into Silent Valley evergreen rainforest up to Sairandhri Watchtower & Kunthipuzha river.',
        distance_km_estimate: 105,
        drive_time_estimate: '~3 hrs approach + 5 hr jeep safari',
        stops: [
          { stop_order: 1, destination_slug: 'silent-valley-national-park-palakkad', stop_name: 'Silent Valley National Park (Mukkali Gate)', stop_category: 'wildlife_nature', arrival_note: '08:00 AM — Mandatory Forest booking', duration_note: '5 hrs', activity_summary: 'Authorized ranger-escorted deep canopy safari & watchtower climb.', map_query: 'Silent Valley Reception Center Mukkali, Palakkad, Kerala' }
        ]
      },
      {
        day_number: 4,
        title: 'Parambikulam Bamboo Rafting & Kannimara Teak Reserve',
        overnight_location: 'Return via Pollachi / Coimbatore / Palakkad',
        day_summary: 'Cross smoothly via Pollachi & Topslip gate into Parambikulam Tiger Reserve for the 08:00 AM – 02:00 PM eco-bus & bamboo rafting window.',
        distance_km_estimate: 92,
        drive_time_estimate: '~2.5 hrs + reserve safari',
        stops: [
          { stop_order: 1, destination_slug: 'parambikulam-tiger-reserve-palakkad', stop_name: 'Parambikulam Tiger Reserve (Anappadi Gate)', stop_category: 'adventure_outdoor', arrival_note: '08:00 AM — Original ID + Topslip fee', duration_note: '5 hrs', activity_summary: 'See Kannimara Giant Teak and raft silently over Parambikulam dam.', map_query: 'Parambikulam Tiger Reserve, Kerala' }
        ]
      }
    ],
    sources: [
      { title: 'Kerala Forest Dept & Parambikulam Eco-Schedules', organization: 'Kerala Forest Dept. / Parambikulam Trust', url: 'https://www.parambikulam.org/', source_type: 'official_portal', verified_at: '2026-12-02', notes: 'Aligned Mukkali jeep hours, Topslip transit, and Guruvayur slot breaks.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-02',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: false,
    display_order: 3
  },
  {
    id: 'kl-itn-south-kerala-coast-heritage',
    slug: 'trivandrum-kovalam-varkala-ashtamudi-south-kerala-trail',
    title: 'Trivandrum Temples, Kovalam Bays, Ponmudi & Varkala Cliffs Trail',
    subtitle: 'Capital palace museums, misty Agasthyamalai hill ridges, red laterite beaches & Ashtamudi mangrove canoes across Southern Kerala',
    theme: 'Southern Coast, Hills & Palace Culture',
    difficulty: 'Easy',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Thiruvananthapuram (TRV / TVC)',
    ending_point: 'Kollam or Thiruvananthapuram',
    total_distance_km_estimate: 280,
    total_duration_estimate: '4 Days · Compact southern coast & hills circuit',
    best_season: 'October to March',
    ideal_for: ['Families', 'Solo Travellers', 'Culture & Coastal Seekers'],
    primary_destination_slug: 'varkala-cliff-papanasam-beach',
    districts_covered: ['Thiruvananthapuram', 'Kollam'],
    overview: 'Compact yet richly varied southern itinerary minimizing road fatigue: start across Travancore palaces, Napier Museum & Kovalam crescent bays, branch up 22 lush hairpins to misty Ponmudi ridge, then follow red coastal cliffs from Varkala into Munroe Island & Ashtamudi canals.',
    highlights: [
      'East Fort Travancore heritage & Padmanabhaswamy Temple lamps',
      'Napier Indo-Saracenic Museum & Sree Chitra Ravi Varma wing',
      '22-hairpin Ponmudi cool mist saddle & Kallar river valley',
      'Varkala Red Laterite Cliff walk & Munroe Island dawn canoe tunnels'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Thiruvananthapuram Central', to_label: 'Kovalam Lighthouse Beach', distance_km_estimate: 16, duration_estimate: '~30 min', road_highway: 'NH-66 Kovalam Bypass', route_notes: 'Quick coastal hop from airport/city.' },
      { segment_order: 2, from_label: 'Thiruvananthapuram', to_label: 'Ponmudi Hills via Vithura & Kallar', distance_km_estimate: 56, duration_estimate: '~1 hr 45 min', road_highway: 'Nedumangad–Ponmudi Hill Road (22 Hairpins)', route_notes: 'Lush morning uphill escape returning before late dusk.' },
      { segment_order: 3, from_label: 'Thiruvananthapuram', to_label: 'Varkala Cliff then Ashtamudi / Munroe Island', distance_km_estimate: 82, duration_estimate: '~2 hrs 15 min', road_highway: 'NH-66 Northern Coastal Road', route_notes: 'Passes Kappil estuary between Varkala and Kollam.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'East Fort Heritage, Napier Art & Kovalam Sunset',
        overnight_location: 'Kovalam or Thiruvananthapuram',
        day_summary: 'Navigate East Fort & Padmanabhaswamy morning window (or Napier Museum Tue–Sun), before settling by Vizhinjam Lighthouse overlooking Kovalam bays.',
        distance_km_estimate: 28,
        drive_time_estimate: '~1 hr urban & bay',
        stops: [
          { stop_order: 1, destination_slug: 'padmanabhaswamy-temple-thiruvananthapuram', stop_name: 'Sree Padmanabhaswamy Temple & Kuthiramalika', stop_category: 'temples_pilgrimage', arrival_note: '08:30 AM — Dress code + no phones', duration_note: '2 hrs', activity_summary: 'Morning darshan slot & palace galleries.', map_query: 'Padmanabhaswamy Temple, Thiruvananthapuram, Kerala' },
          { stop_order: 2, destination_slug: 'napier-museum-kuthiramalika-trivandrum', stop_name: 'Napier Museum & Sree Chitra Art Gallery', stop_category: 'museums_culture', arrival_note: '11:30 AM — Closed Mondays', duration_note: '2 hrs', activity_summary: 'Browse Travancore bronzes & Ravi Varma originals.', map_query: 'Napier Museum, Thiruvananthapuram, Kerala' },
          { stop_order: 3, destination_slug: 'kovalam-lighthouse-beach', stop_name: 'Vizhinjam Lighthouse & Kovalam Promenade', stop_category: 'beaches_coastal', arrival_note: '04:30 PM', duration_note: '2 hrs', activity_summary: 'Evening lighthouse panorama & basalt bay walk.', map_query: 'Lighthouse Beach, Kovalam, Kerala' }
        ]
      },
      {
        day_number: 2,
        title: 'Ponmudi 22-Hairpin Mist Escape & Return to Cliffs',
        overnight_location: 'Varkala North Cliff',
        day_summary: 'Ascend cool misty hills up to Ponmudi upper meadow in the morning, descend past Kallar valley boulders, and cruise 1.5 hrs north to Varkala’s red cliffs.',
        distance_km_estimate: 145,
        drive_time_estimate: '~3.8 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'ponmudi-hills-thiruvananthapuram', stop_name: 'Ponmudi Golden Ridge & Observatory Saddle', stop_category: 'hill_stations', arrival_note: '09:00 AM', duration_note: '2.5 hrs', activity_summary: 'Walk breezy Agasthyamalai foothill clouds.', map_query: 'Ponmudi, Thiruvananthapuram, Kerala' },
          { stop_order: 2, destination_slug: 'varkala-cliff-papanasam-beach', stop_name: 'Varkala North Cliff Twilight Arrival', stop_category: 'beaches_coastal', arrival_note: '05:00 PM', duration_note: 'Evening cliff stroll', activity_summary: 'Watch sun dip below Arabian Sea over crimson cliffs.', map_query: 'Varkala Cliff, Kerala' }
        ]
      },
      {
        day_number: 3,
        title: 'Varkala Morning Waves & Ashtamudi Mangrove Lagoon',
        overnight_location: 'Ashtamudi / Kollam',
        day_summary: 'Enjoy morning surf or Janardanaswamy cliff walk before cruising north past Kappil spit to check in beside quiet Ashtamudi backwaters.',
        distance_km_estimate: 48,
        drive_time_estimate: '~1.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'varkala-cliff-papanasam-beach', stop_name: 'Papanasam Beach & Janardanaswamy Hill', stop_category: 'beaches_coastal', arrival_note: '07:00 AM', duration_note: '2.5 hrs', activity_summary: 'Morning beach calm before midday heat.', map_query: 'Papanasam Beach, Varkala, Kerala' },
          { stop_order: 2, destination_slug: 'ashtamudi-backwaters-jatayu-kollam', stop_name: 'Ashtamudi Backwaters Evening', stop_category: 'family_sightseeing', arrival_note: '03:00 PM', duration_note: '3 hrs', activity_summary: 'Quiet estuarine twilight along eight-armed palms.', map_query: 'Ashtamudi Lake, Kollam, Kerala' }
        ]
      },
      {
        day_number: 4,
        title: 'Munroe Island Dawn Canoe & Optional Palaruvi Exit',
        overnight_location: 'Tour concludes in Kollam / Thiruvananthapuram',
        day_summary: 'Glide through silent Munroe Island mangrove arches at dawn, optionally swinging east to Palaruvi Waterfalls before departing via Kollam railhead or TRV Airport.',
        distance_km_estimate: 85,
        drive_time_estimate: '~2 hrs return to TRV',
        stops: [
          { stop_order: 1, destination_slug: 'ashtamudi-backwaters-jatayu-kollam', stop_name: 'Munroe Island Sunrise Mangrove Canoe', stop_category: 'wildlife_nature', arrival_note: '06:30 AM', duration_note: '2.5 hrs', activity_summary: 'Silent community-rowed canoe under living coastal tree arches.', map_query: 'Munroe Island Canoe Start, Kollam, Kerala' },
          { stop_order: 2, destination_slug: 'palaruvi-falls-thenmala-kollam', stop_name: 'Palaruvi Falls & Thenmala (Optional Extension)', stop_category: 'waterfalls_rivers', arrival_note: '11:00 AM', duration_note: '2.5 hrs', activity_summary: 'Cool forest spray waterfall stop before southern exit.', map_query: 'Palaruvi Waterfalls, Kollam, Kerala' }
        ]
      }
    ],
    sources: [
      { title: 'Thiruvananthapuram–Varkala–Ashtamudi Coastal Guide', organization: 'Kerala Tourism / SPST / Kollam DTPC', url: 'https://www.keralatourism.org/', source_type: 'research_reference', verified_at: '2026-12-02', notes: 'Checked Napier Monday closure, Lighthouse Monday off & Padmanabhaswamy strict darshan breaks.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-02',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 4
  },
  {
    id: 'kl-itn-vagamon-kumarakom-slow-retreat',
    slug: 'kumarakom-vagamon-idukki-slow-retreat',
    title: 'Kumarakom Bird Sanctuary, Vembanad & Vagamon Hills Slow Escape',
    subtitle: 'Short 3-day rejuvenating getaway mixing tranquil Vembanad birding mornings with crisp Vagamon pine groves & meadows',
    theme: 'Weekend Backwaters & Quiet Meadows',
    difficulty: 'Easy',
    duration_days: 3,
    duration_nights: 2,
    starting_point: 'Kottayam or Kochi',
    ending_point: 'Kochi / Kottayam',
    total_distance_km_estimate: 215,
    total_duration_estimate: '3 Days · Zero rush, under 3 hrs drive per leg',
    best_season: 'October to March',
    ideal_for: ['Weekend Travellers', 'Families', 'Birdwatchers & Wellness Seekers'],
    primary_destination_slug: 'kumarakom-vembanad-bird-sanctuary',
    districts_covered: ['Kottayam', 'Idukki'],
    overview: 'Built especially for 3-day long-weekend travellers arriving via Kochi or Kottayam who want Kerala’s backwaters AND cool hills without crossing into packed Munnar traffic: dawn birding in Kumarakom followed by two peaceful nights atop Vagamon’s misty pine ridge.',
    highlights: [
      '06:30 AM shaded birdwatching walk in Kumarakom Sanctuary',
      'Canoe ride to serene Pathiramanal Island on Vembanad Lake',
      '2.5-hour direct climb up Erattupetta into Vagamon Meadows',
      'Quiet pine valley walks & sunset ridges without urban queues'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Kochi / Kottayam', to_label: 'Kumarakom', distance_km_estimate: 56, duration_estimate: '~1 hr 30 min', road_highway: 'NH-66 / Kottayam Lagoon Rd', route_notes: 'Flat scenic waterside drive.' },
      { segment_order: 2, from_label: 'Kumarakom', to_label: 'Vagamon via Pala & Erattupetta', distance_km_estimate: 78, duration_estimate: '~2 hrs 30 min', road_highway: 'Pala–Erattupetta–Vagamon Ghat', route_notes: 'Narrow misty curves near summit.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Vembanad Canoe Dawn & Kumarakom Village Life',
        overnight_location: 'Kumarakom',
        day_summary: 'Arrive by noon at calm Vembanad shoreline, glide in silent rowing canoes through coconut-fringed canals, and catch orange sunset mirrors across the lake.',
        distance_km_estimate: 56,
        drive_time_estimate: '~1.5 hrs from Kochi',
        stops: [
          { stop_order: 1, destination_slug: 'kumarakom-vembanad-bird-sanctuary', stop_name: 'Kumarakom Backwaters & Pathiramanal Lagoon', stop_category: 'family_sightseeing', arrival_note: '02:00 PM', duration_note: '3 hrs', activity_summary: 'Silent afternoon canoe trip without diesel engine roar.', map_query: 'Kumarakom Boat Jetty, Kottayam, Kerala' }
        ]
      },
      {
        day_number: 2,
        title: 'Bird Sanctuary Morning to Vagamon Pine Meadows',
        overnight_location: 'Vagamon Hills',
        day_summary: 'Enter Kumarakom Bird Sanctuary right at 06:30 AM for brisk wetland sightings before climbing gently via Pala and Erattupetta into crisp Vagamon pine meadows.',
        distance_km_estimate: 78,
        drive_time_estimate: '~2.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'kumarakom-vembanad-bird-sanctuary', stop_name: 'Kumarakom Bird Sanctuary Dawn Walk', stop_category: 'wildlife_nature', arrival_note: '06:30 AM', duration_note: '2 hrs', activity_summary: 'Walk mangrove walkways spotting herons, darters & winter ducks.', map_query: 'Kumarakom Bird Sanctuary, Kottayam, Kerala' },
          { stop_order: 2, destination_slug: 'vagamon-pine-meadows-idukki', stop_name: 'Vagamon Pine Forest & Barren Meadows', stop_category: 'hill_stations', arrival_note: '03:00 PM', duration_note: '2.5 hrs', activity_summary: 'Golden afternoon ridges and conifer needle walks.', map_query: 'Vagamon Pine Forest, Idukki, Kerala' }
        ]
      },
      {
        day_number: 3,
        title: 'Kurisumala Dawn & Thodupuzha Descent to Kochi',
        overnight_location: 'Departure via Kochi / Kottayam',
        day_summary: 'Catch morning hill mist across Thangalpara & Vagamon ridges before gliding down past Thodupuzha directly toward Kochi Airport.',
        distance_km_estimate: 98,
        drive_time_estimate: '~3 hrs to Kochi Airport',
        stops: [
          { stop_order: 1, destination_slug: 'vagamon-pine-meadows-idukki', stop_name: 'Thangalpara Ridge Dawn Walk & Kochi Transfer', stop_category: 'adventure_outdoor', arrival_note: '08:00 AM', duration_note: '1.5 hrs + descent', activity_summary: 'Easy panoramic morning stroll before airport descent.', map_query: 'Thangalpara, Vagamon, Kerala' }
        ]
      }
    ],
    sources: [
      { title: 'Kumarakom & Vagamon Weekend Circuit Guide', organization: 'Kerala Tourism', url: 'https://www.keralatourism.org/', source_type: 'research_reference', verified_at: '2026-12-02', notes: 'Optimized short-hop weekend sequence under 3 hrs per transit day.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-02',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: false,
    display_order: 5
  },
  {
    id: 'kl-itn-grand-kerala-showcase',
    slug: 'grand-kerala-wayanad-kochi-munnar-alleppey-varkala-7d',
    title: 'Grand Kerala Open-Jaw Expedition (Wayanad to Varkala)',
    subtitle: 'Seamless 7-day state-wide north-to-south arc from Wayanad forests & Fort Kochi down through Munnar, Alleppey & Varkala cliffs',
    theme: 'Complete State Highlights',
    difficulty: 'Easy',
    duration_days: 7,
    duration_nights: 6,
    starting_point: 'Kozhikode (CCJ / CLT)',
    ending_point: 'Thiruvananthapuram (TRV / TVC)',
    total_distance_km_estimate: 790,
    total_duration_estimate: '7 Days · Unidirectional North-to-South Arc',
    best_season: 'October to March',
    ideal_for: ['First-Time Extended Travellers', 'International & NRI Families', 'Complete Culture-Nature Mix'],
    primary_destination_slug: 'alleppey-alappuzha-backwaters',
    districts_covered: ['Kozhikode', 'Wayanad', 'Thrissur', 'Ernakulam', 'Idukki', 'Alappuzha', 'Thiruvananthapuram'],
    overview: 'Flying into Kozhikode and out of Thiruvananthapuram removes every kilometre of road backtracking while connecting Kerala’s greatest contrasts in chronological harmony: Malabar hills (Wayanad) → Chalakudy falls & Fort Kochi harbour → Munnar’s tea ridges → Kuttanad backwater canals → Varkala crimson cliffs & Trivandrum temple heritage.',
    highlights: [
      'True open-jaw routing linking northern Malabar down to southernmost cliffs',
      'Edakkal Caves & Athirappilly Falls en route to colonial Fort Kochi',
      'Munnar Tea Highlands & Eravikulam Nilgiri Tahr slopes',
      'Alappuzha houseboat / shikara sleepover + Varkala Sunset Cliff'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Kozhikode', to_label: 'Wayanad via Thamarassery Ghat', distance_km_estimate: 85, duration_estimate: '~2.8 hrs', road_highway: 'NH-766', route_notes: 'Scenic 9-hairpin rise into northern mountains.' },
      { segment_order: 2, from_label: 'Wayanad', to_label: 'Athirappilly & Fort Kochi (or via Shoranur rail option)', distance_km_estimate: 255, duration_estimate: '~6.5 hrs full transit day', road_highway: 'Kozhikode–Thrissur NH-66 / NH-544', route_notes: 'Smooth mid-route waterfall stop at Athirappilly.' },
      { segment_order: 3, from_label: 'Fort Kochi', to_label: 'Munnar', distance_km_estimate: 130, duration_estimate: '~4.2 hrs', road_highway: 'NH-85', route_notes: 'Climb central High Ranges.' },
      { segment_order: 4, from_label: 'Munnar', to_label: 'Alappuzha via Kottayam plains', distance_km_estimate: 165, duration_estimate: '~4.8 hrs', road_highway: 'Adimali–Muvattupuzha–Kottayam', route_notes: 'Seamless transition from tea hills to lagoon houseboats.' },
      { segment_order: 5, from_label: 'Alappuzha', to_label: 'Varkala Cliff then Thiruvananthapuram Airport', distance_km_estimate: 155, duration_estimate: '~3.8 hrs total split across Days 6–7', road_highway: 'NH-66 Coastal Highway', route_notes: 'Easy flat southern coast exit.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Kozhikode Arrival to Wayanad Mist Ridges',
        overnight_location: 'Kalpetta / Wayanad',
        day_summary: 'Touch down on the Malabar coast and climb Thamarassery’s nine curves to settle amidst Wayanad coffee estates.',
        distance_km_estimate: 85,
        drive_time_estimate: '~2.8 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'banasura-sagar-chembra-wayanad', stop_name: 'Lakkidi View Point & Banasura Hills', stop_category: 'hill_stations', arrival_note: '03:00 PM', duration_note: '2 hrs', activity_summary: 'Ghat climb & western reservoir breeze.', map_query: 'Banasura Sagar Dam, Wayanad, Kerala' }
        ]
      },
      {
        day_number: 2,
        title: 'Edakkal Neolithic Caves & Wildlife Corridor',
        overnight_location: 'Wayanad',
        day_summary: 'Explore Ambukuthi Hill petroglyphs in early sunlight and spend afternoon on Forest tracks in Muthanga sanctuary.',
        distance_km_estimate: 68,
        drive_time_estimate: '~2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'edakkal-caves-neolithic-wayanad', stop_name: 'Edakkal Caves', stop_category: 'heritage_forts', arrival_note: '08:45 AM', duration_note: '2.5 hrs', activity_summary: 'Ancient rock cleft petroglyphs.', map_query: 'Edakkal Caves, Wayanad, Kerala' },
          { stop_order: 2, destination_slug: 'muthanga-tholpetty-wayanad-wildlife', stop_name: 'Muthanga Wildlife Safari', stop_category: 'wildlife_nature', arrival_note: '03:00 PM', duration_note: '2.5 hrs', activity_summary: 'Pre-booked open forest jeep loop.', map_query: 'Muthanga, Wayanad, Kerala' }
        ]
      },
      {
        day_number: 3,
        title: 'South Across Central Kerala via Athirappilly to Fort Kochi',
        overnight_location: 'Fort Kochi',
        day_summary: 'Transition cleanly south down Malabar highways pausing mid-afternoon at roaring Athirappilly Falls before reaching Fort Kochi harbour lights.',
        distance_km_estimate: 265,
        drive_time_estimate: '~6.5 hrs transition',
        stops: [
          { stop_order: 1, destination_slug: 'athirappilly-vazhachal-waterfalls', stop_name: 'Athirappilly Waterfalls', stop_category: 'waterfalls_rivers', arrival_note: '02:30 PM', duration_note: '1.5 hrs', activity_summary: 'Refreshing waterfall viewpoint halt.', map_query: 'Athirappilly Waterfalls, Kerala' },
          { stop_order: 2, destination_slug: 'fort-kochi-mattancherry-heritage', stop_name: 'Fort Kochi Promenade & Fishing Nets', stop_category: 'heritage_forts', arrival_note: '06:00 PM', duration_note: 'Twilight walk', activity_summary: 'Harbour breeze past iconic cantilevered nets.', map_query: 'Fort Kochi, Kerala' }
        ]
      },
      {
        day_number: 4,
        title: 'Mattancherry Morning to Munnar High Ranges',
        overnight_location: 'Munnar',
        day_summary: 'Tour Dutch Palace murals & Jew Town early (check Friday off), then ascend NH-85 into emerald Munnar tea estates.',
        distance_km_estimate: 130,
        drive_time_estimate: '~4.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'munnar-tea-estates-idukki', stop_name: 'Munnar Tea Highlands & Echo Point', stop_category: 'hill_stations', arrival_note: '04:00 PM', duration_note: 'Evening check-in', activity_summary: 'Evening drive across emerald tea slopes.', map_query: 'Munnar, Idukki, Kerala' }
        ]
      },
      {
        day_number: 5,
        title: 'Eravikulam Morning then Descent to Alappuzha Canals',
        overnight_location: 'Alappuzha Backwaters',
        day_summary: 'Spot morning Nilgiri Tahr on Rajamalai slopes (when open outside Feb–Mar) before dropping down to Alleppey waterways.',
        distance_km_estimate: 170,
        drive_time_estimate: '~5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'eravikulam-national-park-rajamalai', stop_name: 'Eravikulam National Park', stop_category: 'wildlife_nature', arrival_note: '08:00 AM', duration_note: '2.5 hrs', activity_summary: 'Guided eco-shuttle inside Rajamalai sholas.', map_query: 'Eravikulam National Park, Kerala' },
          { stop_order: 2, destination_slug: 'alleppey-alappuzha-backwaters', stop_name: 'Alappuzha Houseboat / Canal Check-in', stop_category: 'family_sightseeing', arrival_note: '04:00 PM', duration_note: 'Sunset lagoon', activity_summary: 'Tranquil evening along Vembanad palm shores.', map_query: 'Alappuzha Backwaters, Kerala' }
        ]
      },
      {
        day_number: 6,
        title: 'Backwater Dawn Cruise South to Varkala Laterite Cliffs',
        overnight_location: 'Varkala North Cliff',
        day_summary: 'Enjoy calm Kuttanad sunrise water reflections before cruising south down NH-66 directly onto Varkala’s soaring crimson ocean cliffs.',
        distance_km_estimate: 112,
        drive_time_estimate: '~2.8 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'varkala-cliff-papanasam-beach', stop_name: 'Varkala Papanasam Beach & North Cliff', stop_category: 'beaches_coastal', arrival_note: '03:00 PM', duration_note: '3 hrs', activity_summary: 'Cliff sunset walkway & Arabian Sea breeze.', map_query: 'Varkala Cliff, Kerala' }
        ]
      },
      {
        day_number: 7,
        title: 'Thiruvananthapuram Cultural Finale & Departure',
        overnight_location: 'Tour concludes at Thiruvananthapuram Airport',
        day_summary: 'Drive 75 minutes south to explore Padmanabhaswamy gopuram outside & Napier Museum Art Gallery prior to afternoon airport departure.',
        distance_km_estimate: 50,
        drive_time_estimate: '~1.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'napier-museum-kuthiramalika-trivandrum', stop_name: 'Napier Museum & Padmanabhaswamy Core, Thiruvananthapuram', stop_category: 'museums_culture', arrival_note: '10:00 AM', duration_note: '2 hrs', activity_summary: 'Cultural morning wrap-up right beside TRV Airport.', map_query: 'Thiruvananthapuram International Airport, Kerala' }
        ]
      }
    ],
    sources: [
      { title: 'Grand Kerala Open-Jaw Corridor Synthesis', organization: 'Kerala Tourism / Forest Dept.', url: 'https://www.keralatourism.org/', source_type: 'research_reference', verified_at: '2026-12-02', notes: 'Constructed unidirectional Malabar-to-Travancore open-jaw loop honoring weekly closures & reserve windows.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-02',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 6
  }
];

function hydrateKeralaItinerary(itn) {
  const days = (itn.days || []).map((day) => {
    const orderedStops = [...(day.stops || [])].sort((a, b) => a.stop_order - b.stop_order);
    return {
      ...day,
      stops: orderedStops,
      route_maps_url: buildOrderedGoogleMapsRouteUrl(orderedStops)
    };
  });
  const allStops = days.flatMap((d) => d.stops);
  return {
    ...itn,
    days,
    route_maps_url: buildOrderedGoogleMapsRouteUrl(allStops)
  };
}

export const KERALA_ITINERARIES = RAW_KERALA_ITINERARIES.map(hydrateKeralaItinerary);

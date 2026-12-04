/**
 * Curated Original Andhra Pradesh Itineraries.
 *
 * Route & Fact Integrity:
 * - Stops follow strict geographical progression across Uttarandhra Highlands & Coast,
 *   Godavari Delta & Gorges, Capital Krishna Plains, Rayalaseema Canyons & Caves,
 *   and Tirupati–Seshachalam Corridors without zig-zagging.
 * - Preserves existing `trekCatalog.js` treks cleanly with zero overwrites.
 * - Incorporates verified official caveats: INS Kursura Monday off, Coringa Tuesday
 *   off, Amaravati ASI Museum Friday off, Papikondalu monsoon flood closure + jetty cash,
 *   Srisailam Nallamala 09:00 PM–06:00 AM road ban, and Tirumala TTD dress/ghat hours.
 * - Pricing is NEVER fabricated (`pricing_status: 'coming_soon'`, `booking_enabled: false`).
 */

import { buildOrderedGoogleMapsRouteUrl } from './tamilNaduItineraries.js';

const RAW_ANDHRA_PRADESH_ITINERARIES = [
  {
    id: 'ap-itn-vizag-araku-lambasingi',
    slug: 'visakhapatnam-araku-borra-lambasingi-eastern-ghats',
    title: 'Visakhapatnam Coast, Araku Valley, Borra Caves & Lambasingi',
    subtitle: 'Uttarandhra’s iconic Bay of Bengal harbour-to-Eastern Ghats mountain progression uniting submarine beaches, karst caves & misty plateaus',
    theme: 'Eastern Ghats Hills, Caves & Coast',
    difficulty: 'Easy to Moderate',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Visakhapatnam (VTZ Airport / VSKP Junction)',
    ending_point: 'Visakhapatnam',
    total_distance_km_estimate: 410,
    total_duration_estimate: '4 Days · Clockwise Coast → Araku → Lambasingi Return',
    best_season: 'October to February',
    ideal_for: ['Families', 'Vistadome Train Explorers', 'Cool Hill Seekers'],
    primary_destination_slug: 'araku-valley-coffee-eastern-ghats',
    districts_covered: ['Visakhapatnam', 'Alluri Sitharama Raju'],
    overview: 'Pairs Visakhapatnam’s submarine museum coast, Kailasagiri cliffs, and Simhachalam Kalinga temple with a climb up into Eastern Ghats coffee country through Ananthagiri’s limestone Borra Caves to Araku Valley, before swinging south along wooded Paderu–Chintapalli ghats to foggy Lambasingi & Kothapalli Falls.',
    highlights: [
      'INS Kursura Submarine Museum on RK Beach (Closed Mondays) & Kailasagiri bay views',
      '11th-century stone chariot carvings at hilltop Simhachalam Temple',
      'Dramatic stalactites inside Borra Caves & shade-grown Arabica at Araku Valley',
      'Dawn valley clouds at Lambasingi (1,000 m) & tiered Kothapalli Waterfalls'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Visakhapatnam Coast', to_label: 'Simhachalam & Borra Caves', distance_km_estimate: 92, duration_estimate: '~2 hrs 45 min', road_highway: 'Pendurthi–Srungavarapukota–Ananthagiri Ghat', route_notes: 'Or ride morning Vistadome train from VSKP to Borraguhalu/Araku.' },
      { segment_order: 2, from_label: 'Borra Caves', to_label: 'Araku Valley', distance_km_estimate: 38, duration_estimate: '~1 hr', road_highway: 'Ananthagiri–Galikonda Plateau Highway', route_notes: 'Pass Galikonda Viewpoint & Ananthagiri coffee estates.' },
      { segment_order: 3, from_label: 'Araku Valley', to_label: 'Lambasingi via Paderu', distance_km_estimate: 118, duration_estimate: '~3 hrs 30 min', road_highway: 'Paderu–G. Madugula–Chintapalli Hill Corridor', route_notes: 'Lush tribal hills; finish mountain drive before sunset fog settles.' },
      { segment_order: 4, from_label: 'Lambasingi', to_label: 'Yarada / Vizag Airport', distance_km_estimate: 112, duration_estimate: '~3 hrs', road_highway: 'Narsipatnam–Anakapalle–NH-16', route_notes: 'Descend morning fog cleanly onto Anakapalle highway.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Vizag Harbour, INS Kursura, Kailasagiri & Simhachalam',
        overnight_location: 'Visakhapatnam',
        day_summary: 'Start with morning worship at hilltop Simhachalam, breeze down to Kailasagiri ridge vistas, and finish at RK Beach Submarine Museum (Tue–Sun; closed Mon).',
        distance_km_estimate: 52,
        drive_time_estimate: '~2 hrs urban loop',
        stops: [
          { stop_order: 1, destination_slug: 'simhachalam-varaha-narasimha-temple', stop_name: 'Simhachalam Varaha Narasimha Temple', stop_category: 'temples_pilgrimage', arrival_note: '08:00 AM', duration_note: '2 hrs', activity_summary: 'Explore Kalinga stone chariot courtyard & hilltop shrines.', map_query: 'Simhachalam Temple, Visakhapatnam, Andhra Pradesh' },
          { stop_order: 2, destination_slug: 'kailasagiri-hill-park-visakhapatnam', stop_name: 'Kailasagiri Hilltop Lookout', stop_category: 'family_sightseeing', arrival_note: '11:30 AM', duration_note: '2 hrs', activity_summary: 'Coastal bay panorama over Rushikonda & Tenneti.', map_query: 'Kailasagiri, Visakhapatnam, Andhra Pradesh' },
          { stop_order: 3, destination_slug: 'rk-beach-ins-kursura-visakhapatnam', stop_name: 'INS Kursura Submarine & RK Beach', stop_category: 'museums_culture', arrival_note: '04:00 PM — Closed Mondays', duration_note: '2.5 hrs', activity_summary: 'Walk real S20 naval submarine decks along Beach Road.', map_query: 'INS Kursura Submarine Museum, Visakhapatnam, Andhra Pradesh' }
        ]
      },
      {
        day_number: 2,
        title: 'Ananthagiri Ghat to Borra Caves & Araku Coffee Hills',
        overnight_location: 'Araku Valley',
        day_summary: 'Climb scenic Ananthagiri ghats to explore Borra Caves’ glowing karst caverns (~10 AM) before continuing to Araku Coffee & Tribal Museums.',
        distance_km_estimate: 122,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'borra-caves-ananthagiri', stop_name: 'Borra Limestone Caves', stop_category: 'wildlife_nature', arrival_note: '10:15 AM', duration_note: '2 hrs', activity_summary: 'Walk illuminated stalactite chamber flights above Gosthani river.', map_query: 'Borra Caves, Ananthagiri, Andhra Pradesh' },
          { stop_order: 2, destination_slug: 'araku-valley-coffee-eastern-ghats', stop_name: 'Araku Tribal Museum & Coffee Estate', stop_category: 'hill_stations', arrival_note: '02:30 PM', duration_note: '3 hrs', activity_summary: 'Explore Padmapuram gardens & Araku tribal organic Arabica tastings.', map_query: 'Araku Valley, Andhra Pradesh' }
        ]
      },
      {
        day_number: 3,
        title: 'Paderu Hill Drive to Kothapalli Falls & Lambasingi',
        overnight_location: 'Lambasingi',
        day_summary: 'Traverse calm Eastern Ghats tribal valleys via Paderu, pause at tiered Kothapalli Waterfalls, and check into cool cottages before evening chill sets in.',
        distance_km_estimate: 118,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'lambasingi-kothapalli-eastern-ghats', stop_name: 'Kothapalli Waterfalls & Lambasingi Valley', stop_category: 'hill_stations', arrival_note: '03:00 PM', duration_note: 'Evening', activity_summary: 'Visit cascading waterfall steps & Chintapalli viewpoints.', map_query: 'Lambasingi, Andhra Pradesh' }
        ]
      },
      {
        day_number: 4,
        title: 'Lambasingi Mist Sunrise, Yarada Bay & Vizag Departure',
        overnight_location: 'Tour concludes in Visakhapatnam',
        day_summary: 'Wake pre-dawn for Thajangi Reservoir mist clouds before descending via Narsipatnam straight to sheltered Yarada Beach cove prior to departure.',
        distance_km_estimate: 125,
        drive_time_estimate: '~3.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'lambasingi-kothapalli-eastern-ghats', stop_name: 'Thajangi Dawn Cloud Overlook', stop_category: 'hill_stations', arrival_note: '06:00 AM', duration_note: '1.5 hrs', activity_summary: 'Watch thick valley fog lift beneath winter sunbeams.', map_query: 'Thajangi Reservoir, Lambasingi, Andhra Pradesh' },
          { stop_order: 2, destination_slug: 'yarada-bheemili-coast-visakhapatnam', stop_name: 'Yarada Golden Bay Cliff Cove', stop_category: 'beaches_coastal', arrival_note: '01:30 PM — Gates close ~06:30 PM', duration_note: '2 hrs', activity_summary: 'Relax beside palm-ringed headland sands south of Vizag port.', map_query: 'Yarada Beach, Visakhapatnam, Andhra Pradesh' }
        ]
      }
    ],
    sources: [
      { title: 'APTDC Visakhapatnam–Araku–Lambasingi Circuit', organization: 'Andhra Pradesh Tourism (APTDC)', url: 'https://tourism.ap.gov.in/', source_type: 'official_tourism', verified_at: '2026-12-03', notes: 'Monday INS Kursura off & winter fog ghat notes incorporated.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-03',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 1
  },
  {
    id: 'ap-itn-godavari-papikondalu-konaseema',
    slug: 'rajahmundry-papikondalu-maredumilli-coringa-konaseema',
    title: 'Godavari Gorge (Papikondalu), Maredumilli, Coringa & Konaseema',
    subtitle: 'East Godavari expedition weaving bamboo rainforest streams, full-day river canyon launches, tidal mangroves & coconut-lined Konaseema delta canals',
    theme: 'River Gorges, Mangroves & Deltas',
    difficulty: 'Easy',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Rajahmundry (RJA Airport / RJY Station)',
    ending_point: 'Rajahmundry / Kakinada',
    total_distance_km_estimate: 390,
    total_duration_estimate: '4 Days · Oct–Mar Best River & Forest Window',
    best_season: 'October to March (Papikondalu boats suspend Jul–Sep monsoon)',
    ideal_for: ['Nature & Forest Lovers', 'Families', 'River Cruise Travelers'],
    primary_destination_slug: 'papikondalu-godavari-gorge',
    districts_covered: ['Alluri Sitharama Raju', 'Kakinada', 'Dr. B.R. Ambedkar Konaseema'],
    overview: 'Anchors cleanly in Rajahmundry for a full-day Godavari river cruise into Papikondalu, heads northeast into Maredumilli’s Vana Vihari bamboo rainforest & falls, curves east along NH-16 past hilltop Annavaram to Coringa’s boardwalk mangroves, and finishes amid Konaseema coconut lagoons at Dindi.',
    highlights: [
      'Authorized APTDC Godavari river cruise framing steep Papikondalu walls',
      'Jalatarangini & Amruthadhara rainforest waterfalls in Maredumilli',
      '2.5 km mangrove boardwalk inside Coringa Sanctuary (Closed Tuesdays)',
      'Annavaram Ratnagiri chariot shrine & Konaseema Dindi coconut lagoons'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Rajahmundry', to_label: 'Gandipochamma → Papikondalu Cruise', distance_km_estimate: 42, duration_estimate: 'Full-day launch (~07 AM–08 PM)', road_highway: 'Devipatnam River Corridor & Godavari Waterway', route_notes: 'Original Govt Photo ID mandatory; carry cash where mobile signal drops.' },
      { segment_order: 2, from_label: 'Rajahmundry', to_label: 'Maredumilli Forest', distance_km_estimate: 86, duration_estimate: '~2 hrs 30 min', road_highway: 'Gokavaram–Rampachodavaram Hill Road', route_notes: 'Enter hills well ahead of dusk; weak network past Rampachodavaram.' },
      { segment_order: 3, from_label: 'Maredumilli / Rajahmundry', to_label: 'Annavaram & Coringa (Kakinada)', distance_km_estimate: 145, duration_estimate: '~3 hrs 30 min', road_highway: 'Jaggampeta–Annavaram–NH-16/NH-216 Kakinada', route_notes: 'Remember Coringa Wildlife Sanctuary closes weekly on Tuesdays.' },
      { segment_order: 4, from_label: 'Coringa', to_label: 'Konaseema (Amalapuram / Dindi)', distance_km_estimate: 95, duration_estimate: '~2 hrs 30 min', road_highway: 'Yanam Bridge–Amalapuram–Dindi Delta Road', route_notes: 'Lush canal-bridge drive past emerald coconut groves.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Papikondalu Full-Day Godavari Canyon Cruise',
        overnight_location: 'Rajahmundry',
        day_summary: 'Board the 07:00 AM APTDC bus-and-boat dispatch via Gandipochamma Temple to sail past Polavaram into narrowing Papikondalu gorge & Perantapalli Ashram.',
        distance_km_estimate: 85,
        drive_time_estimate: '~12 hrs road + river voyage',
        stops: [
          { stop_order: 1, destination_slug: 'papikondalu-godavari-gorge', stop_name: 'Papikondalu Godavari Launch Cruise', stop_category: 'waterfalls_rivers', arrival_note: '07:00 AM Rajahmundry Pickup — Closed Monsoon', duration_note: 'Full Day', activity_summary: 'Scenic Eastern Ghats canyon river cruise with original Govt Photo ID.', map_query: 'Gandipochamma Temple Papikondalu Jetty, Andhra Pradesh' }
        ]
      },
      {
        day_number: 2,
        title: 'Maredumilli Rainforest Waterfalls & Bamboo Groves',
        overnight_location: 'Maredumilli (Vana Vihari) or Rajahmundry',
        day_summary: 'Drive north past Rampachodavaram into deep teak-and-bamboo woods to walk Jalatarangini and Amruthadhara forest waterfall pools.',
        distance_km_estimate: 92,
        drive_time_estimate: '~2.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'maredumilli-eco-forest-waterfalls', stop_name: 'Maredumilli Jalatarangini & Amruthadhara Falls', stop_category: 'waterfalls_rivers', arrival_note: '09:30 AM — Exit trails before 05:00 PM', duration_note: '4.5 hrs', activity_summary: 'Community-protected forest waterfalls & eco-cottage trails.', map_query: 'Maredumilli Waterfalls, Andhra Pradesh' }
        ]
      },
      {
        day_number: 3,
        title: 'Annavaram Hilltop Chariot Shrine & Coringa Mangroves',
        overnight_location: 'Kakinada or Amalapuram',
        day_summary: 'Offer morning prayers atop Annavaram Ratnagiri Hill before continuing south to walk elevated wooden boardwalks over Coringa’s mangrove estuary (Closed Tuesdays).',
        distance_km_estimate: 145,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'annavaram-satyanarayana-temple', stop_name: 'Annavaram Ratnagiri Satyanarayana Temple', stop_category: 'temples_pilgrimage', arrival_note: '08:30 AM', duration_note: '2 hrs', activity_summary: 'Stone chariot shrine overlooking Pampa river valley.', map_query: 'Annavaram Temple, Andhra Pradesh' },
          { stop_order: 2, destination_slug: 'coringa-mangrove-wildlife-sanctuary', stop_name: 'Coringa Wildlife Sanctuary Boardwalk', stop_category: 'wildlife_nature', arrival_note: '02:00 PM — Closed Tuesdays', duration_note: '2.5 hrs', activity_summary: 'Spot kingfishers, crabs & mangrove root forests from wooden trail.', map_query: 'Coringa Wildlife Sanctuary, Kakinada, Andhra Pradesh' }
        ]
      },
      {
        day_number: 4,
        title: 'Konaseema Emerald Canals, Dindi Backwaters & Return',
        overnight_location: 'Tour concludes in Rajahmundry',
        day_summary: 'Cross Yanam Godavari bridge through Konaseema’s swaying coconut alleys to cruise calm Dindi lagoons before returning north along Ravulapalem to Rajahmundry.',
        distance_km_estimate: 155,
        drive_time_estimate: '~4 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'konaseema-godavari-delta', stop_name: 'Dindi Lagoons & Konaseema Palm Canals', stop_category: 'waterfalls_rivers', arrival_note: '09:30 AM', duration_note: '3 hrs', activity_summary: 'Serene Vasishta Godavari boating & palm-lined canal views.', map_query: 'Dindi Resorts, Konaseema, Andhra Pradesh' }
        ]
      }
    ],
    sources: [
      { title: 'APTDC East Godavari & Konaseema Corridor', organization: 'Andhra Pradesh Tourism', url: 'https://tourism.ap.gov.in/', source_type: 'official_tourism', verified_at: '2026-12-03', notes: 'Papikondalu monsoon rules, Coringa Tuesday off & Maredumilli exit window modeled.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-03',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 2
  },
  {
    id: 'ap-itn-krishna-amaravati-kolleru-palnadu',
    slug: 'vijayawada-kondapalli-undavalli-amaravati-ethipothala-loop',
    title: 'Krishna Heritage Arc: Kondapalli, Undavalli, Amaravati & Ethipothala',
    subtitle: 'Central Andhra loop linking Ramsar Kolleru pelicans, Indrakeeladri & Kondapalli Fort, rock-cut Undavalli, Buddhist Amaravati & Bapatla golden sands',
    theme: 'Buddhist Heritage, Wetlands & Waterfalls',
    difficulty: 'Easy',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Vijayawada (VGA Airport / BZA Junction)',
    ending_point: 'Vijayawada',
    total_distance_km_estimate: 495,
    total_duration_estimate: '4 Days · Sat–Thu Ideal (Amaravati ASI Museum Closed Fridays)',
    best_season: 'November to February',
    ideal_for: ['Archaeology & Buddhist Explorers', 'Birdwatchers', 'Families'],
    primary_destination_slug: 'undavalli-rock-cut-caves',
    districts_covered: ['Eluru', 'NTR', 'Guntur', 'Palnadu', 'Bapatla'],
    overview: 'Circles out cleanly from Vijayawada hub: beginning east at Kolleru Atapaka Pelican Sanctuary before looping up Kondapalli Fort & Kanaka Durga Indrakeeladri, stepping across Prakasam Barrage to Undavalli & Amaravati Buddhist Maha Stupa, touring dramatic Ethipothala Falls beside Nagarjuna Sagar, and gliding coastward via Suryalanka Beach.',
    highlights: [
      'Spot-billed pelicans & winter migratory birds at Ramsar Kolleru Atapaka Sanctuary',
      'GI Kondapalli wooden toy colony & Reddy-era Kondapalli Fort ridge',
      'Four-storey Vishnukundina Undavalli Caves & 2,000-yr Buddhist Amaravati Stupa',
      '70-ft crocodile-lagoon Ethipothala cascade & peaceful Suryalanka Beach sunrise'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Vijayawada', to_label: 'Atapaka Kolleru & Back via Eluru', distance_km_estimate: 130, duration_estimate: '~3 hrs', road_highway: 'NH-16 & Kaikaluru State Link', route_notes: 'Dawn 07:00 AM birdwatching maximizes pelican activity.' },
      { segment_order: 2, from_label: 'Vijayawada', to_label: 'Kondapalli, Undavalli & Amaravati', distance_km_estimate: 92, duration_estimate: '~2 hrs 30 min', road_highway: 'NH-65 Ibrahimpatnam & Amaravati Riverbank Road', route_notes: 'Check Friday weekly off if planning Amaravati ASI Museum entry.' },
      { segment_order: 3, from_label: 'Amaravati / Guntur', to_label: 'Ethipothala Waterfalls', distance_km_estimate: 155, duration_estimate: '~3 hrs 30 min', road_highway: 'Narasaraopet–Piduguralla–Macherla NH-167A', route_notes: 'Stay for dusk illuminated cascade before driving or resting at Sagar.' },
      { segment_order: 4, from_label: 'Sagar / Guntur', to_label: 'Suryalanka Beach & Back to Vijayawada', distance_km_estimate: 215, duration_estimate: '~4 hrs 30 min', road_highway: 'Guntur–Ponnur–Bapatla–Tenali–Vijayawada', route_notes: 'Smooth coastal plains return to VGA Airport / BZA Station.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Kolleru Atapaka Pelicans, Kondapalli Fort & Kanaka Durga',
        overnight_location: 'Vijayawada',
        day_summary: 'Greet dawn flocks at Atapaka Kolleru Wetland, visit Kondapalli Toy Village & hillside fortress mid-afternoon, and admire sunset lights over Kanaka Durga & Prakasam Barrage.',
        distance_km_estimate: 165,
        drive_time_estimate: '~4 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'kolleru-lake-bird-sanctuary', stop_name: 'Kolleru Lake (Atapaka Bird Sanctuary)', stop_category: 'wildlife_nature', arrival_note: '07:00 AM', duration_note: '2 hrs', activity_summary: 'Observe winter pelicans and painted storks across reed marshes.', map_query: 'Atapaka Bird Sanctuary Kolleru, Andhra Pradesh' },
          { stop_order: 2, destination_slug: 'kondapalli-fort-vijayawada', stop_name: 'Kondapalli Hill Fort & Artisan Toys', stop_category: 'heritage_forts', arrival_note: '02:00 PM', duration_note: '2.5 hrs', activity_summary: 'Walk hilltop arches & wooden toy workshops.', map_query: 'Kondapalli Fort, Andhra Pradesh' },
          { stop_order: 3, destination_slug: 'kanaka-durga-prakasam-vijayawada', stop_name: 'Kanaka Durga Shrine & Prakasam Barrage', stop_category: 'temples_pilgrimage', arrival_note: '06:00 PM', duration_note: '2 hrs', activity_summary: 'Evening river-view darshan & barrage promenade.', map_query: 'Kanaka Durga Temple, Vijayawada, Andhra Pradesh' }
        ]
      },
      {
        day_number: 2,
        title: 'Undavalli Monolithic Caves & Buddhist Amaravati',
        overnight_location: 'Guntur or Macherla',
        day_summary: 'Cross Prakasam Barrage right at 09:00 AM for sunlit Undavalli Caves, then continue along the Krishna bank to Dhanyakataka’s Amaravati Maha Stupa & Amareswara temple.',
        distance_km_estimate: 95,
        drive_time_estimate: '~2.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'undavalli-rock-cut-caves', stop_name: 'Undavalli Four-Storey Caves', stop_category: 'heritage_forts', arrival_note: '09:00 AM', duration_note: '1.5 hrs', activity_summary: 'Explore carved sandstone tiers and reclining Vishnu monolith.', map_query: 'Undavalli Caves, Guntur, Andhra Pradesh' },
          { stop_order: 2, destination_slug: 'amaravati-maha-stupa-palnadu', stop_name: 'Amaravati Stupa, Museum & Amareswara', stop_category: 'heritage_forts', arrival_note: '11:30 AM — ASI Museum Closed Fridays', duration_note: '3 hrs', activity_summary: 'Satavahana bas-relief museum & Dhyana Buddha riverbank park.', map_query: 'Amaravati Buddhist Stupa, Andhra Pradesh' }
        ]
      },
      {
        day_number: 3,
        title: 'Palnadu Drive to Ethipothala Cascades',
        overnight_location: 'Nagarjuna Sagar / Macherla or Guntur',
        day_summary: 'Travel west through Palnadu cotton country to watch Chandravanka river pour down Ethipothala gorge cliffs and see adjacent dusk floodlights.',
        distance_km_estimate: 155,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'ethipothala-waterfalls-nagarjunasagar', stop_name: 'Ethipothala Waterfalls Gorge', stop_category: 'waterfalls_rivers', arrival_note: '04:00 PM', duration_note: '2.5 hrs', activity_summary: 'Daylight gorge views transitioning to evening cascade lights.', map_query: 'Ethipothala Waterfalls, Andhra Pradesh' }
        ]
      },
      {
        day_number: 4,
        title: 'Suryalanka Bay of Bengal Beach & Vijayawada Return',
        overnight_location: 'Tour concludes in Vijayawada',
        day_summary: 'Spend a relaxed coastal morning walking Suryalanka’s sandy shoreline before driving smoothly back to Vijayawada Airport/Junction.',
        distance_km_estimate: 215,
        drive_time_estimate: '~4.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'suryalanka-beach-bapatla', stop_name: 'Suryalanka Golden Bay Shore', stop_category: 'beaches_coastal', arrival_note: '10:30 AM', duration_note: '2.5 hrs', activity_summary: 'Unwind beside Bapatla’s clean Bay of Bengal shoreline.', map_query: 'Suryalanka Beach, Bapatla, Andhra Pradesh' }
        ]
      }
    ],
    sources: [
      { title: 'ASI Central Andhra Heritage & Wetland Notes', organization: 'ASI / APTDC', url: 'https://tourism.ap.gov.in/', source_type: 'official_tourism', verified_at: '2026-12-03', notes: 'Amaravati Museum Friday off & crocodile pool caution noted.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-03',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: false,
    display_order: 3
  },
  {
    id: 'ap-itn-rayalaseema-canyons-srisailam-lepakshi',
    slug: 'srisailam-ahobilam-belum-gandikota-lepakshi-trail',
    title: 'Nallamala & Rayalaseema: Srisailam, Belum, Gandikota & Lepakshi',
    subtitle: 'Open-jaw Deccan canyon & karst odyssey spanning Nallamala tiger forests, Nava Narasimha valleys, 3.2 km Belum caverns & Penna’s Grand Canyon',
    theme: 'Canyons, Karst Caves & Temple Trail',
    difficulty: 'Moderate',
    duration_days: 5,
    duration_nights: 4,
    starting_point: 'Hyderabad (HYD Airport) or Kurnool (KJB)',
    ending_point: 'Bengaluru (BLR Airport) via Lepakshi',
    total_distance_km_estimate: 685,
    total_duration_estimate: '5 Days · North-to-South Nallamala & Rayalaseema Spine',
    best_season: 'October to February',
    ideal_for: ['Roadtrippers', 'Geology & Heritage Buffs', 'Adventure Pilgrims'],
    primary_destination_slug: 'gandikota-canyon-fort-kadapa',
    districts_covered: ['Nandyal', 'YSR Kadapa', 'Sri Sathya Sai'],
    overview: 'A clean unidirectional north-to-south Rayalaseema spine with zero backtracking: cross Amrabad–Nallamala hills to Srisailam before 9 PM gate curfew, descend south along Ahobilam’s forested Narasimha canyon, explore subterranean Belum Caves, catch crimson canyon light at Gandikota Gorge, and finish at Vijayanagara masterpiece Lepakshi right beside NH-44 into Bengaluru.',
    highlights: [
      'Srisailam Mallikarjuna Jyotirlinga & Krishna Gorge inside Nallamala Tiger Reserve',
      'Forest hikes between Jwala, Karanja & Upper Ahobilam Nava Narasimha shrines',
      '1.5 km illuminated underground walks inside Belum Karst Caves',
      'Penna River cliff sunrise at Gandikota & Lepakshi Hanging Pillar murals'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Hyderabad / Kurnool', to_label: 'Srisailam via Dornala/Mannanur', distance_km_estimate: 215, duration_estimate: '~5 hrs', road_highway: 'NH-765 Nallamala Tiger Corridor', route_notes: 'Checkposts strictly lock 09:00 PM–06:00 AM — enter gate before 07:30 PM.' },
      { segment_order: 2, from_label: 'Srisailam', to_label: 'Ahobilam via Atmakur–Nandyal', distance_km_estimate: 205, duration_estimate: '~5 hrs', road_highway: 'Dornala–Atmakur–Nandyal–Allagadda NH-40', route_notes: 'Clean downhill Nallamala exit before turning back into Southern Nallamala.' },
      { segment_order: 3, from_label: 'Ahobilam', to_label: 'Belum Caves & Gandikota', distance_km_estimate: 145, duration_estimate: '~3 hrs 30 min', road_highway: 'Kolimigundla–Jammalamadugu Road', route_notes: 'Pairs seamlessly within 62 km across clean Erramala plains.' },
      { segment_order: 4, from_label: 'Gandikota', to_label: 'Lepakshi → Bengaluru Airport', distance_km_estimate: 245, duration_estimate: '~5 hrs', road_highway: 'Kadiri–Bagepalli–NH-44 Express', route_notes: 'Direct expressway finale into BLR Airport.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Cross Nallamala Forest (Pre-Curfew) to Srisailam Shrine',
        overnight_location: 'Srisailam',
        day_summary: 'Cross forest checkposts well ahead of 09:00 PM curfew, catch evening dam vistas, and offer prayers at Bhramaramba Mallikarjuna Temple.',
        distance_km_estimate: 215,
        drive_time_estimate: '~5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'srisailam-mallikarjuna-nallamala', stop_name: 'Srisailam Jyotirlinga & Krishna Gorge', stop_category: 'temples_pilgrimage', arrival_note: '04:00 PM — Forest Gate Curfew 9 PM', duration_note: '3 hrs', activity_summary: 'Follow traditional Sparsha dress code for sanctum rituals.', map_query: 'Srisailam Mallikarjuna Temple, Andhra Pradesh' }
        ]
      },
      {
        day_number: 2,
        title: 'Srisailam Dawn Pathala Ganga to Ahobilam Valley',
        overnight_location: 'Lower Ahobilam',
        day_summary: 'Ride Pathala Ganga cableway after sunrise before cruising south around Nandyal plains into serene Nava Narasimha valley at Ahobilam.',
        distance_km_estimate: 205,
        drive_time_estimate: '~5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'ahobilam-nava-narasimha-nallamala', stop_name: 'Lower & Upper Ahobilam Shrines', stop_category: 'temples_pilgrimage', arrival_note: '03:30 PM', duration_note: '2.5 hrs', activity_summary: 'Explore Lower Prahlada Varada & foothill gorge temples.', map_query: 'Ahobilam Temple, Nandyal, Andhra Pradesh' }
        ]
      },
      {
        day_number: 3,
        title: 'Ahobilam Stream Shrines, Belum Caves & Gandikota Sunset',
        overnight_location: 'Gandikota',
        day_summary: 'Take a morning forest trail at Upper Ahobilam, descend underground into cool illuminated Belum Caves around midday, and reach Gandikota Fort before golden hour.',
        distance_km_estimate: 145,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'belum-caves-nandyal', stop_name: 'Belum Underground Limestone Caves', stop_category: 'wildlife_nature', arrival_note: '12:30 PM — Open till 5 PM', duration_note: '2 hrs', activity_summary: 'Tour Saptasvarala chamber & underground Patalaganga stream.', map_query: 'Belum Caves, Nandyal, Andhra Pradesh' },
          { stop_order: 2, destination_slug: 'gandikota-canyon-fort-kadapa', stop_name: 'Gandikota Fort & Penna Gorge Sunset', stop_category: 'heritage_forts', arrival_note: '05:00 PM', duration_note: 'Evening', activity_summary: 'View golden Penna canyon ramparts (stay back from sheer cliffs).', map_query: 'Gandikota Fort, YSR Kadapa, Andhra Pradesh' }
        ]
      },
      {
        day_number: 4,
        title: 'Gandikota Gorge Dawn, Fort Ruins & Approach Lepakshi',
        overnight_location: 'Lepakshi or Penukonda NH-44',
        day_summary: 'Watch dawn floodlight crimson quartzite walls over Penna river, tour Madhavaraya temple & granaries, and drive southwest toward Anantapur–Lepakshi.',
        distance_km_estimate: 175,
        drive_time_estimate: '~4 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'gandikota-canyon-fort-kadapa', stop_name: 'Gandikota Canyon Sunrise Walk', stop_category: 'heritage_forts', arrival_note: '06:00 AM', duration_note: '2.5 hrs', activity_summary: 'Explore fort temples, Masjid & ancient stone cisterns in crisp light.', map_query: 'Gandikota Gorge Viewpoint, Andhra Pradesh' }
        ]
      },
      {
        day_number: 5,
        title: 'Lepakshi Hanging Pillar Murals & Bengaluru Finale',
        overnight_location: 'Tour concludes at Bengaluru (BLR Airport)',
        day_summary: 'Beat noon heat at Lepakshi Veerabhadra Temple & colossal granite Nandi (zero flash inside fresco hall) before joining NH-44 straight to Kempegowda Airport.',
        distance_km_estimate: 115,
        drive_time_estimate: '~2 hrs to BLR Airport',
        stops: [
          { stop_order: 1, destination_slug: 'lepakshi-veerabhadra-temple', stop_name: 'Lepakshi Veerabhadra & Giant Nandi', stop_category: 'heritage_forts', arrival_note: '08:00 AM', duration_note: '2.5 hrs', activity_summary: 'Inspect Hanging Pillar, Ramayana murals & granite Nandi.', map_query: 'Veerabhadra Temple Lepakshi, Andhra Pradesh' }
        ]
      }
    ],
    sources: [
      { title: 'Nallamala Forest Curfew & ASI Lepakshi/Gandikota Notes', organization: 'AP Tourism / Srisailam Devasthanam', url: 'https://www.srisailamonline.com/', source_type: 'official_tourism', verified_at: '2026-12-03', notes: 'Night forest transit closure & Rayalaseema summer-avoidance advisory included.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-03',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 4
  },
  {
    id: 'ap-itn-tirupati-seshachalam-pulicat',
    slug: 'tirupati-tirumala-chandragiri-talakona-horsley-srikalahasti',
    title: 'Tirupati Seven Hills, Talakona Falls, Horsley Hills & Pulicat',
    subtitle: 'South Andhra pilgrimage, Seshachalam forest waterfalls, Chandragiri palace museum & coastal Pulicat flamingos along one compact loop',
    theme: 'Pilgrimage, Hill Stations & Flamingo Lagoons',
    difficulty: 'Easy to Moderate',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Tirupati (TIR Airport / TPTY Junction) or Chennai (MAA)',
    ending_point: 'Tirupati or Chennai',
    total_distance_km_estimate: 465,
    total_duration_estimate: '4 Days · Compact Seshachalam–Chittoor Loop',
    best_season: 'November to February (Flamingos + cool hills)',
    ideal_for: ['Pilgrims & Families', 'Weekend Nature Groups', 'Chennai/Bengaluru Travelers'],
    primary_destination_slug: 'tirumala-venkateswara-tirupati',
    districts_covered: ['Tirupati', 'Annamayya'],
    overview: 'Engineered cleanly around Tirupati airport/rail hub: pair official pre-booked Tirumala Srivari darshan & Seven Hills sights on Day 1 with breezy Horsley Hills via Chandragiri Palace & Talakona’s 270-ft forest falls across Days 2–3, finishing east via Srikalahasti Vayu Linga & Pulicat flamingo flats.',
    highlights: [
      'Pre-booked TTD Tirumala Darshan & natural Jurassic Silathoranam rock arch',
      'Raja Mahal Indo-Saracenic bronze museum inside Chandragiri Fort',
      'Andhra’s tallest 270-ft waterfall & forest canopy walk at Talakona',
      'Breezy 1,290 m Horsley Hills, Srikalahasti Kalamkari town & winter Pulicat flamingos'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Tirupati Base', to_label: 'Tirumala Ghat Ascent', distance_km_estimate: 24, duration_estimate: '~1 hr min cap', road_highway: 'Alipiri New Ghat / Old Descent Ghat', route_notes: 'Strict TTD traditional attire; 4-wheeler ghat closed 12 AM–03 AM.' },
      { segment_order: 2, from_label: 'Tirupati', to_label: 'Chandragiri, Talakona & Horsley Hills', distance_km_estimate: 148, duration_estimate: '~4 hrs', road_highway: 'Bakarapeta–Talakona–Pileru–Madanapalle Road', route_notes: 'Visit Talakona waterfalls first before climbing Horsley Hills late afternoon.' },
      { segment_order: 3, from_label: 'Horsley Hills', to_label: 'Srikalahasti via Pileru–Tirupati Bypass', distance_km_estimate: 155, duration_estimate: '~3 hrs 45 min', road_highway: 'NH-71 Tirupati–Naidupeta Corridor', route_notes: 'Fast four-lane bypass east past Renigunta Airport.' },
      { segment_order: 4, from_label: 'Srikalahasti', to_label: 'Pulicat Lake & Chennai/Tirupati', distance_km_estimate: 68, duration_estimate: '~1 hr 45 min', road_highway: 'NH-71 Naidupeta → NH-16 Sullurpeta', route_notes: 'Direct highway outlet toward Chennai or back west to Tirupati.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Tirumala Seven Hills Darshan & Silathoranam',
        overnight_location: 'Tirupati Foothills or Tirumala',
        day_summary: 'Ascend smoothly honoring TTD’s minimum 60-minute ascent rule and strict traditional dress code for pre-booked Venkateswara darshan & Silathoranam.',
        distance_km_estimate: 48,
        drive_time_estimate: '~2 hrs ghat up/down',
        stops: [
          { stop_order: 1, destination_slug: 'tirumala-venkateswara-tirupati', stop_name: 'Tirumala Sri Venkateswara & Silathoranam', stop_category: 'temples_pilgrimage', arrival_note: 'Per Pre-Booked TTD Slot', duration_note: '5 hrs', activity_summary: 'Mandatory official TTD portal pass + strict traditional dress.', map_query: 'Tirumala Temple, Tirupati, Andhra Pradesh' }
        ]
      },
      {
        day_number: 2,
        title: 'Chandragiri Fort Palace, Talakona Falls & Horsley Hills',
        overnight_location: 'Horsley Hills',
        day_summary: 'Tour Chandragiri’s Raja Mahal museum at 09:00 AM, hike the shaded 1.8 km forest path up to roaring Talakona Falls, and ascend cool Horsley Hills before dusk.',
        distance_km_estimate: 155,
        drive_time_estimate: '~4 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'chandragiri-fort-tirupati', stop_name: 'Chandragiri Fort & Raja Mahal Museum', stop_category: 'heritage_forts', arrival_note: '09:00 AM — Check Fri museum off', duration_note: '1.5 hrs', activity_summary: 'Inspect Vijayanagara court architecture & sculpture museum.', map_query: 'Chandragiri Fort, Tirupati, Andhra Pradesh' },
          { stop_order: 2, destination_slug: 'talakona-waterfall-sri-venkateswara', stop_name: 'Talakona 270-ft Forest Waterfall', stop_category: 'waterfalls_rivers', arrival_note: '11:30 AM — Exit trails before 5 PM', duration_note: '3 hrs', activity_summary: 'Walk Sri Venkateswara National Park canopy & plunge trail.', map_query: 'Talakona Waterfalls, Andhra Pradesh' },
          { stop_order: 3, destination_slug: 'horsley-hills-annamayya', stop_name: 'Horsley Hills Sunset Ridge', stop_category: 'hill_stations', arrival_note: '05:15 PM', duration_note: 'Evening', activity_summary: 'Cool eucalyptus ridge check-in above Madanapalle plains.', map_query: 'Horsley Hills, Annamayya, Andhra Pradesh' }
        ]
      },
      {
        day_number: 3,
        title: 'Wind Rocks Dawn & Srikalahasti Vayu Linga',
        overnight_location: 'Srikalahasti / Sullurpeta',
        day_summary: 'Stroll Gali Bandalu & Kalyani giant eucalyptus at Horsley sunrise, then drive east on NH-71 to worship at Srikalahasti Temple and browse Kalamkari craft lanes.',
        distance_km_estimate: 165,
        drive_time_estimate: '~4 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'horsley-hills-annamayya', stop_name: 'Gali Bandalu Wind Rocks Morning Walk', stop_category: 'hill_stations', arrival_note: '06:30 AM', duration_note: '1.5 hrs', activity_summary: 'Fresh highland views before descending hills.', map_query: 'Horsley Hills View Point, Andhra Pradesh' },
          { stop_order: 2, destination_slug: 'srikalahasti-shrine-tirupati', stop_name: 'Srikalahasti Vayu Linga & Kalamkari Street', stop_category: 'temples_pilgrimage', arrival_note: '03:00 PM', duration_note: '2.5 hrs', activity_summary: '100-pillar Krishnadevaraya hall & elemental Wind shrine.', map_query: 'Srikalahasti Temple, Andhra Pradesh' }
        ]
      },
      {
        day_number: 4,
        title: 'Pulicat Lake Flamingos & Nelapattu Dawn Watch',
        overnight_location: 'Tour concludes in Tirupati / Chennai',
        day_summary: 'Spend calm early morning hours watching winter pelicans at Nelapattu and pink greater flamingos across Pulicat brackish mudflats before NH-16 exit.',
        distance_km_estimate: 95,
        drive_time_estimate: '~2.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'pulicat-lake-bird-sanctuary', stop_name: 'Nelapattu & Pulicat Flamingo Flats', stop_category: 'wildlife_nature', arrival_note: '07:00 AM', duration_note: '3 hrs', activity_summary: 'Winter flamingo lagoon viewing (no unauthorized drones near SHAR).', map_query: 'Pulicat Lake Bird Sanctuary, Sullurpeta, Andhra Pradesh' }
        ]
      }
    ],
    sources: [
      { title: 'TTD Tirumala, Talakona VSS & Pulicat Official Guidance', organization: 'TTD / AP Tourism / Forest Dept.', url: 'https://www.tirumala.org/', source_type: 'official_tourism', verified_at: '2026-12-03', notes: 'Dress code, ghat speed/night checks, Talakona cutoff & Pulicat birding rules encoded.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-03',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 5
  },
  {
    id: 'ap-itn-grand-coastal-vizag-to-vijayawada',
    slug: 'visakhapatnam-araku-coringa-vijayawada-coastal-highway-open-jaw',
    title: 'Grand Andhra NH-16 Open-Jaw: Vizag, Araku, Godavari & Amaravati',
    subtitle: 'Week-long coastal-and-ghat open-jaw corridor connecting Uttarandhra hill tribes, Godavari mangroves & Krishna Buddhist ruins cleanly north-to-south',
    theme: 'Grand Coastal & Heritage Open-Jaw',
    difficulty: 'Easy',
    duration_days: 6,
    duration_nights: 5,
    starting_point: 'Visakhapatnam (VTZ Airport)',
    ending_point: 'Vijayawada (VGA Airport)',
    total_distance_km_estimate: 640,
    total_duration_estimate: '6 Days · Seamless North-to-South Open-Jaw',
    best_season: 'November to February',
    ideal_for: ['First-Time Andhra Travelers', 'Senior Travelers & Families', 'Heritage + Nature Buffs'],
    primary_destination_slug: 'rk-beach-ins-kursura-visakhapatnam',
    districts_covered: ['Visakhapatnam', 'Alluri Sitharama Raju', 'Kakinada', 'Dr. B.R. Ambedkar Konaseema', 'NTR', 'Guntur', 'Palnadu'],
    overview: 'Eliminates long backtracks via a sleek open-jaw flight/rail pairing from Visakhapatnam south to Vijayawada: uniting INS Kursura coast, Borra Caves & Araku hills with a south descent along NH-16/NH-216 through Annavaram, Coringa mangroves, Konaseema palm lagoons, Undavalli Caves & Amaravati Maha Stupa.',
    highlights: [
      'Vizag naval coastline + Araku coffee hills & Borra Caves karst descent',
      'Annavaram chariot shrine & Coringa elevated mangrove trail',
      'Relaxed overnight amid Konaseema coconut lagoons at Dindi',
      'Undavalli 4-storey caves, Kanaka Durga & Buddhist Amaravati before VGA departure'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Visakhapatnam', to_label: 'Borra Caves & Araku Valley', distance_km_estimate: 122, duration_estimate: '~3 hrs 30 min', road_highway: 'Ananthagiri Ghat / Vistadome Rail', route_notes: 'Optional one-way train ascent with car meet at Araku.' },
      { segment_order: 2, from_label: 'Araku / Vizag', to_label: 'Annavaram & Kakinada / Coringa', distance_km_estimate: 185, duration_estimate: '~4 hrs', road_highway: 'NH-16 Coastal Expressway South', route_notes: 'Smooth four-lane coastal transit.' },
      { segment_order: 3, from_label: 'Coringa', to_label: 'Konaseema (Dindi) → Vijayawada', distance_km_estimate: 225, duration_estimate: '~5 hrs', road_highway: 'NH-216 Delta Bridge → NH-16 Eluru–Vijayawada', route_notes: 'Connects coastal deltas directly into Vijayawada.' },
      { segment_order: 4, from_label: 'Vijayawada', to_label: 'Undavalli & Amaravati Loop', distance_km_estimate: 85, duration_estimate: '~2 hrs 30 min', road_highway: 'Prakasam Barrage–Tadepalli–Amaravati Road', route_notes: 'Zero rush airport exit to VGA.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Visakhapatnam Coastline, Kailasagiri & Submarine Walk',
        overnight_location: 'Visakhapatnam',
        day_summary: 'Tour Kailasagiri bay viewpoints, Rushikonda/Yarada shoreline & RK Beach INS Kursura Submarine Museum (Closed Mondays).',
        distance_km_estimate: 42,
        drive_time_estimate: '~1.5 hrs local',
        stops: [
          { stop_order: 1, destination_slug: 'kailasagiri-hill-park-visakhapatnam', stop_name: 'Kailasagiri Coastal Overlook', stop_category: 'family_sightseeing', arrival_note: '03:00 PM', duration_note: '1.5 hrs', activity_summary: 'Bay views before descending to Beach Road.', map_query: 'Kailasagiri, Visakhapatnam, Andhra Pradesh' },
          { stop_order: 2, destination_slug: 'rk-beach-ins-kursura-visakhapatnam', stop_name: 'INS Kursura Submarine & RK Beach', stop_category: 'museums_culture', arrival_note: '05:00 PM — Closed Mondays', duration_note: '2 hrs', activity_summary: 'Explore naval submarine compartments along Beach Road.', map_query: 'INS Kursura Submarine Museum, Visakhapatnam, Andhra Pradesh' }
        ]
      },
      {
        day_number: 2,
        title: 'Borra Caves Karst Caverns & Araku Coffee Hills',
        overnight_location: 'Araku Valley',
        day_summary: 'Ride Ananthagiri ghat curves (or morning Vistadome) past Borra limestone caves to Araku Tribal & Coffee Museums.',
        distance_km_estimate: 122,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'borra-caves-ananthagiri', stop_name: 'Borra Caves', stop_category: 'wildlife_nature', arrival_note: '10:30 AM', duration_note: '2 hrs', activity_summary: 'Limestone caverns under Ananthagiri slopes.', map_query: 'Borra Caves, Ananthagiri, Andhra Pradesh' },
          { stop_order: 2, destination_slug: 'araku-valley-coffee-eastern-ghats', stop_name: 'Araku Valley Museums & Gardens', stop_category: 'hill_stations', arrival_note: '02:30 PM', duration_note: '3 hrs', activity_summary: 'Coffee Museum tasting & tribal crafts.', map_query: 'Araku Valley, Andhra Pradesh' }
        ]
      },
      {
        day_number: 3,
        title: 'Descend NH-16 to Annavaram & Coringa Mangroves',
        overnight_location: 'Kakinada or Coringa Coast',
        day_summary: 'Exit Eastern Ghats south down NH-16 to stop at Ratnagiri Annavaram temple before exploring Coringa’s elevated mangrove boardwalk (Closed Tuesdays).',
        distance_km_estimate: 250,
        drive_time_estimate: '~5.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'annavaram-satyanarayana-temple', stop_name: 'Annavaram Hill Temple', stop_category: 'temples_pilgrimage', arrival_note: '01:00 PM', duration_note: '1.5 hrs', activity_summary: 'NH-16 hillside shrine & Pampa lookout.', map_query: 'Annavaram Temple, Andhra Pradesh' },
          { stop_order: 2, destination_slug: 'coringa-mangrove-wildlife-sanctuary', stop_name: 'Coringa Mangrove Sanctuary', stop_category: 'wildlife_nature', arrival_note: '03:30 PM — Closed Tuesdays', duration_note: '1.5 hrs', activity_summary: 'Woodland boardwalk over tidal estuary.', map_query: 'Coringa Wildlife Sanctuary, Kakinada, Andhra Pradesh' }
        ]
      },
      {
        day_number: 4,
        title: 'Konaseema Palm Delta & Dindi Backwaters',
        overnight_location: 'Dindi (Konaseema)',
        day_summary: 'Drift through lush delta coconut groves to relax beside Vasishta Godavari river cruises at Dindi.',
        distance_km_estimate: 95,
        drive_time_estimate: '~2.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'konaseema-godavari-delta', stop_name: 'Dindi Backwaters & Konaseema Canals', stop_category: 'waterfalls_rivers', arrival_note: '12:00 PM', duration_note: 'Afternoon', activity_summary: 'Tranquil river boating & delta resort strolls.', map_query: 'Dindi Resorts, Konaseema, Andhra Pradesh' }
        ]
      },
      {
        day_number: 5,
        title: 'Delta Highway to Vijayawada & Kanaka Durga Evening',
        overnight_location: 'Vijayawada',
        day_summary: 'Travel west along NH-16 toward Vijayawada for Kondapalli wooden toy crafts and sunset across Prakasam Barrage & Indrakeeladri.',
        distance_km_estimate: 145,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'kanaka-durga-prakasam-vijayawada', stop_name: 'Kanaka Durga & Prakasam Barrage', stop_category: 'temples_pilgrimage', arrival_note: '05:00 PM', duration_note: '2 hrs', activity_summary: 'Sacred Krishna hill temple & lit barrage.', map_query: 'Kanaka Durga Temple, Vijayawada, Andhra Pradesh' }
        ]
      },
      {
        day_number: 6,
        title: 'Undavalli Monolithic Caves, Buddhist Amaravati & Departure',
        overnight_location: 'Tour concludes at Vijayawada Airport (VGA)',
        day_summary: 'Enjoy morning light across four-storey Undavalli Caves & Amaravati Maha Stupa (check Friday ASI Museum off) before afternoon flight from Gannavaram.',
        distance_km_estimate: 95,
        drive_time_estimate: '~2.5 hrs + airport',
        stops: [
          { stop_order: 1, destination_slug: 'undavalli-rock-cut-caves', stop_name: 'Undavalli Rock-Cut Caves', stop_category: 'heritage_forts', arrival_note: '09:00 AM', duration_note: '1.5 hrs', activity_summary: 'Vishnukundina sandstone levels & Vishnu relief.', map_query: 'Undavalli Caves, Guntur, Andhra Pradesh' },
          { stop_order: 2, destination_slug: 'amaravati-maha-stupa-palnadu', stop_name: 'Amaravati Maha Stupa', stop_category: 'heritage_forts', arrival_note: '11:15 AM — Museum Closed Fri', duration_note: '2 hrs', activity_summary: 'Ancient Buddhist Dhanyakataka monuments prior to VGA exit.', map_query: 'Amaravati Buddhist Stupa, Andhra Pradesh' }
        ]
      }
    ],
    sources: [
      { title: 'Grand Coastal Open-Jaw Route Synthesis', organization: 'Andhra Pradesh Tourism (APTDC)', url: 'https://tourism.ap.gov.in/', source_type: 'official_tourism', verified_at: '2026-12-03', notes: 'North-to-south open-jaw sequencing respecting INS Kursura Mon, Coringa Tue & Amaravati Fri closures.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-03',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 6
  }
];

function hydrateAndhraPradeshItinerary(itn) {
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

export const ANDHRA_PRADESH_ITINERARIES = RAW_ANDHRA_PRADESH_ITINERARIES.map(hydrateAndhraPradeshItinerary);

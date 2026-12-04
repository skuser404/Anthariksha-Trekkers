/**
 * Curated Original Maharashtra Itineraries.
 *
 * Route & Fact Integrity:
 * - Stops follow clean regional progression across Sahyadri Ghats, Konkan Coast,
 *   Deccan UNESCO Caves, and Vidarbha Wildlife Corridors without zig-zagging.
 * - Preserves existing `trekCatalog.js` treks cleanly with zero overwrites.
 * - Incorporates verified official caveats: Ajanta closed Mondays, Ellora &
 *   Elephanta weekly closures (Mon Elephanta / Tue Ellora), Tadoba Tue Core / Wed
 *   Buffer closures + strict mobile-phone ban, Raigad counter-only ropeway,
 *   Matheran Dasturi Naka vehicle ban, and Kaas seasonal bloom slot limits.
 * - Pricing is NEVER fabricated (`pricing_status: 'coming_soon'`, `booking_enabled: false`).
 */

import { buildOrderedGoogleMapsRouteUrl } from './tamilNaduItineraries.js';

const RAW_MAHARASHTRA_ITINERARIES = [
  {
    id: 'mh-itn-ajanta-ellora-lonar',
    slug: 'ajanta-ellora-daulatabad-lonar-deccan-heritage',
    title: 'Ajanta, Ellora, Daulatabad & Lonar Crater UNESCO Loop',
    subtitle: 'Marathwada & Buldhana expedition spanning twin rock-cut UNESCO shrines, Devagiri fortress & Earth’s basalt impact lake',
    theme: 'UNESCO Heritage & Geological Wonders',
    difficulty: 'Easy to Moderate',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Chhatrapati Sambhajinagar (IXU Airport / Railway Station)',
    ending_point: 'Chhatrapati Sambhajinagar',
    total_distance_km_estimate: 545,
    total_duration_estimate: '4 Days · Recommended Wed–Sun start to clear Mon/Tue ASI closures',
    best_season: 'October to March',
    ideal_for: ['Heritage Explorers', 'Families', 'Geology & Architecture Enthusiasts'],
    primary_destination_slug: 'ajanta-caves-sambhajinagar',
    districts_covered: ['Chhatrapati Sambhajinagar', 'Buldhana'],
    overview: 'Engineered cleanly from Chhatrapati Sambhajinagar hub to pair Ellora’s monumental Kailasa monolith and Daulatabad’s sheer moat fortress on Day 1, drive northeast along NH-753F to Ajanta’s muralled amphitheatre on Day 2, continue east to Lonar’s soda-alkaline basalt crater lake on Day 3, and return directly along the Samruddhi corridor.',
    highlights: [
      'Kailasa Temple (Cave 16) carved top-down from single basalt cliff at Ellora (ASI)',
      'Sheer vertical scarp, dark labyrinth & Chand Minar inside Daulatabad (Devagiri) Fort',
      '2nd BCE–6th CE Buddhist murals & chaitya halls inside Ajanta horseshoe gorge',
      '1.8 km-wide hypervelocity meteorite crater lake & Daitya Sudan Temple at Lonar'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Chhatrapati Sambhajinagar', to_label: 'Daulatabad & Ellora', distance_km_estimate: 32, duration_estimate: '~1 hr', road_highway: 'NH-52 Ellora Heritage Corridor', route_notes: 'Ellora closed Tuesdays; Daulatabad climbs ~750 steep stone steps.' },
      { segment_order: 2, from_label: 'Chhatrapati Sambhajinagar', to_label: 'Ajanta Caves (Fardapur)', distance_km_estimate: 102, duration_estimate: '~2 hrs 30 min', road_highway: 'NH-753F Sillod–Fardapur Road', route_notes: 'Ajanta closed Mondays; mandatory electric shuttle operates from T-Point Visitor Centre.' },
      { segment_order: 3, from_label: 'Ajanta (Fardapur)', to_label: 'Lonar Crater Lake', distance_km_estimate: 138, duration_estimate: '~3 hrs 15 min', road_highway: 'Buldhana–Mehkar–Lonar State Link', route_notes: 'Rural Deccan plains; reach crater rim viewpoint before 04:00 PM.' },
      { segment_order: 4, from_label: 'Lonar', to_label: 'Chhatrapati Sambhajinagar', distance_km_estimate: 145, duration_estimate: '~3 hrs', road_highway: 'Sindkhed Raja–Jalna–Sambhajinagar / Samruddhi', route_notes: 'Smooth return passing Sindkhed Raja heritage quarter.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Daulatabad Hill Citadel & Ellora Kailasa Caves',
        overnight_location: 'Chhatrapati Sambhajinagar',
        day_summary: 'Climb Daulatabad’s fortified rings in cool morning hours before exploring the Hindu, Buddhist, and Jain stone caves at Ellora (Closed Tuesdays).',
        distance_km_estimate: 68,
        drive_time_estimate: '~2 hrs local heritage circuit',
        stops: [
          { stop_order: 1, destination_slug: 'daulatabad-devagiri-fort', stop_name: 'Daulatabad (Devagiri) Fort & Chand Minar', stop_category: 'heritage_forts', arrival_note: '08:00 AM', duration_note: '2.5 hrs', activity_summary: 'Ascend rock-cut defense passages with daylight.', map_query: 'Daulatabad Fort, Chhatrapati Sambhajinagar, Maharashtra' },
          { stop_order: 2, destination_slug: 'ellora-kailasa-sambhajinagar', stop_name: 'Ellora Caves & Kailasa Monolith', stop_category: 'heritage_forts', arrival_note: '11:30 AM — Closed Tuesdays (ASI)', duration_note: '4 hrs', activity_summary: 'Tour Cave 16 Kailasa, Buddhist Vishvakarma hall & Jain Indra Sabha.', map_query: 'Ellora Caves, Chhatrapati Sambhajinagar, Maharashtra' }
        ]
      },
      {
        day_number: 2,
        title: 'Ajanta Horseshoe Gorge Buddhist Murals',
        overnight_location: 'Ajanta (Fardapur) or Sambhajinagar',
        day_summary: 'Drive north to Fardapur Visitor Centre, board the ASI green bus to the Waghora gorge, and study original Jataka frescoes (Closed Mondays).',
        distance_km_estimate: 105,
        drive_time_estimate: '~2.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'ajanta-caves-sambhajinagar', stop_name: 'Ajanta Caves UNESCO Amphitheatre', stop_category: 'heritage_forts', arrival_note: '09:00 AM — Closed Mondays (ASI)', duration_note: '4.5 hrs', activity_summary: 'Explore Caves 1, 2, 16, 17, 19 & 26 with non-flash lighting.', map_query: 'Ajanta Caves, Fardapur, Maharashtra' }
        ]
      },
      {
        day_number: 3,
        title: 'Lonar Hypervelocity Meteorite Crater Lake',
        overnight_location: 'Lonar (MTDC / Eco Stay)',
        day_summary: 'Drive southeast to Lonar town, visit the Hemadpanti Daitya Sudan Temple, and hike down the basaltic forest trail to the alkaline emerald lake shoreline.',
        distance_km_estimate: 138,
        drive_time_estimate: '~3.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'lonar-meteorite-crater-lake', stop_name: 'Lonar Crater Lake & Daitya Sudan Temple', stop_category: 'wildlife_nature', arrival_note: '01:00 PM', duration_note: '3.5 hrs', activity_summary: 'Walk crater rim and descending perennial Gomukh spring trail.', map_query: 'Lonar Lake, Buldhana, Maharashtra' }
        ]
      },
      {
        day_number: 4,
        title: 'Morning Crater Birdwatching & Sambhajinagar Departure',
        overnight_location: 'Tour concludes in Chhatrapati Sambhajinagar',
        day_summary: 'Spot peafowl and migratory waterfowl at dawn before driving back to Chhatrapati Sambhajinagar Airport / Railway Station.',
        distance_km_estimate: 145,
        drive_time_estimate: '~3 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'lonar-meteorite-crater-lake', stop_name: 'Lonar Crater Dawn Rim Walk', stop_category: 'wildlife_nature', arrival_note: '06:30 AM', duration_note: '1.5 hrs', activity_summary: 'Sunrise photography over basalt crater bowl before return highway drive.', map_query: 'Lonar Crater View Point, Maharashtra' }
        ]
      }
    ],
    sources: [
      { title: 'ASI Ticketed Monuments — Ajanta, Ellora & Daulatabad', organization: 'Archaeological Survey of India', url: 'https://asi.nic.in/', source_type: 'official_tourism', verified_at: '2026-12-03', notes: 'Monday Ajanta closure & Tuesday Ellora closure modeled in start-day guidance.' }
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
    id: 'mh-itn-mumbai-matheran-alibaug',
    slug: 'mumbai-elephanta-kanheri-matheran-alibaug-circuit',
    title: 'Mumbai Heritage, Elephanta, Matheran & Murud-Janjira Coast',
    subtitle: 'Arabian Sea harbour forts, basalt monastic caves & Asia’s peaceful vehicle-free red-earth hill town across Mumbai–Raigad',
    theme: 'Heritage, Island Forts & Hill Retreat',
    difficulty: 'Easy',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Mumbai (BOM Airport / CSMT)',
    ending_point: 'Mumbai',
    total_distance_km_estimate: 320,
    total_duration_estimate: '4 Days · Ferry + Suburban Rail/Car Combo',
    best_season: 'November to March',
    ideal_for: ['Families', 'First-Time Visitors', 'Weekend Explorers'],
    primary_destination_slug: 'gateway-of-india-colaba-mumbai',
    districts_covered: ['Mumbai City', 'Mumbai Suburban', 'Raigad'],
    overview: 'Pairs South Mumbai’s UNESCO Victorian-Gothic promenade and Elephanta Island ferry with Sanjay Gandhi National Park’s Kanheri rock-cut viharas, then heads east across Panvel to car-free Matheran ridge viewpoints before finishing south at Murud-Janjira’s unconquered sea fort.',
    highlights: [
      'Morning Gateway of India harbour ferry to Gharapuri Elephanta Caves (Closed Mondays)',
      'UNESCO Chhatrapati Shivaji Maharaj Terminus & Horniman Circle heritage walk',
      '109 Kanheri basalt caves inside lush Sanjay Gandhi National Park forest',
      'Car-free walking trails from Dasturi Naka across Matheran ridge & Janjira sailboat ride'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Gateway of India', to_label: 'Elephanta Island (Sea Ferry)', distance_km_estimate: 11, duration_estimate: '~1 hr ferry each way', road_highway: 'Mumbai Harbour Maritime Ferry', route_notes: 'Closed Mondays; last return ferries leave Gharapuri around 05:30 PM.' },
      { segment_order: 2, from_label: 'South Mumbai', to_label: 'Borivali SGNP (Kanheri)', distance_km_estimate: 38, duration_estimate: '~1 hr 30 min', road_highway: 'Western Express Highway / Coastal Road', route_notes: 'Closed Mondays; morning slot avoids traffic bottlenecks.' },
      { segment_order: 3, from_label: 'Mumbai', to_label: 'Matheran (Dasturi Naka)', distance_km_estimate: 85, duration_estimate: '~2 hrs 30 min', road_highway: 'Sion–Panvel Expressway & Karjat Neral Ghat', route_notes: 'All private motor vehicles park at Dasturi Naka (~2.5 km walk/shuttle into town).' },
      { segment_order: 4, from_label: 'Matheran / Panvel', to_label: 'Alibaug & Murud-Janjira', distance_km_estimate: 115, duration_estimate: '~3 hrs 30 min', road_highway: 'NH-66 / Pen–Alibaug–Revdanda Coastal Road', route_notes: 'Alternatively cut return drive via Mandwa Ro-Ro ferry to Mumbai Ferry Wharf.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Gateway Harbour Ferry, Elephanta Caves & CSMT Precinct',
        overnight_location: 'South Mumbai',
        day_summary: 'Board the 09:00 AM Gateway ferry to Elephanta Caves (Closed Mondays), return for afternoon heritage architecture walk around Oval Maidan & CSMT.',
        distance_km_estimate: 28,
        drive_time_estimate: '~2 hrs harbour + local',
        stops: [
          { stop_order: 1, destination_slug: 'gateway-of-india-colaba-mumbai', stop_name: 'Gateway of India Harbour Departure', stop_category: 'heritage_forts', arrival_note: '08:30 AM', duration_note: '1 hr + boarding', activity_summary: 'Catch first morning ferry ticket at Apollo Bunder jetty.', map_query: 'Gateway of India, Mumbai, Maharashtra' },
          { stop_order: 2, destination_slug: 'elephanta-caves-island-mumbai', stop_name: 'Elephanta Caves Trimurti Basalt Temple', stop_category: 'heritage_forts', arrival_note: '10:00 AM — Closed Mondays', duration_note: '3 hrs', activity_summary: 'Walk/toy-train pier & climb steps to Cave 1 Sadashiva relief.', map_query: 'Elephanta Caves, Gharapuri, Maharashtra' },
          { stop_order: 3, destination_slug: 'csmt-victorian-heritage-mumbai', stop_name: 'CSMT & Victorian Gothic Mile', stop_category: 'heritage_forts', arrival_note: '04:30 PM', duration_note: '2 hrs', activity_summary: 'Golden-hour facade tour along Flora Fountain, High Court & CSMT.', map_query: 'Chhatrapati Shivaji Maharaj Terminus, Mumbai, Maharashtra' }
        ]
      },
      {
        day_number: 2,
        title: 'Kanheri Caves Jungle Trail & Matheran Ascent',
        overnight_location: 'Matheran Heritage Hill Town',
        day_summary: 'Explore ancient Buddhist caves inside Borivali’s SGNP forest (Closed Mondays) before driving across Panvel to Dasturi Naka and walking into peaceful car-free Matheran.',
        distance_km_estimate: 118,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'kanheri-caves-sanjay-gandhi-national-park', stop_name: 'Kanheri Caves & SGNP Borivali', stop_category: 'wildlife_nature', arrival_note: '08:00 AM — Closed Mondays', duration_note: '2.5 hrs', activity_summary: 'Explore Great Chaitya Cave 3 & hilltop water cistern network.', map_query: 'Kanheri Caves, Mumbai, Maharashtra' },
          { stop_order: 2, destination_slug: 'matheran-vehicle-free-hill-station', stop_name: 'Matheran Sunset Walk (Echo Point / Charlotte Lake)', stop_category: 'hill_stations', arrival_note: '04:00 PM — Park at Dasturi Naka', duration_note: 'Evening', activity_summary: 'Check into heritage cottage along shaded laterite footpaths.', map_query: 'Dasturi Naka Parking, Matheran, Maharashtra' }
        ]
      },
      {
        day_number: 3,
        title: 'Matheran Morning Ridges to Alibaug & Murud-Janjira',
        overnight_location: 'Alibaug / Kashid Coast',
        day_summary: 'Catch sunrise from Panorama Point before descending Neral ghat toward coastal Alibaug & Rajapuri jetty for Murud-Janjira island sailboats.',
        distance_km_estimate: 120,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'matheran-vehicle-free-hill-station', stop_name: 'Panorama & Louisa Point Dawn Ridge', stop_category: 'hill_stations', arrival_note: '06:30 AM', duration_note: '2 hrs', activity_summary: 'Survey Prabal fort & Western Ghats plains before checkout.', map_query: 'Panorama Point, Matheran, Maharashtra' },
          { stop_order: 2, destination_slug: 'murud-janjira-alibaug-coastal-forts', stop_name: 'Murud-Janjira Sea Fort Sailboat Crossing', stop_category: 'heritage_forts', arrival_note: '02:00 PM', duration_note: '2.5 hrs', activity_summary: 'Sail across Rajapuri channel to admire Kalal Bangdi cannons & freshwater lake inside the sea fort.', map_query: 'Murud Janjira Fort Jetty, Raigad, Maharashtra' }
        ]
      },
      {
        day_number: 4,
        title: 'Alibaug Kulaba Low-Tide Walk & Mumbai Ferry Return',
        overnight_location: 'Tour concludes in Mumbai',
        day_summary: 'Walk out across low tide to Kolaba Fort (check tide table) and board the Mandwa Ro-Ro ferry or Pen–Panvel highway straight back to Mumbai.',
        distance_km_estimate: 95,
        drive_time_estimate: '~2.5 hrs via highway or 1 hr Ro-Ro',
        stops: [
          { stop_order: 1, destination_slug: 'murud-janjira-alibaug-coastal-forts', stop_name: 'Alibaug Beach & Kolaba Tide Walk', stop_category: 'beaches_coastal', arrival_note: '08:30 AM (check tide)', duration_note: '2 hrs', activity_summary: 'Relaxed Konkan coast morning before harbour transfer.', map_query: 'Alibaug Beach, Raigad, Maharashtra' }
        ]
      }
    ],
    sources: [
      { title: 'MTDC, ASI Mumbai & Matheran Municipal Guidance', organization: 'Maharashtra Tourism / ASI', url: 'https://maharashtratourism.gov.in/', source_type: 'official_tourism', verified_at: '2026-12-03', notes: 'Monday closure alignment for Elephanta & Kanheri and Dasturi Naka vehicle cap noted.' }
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
    id: 'mh-itn-sahyadri-monsoon-pune-lonavala',
    slug: 'pune-lonavala-lohagad-tamhini-bhimashankar-loop',
    title: 'Pune Sahyadri Forts, Karla Caves, Tamhini & Bhimashankar',
    subtitle: 'Maratha ridge citadels, ancient Buddhist chaitya halls, Devkund emerald pools & misty Giant Squirrel shola sanctuary',
    theme: 'Sahyadri Forts, Caves & Rainforests',
    difficulty: 'Moderate',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Pune (PNQ Airport / Junction)',
    ending_point: 'Pune',
    total_distance_km_estimate: 430,
    total_duration_estimate: '4 Days · Circular Pune Sahyadri Ring',
    best_season: 'August to February (Tamhini greenest Aug–Nov)',
    ideal_for: ['Fort Trekkers', 'Pilgrims & Heritage Buffs', 'Pune Weekend Groups'],
    primary_destination_slug: 'lohagad-fort-lonavala',
    districts_covered: ['Pune'],
    overview: 'Loops neatly west and north out of Pune: pairing Shaniwar Wada & Sinhagad cliff-top on Day 1, Mulshi–Tamhini waterfall trails on Day 2, Lonavala’s Karla Caves & Lohagad’s Vinchu Kata bastion on Day 3, and Bhimashankar Jyotirlinga cloud forest on Day 4.',
    highlights: [
      'Shaniwar Wada citadel, Raja Dinkar Kelkar Museum & panoramic Sinhagad Fort ridge',
      'Tamhini Ghat valleys & turquoise Devkund plunge-pool forest walk',
      '2nd-century BCE Great Chaitya at Karla Caves & Lohagad’s dramatic Vinchu Kata spur',
      'Bhimashankar Jyotirlinga temple beneath ancient evergreen Giant Squirrel forest'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Pune Core', to_label: 'Sinhagad Fort Top', distance_km_estimate: 35, duration_estimate: '~1 hr 15 min', road_highway: 'Sinhagad Ghat Road / Khadakwasla Dam', route_notes: 'Arrive early before weekend traffic congestion at Donaje gate.' },
      { segment_order: 2, from_label: 'Pune', to_label: 'Tamhini Ghat & Mulshi', distance_km_estimate: 72, duration_estimate: '~2 hrs', road_highway: 'Paud–Mulshi–Mangaon Sahyadri Highway', route_notes: 'Keep local Bhira guide mandatory for Devkund stream crossings.' },
      { segment_order: 3, from_label: 'Mulshi / Lonavala', to_label: 'Lohagad & Karla Caves', distance_km_estimate: 68, duration_estimate: '~2 hrs', road_highway: 'Old Mumbai–Pune NH-48 & Malavali Link', route_notes: 'Start Lohagad step ascent by 07:30 AM in monsoon mist.' },
      { segment_order: 4, from_label: 'Lonavala / Kamshet', to_label: 'Bhimashankar & Back to Pune', distance_km_estimate: 185, duration_estimate: '~5 hrs', road_highway: 'Talegaon–Chakan–Manchar–Bhimashankar Ghat', route_notes: 'Single-day pilgrimage + Nagphani edge walk returning via Rajgurunagar.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Pune Heritage Quarter & Sinhagad Sunset Bastion',
        overnight_location: 'Pune',
        day_summary: 'Tour Shaniwar Wada, Kelkar Museum’s Maratha collection & Aga Khan Palace before climbing Khadakwasla’s Sinhagad ridge for golden hour.',
        distance_km_estimate: 75,
        drive_time_estimate: '~2.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'pune-shaniwar-wada-palaces', stop_name: 'Shaniwar Wada & Aga Khan Palace, Pune', stop_category: 'museums_culture', arrival_note: '09:30 AM', duration_note: '3 hrs', activity_summary: 'Explore Maratha Peshwa legacy & Gandhi memorial grounds.', map_query: 'Shaniwar Wada, Pune, Maharashtra' },
          { stop_order: 2, destination_slug: 'sinhagad-fort-pune', stop_name: 'Sinhagad Fort & Kalyan Darwaja', stop_category: 'heritage_forts', arrival_note: '03:30 PM', duration_note: '2.5 hrs', activity_summary: 'Walk Tanaji Malusare memorial, Wind Point & rustic hilltop stalls.', map_query: 'Sinhagad Fort, Pune, Maharashtra' }
        ]
      },
      {
        day_number: 2,
        title: 'Tamhini Ghat Cascades & Bhira Forest Trail',
        overnight_location: 'Mulshi / Lonavala',
        day_summary: 'Drive through emerald Mulshi Lake valleys along Tamhini Ghat and complete a guided Devkund waterfall trail before ascending to Lonavala.',
        distance_km_estimate: 135,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'tamhini-ghat-devkund-mulshi', stop_name: 'Tamhini Ghat & Devkund Trail, Mulshi', stop_category: 'waterfalls_rivers', arrival_note: '07:30 AM — Hire local guide', duration_note: '4.5 hrs', activity_summary: 'Forest-stream hike along Kundalika headwaters (check Section 144 alerts in heavy floods).', map_query: 'Devkund Waterfall Parking Bhira, Maharashtra' }
        ]
      },
      {
        day_number: 3,
        title: 'Lohagad Fort Climb & Karla–Bhaja Rock-Cut Caves',
        overnight_location: 'Lonavala / Kamshet',
        day_summary: 'Climb Lohagad’s twin gates to Vinchu Kata scorpion spur in morning coolness, then study the monumental wooden-ribbed Teak Chaitya hall at Karla.',
        distance_km_estimate: 52,
        drive_time_estimate: '~1.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'lohagad-fort-lonavala', stop_name: 'Lohagad Fort & Vinchu Kata Spur', stop_category: 'trekking', arrival_note: '07:00 AM', duration_note: '3 hrs', activity_summary: 'Moderate stone-stair fort ascent overlooking Pavana reservoir.', map_query: 'Lohagadwadi Base, Lonavala, Maharashtra' },
          { stop_order: 2, destination_slug: 'lonavala-karla-bhaja-caves', stop_name: 'Karla & Bhaja Rock-Cut Buddhist Caves', stop_category: 'heritage_forts', arrival_note: '02:00 PM', duration_note: '3 hrs', activity_summary: 'Compare ancient Hinayana sculpture & 2,000-year teak ceiling ribs.', map_query: 'Karla Caves, Lonavala, Maharashtra' }
        ]
      },
      {
        day_number: 4,
        title: 'Bhimashankar Jyotirlinga & Shekru Cloud Forest',
        overnight_location: 'Tour concludes in Pune',
        day_summary: 'Ascend Bhimashankar plateau early for Jyotirlinga darshan, keep silent watch for Malabar Giant Squirrels along Gupt Bhimashankar trails, and return to Pune.',
        distance_km_estimate: 190,
        drive_time_estimate: '~5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'bhimashankar-jyotirlinga-wildlife', stop_name: 'Bhimashankar Jyotirlinga & Sanctuary', stop_category: 'temples_pilgrimage', arrival_note: '08:30 AM', duration_note: '3.5 hrs', activity_summary: 'Hemadpanti shrine darshan & misty shola ridge lookout.', map_query: 'Bhimashankar Temple, Pune, Maharashtra' }
        ]
      }
    ],
    sources: [
      { title: 'Pune District Tourism, ASI Karla & Bhimashankar Sanctuary Guidance', organization: 'Maharashtra Forest Dept. / ASI', url: 'https://asi.nic.in/', source_type: 'official_tourism', verified_at: '2026-12-03', notes: 'Monsoon flash-flood cautions on Tamhini/Devkund integrated.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-03',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 3
  },
  {
    id: 'mh-itn-satara-mahabaleshwar-raigad',
    slug: 'satara-kaas-panchgani-mahabaleshwar-raigad-circuit',
    title: 'Kaas Plateau, Panchgani, Mahabaleshwar & Raigad Citadel',
    subtitle: 'UNESCO laterite wildflower plateau, volcanic table-lands, Krishna strawberry hills & Chhatrapati Shivaji’s Swarajya capital',
    theme: 'Plateaus, Hill Stations & Royal Forts',
    difficulty: 'Easy to Moderate',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Pune (PNQ Airport / Satara Highway)',
    ending_point: 'Pune or Mumbai',
    total_distance_km_estimate: 465,
    total_duration_estimate: '4 Days · Satara-to-Raigad Ghat Circuit',
    best_season: 'September to February (Kaas wildflowers Sept–Oct)',
    ideal_for: ['Botany & Nature Lovers', 'Families', 'Maratha History Travelers'],
    primary_destination_slug: 'kaas-plateau-thoseghar-satara',
    districts_covered: ['Satara', 'Raigad'],
    overview: 'Follows NH-48 south to Satara’s Kaas Plateau & roaring Thoseghar cascades, climbs Pasarni Ghat onto Panchgani Table Land & Mahabaleshwar strawberry ridges, visits Pratapgad beside Fitzgerald Ghat, and culminates at Raigad Fort before descending toward Mumbai/Pune.',
    highlights: [
      'UNESCO Kaas Plateau seasonal carpet of endemic balsams & bladderworts + Thoseghar Falls',
      'Asia’s sweeping laterite mesa at Panchgani Table Land & Sydney Point',
      'Arthur’s Seat canyon cliffs, Venna Lake & Pratapgad Fort battlements',
      'Maha Darwaja trek or Raigad Ropeway up to Raj Sabha & Samadhi of Chhatrapati Shivaji'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Pune', to_label: 'Satara, Kaas & Thoseghar', distance_km_estimate: 145, duration_estimate: '~3 hrs 30 min', road_highway: 'NH-48 Khambatki Ghat & Kaas Ghat Road', route_notes: 'Pre-book Kaas online visitor slot (daily cap ~3,000) during Sept–Oct peak.' },
      { segment_order: 2, from_label: 'Satara / Kaas', to_label: 'Panchgani & Mahabaleshwar', distance_km_estimate: 68, duration_estimate: '~2 hrs', road_highway: 'Wai–Pasarni Ghat Highway', route_notes: 'Smooth drive across Krishna valley fruit orchards.' },
      { segment_order: 3, from_label: 'Mahabaleshwar', to_label: 'Pratapgad & Poladpur–Raigad', distance_km_estimate: 92, duration_estimate: '~3 hrs', road_highway: 'Ambenali (Fitzgerald) Ghat & Mahad Link', route_notes: 'Spectacular misty ravine descent from Mahabaleshwar toward Konkan.' },
      { segment_order: 4, from_label: 'Raigad Base (Pachad)', to_label: 'Mumbai / Pune Return', distance_km_estimate: 145, duration_estimate: '~3 hrs 30 min', road_highway: 'Tamhini Ghat (to Pune) or NH-66 (to Mumbai)', route_notes: 'Clean open exit north to Mumbai or east via Tamhini to Pune.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Kaas UNESCO Wildflower Plateau & Thoseghar Gorge',
        overnight_location: 'Satara or Panchgani',
        day_summary: 'Arrive Satara mid-morning for an online-slotted walk along Kaas Plateau trails before continuing west to Thoseghar waterfall platforms.',
        distance_km_estimate: 170,
        drive_time_estimate: '~4 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'kaas-plateau-thoseghar-satara', stop_name: 'Kaas Plateau & Thoseghar Waterfalls', stop_category: 'wildlife_nature', arrival_note: '10:30 AM — Pre-book Kas.ind.in in Sept–Oct', duration_note: '4.5 hrs', activity_summary: 'Explore regulated flower paths & cascading gorge viewpoints.', map_query: 'Kaas Plateau, Satara, Maharashtra' }
        ]
      },
      {
        day_number: 2,
        title: 'Panchgani Table Land & Mahabaleshwar Ridge Points',
        overnight_location: 'Mahabaleshwar',
        day_summary: 'Walk Panchgani’s volcanic plateau morning breeze before touring Mapro strawberry terraces, Old Mahabaleshwar shrines, and Arthur’s Seat canyon.',
        distance_km_estimate: 65,
        drive_time_estimate: '~2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'panchgani-table-land-satara', stop_name: 'Panchgani Table Land & Parsi Point', stop_category: 'hill_stations', arrival_note: '08:30 AM', duration_note: '2.5 hrs', activity_summary: 'Survey Dhom reservoir from basalt table-top.', map_query: 'Table Land, Panchgani, Maharashtra' },
          { stop_order: 2, destination_slug: 'mahabaleshwar-pratapgad-hills', stop_name: 'Arthur’s Seat & Venna Lake, Mahabaleshwar', stop_category: 'hill_stations', arrival_note: '01:30 PM', duration_note: '4 hrs', activity_summary: 'Visit Panchganga source temple & plateau canyon vistas.', map_query: 'Mahabaleshwar, Satara, Maharashtra' }
        ]
      },
      {
        day_number: 3,
        title: 'Pratapgad Fort Descent & Poladpur Konkan Foothills',
        overnight_location: 'Mahad / Pachad Foothills',
        day_summary: 'Tour mountain-spur Pratapgad Fort in clear morning air, descend thrilling Ambenali Ghat bends, and check into foothills beside Raigad.',
        distance_km_estimate: 88,
        drive_time_estimate: '~3 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'mahabaleshwar-pratapgad-hills', stop_name: 'Pratapgad Fort Ridge & Bhavani Shrine', stop_category: 'heritage_forts', arrival_note: '08:30 AM', duration_note: '2.5 hrs', activity_summary: 'Walk double ramparts commanding Jawali forest valleys.', map_query: 'Pratapgad Fort, Satara, Maharashtra' }
        ]
      },
      {
        day_number: 4,
        title: 'Raigad Capital Citadel Ascent & Evening Return',
        overnight_location: 'Tour concludes in Pune or Mumbai',
        day_summary: 'Arrive early at Pachad base for Maha Darwaja steps or counter-ticketed Raigad Ropeway (08:00 AM start) up to Takmak Tok, Raj Sabha, and Shivaji Maharaj Samadhi.',
        distance_km_estimate: 145,
        drive_time_estimate: '~3.5 hrs post-tour',
        stops: [
          { stop_order: 1, destination_slug: 'raigad-fort-capital', stop_name: 'Raigad Fort & Swarajya Royal Precinct', stop_category: 'heritage_forts', arrival_note: '08:00 AM — Counter tickets for Ropeway', duration_note: '4 hrs', activity_summary: 'Walk Raj Sabha throne ruins, Jagdishwar temple & historic market street.', map_query: 'Raigad Fort Ropeway Base, Pachad, Maharashtra' }
        ]
      }
    ],
    sources: [
      { title: 'Kaas Committee, Satara Tourism & Raigad Ropeway Schedules', organization: 'kas.ind.in / raigadropeway.com', url: 'https://www.kas.ind.in/', source_type: 'official_tourism', verified_at: '2026-12-03', notes: 'No online ropeway ticketing & Kaas Sept–Oct daily visitor cap verified.' }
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
    id: 'mh-itn-northern-sahyadri-treks-nashik',
    slug: 'malshej-harishchandragad-kalsubai-trimbakeshwar-trail',
    title: 'Malshej Ghat, Harishchandragad, Kalsubai & Trimbakeshwar',
    subtitle: 'Western Ghats’ tallest summit (1,646 m), sheer Konkan Kada amphitheatre & sacred Godavari Jyotirlinga pilgrimage',
    theme: 'High-Altitude Sahyadri Treks & Pilgrimage',
    difficulty: 'Challenging',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Mumbai / Kalyan or Pune',
    ending_point: 'Nashik (ISK Airport / Nashik Road) or Mumbai',
    total_distance_km_estimate: 385,
    total_duration_estimate: '4 Days · North Sahyadri Trekking Spine',
    best_season: 'November to February (post-monsoon blooms Sept–Oct)',
    ideal_for: ['Experienced Trekkers', 'Mountain Photographers', 'Pilgrims'],
    primary_destination_slug: 'kalsubai-peak-bhandardara-sahyadri',
    districts_covered: ['Thane', 'Ahilyanagar', 'Nashik'],
    overview: 'Follows the northern Sahyadri crest seamlessly north without backtracking: starting up NH-61 through Malshej Ghat to base-camp beside Harishchandragad (Khireshwar/Pachnai), tackling Konkan Kada before moving north past Arthur Lake Bhandardara to sunrise on Mount Kalsubai, and ending in Nashik’s Trimbakeshwar & Pandavleni.',
    highlights: [
      'Malshej Ghat cliff waterfalls & migratory flamingo reservoir overlooks',
      'Konkan Kada vertical amphitheatre cliff & ancient Kedareshwar cave on Harishchandragad',
      'Maharashtra’s highest peak summit on Mount Kalsubai (1,646 m) above Bhandardara dam',
      'Trimbakeshwar Jyotirlinga complex & 2,000-year Pandavleni viharas in Nashik'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Kalyan / Thane', to_label: 'Malshej Ghat & Khireshwar', distance_km_estimate: 115, duration_estimate: '~3 hrs 15 min', road_highway: 'NH-61 Kalyan–Murbad–Malshej Highway', route_notes: 'Caution for rockfalls during monsoon cloudbursts inside Malshej gorge.' },
      { segment_order: 2, from_label: 'Khireshwar / Rajur', to_label: 'Bhandardara & Bari Village (Kalsubai)', distance_km_estimate: 78, duration_estimate: '~2 hrs 30 min', road_highway: 'Kotul–Rajur–Bhandardara Highland Link', route_notes: 'Scenic rural mountain corridor bordering Kalsubai Harishchandragad Sanctuary.' },
      { segment_order: 3, from_label: 'Bari (Kalsubai)', to_label: 'Trimbakeshwar via Ghoti', distance_km_estimate: 76, duration_estimate: '~2 hrs', road_highway: 'Ghoti–Sinnar / Trimbak Ghat Road', route_notes: 'Clean descent out to NH-160 & Trimbakeshwar valley.' },
      { segment_order: 4, from_label: 'Trimbakeshwar', to_label: 'Pandavleni Caves & Nashik', distance_km_estimate: 32, duration_estimate: '~1 hr', road_highway: 'Trimbak Road & NH-160', route_notes: 'Direct urban exit to Nashik Road Rail / Ozar Airport or Samruddhi to Mumbai.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Malshej Ghat Gorge & Khireshwar / Pachnai Base',
        overnight_location: 'Khireshwar or Bhandardara Homestay',
        day_summary: 'Climb Malshej Ghat’s misty rock walls, admire Pimpalgaon Joga reservoir overlooks, and settle early at Harishchandragad base camp.',
        distance_km_estimate: 130,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'malshej-ghat-sahyadri', stop_name: 'Malshej Ghat Pass & Reservoir Overlook', stop_category: 'hill_stations', arrival_note: '10:30 AM', duration_note: '2 hrs', activity_summary: 'Pause at Konkan cliff overlooks & MTDC flamingo viewpoint.', map_query: 'Malshej Ghat View Point, Maharashtra' }
        ]
      },
      {
        day_number: 2,
        title: 'Harishchandragad Summit, Kedareshwar Cave & Konkan Kada',
        overnight_location: 'Bhandardara (Arthur Lake)',
        day_summary: 'Ascend via easier Pachnai route or Tolar Khind (with certified guide), explore the ice-cold Kedareshwar temple pond, peer out across Konkan Kada, and shift north to Bhandardara.',
        distance_km_estimate: 75,
        drive_time_estimate: '~2.5 hrs post-trek',
        stops: [
          { stop_order: 1, destination_slug: 'harishchandragad-konkan-kada', stop_name: 'Harishchandragad & Konkan Kada Cliff', stop_category: 'trekking', arrival_note: '06:30 AM Trailhead Start', duration_note: '6 hrs round trip', activity_summary: 'Trek Sahyadri ridge trails (Pachnai easier; Khireshwar steep).', map_query: 'Pachnai Harishchandragad Base, Maharashtra' }
        ]
      },
      {
        day_number: 3,
        title: 'Dawn Mount Kalsubai Summit (1,646 m) & Lake Recovery',
        overnight_location: 'Bhandardara or Nashik',
        day_summary: 'Begin pre-dawn iron-ladder ascent from Bari village up Maharashtra’s loftiest peak for panoramic Bhandardara reservoir & Alang-Madan-Kulang views.',
        distance_km_estimate: 48,
        drive_time_estimate: '~1.5 hrs local + rest',
        stops: [
          { stop_order: 1, destination_slug: 'kalsubai-peak-bhandardara-sahyadri', stop_name: 'Mount Kalsubai Summit Trail (Bari Village)', stop_category: 'trekking', arrival_note: '05:00 AM Sunrise Ascent', duration_note: '6 hrs', activity_summary: 'Summit shrine & 360-degree Sahyadri ridge vistas.', map_query: 'Bari Village Kalsubai Base, Maharashtra' }
        ]
      },
      {
        day_number: 4,
        title: 'Trimbakeshwar Jyotirlinga & Pandavleni Caves, Nashik',
        overnight_location: 'Tour concludes in Nashik',
        day_summary: 'Offer morning prayers at Trimbakeshwar beneath Brahmagiri cliff, then stop at Nashik’s hilltop Pandavleni Hinayana Buddhist caves before departure.',
        distance_km_estimate: 108,
        drive_time_estimate: '~3 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'trimbakeshwar-brahmagiri-nashik', stop_name: 'Trimbakeshwar Jyotirlinga Temple', stop_category: 'temples_pilgrimage', arrival_note: '07:30 AM — Dress code for Garbhagriha', duration_note: '2 hrs', activity_summary: 'Explore black-basalt Peshwa shrine & Kushavarta Kund.', map_query: 'Trimbakeshwar Temple, Nashik, Maharashtra' },
          { stop_order: 2, destination_slug: 'pandavleni-caves-nashik', stop_name: 'Pandavleni (Trirashmi) Caves, Nashik', stop_category: 'heritage_forts', arrival_note: '11:30 AM', duration_note: '2 hrs', activity_summary: 'Climb ~250 steps for Satavahana-era inscriptions & city valley views.', map_query: 'Pandavleni Caves, Nashik, Maharashtra' }
        ]
      }
    ],
    sources: [
      { title: 'Kalsubai Harishchandragad Sanctuary & Trimbakeshwar Trust', organization: 'Maharashtra Forest Dept. / trimbakeshwartrust.com', url: 'https://www.trimbakeshwartrust.com/', source_type: 'official_tourism', verified_at: '2026-12-03', notes: 'Trek safety guidelines and shrine dress-code rules reflected.' }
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
    id: 'mh-itn-konkan-kolhapur-sindhudurg',
    slug: 'kolhapur-panhala-ganpatipule-tarkarli-sindhudurg-coast',
    title: 'Kolhapur, Panhala Fort, Ganpatipule & Sindhudurg Konkan',
    subtitle: 'Heritage Maratha hill bastion, Mahalaxmi Shakti Peetha & palm-lined white beaches linking Ratnagiri to Tarkarli coral bays',
    theme: 'Konkan Coast, Sea Forts & Heritage',
    difficulty: 'Easy',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Kolhapur (KLH Airport / Station)',
    ending_point: 'Sindhudurg (Chipi) / Goa Mopa or Kolhapur',
    total_distance_km_estimate: 420,
    total_duration_estimate: '4 Days · Kolhapur-to-Malvan Ghat & Coast',
    best_season: 'November to March',
    ideal_for: ['Coastal Families', 'Heritage Lovers', 'Snorkeling & Boat Explorers'],
    primary_destination_slug: 'sindhudurg-fort-tarkarli-malvan',
    districts_covered: ['Kolhapur', 'Ratnagiri', 'Sindhudurg'],
    overview: 'Links western Maharashtra’s royal heritage capital in Kolhapur and hilltop Panhala directly across Amba Ghat onto the serene Arabian Sea coast at Ganpatipule, following scenic Konkan coastal ridges south to Chhatrapati Shivaji’s island citadel at Sindhudurg and Tarkarli Karli backwaters.',
    highlights: [
      'Mahalaxmi Ambabai Temple darshan, Rankala Lake & historic Panhala Fort',
      'Beachside Swayambhu Ganesh temple & red Konkan cliffs at Ganpatipule',
      'Sindhudurg Island Sea Fort boat trip showcasing Shivaji Maharaj’s lime-plaster handprints',
      'Tarkarli white sands, Devbagh sangam dolphin spotting & calm water sports (weather permitting)'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Kolhapur City', to_label: 'Panhala Fort & Amba Ghat', distance_km_estimate: 68, duration_estimate: '~2 hrs', road_highway: 'NH-166 Ratnagiri–Kolhapur Highway', route_notes: 'Cool morning ridge ascent to Panhala before crossing Amba Ghat.' },
      { segment_order: 2, from_label: 'Amba Ghat', to_label: 'Ganpatipule Coast', distance_km_estimate: 112, duration_estimate: '~3 hrs', road_highway: 'Pali–Hatkhamba–Nivli–Ganpatipule Coastal Link', route_notes: 'Lush cashew & Alphonso mango groves descending onto Ratnagiri bay.' },
      { segment_order: 3, from_label: 'Ganpatipule', to_label: 'Malvan & Sindhudurg', distance_km_estimate: 185, duration_estimate: '~4 hrs 30 min', road_highway: 'Sagari Mahamarg (MSH-4) / NH-66 via Kankavli', route_notes: 'Coastal highway crossing scenic creeks toward Malvan jetty.' },
      { segment_order: 4, from_label: 'Malvan / Tarkarli', to_label: 'Chipi Airport / Kudal Rail / Kolhapur', distance_km_estimate: 55, duration_estimate: '~1 hr 30 min', road_highway: 'Malvan–Kudal NH-66 Link', route_notes: 'Ideal open-jaw drop-off at Chipi (SDW), Kudal, or Goa Mopa.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Kolhapur Mahalaxmi Temple & Panhala Hill Citadel',
        overnight_location: 'Panhala or Kolhapur',
        day_summary: 'Seek morning blessings at Hemadpanti Mahalaxmi Shrine, tour Chhatrapati Shahu Museum at New Palace, and drive up to airy Panhala Fort before sunset.',
        distance_km_estimate: 35,
        drive_time_estimate: '~1.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'kolhapur-panhala-mahalaxmi', stop_name: 'Mahalaxmi Temple & Panhala Fort', stop_category: 'temples_pilgrimage', arrival_note: '08:00 AM', duration_note: '5 hrs split', activity_summary: 'Morning temple darshan + afternoon Ambarkhana & Teen Darwaza fort tour.', map_query: 'Mahalaxmi Temple, Kolhapur, Maharashtra' }
        ]
      },
      {
        day_number: 2,
        title: 'Amba Ghat Crossing to Ganpatipule Golden Coast',
        overnight_location: 'Ganpatipule',
        day_summary: 'Cross scenic Amba Ghat down to Ratnagiri’s coastline for beachside Ganesha darshan, Malgund Kavi Keshavsut museum, and sunset surf.',
        distance_km_estimate: 155,
        drive_time_estimate: '~4 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'ganpatipule-konkan-coast', stop_name: 'Ganpatipule Temple & Coastal Headland', stop_category: 'beaches_coastal', arrival_note: '02:00 PM', duration_note: '4 hrs', activity_summary: 'Circumambulate hill shrine & walk clean golden shoreline.', map_query: 'Ganpatipule Temple, Ratnagiri, Maharashtra' }
        ]
      },
      {
        day_number: 3,
        title: 'Sagari Coastline Drive to Malvan & Sindhudurg Sea Fort',
        overnight_location: 'Tarkarli / Malvan',
        day_summary: 'Follow coastal ridges south to Malvan Jetty (boats halt during monsoon Jun–Aug), explore Sindhudurg island battlements & hidden freshwater wells, and check into Tarkarli.',
        distance_km_estimate: 185,
        drive_time_estimate: '~4.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'sindhudurg-fort-tarkarli-malvan', stop_name: 'Sindhudurg Island Fort Boat Tour', stop_category: 'heritage_forts', arrival_note: '02:30 PM — Seasonal Boats Sep–May', duration_note: '2.5 hrs', activity_summary: 'Explore Maratha naval citadel ramparts & Shivarajeshwar shrine.', map_query: 'Malvan Jetty Sindhudurg Fort, Maharashtra' }
        ]
      },
      {
        day_number: 4,
        title: 'Tarkarli–Devbagh Sangam Waters & Coastal Departure',
        overnight_location: 'Tour concludes at Chipi (SDW) / Kudal / Mopa',
        day_summary: 'Morning boat ride past Karli River-Arabian Sea confluence and licensed coastal snorkeling windows (weather dependent) prior to airport/rail transfer.',
        distance_km_estimate: 45,
        drive_time_estimate: '~1.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'sindhudurg-fort-tarkarli-malvan', stop_name: 'Tarkarli Beach & Devbagh Sangam Point', stop_category: 'beaches_coastal', arrival_note: '07:30 AM', duration_note: '3 hrs', activity_summary: 'Clear coastal waters, Malvani lunch & easy airport departure.', map_query: 'Tarkarli Beach, Sindhudurg, Maharashtra' }
        ]
      }
    ],
    sources: [
      { title: 'MTDC Ratnagiri–Sindhudurg Coastal Circuit Notes', organization: 'Maharashtra Tourism', url: 'https://maharashtratourism.gov.in/', source_type: 'official_tourism', verified_at: '2026-12-03', notes: 'Monsoon sea-boat suspension window (June–August) noted for Sindhudurg.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-03',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: false,
    display_order: 6
  },
  {
    id: 'mh-itn-vidarbha-tadoba-chikhaldara',
    slug: 'nagpur-tadoba-chikhaldara-melghat-wilderness-circuit',
    title: 'Vidarbha Tiger Trail: Tadoba-Andhari & Chikhaldara Melghat',
    subtitle: 'Central India’s premier dry-deciduous tiger reserve paired with Satpura’s cool coffee ridge, Gavilgad fort & deep forest gorges',
    theme: 'Wildlife Safaris & Satpura Highlands',
    difficulty: 'Easy',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Nagpur (NAG Airport / Junction)',
    ending_point: 'Nagpur',
    total_distance_km_estimate: 690,
    total_duration_estimate: '4 Days · Wildlife & Satpura Highland Loop',
    best_season: 'November to May (Core closed Jul–Sep; Core Tue / Buffer Wed shut)',
    ideal_for: ['Wildlife Photographers', 'Families', 'Offbeat Nature Travelers'],
    primary_destination_slug: 'tadoba-andhari-tiger-reserve',
    districts_covered: ['Chandrapur', 'Amravati'],
    overview: 'Loops southeast from Nagpur into Chandrapur’s famed Tadoba-Andhari bamboo & lake habitat for twin morning/afternoon gypsy drives, then pivots northwest along clean Vidarbha highways through Wardha & Amravati into the cool 1,100 m Satpura hill station of Chikhaldara & Gavilgad before returning to Nagpur.',
    highlights: [
      'Authorized Gypsy safaris in Moharli / Kolara / Navegaon zones of Tadoba-Andhari',
      'Watch Tadoba Lake crocodiles, sloth bears, dholes & Royal Bengal Tigers (no phones inside!)',
      'Chikhaldara’s Hurricane Point cliff gorges, coffee plantations & Bhimkund deep canyon',
      'Massive basalt bastions of Gavilgad Fort bordering Melghat Tiger Reserve'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Nagpur', to_label: 'Tadoba (Moharli / Kolara)', distance_km_estimate: 140, duration_estimate: '~3 hrs', road_highway: 'NH-44 & Chimur / Chandrapur State Corridor', route_notes: 'Core closed Tuesdays; Buffer closed Wednesdays; mobile phones strictly banned in safaris.' },
      { segment_order: 2, from_label: 'Tadoba', to_label: 'Chikhaldara via Wardha–Amravati', distance_km_estimate: 315, duration_estimate: '~6 hrs', road_highway: 'Hinganghat–Wardha–NH-53 Amravati–Paratwada Ghat', route_notes: 'Smooth Vidarbha trunk roads transitioning up wooded Satpura bends.' },
      { segment_order: 3, from_label: 'Chikhaldara', to_label: 'Nagpur', distance_km_estimate: 235, duration_estimate: '~4 hrs 45 min', road_highway: 'Paratwada–Amravati–NH-53 Expressway', route_notes: 'Comfortable return straight into Nagpur Airport/Rail terminal.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Nagpur to Tadoba-Andhari & Afternoon Buffer/Core Safari',
        overnight_location: 'Moharli or Kolara Lodge',
        day_summary: 'Arrive early at Nagpur, drive 3 hours south to Tadoba gate, surrender mobile phones securely as required, and enter afternoon forest tracks.',
        distance_km_estimate: 145,
        drive_time_estimate: '~3 hrs + safari',
        stops: [
          { stop_order: 1, destination_slug: 'tadoba-andhari-tiger-reserve', stop_name: 'Tadoba-Andhari Tiger Reserve Afternoon Drive', stop_category: 'wildlife_nature', arrival_note: '02:00 PM — Core closed Tue / Buffer Wed', duration_note: '3.5 hrs', activity_summary: 'Track tiger pugmarks, marsh crocodiles & bamboo waterholes with original Govt ID.', map_query: 'Moharli Gate Tadoba, Chandrapur, Maharashtra' }
        ]
      },
      {
        day_number: 2,
        title: 'Morning Tadoba Core Gypsy & Transfer to Chikhaldara Hills',
        overnight_location: 'Chikhaldara Ridge Resort',
        day_summary: 'Complete a crisp sunrise jungle safari around Tadoba Lake & Jamni meadows, grab breakfast, and travel northwest onto cool Satpura plateau ridges.',
        distance_km_estimate: 315,
        drive_time_estimate: '~6 hrs afternoon transfer',
        stops: [
          { stop_order: 1, destination_slug: 'tadoba-andhari-tiger-reserve', stop_name: 'Tadoba Dawn Safari Drive', stop_category: 'wildlife_nature', arrival_note: '05:45 AM Gate Reporting', duration_note: '4 hrs', activity_summary: 'Peak early-morning big-cat movement window along teak & bamboo firelines.', map_query: 'Kolara Gate Tadoba, Chandrapur, Maharashtra' }
        ]
      },
      {
        day_number: 3,
        title: 'Gavilgad Fort Walls, Hurricane Point & Bhimkund Gorge',
        overnight_location: 'Chikhaldara',
        day_summary: 'Walk Gavilgad’s centuries-old cannons overlooking Melghat valleys, trace coffee estates, and admire sunset across Hurricane Point & Bhimkund plunge.',
        distance_km_estimate: 38,
        drive_time_estimate: '~1.5 hrs local hills',
        stops: [
          { stop_order: 1, destination_slug: 'chikhaldara-melghat-amravati', stop_name: 'Chikhaldara, Gavilgad Fort & Melghat Overlooks', stop_category: 'hill_stations', arrival_note: '08:00 AM', duration_note: '5 hrs', activity_summary: 'Explore historic plateau fort, Mozari Point & cool forest trails.', map_query: 'Gavilgad Fort, Chikhaldara, Maharashtra' }
        ]
      },
      {
        day_number: 4,
        title: 'Melghat Morning Birding & Nagpur Departure',
        overnight_location: 'Tour concludes in Nagpur',
        day_summary: 'Visit Shakkar Lake or optional Semadoh buffer edge before taking NH-53 smoothly back to Nagpur for onward flights/trains.',
        distance_km_estimate: 235,
        drive_time_estimate: '~4.8 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'chikhaldara-melghat-amravati', stop_name: 'Chikhaldara Dawn Overlook & Coffee Estate Walk', stop_category: 'wildlife_nature', arrival_note: '07:00 AM', duration_note: '1.5 hrs', activity_summary: 'Fresh highland morning walk prior to Vidarbha highway return.', map_query: 'Chikhaldara, Amravati, Maharashtra' }
        ]
      }
    ],
    sources: [
      { title: 'MyTadoba Official Booking Rules & Melghat FD', organization: 'Maharashtra Forest Department', url: 'https://mytadoba.mahaforest.gov.in/', source_type: 'official_tourism', verified_at: '2026-12-03', notes: 'Tue Core / Wed Buffer shutdowns, Jul–Sep monsoon Core shutdown & zero-mobile-phone policy encoded.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-12-03',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 7
  }
];

function hydrateMaharashtraItinerary(itn) {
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

export const MAHARASHTRA_ITINERARIES = RAW_MAHARASHTRA_ITINERARIES.map(hydrateMaharashtraItinerary);

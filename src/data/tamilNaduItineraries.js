/**
 * Curated Original Tamil Nadu Itineraries (Phase B).
 *
 * Route & Fact Integrity:
 * - Stops follow strict geographical sequence (no zig-zagging across districts).
 * - Distances & drive durations are conservative estimates reflecting ghat bends & highways.
 * - `buildOrderedGoogleMapsRouteUrl()` generates clean ordered `origin`, `waypoints`,
 *   and `destination` parameters (`https://www.google.com/maps/dir/?api=1&...`).
 * - Online sources (TTDC / Tamil Nadu Tourism / Trek Tamil Nadu / District portals)
 *   are recorded cleanly as research references.
 * - Pricing is NEVER invented: `pricing_status: 'coming_soon'`, `booking_enabled: false`.
 */

/**
 * Build a strictly ordered Google Maps Directions URL preserving sequence.
 * Collapses consecutive duplicates while maintaining stop progression.
 */
export function buildOrderedGoogleMapsRouteUrl(stops = []) {
  const cleaned = [];
  for (const s of stops) {
    const label = typeof s === 'string'
      ? s.trim()
      : (s?.map_query || `${s?.stop_name || s?.name || ''}, Tamil Nadu`).replace(/\+/g, ' ').trim();
    if (!label) continue;
    if (cleaned.length === 0 || cleaned[cleaned.length - 1].toLowerCase() !== label.toLowerCase()) {
      cleaned.push(label);
    }
  }
  if (cleaned.length < 2) {
    const single = cleaned[0] || 'Tamil Nadu';
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(single)}`;
  }

  const origin = cleaned[0];
  const destination = cleaned[cleaned.length - 1];
  // Cap middle waypoints at 9 key stops so Google Maps Web & Mobile URLs always load cleanly.
  let middle = cleaned.slice(1, -1);
  if (middle.length > 9) {
    const step = (middle.length - 1) / 8;
    const sampled = [];
    for (let i = 0; i < 9; i += 1) {
      sampled.push(middle[Math.round(i * step)]);
    }
    middle = sampled;
  }

  const params = new URLSearchParams({
    api: '1',
    origin,
    destination,
    travelmode: 'driving'
  });
  if (middle.length > 0) {
    params.set('waypoints', middle.join('|'));
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

const RAW_ITINERARIES = [
  {
    id: 'tn-itn-heritage-coromandel',
    slug: 'chennai-mahabalipuram-kanchipuram-heritage-circuit',
    title: 'Chennai, Mamallapuram & Kanchipuram Heritage Loop',
    subtitle: 'UNESCO Pallava stone monuments, bronze galleries & living temple craftsmanship across Northern Tamil Nadu',
    theme: 'Heritage, Temples & Architecture',
    difficulty: 'Easy',
    duration_days: 3,
    duration_nights: 2,
    starting_point: 'Chennai',
    ending_point: 'Chennai',
    total_distance_km_estimate: 265,
    total_duration_estimate: '3 Days · ~6.5 hrs total driving across 3 days',
    best_season: 'November to February',
    ideal_for: ['Families', 'Heritage Travellers', 'Architecture & Photo Enthusiasts'],
    primary_destination_slug: 'shore-temple-mahabalipuram',
    districts_covered: ['Chennai', 'Chengalpattu', 'Kanchipuram'],
    overview: 'Designed chronologically from urban colonial-museum heritage to Pallava coastal monoliths and inland temple craftsmanship, this 3-day golden triangle avoids back-and-forth Chennai commuter traffic by looping smoothly from ECR south to Kanchipuram before returning via NH-48.',
    highlights: [
      'Dawn views at the UNESCO Shore Temple before crowds arrive',
      'Bronze Gallery sculptures at Government Museum, Egmore',
      'Pallava sandstone architecture at 8th-century Kailasanathar Temple',
      'Direct studio visit with Kanchipuram GI handloom weavers'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Chennai Egmore / Marina', to_label: 'Mahabalipuram (ECR)', distance_km_estimate: 58, duration_estimate: '~1 hr 35 min', road_highway: 'East Coast Road (SH-49)', route_notes: 'Smooth seaside four-lane express corridor south past Kovalam.' },
      { segment_order: 2, from_label: 'Mahabalipuram', to_label: 'Kanchipuram', distance_km_estimate: 68, duration_estimate: '~1 hr 45 min', road_highway: 'Chengalpattu–Walajabad State Highway', route_notes: 'Cross inland past Chengalpattu rail junction into Pallava heartland.' },
      { segment_order: 3, from_label: 'Kanchipuram', to_label: 'Chennai Airport / Central', distance_km_estimate: 75, duration_estimate: '~1 hr 55 min', road_highway: 'NH-48 (Chennai–Bengaluru Highway)', route_notes: 'Allow extra buffer near Sriperumbudur & Poonamallee rush hours.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Coromandel Dawn & Madras Bronze Heritage',
        overnight_location: 'Mahabalipuram (ECR)',
        day_summary: 'Start early on Marina’s cool sea breeze, move indoors to Egmore’s Chola bronzes during midday heat, then cruise down the East Coast Road to settle beside Mamallapuram’s shore.',
        distance_km_estimate: 66,
        drive_time_estimate: '~2 hrs city & ECR',
        stops: [
          { stop_order: 1, destination_slug: 'marina-beach-chennai', stop_name: 'Marina Beach & Coastal Promenade, Chennai', stop_category: 'beaches_coastal', arrival_note: '06:15 AM — Sunrise coastal walk', duration_note: '1.5 hrs', activity_summary: 'Walk Kamarajar Salai promenade and Marina lighthouse flank before tropical glare.', map_query: 'Marina Beach, Chennai, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'government-museum-egmore-chennai', stop_name: 'Government Museum & Art Gallery, Egmore', stop_category: 'museums_culture', arrival_note: '10:15 AM — Avoid Friday holiday', duration_note: '2.5 hrs', activity_summary: 'Explore the Bronze Gallery and Amaravati marbles inside shaded Pantheon wings.', map_query: 'Government Museum Egmore, Chennai, Tamil Nadu' },
          { stop_order: 3, destination_slug: 'shore-temple-mahabalipuram', stop_name: 'Mahabalipuram Coastal Check-in', stop_category: 'heritage_forts', arrival_note: '04:30 PM — Golden-hour arrival', duration_note: 'Evening walk', activity_summary: 'Reach Mamallapuram via ECR for calm sunset breezes around the beach promenade.', map_query: 'Mahabalipuram, Tamil Nadu' }
        ]
      },
      {
        day_number: 2,
        title: 'Pallava Monoliths to the Sandstone Capital',
        overnight_location: 'Kanchipuram',
        day_summary: 'Explore Shore Temple at opening hour, inspect Pancha Rathas granite shrines while stone stays cool, then drive inland to ancient Kanchipuram.',
        distance_km_estimate: 76,
        drive_time_estimate: '~2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'shore-temple-mahabalipuram', stop_name: 'Shore Temple & Arjuna’s Penance, Mahabalipuram', stop_category: 'heritage_forts', arrival_note: '06:30 AM — ASI gate opening', duration_note: '2 hrs', activity_summary: 'Photographers catch gentle morning sun directly on the sea-facing granite vimanas.', map_query: 'Shore Temple, Mahabalipuram, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'pancha-rathas-mahabalipuram', stop_name: 'Pancha Rathas Monolithic Shrines', stop_category: 'heritage_forts', arrival_note: '09:00 AM', duration_note: '1.5 hrs', activity_summary: 'Study the five monolithic rock-cut chariots plus carved granite elephant and bull.', map_query: 'Pancha Rathas, Mahabalipuram, Tamil Nadu' },
          { stop_order: 3, destination_slug: 'kanchipuram-kailasanathar-silk-city', stop_name: 'Ekambareswarar & Kanchipuram Weaver Quarter', stop_category: 'temples_pilgrimage', arrival_note: '04:00 PM — Post afternoon temple opening', duration_note: '2.5 hrs', activity_summary: 'Visit evening courtyard darshan after settling inland at Kanchipuram.', map_query: 'Ekambareswarar Temple, Kanchipuram, Tamil Nadu' }
        ]
      },
      {
        day_number: 3,
        title: 'Kailasanathar Sunrise & Silk Loom Return',
        overnight_location: 'Trip concludes in Chennai',
        day_summary: 'Spend calm dawn hours among Kanchipuram’s 8th-century sandstone reliefs, visit an authentic silk society loom, and loop straight back to Chennai Airport or Central.',
        distance_km_estimate: 82,
        drive_time_estimate: '~2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'kanchipuram-kailasanathar-silk-city', stop_name: 'Kailasanathar Temple, Kanchipuram', stop_category: 'temples_pilgrimage', arrival_note: '07:00 AM', duration_note: '2 hrs', activity_summary: 'Admire intimate sandstone architecture and early-Pallava murals in morning light.', map_query: 'Kailasanathar Temple, Kanchipuram, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'marina-beach-chennai', stop_name: 'Chennai Return (Airport / Central Hub)', stop_category: 'family_sightseeing', arrival_note: '02:00 PM', duration_note: 'Departure transfer', activity_summary: 'Easy highway return via NH-48 avoiding Mamallapuram backtracking.', map_query: 'Chennai International Airport, Tamil Nadu' }
        ]
      }
    ],
    sources: [
      { title: 'TTDC Mamallapuram–Kanchipuram Sightseeing Corridor Reference', organization: 'Tamil Nadu Tourism / TTDC', url: 'https://www.ttdconline.com/', source_type: 'research_reference', verified_at: '2026-11-30', notes: 'Consulted regional heritage anchor sequence; expanded independently into an unhurried 3-day loop.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-11-30',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 1
  },
  {
    id: 'tn-itn-nilgiris-biosphere-loop',
    slug: 'nilgiris-ooty-coonoor-kotagiri-mudumalai-loop',
    title: 'Nilgiris Hill Stations, Heritage Rail & Mudumalai Loop',
    subtitle: 'A high-altitude tea-shola circuit linking Coonoor, Kotagiri waterfalls, Doddabetta crest, Ooty gardens & Mudumalai forest safaris',
    theme: 'Hill Stations, Wildlife & Mountain Rail',
    difficulty: 'Easy',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Coimbatore / Mettupalayam',
    ending_point: 'Coimbatore (via Gudalur / Coonoor) or Mysuru onward',
    total_distance_km_estimate: 310,
    total_duration_estimate: '4 Days · Ghat speeds ~25–35 km/h',
    best_season: 'October to May',
    ideal_for: ['Families', 'Wildlife Photographers', 'Nature & Train Enthusiasts'],
    primary_destination_slug: 'ooty-botanical-garden-udhagamandalam',
    districts_covered: ['Coimbatore', 'Nilgiris'],
    overview: 'Built carefully around mandatory Nilgiris Tourist e-Pass entry rules and Mudumalai Forest Department dusk gate lockouts, this 4-day Biosphere route ascends via Coonoor’s heritage belt, arcs east to Kotagiri’s waterfalls, crosses Doddabetta crest to Ooty, and concludes on Mudumalai’s Moyar sanctuary edge.',
    highlights: [
      'UNESCO Nilgiri Mountain Railway sector ride & Coonoor Sim’s Park',
      '250-ft Catherine Falls overlook in quiet Kotagiri',
      'Nilgiri summit breeze atop Doddabetta Peak (2,637 m)',
      'Official Mudumalai Forest safari from Theppakadu Elephant Camp'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Coimbatore / Mettupalayam', to_label: 'Coonoor', distance_km_estimate: 69, duration_estimate: '~2 hrs 15 min', road_highway: 'NH-181 Ghat Road (14 Hairpins)', route_notes: 'Complete Nilgiris Tourist e-Pass inspection at Kallar Check-post before climbing.' },
      { segment_order: 2, from_label: 'Coonoor', to_label: 'Kotagiri via estate ridge', distance_km_estimate: 21, duration_estimate: '~50 min', road_highway: 'Coonoor–Kotagiri Mountain Road', route_notes: 'Scenic tea valley traverse with minimal commercial traffic.' },
      { segment_order: 3, from_label: 'Kotagiri', to_label: 'Doddabetta Peak & Ooty', distance_km_estimate: 29, duration_estimate: '~1 hr 10 min', road_highway: 'SH-15 Kotagiri–Ooty Highway', route_notes: 'Passes straight below Doddabetta bifurcation junction.' },
      { segment_order: 4, from_label: 'Ooty', to_label: 'Theppakadu (Mudumalai)', distance_km_estimate: 42, duration_estimate: '~1 hr 40 min', road_highway: 'NH-181 via Pykara & Gudalur (avoid Kalhatti downhill when restricted)', route_notes: 'Smooth wider downhill highway via Gudalur for safer tourist descents.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Mettupalayam Foothills to Coonoor Tea Ridges',
        overnight_location: 'Coonoor',
        day_summary: 'Climb from Coimbatore planes past Kallar Check-post into crisp Coonoor estates, soaking in Sim’s Park terraces and Dolphin’s Nose cliff drop.',
        distance_km_estimate: 78,
        drive_time_estimate: '~2.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'coonoor-nilgiri-mountain-railway', stop_name: 'Coonoor Heritage Railway Station & Sim’s Park', stop_category: 'hill_stations', arrival_note: '11:30 AM — After Kallar e-Pass check', duration_note: '3 hrs', activity_summary: 'Walk Sim’s Park terraced lawns and photograph metre-gauge steam/diesel engines at Coonoor platform.', map_query: 'Sim Park, Coonoor, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'coonoor-nilgiri-mountain-railway', stop_name: 'Lamb’s Rock & Dolphin’s Nose Overlook', stop_category: 'hill_stations', arrival_note: '04:00 PM — Before valley mist settles', duration_note: '1.5 hrs', activity_summary: 'View sweeping ravines plunging toward the Coimbatore plains.', map_query: 'Dolphin Nose Viewpoint, Coonoor, Tamil Nadu' }
        ]
      },
      {
        day_number: 2,
        title: 'Kotagiri Waterfalls, Doddabetta Crest & Ooty Gardens',
        overnight_location: 'Udhagamandalam (Ooty)',
        day_summary: 'Traverse from Coonoor across untouched Kotagiri tea slopes to Catherine Falls & Kodanad, crest Doddabetta Peak, and descend gently into Ooty.',
        distance_km_estimate: 68,
        drive_time_estimate: '~2.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'kotagiri-catherine-falls', stop_name: 'Catherine Falls Overlook & Kodanad Ridge, Kotagiri', stop_category: 'waterfalls_rivers', arrival_note: '09:00 AM', duration_note: '2 hrs', activity_summary: 'Admire double-drop Catherine Falls glistening through misty valleys.', map_query: 'Catherine Falls View Point, Kotagiri, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'doddabetta-peak-nilgiris', stop_name: 'Doddabetta Peak (2,637 m)', stop_category: 'trekking', arrival_note: '12:30 PM', duration_note: '1.5 hrs', activity_summary: 'Breathe crisp high-altitude shola air from the highest peak in the Nilgiris.', map_query: 'Doddabetta Peak, Ooty, Tamil Nadu' },
          { stop_order: 3, destination_slug: 'ooty-botanical-garden-udhagamandalam', stop_name: 'Government Botanical Garden, Ooty', stop_category: 'hill_stations', arrival_note: '03:30 PM', duration_note: '2 hrs', activity_summary: 'Explore historic terraces, glasshouse ferns, and fossil tree exhibit.', map_query: 'Government Botanical Garden, Ooty, Tamil Nadu' }
        ]
      },
      {
        day_number: 3,
        title: 'Ooty Lake Morning to Mudumalai Jungle Gate',
        overnight_location: 'Theppakadu / Masinagudi Buffer Edge',
        day_summary: 'Enjoy morning rowing on Ooty Lake or NMR sector train, drive northwest past Pykara Falls & Gudalur, and enter Mudumalai’s afternoon safari window.',
        distance_km_estimate: 65,
        drive_time_estimate: '~2 hrs 15 min',
        stops: [
          { stop_order: 1, destination_slug: 'ooty-botanical-garden-udhagamandalam', stop_name: 'Ooty Lake & Wenlock Downs (Pykara)', stop_category: 'family_sightseeing', arrival_note: '08:30 AM', duration_note: '2 hrs', activity_summary: 'Morning lake walk and Pykara pine woods en route out of town.', map_query: 'Pykara Lake, Nilgiris, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'mudumalai-tiger-reserve-theppakadu', stop_name: 'Theppakadu Elephant Camp & Mudumalai Afternoon Safari', stop_category: 'wildlife_nature', arrival_note: '03:00 PM — Mandatory before dusk', duration_note: '3 hrs', activity_summary: 'Board the pre-booked Tamil Nadu Forest Dept safari into teak corridors.', map_query: 'Theppakadu, Mudumalai Tiger Reserve, Tamil Nadu' }
        ]
      },
      {
        day_number: 4,
        title: 'Dawn Wildlife Drive & Plains Descent',
        overnight_location: 'Tour concludes in Coimbatore / Mysuru',
        day_summary: 'Take a quiet morning buffer safari before driving smoothly back off the Nilgiris plateau cleanly in daylight.',
        distance_km_estimate: 120,
        drive_time_estimate: '~3.5 hrs to Coimbatore via Coonoor',
        stops: [
          { stop_order: 1, destination_slug: 'mudumalai-tiger-reserve-theppakadu', stop_name: 'Morning Forest Safari & Moyar Gorge Edge', stop_category: 'wildlife_nature', arrival_note: '06:30 AM', duration_note: '2.5 hrs', activity_summary: 'Early predator & elephant activity along forest waterholes.', map_query: 'Mudumalai Reception Centre, Theppakadu, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'ooty-botanical-garden-udhagamandalam', stop_name: 'Return Transfer to Coimbatore / Mettupalayam', stop_category: 'family_sightseeing', arrival_note: '01:30 PM', duration_note: 'Descent drive', activity_summary: 'Daylight descent down the Nilgiris to Coimbatore Airport/Junction.', map_query: 'Coimbatore International Airport, Tamil Nadu' }
        ]
      }
    ],
    sources: [
      { title: 'Mudumalai & Nilgiris Official Ecotourism Advisories', organization: 'TN Forest Department & Nilgiris NIC', url: 'https://www.mudumalaitigerreserve.tn.gov.in/', source_type: 'official_portal', verified_at: '2026-11-30', notes: 'Checked e-Pass compliance, Kalhatti descent cautions, and MTR safari timings.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-11-30',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 2
  },
  {
    id: 'tn-itn-madurai-rameswaram-dhanushkodi',
    slug: 'madurai-rameswaram-dhanushkodi-coastal-temple-trail',
    title: 'Madurai, Rameswaram & Dhanushkodi Peninsula Trail',
    subtitle: 'Sangam temple heritage linked cleanly across the Pamban Sea Bridge to Arichal Munai sandspit',
    theme: 'Temples, Sea Bridges & Coastal Horizon',
    difficulty: 'Easy',
    duration_days: 3,
    duration_nights: 2,
    starting_point: 'Madurai',
    ending_point: 'Madurai or Rameswaram Railhead',
    total_distance_km_estimate: 390,
    total_duration_estimate: '3 Days · Four-lane NH-87 highway',
    best_season: 'October to March',
    ideal_for: ['Pilgrims', 'Families', 'Photographers'],
    primary_destination_slug: 'madurai-meenakshi-amman-temple',
    districts_covered: ['Madurai', 'Ramanathapuram'],
    overview: 'Combining Tamil Nadu’s most celebrated living Pandya temple complex in Madurai with the dramatic oceanic approach across Pamban Island to Dhanushkodi’s sandspit tip before dusk check-post closure.',
    highlights: [
      'Early-morning darshan & gopuram craftsmanship in Madurai',
      'Pamban sea bridge vistas over Gulf of Mannar turquoise channels',
      '1,220 m painted colonnade of Ramanathaswamy Temple',
      'Sunrise horizon at Arichal Munai where two seas meet'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Madurai City', to_label: 'Mandapam / Pamban Bridge', distance_km_estimate: 158, duration_estimate: '~3 hrs', road_highway: 'NH-87', route_notes: 'Smooth flat highway via Manamadurai & Ramanathapuram.' },
      { segment_order: 2, from_label: 'Rameswaram', to_label: 'Arichal Munai (Dhanushkodi)', distance_km_estimate: 21, duration_estimate: '~35 min', road_highway: 'NH-87 Peninsula Spur', route_notes: 'Check-post opens morning; return strictly before dusk cutoff.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Madurai Meenakshi Dawn & Nayak Palace Vaults',
        overnight_location: 'Madurai',
        day_summary: 'Beat noon heat at Meenakshi Temple in cool morning light, tour Thirumalai Nayakkar Mahal arches and Gandhi Museum in afternoon, then explore Madurai’s culinary alleys.',
        distance_km_estimate: 18,
        drive_time_estimate: '~45 min local',
        stops: [
          { stop_order: 1, destination_slug: 'madurai-meenakshi-amman-temple', stop_name: 'Meenakshi Sundareswarar Temple, Madurai', stop_category: 'temples_pilgrimage', arrival_note: '06:30 AM — Phone cloakrooms at gates', duration_note: '2.5 hrs', activity_summary: 'Walk Golden Lotus Tank and 1,000-pillar sculpture museum before midday queues.', map_query: 'Meenakshi Amman Temple, Madurai, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'madurai-meenakshi-amman-temple', stop_name: 'Thirumalai Nayakkar Mahal & Gandhi Memorial Museum', stop_category: 'heritage_forts', arrival_note: '11:00 AM', duration_note: '2.5 hrs', activity_summary: 'Marvel at dramatic stucco palace vaults and regional Sangam heritage.', map_query: 'Thirumalai Nayakkar Mahal, Madurai, Tamil Nadu' }
        ]
      },
      {
        day_number: 2,
        title: 'Across Pamban Bridge to Rameswaram Island',
        overnight_location: 'Rameswaram',
        day_summary: 'Drive east on NH-87 across Mandapam, pause above the turquoise Palk Strait bridges, visit Dr. Kalam Memorial, and experience evening lit corridors of Ramanathaswamy Temple.',
        distance_km_estimate: 175,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'rameswaram-pamban-island', stop_name: 'Pamban Bridge Viewpoint & Kalam Memorial', stop_category: 'heritage_forts', arrival_note: '11:30 AM', duration_note: '1.5 hrs', activity_summary: 'See mainland turn into Pamban Island and honor Dr. APJ Abdul Kalam.', map_query: 'Pamban Bridge, Rameswaram, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'rameswaram-pamban-island', stop_name: 'Ramanathaswamy Temple Colonnades & Agni Theertham', stop_category: 'temples_pilgrimage', arrival_note: '04:30 PM', duration_note: '2.5 hrs', activity_summary: 'Walk the sweeping granite pillared third prakaram corridor.', map_query: 'Ramanathaswamy Temple, Rameswaram, Tamil Nadu' }
        ]
      },
      {
        day_number: 3,
        title: 'Dhanushkodi Ghost Town & Arichal Munai',
        overnight_location: 'Trip concludes in Madurai / Rameswaram',
        day_summary: 'Cross Mukuntharayar Chathiram check-post early morning along the narrow two-sea causeway to Dhanushkodi ruins and Arichal Munai before afternoon transfer back to Madurai.',
        distance_km_estimate: 196,
        drive_time_estimate: '~4 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'dhanushkodi-arichal-munai', stop_name: 'Dhanushkodi Coral Ruins & Arichal Munai', stop_category: 'beaches_coastal', arrival_note: '07:00 AM — Clear check-post early', duration_note: '2.5 hrs', activity_summary: 'Walk serene wind-swept ruins and stand at the Bay–Ocean confluence peninsula tip.', map_query: 'Arichal Munai, Dhanushkodi, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'madurai-meenakshi-amman-temple', stop_name: 'Return to Madurai Rail / Airport Hub', stop_category: 'family_sightseeing', arrival_note: '04:30 PM', duration_note: 'Transfer back', activity_summary: 'Unhurried return drive on NH-87.', map_query: 'Madurai Airport, Tamil Nadu' }
        ]
      }
    ],
    sources: [
      { title: 'TTDC Madurai–Rameswaram Pilgrimage Reference', organization: 'TTDC / Ramanathapuram NIC', url: 'https://ramanathapuram.nic.in/tourism/', source_type: 'research_reference', verified_at: '2026-11-30', notes: 'Observed Pamban and Dhanushkodi check-post daylight schedules.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-11-30',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 3
  },
  {
    id: 'tn-itn-chola-temples-chettinad',
    slug: 'chola-temples-thanjavur-gangaikonda-trichy-karaikudi',
    title: 'Great Living Chola Temples, Rockfort & Chettinad Mansions',
    subtitle: 'Millennium-old UNESCO Chola granite temples paired cleanly with Srirangam river island, Jain cave murals & Karaikudi heritage homes',
    theme: 'UNESCO Chola Heritage & Chettinad Culture',
    difficulty: 'Easy',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Tiruchirappalli (Trichy)',
    ending_point: 'Madurai or Trichy',
    total_distance_km_estimate: 335,
    total_duration_estimate: '4 Days · Cauvery Delta & Interior Plains',
    best_season: 'October to March',
    ideal_for: ['Culture & History Travellers', 'Architects', 'Food & Craft Explorers'],
    primary_destination_slug: 'thanjavur-brihadeeswarar-temple',
    districts_covered: ['Tiruchirappalli', 'Thanjavur', 'Ariyalur', 'Pudukkottai', 'Sivaganga'],
    overview: 'This north-to-south central Tamil Nadu corridor weaves seamlessly through Srirangam island and Rockfort in Trichy, east across the Cauvery delta to Gangaikonda Cholapuram and Thanjavur Big Temple, then south past Sittanavasal’s Pandya rock murals into Chettinad’s courtyard mansions.',
    highlights: [
      'Two UNESCO Great Living Chola Masterpieces (Thanjavur & Gangaikonda Cholapuram)',
      'Seven-walled Srirangam temple town & sunset Trichy Rockfort',
      'Early Tamil mineral frescoes at Sittanavasal Cave',
      'Handcrafted Athangudi tiles & Chettinad heritage streets in Karaikudi'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Tiruchirappalli (Srirangam)', to_label: 'Thanjavur', distance_km_estimate: 60, duration_estimate: '~1 hr 15 min', road_highway: 'NH-83 Four-Lane', route_notes: 'Passes near Kallanai Grand Anicut spur.' },
      { segment_order: 2, from_label: 'Thanjavur', to_label: 'Gangaikonda Cholapuram (round loop via Kumbakonam/Darasuram)', distance_km_estimate: 72, duration_estimate: '~1 hr 45 min', road_highway: 'NH-36 & NH-81', route_notes: 'Includes Kumbakonam temple town corridor.' },
      { segment_order: 3, from_label: 'Thanjavur', to_label: 'Karaikudi via Sittanavasal', distance_km_estimate: 112, duration_estimate: '~2 hrs 30 min', road_highway: 'Thanjavur–Pudukkottai–Karaikudi Highway (NH-36)', route_notes: 'Detour cleanly via Pudukkottai for Sittanavasal Hill.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Srirangam River Island & Rockfort Sunset',
        overnight_location: 'Tiruchirappalli',
        day_summary: 'Spend morning exploring Srirangam’s outer markets and Sesharaya sculptures, visit Kallanai Grand Anicut, and climb Rockfort for sunset Kaveri views.',
        distance_km_estimate: 42,
        drive_time_estimate: '~1.5 hrs local',
        stops: [
          { stop_order: 1, destination_slug: 'srirangam-ranganathaswamy-trichy', stop_name: 'Sri Ranganathaswamy Temple, Srirangam', stop_category: 'temples_pilgrimage', arrival_note: '07:30 AM', duration_note: '3 hrs', activity_summary: 'Explore outer prakarams, carved horses mandapam, and historic temple museum.', map_query: 'Sri Ranganathaswamy Temple, Srirangam, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'srirangam-ranganathaswamy-trichy', stop_name: 'Tiruchirappalli Rockfort Crest', stop_category: 'heritage_forts', arrival_note: '04:30 PM', duration_note: '1.5 hrs', activity_summary: 'Climb stone-cut steps overlooking the Kaveri basin at dusk.', map_query: 'Rockfort Temple, Tiruchirappalli, Tamil Nadu' }
        ]
      },
      {
        day_number: 2,
        title: 'Gangaikonda Cholapuram & Thanjavur Big Temple Dusk',
        overnight_location: 'Thanjavur',
        day_summary: 'Head east across the fertile Cauvery delta to Rajendra Chola’s serene Gangaikonda Cholapuram, returning south in golden light to stand beneath Rajaraja Chola’s Brihadeeswarar spire.',
        distance_km_estimate: 170,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'gangaikonda-cholapuram', stop_name: 'Gangaikonda Cholapuram Temple, Ariyalur', stop_category: 'heritage_forts', arrival_note: '10:30 AM', duration_note: '2 hrs', activity_summary: 'Inspect lyrical Chola granite sculptures along serene temple lawns.', map_query: 'Gangaikonda Cholapuram Temple, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'thanjavur-brihadeeswarar-temple', stop_name: 'Brihadeeswarar Temple, Thanjavur', stop_category: 'temples_pilgrimage', arrival_note: '05:00 PM — Cool courtyard light', duration_note: '2 hrs', activity_summary: 'Witness sunset lamps illuminate the 66 m Chola vimana.', map_query: 'Brihadeeswarar Temple, Thanjavur, Tamil Nadu' }
        ]
      },
      {
        day_number: 3,
        title: 'Maratha Royal Palace to Sittanavasal Murals & Karaikudi',
        overnight_location: 'Karaikudi (Chettinad)',
        day_summary: 'Tour Thanjavur Palace Bronze Gallery in the morning, pause mid-route at Pudukkottai’s cliff murals in Sittanavasal, and arrive at Chettinad’s pillared bungalows.',
        distance_km_estimate: 120,
        drive_time_estimate: '~2.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'thanjavur-brihadeeswarar-temple', stop_name: 'Thanjavur Royal Palace & Saraswathi Mahal Library', stop_category: 'museums_culture', arrival_note: '09:30 AM', duration_note: '1.5 hrs', activity_summary: 'Examine ancient manuscripts and Chola bronze masterpieces.', map_query: 'Thanjavur Royal Palace, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'sittanavasal-cave-temple-pudukkottai', stop_name: 'Sittanavasal Rock-Cut Cave & Ezhadipattam', stop_category: 'heritage_forts', arrival_note: '02:00 PM — Avoid Friday closure', duration_note: '1.5 hrs', activity_summary: 'View surviving 7th–9th century mineral cave paintings and hillside rock beds.', map_query: 'Sittanavasal Cave, Pudukkottai, Tamil Nadu' },
          { stop_order: 3, destination_slug: 'karaikudi-chettinad-mansions', stop_name: 'Kanadukathan & Karaikudi Mansion Lanes', stop_category: 'museums_culture', arrival_note: '05:00 PM', duration_note: 'Evening walk', activity_summary: 'Check in to a heritage Chettinad bungalow courtyard.', map_query: 'Kanadukathan, Karaikudi, Tamil Nadu' }
        ]
      },
      {
        day_number: 4,
        title: 'Athangudi Tiles, Antique Bazaars & Onward Exit',
        overnight_location: 'Departure via Trichy or Madurai',
        day_summary: 'Visit live Athangudi handmade tile workshops and Muneeswaran Kovil Antique Street before seamless 90-minute transfer to Madurai or Trichy airport/station.',
        distance_km_estimate: 95,
        drive_time_estimate: '~1 hr 45 min to Madurai/Trichy',
        stops: [
          { stop_order: 1, destination_slug: 'karaikudi-chettinad-mansions', stop_name: 'Athangudi Tile Workshop & Karaikudi Antique Street', stop_category: 'museums_culture', arrival_note: '09:00 AM', duration_note: '2.5 hrs', activity_summary: 'Watch artisans hand-set vibrant mineral cement tiles in wooden moulds.', map_query: 'Athangudi, Sivaganga, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'karaikudi-chettinad-mansions', stop_name: 'Madurai or Tiruchirappalli Transit Exit', stop_category: 'family_sightseeing', arrival_note: '02:30 PM', duration_note: 'Departure drive', activity_summary: 'Smooth exit toward southern or central airport/rail links.', map_query: 'Tiruchirappalli International Airport, Tamil Nadu' }
        ]
      }
    ],
    sources: [
      { title: 'Great Living Chola Temples & Chettinad Circuit', organization: 'Tamil Nadu Tourism / UNESCO', url: 'https://www.tamilnadutourism.tn.gov.in/destinations/thanjavur', source_type: 'research_reference', verified_at: '2026-11-30', notes: 'Compiled delta & Chettinad heritage nodes in direct north-to-south order.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-11-30',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: false,
    display_order: 4
  },
  {
    id: 'tn-itn-palani-kodaikanal-meghamalai',
    slug: 'kodaikanal-palani-meghamalai-western-ghats-escape',
    title: 'Palani, Kodaikanal Sholas & Meghamalai Cloud Hills',
    subtitle: 'High-altitude Palani ridge walks and Kodaikanal Lake linked via foothills down the Theni escarpment to Meghamalai tea valleys',
    theme: 'Hill Stations, Shola Trails & Estate Clouds',
    difficulty: 'Moderate',
    duration_days: 4,
    duration_nights: 3,
    starting_point: 'Palani / Dindigul / Madurai',
    ending_point: 'Madurai',
    total_distance_km_estimate: 375,
    total_duration_estimate: '4 Days · Dual Ghat Escarpment Route',
    best_season: 'October to May',
    ideal_for: ['Trekkers', 'Couples & Small Groups', 'Slow Mountain Travellers'],
    primary_destination_slug: 'kodaikanal-palani-hills',
    districts_covered: ['Dindigul', 'Theni', 'Madurai'],
    overview: 'Starting beneath Palani’s hilltop Murugan shrine, ascend the scenic Palani–Kodaikanal Ghat Road to enjoy Kodaikanal Lake and Forest-permitted shola trails, then descend south past Periyakulam and Chinnamanur to climb Meghamalai’s wild tea ridge.',
    highlights: [
      'Palani Sivagiri Hill Temple morning ascent & ropeway descent',
      'Pillar Rocks, Coaker’s Walk & Kodaikanal pine shola trails',
      'Official Trek Tamil Nadu Kodaikanal forest walk option',
      '18 hairpin turns into Meghamalai’s cloud-draped tea dams'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Palani Town', to_label: 'Kodaikanal', distance_km_estimate: 65, duration_estimate: '~2 hrs 15 min', road_highway: 'Palani–Kodaikanal Ghat Road', route_notes: 'Steady upland climb through cardamom & eucalyptus ridges.' },
      { segment_order: 2, from_label: 'Kodaikanal', to_label: 'Chinnamanur via Vattalagundu / Theni', distance_km_estimate: 96, duration_estimate: '~2 hrs 45 min', road_highway: 'SH-156 & NH-183', route_notes: 'Descend Kodaikanal foothills to Theni valley floor; refuel at Chinnamanur.' },
      { segment_order: 3, from_label: 'Chinnamanur', to_label: 'Meghamalai (Highwavys)', distance_km_estimate: 42, duration_estimate: '~1 hr 45 min', road_highway: 'Chinnamanur–Meghamalai 18 Hairpin Forest Road', route_notes: 'Daylight check-post entry only; drive slowly on steep stone-patched stretches.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Palani Hill Ascent to Kodaikanal Crest',
        overnight_location: 'Kodaikanal',
        day_summary: 'Complete dawn visit up Palani Hill via steps or winch, climb gently up the Palani Ghat road into Kodaikanal, and stroll Coaker’s Walk before dusk mist.',
        distance_km_estimate: 68,
        drive_time_estimate: '~2.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'palani-murugan-hill-temple', stop_name: 'Palani Dhandayuthapani Swamy Temple', stop_category: 'temples_pilgrimage', arrival_note: '06:30 AM', duration_note: '2.5 hrs', activity_summary: 'Ascend Sivagiri steps and ride winch/ropeway overlooking foothill valleys.', map_query: 'Palani Murugan Temple, Dindigul, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'kodaikanal-palani-hills', stop_name: 'Coaker’s Walk & Kodaikanal Lake', stop_category: 'hill_stations', arrival_note: '03:30 PM', duration_note: '2 hrs', activity_summary: 'Evening lake promenade stroll & cliff walk.', map_query: 'Coakers Walk, Kodaikanal, Tamil Nadu' }
        ]
      },
      {
        day_number: 2,
        title: 'Kodaikanal Shola Trails & Pillar Rocks',
        overnight_location: 'Kodaikanal',
        day_summary: 'Dedicate a full day to Pillar Rocks, Pine Forest glades, Mannavanur grasslands, or a vetted Trek Tamil Nadu half-day forest hike.',
        distance_km_estimate: 45,
        drive_time_estimate: '~1.5 hrs local plateau',
        stops: [
          { stop_order: 1, destination_slug: 'kodaikanal-palani-hills', stop_name: 'Pillar Rocks, Pine Forest & Mannavanur Eco Park', stop_category: 'trekking', arrival_note: '08:30 AM', duration_note: '4.5 hrs', activity_summary: 'Crisp forest walks & granite spire viewpoints along Kodaikanal plateau.', map_query: 'Pillar Rocks, Kodaikanal, Tamil Nadu' }
        ]
      },
      {
        day_number: 3,
        title: 'Theni Foothills up to Meghamalai Cloud Valley',
        overnight_location: 'Highwavys / Meghamalai Plateau',
        day_summary: 'Descend down Silver Cascade & Batlagundu through mango belts to Chinnamanur, clear Tengalpatti forest check-post by midday, and wind up 18 quiet hairpins into Meghamalai.',
        distance_km_estimate: 138,
        drive_time_estimate: '~4.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'meghamalai-high-wavy-mountains', stop_name: 'Tengalpatti Forest Gate to Highwavys Tea Estate', stop_category: 'wildlife_nature', arrival_note: '01:30 PM — Daylight entry strictly', duration_note: 'Afternoon drive', activity_summary: 'Spot giant squirrels & hornbills along forested 18-hairpin climb.', map_query: 'Highwavys Dam, Meghamalai, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'meghamalai-high-wavy-mountains', stop_name: 'Manalar Tea Slope & Cloud Overlook', stop_category: 'hill_stations', arrival_note: '04:30 PM', duration_note: '1.5 hrs', activity_summary: 'Watch mist swirl across emerald dams bordering Periyar ridge.', map_query: 'Meghamalai, Theni, Tamil Nadu' }
        ]
      },
      {
        day_number: 4,
        title: 'Morning Tea Ridges & Return to Madurai',
        overnight_location: 'Trip concludes in Madurai',
        day_summary: 'Take a morning tea-estate walk watching mist lift off the Cumbum valley floor before descending safely toward Madurai Junction or Airport.',
        distance_km_estimate: 130,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'meghamalai-high-wavy-mountains', stop_name: 'Highwavys Dawn Walk & Chinnamanur Descent', stop_category: 'trekking', arrival_note: '07:00 AM', duration_note: '2 hrs', activity_summary: 'Early-morning clear mountain light before descent.', map_query: 'Chinnamanur, Theni, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'madurai-meenakshi-amman-temple', stop_name: 'Madurai City / Airport Exit', stop_category: 'family_sightseeing', arrival_note: '02:00 PM', duration_note: 'Return transfer', activity_summary: 'Smooth afternoon transfer along Theni–Usilampatti–Madurai highway.', map_query: 'Madurai Junction, Tamil Nadu' }
        ]
      }
    ],
    sources: [
      { title: 'Trek Tamil Nadu & Theni/Dindigul Forest Guidelines', organization: 'Tamil Nadu Forest Dept. / Theni NIC', url: 'https://www.trektamilnadu.com/', source_type: 'official_portal', verified_at: '2026-11-30', notes: 'Fact-checked Kodaikanal trekking bookings and Meghamalai Forest check-post dusk rules.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-11-30',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: false,
    display_order: 5
  },
  {
    id: 'tn-itn-eastern-ghats-waterfalls',
    slug: 'eastern-ghats-yercaud-kolli-hills-hogenakkal-trail',
    title: 'Eastern Ghats Hairpins, Kolli Waterfall & Hogenakkal Gorge',
    subtitle: 'A road-tripper & waterfall enthusiast’s circuit linking Kolli Hills’ 70 hairpins, Yercaud coffee slopes & Hogenakkal’s Cauvery coracles',
    theme: 'Waterfalls, Eastern Ghats & Adventure Drives',
    difficulty: 'Moderate',
    duration_days: 3,
    duration_nights: 2,
    starting_point: 'Salem or Tiruchirappalli',
    ending_point: 'Dharmapuri / Bengaluru corridor or Salem',
    total_distance_km_estimate: 350,
    total_duration_estimate: '3 Days · 90 total Eastern Ghats Hairpins',
    best_season: 'September to February',
    ideal_for: ['Road Trippers', 'Bikers', 'Waterfall & Outdoor Explorers'],
    primary_destination_slug: 'kolli-hills-agaya-gangai',
    districts_covered: ['Namakkal', 'Salem', 'Dharmapuri'],
    overview: 'Exploring Tamil Nadu’s underrated Eastern Ghats massifs rather than typical Nilgiri spots, this 3-day circuit sequences Kolli Hills’ dramatic 70 hairpins & 1,000-step Agaya Gangai waterfall north through Yercaud’s Shevaroy plateau before descending to the Cauvery carbonatite gorges of Hogenakkal.',
    highlights: [
      '70 continuous hairpin bends ascending Kolli Hills',
      '1,000-step canyon descent to 300 ft Agaya Gangai waterfall',
      'Yercaud Shevaroy silver-oak drives & Pagoda Point cliffs',
      'Traditional Cauvery coracle boat ride at Hogenakkal (inflow permitting)'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Salem', to_label: 'Kolli Hills (Semmedu via Karavalli)', distance_km_estimate: 88, duration_estimate: '~2 hrs 30 min', road_highway: 'Rasipuram–Karavalli–70 Hairpins', route_notes: 'Start ascent early morning with cool engine brakes & clear hairpins.' },
      { segment_order: 2, from_label: 'Kolli Hills', to_label: 'Yercaud via Salem Bypass', distance_km_estimate: 118, duration_estimate: '~3 hrs 15 min', road_highway: 'SH-188 Yercaud 20 Hairpins', route_notes: 'Smooth plains transfer between hill descents and ascents.' },
      { segment_order: 3, from_label: 'Yercaud', to_label: 'Hogenakkal via Toppur & Pennagaram', distance_km_estimate: 142, duration_estimate: '~3 hrs 30 min', road_highway: 'NH-44 to Toppur then Dharmapuri–Pennagaram State Road', route_notes: 'Check live Cauvery flood status prior to coracle boarding.' }
    ],
    days: [
      {
        day_number: 1,
        title: '70 Hairpins to Kolli Hills & Agaya Gangai Canyon',
        overnight_location: 'Semmedu, Kolli Hills',
        day_summary: 'Climb 70 continuous bends before noon, tackle the steep forest steps down to Agaya Gangai while legs are fresh, and unwind at Seekuparai cliff edge.',
        distance_km_estimate: 96,
        drive_time_estimate: '~2.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'kolli-hills-agaya-gangai', stop_name: 'Arapaleeswarar Temple & Agaya Gangai Falls', stop_category: 'waterfalls_rivers', arrival_note: '10:30 AM — Gate shuts late afternoon', duration_note: '3 hrs', activity_summary: 'Climb down 1,000+ steps to roaring Eastern Ghats cascade; allow ample time climbing back up.', map_query: 'Agaya Gangai Waterfalls, Kolli Hills, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'kolli-hills-agaya-gangai', stop_name: 'Seekuparai View Point & Vasalurpatty Boat House', stop_category: 'hill_stations', arrival_note: '04:30 PM', duration_note: '1.5 hrs', activity_summary: 'Evening sunset lookout over agricultural plains far below.', map_query: 'Seekuparai View Point, Kolli Hills, Tamil Nadu' }
        ]
      },
      {
        day_number: 2,
        title: 'Across Salem to Yercaud Coffee Slopes',
        overnight_location: 'Yercaud',
        day_summary: 'Descend Kolli Malai gently, skirt Salem plains, ascend Shevaroy Hill’s 20 wide hairpins into Yercaud, and browse Pagoda Point & Lady’s Seat.',
        distance_km_estimate: 125,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'yercaud-shevaroy-hills', stop_name: 'Yercaud Big Lake & Botanical Orchidarium', stop_category: 'family_sightseeing', arrival_note: '01:30 PM', duration_note: '2 hrs', activity_summary: 'Leisurely lakeside lunch and Shevaroy coffee tasting.', map_query: 'Yercaud Lake, Salem, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'yercaud-shevaroy-hills', stop_name: 'Pagoda Point & Servarayan Ridge', stop_category: 'hill_stations', arrival_note: '04:30 PM', duration_note: '1.5 hrs', activity_summary: 'Panoramic valley dusk across eastern slopes.', map_query: 'Pagoda Point, Yercaud, Tamil Nadu' }
        ]
      },
      {
        day_number: 3,
        title: 'Hogenakkal Cauvery Gorge & Coracles',
        overnight_location: 'Return toward Salem / Dharmapuri / Bengaluru',
        day_summary: 'Head northwest to Hogenakkal Gorge along the Cauvery border to ride official round coracles past thundering carbonatite canyon falls.',
        distance_km_estimate: 142,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'hogenakkal-falls-dharmapuri', stop_name: 'Hogenakkal Hanging Bridge & Coracle Jetty', stop_category: 'waterfalls_rivers', arrival_note: '10:30 AM — Confirm river open status', duration_note: '3 hrs', activity_summary: 'Licensed round-boat coracle tour through canyon spray & hanging walkway.', map_query: 'Hogenakkal Falls, Dharmapuri, Tamil Nadu' }
        ]
      }
    ],
    sources: [
      { title: 'Namakkal & Dharmapuri District Waterfall Guides', organization: 'Namakkal NIC / Dharmapuri NIC', url: 'https://namakkal.nic.in/tourist-place/kolli-hills/', source_type: 'official_portal', verified_at: '2026-11-30', notes: 'Checked waterfall afternoon cutoffs and Cauvery flow warning protocols.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-11-30',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: false,
    display_order: 6
  },
  {
    id: 'tn-itn-anamalai-topslip-valparai',
    slug: 'valparai-topslip-anamalai-rainforest-drive',
    title: 'Anamalai Topslip Reserve & Valparai 40-Hairpin Rainforest Loop',
    subtitle: 'Evergreen shola safaris, hornbill canopies & Lion-tailed Macaque tea highlands south of Coimbatore',
    theme: 'Wildlife Sanctuary, Tea Hills & Forest Drives',
    difficulty: 'Moderate',
    duration_days: 3,
    duration_nights: 2,
    starting_point: 'Coimbatore / Pollachi',
    ending_point: 'Pollachi / Coimbatore',
    total_distance_km_estimate: 260,
    total_duration_estimate: '3 Days · Slow forest-conservation pace',
    best_season: 'September to May',
    ideal_for: ['Wildlife Lovers', 'Birdwatchers', 'Nature Photographers'],
    primary_destination_slug: 'topslip-anamalai-tiger-reserve',
    districts_covered: ['Coimbatore'],
    overview: 'Centred inside the biodiverse Anamalai hills south of Pollachi, this 3-day circuit separates deep rainforest sanctuary walks at Topslip from the scenic 40-hairpin ascent onto the Valparai tea plateau, preventing rushed same-day ghat fatigue.',
    highlights: [
      'Authorized Topslip Forest Department van safari & Kariyan Shola trail',
      '40 numbered hairpins above Aliyar Reservoir & Monkey Falls',
      'Puthuthottam Lion-tailed Macaque habitat & Nallamudi Poonjolai valley',
      'Clean wildlife-safe daylight driving pacing'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Coimbatore', to_label: 'Topslip via Pollachi & Sethumadai', distance_km_estimate: 80, duration_estimate: '~2 hrs 15 min', road_highway: 'NH-83 to Pollachi then Sethumadai Forest Rd', route_notes: 'Check-post requires ATR booking/ID before 05:30 PM.' },
      { segment_order: 2, from_label: 'Topslip', to_label: 'Valparai via Anaimalai–Aliyar 40 Hairpins', distance_km_estimate: 78, duration_estimate: '~2 hrs 45 min', road_highway: 'SH-78 Valparai Ghat', route_notes: 'Pass Monkey Falls check-post ascending through cool tea cliffs.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Into Topslip Bamboo & Evergreen Reserve',
        overnight_location: 'Topslip / Sethumadai Eco-lodge',
        day_summary: 'Arrive from Coimbatore before midday, enter Sethumadai gate into Anamalai Tiger Reserve, and board the late-afternoon ATR safari.',
        distance_km_estimate: 82,
        drive_time_estimate: '~2.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'topslip-anamalai-tiger-reserve', stop_name: 'Topslip Sanctuary Visitor Centre & Afternoon Safari', stop_category: 'wildlife_nature', arrival_note: '01:00 PM', duration_note: '4 hrs', activity_summary: 'Observe gaur herds, Malabar Giant Squirrels, and spotted hornbills.', map_query: 'Topslip, Anamalai Tiger Reserve, Tamil Nadu' }
        ]
      },
      {
        day_number: 2,
        title: 'Guided Shola Walk & 40-Hairpin Ascent to Valparai',
        overnight_location: 'Valparai Tea Bungalow',
        day_summary: 'Complete morning Trek Tamil Nadu shola walk in Topslip, descend via Anaimalai to Aliyar Dam foothills, and climb all 40 scenic hairpins onto Valparai plateau.',
        distance_km_estimate: 86,
        drive_time_estimate: '~3 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'topslip-anamalai-tiger-reserve', stop_name: 'Kariyan Shola Guided Morning Trail', stop_category: 'trekking', arrival_note: '06:45 AM — Pre-book via trektamilnadu.com', duration_note: '2.5 hrs', activity_summary: 'Forest-ranger escorted evergreen shola walk.', map_query: 'Kariyan Shola, Topslip, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'valparai-tea-estates-shola', stop_name: 'Loam’s Viewpoint & Valparai Puthuthottam Forest Patch', stop_category: 'hill_stations', arrival_note: '03:00 PM', duration_note: '2.5 hrs', activity_summary: 'Quiet primate watching from estate roadside and tea slope sunset.', map_query: 'Valparai, Coimbatore, Tamil Nadu' }
        ]
      },
      {
        day_number: 3,
        title: 'Nallamudi Poonjolai Dawn & Coimbatore Descent',
        overnight_location: 'Tour concludes in Coimbatore',
        day_summary: 'Enjoy morning valley mists over Nallamudi tea gardens and Balaji Temple hills before gliding smoothly back down to Pollachi and Coimbatore.',
        distance_km_estimate: 112,
        drive_time_estimate: '~3 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'valparai-tea-estates-shola', stop_name: 'Nallamudi Poonjolai Viewpoint & Sholayar Spill', stop_category: 'adventure_outdoor', arrival_note: '07:30 AM', duration_note: '2.5 hrs', activity_summary: 'Sweeping south-facing Anamalai canyon ridge views.', map_query: 'Nallamudi Poonjolai Viewpoint, Valparai, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'valparai-tea-estates-shola', stop_name: 'Aliyar Dam Foothills & Coimbatore Airport Transfer', stop_category: 'family_sightseeing', arrival_note: '02:00 PM', duration_note: 'Descent drive', activity_summary: 'Finish smoothly via Pollachi by afternoon.', map_query: 'Coimbatore Junction, Tamil Nadu' }
        ]
      }
    ],
    sources: [
      { title: 'Anamalai Tiger Reserve & Valparai Forest Advisories', organization: 'Tamil Nadu Forest Department', url: 'https://www.atrpollachi.org/', source_type: 'official_portal', verified_at: '2026-11-30', notes: 'Aligned safari windows and Kariyan Shola guide rules cleanly.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-11-30',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: false,
    display_order: 7
  },
  {
    id: 'tn-itn-southern-tip-kmtr',
    slug: 'southern-tip-kanniyakumari-padmanabhapuram-manimuthar',
    title: 'Kanniyakumari Sangam, Timber Palace & KMTR Waterfalls',
    subtitle: 'India’s three-ocean headland, Asia’s largest wooden palace & misty Agasthyamalai evergreen cascades across Southern Tamil Nadu',
    theme: 'Southern Coast, Waterfalls & Wooden Heritage',
    difficulty: 'Easy',
    duration_days: 3,
    duration_nights: 2,
    starting_point: 'Tirunelveli or Thiruvananthapuram / Nagercoil',
    ending_point: 'Kanniyakumari / Nagercoil or Tirunelveli',
    total_distance_km_estimate: 270,
    total_duration_estimate: '3 Days · Deep South Green & Ocean Trail',
    best_season: 'October to February',
    ideal_for: ['Families', 'Heritage Travellers', 'Waterfall Explorers'],
    primary_destination_slug: 'kanniyakumari-triveni-sangam',
    districts_covered: ['Tirunelveli', 'Tenkasi', 'Kanniyakumari'],
    overview: 'Revealing the green southern Western Ghats foothills alongside India’s dramatic coastal tip, this itinerary pairs KMTR’s forest-ringed Manimuthar Falls and Courtallam foothills with Padmanabhapuram’s centuries-old timber palace (remembering Monday closure) and Kanniyakumari’s Triveni Sangam.',
    highlights: [
      'Forest-framed Manimuthar Falls inside KMTR foothills',
      'Courtallam cascades during cool Southwest/Northeast Saral seasons',
      'Barefoot walk through rosewood galleries at Padmanabhapuram Palace',
      'Poompuhar ferry crossing to Vivekananda Rock & Thiruvalluvar Statue'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Tirunelveli', to_label: 'Manimuthar Falls & Courtallam foothills', distance_km_estimate: 92, duration_estimate: '~2 hrs 15 min', road_highway: 'Ambasamudram–Papanasam–Tenkasi Belt', route_notes: 'Lush paddy plains skirting Agasthyamalai wall.' },
      { segment_order: 2, from_label: 'Tirunelveli / Nagercoil foothills', to_label: 'Padmanabhapuram Palace & Kanniyakumari', distance_km_estimate: 98, duration_estimate: '~2 hrs 15 min', road_highway: 'NH-44 & NH-66', route_notes: 'Plan Padmanabhapuram strictly Tue–Sun (closed Mondays).' }
    ],
    days: [
      {
        day_number: 1,
        title: 'KMTR Buffer Waterfalls & Pothigai Hills Belt',
        overnight_location: 'Tirunelveli / Ambasamudram',
        day_summary: 'Start from Tirunelveli into the verdant Tamiraparani basin for Manimuthar Dam & waterfall mornings, continuing north toward Courtallam’s foothill cascades when flowing.',
        distance_km_estimate: 105,
        drive_time_estimate: '~2.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'manimuthar-falls-kmtr', stop_name: 'Manimuthar Falls & Dam, Tirunelveli', stop_category: 'waterfalls_rivers', arrival_note: '08:30 AM — Before KMTR cutoff', duration_note: '2.5 hrs', activity_summary: 'Clear evergreen pool & KMTR valley viewpoints.', map_query: 'Manimuthar Falls, Tirunelveli, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'courtallam-main-falls-tenkasi', stop_name: 'Courtallam Peraruvi & Chitrasabha, Tenkasi', stop_category: 'waterfalls_rivers', arrival_note: '02:00 PM', duration_note: '2 hrs', activity_summary: 'Browse historic Chitrasabha murals and misty waterfall precincts.', map_query: 'Courtallam Main Falls, Tenkasi, Tamil Nadu' }
        ]
      },
      {
        day_number: 2,
        title: 'Padmanabhapuram Timber Palace & Sunset Sangam',
        overnight_location: 'Kanniyakumari',
        day_summary: 'Travel south down NH-44 to Veli Hills for Padmanabhapuram’s exquisite wooden palace (Tue–Sun), reaching Kanniyakumari’s Triveni shore for simultaneous twilight hues.',
        distance_km_estimate: 118,
        drive_time_estimate: '~2 hrs 45 min',
        stops: [
          { stop_order: 1, destination_slug: 'padmanabhapuram-wooden-palace', stop_name: 'Padmanabhapuram Wooden Palace, Thuckalay', stop_category: 'heritage_forts', arrival_note: '10:30 AM — Closed Mondays', duration_note: '2.5 hrs', activity_summary: 'Explore rosewood ceilings, glossy black floors, and clock tower courtyard.', map_query: 'Padmanabhapuram Palace, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'kanniyakumari-triveni-sangam', stop_name: 'Triveni Sangam & Vattakottai Sea Fort', stop_category: 'beaches_coastal', arrival_note: '04:30 PM', duration_note: '2 hrs', activity_summary: 'Watch ocean waves converge along southern headland.', map_query: 'Sunset View Point, Kanniyakumari, Tamil Nadu' }
        ]
      },
      {
        day_number: 3,
        title: 'Triveni Sunrise & Vivekananda Rock Ferry',
        overnight_location: 'Departure via Kanniyakumari / Nagercoil / Thiruvananthapuram',
        day_summary: 'Catch first light over the Bay of Bengal at dawn, board the early Poompuhar ferry across to Vivekananda Rock Memorial & Thiruvalluvar Statue, and visit Bhagavathy Amman Shrine.',
        distance_km_estimate: 25,
        drive_time_estimate: '~30 min local',
        stops: [
          { stop_order: 1, destination_slug: 'kanniyakumari-triveni-sangam', stop_name: 'Vivekananda Rock Memorial Ferry & Bhagavathy Amman', stop_category: 'temples_pilgrimage', arrival_note: '06:00 AM Sunrise then 08:00 AM Ferry', duration_note: '3.5 hrs', activity_summary: 'Cross sea swells by boat to stand on southern granite islets.', map_query: 'Vivekananda Rock Memorial Ferry, Kanniyakumari, Tamil Nadu' }
        ]
      }
    ],
    sources: [
      { title: 'KMTR & Kanniyakumari Official Advisories', organization: 'TN Forest Dept. / Kanniyakumari NIC / Tenkasi NIC', url: 'https://kanniyakumari.nic.in/tourism/', source_type: 'official_portal', verified_at: '2026-11-30', notes: 'Verified Monday palace closure and KMTR waterfall timings.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-11-30',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: false,
    display_order: 8
  },
  {
    id: 'tn-itn-citadels-mangroves-coromandel',
    slug: 'east-coast-gingee-pichavaram-tranquebar-explorer',
    title: 'Citadels, Sacred Hills & Coromandel Mangrove Coast',
    subtitle: 'Hike Gingee’s granite ramparts, circumambulate Arunachala Hill, row through Pichavaram mangroves & walk Tranquebar’s 1620 Danish fort',
    theme: 'Forts, Mangroves & Quiet Heritage Coast',
    difficulty: 'Moderate',
    duration_days: 3,
    duration_nights: 2,
    starting_point: 'Chennai or Vellore / Tindivanam',
    ending_point: 'Thanjavur / Trichy / Pondicherry exit',
    total_distance_km_estimate: 365,
    total_duration_estimate: '3 Days · Offbeat Northern & Delta Coromandel',
    best_season: 'November to February',
    ideal_for: ['Offbeat Explorers', 'Hikers', 'Heritage & Ecology Fans'],
    primary_destination_slug: 'pichavaram-mangrove-forest',
    districts_covered: ['Vellore', 'Tiruvannamalai', 'Villupuram', 'Cuddalore', 'Mayiladuthurai'],
    overview: 'Built for travellers seeking beyond-the-brochure Tamil Nadu, this north-to-south interior-then-coast expedition links Vellore’s moat fort, Tiruvannamalai’s Girivalam mountain & Gingee’s dramatic hill climb straight out to serene Chidambaram mangroves and Tranquebar’s Danish sea bastion.',
    highlights: [
      'Granite battlements at Vellore Fort & Rajagiri climb at Gingee Fort',
      'Sunrise Girivalam atmosphere beneath Arunachaleswarar gopurams',
      'Silent hand-rowed canal gliding inside Pichavaram Mangrove islands',
      '1620 CE Fort Dansborg overlooking quiet Tharangambadi sands'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Vellore', to_label: 'Tiruvannamalai', distance_km_estimate: 86, duration_estimate: '~2 hrs', road_highway: 'SH-9 / Polur Highway', route_notes: 'Smooth green agricultural plains skirted by Javadi hills.' },
      { segment_order: 2, from_label: 'Tiruvannamalai', to_label: 'Gingee Fort then Pichavaram (via Villupuram–Chidambaram)', distance_km_estimate: 168, duration_estimate: '~4 hrs', road_highway: 'NH-77 & NH-32 Coastal Spur', route_notes: 'Hike Gingee early morning before midday granite heat.' },
      { segment_order: 3, from_label: 'Pichavaram', to_label: 'Tharangambadi (Tranquebar)', distance_km_estimate: 56, duration_estimate: '~1 hr 20 min', road_highway: 'NH-32 Poompuhar–Tranquebar Coast Road', route_notes: 'Direct scenic Coromandel delta drive.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Vellore Granite Moat to Tiruvannamalai Twilight',
        overnight_location: 'Tiruvannamalai',
        day_summary: 'Morning walk across Vellore Fort ramparts & Jalakandeswarar sculptures, driving south past Polur to settle below Arunachala Hill for evening lamp-lit darshan.',
        distance_km_estimate: 92,
        drive_time_estimate: '~2.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'vellore-fort-jalakandeswarar', stop_name: 'Vellore Fort & Jalakandeswarar Temple', stop_category: 'heritage_forts', arrival_note: '09:00 AM', duration_note: '2.5 hrs', activity_summary: 'Stroll perimeter bastion ramparts & fort museum.', map_query: 'Vellore Fort, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'arunachaleswarar-temple-girivalam-tiruvannamalai', stop_name: 'Arunachaleswarar Temple & Girivalam Footpath', stop_category: 'temples_pilgrimage', arrival_note: '04:30 PM', duration_note: '2.5 hrs', activity_summary: 'Evening courtyard walk and gentle foothills twilight.', map_query: 'Arunachaleswarar Temple, Tiruvannamalai, Tamil Nadu' }
        ]
      },
      {
        day_number: 2,
        title: 'Gingee Fort Morning Ascent & Pichavaram Mangroves',
        overnight_location: 'Chidambaram / Pichavaram Edge',
        day_summary: 'Ascend Gingee’s Rajagiri citadel in crisp early hours, then drive east across Cuddalore backwaters for late-afternoon TTDC rowboat canals inside Pichavaram.',
        distance_km_estimate: 168,
        drive_time_estimate: '~4 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'gingee-fort-villupuram', stop_name: 'Gingee Fort (Rajagiri Citadel Climb)', stop_category: 'trekking', arrival_note: '07:30 AM — Start before noon heat', duration_note: '2.5 hrs', activity_summary: 'Climb granite stairs to summit granaries & drawbridge.', map_query: 'Gingee Fort, Villupuram, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'pichavaram-mangrove-forest', stop_name: 'Pichavaram Mangrove Forest Backwaters', stop_category: 'wildlife_nature', arrival_note: '03:00 PM — Before 05:00 PM jetty close', duration_note: '2 hrs', activity_summary: 'Silent narrow-canal rowboat glide beneath dense mangrove arches.', map_query: 'Pichavaram Mangrove Forest Boat House, Cuddalore, Tamil Nadu' }
        ]
      },
      {
        day_number: 3,
        title: 'Tranquebar’s Singing Waves & Fort Dansborg',
        overnight_location: 'Onward to Mayiladuthurai / Thanjavur / Trichy',
        day_summary: 'Cruise coastal delta roads south to Tharangambadi’s historic Danish Fort Dansborg (check Friday closure), walk King Street lanes, and link easily onward to Thanjavur or Trichy.',
        distance_km_estimate: 65,
        drive_time_estimate: '~1.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'tranquebar-fort-dansborg', stop_name: 'Fort Dansborg & King Street, Tharangambadi', stop_category: 'heritage_forts', arrival_note: '09:30 AM — Closed Fridays', duration_note: '2.5 hrs', activity_summary: 'Explore maritime museum exhibits & quiet Coromandel sea breezes.', map_query: 'Fort Dansborg, Tharangambadi, Tamil Nadu' }
        ]
      }
    ],
    sources: [
      { title: 'Vellore, Villupuram & TTDC Pichavaram Backwaters Guide', organization: 'Tamil Nadu Tourism / NIC Portals', url: 'https://www.tamilnadutourism.tn.gov.in/destinations/pichavaram', source_type: 'official_portal', verified_at: '2026-11-30', notes: 'Checked Fort Dansborg Friday closure & Pichavaram TTDC boating window.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-11-30',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: false,
    display_order: 9
  },
  {
    id: 'tn-itn-grand-tamil-nadu-expedition',
    slug: 'grand-tamil-nadu-heritage-hills-coast-expedition',
    title: 'Grand Tamil Nadu Overland Loop (Coast, Chola, Hills & Wildlife)',
    subtitle: 'Seven-day showcase stitching Mamallapuram, Pichavaram, Thanjavur, Madurai, Kodaikanal & the Nilgiris in seamless unidirectional progression',
    theme: 'Complete State Showcase',
    difficulty: 'Easy',
    duration_days: 7,
    duration_nights: 6,
    starting_point: 'Chennai',
    ending_point: 'Coimbatore (open-jaw return avoids backtracking)',
    total_distance_km_estimate: 960,
    total_duration_estimate: '7 Days · Unidirectional Coast-to-Ghats Arc',
    best_season: 'November to February',
    ideal_for: ['First-Time State Explorers', 'Extended Holidays', 'Families & Diaspora Groups'],
    primary_destination_slug: 'shore-temple-mahabalipuram',
    districts_covered: ['Chennai', 'Chengalpattu', 'Cuddalore', 'Thanjavur', 'Madurai', 'Dindigul', 'Nilgiris', 'Coimbatore'],
    overview: 'Engineered as an open-jaw unidirectional journey flying into Chennai and exiting from Coimbatore so you never retrace highways: start along UNESCO Coromandel temples and mangrove canals, move inland across the Chola heartland & Madurai, rise into Kodaikanal’s cool sholas, and finish atop the Nilgiri Biosphere.',
    highlights: [
      'Coast-to-hill-station transition from sea level to 2,637 m Doddabetta Peak',
      'Two UNESCO heritage clusters: Mamallapuram & Thanjavur Big Temple',
      'Pichavaram mangrove rowboats & Madurai Meenakshi dawn tour',
      'Kodaikanal Palani ridge + Nilgiri Mountain Railway sector to Ooty'
    ],
    route_segments: [
      { segment_order: 1, from_label: 'Chennai', to_label: 'Mamallapuram then Pichavaram/Chidambaram', distance_km_estimate: 215, duration_estimate: '~4.5 hrs', road_highway: 'ECR (SH-49) & NH-32', route_notes: 'Straight coastal express corridor south.' },
      { segment_order: 2, from_label: 'Pichavaram', to_label: 'Thanjavur via Gangaikonda Cholapuram', distance_km_estimate: 118, duration_estimate: '~2 hrs 45 min', road_highway: 'NH-81 & NH-36', route_notes: 'Chola heartland crossing.' },
      { segment_order: 3, from_label: 'Thanjavur', to_label: 'Madurai', distance_km_estimate: 185, duration_estimate: '~3 hrs 30 min', road_highway: 'NH-38 / Trichy Bypass / NH-38', route_notes: 'Clean flat highway arrival by afternoon.' },
      { segment_order: 4, from_label: 'Madurai', to_label: 'Kodaikanal', distance_km_estimate: 118, duration_estimate: '~3 hrs 15 min', road_highway: 'Batlagundu–Kodaikanal Ghat Road', route_notes: 'Cool mountain climb from plains to 2,133 m.' },
      { segment_order: 5, from_label: 'Kodaikanal', to_label: 'Coonoor / Ooty via Palani–Pollachi–Mettupalayam', distance_km_estimate: 255, duration_estimate: '~6.5 hrs full transition day', road_highway: 'Palani Ghat → Pollachi → Coimbatore Bypass → NH-181', route_notes: 'Break for lunch around Pollachi before Nilgiris e-Pass check-post.' }
    ],
    days: [
      {
        day_number: 1,
        title: 'Chennai Arrival & Mamallapuram UNESCO Shore',
        overnight_location: 'Mahabalipuram',
        day_summary: 'Touch down in Chennai and cruise directly south along ECR to catch golden light on Shore Temple and Pancha Rathas.',
        distance_km_estimate: 58,
        drive_time_estimate: '~1.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'shore-temple-mahabalipuram', stop_name: 'Shore Temple & Pancha Rathas, Mahabalipuram', stop_category: 'heritage_forts', arrival_note: '04:00 PM', duration_note: '2 hrs', activity_summary: 'Evening sea breezes across Pallava granite carvings.', map_query: 'Shore Temple, Mahabalipuram, Tamil Nadu' }
        ]
      },
      {
        day_number: 2,
        title: 'Pichavaram Mangrove Canals & Gangaikonda Cholapuram to Thanjavur',
        overnight_location: 'Thanjavur',
        day_summary: 'Row quiet morning canals through Pichavaram mangroves near Chidambaram, tour Gangaikonda Cholapuram en route, and reach Thanjavur for lit evening temple spires.',
        distance_km_estimate: 245,
        drive_time_estimate: '~5.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'pichavaram-mangrove-forest', stop_name: 'Pichavaram Mangrove Forest, Cuddalore', stop_category: 'wildlife_nature', arrival_note: '09:30 AM', duration_note: '2 hrs', activity_summary: 'Guided canoe row through shaded mangrove creeks.', map_query: 'Pichavaram Mangrove Forest, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'gangaikonda-cholapuram', stop_name: 'Gangaikonda Cholapuram Temple', stop_category: 'heritage_forts', arrival_note: '02:00 PM', duration_note: '1.5 hrs', activity_summary: 'Admire Chola sandstone reliefs before delta drive to Thanjavur.', map_query: 'Gangaikonda Cholapuram Temple, Tamil Nadu' }
        ]
      },
      {
        day_number: 3,
        title: 'Brihadeeswarar Dawn & Madurai Arrival',
        overnight_location: 'Madurai',
        day_summary: 'Visit Thanjavur Big Temple & Maratha Palace at opening hours, then cruise southwest across Trichy plains to Madurai.',
        distance_km_estimate: 185,
        drive_time_estimate: '~3.5 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'thanjavur-brihadeeswarar-temple', stop_name: 'Thanjavur Brihadeeswarar Temple & Palace', stop_category: 'temples_pilgrimage', arrival_note: '07:00 AM', duration_note: '3 hrs', activity_summary: 'Uncrowded morning hours inside Chola Big Temple precinct.', map_query: 'Brihadeeswarar Temple, Thanjavur, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'madurai-meenakshi-amman-temple', stop_name: 'Meenakshi Sundareswarar Temple, Madurai', stop_category: 'temples_pilgrimage', arrival_note: '05:00 PM', duration_note: '2 hrs', activity_summary: 'Evening gopuram darshan & Vaigai cultural quarter.', map_query: 'Meenakshi Amman Temple, Madurai, Tamil Nadu' }
        ]
      },
      {
        day_number: 4,
        title: 'Madurai Morning to Kodaikanal Mist Hills',
        overnight_location: 'Kodaikanal',
        day_summary: 'Visit Thirumalai Nayakkar Mahal in morning before climbing Silver Cascade up into Kodaikanal’s cool pine slopes.',
        distance_km_estimate: 120,
        drive_time_estimate: '~3.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'kodaikanal-palani-hills', stop_name: 'Coaker’s Walk & Kodaikanal Lake', stop_category: 'hill_stations', arrival_note: '03:00 PM', duration_note: '2.5 hrs', activity_summary: 'Relax beside calm mountain water & evening lake mist.', map_query: 'Kodaikanal Lake, Tamil Nadu' }
        ]
      },
      {
        day_number: 5,
        title: 'Palani Ridge Morning to Coonoor Foothills',
        overnight_location: 'Coonoor / Ooty',
        day_summary: 'Early visit to Kodaikanal Pillar Rocks, descend north past Palani Hills across Pollachi plains, and rise into Coonoor tea estates before twilight.',
        distance_km_estimate: 255,
        drive_time_estimate: '~6.2 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'kodaikanal-palani-hills', stop_name: 'Pillar Rocks Morning Mist', stop_category: 'trekking', arrival_note: '07:30 AM', duration_note: '1 hr', activity_summary: 'Quick crisp morning halt prior to western highway transit.', map_query: 'Pillar Rocks, Kodaikanal, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'coonoor-nilgiri-mountain-railway', stop_name: 'Coonoor Heritage Station Evening Arrival', stop_category: 'hill_stations', arrival_note: '04:30 PM — Clear Nilgiris e-Pass', duration_note: 'Check-in', activity_summary: 'Unwind in Nilgiri tea garden country.', map_query: 'Coonoor, Nilgiris, Tamil Nadu' }
        ]
      },
      {
        day_number: 6,
        title: 'Nilgiris Peaks, Gardens & Botanical Heritage',
        overnight_location: 'Udhagamandalam (Ooty)',
        day_summary: 'Enjoy UNESCO Nilgiri Mountain Railway ride between Coonoor & Ooty, climb Doddabetta Peak (2,637 m), and explore Ooty Botanical Garden.',
        distance_km_estimate: 38,
        drive_time_estimate: '~1.5 hrs local ridges',
        stops: [
          { stop_order: 1, destination_slug: 'coonoor-nilgiri-mountain-railway', stop_name: 'Sim’s Park & NMR Coonoor–Ooty Heritage Sector', stop_category: 'heritage_forts', arrival_note: '08:30 AM', duration_note: '2.5 hrs', activity_summary: 'Historic cog-and-adhesion hill railway sector arrival into Ooty.', map_query: 'Ooty Railway Station, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'doddabetta-peak-nilgiris', stop_name: 'Doddabetta Peak & Ooty Botanical Garden', stop_category: 'trekking', arrival_note: '01:30 PM', duration_note: '3 hrs', activity_summary: 'High summit ridge outlook followed by terraced conservatory lawns.', map_query: 'Doddabetta Peak, Ooty, Tamil Nadu' }
        ]
      },
      {
        day_number: 7,
        title: 'Kotagiri Falls Descent to Coimbatore Exit',
        overnight_location: 'Trip concludes at Coimbatore Airport / Junction',
        day_summary: 'Drive out east along scenic Kotagiri ridge pausing at Catherine Falls overlook before gliding calmly down via Mettupalayam directly to Coimbatore Airport/Junction.',
        distance_km_estimate: 105,
        drive_time_estimate: '~3 hrs',
        stops: [
          { stop_order: 1, destination_slug: 'kotagiri-catherine-falls', stop_name: 'Catherine Falls Ridge Overlook, Kotagiri', stop_category: 'waterfalls_rivers', arrival_note: '09:30 AM', duration_note: '1 hr', activity_summary: 'Final tea-ridge pause over rushing cascade.', map_query: 'Catherine Falls View Point, Kotagiri, Tamil Nadu' },
          { stop_order: 2, destination_slug: 'ooty-botanical-garden-udhagamandalam', stop_name: 'Coimbatore International Airport / Rail Terminus', stop_category: 'family_sightseeing', arrival_note: '01:00 PM', duration_note: 'Departure', activity_summary: 'Clean afternoon departure without retracing east-coast roads.', map_query: 'Coimbatore International Airport, Tamil Nadu' }
        ]
      }
    ],
    sources: [
      { title: 'Tamil Nadu Tourism 7-Day Grand Arc Benchmark', organization: 'Tamil Nadu Tourism / TTDC', url: 'https://www.tamilnadutourism.tn.gov.in/', source_type: 'research_reference', verified_at: '2026-11-30', notes: 'Synthesized state-wide open-jaw arc connecting coast, delta, southern interior & Western Ghats.' }
    ],
    verification_status: 'verified',
    last_verified_at: '2026-11-30',
    pricing_status: 'coming_soon',
    booking_enabled: false,
    publication_status: 'published',
    featured: true,
    display_order: 10
  }
];

function hydrateItinerary(itn) {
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

export const TAMIL_NADU_ITINERARIES = RAW_ITINERARIES.map(hydrateItinerary);

export function getTamilNaduItineraryBySlug(slug) {
  return TAMIL_NADU_ITINERARIES.find((i) => i.slug === slug) || null;
}

export function getTamilNaduItinerariesForDestination(destinationSlug) {
  if (!destinationSlug) return [];
  return TAMIL_NADU_ITINERARIES.filter(
    (itn) =>
      itn.primary_destination_slug === destinationSlug ||
      (itn.days || []).some((d) => (d.stops || []).some((s) => s.destination_slug === destinationSlug))
  );
}

// Trek & trip catalogue — the published content of the existing site.
// Moved verbatim out of components/FeaturedTreks.jsx (Sector 01) so the
// homepage cards, search results and detail view all read one source.
//
// VERIFICATION: numeric facts (altitude, distance, duration) were never
// independently verified. They are carried over as-is and must be
// reviewed in the CONTENT_DESTINATIONS sector before being treated as fact.
// Admin overrides from the Supabase `treks` table are merged on top at
// runtime (see lib/catalog.js → useLiveTreks).

export const IMG = {
  sunrise: '/images/web/hero-sunrise-1600.webp',
  ridge: '/images/web/ridge-peak-1600.webp',
  cliff: '/images/web/cliff-summit-1600.webp',
  cliffMist: '/images/web/cliff-mist-1600.webp',
  green: '/images/web/green-ridge-1600.webp',
  fall: '/images/web/waterfall-1600.webp',
  sky: '/images/web/blue-sky-ridge-1600.webp',
  stream: '/images/web/forest-stream-1600.webp',
  misty: '/images/web/misty-trees-1600.webp',
  mistRidge: '/images/web/mist-ridge-1600.webp',
  mistPeak: '/images/web/mist-peak-1600.webp',
  sholaCreek: '/images/web/shola-creek-1600.webp',
  trailClimb: '/images/web/trail-climb-1600.webp',
  ctaMist: '/images/web/cta-mist-1600.webp',
  sunset: '/images/web/sunset-trekker-1600.webp',
  valley: '/images/web/kumara-valley-1600.webp',
  twinFalls: '/images/web/twin-falls-1600.webp',
  river: '/images/web/river-crossing-1600.webp',
  nightStars: '/images/web/activity-night-stars-1600.webp',
  camping: '/images/web/activity-camping-1600.webp',
  groupTrek: '/images/web/activity-group-trek-1600.webp',
  kalasa: '/images/web/kalasa-front-view-1600.webp',
  kalasaBridge: '/images/web/hanging-bridge-in-kalasa-1-1600.webp',
  horanadu: '/images/web/horanadu-temple-view-1600.webp',
  paragliding: '/images/web/activity-paragliding-1600.webp',
  gokarnaCoast: '/images/treks/gokarna.jpg',
  manaliSnow: '/images/treks/manali.jpg',
  keralaHills: '/images/destinations/kerala.jpg'
};

export const TREKS = [
  {
    id: 'kudremukh',
    name: 'Kudremukh Trek',
    region: 'Chikmagalur · Karnataka',
    image: IMG.ridge,
    duration: '2 Days',
    difficulty: 'Moderate',
    altitude: '1,894 m',
    distance: '22 km',
    bestSeason: 'Sept–Feb',
    fromBangalore: '330 km',
    tag: 'Where the ridge meets the sky.',
    story: [
      'Kudremukh rises through layers of rolling grasslands, cloud forests, hidden streams, and mist-covered ridgelines. Every trail feels untouched — silent except for the sound of wind moving through the Western Ghats.',
      'You cross seven hills before the summit reveals itself. By then the valley has filled with cloud, and the only sound left is your own breath.',
      'This is the trek that began it all for us. Two days in, you understand why.'
    ],
    highlights: [
      'Seven rolling hills, shola cloud-forests, and stream crossings on the way to the summit',
      'Inside Kudremukh National Park — one of the Western Ghats\' last unbroken biodiversity belts',
      'The classic "horse-face" silhouette at 1,894 m — visible from the ridge before you reach it',
      'Homestay night in Mullodi village — home-cooked meals, no rough camping',
      'Sunrise viewpoint walk on Sunday morning before departure'
    ],
    itinerary: [
      { day: 'Day 0 · Friday', title: 'Departure', items: ['9:30 PM pickup from Majestic, Bangalore', 'Overnight drive via Samse Tea Estate & Horanadu temple', 'Reach Kalasa/Mullodi homestay by 6 AM'] },
      { day: 'Day 1 · Saturday', title: 'Summit Day', items: ['Breakfast at the homestay', 'Jeep ride to Mullodi trek base', 'Begin trek 7:30 AM through shola forest', 'Cross 7 rolling hills, grasslands & streams', 'Packed lunch at the summit', 'After having lunch, descent starts', 'Reach base by 5:30 PM', 'Homestay dinner + bonfire'] },
      { day: 'Day 2 · Sunday', title: 'Sunrise & Return', items: ['6 AM sunrise viewpoint walk', 'Homestay breakfast', 'Depart 10 AM', 'Reach Bangalore overnight'] }
    ]
  },
  {
    id: 'kodachadri',
    name: 'Kodachadri Trek',
    region: 'Shimoga · Karnataka',
    image: IMG.sunrise,
    duration: '2 Days',
    difficulty: 'Moderate',
    altitude: '1,343 m',
    distance: '18 km',
    bestSeason: 'Oct–Feb',
    fromBangalore: '410 km',
    tag: 'Sunset peak of the Sahyadris.',
    highlights: [
      'Sarvajna Peetha — Adi Shankaracharya\'s meditation spot',
      'Hidlumane Falls mid-route swim stop',
      'Spectacular sunset over the Arabian Sea',
      'Open-jeep return ride (the "dangerously awesome" jeep trek)',
      'Mookambika Wildlife Sanctuary trails'
    ],
    itinerary: [
      { day: 'Day 0 · Friday', title: 'Departure', items: ['10 PM pickup from Bangalore', 'Overnight transit to Kollur base'] },
      { day: 'Day 1 · Saturday', title: 'Trek to Summit', items: ['7 AM arrive at Nittur / Karigatte base', 'Breakfast + brief', 'Trek begins 8 AM via dense shola', 'Hidlumane Falls swim break', 'Reach Sarvajna Peetha by 3 PM', 'Sunset at Kodachadri peak', 'Homestay night at Kattinakaru'] },
      { day: 'Day 2 · Sunday', title: 'Descent & Return', items: ['Breakfast at homestay', 'Open-jeep descent down the ghat road', 'Lunch at Hosanagara', 'Reach Bangalore by 10 PM'] }
    ]
  },
  {
    id: 'tadiandamol',
    name: 'Tadiandamol Trek',
    region: 'Coorg · Karnataka',
    image: IMG.green,
    duration: '1 Day',
    difficulty: 'Moderate',
    altitude: '1,748 m',
    distance: '12 km',
    bestSeason: 'Oct–Mar',
    fromBangalore: '265 km',
    tag: "Coorg's highest peak. Second-highest in Karnataka.",
    highlights: [
      'Nalknad Palace start (historic Haleri dynasty fort)',
      'Coffee estate trails into shola forests',
      'Mist-laden grasslands near the summit',
      'Panoramic views of Coorg coffee country',
      'Doable as a single-day Bangalore weekend'
    ],
    itinerary: [
      { day: 'Friday Night', title: 'Departure', items: ['10:30 PM pickup from Bangalore'] },
      { day: 'Saturday', title: 'Summit & Return', items: ['6 AM reach Kakkabe base', 'Breakfast at homestay', 'Drive to Nalknad Palace, trek begins 7:30 AM', 'Climb through coffee estates → shola forests → grasslands', 'Summit by 11 AM (~3 hr climb), lunch + photos on top', 'After having lunch, descent starts', 'Reach base by 3 PM', 'Coffee at the estate, depart 5 PM', 'Reach Bangalore by 1 AM'] }
    ]
  },
  {
    id: 'kumara-parvatha',
    name: 'Kumara Parvatha Trek',
    region: 'Kukke Subramanya · Karnataka',
    image: IMG.valley,
    duration: '2 Days',
    difficulty: 'Tough',
    altitude: '1,712 m',
    distance: '26 km',
    bestSeason: 'Oct–Feb',
    fromBangalore: '285 km',
    tag: "South India's toughest forest climb.",
    highlights: [
      'Kukke Subramanya Temple (Naga shrine) at the base',
      'Bhattara Mane — legendary trekker\'s homestay (mandatory food stop)',
      'Kallu Mantapa viewpoint',
      'Twin summit: Shesha Parvatha → Kumara Parvatha',
      'Steepest, most relentless climb in South India'
    ],
    itinerary: [
      { day: 'Day 0 · Friday', title: 'Departure', items: ['9 PM pickup from Bangalore'] },
      { day: 'Day 1 · Saturday', title: 'Climb to Bhattara Mane', items: ['6 AM reach Kukke Subramanya', 'Breakfast + forest permits', 'Start trek 8 AM (7 km steep forest climb)', 'Reach Bhattara Mane homestay by 1 PM', 'Lunch at Bhattara Mane (the famous meal)', 'After having lunch, rest + view Shesha Parvatha', 'Optional sunset at Kallu Mantapa viewpoint', 'Camp / rest house night near Shesha base'] },
      { day: 'Day 2 · Sunday', title: 'Summit Push & Descent', items: ['4 AM start with headlamps', 'Sunrise on Shesha Parvatha', '3 km summit push to Kumara Parvatha peak', 'Packed breakfast on the summit', 'After having lunch on top, descent starts', 'Long 10 km descent back to Kukke', 'Late lunch at base, depart 5 PM'] }
    ]
  },
  {
    id: 'netravati',
    name: 'Netravati Peak Trek',
    region: 'Samse · Karnataka',
    image: IMG.cliffMist,
    duration: '2 Days',
    difficulty: 'Difficult',
    altitude: '1,513 m',
    distance: '20 km',
    bestSeason: 'Aug–Feb',
    fromBangalore: '320 km',
    tag: 'Where clouds spill over the cliff.',
    highlights: [
      '30-min complimentary open-jeep ride from homestay to the trek base — your rugged Ghats welcome',
      'Experienced trek lead with every batch — small-group pacing, real safety, personalised attention',
      'Comfortable tent stay (double / triple sharing) with mattresses + sleeping bags',
      'Pick your package — Trek-only or Trek + Bangalore transport. Camping, meals, permits & jeep ride included in both',
      'Cross through Kudremukh National Park — shola grasslands, perennial streams, ridge walks, 1,520 m summit'
    ],
    included: ['Transport', 'Meals', 'Sightseeing', 'Permits', 'Trek Lead', 'Stay', 'Trekking', 'Cashback'],
    pickupPoints: [
      { name: 'Indiranagar', detail: 'KFC Road', time: '9:00–9:20 PM' },
      { name: 'Domlur', detail: 'Union Bank', time: '9:30–9:40 PM' },
      { name: 'Yeshwantpur', detail: 'Metro Station entrance', time: '9:20–9:30 PM' },
      { name: 'Goraguntepalya', detail: 'People Tree Hospitals', time: '10:45–10:50 PM' }
    ],
    thingsToCarry: [
      'Trekking shoes', 'Warm layers', 'Raincoat / rain cover', 'Backpack (waterproof lined)',
      'Head torch + spare batteries', 'LED torch', 'Personal medical kit', 'Mosquito repellent',
      'Water bottle / hydration pack', 'Extra clothes', 'Comfortable clothes', 'Towel',
      'Camera', 'Power bank', 'Sunscreen (SPF 40+)', 'Valid photo ID'
    ],
    knowBeforeYouGo: [
      'Every trekker must e-sign the Trekking Acknowledgement & Terms form (emailed right after booking) before departure',
      'Itinerary may shift between exploration day and trek day based on weather, permits, or on-ground conditions. Total distance, meal plan, and return timing stay the same.',
      'Bus is non-AC with push-back seats — boarding is first-come, first-served. Confirmed pickup times are shared 4–6 hours before departure.',
      'Meals are simple South-Indian homestyle (vegetarian by default). Dietary restrictions / allergies must be flagged 48 hours before departure.',
      'Homestay rooms are shared (4–6 trekkers per room) with shared washrooms on vacancy basis.',
      'Optional tent stay on the homestay rooftop with mattress — may be cancelled by the trek lead in case of heavy rain or logistical reasons.',
      'Complimentary jeep segments are offered, but we hold no liability for route changes, delays, or cancellations due to weather or road conditions.',
      'Jeep seating is open-air on rough terrain — expect dust, bumps, and full exposure to the elements.',
      'Carry valid photo ID at all times — forest staff may deny entry for prohibited items or missing documents (no refunds or alternates in such cases).',
      'Trek pace and descent timings are set by the lead based on terrain, weather, group fitness, and visibility.',
      'Bring your own protective gear — sturdy footwear, raincoat, hydration pack, energy snacks.',
      'Monsoon treks come with risks — slippery trails and leeches are common. Follow the lead\'s instructions at all times.',
      'Expected return to Bangalore is between Sunday midnight and 5 AM. Traffic, roadworks, or toll delays may extend this — no refunds for late arrivals.',
      'Loss, theft, or damage to personal belongings is the participant\'s responsibility — we are not liable for items left unattended in campsites or vehicles.',
      'Mid-journey cancellation (weather / official notice) — an alternate weekend trek will be arranged.',
      'Pre-departure cancellation (before the bus leaves) — choose another available trek the same date, reschedule, or take a full wallet refund.',
      'Anthariksha Trekkers acts as a facilitator between you and independent service providers (homestay, transport, jeep). We are not liable for injury, illness, delay, loss, or dissatisfaction arising from external factors.'
    ],
    faqs: [
      {
        q: 'Is the Netravati trek difficult?',
        a: 'Easy to moderate. There are no extreme sections, but you\'ll cross steep ascents, uneven terrain, and ridge walks. Sturdy trekking shoes and a trekking pole are strongly recommended.'
      },
      {
        q: 'How long is the Netravathi Peak trek?',
        a: 'About 13–14 km of actual trekking spread over 2 nights and 1 main trekking day. The route starts from the edge of Kudremukh National Park and climbs through dense forest, valleys, and waterfalls before reaching the summit.'
      },
      {
        q: 'Kudremukh vs Netravati — which is better?',
        a: 'Netravati is the gentler weekend — around 14 km, lush forest, perennial streams, ideal for first-time and moderate trekkers. Kudremukh is the bigger climb — 20+ km, longer endurance days, broader vistas. Pick Netravati if it\'s your first Ghats trek, Kudremukh if you want the bigger payoff.'
      }
    ],
    policies: {
      confirmation: [
        'You receive a booking confirmation voucher by email within 24 hours of payment.',
        'If your preferred batch is unavailable, we offer an alternate batch of your preference and send a fresh confirmation voucher.',
        'You may also choose to cancel pre-confirmation for a full refund.'
      ],
      cancellation: [
        '60+ days before the travel date · 10% of total tour cost is charged as cancellation fee',
        '30–60 days before · 25% of total tour cost is charged',
        '15–30 days before · 50% of total tour cost is charged',
        '7–15 days before · 75% of total tour cost is charged',
        '0–7 days before · 100% of total tour cost is charged',
        'In case of unforeseen weather, union issues, government restrictions, or any other force-majeure event, the trek may be cancelled. Alternate feasible options will be offered — cash refunds are not available in such cases.'
      ]
    },
    itinerary: [
      { day: 'Day 1 · Friday', title: 'Departure from Bangalore', items: [
        '9:00 PM — overnight pickup from Bangalore',
        'Boarding · Decathlon Sports, Brigade Road',
        'Boarding · Yeshwanthpur Metro Station entrance',
        'Boarding · Goraguntepalya, People Tree Hospitals',
        'Meet your group, settle in for the overnight ride to the Western Ghats'
      ] },
      { day: 'Day 2 · Saturday', title: 'Homestay Arrival & Local Exploration', items: [
        '6:00 AM — reach the homestay near Samse',
        'Freshen up, hot breakfast at the homestay',
        'Visit Samse Tea Estate — rolling green plantations, photo stop',
        'Kalasa Hanging Bridge — quiet riverside walk + scenic views',
        'Kalasa Temple — ancient Shiva shrine',
        'Horanadu Temple darshan',
        'Somavathi River — relax by the calm waters',
        'Return to homestay · evening leisure + dinner',
        'Early sleep — trek day tomorrow'
      ] },
      { day: 'Day 3 · Sunday', title: 'Netravathi Peak Trek & Return', items: [
        '6:00 AM start from the homestay',
        'Drive to the trek base, begin ascent towards Netravathi Peak',
        'Trail through dense forest sections → open grasslands → ridge walks',
        'Reach the peak — panoramic Western Ghats views',
        'After lunch on the peak, descent starts',
        'Return to homestay for a freshly prepared lunch',
        'Pack up, depart by afternoon',
        'Expected arrival in Bangalore late night'
      ] }
    ]
  },
  {
    id: 'skandagiri',
    name: 'Skandagiri Sunrise Trek',
    region: 'Chikkaballapur · Karnataka',
    image: IMG.sunset,
    duration: '1 Night',
    difficulty: 'Easy',
    altitude: '1,450 m',
    distance: '8 km',
    bestSeason: 'Upcoming — Dates TBA',
    fromBangalore: '60 km',
    availabilityStatus: 'coming_soon',
    isOpen: false,
    bookable: false,
    tag: 'Coming soon. Sunrise above the clouds, 60 km from Bangalore.',
    highlights: [
      'Tipu Sultan\'s ruined hill fort at the summit',
      'Sea of clouds at sunrise (the famous "above the clouds" view)',
      'Headlamp night ascent — treacherous rocky boulders',
      'Closest big-sunrise trek to Bangalore',
      'Papagani Temple start point'
    ],
    itinerary: [
      { day: 'Saturday Night', title: 'Night Climb', items: ['11 PM pickup from Bangalore', '1 AM reach Papagani Temple base', 'Brief + light snack', 'Trek begins 1:30 AM with torchlight', '90-minute steep rocky ascent', 'Reach summit (fort ruins) by 4 AM'] },
      { day: 'Sunday Morning', title: 'Sunrise & Return', items: ['Rest at the ruined fort', 'Sunrise above the cloud sea (5:30–6:30 AM)', 'Photos + breakfast on top', 'Descend by 8:30 AM', 'Reach Bangalore by noon'] }
    ]
  },
  {
    id: 'kunti-betta',
    name: 'Kunti Betta Night Trek',
    region: 'Pandavapura · Karnataka',
    image: IMG.nightStars,
    duration: '1 Night',
    difficulty: 'Easy',
    altitude: '882 m',
    distance: '6 km',
    bestSeason: 'Year-round',
    fromBangalore: '125 km',
    tag: 'Stars, summit, sunrise. One night.',
    highlights: [
      'Twin-peak hillock with massive boulders',
      'Mahabharata legend setting — where Kunti (Pandava mother) lived',
      'Lake at base for coracle ride / swim',
      'Brilliant stargazing — minimal light pollution',
      'Bonfire + camp dinner'
    ],
    itinerary: [
      { day: 'Saturday Night', title: 'Camp + Climb', items: ['9 PM pickup from Bangalore', '12 AM reach lakeside camp', 'Bonfire dinner + stargazing', 'Trek start 3 AM (1.5 hr boulder ascent)', 'Reach summit by 5 AM'] },
      { day: 'Sunday Morning', title: 'Sunrise & Lake', items: ['Sunrise from the summit', 'Descent + breakfast at camp', 'Optional coracle ride / kayaking on the lake', 'Depart 11 AM, reach Bangalore by 4 PM'] }
    ]
  },
  {
    id: 'ettina-bhuja',
    name: 'Ettina Bhuja Trek',
    region: 'Charmadi · Karnataka',
    image: IMG.cliff,
    duration: '1 Day',
    difficulty: 'Moderate',
    altitude: '1,300 m',
    distance: '10 km',
    bestSeason: 'Sept–Feb',
    fromBangalore: '280 km',
    tag: "The bull's shoulder of the Ghats.",
    highlights: [
      'Shape resembles a bull\'s shoulder (Ettina Bhuja = "Bull\'s Shoulder")',
      'Nanya Byraveshwara temple start',
      'Mixed forest → open grassland climb',
      'Steep, windy final leg to the summit',
      '360° Western Ghats panorama'
    ],
    itinerary: [
      { day: 'Friday Night', title: 'Departure', items: ['10 PM pickup from Bangalore'] },
      { day: 'Saturday', title: 'Summit & Return', items: ['5:30 AM reach Byrapura village', 'Breakfast at a local home', 'Trek begins 7 AM from Nanya Byraveshwara temple', 'Climb through mixed forest + grasslands', 'Steep windy final leg', 'Reach summit by 11 AM, lunch on top + photos', 'After having lunch, descent starts', 'Reach base by 3 PM', 'Reach Bangalore by 11 PM'] }
    ]
  },
  {
    id: 'mullayanagiri',
    name: 'Mullayanagiri Trek',
    region: 'Chikmagalur · Karnataka',
    image: IMG.sky,
    duration: '1 Day',
    difficulty: 'Easy-Moderate',
    altitude: '1,930 m',
    distance: '8 km',
    bestSeason: 'Sept–Mar',
    fromBangalore: '260 km',
    tag: "Karnataka's highest peak. The summit Shiva temple.",
    highlights: [
      'Highest peak in Karnataka (1,930 m)',
      'Small Shiva temple at the summit',
      'Nandi statue, caves, streams en route',
      'Sarpadhari ridge walk approach',
      'Chandra Drona Hill Range + coffee country views'
    ],
    itinerary: [
      { day: 'Friday Night', title: 'Departure', items: ['10:30 PM pickup from Bangalore'] },
      { day: 'Saturday', title: 'Summit Day', items: ['6 AM reach Sarpadhari trek base', 'Breakfast at the homestay', 'Trek begins 7:30 AM (3-4 km, ~3 hr ascent)', 'Pass Nandi statue, caves, streams en route', 'Summit Shiva temple visit by 10:30 AM', 'Lunch + photos on top', 'After having lunch, descent starts (~1.5 hr)', 'Optional Baba Budangiri drive', 'Depart 4 PM, reach Bangalore midnight'] }
    ]
  },
  {
    id: 'narasimha-parvatha',
    name: 'Narasimha Parvatha Trek',
    region: 'Agumbe · Karnataka',
    image: IMG.stream,
    duration: '2 Days',
    difficulty: 'Moderate',
    altitude: '826 m',
    distance: '24 km',
    bestSeason: 'Oct–Feb',
    fromBangalore: '380 km',
    tag: 'Through king cobra country — the Cherrapunji of the South.',
    highlights: [
      'Agumbe Rainforest — India\'s king cobra capital',
      'Crown jewel of Agumbe at the summit',
      'Dense canopy biodiversity hotspot',
      'Choice of routes: Malandur (harder) or Kigga (easier)',
      'Optional Sringeri Sharadamba Temple visit'
    ],
    itinerary: [
      { day: 'Day 0 · Friday', title: 'Departure', items: ['9 PM pickup from Bangalore'] },
      { day: 'Day 1 · Saturday', title: 'Forest Climb', items: ['6 AM reach Kigga / Sringeri', 'Breakfast at the homestay', 'Trek begins 8 AM via the Agumbe rainforest', 'Dense canopy + stream crossings', 'Reach the summit by 1 PM, lunch on top', 'After having lunch, descent starts', 'Descend halfway to homestay near the base'] },
      { day: 'Day 2 · Sunday', title: 'Agumbe + Return', items: ['Breakfast', 'Agumbe sunset point + Onake Abbi falls', 'Optional Sringeri temple visit', 'Depart 3 PM', 'Reach Bangalore by 11 PM'] }
    ]
  },
  {
    id: 'gokarna',
    name: 'Gokarna Beach Trek',
    region: 'Karwar Coast · Karnataka',
    image: IMG.gokarnaCoast,
    duration: '2 Days',
    difficulty: 'Easy',
    altitude: 'Sea Level',
    distance: '14 km',
    bestSeason: 'Oct–Mar',
    fromBangalore: '480 km',
    tag: 'Five beaches. One coastline. Bare feet.',
    highlights: [
      'Five iconic beaches: Gokarna → Kudle → Om → Half-Moon → Paradise',
      'Cliff-side trails with Arabian Sea views',
      'Mahabaleshwara Temple (Atmalinga shrine)',
      'Bonfires (where permitted) + sunset headland views at Half-Moon Beach (follow coastal safety guidance; avoid hazardous cliffs and strong currents)',
      'Beach-shack stay'
    ],
    itinerary: [
      { day: 'Day 0 · Friday', title: 'Departure', items: ['9 PM pickup from Bangalore'] },
      { day: 'Day 1 · Saturday', title: 'Beach Hike', items: ['7 AM reach Gokarna town', 'Mahabaleshwara Temple visit', 'Drop bags + breakfast', 'Begin coastal walk 9 AM from Gokarna Beach', 'Cliff trail to Kudle → Om Beach', 'Lunch at Om Beach', 'Continue to Half-Moon + Paradise Beach', 'Camp/shack stay + sunset + dinner'] },
      { day: 'Day 2 · Sunday', title: 'Town + Return', items: ['Sunrise on Kudle Beach', 'Return walk to Gokarna town', 'Optional Mirjan Fort / Yana caves stop', 'Cafe brunch in town', 'Depart 3 PM, reach Bangalore midnight'] }
    ]
  },
  {
    id: 'bandaje',
    name: 'Bandaje Falls Trek',
    region: 'Charmadi · Karnataka',
    image: IMG.twinFalls,
    duration: '2 Days',
    difficulty: 'Difficult',
    altitude: '1,054 m',
    distance: '24 km',
    bestSeason: 'Oct–Feb',
    fromBangalore: '290 km',
    tag: 'A 200-foot drop into the wild.',
    highlights: [
      '200-foot waterfall plunging into a hidden valley',
      'Bird\'s-eye view of the entire valley from the top',
      'Dense evergreen forest + cliff-edge grasslands',
      'Often combined with Ballalarayana Durga ridgeline',
      'Untouched Charmadi reserve trails'
    ],
    itinerary: [
      { day: 'Day 0 · Friday', title: 'Departure', items: ['9 PM pickup from Bangalore'] },
      { day: 'Day 1 · Saturday', title: 'To the Edge', items: ['6 AM reach Ujire / Sunkasale', 'Breakfast at a local home', 'Drive to Belthangady → Sunkasale', 'Trek begins 8 AM through Charmadi reserve forest', 'Reach Bandaje grassland camp by 2 PM', 'Walk to the cliff-edge waterfall (bird\'s-eye view)', 'Camp dinner under the stars'] },
      { day: 'Day 2 · Sunday', title: 'Descent & Return', items: ['Sunrise on the cliff', 'Breakfast + pack up', 'Descend through bamboo + shola by 1 PM', 'After having lunch at village, descent continues', 'Lunch at Sunkasale homestay', 'Depart 4 PM, reach Bangalore by midnight'] }
    ]
  },
  {
    id: 'kurinjal',
    name: 'Kurinjal Peak Trek',
    region: 'Kudremukh Range · Karnataka',
    image: IMG.mistRidge,
    duration: '1 Day',
    difficulty: 'Moderate',
    altitude: '1,573 m',
    distance: '12 km',
    bestSeason: 'Sept–Feb',
    fromBangalore: '335 km',
    tag: 'The quieter ridge of Kudremukh.',
    highlights: [
      'Less crowded sibling of Kudremukh',
      'Inside Kudremukh National Park — protected biodiversity',
      'Bhagavathi Nature Camp start (forest permits required)',
      'Shola-grassland ecosystem',
      'Kalasa & Horanadu temples nearby'
    ],
    itinerary: [
      { day: 'Friday Night', title: 'Departure', items: ['9:30 PM pickup from Bangalore'] },
      { day: 'Saturday', title: 'Summit & Return', items: ['6 AM reach Bhagavathi Nature Camp', 'Forest permits + breakfast', 'Trek begins 8 AM with mandatory forest guide', 'Climb through shola → grassland', 'Summit by noon, lunch on the ridge', 'After having lunch, descent starts', 'Reach Bhagavathi camp by 3 PM', 'Reach Bangalore by 11 PM'] }
    ]
  },
  {
    id: 'ballalarayana-durga',
    name: 'Ballalarayana Durga Trek',
    region: 'Charmadi · Karnataka',
    image: IMG.mistPeak,
    duration: '2 Days',
    difficulty: 'Moderate',
    altitude: '1,509 m',
    distance: '22 km',
    bestSeason: 'Oct–Feb',
    fromBangalore: '290 km',
    tag: 'Fort ruins on a ridge of fog.',
    highlights: [
      'Hoysala-era stone-ruin fort on a hilltop',
      'Sunset spot — fog rolling over the ruins',
      'Ridge connecting all the way to Bandaje Falls',
      'Sunbird Tea Estate views',
      'Combo Bandaje + Ballalarayana 2-day expedition option'
    ],
    itinerary: [
      { day: 'Day 0 · Friday', title: 'Departure', items: ['9 PM pickup from Bangalore'] },
      { day: 'Day 1 · Saturday', title: 'To the Fort', items: ['6 AM reach Sunkasale / Durgadahalli', 'Breakfast at the homestay', 'Trek begins 8 AM (~3 hr climb)', 'Reach the Hoysala fort ruins by noon', 'Lunch + ridge walk', 'After having lunch, ridge exploration continues', 'Sunset at the fort wall', 'Camp on the meadow'] },
      { day: 'Day 2 · Sunday', title: 'Descent & Return', items: ['Sunrise from the fort wall', 'Optional ridge descent toward Bandaje', 'Descend via tea estate', 'Lunch at the homestay', 'Depart 3 PM, reach Bangalore by midnight'] }
    ]
  },
  {
    id: 'gangadikal',
    name: 'Gangadikal Peak Trek',
    region: 'Kudremukh NP · Karnataka',
    image: IMG.sholaCreek,
    duration: '1 Day',
    difficulty: 'Moderate',
    altitude: '1,690 m',
    distance: '10 km',
    bestSeason: 'Oct–May',
    fromBangalore: '330 km',
    tag: 'The newest permit trail in Kudremukh — face-on views of the horse-face peak.',
    highlights: [
      'One of the recently opened Forest Department permit trails',
      'Face-on panorama of the Kudremukh "horse-face" ridgeline',
      'Shola forest and grassland climb from the Kalasa side',
      'Forest-guide-led batch (permits + guide arranged by us)',
      'Far quieter than the main Kudremukh trail'
    ],
    itinerary: [
      { day: 'Day 0 · Friday', title: 'Departure', items: ['9:30 PM pickup from Bangalore', 'Overnight drive toward Kalasa'] },
      { day: 'Day 1 · Saturday', title: 'Summit & Return', items: ['6 AM reach the base, breakfast', 'Forest check-post permits + guide briefing', 'Trek begins 8 AM through shola and grassland', 'Gangadikal summit — Kudremukh range panorama', 'Packed lunch on top', 'After having lunch, descent starts', 'Evening coffee at Kalasa', 'Depart 6 PM, reach Bangalore overnight'] }
    ]
  },
  {
    id: 'valikunja',
    name: 'Valikunja Trek',
    region: 'Kudremukh NP · Karnataka',
    image: IMG.misty,
    duration: '1 Day',
    difficulty: 'Moderate',
    altitude: '1,300 m',
    distance: '14 km',
    bestSeason: 'Oct–May',
    fromBangalore: '350 km',
    tag: 'The lesser-walked permit ridge inside the national park.',
    highlights: [
      'Official Forest Department permit trail — small batches only',
      'Dense evergreen forest opening onto a grassland ridge',
      'High chance of gaur, giant squirrel, and hornbill sightings',
      'Streams and shola crossings on the Karkala side of the park',
      'Forest guide with every batch'
    ],
    itinerary: [
      { day: 'Day 0 · Friday', title: 'Departure', items: ['9:30 PM pickup from Bangalore', 'Overnight drive toward Karkala'] },
      { day: 'Day 1 · Saturday', title: 'Ridge & Return', items: ['6 AM reach the forest office, breakfast', 'Permits + guide allocation', 'Trek begins 8 AM through evergreen forest', 'Valikunja ridge viewpoint, packed lunch', 'After having lunch, loop descent begins', 'Reach base by 4:30 PM', 'Depart 6 PM, reach Bangalore overnight'] }
    ]
  },
  {
    id: 'seethabumi',
    name: 'Seethabumi Peak Trek',
    region: 'Kudremukh NP · Karnataka',
    image: IMG.trailClimb,
    duration: '1 Day',
    difficulty: 'Moderate',
    altitude: '1,450 m',
    distance: '12 km',
    bestSeason: 'Oct–May',
    fromBangalore: '340 km',
    tag: 'Grassland summit on the quiet side of the Kudremukh range.',
    highlights: [
      'Forest Department permit trail near Kalasa',
      'Rolling grassland ridgelines with valley views on both sides',
      'Mythology-rich peak — named for Sita of the Ramayana',
      'Combines beautifully with Horanadu temple on the return',
      'Small guided batches only'
    ],
    itinerary: [
      { day: 'Day 0 · Friday', title: 'Departure', items: ['9:30 PM pickup from Bangalore', 'Overnight drive toward Kalasa'] },
      { day: 'Day 1 · Saturday', title: 'Summit & Return', items: ['6 AM reach the base village, breakfast', 'Forest permits + guide briefing', 'Trek begins 8 AM up the grassland ridge', 'Seethabumi summit, packed lunch', 'After having lunch, descent starts', 'Horanadu Annapoorneshwari temple stop', 'Depart 6 PM, reach Bangalore overnight'] }
    ]
  },
  {
    id: 'baba-budangiri',
    name: 'Baba Budangiri Trek',
    region: 'Chikmagalur · Karnataka',
    image: IMG.ctaMist,
    duration: '1 Day',
    difficulty: 'Easy-Moderate',
    altitude: '1,895 m',
    distance: '9 km',
    bestSeason: 'Sept–Mar',
    fromBangalore: '270 km',
    tag: "The saint's peak — cave shrine, cliffs, and the Galikere meadow.",
    highlights: [
      'Dattatreya Peetha — the centuries-old cave shrine at the summit',
      'Galikere lake meadow tucked between the ridgelines',
      'Manikyadhara Falls stop on the descent',
      'Ridge views across to Mullayanagiri — Karnataka\'s highest peak',
      'Doable as a single-day Bangalore weekend'
    ],
    itinerary: [
      { day: 'Friday Night', title: 'Departure', items: ['10:30 PM pickup from Bangalore'] },
      { day: 'Saturday', title: 'Summit & Return', items: ['5:30 AM reach Chikmagalur, breakfast', 'Drive up the Baba Budangiri ghat road', 'Trek begins 8 AM along the ridge', 'Dattatreya Peetha cave shrine visit', 'Galikere lake meadow + packed lunch', 'After having lunch, descent via Manikyadhara Falls', 'Evening coffee in Chikmagalur town', 'Depart 6 PM, reach Bangalore by midnight'] }
    ]
  },
  {
    id: 'kemmangundi-z-point',
    name: 'Kemmangundi Z-Point Trek',
    region: 'Kemmangundi · Chikmagalur',
    image: IMG.kalasa,
    duration: '1 Day',
    difficulty: 'Easy',
    altitude: '1,750 m',
    distance: '6 km',
    bestSeason: 'Sept–Mar',
    fromBangalore: '270 km',
    tag: 'A cliff-edge sunrise above the Bhadra valley.',
    highlights: [
      'Z-Point — the cliff-edge viewpoint above the Bhadra forests',
      'Shanti Falls en route to the top',
      'Hebbe Falls jeep ride through coffee estates',
      'Raj Bhavan rose garden viewpoint at Kemmangundi',
      'Kalhatti Falls temple stop on the return'
    ],
    itinerary: [
      { day: 'Friday Night', title: 'Departure', items: ['10:30 PM pickup from Bangalore'] },
      { day: 'Saturday', title: 'Z-Point & Falls', items: ['6 AM reach Kemmangundi hill station', 'Sunrise trek to Z-Point via Shanti Falls', 'Breakfast back at Kemmangundi', 'Jeep ride to Hebbe Falls, swim break', 'Lunch at a coffee estate', 'After having lunch, Kalhatti Falls stop', 'Depart 5 PM, reach Bangalore by midnight'] }
    ]
  },
  {
    id: 'deviramma-betta',
    name: 'Deviramma Betta Trek',
    region: 'Chikmagalur · Karnataka',
    image: IMG.horanadu,
    duration: '1 Day',
    difficulty: 'Moderate',
    altitude: '1,200 m',
    distance: '8 km',
    bestSeason: 'Oct–Mar',
    fromBangalore: '260 km',
    tag: 'The bare-rock pilgrim climb opposite Mullayanagiri.',
    highlights: [
      'Devirammana temple at the bare rocky summit',
      'Open grassland-and-rock climb — no forest cover, all views',
      'Face-on panorama of the Mullayanagiri–Baba Budangiri range',
      'Quiet trail — far fewer trekkers than the neighbouring peaks',
      'Combines with Kalhatti Falls on the return'
    ],
    itinerary: [
      { day: 'Friday Night', title: 'Departure', items: ['10:30 PM pickup from Bangalore'] },
      { day: 'Saturday', title: 'Summit & Return', items: ['6 AM reach the base village, breakfast', 'Trek begins 7:30 AM up the open rock face', 'Devirammana temple darshan at the summit', 'Packed lunch with the Mullayanagiri panorama', 'After having lunch, descent starts', 'Kalhatti Falls stop', 'Depart 5 PM, reach Bangalore by midnight'] }
    ]
  },
  {
    id: 'kyatanamakki',
    name: 'Kyatanamakki Hill Trek',
    region: 'Kalasa · Chikmagalur',
    image: IMG.kalasaBridge,
    duration: '1 Day',
    difficulty: 'Easy',
    altitude: '1,400 m',
    distance: '5 km',
    bestSeason: 'Sept–Feb',
    fromBangalore: '300 km',
    tag: "Sea of clouds at sunrise — Chikmagalur's wildest viewpoint.",
    highlights: [
      '360° sunrise over a sea of clouds',
      'Off-road jeep climb up the final stretch',
      'Unbroken Western Ghats panorama toward Kudremukh',
      'One of the least crowded viewpoints in Chikmagalur',
      'Horanadu Annapoorneshwari temple stop nearby'
    ],
    itinerary: [
      { day: 'Friday Night', title: 'Departure', items: ['10 PM pickup from Bangalore'] },
      { day: 'Saturday', title: 'Sunrise & Return', items: ['4:30 AM reach the jeep point', 'Off-road jeep + short trek to the summit', 'Sunrise above the cloud line', 'Breakfast at a Kalasa homestay', 'Horanadu temple visit', 'Lunch at Kalasa', 'After having lunch, return drive begins', 'Reach Bangalore by 11 PM'] }
    ]
  },
  {
    id: 'chikmagalur-backpacking',
    name: 'Chikmagalur Backpacking',
    region: 'Chikmagalur · Karnataka',
    image: IMG.camping,
    duration: '3 Days',
    difficulty: 'Easy',
    altitude: '1,200 m',
    distance: 'Flexible',
    bestSeason: 'Year-round',
    fromBangalore: '245 km',
    tag: 'Coffee estates, two peaks, slow weekend.',
    highlights: [
      'Mullayanagiri + Baba Budangiri — Karnataka\'s top two peaks',
      'Coffee estate homestay with plantation safari',
      'Hebbe Falls + Manikyadhara Falls',
      'Hirekolale Lake + Z-Point sunset',
      'Roasting demos + estate coffee tastings'
    ],
    itinerary: [
      { day: 'Day 0 · Thursday', title: 'Departure', items: ['10 PM pickup from Bangalore'] },
      { day: 'Day 1 · Friday', title: 'Coffee Country', items: ['6 AM reach Chikmagalur', 'Breakfast + coffee estate homestay check-in', 'Coffee plantation walk + roasting tour', 'Lunch at the estate', 'Evening at Hirekolale Lake'] },
      { day: 'Day 2 · Saturday', title: 'Peaks Day', items: ['Sunrise drive to Mullayanagiri', 'Mullayanagiri summit walk', 'Breakfast at homestay', 'Baba Budangiri ridge drive', 'Manikyadhara / Hebbe Falls visit', 'Bonfire + acoustic night at homestay'] },
      { day: 'Day 3 · Sunday', title: 'Return', items: ['Slow breakfast at the estate', 'Z-Point sunset / final coffee walk', 'Local market + coffee shopping', 'Depart 1 PM', 'Reach Bangalore by 8 PM'] }
    ]
  },
  {
    id: 'coorg',
    name: 'Coorg Adventure Trek',
    region: 'Madikeri · Karnataka',
    image: IMG.river,
    duration: '3 Days',
    difficulty: 'Easy',
    altitude: '1,400 m',
    distance: 'Flexible',
    bestSeason: 'Oct–May',
    fromBangalore: '240 km',
    tag: 'Coffee, rafting, ridgeline.',
    highlights: [
      'River rafting at Dubare (Cauvery river)',
      'Dubare Elephant Camp interaction',
      'Tadiandamol summit or Brahmagiri walk',
      'Abbey Falls + Raja\'s Seat + Mandalpatti sunrise',
      'Tibetan Golden Temple (Namdroling) optional'
    ],
    itinerary: [
      { day: 'Day 0 · Thursday', title: 'Departure', items: ['10 PM pickup from Bangalore'] },
      { day: 'Day 1 · Friday', title: 'Madikeri', items: ['6 AM reach Madikeri', 'Breakfast + plantation homestay check-in', 'Omkareshwar Temple → Abbey Falls', 'Raja\'s Seat sunset', 'Coorg cuisine dinner'] },
      { day: 'Day 2 · Saturday', title: 'Adventure Day', items: ['Sunrise at Mandalpatti viewpoint', 'Tadiandamol half-trek or Brahmagiri walk', 'Lunch at the estate', 'Barapole / Dubare river rafting', 'Bonfire night'] },
      { day: 'Day 3 · Sunday', title: 'Wildlife + Return', items: ['Dubare Elephant Camp', 'Optional Tibetan Golden Temple visit', 'Lunch on the Kaveri river', 'Depart 3 PM, reach Bangalore by 10 PM'] }
    ]
  },
  {
    id: 'wayanad',
    name: 'Wayanad Expedition',
    region: 'Wayanad · Kerala',
    image: IMG.keralaHills,
    duration: '3 Days',
    difficulty: 'Moderate',
    altitude: '2,100 m',
    distance: 'Flexible',
    bestSeason: 'Sept–May',
    fromBangalore: '290 km',
    tag: 'Chembra Peak. Edakkal Caves. Tea country.',
    highlights: [
      'Heart-Shaped Lake on Chembra Peak (the signature attraction)',
      'Edakkal Caves — 6,000-year-old Neolithic petroglyphs',
      'Banasura Sagar Dam — largest earth dam in India',
      'Soochipara + Meenmutty Falls',
      'Thirunelli Temple + Kuruva Island'
    ],
    itinerary: [
      { day: 'Day 0 · Thursday', title: 'Departure', items: ['9 PM overnight bus from Bangalore'] },
      { day: 'Day 1 · Friday', title: 'Chembra Peak', items: ['7 AM reach Kalpetta', 'Breakfast + tea estate homestay check-in', 'Chembra Peak trek to the Heart-Shaped Lake (~1.5 hr)', 'After lunch, descent + estate tea tasting', 'Evening at Pookode Lake'] },
      { day: 'Day 2 · Saturday', title: 'Caves & Forest', items: ['Edakkal Caves morning visit', 'Lunch in Sulthan Bathery', 'Banasura Sagar Dam', 'Soochipara Falls', 'Bonfire + Kerala dinner'] },
      { day: 'Day 3 · Sunday', title: 'Return', items: ['Tea estate walk', 'Brunch', 'Optional Thirunelli temple stop', 'Depart 1 PM, reach Bangalore by 10 PM'] }
    ]
  },
  {
    id: 'manali',
    name: 'Manali Adventure Expedition',
    region: 'Kullu–Manali · Himachal Pradesh',
    image: IMG.manaliSnow,
    duration: '6 Days',
    difficulty: 'Easy-Moderate',
    altitude: '4,000 m',
    distance: 'Multi-stop',
    bestSeason: 'May–Oct',
    fromBangalore: 'Fly to Delhi · Volvo to Manali',
    tag: 'Snow passes, Old Manali cafes, and the Atal Tunnel to Sissu.',
    highlights: [
      'Jogini Falls + Hampta valley day trek above Vashisht',
      'Solang Valley — paragliding, zorbing, ropeway adventure sports',
      'Atal Tunnel drive to Sissu in Lahaul — snow even in summer',
      'Hadimba Devi temple, Old Manali cafes, and the Mall Road evening',
      'Optional Kasol + Manikaran hot springs extension'
    ],
    itinerary: [
      { day: 'Day 0', title: 'Departure', items: ['Fly Bangalore → Delhi', 'Overnight Volvo from Delhi to Manali'] },
      { day: 'Day 1', title: 'Arrive Manali', items: ['Reach Manali by noon, check-in', 'Hadimba Devi temple + Van Vihar walk', 'Old Manali cafes + Mall Road evening'] },
      { day: 'Day 2', title: 'Jogini Falls Trek', items: ['Vashisht hot springs morning', 'Trek to Jogini Falls through apple orchards', 'Packed lunch at the falls', 'After having lunch, descent + riverside evening'] },
      { day: 'Day 3', title: 'Solang Valley', items: ['Full adventure day at Solang', 'Paragliding / ropeway / zorbing (on-site pricing)', 'Bonfire + music night at the stay'] },
      { day: 'Day 4', title: 'Atal Tunnel · Sissu', items: ['Drive through the 9-km Atal Tunnel', 'Sissu waterfall + Chandra river valley in Lahaul', 'Snow point stop', 'Return to Manali by evening'] },
      { day: 'Day 5', title: 'Return', items: ['Slow breakfast + local shopping', 'Afternoon Volvo to Delhi', 'Fly back to Bangalore next morning'] }
    ]
  }
];

import { TREKS } from './trekCatalog.js';

const KUDREMUKH_BASE = TREKS.find((t) => t.id === 'kudremukh') || {};
// Read only: the regular Kyatanamakki trip is not changed. Only its location is reused below.
const KYATANAMAKKI_BASE = TREKS.find((t) => t.id === 'kyatanamakki') || {};
const TO_BE_CONFIRMED = 'To be confirmed';

/**
 * Curated Trending & Seasonal Campaign extensions integrated into the unified catalogue.
 *
 * Kept separate from `src/data/trekCatalog.js` (`TREKS`, 25 core static treks) so
 * existing core-25 assertions and DB preservation checks remain 100% intact while
 * admin-managed Supabase rows in `public.treks` override these records seamlessly.
 *
 * Rule: NEVER invent unverified prices, meal counts, or unconditional coupon discounts.
 */

export const SEASONAL_EXPERIENCES = [
  {
    id: 'kudremukh-new-year-2027',
    slug: 'kudremukh-new-year-2027',
    baseTrekId: 'kudremukh',
    name: 'Kudremukh Trek — New Year 2027 Edition',
    region: 'Kalasa / Mullodi · Chikmagalur · Karnataka',
    country: 'India',
    state: 'Karnataka',
    district: 'Chikkamagaluru',
    destinationName: 'Kudremukh',
    experienceCategory: 'seasonal_campaign',
    sourceKind: 'campaign',
    image: '/images/web/ridge-peak-1600.webp',
    gallery: ['/images/web/ridge-peak-1600.webp', '/images/web/shola-creek-1600.webp'],
    duration: KUDREMUKH_BASE.duration || '2 Days',
    difficulty: KUDREMUKH_BASE.difficulty || 'Moderate',
    altitude: KUDREMUKH_BASE.altitude || '1,894 m',
    distance: KUDREMUKH_BASE.distance || '22 km',
    bestSeason: 'New Year 2027 · Dec–Jan',
    fromBangalore: KUDREMUKH_BASE.fromBangalore || '330 km',
    price: 6499,
    offerPrice: 3549,
    // Not bookable and not shown as available until the server publishes the campaign trip:
    // the published database row (staging step 94) then supplies availability, isOpen and bookable.
    availabilityStatus: 'unavailable',
    isOpen: false,
    bookable: false,
    badge: 'New Year 2027 · Option A',
    featured: false,
    campaignCode: 'ATNEWYEAR2027',
    tag: 'Approved Kudremukh summit itinerary paired exclusively for New Year 2027 with festive bonfire & party celebration.',
    highlights: [
      ...(KUDREMUKH_BASE.highlights || []),
      'New Year 2027 Campaign Special: Evening party vibes & festive mountain campfire celebration'
    ],
    campaignCelebrationNotes: [
      'Celebration vibe & New Year bonfire arrangement applies exclusively to New Year 2027 campaign departures (normal Kudremukh trek price & itinerary remain separate).'
    ],
    itinerary: KUDREMUKH_BASE.itinerary || [],
    inclusions: KUDREMUKH_BASE.included || [],
    exclusions: ['Personal expenses', 'Round-trip transit excluded when choosing Without Transport variant'],
    supportsTransportVariants: true
  },
  {
    // New Year 2027 Kyatanamakki: ONLY the facts the owner supplied are stated
    // (about 14 km, hidden waterfalls, one stream and one waterfall, Western Ghats panoramic
    // scenery, New Year party vibes, campfire, food and homestay based on the Kudremukh package).
    // Everything else is "To be confirmed", and the trip is NOT bookable and NOT available until
    // the owner verifies it. Once the database row (staging step 94) is published, its values
    // replace these; empty database fields fall back to the text below.
    id: 'kyatanamakki-new-year-2027',
    slug: 'kyatanamakki-new-year-2027',
    baseTrekId: 'kyatanamakki',
    name: 'Kyatanamakki Hill Trek — New Year 2027 Edition',
    region: KYATANAMAKKI_BASE.region || TO_BE_CONFIRMED,
    country: 'India',
    state: 'Karnataka',
    district: 'Chikkamagaluru',
    destinationName: 'Kyatanamakki',
    experienceCategory: 'seasonal_campaign',
    sourceKind: 'campaign',
    image: '/images/web/mist-ridge-1600.webp',
    gallery: ['/images/web/mist-ridge-1600.webp', '/images/web/waterfall-1600.webp'],
    duration: TO_BE_CONFIRMED,
    difficulty: TO_BE_CONFIRMED,
    altitude: TO_BE_CONFIRMED,
    distance: 'Approx. 14 km (to be confirmed)',
    bestSeason: 'New Year 2027 · dates to be confirmed',
    price: 5999,
    offerPrice: 3499,
    availabilityStatus: 'unavailable',
    isOpen: false,
    bookable: false,
    // Trip-specific: its trip page shows no "Explore Nearby" block (the default list would name
    // unverified places). Not a database column, so it stays in force after the trip is published.
    hideExploreNearby: true,
    badge: 'New Year 2027 · Details to be confirmed',
    featured: false,
    campaignCode: 'ATNEWYEAR2027',
    tag: 'Approximately 14 km trek with hidden waterfalls, one stream and one waterfall, Western Ghats panoramic scenery, New Year party vibes and a campfire. Other details are to be confirmed.',
    highlights: [
      'Approximately 14 km trek (route to be confirmed)',
      'Hidden waterfalls',
      '1 stream and 1 waterfall on the trail',
      'Western Ghats panoramic scenery',
      'New Year party vibes',
      'Campfire',
      'Food and homestay arrangement based on the Kudremukh package (details to be confirmed)'
    ],
    // Internal checklist (not shown to visitors): verify before anything here is published.
    reviewPendingItems: [
      'Hanging Bridge: verify the exact name and location before it is mentioned',
      'Samse Tea Estate: verify whether it is on the route, and any permission needed, before it is mentioned',
      'Belur Temple: verify whether it is an itinerary stop or an optional nearby attraction before it is mentioned',
      'Route, distance (about 14 km; the regular Kyatanamakki trip is 5 km), duration and difficulty',
      'Reporting point, departure and return times, pickup point and vehicle',
      'Homestay, meals, inclusions, exclusions, permits and safety arrangements'
    ],
    itinerary: [
      {
        day: 'Before the trek',
        title: 'Reporting and departure (to be confirmed)',
        items: [
          'Reporting point, reporting time and departure time: to be confirmed',
          'With Transport option: pickup point and vehicle to be confirmed',
          'Without Transport option: start point and reporting time to be confirmed'
        ]
      },
      {
        day: 'Trek day',
        title: 'Kyatanamakki Hill Trek',
        items: [
          'Approximately 14 km trek (route and timings to be confirmed)',
          'Hidden waterfalls, with 1 stream and 1 waterfall on the trail',
          'Western Ghats panoramic scenery',
          'Food and homestay arrangement based on the Kudremukh package (homestay and meals to be confirmed)',
          'New Year party vibes and campfire (timings to be confirmed)'
        ]
      },
      {
        day: 'After the trek',
        title: 'Return journey (to be confirmed)',
        items: ['Return time and route: to be confirmed']
      }
    ],
    inclusions: [
      'Food and homestay arrangement based on the Kudremukh package (details to be confirmed)',
      'Campfire and New Year party celebration',
      'Transport only with the With Transport option (pickup point and vehicle to be confirmed)',
      'Trek leader, permits and entry fees: to be confirmed'
    ],
    exclusions: [
      'Transport, when the Without Transport option is chosen',
      'Stops that are not listed in this itinerary',
      'Anything not listed under inclusions'
    ],
    safetyNotes: [
      'Difficulty, fitness requirements, things to carry and safety arrangements: to be confirmed before bookings open.',
      'Stream and waterfall sections depend on conditions on the day.'
    ],
    supportsTransportVariants: true
  },
  {
    id: 'gadaikallu',
    slug: 'gadaikallu',
    name: 'Gadaikallu Trek',
    region: 'Belthangady · Dakshina Kannada · Karnataka',
    country: 'India',
    state: 'Karnataka',
    district: 'Dakshina Kannada',
    destinationName: 'Gadaikallu (Jamalabad Fort)',
    experienceCategory: 'trekking',
    sourceKind: 'trek',
    image: '/images/treks/gadaikallu.webp',
    gallery: ['/images/treks/gadaikallu.webp', '/images/treks/gadaikallu.jpg'],
    duration: '1 Day',
    difficulty: 'Moderate',
    altitude: '520 m (1,700 ft)',
    distance: '8 km',
    bestSeason: 'Oct–Feb',
    badge: 'Trending Monolith',
    bookable: true,
    availabilityStatus: 'coming_soon',
    tag: 'Vertical granite massif and historic cliffside fort ruins above the Belthangady forests.',
    highlights: [
      'Historic 18th-century Jamalabad Fort perched atop a steep granite monolith',
      'Panoramic 360-degree views across the Kudremukh range and coastal lowlands',
      'Rock-cut steps climbing through dense Western Ghats foothill forest'
    ],
    itinerary: []
  },
  {
    id: 'bandaje-ballalarayana-durga',
    slug: 'bandaje-ballalarayana-durga',
    name: 'Bandaje Falls & Ballalarayana Durga Fort Trek',
    region: 'Charmadi · Chikkamagaluru & Dakshina Kannada',
    country: 'India',
    state: 'Karnataka',
    district: 'Chikkamagaluru',
    destinationName: 'Bandaje & Ballalarayana Durga',
    experienceCategory: 'trekking',
    sourceKind: 'trek',
    image: '/images/web/twin-falls-1600.webp',
    gallery: ['/images/web/twin-falls-1600.webp', '/images/web/mist-peak-1600.webp'],
    duration: '2 Days',
    difficulty: 'Difficult',
    altitude: '1,509 m',
    distance: '22–24 km',
    bestSeason: 'Oct–Feb',
    fromBangalore: '290 km',
    badge: 'Combo Expedition',
    bookable: true,
    availabilityStatus: 'coming_soon',
    tag: '200-foot cliffside Bandaje Falls connected by grassy ridgeline to the Hoysala fort ruins.',
    highlights: [
      '200-foot Bandaje Arbi waterfall dropping along the Charmadi escarpment',
      '12th-century Hoysala stone walls of Ballalarayana Durga along the connecting ridge',
      'Shola forest & exposed Western Ghats grassland traverse between Sunkasale and Durgadahalli'
    ],
    itinerary: [
      { day: 'Day 0 · Friday', title: 'Departure', items: ['9 PM pickup from Bangalore towards Charmadi / Sunkasale'] },
      { day: 'Day 1 · Saturday', title: 'Bandaje Ridge & Fort Ruins', items: ['Early arrival and breakfast at local base', 'Trek through Charmadi reserve forest towards Bandaje cliff waterfall', 'Traverse the open ridge connecting to Ballalarayana Durga fort ruins for sunset', 'Base camp / homestay dinner'] },
      { day: 'Day 2 · Sunday', title: 'Sunrise & Return', items: ['Morning views from the ridge', 'Guided descent via estate trail to lunch base', 'Return journey to Bangalore'] }
    ]
  },
  {
    id: 'gokarna-beachside-new-year-2027',
    slug: 'gokarna-beachside-new-year-2027',
    name: 'Gokarna Beachside New Year 2027',
    region: 'Gokarna Coast · Karnataka',
    country: 'India',
    state: 'Karnataka',
    district: 'Uttara Kannada',
    destinationName: 'Gokarna',
    experienceCategory: 'seasonal_campaign',
    sourceKind: 'campaign',
    image: '/images/campaigns/gokarna-new-year-2027.webp',
    gallery: ['/images/campaigns/gokarna-new-year-2027.webp', '/images/treks/gokarna.jpg'],
    duration: '2 Days / 1 Night',
    difficulty: 'Easy',
    altitude: 'Sea Level',
    bestSeason: '30 Dec – 1 Jan',
    fromBangalore: '30 December night from Bangalore',
    price: 7000,
    offerPrice: null,
    availabilityStatus: 'available',
    bookable: true,
    badge: 'New Year 2027 Special',
    featured: true,
    campaignCode: 'ATNEWYEAR2027',
    tag: 'Beachside glamping, bonfire, DJ night, masquerade party, fire show & Murudeshwara Temple from Bangalore.',
    highlights: [
      'Beach exploration',
      'Murudeshwara Shiva Temple',
      'Hanging Bridge',
      'Honnavara Boat Ride (Optional unless confirmed included)',
      'Beachside stay',
      'Bonfire experience',
      'DJ night',
      'Open-to-sky celebration',
      'Masquerade party',
      'Fire show',
      'Food and entertainment'
    ],
    inclusions: [
      'Transport',
      'Meals',
      'Stay',
      'Tour guide'
    ],
    exclusions: [
      'Honnavara Backwaters / Boat Ride (optional add-on unless confirmed included in package configuration)',
      'Personal shopping, beach watersports, or expenses outside package inclusions',
      'Site entry charges not explicitly specified under package inclusions'
    ],
    itinerary: [
      {
        day: 'Day 0',
        title: 'Departure from Bangalore',
        items: ['Night departure from Bangalore (30 December night reference)']
      },
      {
        day: 'Day 1',
        title: 'Gokarna Coast & New Year Celebration Night',
        items: [
          'Arrival at Gokarna',
          'Beachside campsite',
          'Breakfast',
          'Beach exploration',
          'Sunset over the Arabian Sea',
          'Party night: Open-to-sky celebration, Bonfire experience, DJ night, Masquerade party & Fire show'
        ]
      },
      {
        day: 'Day 2',
        title: 'Morning Coast, Murudeshwara Temple & Return',
        items: [
          'Beach walk & coffee',
          'Breakfast',
          'Murudeshwara Temple visit',
          'Honnavara backwaters / boat ride & Hanging Bridge (optional unless admin confirms included)',
          'Return journey to Bangalore'
        ]
      }
    ]
  }
];

export const TRENDING_EXPERIENCE_CONFIG = [
  {
    id: 'kudremukh',
    displayTitle: 'Kudremukh Peak Trek',
    kind: 'trek',
    eyebrow: 'Signature Peak',
    route: '/experiences/kudremukh'
  },
  {
    id: 'kurinjal',
    displayTitle: 'Kurinjal Peak Trek',
    kind: 'trek',
    eyebrow: 'Shola Ridge',
    route: '/experiences/kurinjal'
  },
  {
    id: 'gadaikallu',
    displayTitle: 'Gadaikallu Trek',
    kind: 'trek',
    eyebrow: 'Granite Monolith',
    route: '/experiences/gadaikallu'
  },
  {
    id: 'bandaje-ballalarayana-durga',
    displayTitle: 'Bandaje Falls & Ballalarayana Durga Fort Trek',
    kind: 'trek',
    eyebrow: 'Waterfall & Fort',
    route: '/experiences/bandaje-ballalarayana-durga'
  },
  {
    id: 'valikunja',
    displayTitle: 'Valikunja Peak Trek',
    kind: 'trek',
    eyebrow: 'Permit Trail',
    route: '/experiences/valikunja'
  },
  {
    id: 'netravati',
    displayTitle: 'Netravati Peak Trek',
    kind: 'trek',
    eyebrow: 'Cloud Grasslands',
    route: '/experiences/netravati'
  },
  {
    id: 'gokarna-beachside-new-year-2027',
    displayTitle: 'Gokarna Beachside New Year 2027',
    kind: 'campaign',
    eyebrow: 'New Year 2027 · Coastal Celebration',
    route: '/new-year-gokarna-2027'
  }
];

/**
 * Approved package reference structure for the Gokarna Beachside New Year 2027 campaign.
 * Admin `public.treks` / `public.promotional_banners` / `preview_booking_pricing` data
 * always overrides campaign status, prices, and coupon applicability at runtime.
 */
export const GOKARNA_NY27_CAMPAIGN = {
  id: 'gokarna-beachside-new-year-2027',
  route: '/new-year-gokarna-2027',
  title: 'Gokarna Beachside New Year 2027',
  stylizedTitle: 'GOKARNA BEACHside NEW YEAR 2027',
  regularPriceInr: 7000,
  couponOfferPriceInr: 5499,
  savingsInr: 1501,
  couponCode: 'ATNEWYEAR2027',
  departureReference: '30 December night from Bangalore',
  endsAt: '2026-12-30T23:59:59+05:30',
  contactPhone: '9187876375',
  contactTel: 'tel:+919187876375',
  image: '/images/campaigns/gokarna-new-year-2027.webp',
  imageFallback: '/images/campaigns/gokarna-new-year-2027.jpg',
  bookingConditions: [
    'Regular tariff is ₹7,000/person. New Year offer rate of ₹5,499/person (₹1,501 savings) applies only after coupon code ATNEWYEAR2027 is validated and confirmed active by the booking backend.',
    'Enquiry submission does not automatically confirm seats or charge online payment; coordinator confirmation and batch allocation follow verification.',
    'Honnavara Backwaters / Boat Ride is optional unless explicitly confirmed included in active admin package settings.'
  ],
  cancellationSummary:
    'Rescheduling and refund eligibility follow Anthariksha Trekkers’ published Cancellation & Refund Policy for seasonal batches.'
};

/**
 * Pure IST expiry check for the Gokarna Beachside New Year 2027 campaign.
 * Uses server `ends_at` when provided by the live campaign feed; falls back to
 * the confirmed 30 Dec 2026 23:59:59 IST departure cutoff so expired offers and
 * booking CTAs never stay live on 31 Dec / 1 Jan if the feed is unavailable.
 */
export function isGokarnaNy27Expired(nowMs = Date.now(), serverEndsAt = null) {
  const cutoffIso = serverEndsAt || GOKARNA_NY27_CAMPAIGN.endsAt;
  const cutoffMs = Date.parse(cutoffIso);
  if (!Number.isFinite(cutoffMs)) return false;
  return Number(nowMs) > cutoffMs;
}

/**
 * Authoritative fallback config for New Year 2027 Twin Peak Options (Kudremukh & Kyatanamakki).
 * Live Supabase `get_live_campaigns('new-year-2027')` overrides prices, dates, slots & highlights when installed.
 */
export const NEW_YEAR_2027_CAMPAIGN = {
  slug: 'new-year-2027',
  title: 'New Year 2027 Mountain Expeditions',
  subtitle: 'Two iconic Chikmagalur ridge celebrations — pick your trail & transport option',
  couponCode: 'ATNEWYEAR2027',
  treks: [
    {
      id: 'kudremukh-new-year-2027',
      optionLabel: 'Option A',
      title: 'Kudremukh Trek — New Year 2027',
      shortTitle: 'Kudremukh Trek',
      location: 'Kalasa / Mullodi · Chikmagalur',
      duration: KUDREMUKH_BASE.duration || '2 Days',
      difficulty: KUDREMUKH_BASE.difficulty || 'Moderate',
      image: '/images/web/ridge-peak-1600.webp',
      originalPriceInr: 6499,
      campaignPriceInr: 3549,
      route: '/experiences/kudremukh-new-year-2027',
      highlights: [
        'Full approved Kudremukh National Park 7-hill summit itinerary (unchanged)',
        'Mullodi village homestay, freshly cooked food & sunrise walk',
        'Campaign-only New Year party vibes, campfire & music celebration'
      ]
    },
    {
      // No duration, location, difficulty or highlights here: they are unverified and come only
      // from the live server feed (the section is hidden until the campaign is live).
      id: 'kyatanamakki-new-year-2027',
      optionLabel: 'Option B',
      title: 'Kyatanamakki Hill Trek — New Year 2027',
      shortTitle: 'Kyatanamakki Hill Trek',
      image: '/images/web/mist-ridge-1600.webp',
      originalPriceInr: 5999,
      campaignPriceInr: 3499,
      route: '/experiences/kyatanamakki-new-year-2027'
    }
  ]
};

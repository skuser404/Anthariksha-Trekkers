import { EXPLORE_PLACES, TREK_NEARBY_MAP, getNearbyPlaces } from './explorePlaces.js';

/**
 * Curated region-specific nearby places for treks outside the Kudremukh / Kalasa /
 * Chikmagalur cluster. Grounded strictly in verified destination facts already in
 * `trekCatalog.js` and `seasonalCampaignCatalog.js` (no cross-region leakage and
 * no unverified claims).
 */
const VERIFIED_DESTINATION_NEARBY = {
  gokarna: [
    {
      slug: 'gokarna-coastal-beaches',
      name: 'Gokarna → Kudle → Om Coastline',
      region: 'Gokarna Coast · Karnataka',
      type: 'Coastline',
      image: '/images/treks/gokarna.jpg',
      description: 'Cliff-side coastal trail connecting Gokarna Main Beach, Kudle, Om, Half-Moon, and Paradise beaches.',
      highlights: ['Five beaches', 'Cliffside trail', 'Arabian Sea sunset']
    },
    {
      slug: 'gokarna-mahabaleshwara',
      name: 'Mahabaleshwara Temple & Gokarna Town',
      region: 'Gokarna · Uttara Kannada',
      type: 'Temple',
      image: '/images/campaigns/gokarna-new-year-2027.webp',
      description: 'Historic Atmalinga shrine in Gokarna town visited on arrival before heading along the beaches.',
      highlights: ['Atmalinga shrine', 'Old town walk', 'Mirjan Fort / Yana stop optional']
    }
  ],
  'gokarna-beachside-new-year-2027': [
    {
      slug: 'gokarna-ny-shoreline',
      name: 'Gokarna Beachside Campsite & Shoreline',
      region: 'Gokarna Coast · Karnataka',
      type: 'Coastal Stay',
      image: '/images/campaigns/gokarna-new-year-2027.webp',
      description: 'Beach exploration, sunset views, bonfire, and open-sky New Year celebration zone along the Gokarna coast.',
      highlights: ['Beachfront camp', 'Sunset coast', 'Bonfire & celebration']
    },
    {
      slug: 'murudeshwara-shiva-temple',
      name: 'Murudeshwara Shiva Temple',
      region: 'Murudeshwara · Coastal Karnataka',
      type: 'Temple',
      image: '/images/treks/gokarna.jpg',
      description: 'Coastal Shiva temple & seafront heritage stop visited on the Day 2 return circuit.',
      highlights: ['Coastal temple', 'Arabian Sea backdrop', 'Day 2 return stop']
    }
  ]
};

/**
 * Chikmagalur / Kudremukh-corridor treks not explicitly listed in `TREK_NEARBY_MAP`
 * that legitimately sit near the Horanadu / Kalasa / Samse / Somavathi circuit.
 */
const CHIKMAGALUR_NEARBY_MAP = {
  'kudremukh-new-year-2027': ['somavathi-falls', 'samse-tea', 'hanging-bridge'],
  kyatanamakki: ['horanadu', 'kalaseshwara'],
  gangadikal: ['kalaseshwara', 'samse-tea', 'somavathi-falls'],
  valikunja: ['somavathi-falls', 'horanadu'],
  seethabumi: ['horanadu', 'kalaseshwara'],
  'baba-budangiri': ['kalaseshwara', 'samse-tea'],
  'kemmangundi-z-point': ['samse-tea', 'kalaseshwara'],
  'deviramma-betta': ['kalaseshwara', 'samse-tea'],
  'narasimha-parvatha': ['horanadu', 'kalaseshwara'],
  'chikmagalur-backpacking': ['samse-tea', 'kalaseshwara', 'horanadu'],
  'merthi-gudda': ['kalaseshwara', 'horanadu'],
  'bandaje-ballalarayana-durga': ['hanging-bridge', 'samse-tea']
};

/**
 * Returns region-accurate Explore Nearby stops for a trek modal.
 * Never leaks Chikmagalur / Kalasa / Horanadu attractions onto Gokarna, Goa,
 * Himachal, Northeast, or other unrelated destinations.
 */
export function getTrekNearbyPlaces(trekId, trek = null) {
  if (!trekId || trek?.hideExploreNearby === true) return [];

  if (Object.prototype.hasOwnProperty.call(VERIFIED_DESTINATION_NEARBY, trekId)) {
    return VERIFIED_DESTINATION_NEARBY[trekId];
  }

  if (Object.prototype.hasOwnProperty.call(TREK_NEARBY_MAP, trekId)) {
    return getNearbyPlaces(trekId);
  }

  const mappedChik = CHIKMAGALUR_NEARBY_MAP[trekId];
  if (mappedChik) {
    return mappedChik
      .map((slug) => EXPLORE_PLACES.find((p) => p.slug === slug))
      .filter(Boolean);
  }

  const regionText = String(trek?.region || trek?.location || '').toLowerCase();
  if (/chikmagalur|chikkamagaluru|kudremukh|kalasa|samse|horanadu/.test(regionText)) {
    return EXPLORE_PLACES;
  }

  return [];
}

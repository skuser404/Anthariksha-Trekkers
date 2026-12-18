import { Mountain, Waves, Landmark, Home, Compass, Globe2, Tent, Trees, Camera, Briefcase, Sparkles } from 'lucide-react';

/**
 * The six booking categories (exact names from the Sector 01 brief).
 * Each one owns its own field set in ./fields/*.
 */
export const CATEGORIES = [
  {
    key: 'trekking',
    label: 'TREKKING',
    title: 'Trekking',
    icon: Mountain,
    cta: 'Search Adventures',
    blurb: 'Guided treks across the Western Ghats and beyond'
  },
  {
    key: 'activities',
    label: 'ACTIVITIES',
    title: 'Activities',
    icon: Waves,
    cta: 'Search Adventures',
    blurb: 'Night treks, waterfalls, camping and more'
  },
  {
    key: 'sightseeing',
    label: 'SIGHTSEEING',
    title: 'Sightseeing',
    icon: Landmark,
    cta: 'Search Adventures',
    blurb: 'Temples, estates, viewpoints and heritage'
  },
  {
    key: 'homestays',
    label: 'HOMESTAYS',
    title: 'Homestays',
    icon: Home,
    cta: 'Search Adventures',
    blurb: 'Village stays near the trailheads'
  },
  {
    key: 'explore',
    label: 'EXPLORE',
    title: 'Explore',
    icon: Compass,
    cta: 'Search Adventures',
    blurb: 'Browse everything by place, style and budget'
  },
  {
    key: 'international',
    label: 'INTERNATIONAL',
    title: 'International',
    icon: Globe2,
    cta: 'Search Adventures',
    blurb: 'Worldwide treks and custom international expeditions'
  }
];

export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key);
export const getCategory = (key) => CATEGORIES.find((c) => c.key === key) || CATEGORIES[0];

export const DIFFICULTY_OPTIONS = [
  { value: 'EASY', label: 'Easy' },
  { value: 'EASY_MODERATE', label: 'Easy–Moderate' },
  { value: 'MODERATE', label: 'Moderate' },
  { value: 'DIFFICULT', label: 'Difficult' }
];

/** Budget bands, per person, in INR. */
export const BUDGET_OPTIONS = [
  { value: 'u3k', label: 'Under ₹3,000', min: 0, max: 2999 },
  { value: '3-5k', label: '₹3,000 – ₹5,000', min: 3000, max: 5000 },
  { value: '5-10k', label: '₹5,000 – ₹10,000', min: 5000, max: 10000 },
  { value: '10-25k', label: '₹10,000 – ₹25,000', min: 10000, max: 25000 },
  { value: '25k+', label: '₹25,000 and above', min: 25000, max: Infinity }
];

/**
 * Activity types. Matched via explicit `activityTypes` tags in trekLocations.js
 * (never regex keyword-matching against prose, which caused false positives).
 * Types with no matching listing are shown as "On request".
 */
export const ACTIVITY_TYPES = [
  { value: 'night-trek', label: 'Night treks' },
  { value: 'sunrise', label: 'Sunrise treks' },
  { value: 'waterfall', label: 'Waterfall treks' },
  { value: 'camping', label: 'Camping' },
  { value: 'beach', label: 'Beach & coastal' },
  { value: 'paragliding', label: 'Paragliding' },
  { value: 'rafting', label: 'River rafting' },
  { value: 'kayaking', label: 'Kayaking' }
];

export const EXPERIENCE_CATEGORY_OPTIONS = [
  { value: 'trekking', label: 'Trekking' },
  { value: 'activities', label: 'Activities' },
  { value: 'sightseeing', label: 'Sightseeing' },
  { value: 'homestays', label: 'Stays with a homestay night' },
  { value: 'weekend', label: 'Weekend getaways' }
];

/**
 * Eight curated visual trekking & outdoor activity cards (Section 5).
 * Counts reflect actual listed catalogue matches when available; curated formats
 * show "Planned on request" rather than fabricated counts.
 */
export const PREMIUM_ACTIVITY_CARDS = [
  {
    key: 'trekking',
    label: 'Trekking',
    subtitle: 'Western Ghats peaks, shola ridgelines & guided summits',
    icon: Mountain,
    image: '/images/ridge-peak.jpg',
    to: '/search?cat=trekking&country=in',
    countFrom: (exps) => exps.filter((x) => x.categories.includes('trekking')).length
  },
  {
    key: 'sightseeing',
    label: 'Sightseeing',
    subtitle: 'Hoysala temples, fortresses, tea estates & waterfalls',
    icon: Landmark,
    image: '/images/monument-hampi.jpg',
    to: '/search?cat=sightseeing&country=in',
    countFrom: (exps) => exps.filter((x) => x.categories.includes('sightseeing')).length
  },
  {
    key: 'camping',
    label: 'Camping',
    subtitle: 'Hilltop tents, stargazing camps & lakeside evenings',
    icon: Tent,
    image: '/images/activity-camping.jpg',
    to: '/search?cat=activities&activity=camping',
    countFrom: (exps) => exps.filter((x) => x.activityTypes?.includes('camping')).length
  },
  {
    key: 'adventure-activities',
    label: 'Adventure Activities',
    subtitle: 'Waterfall rappelling, coastal cliff trails, rafting & more',
    icon: Waves,
    image: '/images/activity-paragliding.jpg',
    to: '/search?cat=activities',
    countFrom: (exps) => exps.filter((x) => x.categories.includes('activities')).length
  },
  {
    key: 'nature-trails',
    label: 'Nature Trails',
    subtitle: 'Quiet evergreen forest walks, streams & biodiversity belts',
    icon: Trees,
    image: '/images/twin-falls.jpg',
    to: '/destinations?category=nature',
    fallbackLabel: 'Explore regions'
  },
  {
    key: 'photography-trips',
    label: 'Photography Trips',
    subtitle: 'Cloud-sea sunrises, mist valleys & heritage architecture tours',
    icon: Camera,
    image: '/images/sunset-trekker.jpg',
    to: '/search?cat=activities&activity=sunrise',
    countFrom: (exps) => exps.filter((x) => x.activityTypes?.includes('sunrise')).length
  },
  {
    key: 'corporate-outings',
    label: 'Corporate Outings',
    subtitle: 'Coordinated team offsites, nature retreats & day treks from Bangalore',
    icon: Briefcase,
    image: '/images/activity-group-trek.jpg',
    to: '/contact?topic=corporate#plan',
    fallbackLabel: 'Custom batch dates'
  },
  {
    key: 'custom-experiences',
    label: 'Custom Experiences',
    subtitle: 'Private group itineraries built around your pace and calendar',
    icon: Sparkles,
    image: '/images/kumara-valley.jpg',
    to: '/contact#plan',
    fallbackLabel: 'Tailored itineraries'
  }
];

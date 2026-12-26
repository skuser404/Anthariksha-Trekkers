/**
 * Anthariksha Trekkers — Karnataka-First Regional Festival & Cultural Experience Engine
 *
 * Pure, deterministic, Asia/Kolkata (IST) data model & resolver with zero React
 * or Supabase dependencies so Node tests, public UI, and Theme Studio share one
 * source of truth.
 *
 * Rules:
 *  1. Karnataka ('KA') is the default website regional context (FIRST PRIORITY).
 *  2. Never infers precise user geolocation without permission. Visitors may
 *     optionally switch region context manually (stored as a UI preference only).
 *  3. Movable / lunar festivals NEVER hardcode unverified future dates: they use
 *     `dateMode: 'lunar_confirm'` with `startDate: null, endDate: null` until an
 *     administrator configures verified IST dates.
 *  4. Fixed solar observances carry IST month/day/duration hints with notes when
 *     pan-Indian panchangams may shift a day (e.g. Jan 14 vs Jan 15).
 *  5. Every greeting carries its own region & language metadata so region-specific
 *     greetings are never presented as if they apply to all of India.
 *  6. Outside configured festival dates, returns zero active festivals so the
 *     standard Anthariksha Forest theme displays cleanly.
 */

export const IST_OFFSET_MS = 330 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_REGIONAL_CONTEXT = 'ALL_INDIA';
export const REGION_PREF_STORAGE_KEY = 'anth-festival-region';
export const LOCAL_REGIONAL_OVERRIDES_KEY = 'anth-admin-regional-festivals-v1';

export const FESTIVAL_REGIONS = Object.freeze([
  { id: 'KA', label: 'Karnataka', shortLabel: 'Karnataka', priorityRank: 1 },
  { id: 'TN', label: 'Tamil Nadu', shortLabel: 'Tamil Nadu', priorityRank: 2 },
  { id: 'KL', label: 'Kerala', shortLabel: 'Kerala', priorityRank: 3 },
  { id: 'AP_TS', label: 'Andhra Pradesh & Telangana', shortLabel: 'AP & TS', priorityRank: 4 },
  { id: 'MH', label: 'Maharashtra', shortLabel: 'Maharashtra', priorityRank: 5 },
  { id: 'GA', label: 'Goa', shortLabel: 'Goa', priorityRank: 6 },
  { id: 'GJ', label: 'Gujarat', shortLabel: 'Gujarat', priorityRank: 7 },
  { id: 'RJ', label: 'Rajasthan', shortLabel: 'Rajasthan', priorityRank: 8 },
  { id: 'PB', label: 'Punjab', shortLabel: 'Punjab', priorityRank: 9 },
  { id: 'WB', label: 'West Bengal', shortLabel: 'West Bengal', priorityRank: 10 },
  { id: 'OD', label: 'Odisha', shortLabel: 'Odisha', priorityRank: 11 },
  { id: 'HP', label: 'Himachal Pradesh', shortLabel: 'Himachal', priorityRank: 12 },
  { id: 'UK', label: 'Uttarakhand', shortLabel: 'Uttarakhand', priorityRank: 13 },
  { id: 'NE', label: 'Northeast India', shortLabel: 'Northeast', priorityRank: 14 },
  { id: 'ALL_INDIA', label: 'All India', shortLabel: 'Pan-India', priorityRank: 99 }
]);

const REGION_MAP = Object.freeze(Object.fromEntries(FESTIVAL_REGIONS.map((r) => [r.id, r])));
const REGION_IDS = new Set(FESTIVAL_REGIONS.map((r) => r.id));

export const SUPPORTED_LANGUAGES = Object.freeze([
  { code: 'kn', label: 'Kannada (ಕನ್ನಡ)' },
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'Tamil (தமிழ்)' },
  { code: 'ml', label: 'Malayalam (മലയാളം)' },
  { code: 'te', label: 'Telugu (తెలుగు)' },
  { code: 'mr', label: 'Marathi (मराठी)' },
  { code: 'kok', label: 'Konkani' },
  { code: 'gu', label: 'Gujarati' },
  { code: 'hi', label: 'Hindi' },
  { code: 'pa', label: 'Punjabi' },
  { code: 'bn', label: 'Bengali' },
  { code: 'or', label: 'Odia' },
  { code: 'as', label: 'Assamese' }
]);

/**
 * Curated regional festival registry (Karnataka first, then South, West, North,
 * East, Himalayan, Northeast, and Pan-India observances).
 *
 * Notice on `startDate` / `endDate`:
 * - Fixed solar observances provide `month`, `day`, `durationDays` (IST).
 * - Movable lunar festivals keep `startDate: null, endDate: null` and
 *   `dateMode: 'lunar_confirm'` so unverified dates are never hardcoded.
 */
export const REGIONAL_FESTIVALS = Object.freeze([
  // ── 1. KARNATAKA (FIRST PRIORITY) ───────────────────────────────────────────
  {
    id: 'ka-makara-sankranti',
    name: 'Makara Sankranti',
    localName: 'ಮಕರ ಸಂಕ್ರಾಂತಿ',
    states: ['KA'],
    regionLabel: 'Karnataka',
    language: 'kn',
    dateMode: 'fixed_annual',
    month: 1,
    day: 14,
    durationDays: 3,
    startDate: null,
    endDate: null,
    dateNotes: 'Uttarayana solar transit falls on Jan 14 or Jan 15 depending on the panchangam year; confirm IST dates annually.',
    greetings: [
      { text: 'Happy Makara Sankranti', lang: 'en', regionLabel: 'Karnataka' },
      { text: 'Happy Sankranti', lang: 'en', regionLabel: 'Karnataka' },
      { text: 'ಮಕರ ಸಂಕ್ರಾಂತಿ ಹಬ್ಬದ ಶುಭಾಶಯಗಳು', lang: 'kn', regionLabel: 'Karnataka' }
    ],
    themeSlug: 'makar-sankranti',
    festivalDesign: 'sankranti_kites',
    accentPalette: { primary: '#173F5F', accent: '#B45309', highlight: '#F4C542' },
    heroImage: '/images/web/blue-sky-ridge-1600.webp',
    culturalNote: 'Harvest festival celebrated across Karnataka with ellu-bella, sugarcane, and kicchu hayisuvudu.',
    priority: 96,
    enabled: true
  },
  {
    id: 'ka-ugadi',
    name: 'Ugadi',
    localName: 'ಯುಗಾದಿ',
    states: ['KA'],
    regionLabel: 'Karnataka',
    language: 'kn',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'Lunisolar Chaitra Shukla Pratipada — confirm exact IST dates annually in Admin.',
    greetings: [
      { text: 'Happy Ugadi', lang: 'en', regionLabel: 'Karnataka' },
      { text: 'ಯುಗಾದಿ ಹಬ್ಬದ ಶುಭಾಶಯಗಳು', lang: 'kn', regionLabel: 'Karnataka' }
    ],
    themeSlug: 'ugadi',
    festivalDesign: 'ugadi_mango',
    accentPalette: { primary: '#203E1A', accent: '#9E5C10', highlight: '#F2C94C' },
    heroImage: '/images/web/monument-mysore-1600.webp',
    culturalNote: 'Kannada New Year welcoming spring with mango-leaf torans and bevu-bella.',
    priority: 95,
    enabled: true
  },
  {
    id: 'ka-mysuru-dasara',
    name: 'Mysuru Dasara',
    localName: 'ಮೈಸೂರು ದಸರಾ',
    states: ['KA'],
    regionLabel: 'Karnataka',
    language: 'kn',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 10,
    startDate: null,
    endDate: null,
    dateNotes: 'Lunar Ashwin Navaratri / Vijayadashami — confirm exact IST dates annually in Admin.',
    greetings: [
      { text: 'Happy Mysuru Dasara', lang: 'en', regionLabel: 'Karnataka' },
      { text: 'ಮೈಸೂರು ದಸರಾ ಹಬ್ಬದ ಶುಭಾಶಯಗಳು', lang: 'kn', regionLabel: 'Karnataka' }
    ],
    themeSlug: 'dussehra',
    festivalDesign: 'dussehra_victory',
    accentPalette: { primary: '#2F2113', accent: '#9B5E10', highlight: '#F5CB5C' },
    heroImage: '/images/web/monument-mysore-1600.webp',
    culturalNote: 'Nada Habba — Karnataka’s royal heritage celebration centered around Mysuru.',
    priority: 94,
    enabled: true
  },
  {
    id: 'ka-deepavali',
    name: 'Deepavali',
    localName: 'ದೀಪಾವಳಿ',
    states: ['KA'],
    regionLabel: 'Karnataka',
    language: 'kn',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 4,
    startDate: null,
    endDate: null,
    dateNotes: 'Lunar Kartika Amavasya — confirm exact IST dates annually in Admin.',
    greetings: [
      { text: 'Happy Deepavali', lang: 'en', regionLabel: 'Karnataka' },
      { text: 'ದೀಪಾವಳಿ ಹಬ್ಬದ ಶುಭಾಶಯಗಳು', lang: 'kn', regionLabel: 'Karnataka' }
    ],
    themeSlug: 'diwali-festival',
    festivalDesign: 'diwali_lights',
    accentPalette: { primary: '#3C1B0E', accent: '#A84A12', highlight: '#FFD166' },
    heroImage: '/images/web/monument-hampi-1600.webp',
    culturalNote: 'Festival of lights celebrating Naraka Chaturdashi, Lakshmi Puja, and Balipadyami across Karnataka.',
    priority: 95,
    enabled: true
  },
  {
    id: 'ka-kannada-rajyotsava',
    name: 'Kannada Rajyotsava',
    localName: 'ಕನ್ನಡ ರಾಜ್ಯೋತ್ಸವ',
    states: ['KA'],
    regionLabel: 'Karnataka',
    language: 'kn',
    dateMode: 'fixed_annual',
    month: 11,
    day: 1,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'Fixed annual observance on November 1 (IST).',
    greetings: [
      { text: 'Happy Kannada Rajyotsava', lang: 'en', regionLabel: 'Karnataka' },
      { text: 'ಕನ್ನಡ ರಾಜ್ಯೋತ್ಸವದ ಶುಭಾಶಯಗಳು', lang: 'kn', regionLabel: 'Karnataka' }
    ],
    themeSlug: 'forest-standard',
    festivalDesign: '',
    accentPalette: { primary: '#14251E', accent: '#B71C1C', highlight: '#F4C542' },
    heroImage: '/images/destinations/explorer/karnataka-800.webp',
    culturalNote: 'Karnataka Formation Day celebrated in crimson and turmeric-yellow heritage hues.',
    priority: 94,
    enabled: true
  },
  {
    id: 'ka-karaga',
    name: 'Bengaluru Karaga',
    localName: 'ಬೆಂಗಳೂರು ಕರಗ',
    states: ['KA'],
    regionLabel: 'Karnataka',
    language: 'kn',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'Chaitra Purnima lunar observance — confirm exact IST dates annually in Admin.',
    greetings: [
      { text: 'Bengaluru Karaga Wishes', lang: 'en', regionLabel: 'Karnataka' },
      { text: 'ಬೆಂಗಳೂರು ಕರಗದ ಶುಭಾಶಯಗಳು', lang: 'kn', regionLabel: 'Karnataka' }
    ],
    themeSlug: 'forest-standard',
    festivalDesign: '',
    accentPalette: { primary: '#1C2E24', accent: '#A8421B', highlight: '#F2C94C' },
    heroImage: '/images/web/horanadu-temple-view-1600.webp',
    culturalNote: 'One of Bengaluru’s oldest traditional cultural processions celebrating harmony and heritage.',
    priority: 88,
    enabled: true
  },
  {
    id: 'ka-hampi-utsava',
    name: 'Hampi Utsava',
    localName: 'ಹಂಪಿ ಉತ್ಸವ',
    states: ['KA'],
    regionLabel: 'Karnataka',
    language: 'kn',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 3,
    startDate: null,
    endDate: null,
    dateNotes: 'Annual state heritage festival dates announced by Karnataka Tourism; confirm in Admin.',
    greetings: [
      { text: 'Celebrating Hampi Utsava', lang: 'en', regionLabel: 'Karnataka' },
      { text: 'ಹಂಪಿ ಉತ್ಸವದ ಶುಭಾಶಯಗಳು', lang: 'kn', regionLabel: 'Karnataka' }
    ],
    themeSlug: 'forest-standard',
    festivalDesign: '',
    accentPalette: { primary: '#2F2113', accent: '#9B5E10', highlight: '#F2C94C' },
    heroImage: '/images/web/monument-hampi-1600.webp',
    culturalNote: 'Vijayanagara heritage celebration amid boulders, monuments, and the Tungabhadra valley.',
    priority: 84,
    enabled: true
  },

  // ── 2. TAMIL NADU ───────────────────────────────────────────────────────────
  {
    id: 'tn-pongal',
    name: 'Pongal',
    localName: 'பொங்கல்',
    states: ['TN'],
    regionLabel: 'Tamil Nadu',
    language: 'ta',
    dateMode: 'fixed_annual',
    month: 1,
    day: 14,
    durationDays: 4,
    startDate: null,
    endDate: null,
    dateNotes: 'Thai month harvest observance (Jan 14–17 IST); verify annually if solar shift applies.',
    greetings: [
      { text: 'Happy Pongal', lang: 'en', regionLabel: 'Tamil Nadu' },
      { text: 'Happy Thai Pongal', lang: 'en', regionLabel: 'Tamil Nadu' },
      { text: 'இனிய பொங்கல் நல்வாழ்த்துகள்', lang: 'ta', regionLabel: 'Tamil Nadu' }
    ],
    themeSlug: 'pongal',
    festivalDesign: 'pongal_harvest',
    accentPalette: { primary: '#1D4A1F', accent: '#B5520C', highlight: '#F4B400' },
    heroImage: '/images/destinations/tamil-nadu.jpg',
    culturalNote: 'Four-day Tamil harvest celebration honouring the sun, paddy fields, cattle, and kolam artistry.',
    priority: 90,
    enabled: true
  },
  {
    id: 'tn-puthandu',
    name: 'Tamil New Year',
    localName: 'தமிழ் புத்தாண்டு',
    states: ['TN'],
    regionLabel: 'Tamil Nadu',
    language: 'ta',
    dateMode: 'fixed_annual',
    month: 4,
    day: 14,
    durationDays: 1,
    startDate: null,
    endDate: null,
    dateNotes: 'Chithirai Puthandu solar observance; typically April 14 IST.',
    greetings: [
      { text: 'Happy Tamil New Year', lang: 'en', regionLabel: 'Tamil Nadu' },
      { text: 'இனிய தமிழ் புத்தாண்டு நல்வாழ்த்துகள்', lang: 'ta', regionLabel: 'Tamil Nadu' }
    ],
    themeSlug: 'pongal',
    festivalDesign: 'pongal_harvest',
    accentPalette: { primary: '#1D4A1F', accent: '#B5520C', highlight: '#F4B400' },
    heroImage: '/images/destinations/tamil-nadu.jpg',
    culturalNote: 'Traditional Tamil solar new year celebrated across the Nilgiris, coastal plains, and temple towns.',
    priority: 82,
    enabled: true
  },
  {
    id: 'tn-karthigai-deepam',
    name: 'Karthigai Deepam',
    localName: 'கார்த்திகை தீபம்',
    states: ['TN'],
    regionLabel: 'Tamil Nadu',
    language: 'ta',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'Karthigai full-moon lamp festival — confirm IST dates annually in Admin.',
    greetings: [
      { text: 'Happy Karthigai Deepam', lang: 'en', regionLabel: 'Tamil Nadu' }
    ],
    themeSlug: 'diwali-festival',
    festivalDesign: 'diwali_lights',
    accentPalette: { primary: '#3C1B0E', accent: '#A84A12', highlight: '#FFD166' },
    heroImage: '/images/destinations/tamil-nadu.jpg',
    culturalNote: 'Ancient Tamil festival of oil lamps lighting temple hills and courtyards.',
    priority: 80,
    enabled: true
  },

  // ── 3. KERALA ───────────────────────────────────────────────────────────────
  {
    id: 'kl-onam',
    name: 'Onam',
    localName: 'ഓണം',
    states: ['KL'],
    regionLabel: 'Kerala',
    language: 'ml',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 5,
    startDate: null,
    endDate: null,
    dateNotes: 'Malayalam Chingam / Thiruvonam — confirm exact IST dates annually in Admin.',
    greetings: [
      { text: 'Happy Onam', lang: 'en', regionLabel: 'Kerala' },
      { text: 'ഓണാശംസകൾ', lang: 'ml', regionLabel: 'Kerala' }
    ],
    themeSlug: 'onam',
    festivalDesign: 'onam_pookalam',
    accentPalette: { primary: '#193C28', accent: '#9B6310', highlight: '#F6D574' },
    heroImage: '/images/destinations/kerala.jpg',
    culturalNote: 'Kerala’s floral harvest celebration with pookalam art, kasavu ivory-gold, and backwater warmth.',
    priority: 89,
    enabled: true
  },
  {
    id: 'kl-vishu',
    name: 'Vishu',
    localName: 'വിഷു',
    states: ['KL'],
    regionLabel: 'Kerala',
    language: 'ml',
    dateMode: 'fixed_annual',
    month: 4,
    day: 14,
    durationDays: 1,
    startDate: null,
    endDate: null,
    dateNotes: 'Medam 1 solar new year; typically April 14 or 15 IST — verify annually.',
    greetings: [
      { text: 'Happy Vishu', lang: 'en', regionLabel: 'Kerala' },
      { text: 'വിഷു ആശംസകൾ', lang: 'ml', regionLabel: 'Kerala' }
    ],
    themeSlug: 'onam',
    festivalDesign: 'onam_pookalam',
    accentPalette: { primary: '#193C28', accent: '#B45309', highlight: '#F6D574' },
    heroImage: '/images/destinations/kerala.jpg',
    culturalNote: 'Kerala’s spring new year marked by golden konna blossoms and Vishukkani.',
    priority: 83,
    enabled: true
  },
  {
    id: 'kl-thrissur-pooram',
    name: 'Thrissur Pooram',
    localName: 'തൃശ്ശൂർ പൂരം',
    states: ['KL'],
    regionLabel: 'Kerala',
    language: 'ml',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 1,
    startDate: null,
    endDate: null,
    dateNotes: 'Medam Pooram nakshatra — confirm exact IST dates annually in Admin.',
    greetings: [{ text: 'Thrissur Pooram Wishes', lang: 'en', regionLabel: 'Kerala' }],
    themeSlug: 'onam',
    festivalDesign: 'onam_pookalam',
    accentPalette: { primary: '#193C28', accent: '#9B6310', highlight: '#F6D574' },
    heroImage: '/images/destinations/kerala.jpg',
    culturalNote: 'Kerala’s storied temple percussion and cultural gathering.',
    priority: 76,
    enabled: true
  },

  // ── 4. ANDHRA PRADESH & TELANGANA ───────────────────────────────────────────
  {
    id: 'ap-ts-sankranti',
    name: 'Sankranti',
    localName: 'సంక్రాంతి',
    states: ['AP_TS'],
    regionLabel: 'AP & Telangana',
    language: 'te',
    dateMode: 'fixed_annual',
    month: 1,
    day: 14,
    durationDays: 3,
    startDate: null,
    endDate: null,
    dateNotes: 'Bhogi, Makara Sankranti, and Kanuma (mid-January solar transit; confirm annually).',
    greetings: [
      { text: 'Happy Sankranti', lang: 'en', regionLabel: 'AP & Telangana' },
      { text: 'సంక్రాంతి శుభాకాంక్షలు', lang: 'te', regionLabel: 'AP & Telangana' }
    ],
    themeSlug: 'makar-sankranti',
    festivalDesign: 'sankranti_kites',
    accentPalette: { primary: '#173F5F', accent: '#B45309', highlight: '#FFD23F' },
    heroImage: '/images/web/blue-sky-ridge-1600.webp',
    culturalNote: 'Three-day Telugu harvest festival celebrated with muggulu, kites, and village gatherings.',
    priority: 88,
    enabled: true
  },
  {
    id: 'ap-ts-ugadi',
    name: 'Ugadi',
    localName: 'ఉగాది',
    states: ['AP_TS'],
    regionLabel: 'AP & Telangana',
    language: 'te',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 1,
    startDate: null,
    endDate: null,
    dateNotes: 'Chaitra Shukla Pratipada — confirm exact IST dates annually in Admin.',
    greetings: [
      { text: 'Happy Ugadi', lang: 'en', regionLabel: 'AP & Telangana' },
      { text: 'ఉగాది శుభాకాంక్షలు', lang: 'te', regionLabel: 'AP & Telangana' }
    ],
    themeSlug: 'ugadi',
    festivalDesign: 'ugadi_mango',
    accentPalette: { primary: '#203E1A', accent: '#9E5C10', highlight: '#FACC15' },
    heroImage: '/images/web/monument-hampi-1600.webp',
    culturalNote: 'Telugu New Year marked by Ugadi pachadi and fresh mango-leaf doorways.',
    priority: 86,
    enabled: true
  },
  {
    id: 'ts-bathukamma',
    name: 'Bathukamma',
    localName: 'బతుకమ్మ',
    states: ['AP_TS'],
    regionLabel: 'Telangana',
    language: 'te',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 9,
    startDate: null,
    endDate: null,
    dateNotes: 'Autumn nine-day floral festival preceding Dasara — confirm IST dates annually.',
    greetings: [{ text: 'Happy Bathukamma', lang: 'en', regionLabel: 'Telangana' }],
    themeSlug: 'navratri',
    festivalDesign: 'navratri_garba',
    accentPalette: { primary: '#3E1635', accent: '#A82654', highlight: '#FBBF24' },
    heroImage: '/images/web/ridge-peak-1600.webp',
    culturalNote: 'Telangana’s vibrant floral festival celebrating community, water bodies, and nature.',
    priority: 84,
    enabled: true
  },
  {
    id: 'ts-bonalu',
    name: 'Bonalu',
    localName: 'బోనాలు',
    states: ['AP_TS'],
    regionLabel: 'Telangana',
    language: 'te',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 3,
    startDate: null,
    endDate: null,
    dateNotes: 'Ashadam month observance (July–August) — confirm IST dates annually.',
    greetings: [{ text: 'Happy Bonalu', lang: 'en', regionLabel: 'Telangana' }],
    themeSlug: 'forest-standard',
    festivalDesign: '',
    accentPalette: { primary: '#442014', accent: '#B45309', highlight: '#F2C94C' },
    heroImage: '/images/web/horanadu-temple-view-1600.webp',
    culturalNote: 'Annual monsoon thanksgiving festival celebrated across Hyderabad and Telangana.',
    priority: 82,
    enabled: true
  },

  // ── 5. MAHARASHTRA & GOA ────────────────────────────────────────────────────
  {
    id: 'mh-gudi-padwa',
    name: 'Gudi Padwa',
    localName: 'गुढी पाडवा',
    states: ['MH'],
    regionLabel: 'Maharashtra',
    language: 'mr',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 1,
    startDate: null,
    endDate: null,
    dateNotes: 'Chaitra Shukla Pratipada — confirm exact IST dates annually.',
    greetings: [{ text: 'Happy Gudi Padwa', lang: 'en', regionLabel: 'Maharashtra' }],
    themeSlug: 'gudi-padwa',
    festivalDesign: 'gudi_padwa',
    accentPalette: { primary: '#4A1E12', accent: '#9C4A07', highlight: '#FBBF24' },
    heroImage: '/images/destinations/maharashtra.jpg',
    culturalNote: 'Marathi New Year welcoming spring and Sahyadri fort-trail season.',
    priority: 82,
    enabled: true
  },
  {
    id: 'mh-ganesh-chaturthi',
    name: 'Ganesh Chaturthi',
    localName: 'गणेश चतुर्थी',
    states: ['MH', 'KA', 'GA'],
    regionLabel: 'Maharashtra & Konkan',
    language: 'mr',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 10,
    startDate: null,
    endDate: null,
    dateNotes: 'Bhadrapada Shukla Chaturthi — confirm exact IST dates annually.',
    greetings: [{ text: 'Happy Ganesh Chaturthi', lang: 'en', regionLabel: 'Maharashtra & Karnataka' }],
    themeSlug: 'ganesh-chaturthi',
    festivalDesign: 'ganesh_modak',
    accentPalette: { primary: '#491B14', accent: '#B04614', highlight: '#FBBF24' },
    heroImage: '/images/destinations/maharashtra.jpg',
    culturalNote: 'Celebrated widely across Maharashtra, Karnataka, and Goa with eco-conscious heritage spirit.',
    priority: 85,
    enabled: true
  },
  {
    id: 'ga-shigmo',
    name: 'Shigmo',
    localName: 'शिगमो',
    states: ['GA'],
    regionLabel: 'Goa',
    language: 'kok',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 5,
    startDate: null,
    endDate: null,
    dateNotes: 'Goan spring folk festival — confirm exact IST dates annually.',
    greetings: [{ text: 'Happy Shigmo', lang: 'en', regionLabel: 'Goa' }],
    themeSlug: 'holi',
    festivalDesign: 'holi_colours',
    accentPalette: { primary: '#441645', accent: '#A6235E', highlight: '#FACC15' },
    heroImage: '/images/web/ridge-peak-1600.webp',
    culturalNote: 'Traditional Konkani spring celebration of colour, music, and harvest gratitude.',
    priority: 75,
    enabled: true
  },
  {
    id: 'ga-carnival',
    name: 'Goa Carnival',
    localName: 'Goa Carnival',
    states: ['GA'],
    regionLabel: 'Goa',
    language: 'en',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 4,
    startDate: null,
    endDate: null,
    dateNotes: 'Pre-Lenten movable dates (usually February) — confirm annually.',
    greetings: [{ text: 'Season of Goa Carnival', lang: 'en', regionLabel: 'Goa' }],
    themeSlug: 'forest-standard',
    festivalDesign: '',
    accentPalette: { primary: '#13313D', accent: '#B45309', highlight: '#F4C542' },
    heroImage: '/images/web/ridge-peak-1600.webp',
    culturalNote: 'Coastal Goan celebration of music, parades, and community hospitality.',
    priority: 70,
    enabled: true
  },

  // ── 6. GUJARAT, RAJASTHAN & PUNJAB ──────────────────────────────────────────
  {
    id: 'gj-uttarayan',
    name: 'Uttarayan',
    localName: 'ઉત્તરાયણ',
    states: ['GJ'],
    regionLabel: 'Gujarat',
    language: 'gu',
    dateMode: 'fixed_annual',
    month: 1,
    day: 14,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'International Kite Festival window (Jan 14–15 IST).',
    greetings: [{ text: 'Happy Uttarayan', lang: 'en', regionLabel: 'Gujarat' }],
    themeSlug: 'makar-sankranti',
    festivalDesign: 'sankranti_kites',
    accentPalette: { primary: '#173F5F', accent: '#C2410C', highlight: '#FFD23F' },
    heroImage: '/images/web/blue-sky-ridge-1600.webp',
    culturalNote: 'Gujarat’s celebrated kite-sky harvest festival welcoming longer sunny days.',
    priority: 80,
    enabled: true
  },
  {
    id: 'gj-navratri',
    name: 'Navratri',
    localName: 'નવરાત્રિ',
    states: ['GJ'],
    regionLabel: 'Gujarat',
    language: 'gu',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 9,
    startDate: null,
    endDate: null,
    dateNotes: 'Sharad Navratri lunar dates — confirm annually in Admin.',
    greetings: [{ text: 'Happy Navratri', lang: 'en', regionLabel: 'Gujarat' }],
    themeSlug: 'navratri',
    festivalDesign: 'navratri_garba',
    accentPalette: { primary: '#3A0F3F', accent: '#A82654', highlight: '#FBBF24' },
    heroImage: '/images/destinations/rajasthan.jpg',
    culturalNote: 'Nine nights of garba, lamp art, and autumn celebration.',
    priority: 81,
    enabled: true
  },
  {
    id: 'rj-teej',
    name: 'Teej',
    localName: 'तीज',
    states: ['RJ'],
    regionLabel: 'Rajasthan',
    language: 'hi',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'Shravana Teej monsoon observance — confirm annually.',
    greetings: [{ text: 'Happy Teej', lang: 'en', regionLabel: 'Rajasthan' }],
    themeSlug: 'monsoon-treks',
    festivalDesign: 'monsoon_mist',
    accentPalette: { primary: '#1F4A2E', accent: '#A6235E', highlight: '#F4C542' },
    heroImage: '/images/destinations/rajasthan.jpg',
    culturalNote: 'Rajasthan’s monsoon celebration of greenery, folk heritage, and seasonal joy.',
    priority: 74,
    enabled: true
  },
  {
    id: 'rj-gangaur',
    name: 'Gangaur',
    localName: 'गणगौर',
    states: ['RJ'],
    regionLabel: 'Rajasthan',
    language: 'hi',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'Chaitra month observance — confirm annually.',
    greetings: [{ text: 'Happy Gangaur', lang: 'en', regionLabel: 'Rajasthan' }],
    themeSlug: 'spring-adventure',
    festivalDesign: 'spring_bloom',
    accentPalette: { primary: '#491A2B', accent: '#A83254', highlight: '#F4C542' },
    heroImage: '/images/destinations/rajasthan.jpg',
    culturalNote: 'Spring celebration honouring heritage and harvests across Rajasthan.',
    priority: 72,
    enabled: true
  },
  {
    id: 'pb-lohri',
    name: 'Lohri',
    localName: 'ਲੋਹੜੀ',
    states: ['PB'],
    regionLabel: 'Punjab',
    language: 'pa',
    dateMode: 'fixed_annual',
    month: 1,
    day: 13,
    durationDays: 1,
    startDate: null,
    endDate: null,
    dateNotes: 'Observed the evening before Makar Sankranti (typically Jan 13 IST).',
    greetings: [{ text: 'Happy Lohri', lang: 'en', regionLabel: 'Punjab' }],
    themeSlug: 'makar-sankranti',
    festivalDesign: 'sankranti_kites',
    accentPalette: { primary: '#3B2A0B', accent: '#B45309', highlight: '#FACC15' },
    heroImage: '/images/web/hero-sunrise-1600.webp',
    culturalNote: 'Winter bonfire harvest celebration across Punjab and northern foothills.',
    priority: 79,
    enabled: true
  },
  {
    id: 'pb-baisakhi',
    name: 'Baisakhi',
    localName: 'ਵਿਸਾਖੀ',
    states: ['PB'],
    regionLabel: 'Punjab',
    language: 'pa',
    dateMode: 'fixed_annual',
    month: 4,
    day: 13,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'Solar harvest observance typically falls on April 13 or 14 IST; confirm annually.',
    greetings: [{ text: 'Happy Baisakhi', lang: 'en', regionLabel: 'Punjab' }],
    themeSlug: 'baisakhi',
    festivalDesign: 'baisakhi_harvest',
    accentPalette: { primary: '#283B17', accent: '#A65D0E', highlight: '#FACC15' },
    heroImage: '/images/web/blue-sky-ridge-1600.webp',
    culturalNote: 'Golden wheat-harvest festival ushering in the bright Himalayan spring season.',
    priority: 79,
    enabled: true
  },

  // ── 7. WEST BENGAL & ODISHA ─────────────────────────────────────────────────
  {
    id: 'wb-durga-puja',
    name: 'Durga Puja',
    localName: 'দুর্গাপূজা',
    states: ['WB'],
    regionLabel: 'West Bengal',
    language: 'bn',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 5,
    startDate: null,
    endDate: null,
    dateNotes: 'Ashwin Shukla Shashthi–Dashami — confirm exact IST dates annually.',
    greetings: [{ text: 'Subho Sharadiya', lang: 'bn', regionLabel: 'West Bengal' }],
    themeSlug: 'dussehra',
    festivalDesign: 'dussehra_victory',
    accentPalette: { primary: '#491A2B', accent: '#B45309', highlight: '#F5CB5C' },
    heroImage: '/images/web/ridge-peak-1600.webp',
    culturalNote: 'Autumn celebration of art, community, and cultural heritage in Bengal.',
    priority: 81,
    enabled: true
  },
  {
    id: 'wb-poila-boishakh',
    name: 'Poila Boishakh',
    localName: 'পহেলা বৈশাখ',
    states: ['WB'],
    regionLabel: 'West Bengal',
    language: 'bn',
    dateMode: 'fixed_annual',
    month: 4,
    day: 14,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'Bengali New Year typically falls on April 14 or 15 IST; confirm annually.',
    greetings: [{ text: 'Subho Noboborsho', lang: 'bn', regionLabel: 'West Bengal' }],
    themeSlug: 'spring-adventure',
    festivalDesign: 'spring_bloom',
    accentPalette: { primary: '#491A2B', accent: '#B91C1C', highlight: '#F4C542' },
    heroImage: '/images/web/ridge-peak-1600.webp',
    culturalNote: 'Bengali New Year celebrated with morning music, art, and seasonal renewal.',
    priority: 74,
    enabled: true
  },
  {
    id: 'od-rath-yatra',
    name: 'Rath Yatra',
    localName: 'ରଥ ଯାତ୍ରା',
    states: ['OD'],
    regionLabel: 'Odisha',
    language: 'or',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'Ashadha Shukla Dwitiya — confirm exact IST dates annually.',
    greetings: [{ text: 'Happy Rath Yatra', lang: 'en', regionLabel: 'Odisha' }],
    themeSlug: 'ram-navami',
    festivalDesign: 'temple_flags_dawn',
    accentPalette: { primary: '#442014', accent: '#A84B14', highlight: '#F2C94C' },
    heroImage: '/images/web/horanadu-temple-view-1600.webp',
    culturalNote: 'Historic chariot festival celebrated in Puri and across Odisha.',
    priority: 75,
    enabled: true
  },
  {
    id: 'od-raja-parba',
    name: 'Raja Parba',
    localName: 'ରଜ ପର୍ବ',
    states: ['OD'],
    regionLabel: 'Odisha',
    language: 'or',
    dateMode: 'fixed_annual',
    month: 6,
    day: 14,
    durationDays: 3,
    startDate: null,
    endDate: null,
    dateNotes: 'Three-day mid-June agrarian monsoon festival (confirm IST dates annually).',
    greetings: [{ text: 'Happy Raja Parba', lang: 'en', regionLabel: 'Odisha' }],
    themeSlug: 'monsoon-treks',
    festivalDesign: 'monsoon_mist',
    accentPalette: { primary: '#13303B', accent: '#1A5E7A', highlight: '#A7F3D0' },
    heroImage: '/images/treks/dudhsagar.jpg',
    culturalNote: 'Odisha’s celebration welcoming monsoon rains and celebrating the earth.',
    priority: 71,
    enabled: true
  },

  // ── 8. HIMALAYAN STATES & NORTHEAST INDIA ───────────────────────────────────
  {
    id: 'hp-kullu-dussehra',
    name: 'Kullu Dussehra',
    localName: 'Kullu Dussehra',
    states: ['HP'],
    regionLabel: 'Himachal Pradesh',
    language: 'hi',
    dateMode: 'lunar_confirm',
    month: null,
    day: null,
    durationDays: 7,
    startDate: null,
    endDate: null,
    dateNotes: 'Begins on Vijayadashami — confirm exact IST dates annually.',
    greetings: [{ text: 'Kullu Dussehra Wishes', lang: 'en', regionLabel: 'Himachal Pradesh' }],
    themeSlug: 'dussehra',
    festivalDesign: 'dussehra_victory',
    accentPalette: { primary: '#13293D', accent: '#9B5E10', highlight: '#F5CB5C' },
    heroImage: '/images/destinations/himachal.jpg',
    culturalNote: 'Mountain valley cultural gathering across Kullu and Dhauladhar ridges.',
    priority: 74,
    enabled: true
  },
  {
    id: 'uk-uttarayani',
    name: 'Uttarayani',
    localName: 'उत्तरायणी',
    states: ['UK'],
    regionLabel: 'Uttarakhand',
    language: 'hi',
    dateMode: 'fixed_annual',
    month: 1,
    day: 14,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'Observed on Makar Sankranti in Kumaon & Garhwal (Jan 14–15 IST).',
    greetings: [{ text: 'Happy Uttarayani', lang: 'en', regionLabel: 'Uttarakhand' }],
    themeSlug: 'winter-himalayan-adventure',
    festivalDesign: 'himalayan_winter',
    accentPalette: { primary: '#13293D', accent: '#1F567D', highlight: '#F2C14E' },
    heroImage: '/images/destinations/uttarakhand.jpg',
    culturalNote: 'Mountain harvest & fair celebrating winter sunshine in Uttarakhand valleys.',
    priority: 76,
    enabled: true
  },
  {
    id: 'uk-phool-dei',
    name: 'Phool Dei',
    localName: 'फूल देई',
    states: ['UK'],
    regionLabel: 'Uttarakhand',
    language: 'hi',
    dateMode: 'fixed_annual',
    month: 3,
    day: 14,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'Chaitra Sankranti mid-March spring festival; confirm annually.',
    greetings: [{ text: 'Happy Phool Dei', lang: 'en', regionLabel: 'Uttarakhand' }],
    themeSlug: 'spring-adventure',
    festivalDesign: 'spring_bloom',
    accentPalette: { primary: '#17402D', accent: '#2E704A', highlight: '#FBCFE8' },
    heroImage: '/images/destinations/uttarakhand.jpg',
    culturalNote: 'Himalayan spring festival of blossoms welcoming clearer trekking trails.',
    priority: 72,
    enabled: true
  },
  {
    id: 'ne-magh-bihu',
    name: 'Magh Bihu',
    localName: 'মাঘ বিহু',
    states: ['NE'],
    regionLabel: 'Assam & Northeast',
    language: 'as',
    dateMode: 'fixed_annual',
    month: 1,
    day: 14,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'Bhogali Bihu harvest observance (mid-January; confirm annually).',
    greetings: [{ text: 'Happy Magh Bihu', lang: 'en', regionLabel: 'Assam' }],
    themeSlug: 'makar-sankranti',
    festivalDesign: 'sankranti_kites',
    accentPalette: { primary: '#1D4A1F', accent: '#B45309', highlight: '#F4C542' },
    heroImage: '/images/web/ridge-peak-1600.webp',
    culturalNote: 'Assamese harvest feast marking the close of the winter harvest season.',
    priority: 77,
    enabled: true
  },
  {
    id: 'ne-bohag-bihu',
    name: 'Bohag Bihu',
    localName: 'বহাগ বিহু',
    states: ['NE'],
    regionLabel: 'Assam & Northeast',
    language: 'as',
    dateMode: 'fixed_annual',
    month: 4,
    day: 14,
    durationDays: 3,
    startDate: null,
    endDate: null,
    dateNotes: 'Rongali Bihu Assamese New Year (mid-April; confirm annually).',
    greetings: [{ text: 'Happy Bohag Bihu', lang: 'en', regionLabel: 'Assam' }],
    themeSlug: 'spring-adventure',
    festivalDesign: 'spring_bloom',
    accentPalette: { primary: '#1F4D3A', accent: '#B91C1C', highlight: '#FDE68A' },
    heroImage: '/images/web/ridge-peak-1600.webp',
    culturalNote: 'Spring New Year celebrated across Assam with music, dance, and hospitality.',
    priority: 78,
    enabled: true
  },
  {
    id: 'ne-hornbill',
    name: 'Hornbill Festival',
    localName: 'Hornbill Festival',
    states: ['NE'],
    regionLabel: 'Nagaland & Northeast',
    language: 'en',
    dateMode: 'fixed_annual',
    month: 12,
    day: 1,
    durationDays: 10,
    startDate: null,
    endDate: null,
    dateNotes: 'Fixed annual heritage window Dec 1–10 (IST) in Nagaland.',
    greetings: [{ text: 'Hornbill Festival · Nagaland', lang: 'en', regionLabel: 'Northeast' }],
    themeSlug: 'autumn-exploration',
    festivalDesign: 'autumn_trails',
    accentPalette: { primary: '#382516', accent: '#9E4C14', highlight: '#FCD34D' },
    heroImage: '/images/web/ridge-peak-1600.webp',
    culturalNote: 'Celebration of Northeast India’s diverse tribal heritage, craft, and mountain trails.',
    priority: 77,
    enabled: true
  },

  // ── 9. PAN-INDIA NATIONAL & SHARED CELEBRATIONS ─────────────────────────────
  {
    id: 'in-christmas',
    name: 'Christmas',
    localName: 'Christmas',
    states: ['ALL_INDIA'],
    regionLabel: 'Pan-India',
    language: 'en',
    dateMode: 'fixed_annual',
    month: 12,
    day: 20,
    durationDays: 7,
    startDate: null,
    endDate: null,
    dateNotes: 'Fixed seasonal celebration window Dec 20–26 IST.',
    greetings: [
      { text: 'Merry Christmas', lang: 'en', regionLabel: 'Pan-India' },
      { text: 'Warm Holiday Wishes', lang: 'en', regionLabel: 'Seasonal' },
      { text: 'Season’s Greetings', lang: 'en', regionLabel: 'Pan-India' }
    ],
    themeSlug: 'christmas-new-year-grand',
    festivalDesign: 'christmas_holiday',
    accentPalette: { primary: '#0B1A33', accent: '#B71C1C', highlight: '#F5C542' },
    heroImage: '/images/treks/kuari-pass.jpg',
    culturalNote: 'Winter celebration across coastal towns, Coorg estates, and Himalayan pine camps.',
    priority: 90,
    enabled: true
  },
  {
    id: 'in-new-year',
    name: 'New Year',
    localName: 'New Year',
    states: ['ALL_INDIA'],
    regionLabel: 'Pan-India',
    language: 'en',
    dateMode: 'fixed_annual',
    month: 12,
    day: 28,
    durationDays: 7,
    startDate: null,
    endDate: null,
    dateNotes: 'Dec 28 – Jan 3 IST year-end summit window.',
    greetings: [
      { text: 'Happy New Year', lang: 'en', regionLabel: 'Pan-India' },
      { text: 'ಹೊಸ ವರ್ಷದ ಶುಭಾಶಯಗಳು', lang: 'kn', regionLabel: 'Karnataka' }
    ],
    themeSlug: 'new-year-celebration',
    festivalDesign: 'new_year_sunrise',
    accentPalette: { primary: '#131C35', accent: '#9A5410', highlight: '#FFD166' },
    heroImage: '/images/web/hero-sunrise-1600.webp',
    culturalNote: 'Year-end campfire gatherings and first-sunrise ridge departures.',
    priority: 89,
    enabled: true
  },
  {
    id: 'in-republic-day',
    name: 'Republic Day',
    localName: 'Republic Day',
    states: ['ALL_INDIA'],
    regionLabel: 'Pan-India',
    language: 'en',
    dateMode: 'fixed_annual',
    month: 1,
    day: 25,
    durationDays: 3,
    startDate: null,
    endDate: null,
    dateNotes: 'Fixed national observance Jan 25–27 IST.',
    greetings: [{ text: 'Happy Republic Day', lang: 'en', regionLabel: 'India' }],
    themeSlug: 'republic-day',
    festivalDesign: 'republic_parade',
    accentPalette: { primary: '#0F2A4A', accent: '#C2410C', highlight: '#FF9933' },
    heroImage: '/images/destinations/himachal.jpg',
    culturalNote: 'Honouring India’s Constitution and exploring forts, heritage, and peaks.',
    priority: 92,
    enabled: true
  },
  {
    id: 'in-independence-day',
    name: 'Independence Day',
    localName: 'Independence Day',
    states: ['ALL_INDIA'],
    regionLabel: 'Pan-India',
    language: 'en',
    dateMode: 'fixed_annual',
    month: 8,
    day: 13,
    durationDays: 5,
    startDate: null,
    endDate: null,
    dateNotes: 'Fixed national observance Aug 13–17 IST.',
    greetings: [{ text: 'Happy Independence Day', lang: 'en', regionLabel: 'India' }],
    themeSlug: 'independence-day',
    festivalDesign: 'independence_tricolour',
    accentPalette: { primary: '#12395A', accent: '#C2410C', highlight: '#FF9933' },
    heroImage: '/images/destinations/ladakh.jpg',
    culturalNote: 'Celebrating India’s landscapes, heritage forts, and responsible travel.',
    priority: 92,
    enabled: true
  },
  {
    id: 'in-gandhi-jayanti',
    name: 'Gandhi Jayanti',
    localName: 'Gandhi Jayanti',
    states: ['ALL_INDIA'],
    regionLabel: 'Pan-India',
    language: 'en',
    dateMode: 'fixed_annual',
    month: 10,
    day: 1,
    durationDays: 2,
    startDate: null,
    endDate: null,
    dateNotes: 'Fixed national observance Oct 1–2 IST.',
    greetings: [{ text: 'Gandhi Jayanti · Clean Trails', lang: 'en', regionLabel: 'India' }],
    themeSlug: 'gandhi-jayanti',
    festivalDesign: 'gandhi_khadi',
    accentPalette: { primary: '#2F3B2A', accent: '#9A3412', highlight: '#E7D8B5' },
    heroImage: '/images/web/cliff-summit-1600.webp',
    culturalNote: 'Dedicated to responsible trekking, zero-plastic watersheds, and rural heritage.',
    priority: 85,
    enabled: true
  }
]);

// ── Date & IST Helpers ──────────────────────────────────────────────────────
export function istYearMonthDay(ms) {
  const d = new Date(ms + IST_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate()
  };
}

export function istDayStartMs(year, month, day) {
  return Date.UTC(year, month - 1, day, 0, 0, 0) - IST_OFFSET_MS;
}

function parseIsoOrDate(raw, endOfDay = false) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-').map(Number);
    return istDayStartMs(y, m, d) + (endOfDay ? DAY_MS : 0);
  }
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}

export function normalizeRegionId(region) {
  const key = String(region || '').trim().toUpperCase();
  return REGION_IDS.has(key) ? key : DEFAULT_REGIONAL_CONTEXT;
}

/**
 * Normalizes a festival record (from built-in registry, DB, or admin local draft).
 */
export function normalizeRegionalFestival(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const name = String(raw.name || '').trim();
  if (!id || !name) return null;
  const states = Array.isArray(raw.states) && raw.states.length
    ? [...new Set(raw.states.map((s) => normalizeRegionId(s)))]
    : ['ALL_INDIA'];
  const greetings = Array.isArray(raw.greetings)
    ? raw.greetings
      .map((g) => {
        if (typeof g === 'string') {
          const text = g.replace(/[<>]/g, '').trim();
          return text ? { text: text.slice(0, 80), lang: raw.language || 'en', regionLabel: raw.regionLabel || REGION_MAP[states[0]]?.shortLabel || 'India' } : null;
        }
        const text = String(g?.text || '').replace(/[<>]/g, '').trim();
        if (!text) return null;
        return {
          text: text.slice(0, 80),
          lang: String(g?.lang || raw.language || 'en').slice(0, 8),
          regionLabel: String(g?.regionLabel || raw.regionLabel || REGION_MAP[states[0]]?.shortLabel || 'India').replace(/[<>]/g, '').slice(0, 32)
        };
      })
      .filter(Boolean)
    : [];
  const prio = Number(raw.priority);
  const dateMode = raw.dateMode === 'fixed_annual' ? 'fixed_annual' : raw.dateMode === 'explicit' ? 'explicit' : 'lunar_confirm';
  return {
    id: id.slice(0, 64),
    name: name.replace(/[<>]/g, '').slice(0, 80),
    localName: String(raw.localName || raw.local_name || name).replace(/[<>]/g, '').slice(0, 80),
    states,
    regionLabel: String(raw.regionLabel || raw.region_label || REGION_MAP[states[0]]?.shortLabel || 'India').replace(/[<>]/g, '').slice(0, 40),
    language: String(raw.language || 'en').slice(0, 8),
    dateMode,
    month: dateMode === 'fixed_annual' && Number.isInteger(Number(raw.month)) ? Number(raw.month) : null,
    day: dateMode === 'fixed_annual' && Number.isInteger(Number(raw.day)) ? Number(raw.day) : null,
    durationDays: Math.max(1, Math.min(30, Number(raw.durationDays ?? raw.duration_days) || 3)),
    startDate: raw.startDate ?? raw.start_date ?? null,
    endDate: raw.endDate ?? raw.end_date ?? null,
    dateNotes: String(raw.dateNotes ?? raw.date_notes ?? '').replace(/[<>]/g, '').slice(0, 240),
    greetings: greetings.length ? greetings : [{ text: `Happy ${name.replace(/[<>]/g, '').slice(0, 60)}`, lang: raw.language || 'en', regionLabel: raw.regionLabel || 'India' }],
    themeSlug: String(raw.themeSlug ?? raw.theme_slug ?? 'forest-standard').trim() || 'forest-standard',
    festivalDesign: String(raw.festivalDesign ?? raw.festival_design ?? '').trim(),
    accentPalette: raw.accentPalette || raw.accent_palette || null,
    heroImage: String(raw.heroImage ?? raw.hero_image ?? '').trim() || null,
    culturalNote: String(raw.culturalNote ?? raw.cultural_note ?? '').replace(/[<>]/g, '').slice(0, 240),
    priority: Number.isFinite(prio) ? Math.max(0, Math.min(100, Math.round(prio))) : 50,
    enabled: raw.enabled !== false
  };
}

/**
 * Checks whether a normalized festival is active at `nowMs` (IST).
 * Explicit startDate/endDate override fixed annual windows (useful for confirmed
 * lunar festivals or custom schedules).
 */
export function isRegionalFestivalActive(festival, nowMs = Date.now()) {
  const f = normalizeRegionalFestival(festival);
  if (!f || !f.enabled) return false;
  const sExplicit = parseIsoOrDate(f.startDate, false);
  const eExplicit = parseIsoOrDate(f.endDate, true);
  if (sExplicit != null && eExplicit != null && eExplicit > sExplicit) {
    return sExplicit <= nowMs && nowMs < eExplicit;
  }
  if (f.dateMode === 'fixed_annual' && f.month >= 1 && f.month <= 12 && f.day >= 1 && f.day <= 31) {
    const { year } = istYearMonthDay(nowMs);
    for (const y of [year - 1, year, year + 1]) {
      const start = istDayStartMs(y, f.month, f.day);
      const end = start + f.durationDays * DAY_MS;
      if (start <= nowMs && nowMs < end) return true;
    }
  }
  return false;
}

/**
 * Merges base registry with optional DB rows or admin preview overrides by `id`.
 */
export function mergeRegionalFestivals(base = REGIONAL_FESTIVALS, overrides = []) {
  const map = new Map();
  for (const item of Array.isArray(base) ? base : []) {
    const norm = normalizeRegionalFestival(item);
    if (norm) map.set(norm.id, norm);
  }
  for (const ov of Array.isArray(overrides) ? overrides : []) {
    const norm = normalizeRegionalFestival(ov);
    if (norm) map.set(norm.id, norm);
  }
  return [...map.values()];
}

/**
 * Resolves all active regional festivals at `nowMs` ordered deterministically:
 *   1. Exact match for selected `region` (defaults to `'KA'` — Karnataka FIRST!)
 *   2. Karnataka ('KA') priority bonus when region is `'KA'` or `'ALL_INDIA'`
 *   3. `festival.priority` descending
 *   4. Pan-India shared celebrations after regional priority matches
 *   5. `id` A→Z tie-break
 */
export function resolveActiveRegionalFestivals({
  now = Date.now(),
  region = DEFAULT_REGIONAL_CONTEXT,
  festivals = REGIONAL_FESTIVALS
} = {}) {
  const nowMs = typeof now === 'number' ? now : Date.parse(String(now));
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  const targetRegion = normalizeRegionId(region);

  const active = (Array.isArray(festivals) ? festivals : [])
    .map(normalizeRegionalFestival)
    .filter((f) => f && isRegionalFestivalActive(f, safeNow));

  const scoreRegionMatch = (f) => {
    if (targetRegion === 'ALL_INDIA') {
      // National fallback: never assume visitor is in Karnataka when region is unset.
      // Pan-India celebrations lead first; regional festivals follow by priority with explicit region badges.
      return f.states.includes('ALL_INDIA') ? 0 : 1;
    }
    if (f.states.includes(targetRegion)) return 0; // exact visitor-selected regional match FIRST
    if (f.states.includes('ALL_INDIA')) return 1; // pan-India shared
    return 2; // other simultaneous Indian regional festivals (cycle gracefully with region badges!)
  };

  active.sort((a, b) => {
    const ra = scoreRegionMatch(a);
    const rb = scoreRegionMatch(b);
    if (ra !== rb) return ra - rb;
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.id.localeCompare(b.id);
  });

  return active;
}

/**
 * Builds the ordered, deduplicated typewriter greeting sequence for active
 * regional festivals. Karnataka greeting always appears FIRST when active
 * under `'KA'` or `'ALL_INDIA'` regional context.
 *
 * Returns `[]` when no festival is active (graceful fallback to standard theme).
 */
export function buildGreetingSequence(activeFestivals, { region = DEFAULT_REGIONAL_CONTEXT, includeCrossRegional = true, maxItems = 12 } = {}) {
  const targetRegion = normalizeRegionId(region);
  if (!Array.isArray(activeFestivals) || activeFestivals.length === 0) return [];

  const list = includeCrossRegional
    ? activeFestivals
    : activeFestivals.filter((f) => f.states.includes(targetRegion) || f.states.includes('ALL_INDIA'));

  const seen = new Set();
  const out = [];

  // Pass 1: primary (English or first configured) greeting from each festival in priority order
  for (const f of list) {
    const g0 = f.greetings?.[0];
    if (!g0) continue;
    const key = g0.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: `${f.id}-0`,
      festivalId: f.id,
      festivalName: f.name,
      localName: f.localName,
      text: g0.text,
      lang: g0.lang || f.language || 'en',
      regionLabel: g0.regionLabel || f.regionLabel,
      isPrimaryRegion: f.states.includes(targetRegion) || f.states.includes('ALL_INDIA'),
      themeSlug: f.themeSlug,
      accent: f.accentPalette?.highlight || '#F4C542'
    });
    if (out.length >= maxItems) return out;
  }

  // Pass 2: secondary greetings (including Kannada/Tamil/Malayalam/Telugu local-language greetings)
  for (const f of list) {
    for (let i = 1; i < (f.greetings || []).length; i += 1) {
      const g = f.greetings[i];
      if (!g) continue;
      const key = g.text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: `${f.id}-${i}`,
        festivalId: f.id,
        festivalName: f.name,
        localName: f.localName,
        text: g.text,
        lang: g.lang || f.language || 'en',
        regionLabel: g.regionLabel || f.regionLabel,
        isPrimaryRegion: f.states.includes(targetRegion) || f.states.includes('ALL_INDIA'),
        themeSlug: f.themeSlug,
        accent: f.accentPalette?.highlight || '#F4C542'
      });
      if (out.length >= maxItems) return out;
    }
  }

  return out;
}

/**
 * Convenience helper combining active resolution + typewriter greeting list.
 */
export function resolveRegionalExperience({
  now = Date.now(),
  region = DEFAULT_REGIONAL_CONTEXT,
  festivals = REGIONAL_FESTIVALS,
  includeCrossRegional = true
} = {}) {
  const safeRegion = normalizeRegionId(region);
  const activeFestivals = resolveActiveRegionalFestivals({ now, region: safeRegion, festivals });
  const greetings = buildGreetingSequence(activeFestivals, { region: safeRegion, includeCrossRegional });
  const primary = activeFestivals[0] || null;
  return {
    region: safeRegion,
    regionLabel: REGION_MAP[safeRegion]?.label || 'Karnataka',
    hasActiveFestival: activeFestivals.length > 0,
    primaryFestival: primary,
    activeFestivals,
    greetings
  };
}

/**
 * Validates an admin draft edit for a regional festival entry.
 */
export function validateRegionalFestivalDraft(draft, { validThemeSlugs = null, existingIds = null, editingId = null } = {}) {
  const errors = [];
  if (!draft || typeof draft !== 'object') return ['Festival configuration is missing.'];
  const id = String(draft.id || '').trim();
  if (existingIds && id && id !== editingId && (existingIds instanceof Set ? existingIds.has(id) : existingIds.includes(id))) {
    errors.push(`Duplicate festival ID "${id}" already exists.`);
  }
  const name = String(draft.name || '').trim();
  if (!name) errors.push('Festival name is required.');
  if (/[<>]/.test(name)) errors.push('Festival name cannot contain < or >.');
  if (!Array.isArray(draft.states) || draft.states.length === 0) {
    errors.push('Select at least one applicable state or All India.');
  }
  const s = draft.startDate ? parseIsoOrDate(draft.startDate, false) : null;
  const e = draft.endDate ? parseIsoOrDate(draft.endDate, true) : null;
  if (draft.startDate && s == null) errors.push('Start date must be a valid YYYY-MM-DD or ISO date.');
  if (draft.endDate && e == null) errors.push('End date must be a valid YYYY-MM-DD or ISO date.');
  if (s != null && e != null && e <= s) errors.push('End date must be after start date.');
  if (draft.dateMode === 'fixed_annual') {
    const m = Number(draft.month);
    const d = Number(draft.day);
    const maxDays = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m] || 0;
    if (m === 2 && d === 29) {
      errors.push('29 Feb cannot be saved as a fixed annual date; use explicit start/end dates for leap years.');
    } else if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(d) || d < 1 || d > maxDays) {
      errors.push('Fixed annual festivals require a valid calendar month and day.');
    }
  }
  const slug = String(draft.themeSlug || '').trim();
  if (slug && !/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug)) {
    errors.push('Theme slug must use lowercase letters, numbers, and hyphens only.');
  } else if (slug && validThemeSlugs && !(validThemeSlugs instanceof Set ? validThemeSlugs.has(slug) : validThemeSlugs.includes(slug))) {
    errors.push(`Unknown theme slug "${slug}". Select an existing Theme Studio slug.`);
  }
  const p = Number(draft.priority);
  if (!Number.isFinite(p) || p < 0 || p > 100) errors.push('Priority must be between 0 and 100.');
  if (!Array.isArray(draft.greetings) || !draft.greetings.some((g) => String(typeof g === 'string' ? g : g?.text || '').trim())) {
    errors.push('Add at least one greeting phrase.');
  }
  return errors;
}

export function getStoredRegionPreference() {
  if (typeof window === 'undefined') return DEFAULT_REGIONAL_CONTEXT;
  try {
    const raw = window.localStorage.getItem(REGION_PREF_STORAGE_KEY);
    return raw ? normalizeRegionId(raw) : DEFAULT_REGIONAL_CONTEXT;
  } catch {
    return DEFAULT_REGIONAL_CONTEXT;
  }
}

export function setStoredRegionPreference(region) {
  const safe = normalizeRegionId(region);
  if (typeof window === 'undefined') return safe;
  try {
    window.localStorage.setItem(REGION_PREF_STORAGE_KEY, safe);
    window.dispatchEvent(new CustomEvent('anth:region-changed', { detail: { region: safe } }));
  } catch { /* private mode fallback */ }
  return safe;
}

export function getLocalRegionalOverrides() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_REGIONAL_OVERRIDES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(normalizeRegionalFestival).filter(Boolean) : [];
  } catch {
    return [];
  }
}

export function saveLocalRegionalOverrides(list) {
  if (typeof window === 'undefined') return false;
  try {
    const clean = (Array.isArray(list) ? list : []).map(normalizeRegionalFestival).filter(Boolean);
    window.localStorage.setItem(LOCAL_REGIONAL_OVERRIDES_KEY, JSON.stringify(clean));
    window.dispatchEvent(new CustomEvent('anth:regional-festivals-changed'));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalRegionalOverrides() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LOCAL_REGIONAL_OVERRIDES_KEY);
    window.dispatchEvent(new CustomEvent('anth:regional-festivals-changed'));
  } catch { /* ignore */ }
}

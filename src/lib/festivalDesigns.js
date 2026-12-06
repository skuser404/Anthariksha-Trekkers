/**
 * Festival design recipes — pure data, no React.
 *
 * A theme in src/lib/themeCatalog.js points at one recipe through
 * `experience.festivalDesign`. The recipe decides how the whole public site
 * looks while that theme is live:
 *   scene         — the layers of the original SVG hero artwork
 *                   (src/modules/themes/FestivalScene.jsx draws them)
 *   tone          — 'dark' (light text on a night scene) or 'light'
 *   headerGarland — decoration hanging under the site header
 *   ribbonIcon    — the small icon on the hero ribbon
 *   bandDecor     — artwork on the "Explore India by State" band
 *   footerArt     — artwork along the top of the footer
 *   categoryCards — homepage category shortcuts (every link is a real route)
 *   palette       — default festival colours (header, buttons, highlight, band)
 *
 * All artwork is drawn in code (original vector shapes). No third-party
 * illustration, photograph or font is used by these recipes.
 */

// Real routes only (see src/app/AppRouter.jsx and search/categoryConfig.js).
export const FESTIVAL_LINKS = {
  treks: '/search?cat=trekking&country=in',
  easyTreks: '/search?cat=trekking&country=in&difficulty=EASY',
  hardTreks: '/search?cat=trekking&country=in&difficulty=DIFFICULT',
  sunrise: '/search?cat=activities&activity=sunrise',
  night: '/search?cat=activities&activity=night-trek',
  waterfall: '/search?cat=activities&activity=waterfall',
  camping: '/search?cat=activities&activity=camping',
  beach: '/search?cat=activities&activity=beach',
  activities: '/search?cat=activities',
  weekend: '/search?cat=explore&experience=weekend',
  homestays: '/search?cat=homestays',
  heritage: '/search?cat=sightseeing&country=in',
  international: '/search?cat=international',
  corporate: '/contact?topic=corporate#plan',
  custom: '/contact#plan',
  destinations: '/destinations',
  explore: '/explore',
  offers: '/offers',
  tamilNadu: '/tamil-nadu',
  kerala: '/kerala',
  maharashtra: '/maharashtra',
  andhra: '/andhra-pradesh'
};

const L = FESTIVAL_LINKS;
const card = (label, to, icon, featured = false) => ({ label, to, icon, featured });

// Shared tails so every set stays useful (weekend, family, corporate shortcuts).
const TAIL = [
  card('Weekend Treks', L.weekend, 'calendar'),
  card('Family Treks', L.easyTreks, 'users'),
  card('Corporate Treks', L.corporate, 'briefcase')
];

export const FESTIVAL_ICON_KEYS = [
  'snowflake', 'gift', 'party', 'mountain', 'moon', 'calendar', 'users', 'briefcase', 'sun', 'tent',
  'home', 'landmark', 'leaf', 'trees', 'sparkles', 'flame', 'waves', 'compass', 'camera', 'bird',
  'footprints', 'star', 'heart', 'flag', 'wind', 'sunrise', 'droplets', 'cloudrain', 'globe', 'palette',
  'flower', 'wheat', 'music', 'lamp'
];

export const SCENE_TONES = ['dark', 'light'];

/**
 * Recipes. `scene.props` are drawn left→right on the right-hand side of the
 * hero; the left side stays calm so the headline keeps its contrast.
 */
export const FESTIVAL_DESIGNS = {
  christmas_holiday: {
    label: 'Christmas & New Year holiday village',
    tone: 'dark',
    scene: { sky: 'winter_night', celestial: 'moon_stars', far: 'snow_peaks', mid: 'pine_forest_snow', ground: 'snow_drifts', props: ['glowing_tent', 'christmas_tree', 'gift_stack', 'snowman', 'wood_sign'], overlay: 'string_lights', particles: 'snow' },
    headerGarland: 'string_lights', ribbonIcon: 'santa_hat', bandDecor: 'snowy_ridge', footerArt: 'snowy_ridge',
    palette: { header: '#0B1A33', cta: '#C62828', highlight: '#F5C542', band: '#0E2240', ribbon: '#B71C1C' },
    categoryCards: [
      card('Winter Treks', L.treks, 'snowflake', true),
      card('Christmas Special', L.camping, 'gift'),
      card('New Year Treks', L.sunrise, 'party'),
      card('Himalayan Treks', L.international, 'mountain'),
      card('Monsoon Treks', L.waterfall, 'cloudrain'),
      ...TAIL
    ]
  },
  christmas_wonderland: {
    label: 'Christmas pine wonderland at dusk',
    tone: 'dark',
    scene: { sky: 'pine_dusk', celestial: 'evening_star', far: 'blue_ridges', mid: 'pine_forest_snow', ground: 'snow_drifts', props: ['log_cabin', 'christmas_tree', 'lantern_post', 'gift_stack'], overlay: 'holly_garland', particles: 'snow' },
    headerGarland: 'holly_garland', ribbonIcon: 'holly', bandDecor: 'pine_row', footerArt: 'pine_row',
    palette: { header: '#123326', cta: '#B3261E', highlight: '#F2D27A', band: '#163A2C', ribbon: '#A11D2A' },
    categoryCards: [card('Christmas Treks', L.treks, 'trees', true), card('Cabin & Homestays', L.homestays, 'home'), card('Bonfire Camps', L.camping, 'flame'), card('Sunrise Summits', L.sunrise, 'sunrise'), card('Night Treks', L.night, 'moon'), ...TAIL]
  },
  christmas_classic: {
    label: 'Christmas Eve homestay glow',
    tone: 'dark',
    scene: { sky: 'candle_night', celestial: 'bethlehem_star', far: 'misty_hills', mid: 'coffee_estate', ground: 'grass_dark', props: ['homestay_window', 'wreath_door', 'candle_cluster', 'gift_stack'], overlay: 'paper_stars', particles: 'sparkle' },
    headerGarland: 'paper_stars', ribbonIcon: 'star', bandDecor: 'estate_hills', footerArt: 'estate_hills',
    palette: { header: '#2A1416', cta: '#B0322A', highlight: '#F3CF77', band: '#341A1C', ribbon: '#8E1F24' },
    categoryCards: [card('Christmas Stays', L.homestays, 'home', true), card('Estate Walks', L.treks, 'leaf'), card('Camp Nights', L.camping, 'tent'), card('Heritage Trails', L.heritage, 'landmark'), card('Night Treks', L.night, 'moon'), ...TAIL]
  },
  christmas_luxury: {
    label: 'Christmas luxury — burgundy and gold',
    tone: 'dark',
    scene: { sky: 'velvet_night', celestial: 'gold_stars', far: 'misty_hills', mid: 'estate_bungalow', ground: 'grass_dark', props: ['gold_lantern', 'ribbon_gift', 'christmas_tree_gold', 'champagne_lights'], overlay: 'gold_garland', particles: 'gold' },
    headerGarland: 'gold_garland', ribbonIcon: 'star', bandDecor: 'gold_filigree', footerArt: 'gold_filigree',
    palette: { header: '#2B0F16', cta: '#8F5811', highlight: '#E9C46A', band: '#3A151B', ribbon: '#7A1E2B' },
    categoryCards: [card('Boutique Stays', L.homestays, 'home', true), card('Private Groups', L.custom, 'sparkles'), card('Estate Trails', L.treks, 'leaf'), card('Heritage Escapes', L.heritage, 'landmark'), card('Sunrise Summits', L.sunrise, 'sunrise'), ...TAIL]
  },
  alpine_snowfall: {
    label: 'Alpine snowfall — glacier blue',
    tone: 'dark',
    scene: { sky: 'glacier_dawn', celestial: 'pale_sun', far: 'himalaya_massif', mid: 'frozen_lake', ground: 'snow_drifts', props: ['alpine_tent', 'ice_axe_flag', 'snow_pines'], overlay: 'icicles', particles: 'snow_heavy' },
    headerGarland: 'icicles', ribbonIcon: 'snowflake', bandDecor: 'glacier_line', footerArt: 'glacier_line',
    palette: { header: '#10263A', cta: '#1E5B88', highlight: '#BFE3FF', band: '#132B3A', ribbon: '#1B4F75' },
    categoryCards: [card('Snow Trails', L.international, 'snowflake', true), card('High Passes', L.hardTreks, 'mountain'), card('Winter Camps', L.camping, 'tent'), card('Sunrise Summits', L.sunrise, 'sunrise'), card('Ghats Treks', L.treks, 'trees'), ...TAIL]
  },
  new_year_countdown: {
    label: 'New Year countdown — midnight fireworks',
    tone: 'dark',
    scene: { sky: 'midnight', celestial: 'fireworks', far: 'blue_ridges', mid: 'ridge_camp', ground: 'rock_dark', props: ['campfire', 'two_tents', 'countdown_clock'], overlay: 'confetti_line', particles: 'sparkle' },
    headerGarland: 'confetti_line', ribbonIcon: 'party', bandDecor: 'firework_bursts', footerArt: 'firework_bursts',
    palette: { header: '#120F2E', cta: '#C2410C', highlight: '#FFD166', band: '#1A173B', ribbon: '#9A3412' },
    categoryCards: [card('Countdown Camps', L.camping, 'party', true), card('Night Treks', L.night, 'moon'), card('Sunrise Summits', L.sunrise, 'sunrise'), card('All Treks', L.treks, 'mountain'), card('Stays', L.homestays, 'home'), ...TAIL]
  },
  new_year_sunrise: {
    label: 'New Year first sunrise',
    tone: 'dark',
    scene: { sky: 'first_dawn', celestial: 'rising_sun', far: 'blue_ridges', mid: 'cloud_sea', ground: 'rock_dark', props: ['summit_flag', 'trekker_pair', 'cairn'], overlay: 'none', particles: 'sparkle' },
    headerGarland: 'dawn_band', ribbonIcon: 'sunrise', bandDecor: 'dawn_rays', footerArt: 'dawn_rays',
    palette: { header: '#131C35', cta: '#B4530E', highlight: '#FFC97A', band: '#18223F', ribbon: '#9A4A10' },
    categoryCards: [card('First Sunrise Treks', L.sunrise, 'sunrise', true), card('New Year Camps', L.camping, 'tent'), card('Summit Treks', L.hardTreks, 'mountain'), card('Night Treks', L.night, 'moon'), card('All Treks', L.treks, 'footprints'), ...TAIL]
  },
  himalayan_winter: {
    label: 'Himalayan winter base camp',
    tone: 'dark',
    scene: { sky: 'alpine_blue', celestial: 'pale_sun', far: 'himalaya_massif', mid: 'base_camp', ground: 'snow_drifts', props: ['prayer_flag_pole', 'alpine_tent', 'mule_cairn'], overlay: 'prayer_flags', particles: 'snow' },
    headerGarland: 'prayer_flags', ribbonIcon: 'mountain', bandDecor: 'prayer_flags_band', footerArt: 'himalaya_line',
    palette: { header: '#0F2436', cta: '#1F567D', highlight: '#F2C14E', band: '#13293D', ribbon: '#B23A2E' },
    categoryCards: [card('Himalayan Treks', L.international, 'mountain', true), card('High Passes', L.hardTreks, 'flag'), card('Winter Camps', L.camping, 'tent'), card('Ghats Treks', L.treks, 'trees'), card('Sunrise Summits', L.sunrise, 'sunrise'), ...TAIL]
  },
  pongal_harvest: {
    label: 'Pongal harvest — village courtyard',
    tone: 'light',
    scene: { sky: 'harvest_dawn', celestial: 'sun_rays', far: 'green_ghats', mid: 'paddy_fields', ground: 'earth_courtyard', props: ['thatched_hut', 'decorated_cow', 'sugarcane_bundle', 'pongal_pot', 'kuthuvilakku'], overlay: 'marigold_toran', particles: 'petals' },
    headerGarland: 'marigold_toran', ribbonIcon: 'sun', bandDecor: 'harvest_courtyard', footerArt: 'kolam_border',
    palette: { header: '#1D4A1F', cta: '#D9620F', highlight: '#F4B400', band: '#1F4D22', ribbon: '#C0392B' },
    categoryCards: [card('Pongal Special', L.tamilNadu, 'sun', true), card('Nature Treks', L.treks, 'trees'), card('Heritage Trails', L.heritage, 'landmark'), card('Camp Stays', L.camping, 'tent'), card('Homestays', L.homestays, 'home'), ...TAIL]
  },
  sankranti_kites: {
    label: 'Makar Sankranti — kites over the fields',
    tone: 'light',
    scene: { sky: 'kite_noon', celestial: 'kites', far: 'green_ghats', mid: 'sugarcane_field', ground: 'earth_courtyard', props: ['rangoli', 'ellu_bella_plate', 'sugarcane_bundle', 'kite_spool'], overlay: 'kite_string', particles: 'none' },
    headerGarland: 'kite_string', ribbonIcon: 'wind', bandDecor: 'kites_band', footerArt: 'kites_band',
    palette: { header: '#173F5F', cta: '#C2410C', highlight: '#FFD23F', band: '#1B4965', ribbon: '#B83227' },
    categoryCards: [card('Sankranti Getaways', L.weekend, 'wind', true), card('Sunrise Treks', L.sunrise, 'sunrise'), card('Nature Treks', L.treks, 'trees'), card('Heritage Trails', L.heritage, 'landmark'), card('Camp Stays', L.camping, 'tent'), ...TAIL]
  },
  republic_parade: {
    label: 'Republic Day — tricolour ridge',
    tone: 'light',
    scene: { sky: 'tricolour_dawn', celestial: 'sun_low', far: 'blue_ridges', mid: 'fort_ridge', ground: 'grass', props: ['flag_pole', 'ashoka_wheel_badge', 'marching_trekkers'], overlay: 'tricolour_bunting', particles: 'none' },
    headerGarland: 'tricolour_bunting', ribbonIcon: 'flag', bandDecor: 'tricolour_wave', footerArt: 'tricolour_wave',
    palette: { header: '#0F2A4A', cta: '#C2410C', highlight: '#FF9933', band: '#13325A', ribbon: '#138808' },
    categoryCards: [card('Fort Treks', L.heritage, 'flag', true), card('Long Weekend', L.weekend, 'calendar'), card('Ghats Treks', L.treks, 'mountain'), card('State Journeys', L.destinations, 'compass'), card('Sunrise Treks', L.sunrise, 'sunrise'), ...TAIL]
  },
  independence_tricolour: {
    label: 'Independence Day — kites and tricolour',
    tone: 'light',
    scene: { sky: 'monsoon_bright', celestial: 'tricolour_kites', far: 'green_ghats', mid: 'monsoon_valley', ground: 'grass', props: ['flag_pole', 'kite_spool', 'waterfall_small'], overlay: 'tricolour_bunting', particles: 'none' },
    headerGarland: 'tricolour_bunting', ribbonIcon: 'flag', bandDecor: 'tricolour_wave', footerArt: 'tricolour_wave',
    palette: { header: '#12395A', cta: '#C2410C', highlight: '#FF9933', band: '#134468', ribbon: '#138808' },
    categoryCards: [card('Freedom Treks', L.treks, 'flag', true), card('Monsoon Waterfalls', L.waterfall, 'droplets'), card('Fort Trails', L.heritage, 'landmark'), card('Long Weekend', L.weekend, 'calendar'), card('State Journeys', L.destinations, 'compass'), ...TAIL]
  },
  shivaratri_night: {
    label: 'Maha Shivaratri — moonlit hill shrine',
    tone: 'dark',
    scene: { sky: 'temple_night', celestial: 'crescent_moon', far: 'blue_ridges', mid: 'hill_shrine', ground: 'rock_dark', props: ['brass_lamp', 'bilva_leaves', 'night_trekkers'], overlay: 'lamp_string', particles: 'sparkle' },
    headerGarland: 'lamp_string', ribbonIcon: 'moon', bandDecor: 'lamp_row', footerArt: 'lamp_row',
    palette: { header: '#17153A', cta: '#5B4FCF', highlight: '#D9D2FF', band: '#1C1A45', ribbon: '#4338CA' },
    categoryCards: [card('Night Treks', L.night, 'moon', true), card('Temple Trails', L.heritage, 'landmark'), card('Sunrise Summits', L.sunrise, 'sunrise'), card('Ghats Treks', L.treks, 'mountain'), card('Camping', L.camping, 'tent'), ...TAIL]
  },
  holi_colours: {
    label: 'Holi — colour clouds over the meadow',
    tone: 'light',
    scene: { sky: 'holi_day', celestial: 'colour_clouds', far: 'green_ghats', mid: 'meadow_flowers', ground: 'grass', props: ['colour_bowls', 'pichkari', 'dancing_trekkers'], overlay: 'colour_bunting', particles: 'confetti' },
    headerGarland: 'colour_bunting', ribbonIcon: 'palette', bandDecor: 'colour_splash', footerArt: 'colour_splash',
    palette: { header: '#4A1450', cta: '#BE185D', highlight: '#FACC15', band: '#5B1D63', ribbon: '#0E9F6E' },
    categoryCards: [card('Holi Getaways', L.weekend, 'palette', true), card('Waterfall Treks', L.waterfall, 'droplets'), card('Camping', L.camping, 'tent'), card('Nature Treks', L.treks, 'trees'), card('Activities', L.activities, 'sparkles'), ...TAIL]
  },
  ugadi_mango: {
    label: 'Ugadi — mango-leaf toran and neem',
    tone: 'light',
    scene: { sky: 'spring_morning', celestial: 'sun_low', far: 'green_ghats', mid: 'mango_grove', ground: 'earth_courtyard', props: ['kalasha', 'bevu_bella_plate', 'rangoli'], overlay: 'mango_toran', particles: 'petals' },
    headerGarland: 'mango_toran', ribbonIcon: 'leaf', bandDecor: 'mango_toran_band', footerArt: 'kolam_border',
    palette: { header: '#1E4D2B', cta: '#B45309', highlight: '#FACC15', band: '#22573A', ribbon: '#B91C1C' },
    categoryCards: [card('Ugadi Treks', L.treks, 'leaf', true), card('Sunrise Treks', L.sunrise, 'sunrise'), card('Heritage Trails', L.heritage, 'landmark'), card('Homestays', L.homestays, 'home'), card('Andhra Journeys', L.andhra, 'compass'), ...TAIL]
  },
  gudi_padwa: {
    label: 'Gudi Padwa — gudi over the Sahyadri forts',
    tone: 'light',
    scene: { sky: 'saffron_morning', celestial: 'sun_low', far: 'sahyadri_forts', mid: 'village_wada', ground: 'earth_courtyard', props: ['gudi', 'rangoli', 'neem_branch'], overlay: 'marigold_toran', particles: 'petals' },
    headerGarland: 'marigold_toran', ribbonIcon: 'flag', bandDecor: 'fort_skyline', footerArt: 'fort_skyline',
    palette: { header: '#4A1E12', cta: '#C2410C', highlight: '#FBBF24', band: '#5A2A17', ribbon: '#15803D' },
    categoryCards: [card('Sahyadri Fort Treks', L.maharashtra, 'flag', true), card('Sunrise Treks', L.sunrise, 'sunrise'), card('Heritage Trails', L.heritage, 'landmark'), card('Nature Treks', L.treks, 'trees'), card('Camping', L.camping, 'tent'), ...TAIL]
  },
  baisakhi_harvest: {
    label: 'Baisakhi — golden wheat harvest',
    tone: 'light',
    scene: { sky: 'golden_noon', celestial: 'sun_rays', far: 'rolling_hills', mid: 'wheat_fields', ground: 'earth_courtyard', props: ['wheat_sheaf', 'dhol', 'phulkari_banner'], overlay: 'phulkari_band', particles: 'petals' },
    headerGarland: 'phulkari_band', ribbonIcon: 'wheat', bandDecor: 'wheat_row', footerArt: 'wheat_row',
    palette: { header: '#3B2A0B', cta: '#B45309', highlight: '#FACC15', band: '#4A3510', ribbon: '#BE185D' },
    categoryCards: [card('Harvest Getaways', L.weekend, 'wheat', true), card('Nature Treks', L.treks, 'trees'), card('Himalayan Treks', L.international, 'mountain'), card('Camping', L.camping, 'tent'), card('Heritage Trails', L.heritage, 'landmark'), ...TAIL]
  },
  temple_flags_dawn: {
    label: 'Ram Navami — temple flags at dawn',
    tone: 'light',
    scene: { sky: 'saffron_morning', celestial: 'sun_rays', far: 'green_ghats', mid: 'hill_shrine', ground: 'rock_light', props: ['temple_bell', 'saffron_flags', 'brass_lamp'], overlay: 'saffron_pennants', particles: 'petals' },
    headerGarland: 'saffron_pennants', ribbonIcon: 'sun', bandDecor: 'temple_bells', footerArt: 'temple_bells',
    palette: { header: '#4A2412', cta: '#C2410C', highlight: '#FDBA74', band: '#5B2C16', ribbon: '#B45309' },
    categoryCards: [card('Temple Trails', L.heritage, 'landmark', true), card('Sunrise Treks', L.sunrise, 'sunrise'), card('Nature Treks', L.treks, 'trees'), card('Homestays', L.homestays, 'home'), card('Camping', L.camping, 'tent'), ...TAIL]
  },
  eid_crescent: {
    label: 'Eid — crescent moon and lanterns',
    tone: 'dark',
    scene: { sky: 'crescent_night', celestial: 'crescent_star', far: 'blue_ridges', mid: 'dome_town', ground: 'rock_dark', props: ['hanging_lanterns', 'date_bowl', 'lantern_post'], overlay: 'lantern_string', particles: 'sparkle' },
    headerGarland: 'lantern_string', ribbonIcon: 'moon', bandDecor: 'lantern_row', footerArt: 'lantern_row',
    palette: { header: '#0C2B2A', cta: '#0F766E', highlight: '#F2CE72', band: '#103634', ribbon: '#B7791F' },
    categoryCards: [card('Eid Getaways', L.weekend, 'moon', true), card('Heritage Trails', L.heritage, 'landmark'), card('Night Treks', L.night, 'star'), card('Nature Treks', L.treks, 'trees'), card('Homestays', L.homestays, 'home'), ...TAIL]
  },
  buddha_purnima: {
    label: 'Buddha Purnima — full moon and lotus',
    tone: 'dark',
    scene: { sky: 'moon_lake', celestial: 'full_moon', far: 'misty_hills', mid: 'lotus_lake', ground: 'riverbank', props: ['bodhi_leaf', 'floating_lamps', 'stupa_small'], overlay: 'none', particles: 'sparkle' },
    headerGarland: 'lotus_band', ribbonIcon: 'flower', bandDecor: 'lotus_row', footerArt: 'lotus_row',
    palette: { header: '#1A2240', cta: '#B7791F', highlight: '#F8E7A6', band: '#1F2A4D', ribbon: '#9D174D' },
    categoryCards: [card('Full Moon Treks', L.night, 'moon', true), card('Heritage Trails', L.heritage, 'landmark'), card('Nature Walks', L.easyTreks, 'leaf'), card('Camping', L.camping, 'tent'), card('Sunrise Treks', L.sunrise, 'sunrise'), ...TAIL]
  },
  onam_pookalam: {
    label: 'Onam — pookalam by the backwaters',
    tone: 'light',
    scene: { sky: 'kerala_morning', celestial: 'sun_low', far: 'green_ghats', mid: 'backwaters', ground: 'earth_courtyard', props: ['snake_boat', 'pookalam', 'nilavilakku', 'banana_plant'], overlay: 'flower_garland', particles: 'petals' },
    headerGarland: 'kasavu_band', ribbonIcon: 'flower', bandDecor: 'pookalam_band', footerArt: 'kasavu_border',
    palette: { header: '#1F4A2E', cta: '#B45309', highlight: '#F6D574', band: '#245A37', ribbon: '#C2410C' },
    categoryCards: [card('Kerala Journeys', L.kerala, 'flower', true), card('Backwater Stays', L.homestays, 'home'), card('Waterfall Treks', L.waterfall, 'droplets'), card('Nature Treks', L.treks, 'trees'), card('Heritage Trails', L.heritage, 'landmark'), ...TAIL]
  },
  rakhi_thread: {
    label: 'Raksha Bandhan — rakhi threads',
    tone: 'light',
    scene: { sky: 'monsoon_bright', celestial: 'clouds', far: 'green_ghats', mid: 'monsoon_valley', ground: 'grass', props: ['rakhi', 'sweet_box', 'sibling_trekkers'], overlay: 'rakhi_string', particles: 'none' },
    headerGarland: 'rakhi_string', ribbonIcon: 'heart', bandDecor: 'rakhi_band', footerArt: 'rakhi_band',
    palette: { header: '#4A1D2E', cta: '#BE123C', highlight: '#FBBF24', band: '#5A2438', ribbon: '#B45309' },
    categoryCards: [card('Sibling Treks', L.easyTreks, 'heart', true), card('Monsoon Waterfalls', L.waterfall, 'droplets'), card('Weekend Getaways', L.weekend, 'calendar'), card('Nature Treks', L.treks, 'trees'), card('Homestays', L.homestays, 'home'), ...TAIL]
  },
  janmashtami_flute: {
    label: 'Janmashtami — peacock feather and flute',
    tone: 'dark',
    scene: { sky: 'peacock_night', celestial: 'moon_stars', far: 'blue_ridges', mid: 'monsoon_valley', ground: 'grass_dark', props: ['dahi_handi', 'peacock_feather', 'flute'], overlay: 'peacock_band', particles: 'sparkle' },
    headerGarland: 'peacock_band', ribbonIcon: 'music', bandDecor: 'peacock_feathers', footerArt: 'peacock_feathers',
    palette: { header: '#0B2E4A', cta: '#1D4ED8', highlight: '#FACC15', band: '#0F3A5C', ribbon: '#0F766E' },
    categoryCards: [card('Midnight Treks', L.night, 'moon', true), card('Monsoon Waterfalls', L.waterfall, 'droplets'), card('Heritage Trails', L.heritage, 'landmark'), card('Nature Treks', L.treks, 'trees'), card('Camping', L.camping, 'tent'), ...TAIL]
  },
  ganesh_modak: {
    label: 'Ganesh Chaturthi — modak and marigold',
    tone: 'light',
    scene: { sky: 'saffron_morning', celestial: 'sun_low', far: 'sahyadri_forts', mid: 'monsoon_valley', ground: 'earth_courtyard', props: ['pandal_arch', 'modak_plate', 'hibiscus', 'durva_bowl'], overlay: 'marigold_toran', particles: 'petals' },
    headerGarland: 'marigold_toran', ribbonIcon: 'flower', bandDecor: 'marigold_band', footerArt: 'marigold_band',
    palette: { header: '#5A1A0E', cta: '#C2410C', highlight: '#FBBF24', band: '#6B2210', ribbon: '#15803D' },
    categoryCards: [card('Festival Getaways', L.weekend, 'flower', true), card('Monsoon Waterfalls', L.waterfall, 'droplets'), card('Maharashtra Forts', L.maharashtra, 'flag'), card('Nature Treks', L.treks, 'trees'), card('Heritage Trails', L.heritage, 'landmark'), ...TAIL]
  },
  navratri_garba: {
    label: 'Navratri — garba lamps and dandiya',
    tone: 'dark',
    scene: { sky: 'garba_night', celestial: 'moon_stars', far: 'blue_ridges', mid: 'festival_ground', ground: 'earth_dark', props: ['garbo_lamp', 'dandiya', 'mirror_toran'], overlay: 'mirror_toran', particles: 'sparkle' },
    headerGarland: 'mirror_toran', ribbonIcon: 'music', bandDecor: 'nine_colours', footerArt: 'nine_colours',
    palette: { header: '#3A0F3F', cta: '#C026D3', highlight: '#FBBF24', band: '#47124D', ribbon: '#DC2626' },
    categoryCards: [card('Navratri Getaways', L.weekend, 'music', true), card('Night Treks', L.night, 'moon'), card('Heritage Trails', L.heritage, 'landmark'), card('Camping', L.camping, 'tent'), card('Nature Treks', L.treks, 'trees'), ...TAIL]
  },
  dussehra_victory: {
    label: 'Dussehra — illuminated palace procession',
    tone: 'dark',
    scene: { sky: 'palace_dusk', celestial: 'evening_star', far: 'misty_hills', mid: 'lit_palace', ground: 'earth_dark', props: ['procession_elephant', 'palace_lamps', 'banni_tree'], overlay: 'bulb_string', particles: 'gold' },
    headerGarland: 'bulb_string', ribbonIcon: 'sparkles', bandDecor: 'palace_lights', footerArt: 'palace_lights',
    palette: { header: '#3B1A08', cta: '#B45309', highlight: '#FCD34D', band: '#4A220B', ribbon: '#9F1239' },
    categoryCards: [card('Heritage Trails', L.heritage, 'landmark', true), card('Festival Getaways', L.weekend, 'sparkles'), card('Nature Treks', L.treks, 'trees'), card('Camping', L.camping, 'tent'), card('Sunrise Treks', L.sunrise, 'sunrise'), ...TAIL]
  },
  diwali_lights: {
    label: 'Diwali — diyas, rangoli and lanterns',
    tone: 'dark',
    scene: { sky: 'diwali_night', celestial: 'fireworks', far: 'blue_ridges', mid: 'lamp_village', ground: 'earth_dark', props: ['sky_lantern', 'rangoli', 'diya_row'], overlay: 'diya_string', particles: 'gold' },
    headerGarland: 'diya_string', ribbonIcon: 'lamp', bandDecor: 'diya_band', footerArt: 'diya_band',
    palette: { header: '#2A0F2E', cta: '#C2410C', highlight: '#FFD166', band: '#36123B', ribbon: '#9D174D' },
    categoryCards: [card('Diwali Getaways', L.weekend, 'lamp', true), card('Night Treks', L.night, 'moon'), card('Homestays', L.homestays, 'home'), card('Heritage Trails', L.heritage, 'landmark'), card('Nature Treks', L.treks, 'trees'), ...TAIL]
  },
  gandhi_khadi: {
    label: 'Gandhi Jayanti — khadi and charkha',
    tone: 'light',
    scene: { sky: 'khadi_morning', celestial: 'sun_low', far: 'rolling_hills', mid: 'village_path', ground: 'earth_courtyard', props: ['charkha', 'walking_stick_path', 'clean_trail_sign'], overlay: 'khadi_thread', particles: 'none' },
    headerGarland: 'khadi_thread', ribbonIcon: 'footprints', bandDecor: 'khadi_weave', footerArt: 'khadi_weave',
    palette: { header: '#2F3B2A', cta: '#9A3412', highlight: '#E7D8B5', band: '#36452F', ribbon: '#3F6212' },
    categoryCards: [card('Clean Trail Walks', L.easyTreks, 'footprints', true), card('Nature Treks', L.treks, 'trees'), card('Heritage Trails', L.heritage, 'landmark'), card('Homestays', L.homestays, 'home'), card('Sunrise Treks', L.sunrise, 'sunrise'), ...TAIL]
  },
  spring_bloom: {
    label: 'Spring — blossoms on the trail',
    tone: 'light',
    scene: { sky: 'spring_morning', celestial: 'sun_low', far: 'green_ghats', mid: 'meadow_flowers', ground: 'grass', props: ['blossom_tree', 'butterflies', 'trail_marker'], overlay: 'flower_garland', particles: 'petals' },
    headerGarland: 'flower_garland', ribbonIcon: 'flower', bandDecor: 'blossom_band', footerArt: 'blossom_band',
    palette: { header: '#1F4D3A', cta: '#BE185D', highlight: '#FBCFE8', band: '#24583F', ribbon: '#15803D' },
    categoryCards: [card('Spring Treks', L.treks, 'flower', true), card('Sunrise Treks', L.sunrise, 'sunrise'), card('Waterfall Treks', L.waterfall, 'droplets'), card('Camping', L.camping, 'tent'), card('Heritage Trails', L.heritage, 'landmark'), ...TAIL]
  },
  summer_meadow: {
    label: 'Summer — bright meadows and lakes',
    tone: 'light',
    scene: { sky: 'summer_bright', celestial: 'sun_rays', far: 'green_ghats', mid: 'lake_meadow', ground: 'grass', props: ['sun_hat_pack', 'lake_tent', 'trail_marker'], overlay: 'none', particles: 'none' },
    headerGarland: 'sun_band', ribbonIcon: 'sun', bandDecor: 'sun_band', footerArt: 'meadow_line',
    palette: { header: '#0F3D4A', cta: '#C2410C', highlight: '#FDE68A', band: '#124854', ribbon: '#0E7490' },
    categoryCards: [card('Summer Escapes', L.weekend, 'sun', true), card('Beach & Coast', L.beach, 'waves'), card('Waterfall Treks', L.waterfall, 'droplets'), card('Camping', L.camping, 'tent'), card('Himalayan Treks', L.international, 'mountain'), ...TAIL]
  },
  monsoon_mist: {
    label: 'Monsoon — mist, rain and green valleys',
    tone: 'dark',
    scene: { sky: 'monsoon_grey', celestial: 'rain_clouds', far: 'misty_hills', mid: 'monsoon_valley', ground: 'grass_dark', props: ['waterfall_small', 'umbrella_trekker', 'rain_poncho_pack'], overlay: 'rain_drops', particles: 'rain' },
    headerGarland: 'rain_drops', ribbonIcon: 'cloudrain', bandDecor: 'rain_band', footerArt: 'mist_line',
    palette: { header: '#11302F', cta: '#0F766E', highlight: '#A7F3D0', band: '#14403E', ribbon: '#155E75' },
    categoryCards: [card('Monsoon Treks', L.treks, 'cloudrain', true), card('Waterfall Treks', L.waterfall, 'droplets'), card('Weekend Getaways', L.weekend, 'calendar'), card('Homestays', L.homestays, 'home'), card('Easy Trails', L.easyTreks, 'footprints'), ...TAIL]
  },
  autumn_trails: {
    label: 'Autumn — amber leaves and clear ridges',
    tone: 'light',
    scene: { sky: 'autumn_amber', celestial: 'sun_low', far: 'blue_ridges', mid: 'autumn_trees', ground: 'leaf_litter', props: ['maple_cluster', 'backpack', 'trail_marker'], overlay: 'leaf_garland', particles: 'leaves' },
    headerGarland: 'leaf_garland', ribbonIcon: 'leaf', bandDecor: 'leaf_band', footerArt: 'leaf_band',
    palette: { header: '#3A2410', cta: '#B45309', highlight: '#FCD34D', band: '#4A2E14', ribbon: '#9A3412' },
    categoryCards: [card('Post-Monsoon Treks', L.treks, 'leaf', true), card('Summit Treks', L.hardTreks, 'mountain'), card('Sunrise Treks', L.sunrise, 'sunrise'), card('Camping', L.camping, 'tent'), card('Heritage Trails', L.heritage, 'landmark'), ...TAIL]
  },
  cloud_sea: {
    label: 'Winter cloud sea above the Ghats',
    tone: 'light',
    scene: { sky: 'cloud_dawn', celestial: 'sun_low', far: 'blue_ridges', mid: 'cloud_sea', ground: 'rock_light', props: ['summit_flag', 'trekker_pair', 'thermos'], overlay: 'none', particles: 'none' },
    headerGarland: 'mist_band', ribbonIcon: 'sunrise', bandDecor: 'cloud_band', footerArt: 'cloud_band',
    palette: { header: '#1E3A5F', cta: '#B4530E', highlight: '#FDE68A', band: '#223F66', ribbon: '#1D4ED8' },
    categoryCards: [card('Cloud-Sea Sunrises', L.sunrise, 'sunrise', true), card('Winter Treks', L.treks, 'mountain'), card('Camping', L.camping, 'tent'), card('Night Treks', L.night, 'moon'), card('Homestays', L.homestays, 'home'), ...TAIL]
  },
  himalayan_snow: {
    label: 'Himalayan snow season — high camp',
    tone: 'dark',
    scene: { sky: 'alpine_blue', celestial: 'pale_sun', far: 'himalaya_massif', mid: 'glacier_moraine', ground: 'snow_drifts', props: ['high_camp_tents', 'ice_axe_flag', 'snow_pines'], overlay: 'icicles', particles: 'snow' },
    headerGarland: 'icicles', ribbonIcon: 'snowflake', bandDecor: 'glacier_line', footerArt: 'himalaya_line',
    palette: { header: '#0E2133', cta: '#1E5B88', highlight: '#E0F2FE', band: '#12283C', ribbon: '#0369A1' },
    categoryCards: [card('Snow Treks', L.international, 'snowflake', true), card('High Passes', L.hardTreks, 'mountain'), card('Winter Camps', L.camping, 'tent'), card('Ghats Treks', L.treks, 'trees'), card('Sunrise Summits', L.sunrise, 'sunrise'), ...TAIL]
  },
  ridge_adventure: {
    label: 'Mountain adventure season — ridgelines',
    tone: 'light',
    scene: { sky: 'clear_ridge', celestial: 'sun_low', far: 'blue_ridges', mid: 'ridge_trail', ground: 'rock_light', props: ['climber_rope', 'summit_flag', 'backpack'], overlay: 'none', particles: 'none' },
    headerGarland: 'contour_band', ribbonIcon: 'mountain', bandDecor: 'contour_lines', footerArt: 'contour_lines',
    palette: { header: '#1F2A1E', cta: '#C2410C', highlight: '#FDE68A', band: '#273526', ribbon: '#15803D' },
    categoryCards: [card('Adventure Treks', L.hardTreks, 'mountain', true), card('Activities', L.activities, 'sparkles'), card('Camping', L.camping, 'tent'), card('Sunrise Treks', L.sunrise, 'sunrise'), card('Waterfall Treks', L.waterfall, 'droplets'), ...TAIL]
  },
  global_explorer: {
    label: 'International travel season — passport trails',
    tone: 'light',
    scene: { sky: 'ocean_globe', celestial: 'plane_trail', far: 'blue_ridges', mid: 'world_peaks', ground: 'rock_light', props: ['globe', 'passport_compass', 'suitcase_pack'], overlay: 'route_dots', particles: 'none' },
    headerGarland: 'route_dots', ribbonIcon: 'globe', bandDecor: 'route_band', footerArt: 'route_band',
    palette: { header: '#0E2A47', cta: '#1D4ED8', highlight: '#FDE68A', band: '#123456', ribbon: '#0F766E' },
    categoryCards: [card('International Treks', L.international, 'globe', true), card('Himalayan Treks', L.international, 'mountain'), card('Custom Trips', L.custom, 'compass'), card('Ghats Treks', L.treks, 'trees'), card('Heritage Trails', L.heritage, 'landmark'), ...TAIL]
  },
  tourism_globe: {
    label: 'World Tourism Day — journeys across India',
    tone: 'light',
    scene: { sky: 'clear_ridge', celestial: 'plane_trail', far: 'green_ghats', mid: 'heritage_skyline', ground: 'grass', props: ['globe', 'camera', 'map_pin'], overlay: 'route_dots', particles: 'none' },
    headerGarland: 'route_dots', ribbonIcon: 'globe', bandDecor: 'route_band', footerArt: 'heritage_line',
    palette: { header: '#123B4A', cta: '#0F766E', highlight: '#FDE68A', band: '#154656', ribbon: '#B45309' },
    categoryCards: [card('State Journeys', L.destinations, 'compass', true), card('Heritage Trails', L.heritage, 'landmark'), card('Treks', L.treks, 'mountain'), card('International', L.international, 'globe'), card('Homestays', L.homestays, 'home'), ...TAIL]
  },
  environment_green: {
    label: 'World Environment Day — forest canopy',
    tone: 'light',
    scene: { sky: 'earth_green', celestial: 'sun_rays', far: 'green_ghats', mid: 'shola_forest', ground: 'grass', props: ['sapling', 'hornbill', 'clean_trail_sign'], overlay: 'leaf_garland', particles: 'leaves' },
    headerGarland: 'leaf_garland', ribbonIcon: 'leaf', bandDecor: 'canopy_band', footerArt: 'canopy_band',
    palette: { header: '#143D24', cta: '#15803D', highlight: '#BBF7D0', band: '#174A2B', ribbon: '#0F766E' },
    categoryCards: [card('Green Trails', L.treks, 'leaf', true), card('Forest Walks', L.easyTreks, 'trees'), card('Waterfall Treks', L.waterfall, 'droplets'), card('Wildlife Walks', L.explore, 'bird'), card('Camping', L.camping, 'tent'), ...TAIL]
  },
  earth_day: {
    label: 'Earth Day — one planet, one trail',
    tone: 'light',
    scene: { sky: 'ocean_globe', celestial: 'earth_orb', far: 'green_ghats', mid: 'shola_forest', ground: 'grass', props: ['sapling', 'globe', 'recycle_pack'], overlay: 'leaf_garland', particles: 'none' },
    headerGarland: 'leaf_garland', ribbonIcon: 'globe', bandDecor: 'canopy_band', footerArt: 'meadow_line',
    palette: { header: '#0F3B3A', cta: '#0F766E', highlight: '#A7F3D0', band: '#124745', ribbon: '#15803D' },
    categoryCards: [card('Leave-No-Trace Treks', L.treks, 'globe', true), card('Nature Walks', L.easyTreks, 'leaf'), card('Waterfall Treks', L.waterfall, 'droplets'), card('Camping', L.camping, 'tent'), card('Wildlife Walks', L.explore, 'bird'), ...TAIL]
  },
  mountain_day: {
    label: 'International Mountain Day — contour peaks',
    tone: 'dark',
    scene: { sky: 'alpine_blue', celestial: 'pale_sun', far: 'himalaya_massif', mid: 'ridge_trail', ground: 'rock_dark', props: ['summit_flag', 'cairn', 'backpack'], overlay: 'none', particles: 'snow' },
    headerGarland: 'contour_band', ribbonIcon: 'mountain', bandDecor: 'contour_lines', footerArt: 'himalaya_line',
    palette: { header: '#13263A', cta: '#1E5B88', highlight: '#FDE68A', band: '#172E45', ribbon: '#15803D' },
    categoryCards: [card('Summit Treks', L.hardTreks, 'mountain', true), card('Himalayan Treks', L.international, 'snowflake'), card('Sunrise Treks', L.sunrise, 'sunrise'), card('Ghats Treks', L.treks, 'trees'), card('Camping', L.camping, 'tent'), ...TAIL]
  },
  womens_summit: {
    label: "Women's Day — summit together",
    tone: 'light',
    scene: { sky: 'pastel_dawn', celestial: 'sun_low', far: 'blue_ridges', mid: 'ridge_trail', ground: 'rock_light', props: ['women_trekkers', 'summit_flag', 'flower_cluster'], overlay: 'flower_garland', particles: 'petals' },
    headerGarland: 'flower_garland', ribbonIcon: 'heart', bandDecor: 'blossom_band', footerArt: 'blossom_band',
    palette: { header: '#3B1748', cta: '#9D174D', highlight: '#F9A8D4', band: '#481C57', ribbon: '#7C3AED' },
    categoryCards: [card("Women's Treks", L.treks, 'heart', true), card('Sunrise Treks', L.sunrise, 'sunrise'), card('Weekend Getaways', L.weekend, 'calendar'), card('Camping', L.camping, 'tent'), card('Heritage Trails', L.heritage, 'landmark'), ...TAIL]
  },
  long_weekend: {
    label: 'Long weekend escape — road and ridge',
    tone: 'light',
    scene: { sky: 'clear_ridge', celestial: 'sun_rays', far: 'green_ghats', mid: 'winding_road', ground: 'grass', props: ['tempo_traveller', 'backpack', 'trail_marker'], overlay: 'route_dots', particles: 'none' },
    headerGarland: 'route_dots', ribbonIcon: 'calendar', bandDecor: 'route_band', footerArt: 'meadow_line',
    palette: { header: '#173A2C', cta: '#C2410C', highlight: '#FDE68A', band: '#1B4535', ribbon: '#0E7490' },
    categoryCards: [card('Long Weekend Trips', L.weekend, 'calendar', true), card('Treks', L.treks, 'mountain'), card('Homestays', L.homestays, 'home'), card('Camping', L.camping, 'tent'), card('Waterfall Treks', L.waterfall, 'droplets'), ...TAIL]
  },
  waterfall_season: {
    label: 'Monsoon waterfall season',
    tone: 'dark',
    scene: { sky: 'monsoon_grey', celestial: 'rain_clouds', far: 'misty_hills', mid: 'big_waterfall', ground: 'riverbank', props: ['rope_bridge', 'umbrella_trekker', 'ferns'], overlay: 'rain_drops', particles: 'rain' },
    headerGarland: 'rain_drops', ribbonIcon: 'droplets', bandDecor: 'rain_band', footerArt: 'mist_line',
    palette: { header: '#0E2F33', cta: '#0E7490', highlight: '#A5F3FC', band: '#123B40', ribbon: '#15803D' },
    categoryCards: [card('Waterfall Treks', L.waterfall, 'droplets', true), card('Monsoon Treks', L.treks, 'cloudrain'), card('Homestays', L.homestays, 'home'), card('Easy Trails', L.easyTreks, 'footprints'), card('Weekend Getaways', L.weekend, 'calendar'), ...TAIL]
  },
  sunrise_summit: {
    label: 'Sunrise trek campaign — golden summit',
    tone: 'dark',
    scene: { sky: 'first_dawn', celestial: 'rising_sun', far: 'blue_ridges', mid: 'cloud_sea', ground: 'rock_dark', props: ['headlamp_trekkers', 'summit_flag', 'thermos'], overlay: 'none', particles: 'none' },
    headerGarland: 'dawn_band', ribbonIcon: 'sunrise', bandDecor: 'dawn_rays', footerArt: 'dawn_rays',
    palette: { header: '#1B1A33', cta: '#B4530E', highlight: '#FFC97A', band: '#221F3D', ribbon: '#9A3412' },
    categoryCards: [card('Sunrise Treks', L.sunrise, 'sunrise', true), card('Night Treks', L.night, 'moon'), card('Camping', L.camping, 'tent'), card('All Treks', L.treks, 'mountain'), card('Homestays', L.homestays, 'home'), ...TAIL]
  },
  wildlife_week: {
    label: 'Wildlife & nature week — shola forest',
    tone: 'light',
    scene: { sky: 'earth_green', celestial: 'sun_low', far: 'green_ghats', mid: 'shola_forest', ground: 'grass', props: ['hornbill', 'gaur_silhouette', 'binoculars'], overlay: 'leaf_garland', particles: 'leaves' },
    headerGarland: 'leaf_garland', ribbonIcon: 'bird', bandDecor: 'canopy_band', footerArt: 'canopy_band',
    palette: { header: '#1A3A1F', cta: '#15803D', highlight: '#D9F99D', band: '#1F4625', ribbon: '#B45309' },
    categoryCards: [card('Wildlife Walks', L.explore, 'bird', true), card('Forest Treks', L.treks, 'trees'), card('Camping', L.camping, 'tent'), card('Waterfall Treks', L.waterfall, 'droplets'), card('Homestays', L.homestays, 'home'), ...TAIL]
  },
  anniversary_gold: {
    label: 'Anniversary special — gold crest',
    tone: 'dark',
    scene: { sky: 'velvet_night', celestial: 'gold_stars', far: 'blue_ridges', mid: 'ridge_camp', ground: 'rock_dark', props: ['anniversary_crest', 'campfire', 'group_trekkers'], overlay: 'gold_garland', particles: 'gold' },
    headerGarland: 'gold_garland', ribbonIcon: 'star', bandDecor: 'gold_filigree', footerArt: 'gold_filigree',
    palette: { header: '#1A1A2E', cta: '#9A6A12', highlight: '#F5D08A', band: '#22223A', ribbon: '#9F1239' },
    categoryCards: [card('Anniversary Treks', L.treks, 'star', true), card('Camping', L.camping, 'tent'), card('Sunrise Treks', L.sunrise, 'sunrise'), card('Homestays', L.homestays, 'home'), card('Heritage Trails', L.heritage, 'landmark'), ...TAIL]
  }
};

export const FESTIVAL_DESIGN_IDS = Object.keys(FESTIVAL_DESIGNS);

/** Which recipe each catalogue theme uses. Every catalogue slug has one. */
export const DESIGN_BY_THEME_SLUG = {
  'christmas-wonderland': 'christmas_wonderland',
  'christmas-snowfall': 'alpine_snowfall',
  'christmas-luxury': 'christmas_luxury',
  'new-year-celebration': 'new_year_sunrise',
  'new-year-countdown': 'new_year_countdown',
  'christmas-new-year-grand': 'christmas_holiday',
  'winter-himalayan-adventure': 'himalayan_winter',
  pongal: 'pongal_harvest',
  'makar-sankranti': 'sankranti_kites',
  'republic-day': 'republic_parade',
  'maha-shivaratri': 'shivaratri_night',
  holi: 'holi_colours',
  ugadi: 'ugadi_mango',
  'gudi-padwa': 'gudi_padwa',
  baisakhi: 'baisakhi_harvest',
  'ram-navami': 'temple_flags_dawn',
  'eid-celebration': 'eid_crescent',
  'buddha-purnima': 'buddha_purnima',
  'independence-day': 'independence_tricolour',
  onam: 'onam_pookalam',
  'raksha-bandhan': 'rakhi_thread',
  janmashtami: 'janmashtami_flute',
  'ganesh-chaturthi': 'ganesh_modak',
  navratri: 'navratri_garba',
  dussehra: 'dussehra_victory',
  'diwali-festival': 'diwali_lights',
  'gandhi-jayanti': 'gandhi_khadi',
  'christmas-winter': 'christmas_classic',
  'spring-adventure': 'spring_bloom',
  'summer-meadows': 'summer_meadow',
  'monsoon-treks': 'monsoon_mist',
  'autumn-exploration': 'autumn_trails',
  'winter-cloud-sea': 'cloud_sea',
  'himalayan-snow-season': 'himalayan_snow',
  'mountain-adventure-season': 'ridge_adventure',
  'international-travel-season': 'global_explorer',
  'world-tourism-day': 'tourism_globe',
  'world-environment-day': 'environment_green',
  'earth-day': 'earth_day',
  'international-mountain-day': 'mountain_day',
  'womens-day-trekking': 'womens_summit',
  'long-weekend-escape': 'long_weekend',
  'monsoon-waterfall-season': 'waterfall_season',
  'sunrise-trek-campaign': 'sunrise_summit',
  'wildlife-nature-week': 'wildlife_week',
  'anniversary-special': 'anniversary_gold'
};

export function festivalDesignById(id) {
  return (id && FESTIVAL_DESIGNS[id]) || null;
}

export const FESTIVAL_PALETTE_KEYS = ['header', 'cta', 'highlight', 'band', 'ribbon'];

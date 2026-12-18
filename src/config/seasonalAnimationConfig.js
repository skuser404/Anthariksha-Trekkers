/**
 * Central Seasonal & Festival Animation Configuration.
 *
 * All festival overlays are controlled cleanly from this single registry:
 * - Only runs when an active festival theme/campaign calls for an effect
 * - Automatically suspends when `prefers-reduced-motion: reduce` is enabled
 * - Pauses cleanly when `document.visibilityState === 'hidden'`
 * - Scales particle budgets down on constrained mobile/low-CPU devices
 * - Never invents promotional campaign dates
 */

export const SEASONAL_ANIMATION_DEFAULTS = {
  enabled: true,
  maxDesktopParticles: 18,
  maxLowPowerParticles: 8,
  respectReducedMotion: true,
  pauseWhenHidden: true
};

let runtimeSeasonalConfig = { ...SEASONAL_ANIMATION_DEFAULTS };
const seasonalConfigListeners = new Set();

export function getSeasonalAnimationConfig() {
  return { ...runtimeSeasonalConfig };
}

export function setSeasonalAnimationConfig(patch = {}) {
  runtimeSeasonalConfig = { ...runtimeSeasonalConfig, ...(patch || {}) };
  const snap = getSeasonalAnimationConfig();
  for (const fn of seasonalConfigListeners) {
    try { fn(snap); } catch { /* ignore subscriber error */ }
  }
  return snap;
}

export function resetSeasonalAnimationConfig() {
  return setSeasonalAnimationConfig(SEASONAL_ANIMATION_DEFAULTS);
}

export function subscribeSeasonalAnimationConfig(listener) {
  if (typeof listener !== 'function') return () => {};
  seasonalConfigListeners.add(listener);
  return () => seasonalConfigListeners.delete(listener);
}

/**
 * Central registry keyed by theme slug or normalized effect name.
 * `layers` specifies which GPU-only particle/motif renderers activate.
 */
export const SEASONAL_PRESETS = {
  christmas_snow: {
    id: 'christmas_snow',
    label: 'Christmas Winter Snowfall',
    enabled: true,
    layers: ['snow'],
    particleCap: 17,
    pointerEvents: 'none'
  },
  new_year_celebration: {
    id: 'new_year_celebration',
    label: 'New Year Celebration Particles & Fireworks',
    enabled: true,
    layers: ['fireworks', 'gold_sparkles', 'celebration_confetti'],
    particleCap: 14,
    pointerEvents: 'none'
  },
  christmas_new_year_twin: {
    id: 'christmas_new_year_twin',
    label: 'Christmas & New Year Twin Celebration',
    enabled: true,
    layers: ['snow', 'gold_sparkles'],
    particleCap: 18,
    pointerEvents: 'none'
  },
  pongal_sankranti_kites: {
    id: 'pongal_sankranti_kites',
    label: 'Pongal & Sankranti Harvest Kites & Warmth',
    enabled: true,
    layers: ['kites', 'gold_sparkles'],
    particleCap: 10,
    pointerEvents: 'none'
  },
  diwali_lights: {
    id: 'diwali_lights',
    label: 'Diwali & Navratri Warm Diyas',
    enabled: true,
    layers: ['gold_sparkles'],
    particleCap: 12,
    pointerEvents: 'none'
  },
  holi_colours: {
    id: 'holi_colours',
    label: 'Holi Natural Colour Confetti',
    enabled: true,
    layers: ['colour_confetti'],
    particleCap: 12,
    pointerEvents: 'none'
  },
  patriot_tricolour: {
    id: 'patriot_tricolour',
    label: 'National Tricolour Festive Shimmer',
    enabled: true,
    layers: ['tricolour_sparkles'],
    particleCap: 10,
    pointerEvents: 'none'
  },
  monsoon_mist: {
    id: 'monsoon_mist',
    label: 'Monsoon Western Ghats Rain Streaks',
    enabled: true,
    layers: ['rain'],
    particleCap: 14,
    pointerEvents: 'none'
  },
  autumn_foliage: {
    id: 'autumn_foliage',
    label: 'Spring & Autumn Trail Leaves',
    enabled: true,
    layers: ['leaves'],
    particleCap: 9,
    pointerEvents: 'none'
  }
};

const SLUG_TO_PRESET = {
  'christmas-wonderland': 'christmas_snow',
  'christmas-snowfall': 'christmas_snow',
  'christmas-winter': 'christmas_snow',
  'winter-himalayan-adventure': 'christmas_snow',
  'winter-cloud-sea': 'christmas_snow',
  'himalayan-snow-season': 'christmas_snow',
  'international-mountain-day': 'christmas_snow',
  'christmas-new-year-grand': 'christmas_new_year_twin',
  christmas: 'christmas_snow',
  'new-year': 'new_year_celebration',
  'new-year-celebration': 'new_year_celebration',
  'new-year-countdown': 'new_year_celebration',
  pongal: 'pongal_sankranti_kites',
  sankranti: 'pongal_sankranti_kites',
  'makar-sankranti': 'pongal_sankranti_kites',
  diwali: 'diwali_lights',
  'diwali-festival': 'diwali_lights',
  navratri: 'diwali_lights',
  dussehra: 'diwali_lights',
  'christmas-luxury': 'diwali_lights',
  holi: 'holi_colours',
  'republic-day': 'patriot_tricolour',
  'independence-day': 'patriot_tricolour',
  'monsoon-treks': 'monsoon_mist',
  'monsoon-waterfall-season': 'monsoon_mist',
  'spring-adventure': 'autumn_foliage',
  'autumn-exploration': 'autumn_foliage',
  'world-environment-day': 'autumn_foliage',
  'earth-day': 'autumn_foliage',
  'wildlife-nature-week': 'autumn_foliage'
};

const EFFECT_TO_PRESET = {
  snowfall: 'christmas_snow',
  snowfall_heavy: 'christmas_snow',
  snow_and_sparkles: 'christmas_new_year_twin',
  fireworks: 'new_year_celebration',
  pongal_kites: 'pongal_sankranti_kites',
  diyas: 'diwali_lights',
  gold_shimmer: 'diwali_lights',
  sun_rays: 'diwali_lights',
  colour_confetti: 'holi_colours',
  tricolour_ribbon: 'patriot_tricolour',
  monsoon_rain: 'monsoon_mist',
  drifting_leaves: 'autumn_foliage'
};

export function isLowPowerClient(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav) return false;
  const lowMem = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2;
  const lowCores = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 2;
  const saveData = Boolean(nav.connection?.saveData);
  return lowMem || lowCores || saveData;
}

/**
 * Resolves the active seasonal preset strictly from current theme/campaign
 * attributes and central settings. Returns null when inactive or disabled.
 */
export function resolveSeasonalAnimation({
  effect = 'none',
  themeSlug = '',
  config = runtimeSeasonalConfig,
  lowPower = false,
  reducedMotion = false,
  pageHidden = false
} = {}) {
  if (!config?.enabled) return null;
  if (config.respectReducedMotion && reducedMotion) return null;
  if (themeSlug === 'forest-standard' && (!effect || effect === 'none')) return null;

  const presetKey = SLUG_TO_PRESET[String(themeSlug || '').trim()]
    || EFFECT_TO_PRESET[String(effect || '').trim()];

  if (!presetKey) return null;
  const preset = SEASONAL_PRESETS[presetKey];
  if (!preset || !preset.enabled) return null;

  const cap = lowPower
    ? Math.min(preset.particleCap, config.maxLowPowerParticles || 8)
    : Math.min(preset.particleCap, config.maxDesktopParticles || 18);

  return {
    ...preset,
    paused: Boolean(config.pauseWhenHidden && pageHidden),
    particleCap: cap,
    lowPower: Boolean(lowPower)
  };
}

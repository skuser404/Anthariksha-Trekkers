/**
 * Theme Studio core — pure functions only (no React, no network), so they are
 * unit-tested by scripts/test_site.mjs and shared by the admin editor and the
 * public ThemeProvider (src/lib/theme.js).
 *
 * Extended for the Seasonal & Festival Experience Engine:
 *  - THEME_PRESETS: backward-compatible 11 core presets enriched with experience configs.
 *  - Re-exports all 46 themes from src/lib/themeCatalog.js.
 *  - themeCssVariables(): drives base, derived, card, typography & layout CSS tokens with WCAG AA guard.
 *  - resolveEffectiveTheme(): deterministic priority + timestamp resolver (`Asia/Kolkata` aware).
 *  - analyzeScheduleConflicts(): detects overlaps, priority winners & Christmas/New Year combined option.
 *  - computeAnnualRecurrenceWindow(): IST-authoritative fixed recurrence window (blocks unverified lunar guesses).
 */
import {
  DEFAULT_EXPERIENCE_CONFIG,
  FESTIVAL_THEME_LIBRARY,
  ALL_HOME_SECTION_KEYS,
  DEFAULT_SECTION_ORDER,
  LAYOUT_ARCHETYPES,
  HERO_SCENE_LAYOUTS,
  findCatalogTheme,
  placeExplorerSection
} from './themeCatalog.js';
import { FESTIVAL_DESIGNS, FESTIVAL_PALETTE_KEYS, festivalDesignById } from './festivalDesigns.js';
import { parseServerThemeState, resolveSiteTheme } from './themeSchedule.js';

export {
  FESTIVAL_THEME_LIBRARY,
  THEME_CATEGORIES,
  LAYOUT_ARCHETYPES,
  HERO_SCENE_LAYOUTS,
  DEFAULT_EXPERIENCE_CONFIG,
  ALL_HOME_SECTION_KEYS,
  DEFAULT_SECTION_ORDER,
  findCatalogTheme,
  listCatalogByCategory
} from './themeCatalog.js';
export {
  FESTIVAL_DESIGNS,
  FESTIVAL_DESIGN_IDS,
  FESTIVAL_PALETTE_KEYS,
  FESTIVAL_LINKS,
  DESIGN_BY_THEME_SLUG,
  festivalDesignById
} from './festivalDesigns.js';
// Automatic (IST) scheduler — see src/lib/themeSchedule.js.
export {
  resolveSiteTheme,
  defaultEventCalendar,
  normalizeCalendarEntry,
  normalizeScheduleSettings,
  occurrencesBetween,
  upcomingCalendarWindows,
  validateManualOverride,
  validatePauseUntil,
  validateEventWindow,
  parseServerThemeState,
  describeDecision,
  istParts,
  istMidnightUtcMs,
  SCHEDULER_TIMEZONE,
  MAX_MANUAL_DAYS,
  MAX_PAUSE_DAYS,
  MAX_EVENT_DAYS
} from './themeSchedule.js';

const HEX_RE = /^#[0-9a-f]{6}$/i;
export const TOKEN_KEYS = ['primary', 'accent', 'surface', 'sand'];
export const DEFAULT_THEME_SLUG = 'forest-standard';
export const MAX_THEME_CSS = 8000;
export const MAX_BANNER = 160;
export const MAX_THEME_NAME = 80;
export const MAX_SCHEDULE_DAYS = 120;
export const PREVIEW_STORAGE_KEY = 'anth-admin-theme-preview';
export const PREVIEW_TTL_MS = 2 * 60 * 60 * 1000;

export const THEME_PRESETS = [
  {
    slug: 'forest-standard',
    name: 'Anthariksha Forest Standard',
    occasion: 'default',
    description: 'Default editorial Light Mist + Deep Forest Green visual identity.',
    tokens: { primary: '#14251E', accent: '#2E6B4F', surface: '#F6F7F4', sand: '#F3EEE4' },
    bannerMessage: ''
  },
  {
    slug: 'diwali-festival',
    name: 'Diwali Warmth & Lanterns',
    occasion: 'diwali',
    description: 'Warm festive marigold-ember accent over classic forest typography.',
    tokens: { primary: '#1A241E', accent: '#C96A1E', surface: '#FDF8F1', sand: '#F7E7CE' },
    bannerMessage: 'Festive Diwali departures & gift trek vouchers open'
  },
  {
    slug: 'christmas-winter',
    name: 'Christmas Pine & Mist',
    occasion: 'christmas',
    description: 'Deep evergreen pine accented with warm holly crimson.',
    tokens: { primary: '#0F2A22', accent: '#A63A3A', surface: '#F4F8F5', sand: '#F4EFE6' },
    bannerMessage: 'Christmas weekend summit batches open from Bangalore'
  },
  {
    slug: 'new-year-dawn',
    name: 'New Year Summit Dawn',
    occasion: 'new_year',
    description: 'Crisp ridge slate and champagne gold for year-end countdown climbs.',
    tokens: { primary: '#13202A', accent: '#B8892E', surface: '#F5F7FA', sand: '#F2ECE1' },
    bannerMessage: 'New Year sunrise ridge expeditions — reserve early'
  },
  {
    slug: 'pongal',
    name: 'Pongal Harvest Celebration',
    occasion: 'pongal',
    description: 'Tamil harvest festival: sugarcane green, traditional terracotta, harvest gold and warm cream.',
    tokens: { primary: '#1F3A1E', accent: '#A8502A', surface: '#FFF9EE', sand: '#F5E2B0' },
    bannerMessage: 'Happy Pongal — celebrate the harvest season on the trails'
  },
  {
    slug: 'independence-day',
    name: 'Independence Day Tricolour Accent',
    occasion: 'independence_day',
    description: 'Dignified saffron and deep India-green editorial highlights.',
    tokens: { primary: '#123123', accent: '#D46B17', surface: '#F7F8F5', sand: '#F4EFE8' },
    bannerMessage: 'Independence Day long-weekend trails across the Western Ghats'
  },
  {
    slug: 'republic-day',
    name: 'Republic Day Heritage',
    occasion: 'republic_day',
    description: 'Heritage forest & navy slate highlights for January long weekends.',
    tokens: { primary: '#13273A', accent: '#D46B17', surface: '#F6F7F9', sand: '#EFECE6' },
    bannerMessage: 'Republic Day long-weekend guided departures open'
  },
  {
    slug: 'monsoon-treks',
    name: 'Monsoon Shola & Waterfalls',
    occasion: 'monsoon',
    description: 'Saturated emerald rainforest tones celebrating Kudremukh & Bandaje cascades.',
    tokens: { primary: '#0E241C', accent: '#1F7A63', surface: '#EEF4F1', sand: '#E5EFEA' },
    bannerMessage: 'Monsoon rain-veil season — mandatory raincoat & reusable lunchbox active'
  },
  {
    slug: 'summer-meadows',
    name: 'Summer Sunrise & Starlight',
    occasion: 'summer',
    description: 'Sunlit sandstone surface tuned for night & dawn climbs.',
    tokens: { primary: '#1B2A22', accent: '#C67B28', surface: '#FAF8F3', sand: '#F3EAD8' },
    bannerMessage: 'Summer sunrise & night-trek batches open weekly'
  },
  {
    slug: 'winter-cloud-sea',
    name: 'Winter Cloud Sea',
    occasion: 'winter',
    description: 'Cool alpine mist tones tailored for Skandagiri & Kodachadri cloud beds.',
    tokens: { primary: '#14262E', accent: '#2D728F', surface: '#F3F7F8', sand: '#EAEFF2' },
    bannerMessage: 'Winter cloud-inversion peak season across Karnataka'
  },
  {
    slug: 'anniversary-special',
    name: 'Anthariksha Anniversary Edition',
    occasion: 'anniversary',
    description: 'Celebratory antique gold accents honouring our founding trail collective.',
    tokens: { primary: '#14251E', accent: '#A67C2E', surface: '#F9F7F1', sand: '#F2EBD9' },
    bannerMessage: 'Celebrating another year of trails since 2024'
  }
];

export const DEFAULT_THEME = THEME_PRESETS[0];

export function presetBySlug(slug) {
  const base = THEME_PRESETS.find((p) => p.slug === slug) || null;
  const cat = findCatalogTheme(slug);
  if (!base) {
    if (cat) return cat;
    if (slug === DEFAULT_THEME_SLUG) {
      return { ...DEFAULT_THEME, category: 'default', priority: 0, experience: DEFAULT_EXPERIENCE_CONFIG };
    }
    return null;
  }
  if (!cat) {
    return { category: 'default', priority: 0, experience: DEFAULT_EXPERIENCE_CONFIG, ...base };
  }
  return {
    ...cat,
    ...base,
    category: cat.category,
    priority: cat.priority,
    heroImage: cat.heroImage,
    recurrence: cat.recurrence,
    experience: cat.experience
  };
}

export function allAvailableThemes() {
  return [
    { ...DEFAULT_THEME, category: 'default', priority: 0, experience: DEFAULT_EXPERIENCE_CONFIG },
    ...FESTIVAL_THEME_LIBRARY
  ];
}

/**
 * Pure IST countdown calculator shared by CountdownWidget & unit tests.
 */
export function computeCountdownParts(targetIso, nowMs = Date.now()) {
  let targetMs = targetIso ? Date.parse(targetIso) : NaN;
  if (!Number.isFinite(targetMs) || targetMs <= nowMs) {
    const istNow = new Date(nowMs + 330 * 60 * 1000);
    const nextYear = istNow.getUTCFullYear() + 1;
    targetMs = Date.UTC(nextYear, 0, 1, 0, 0, 0) - 330 * 60 * 1000;
  }
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  return {
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
    targetYear: new Date(targetMs + 330 * 60 * 1000).getUTCFullYear()
  };
}

// ── Colour maths ─────────────────────────────────────────────────────────────
export function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(rgb) {
  return '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function mix(a, b, t) {
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
}

function luminance(rgb) {
  const f = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}

export function contrastRatio(a, b) {
  const x = Array.isArray(a) ? a : hexToRgb(a);
  const y = Array.isArray(b) ? b : hexToRgb(b);
  if (!x || !y) return 0;
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

/** Moves `rgb` toward `towards` in small steps until it reaches `min` contrast with `against`. */
function ensureContrast(rgb, against, min, towards) {
  let c = rgb;
  for (let i = 0; i < 60 && contrastRatio(c, against) < min; i += 1) c = mix(c, towards, 0.05);
  return c;
}

const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];
const CHARCOAL = [24, 32, 29]; // tailwind `charcoal` — body text on surfaces

// Exact Forest Standard derived shades (identical to the tailwind.config.js fallbacks),
// so the default theme looks exactly as it did before Theme Studio drove them.
const FOREST_DERIVED = {
  '--anth-c-forest-950': '12 24 19',
  '--anth-c-forest-800': '28 51 41',
  '--anth-c-forest-700': '38 69 54',
  '--anth-c-mountain-700': '40 74 55',
  '--anth-c-mountain-500': '61 110 82',
  '--anth-c-mountain-100': '226 235 228',
  '--anth-c-mountain-50': '234 240 233',
  '--anth-c-surface-green': '234 240 233',
  '--anth-c-sand-50': '250 246 238',
  '--anth-c-sand-200': '230 218 193'
};

export const DERIVED_VARIABLES = Object.keys(FOREST_DERIVED);
export const BASE_VARIABLES = ['--anth-forest-900', '--anth-mountain-600', '--anth-mist-50', '--anth-sand-100',
  '--anth-theme-primary', '--anth-theme-accent', '--anth-theme-surface', '--anth-theme-sand'];

/**
 * Festival chrome colours (header, buttons, highlight, state band, ribbon).
 * Set only while a theme with a festival design is live; removed otherwise.
 * Each colour is nudged until white text on it is readable (header and band
 * 7:1, buttons and ribbon 4.5:1); the highlight is used for text on the dark
 * header/hero, so it is lightened to 4.5:1 against the header colour.
 */
export const FESTIVAL_VARIABLES = ['--anth-fest-header', '--anth-fest-header-ink', '--anth-fest-cta', '--anth-fest-cta-hover',
  '--anth-fest-highlight', '--anth-fest-band', '--anth-fest-ribbon', '--anth-fest-contact'];

export function festivalPaletteVariables(palette) {
  const src = palette && typeof palette === 'object' ? palette : null;
  if (!src) return {};
  const pick = (k) => hexToRgb(src[k]);
  const header = pick('header');
  const cta = pick('cta');
  const highlight = pick('highlight');
  const band = pick('band');
  const ribbon = pick('ribbon');
  if (!header || !cta || !highlight || !band || !ribbon) return {};
  const H = ensureContrast(header, WHITE, 7, BLACK);
  const C = ensureContrast(cta, WHITE, 4.5, BLACK);
  const G = ensureContrast(highlight, H, 4.5, WHITE);
  const B = ensureContrast(band, WHITE, 7, BLACK);
  const R = ensureContrast(ribbon, WHITE, 4.5, BLACK);
  return {
    '--anth-fest-header': rgbToHex(H),
    '--anth-fest-header-ink': '#FFFFFF',
    '--anth-fest-cta': rgbToHex(C),
    '--anth-fest-cta-hover': rgbToHex(mix(C, BLACK, 0.15)),
    '--anth-fest-highlight': rgbToHex(G),
    '--anth-fest-band': rgbToHex(B),
    '--anth-fest-ribbon': rgbToHex(R),
    '--anth-fest-contact': rgbToHex(mix(H, BLACK, 0.35))
  };
}

const triplet = (rgb) => rgb.join(' ');

export function validateThemeTokens(tokens) {
  const errors = [];
  const out = {};
  if (!tokens || typeof tokens !== 'object' || Array.isArray(tokens)) {
    return { ok: false, errors: ['Theme colours are missing.'], tokens: null };
  }
  for (const key of TOKEN_KEYS) {
    const v = String(tokens[key] || '').trim();
    if (!HEX_RE.test(v)) errors.push(`${key} must be a 6-digit hex colour such as #14251E.`);
    else out[key] = v.toUpperCase();
  }
  for (const key of Object.keys(tokens)) {
    if (!TOKEN_KEYS.includes(key)) errors.push(`Unknown colour token "${key}".`);
  }
  return { ok: errors.length === 0, errors, tokens: errors.length ? null : out };
}

function sameTokens(a, b) {
  return TOKEN_KEYS.every((k) => String(a?.[k] || '').toUpperCase() === String(b?.[k] || '').toUpperCase());
}

/**
 * Full CSS variable map for a theme. Returns { vars, adjustments }.
 * `adjustments` lists tokens that were darkened/lightened to keep WCAG contrast.
 */
export function themeCssVariables(theme) {
  const check = validateThemeTokens(theme?.tokens);
  const tokens = check.ok ? check.tokens : DEFAULT_THEME.tokens;
  const adjustments = [];
  const P0 = hexToRgb(tokens.primary);
  const A0 = hexToRgb(tokens.accent);
  const S0 = hexToRgb(tokens.surface);
  const D0 = hexToRgb(tokens.sand);

  // primary = headings, footer/header backgrounds behind white text
  const P = ensureContrast(P0, WHITE, 7, BLACK);
  // accent = links, eyebrows, icon chips, small buttons with white text
  const A = ensureContrast(A0, WHITE, 4.5, BLACK);
  // surface = page background behind charcoal body text
  const S = ensureContrast(S0, CHARCOAL, 12, WHITE);
  // sand = warm panels, and light text on the primary-coloured footer
  const D = ensureContrast(ensureContrast(D0, CHARCOAL, 10, WHITE), P, 7, WHITE);
  if (rgbToHex(P) !== rgbToHex(P0)) adjustments.push('Primary was darkened so white text on it stays readable.');
  if (rgbToHex(A) !== rgbToHex(A0)) adjustments.push('Accent was darkened so links and labels stay readable (WCAG AA 4.5:1).');
  if (rgbToHex(S) !== rgbToHex(S0)) adjustments.push('Surface was lightened so body text stays readable.');
  if (rgbToHex(D) !== rgbToHex(D0)) adjustments.push('Sand was lightened so text on it and on the footer stays readable.');

  const vars = {
    '--anth-forest-900': rgbToHex(P),
    '--anth-mountain-600': rgbToHex(A),
    '--anth-mist-50': rgbToHex(S),
    '--anth-sand-100': rgbToHex(D),
    '--anth-theme-primary': rgbToHex(P),
    '--anth-theme-accent': rgbToHex(A),
    '--anth-theme-surface': rgbToHex(S),
    '--anth-theme-sand': rgbToHex(D)
  };

  if (sameTokens(tokens, DEFAULT_THEME.tokens)) {
    Object.assign(vars, FOREST_DERIVED);
  } else {
    const m50 = mix(A, WHITE, 0.9);
    Object.assign(vars, {
      '--anth-c-forest-950': triplet(mix(P, BLACK, 0.4)),
      '--anth-c-forest-800': triplet(mix(P, WHITE, 0.08)),
      '--anth-c-forest-700': triplet(mix(P, WHITE, 0.16)),
      '--anth-c-mountain-700': triplet(ensureContrast(mix(A, BLACK, 0.18), WHITE, 4.5, BLACK)),
      '--anth-c-mountain-500': triplet(mix(A, WHITE, 0.14)),
      '--anth-c-mountain-100': triplet(mix(A, WHITE, 0.86)),
      '--anth-c-mountain-50': triplet(m50),
      '--anth-c-surface-green': triplet(m50),
      '--anth-c-sand-50': triplet(mix(D, WHITE, 0.55)),
      '--anth-c-sand-200': triplet(mix(D, BLACK, 0.07))
    });
  }
  const exp = theme?.experience;
  if (exp && exp.festivalDesign && festivalDesignById(exp.festivalDesign)) {
    Object.assign(vars, festivalPaletteVariables(exp.palette || festivalDesignById(exp.festivalDesign).palette));
  }
  return { vars, adjustments };
}

// ── Text fields ──────────────────────────────────────────────────────────────
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

export function validateThemeText({ name, bannerMessage }) {
  const errors = [];
  const n = String(name || '').trim();
  const b = String(bannerMessage || '').trim();
  if (!n) errors.push('Theme Title is required.');
  if (n.length > MAX_THEME_NAME) errors.push(`Theme Title must be ${MAX_THEME_NAME} characters or fewer.`);
  if (b.length > MAX_BANNER) errors.push(`Occasion Banner Message must be ${MAX_BANNER} characters or fewer.`);
  if (CONTROL_RE.test(n) || CONTROL_RE.test(b) || /[<>]/.test(n + b)) errors.push('Title and banner must be plain text (no < > or control characters).');
  return errors;
}

export function isSafeThemeImageUrl(url) {
  const u = String(url || '').trim();
  if (!u || u.length > 600) return false;
  if (/^https:\/\/[^\s"'<>\\()]+$/i.test(u)) return !/\.svg(\?|$)/i.test(u);
  // Allow verified static site assets under /images/ (non-SVG, no traversal).
  if (/^\/images\/[A-Za-z0-9_.\-/]+$/.test(u) && !u.includes('..') && !/\.svg$/i.test(u)) return true;
  return false;
}

// ── CSS sanitizer (allow-list) ───────────────────────────────────────────────
const BLOCKED_CSS = [
  [/<\/?\s*script/i, '<script> tags are not allowed'],
  [/javascript\s*:/i, 'javascript: URLs are not allowed'],
  [/vbscript\s*:/i, 'vbscript: URLs are not allowed'],
  [/expression\s*\(/i, 'CSS expression() is not allowed'],
  [/@import/i, '@import is not allowed'],
  [/url\s*\(/i, 'url() is not allowed — themes cannot load external or uploaded resources from CSS'],
  [/behavior\s*:/i, 'behavior: is not allowed'],
  [/-moz-binding/i, '-moz-binding is not allowed'],
  [/[<>]/, 'HTML markup is not allowed'],
  [/\\/, 'escape sequences (\\) are not allowed'],
  [/@/, 'at-rules (@media, @font-face, @keyframes …) are not allowed']
];

export const ALLOWED_CSS_PROPERTIES = new Set([
  'color', 'background-color', 'border-color', 'border-top-color', 'border-right-color',
  'border-bottom-color', 'border-left-color', 'outline-color', 'text-decoration-color',
  'caret-color', 'accent-color', 'fill', 'stroke',
  'border-radius', 'border-top-left-radius', 'border-top-right-radius',
  'border-bottom-left-radius', 'border-bottom-right-radius', 'border-width', 'border-style',
  'font-weight', 'font-style', 'letter-spacing', 'text-transform', 'text-decoration',
  'text-decoration-line', 'box-shadow', 'text-shadow'
]);
const ALLOWED_CSS_FUNCTIONS = new Set(['rgb', 'rgba', 'hsl', 'hsla', 'var', 'calc']);
// Selectors may not reach consent, legal, sign-in or staff UI.
const SENSITIVE_SELECTOR = /consent|cookie|admin|mfa|password|legal|privacy|terms|refund|policy|step-?up|login|register|captcha/i;
const SELECTOR_RE = /^[A-Za-z0-9_\-.#:\s>+~*()]+$/;
const VALUE_RE = /^[A-Za-z0-9#%.,\s()\-+!/]+$/;
const SCOPE = 'body.public-site';

function scopeSelector(sel) {
  const s = sel.trim().replace(/\s+/g, ' ');
  if (s === ':root' || s === 'html' || s === 'body' || s === SCOPE) return SCOPE;
  if (s.startsWith(`${SCOPE} `)) return s;
  return `${SCOPE} ${s}`;
}

/**
 * Returns { valid, css, warnings }. `css` is the normalised, scoped output that is
 * stored and applied; `warnings` holds the reasons when `valid` is false.
 */
export function sanitizeThemeCss(rawCss = '') {
  const raw = String(rawCss || '');
  if (!raw.trim()) return { valid: true, css: '', warnings: [] };
  if (raw.length > MAX_THEME_CSS) return { valid: false, css: '', warnings: [`CSS overrides must be ${MAX_THEME_CSS} characters or fewer.`] };
  const noComments = raw.replace(/\/\*[\s\S]*?\*\//g, '');
  const errors = [];
  for (const [rx, msg] of BLOCKED_CSS) {
    if (rx.test(raw) || rx.test(noComments)) errors.push(msg);
  }
  if (errors.length) return { valid: false, css: '', warnings: [...new Set(errors)] };

  const rules = [];
  const ruleRe = /([^{}]+)\{([^{}]*)\}/g;
  let consumed = '';
  let m;
  while ((m = ruleRe.exec(noComments))) {
    consumed += m[0];
    const selectors = m[1].split(',').map((s) => s.trim()).filter(Boolean);
    if (!selectors.length) { errors.push('A rule is missing its selector.'); continue; }
    const scoped = [];
    for (const sel of selectors) {
      if (!SELECTOR_RE.test(sel)) { errors.push(`Selector "${sel.slice(0, 40)}" uses characters that are not allowed.`); continue; }
      if (SENSITIVE_SELECTOR.test(sel)) { errors.push(`Selector "${sel.slice(0, 40)}" targets consent, legal, sign-in or staff areas, which themes may not restyle.`); continue; }
      scoped.push(scopeSelector(sel));
    }
    const decls = [];
    for (const part of m[2].split(';')) {
      if (!part.trim()) continue;
      const idx = part.indexOf(':');
      if (idx < 1) { errors.push(`Declaration "${part.trim().slice(0, 40)}" is not valid CSS.`); continue; }
      const prop = part.slice(0, idx).trim().toLowerCase();
      const value = part.slice(idx + 1).trim();
      const isVar = /^--anth-[a-z0-9-]{1,40}$/.test(prop);
      if (!isVar && !ALLOWED_CSS_PROPERTIES.has(prop)) {
        errors.push(`Property "${prop.slice(0, 40)}" is not allowed. Themes may change colours, borders, radii, shadows and text styling only.`);
        continue;
      }
      if (!value || value.length > 200 || !VALUE_RE.test(value)) {
        errors.push(`Value for "${prop}" is not allowed.`);
        continue;
      }
      const fns = [...value.matchAll(/([a-z-]+)\s*\(/gi)].map((f) => f[1].toLowerCase());
      const badFn = fns.find((f) => !ALLOWED_CSS_FUNCTIONS.has(f));
      if (badFn) { errors.push(`Function ${badFn}() is not allowed in "${prop}".`); continue; }
      decls.push(`${prop}: ${value.replace(/\s+/g, ' ')}`);
    }
    if (scoped.length && decls.length) rules.push(`${scoped.join(', ')} { ${decls.join('; ')}; }`);
  }
  if (noComments.replace(/\s+/g, '').length !== consumed.replace(/\s+/g, '').length) {
    errors.push('CSS has text outside a rule or unbalanced braces.');
  }
  if (rules.length > 60) errors.push('Use 60 rules or fewer.');
  if (errors.length) return { valid: false, css: '', warnings: [...new Set(errors)] };
  const css = rules.join('\n');
  if (css.length > MAX_THEME_CSS) return { valid: false, css: '', warnings: ['Sanitised CSS is too long.'] };
  return { valid: true, css, warnings: [] };
}

// ── Uploads ──────────────────────────────────────────────────────────────────
const UPLOAD_TYPES = {
  json: { kind: 'json', mimes: ['application/json', 'text/json', ''], max: 64 * 1024 },
  css: { kind: 'css', mimes: ['text/css', ''], max: 64 * 1024 },
  png: { kind: 'image', mimes: ['image/png'], max: 5 * 1024 * 1024 },
  jpg: { kind: 'image', mimes: ['image/jpeg'], max: 5 * 1024 * 1024 },
  jpeg: { kind: 'image', mimes: ['image/jpeg'], max: 5 * 1024 * 1024 },
  webp: { kind: 'image', mimes: ['image/webp'], max: 5 * 1024 * 1024 }
};

export function validateThemeUploadFile(file) {
  if (!file) return { ok: false, error: 'No file selected.' };
  const name = String(file.name || '');
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  // SVG is deliberately NOT allowed: an SVG served from the storage origin can run script.
  if (['js', 'mjs', 'cjs', 'jsx', 'ts', 'html', 'htm', 'xhtml', 'xml', 'svg', 'svgz', 'php', 'exe', 'bat', 'sh', 'wasm'].includes(ext)) {
    return { ok: false, error: `.${ext} files are blocked in Theme Studio (scripts, markup and SVG can execute code).` };
  }
  const spec = UPLOAD_TYPES[ext];
  if (!spec) return { ok: false, error: 'Unsupported theme asset. Use a .json token file, a .css file, or a WebP / PNG / JPEG image.' };
  const type = String(file.type || '').toLowerCase();
  if (!spec.mimes.includes(type)) return { ok: false, error: `The file type (${type || 'unknown'}) does not match the .${ext} extension.` };
  if (!(file.size > 0)) return { ok: false, error: 'The file is empty.' };
  if (file.size > spec.max) return { ok: false, error: `The file exceeds the ${spec.max >= 1024 * 1024 ? `${spec.max / 1024 / 1024} MB` : `${spec.max / 1024} KB`} limit for .${ext} files.` };
  return { ok: true, kind: spec.kind };
}

const JSON_KEYS = new Set(['name', 'bannerMessage', 'banner_message', 'description', 'tokens', 'css', 'sanitized_css']);

/** Validates an uploaded theme JSON file. Returns { ok, error, data }. Never executes anything. */
export function parseThemeJson(text) {
  const src = String(text || '');
  if (src.length > 64 * 1024) return { ok: false, error: 'Theme JSON is larger than 64 KB.' };
  if (/<\/?\s*script|javascript\s*:/i.test(src)) return { ok: false, error: 'Theme JSON may not contain script or javascript: content.' };
  let parsed;
  try { parsed = JSON.parse(src); } catch { return { ok: false, error: 'The file is not valid JSON.' }; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ok: false, error: 'Theme JSON must be an object.' };
  const unknown = Object.keys(parsed).filter((k) => !JSON_KEYS.has(k));
  if (unknown.length) return { ok: false, error: `Unsupported keys in theme JSON: ${unknown.slice(0, 5).join(', ')}.` };
  const data = {};
  if (parsed.tokens !== undefined) {
    const t = validateThemeTokens(parsed.tokens);
    if (!t.ok) return { ok: false, error: t.errors[0] };
    data.tokens = t.tokens;
  }
  for (const [from, to] of [['name', 'name'], ['bannerMessage', 'bannerMessage'], ['banner_message', 'bannerMessage'], ['description', 'description']]) {
    if (parsed[from] === undefined) continue;
    if (typeof parsed[from] !== 'string') return { ok: false, error: `"${from}" must be text.` };
    data[to] = parsed[from].trim();
  }
  const textErrors = validateThemeText({ name: data.name ?? 'x', bannerMessage: data.bannerMessage ?? '' });
  if (textErrors.length) return { ok: false, error: textErrors[0] };
  if (data.description && data.description.length > 300) return { ok: false, error: 'Description must be 300 characters or fewer.' };
  const css = parsed.css ?? parsed.sanitized_css;
  if (css !== undefined) {
    if (typeof css !== 'string') return { ok: false, error: '"css" must be text.' };
    const c = sanitizeThemeCss(css);
    if (!c.valid) return { ok: false, error: c.warnings[0] };
    data.css = c.css;
  }
  if (!Object.keys(data).length) return { ok: false, error: 'Theme JSON contains nothing to apply.' };
  return { ok: true, data };
}

// ── Scheduling & resolution ──────────────────────────────────────────────────
const ts = (v) => {
  const n = v ? Date.parse(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** Validates a schedule window against the other scheduled themes. Returns a list of errors. */
export function validateScheduleWindow({ slug, startsAt, endsAt, scheduled = [], now = Date.now(), allowOverlap = false }) {
  const errors = [];
  const s = ts(startsAt);
  const e = ts(endsAt);
  if (s == null) errors.push('Schedule Start is required to schedule a theme.');
  if (e == null) errors.push('Expiration End is required to schedule a theme.');
  if (errors.length) return errors;
  if (e <= s) errors.push('Expiration End must be after Schedule Start.');
  if (e <= now) errors.push('Expiration End is in the past.');
  if (e - s > MAX_SCHEDULE_DAYS * 86400000) errors.push(`A scheduled theme can run for at most ${MAX_SCHEDULE_DAYS} days.`);
  if (!allowOverlap) {
    for (const r of scheduled) {
      if (!r || r.slug === slug || r.status !== 'scheduled') continue;
      const rs = ts(r.starts_at);
      const re = ts(r.ends_at);
      if (rs == null || re == null) continue;
      if (s < re && rs < e) errors.push(`Overlaps the scheduled theme "${r.name || r.slug}". Change the dates or cancel that schedule first.`);
    }
  }
  return errors;
}

/**
 * Analyzes overlapping schedules and computes deterministic priority winner +
 * combined festival recommendation (e.g. Christmas + New Year -> Grand Celebration).
 */
export function analyzeScheduleConflicts({ slug, startsAt, endsAt, priority = 50, scheduled = [] }) {
  const s = ts(startsAt);
  const e = ts(endsAt);
  if (s == null || e == null || e <= s) return { overlaps: [], winnerSlug: slug, combinedSuggestion: null };
  const p = Number.isFinite(Number(priority)) ? Number(priority) : 50;
  const overlaps = [];
  for (const r of scheduled) {
    if (!r || r.slug === slug || r.status !== 'scheduled') continue;
    const rs = ts(r.starts_at);
    const re = ts(r.ends_at);
    if (rs == null || re == null) continue;
    if (s < re && rs < e) {
      overlaps.push({
        slug: r.slug,
        name: r.name || r.slug,
        startsAt: r.starts_at,
        endsAt: r.ends_at,
        priority: Number.isFinite(Number(r.priority)) ? Number(r.priority) : 50
      });
    }
  }
  const contender = [{ slug, priority: p, tie: s }, ...overlaps.map((o) => ({ slug: o.slug, priority: o.priority, tie: ts(o.startsAt) || 0 }))];
  contender.sort((a, b) => (b.priority - a.priority) || (b.tie - a.tie));
  const combinedSuggestion =
    (String(slug).includes('christmas') && overlaps.some((o) => String(o.slug).includes('new-year'))) ||
    (String(slug).includes('new-year') && overlaps.some((o) => String(o.slug).includes('christmas')))
      ? 'christmas-new-year-grand'
      : null;
  return { overlaps, winnerSlug: contender[0]?.slug || slug, combinedSuggestion };
}

/**
 * Computes an annual recurrence UTC window aligned to Asia/Kolkata (UTC+05:30).
 * Refuses movable lunar festivals unless `confirmedDates: { month, day, durationDays }`
 * is explicitly provided by an administrator.
 */
export function computeAnnualRecurrenceWindow(recurrence, targetYear, confirmedDates = null) {
  if (!recurrence || typeof recurrence !== 'object') return { ok: false, error: 'Missing recurrence definition.' };
  if (recurrence.dateRequiresConfirmation && !confirmedDates) {
    return {
      ok: false,
      requiresConfirmation: true,
      error: 'Lunar / movable festival date requires admin confirmation before computing schedule.'
    };
  }
  const month = Number(confirmedDates?.month ?? recurrence.month);
  const day = Number(confirmedDates?.day ?? recurrence.day);
  const durationDays = Math.max(1, Math.min(MAX_SCHEDULE_DAYS, Number(confirmedDates?.durationDays ?? recurrence.durationDays ?? 3)));
  const year = Number(targetYear);
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1 || day > 31 || !Number.isInteger(year)) {
    return { ok: false, error: 'Invalid recurrence calendar parameters.' };
  }
  // IST offset = +05:30 (330 min): IST 00:00:00 of (year, month, day) in UTC
  const IST_OFFSET_MS = 330 * 60 * 1000;
  const startUtcMs = Date.UTC(year, month - 1, day, 0, 0, 0) - IST_OFFSET_MS;
  const endUtcMs = startUtcMs + durationDays * 86400000 - 1000;
  return {
    ok: true,
    timezone: 'Asia/Kolkata',
    startsAt: new Date(startUtcMs).toISOString(),
    endsAt: new Date(endUtcMs).toISOString()
  };
}

function inWindow(row, now) {
  const s = ts(row.starts_at);
  const e = ts(row.ends_at);
  return (s == null || s <= now) && (e == null || now < e);
}

const VALID_ARCHETYPES = new Set(Object.keys(LAYOUT_ARCHETYPES));
const VALID_SECTIONS = new Set(ALL_HOME_SECTION_KEYS);
const LATE_SECTION_KEYS = ['category_cards', 'state_band'];
const cleanPlain = (val, maxLen = 180, fallback = '') => {
  if (typeof val !== 'string') return fallback;
  const s = val.replace(CONTROL_RE, '').replace(/[<>]/g, '').trim();
  return s ? s.slice(0, maxLen) : fallback;
};
const cleanInternalOrHttpsUrl = (val, fallback = '/explore') => {
  const s = String(val || '').trim();
  if (!s) return fallback;
  if (s.startsWith('/') && !s.startsWith('//') && !/[<>]/.test(s)) return s.slice(0, 200);
  if (/^https:\/\/[^\s"'<>\\()]+$/i.test(s)) return s.slice(0, 300);
  return fallback;
};

const cleanInternalPath = (val, fallback = '') => {
  const s = String(val ?? '').trim();
  if (!s) return fallback;
  // Same-site paths only (no protocol-relative, no markup, no backslashes, no spaces).
  if (s.startsWith('/') && !s.startsWith('//') && /^[A-Za-z0-9\-._~/?#=&%+:@,]+$/.test(s)) return s.slice(0, 200);
  return fallback;
};

/** Festival palette → { header, cta, highlight, band, ribbon } of #RRGGBB, or the fallback. */
export function sanitizeFestivalPalette(raw, fallback = null) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const out = {};
  for (const k of FESTIVAL_PALETTE_KEYS) {
    const v = String(raw[k] ?? '').trim();
    if (!HEX_RE.test(v)) return fallback;
    out[k] = v.toUpperCase();
  }
  return out;
}

export function sanitizeExperienceConfig(rawConfig, slug) {
  const catalogBase = findCatalogTheme(slug)?.experience || DEFAULT_EXPERIENCE_CONFIG;
  const src = rawConfig && typeof rawConfig === 'object' && !Array.isArray(rawConfig) ? rawConfig : {};
  const rawOrder = Array.isArray(src.sectionOrder) ? src.sectionOrder : catalogBase.sectionOrder;
  const dedupedOrder = [];
  for (const key of rawOrder) {
    if (VALID_SECTIONS.has(key) && !dedupedOrder.includes(key)) dedupedOrder.push(key);
  }
  // The festival sections added in Dec 2026 (category cards, state band) also
  // reach themes saved before they existed: each missing one goes in after the
  // key that precedes it in the catalogue order. Other keys keep the old rule.
  const catalogOrder = Array.isArray(catalogBase.sectionOrder) ? catalogBase.sectionOrder : [];
  catalogOrder.forEach((key, idx) => {
    if (!LATE_SECTION_KEYS.includes(key) || dedupedOrder.includes(key)) return;
    const prev = catalogOrder.slice(0, idx).reverse().find((k) => dedupedOrder.includes(k));
    dedupedOrder.splice(prev ? dedupedOrder.indexOf(prev) + 1 : dedupedOrder.length, 0, key);
  });
  // Destination explorer cards (Dec 2026): themes saved before they existed
  // get them above Trending destinations rather than at the end of the page.
  const withExplorer = placeExplorerSection(dedupedOrder);
  dedupedOrder.splice(0, dedupedOrder.length, ...withExplorer);
  for (const key of DEFAULT_SECTION_ORDER) {
    if (!dedupedOrder.includes(key)) dedupedOrder.push(key);
  }
  const hiddenSections = (Array.isArray(src.hiddenSections) ? src.hiddenSections : catalogBase.hiddenSections || [])
    .filter((k) => VALID_SECTIONS.has(k) && k !== 'hero');

  // Festival design: a known recipe id, or '' (none). The palette follows the
  // recipe unless the admin set a complete valid palette of their own.
  const designId = typeof src.festivalDesign === 'string'
    ? (src.festivalDesign === '' || FESTIVAL_DESIGNS[src.festivalDesign] ? src.festivalDesign : catalogBase.festivalDesign || '')
    : (catalogBase.festivalDesign || '');
  const design = festivalDesignById(designId);
  const basePalette = designId === catalogBase.festivalDesign && catalogBase.palette
    ? catalogBase.palette
    : (design ? design.palette : null);
  const palette = design ? sanitizeFestivalPalette(src.palette, sanitizeFestivalPalette(basePalette, null)) : null;
  const heroScene = design
    ? (HERO_SCENE_LAYOUTS.includes(src.heroScene) ? src.heroScene : (catalogBase.heroScene || 'off'))
    : 'off';
  const rawChips = Array.isArray(src.heroChips) ? src.heroChips : (catalogBase.heroChips || []);
  const heroChips = rawChips.map((c) => cleanPlain(c, 32, '')).filter(Boolean).slice(0, 4);

  return {
    ...DEFAULT_EXPERIENCE_CONFIG,
    ...catalogBase,
    layoutArchetype: VALID_ARCHETYPES.has(src.layoutArchetype) ? src.layoutArchetype : catalogBase.layoutArchetype,
    maturity: src.maturity === 'full_custom_layout' || src.maturity === 'themed_variant' ? src.maturity : catalogBase.maturity,
    motif: cleanPlain(src.motif, 48, catalogBase.motif),
    animationEffect: cleanPlain(src.animationEffect, 48, catalogBase.animationEffect),
    headerVariant: cleanPlain(src.headerVariant, 48, catalogBase.headerVariant),
    footerVariant: cleanPlain(src.footerVariant, 48, catalogBase.footerVariant),
    cardVariant: cleanPlain(src.cardVariant, 48, catalogBase.cardVariant),
    buttonVariant: cleanPlain(src.buttonVariant, 48, catalogBase.buttonVariant),
    typographyVariant: cleanPlain(src.typographyVariant, 48, catalogBase.typographyVariant),
    heroEyebrow: cleanPlain(src.heroEyebrow, 120, catalogBase.heroEyebrow),
    heroHeadline: cleanPlain(src.heroHeadline, 120, catalogBase.heroHeadline),
    heroSubline: cleanPlain(src.heroSubline, 240, catalogBase.heroSubline),
    heroCtaPrimary: cleanPlain(src.heroCtaPrimary, 60, catalogBase.heroCtaPrimary),
    heroCtaSecondary: cleanPlain(src.heroCtaSecondary, 60, catalogBase.heroCtaSecondary),
    campaignEyebrow: cleanPlain(src.campaignEyebrow, 100, catalogBase.campaignEyebrow),
    campaignTitle: cleanPlain(src.campaignTitle, 140, catalogBase.campaignTitle),
    campaignCopy: cleanPlain(src.campaignCopy, 280, catalogBase.campaignCopy),
    campaignCtaLabel: cleanPlain(src.campaignCtaLabel, 60, catalogBase.campaignCtaLabel),
    campaignCtaTo: cleanInternalOrHttpsUrl(src.campaignCtaTo, catalogBase.campaignCtaTo),
    spotlightRegion: cleanPlain(src.spotlightRegion, 48, catalogBase.spotlightRegion),
    countdownTargetIso: src.countdownTargetIso && Number.isFinite(Date.parse(src.countdownTargetIso))
      ? String(src.countdownTargetIso)
      : (catalogBase.countdownTargetIso || null),
    footerNote: cleanPlain(src.footerNote, 200, catalogBase.footerNote),
    attribution: cleanPlain(src.attribution, 180, catalogBase.attribution),
    sectionOrder: dedupedOrder,
    hiddenSections,
    festivalDesign: design ? designId : '',
    heroScene,
    palette,
    heroHeadlineAccent: cleanPlain(src.heroHeadlineAccent, 120, catalogBase.heroHeadlineAccent || ''),
    heroChips,
    heroCtaPrimaryTo: cleanInternalPath(src.heroCtaPrimaryTo, catalogBase.heroCtaPrimaryTo || '/explore'),
    heroCtaSecondaryTo: cleanInternalPath(src.heroCtaSecondaryTo, catalogBase.heroCtaSecondaryTo || ''),
    signText: cleanPlain(src.signText, 60, catalogBase.signText || ''),
    featuredCategoryLabel: cleanPlain(src.featuredCategoryLabel, 40, catalogBase.featuredCategoryLabel || ''),
    featuredCategoryTo: cleanInternalPath(src.featuredCategoryTo, catalogBase.featuredCategoryTo || '')
  };
}

/**
 * Picks the single theme that applies now. Rows are what the public RLS policy
 * returns (active rows and scheduled rows inside their window).
 * - If competing rows carry distinct explicit `priority` integers, higher priority wins.
 * - Otherwise preserves deterministic recency order: most recently activated/started wins.
 * Returns { row, nextChangeAt } — row null means the built-in Forest Standard.
 */
export function resolveEffectiveTheme(rows, now = Date.now()) {
  const candidates = (Array.isArray(rows) ? rows : []).filter((r) => {
    if (!r || !inWindow(r, now)) return false;
    if (r.status === 'archived' || r.status === 'disabled') return false;
    if (!validateThemeTokens(r.tokens).ok) return false;
    if (r.status === 'active' && r.is_active === true) return true;
    return r.status === 'scheduled' && ts(r.starts_at) != null && ts(r.ends_at) != null;
  });
  const explicitPriority = (r) => (Number.isFinite(Number(r.priority)) ? Number(r.priority) : null);
  const effectiveAt = (r) => (r.status === 'scheduled' ? ts(r.starts_at) : ts(r.activated_at) ?? ts(r.updated_at) ?? 0);
  candidates.sort((a, b) => {
    const pa = explicitPriority(a);
    const pb = explicitPriority(b);
    if (pa !== null && pb !== null && pa !== pb) return pb - pa;
    return effectiveAt(b) - effectiveAt(a);
  });
  const row = candidates[0] || null;
  const ends = candidates.map((r) => ts(r.ends_at)).filter((v) => v != null && v > now);
  return { row, nextChangeAt: ends.length ? Math.min(...ends) : null };
}

/** Database row (or draft payload) → theme object used by the site. Always re-sanitised. */
export function rowToTheme(row, source = 'live') {
  if (!row) {
    return {
      ...DEFAULT_THEME,
      category: 'default',
      priority: 0,
      timezone: 'Asia/Kolkata',
      dateConfirmed: true,
      recurrence: { timezone: 'Asia/Kolkata', mode: 'default', dateRequiresConfirmation: false },
      experience: sanitizeExperienceConfig(null, DEFAULT_THEME_SLUG),
      source: 'default',
      sanitizedCss: ''
    };
  }
  const slug = String(row.slug || 'custom');
  const catalogMatch = findCatalogTheme(slug);
  const tokens = validateThemeTokens(row.tokens);
  const css = sanitizeThemeCss(row.sanitized_css ?? row.sanitizedCss ?? row.css ?? '');
  const hero = row.hero_image_override ?? row.heroImage ?? catalogMatch?.heroImage ?? null;
  const banner = String(row.banner_message ?? row.bannerMessage ?? '').trim();
  const experience = sanitizeExperienceConfig(row.experience_config ?? row.experienceConfig ?? row.experience, slug);
  return {
    slug,
    name: String(row.name || catalogMatch?.name || 'Theme'),
    occasion: String(row.occasion || catalogMatch?.occasion || 'custom'),
    category: String(row.category || catalogMatch?.category || 'seasonal'),
    priority: Number.isFinite(Number(row.priority)) ? Number(row.priority) : (catalogMatch?.priority ?? 50),
    timezone: String(row.timezone || 'Asia/Kolkata'),
    dateConfirmed: row.date_confirmed ?? row.dateConfirmed ?? !(catalogMatch?.recurrence?.dateRequiresConfirmation),
    recurrence: row.recurrence_rule ?? row.recurrence ?? catalogMatch?.recurrence ?? { timezone: 'Asia/Kolkata', mode: 'manual', dateRequiresConfirmation: false },
    description: String(row.description || catalogMatch?.description || ''),
    tokens: tokens.ok ? tokens.tokens : { ...DEFAULT_THEME.tokens },
    bannerMessage: validateThemeText({ name: 'x', bannerMessage: banner }).length ? '' : banner,
    sanitizedCss: css.valid ? css.css : '',
    heroImage: isSafeThemeImageUrl(hero) ? hero : null,
    endsAt: row.ends_at || null,
    experience,
    source
  };
}

/**
 * Public theme cache (localStorage `anth-theme-cache`): a copy of the PUBLIC
 * site_themes rows, so a returning visitor's first paint already uses the
 * current theme instead of flashing Forest Standard. Holds no personal data.
 * Rows are re-validated (tokens, window, CSS sanitiser) every time they are used.
 */
export const THEME_CACHE_KEY = 'anth-theme-cache';
export const THEME_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const THEME_CACHE_FIELDS = ['slug', 'name', 'occasion', 'category', 'priority', 'description', 'tokens',
  'sanitized_css', 'hero_image_override', 'banner_message', 'experience_config', 'recurrence_rule',
  'date_confirmed', 'timezone', 'starts_at', 'ends_at', 'status', 'is_active', 'updated_at', 'activated_at'];
const THEME_CACHE_MAX_ROWS = 20;

function pickCacheRow(r) {
  const out = {};
  for (const k of THEME_CACHE_FIELDS) if (r[k] !== undefined) out[k] = r[k];
  return out;
}

export function serializeThemeCache(rows, now = Date.now()) {
  const list = (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r === 'object').slice(0, THEME_CACHE_MAX_ROWS);
  return JSON.stringify({ v: 1, savedAt: now, rows: list.map(pickCacheRow) });
}

/** v1 cache → rows, or null when absent, stale (> 7 days), from the future or malformed. */
function parseRowsCache(raw, now) {
  if (!raw || typeof raw !== 'string' || raw.length > 100000) return null;
  try {
    const c = JSON.parse(raw);
    const saved = Number(c?.savedAt);
    if (!c || c.v !== 1 || !Number.isFinite(saved) || saved > now + 60000 || now - saved > THEME_CACHE_MAX_AGE_MS) return null;
    if (!Array.isArray(c.rows) || c.rows.length > THEME_CACHE_MAX_ROWS) return null;
    return c.rows.filter((r) => r && typeof r === 'object' && !Array.isArray(r)).map(pickCacheRow);
  } catch {
    return null;
  }
}

/** Returns the cached public rows, or [] when absent, stale (> 7 days), from the future or malformed. */
export function readThemeCache(raw, now = Date.now()) {
  return parseRowsCache(raw, now) || [];
}

// ── Server-decided theme (staging step 41) ──────────────────────────────────
/**
 * With step 41 the database decides which theme is live:
 * public.get_site_theme_state() uses the server clock, the Asia/Kolkata
 * festival calendar, admin priorities, time-boxed manual overrides and pauses.
 * The browser keeps that answer in the same `anth-theme-cache` key (format v2)
 * so a returning visitor's first paint already matches the server. Databases
 * without step 41 keep format v1 (rows). Both hold public data only.
 */
export const THEME_STATE_CACHE_VERSION = 2;
const STATE_CALENDAR_MAX = 120;
const STATE_DATES_MAX = 24;
const MAX_SERVER_SKEW_MS = 400 * 24 * 60 * 60 * 1000;

function pickKeys(o, keys) {
  const out = {};
  if (o && typeof o === 'object' && !Array.isArray(o)) for (const k of keys) if (o[k] !== undefined) out[k] = o[k];
  return out;
}

/** Keeps only the public fields of a get_site_theme_state() answer (whitelist). */
export function pickServerThemeState(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
  return {
    server_now: json.server_now,
    timezone: json.timezone,
    mode: json.mode,
    manual: json.manual && typeof json.manual === 'object' ? pickKeys(json.manual, ['slug', 'starts_at', 'expires_at']) : null,
    auto_paused_until: json.auto_paused_until ?? null,
    effective: pickKeys(json.effective, ['slug', 'source', 'starts_at', 'ends_at', 'priority']),
    next_change_at: json.next_change_at ?? null,
    calendar: Array.isArray(json.calendar)
      ? json.calendar.slice(0, STATE_CALENDAR_MAX).map((c) => ({
        ...pickKeys(c, ['slug', 'name', 'category', 'priority', 'rule', 'month', 'day', 'duration_days', 'enabled']),
        dates: Array.isArray(c?.dates) ? c.dates.slice(0, STATE_DATES_MAX).map((d) => pickKeys(d, ['starts_at', 'ends_at'])) : []
      }))
      : null,
    theme_row: json.theme_row && typeof json.theme_row === 'object' && !Array.isArray(json.theme_row) ? pickCacheRow(json.theme_row) : null
  };
}

/**
 * A get_site_theme_state() answer that arrived at `receivedAt` (this device's
 * clock) → { state, offsetMs } or null when malformed. offsetMs is the server
 * clock minus the device clock, so a wrong device clock never changes which
 * theme is shown.
 */
export function serverThemeSnapshot(json, receivedAt = Date.now()) {
  const state = parseServerThemeState(pickServerThemeState(json));
  if (!state) return null;
  const offset = state.serverNow - receivedAt;
  return { state, offsetMs: Math.abs(offset) <= MAX_SERVER_SKEW_MS ? offset : 0 };
}

export function serializeThemeStateCache(json, receivedAt = Date.now()) {
  return JSON.stringify({ v: THEME_STATE_CACHE_VERSION, savedAt: receivedAt, state: pickServerThemeState(json) });
}

/** v2 cache → snapshot ({ state, offsetMs }), or null when absent, stale (> 7 days), from the future or malformed. */
export function readThemeStateCache(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'string' || raw.length > 100000) return null;
  try {
    const c = JSON.parse(raw);
    const saved = Number(c?.savedAt);
    if (!c || c.v !== THEME_STATE_CACHE_VERSION || !Number.isFinite(saved) || saved > now + 60000 || now - saved > THEME_CACHE_MAX_AGE_MS) return null;
    return serverThemeSnapshot(c.state, saved);
  } catch {
    return null;
  }
}

/** What the cache holds: 'state' (server answer, v2), 'rows' (database without step 41, v1) or null. */
export function themeCacheKind(raw, now = Date.now()) {
  if (readThemeStateCache(raw, now)) return 'state';
  return parseRowsCache(raw, now) ? 'rows' : null;
}

function toDecision(r, provisional, row) {
  return {
    slug: r.slug,
    source: r.source,
    startsAt: r.startsAt ?? null,
    endsAt: r.endsAt ?? null,
    priority: r.priority ?? 0,
    nextChangeAt: r.nextChangeAt ?? null,
    provisional,
    row: row && row.slug === r.slug ? row : null
  };
}

/**
 * The theme decision at `nowMs` (server-corrected time):
 *  - inside the period the server vouched for → the server's own decision;
 *  - after the next change it announced → the same rules re-run on the
 *    server's settings and calendar until the next answer arrives (provisional);
 *  - no server answer yet (first visit) → the built-in calendar (provisional).
 */
export function decideSiteTheme(snapshot, nowMs = Date.now()) {
  const s = snapshot && snapshot.state ? snapshot.state : null;
  if (!s) return toDecision(resolveSiteTheme({ now: nowMs }), true, null);
  const d = s.decision;
  const fresh = (d.nextChangeAt == null || nowMs < d.nextChangeAt)
    && (d.endsAt == null || nowMs < d.endsAt)
    && (d.startsAt == null || d.startsAt <= nowMs);
  if (fresh) return toDecision(d, false, s.row);
  return toDecision(resolveSiteTheme({ now: nowMs, settings: s.settings, calendar: s.calendar, rows: [] }), true, s.row);
}

/** Theme object for a decision: the published row from the server, else the catalogue design, else Forest Standard. */
export function themeForDecision(decision) {
  if (!decision || !decision.slug) return rowToTheme(null);
  const row = decision.row && decision.row.slug === decision.slug && validateThemeTokens(decision.row.tokens).ok ? decision.row : null;
  if (row) return rowToTheme(row, decision.source);
  if (decision.slug === DEFAULT_THEME_SLUG) return rowToTheme(null);
  const preset = presetBySlug(decision.slug);
  return preset ? rowToTheme(preset, decision.source) : rowToTheme(null);
}

/**
 * Admin preview slots (this browser only). Slot "a" is the classic Live
 * Session Preview; slot "b" holds a second theme for side-by-side comparison.
 * A window opened with ?anth_preview=a|b|live shows that slot ("live" = the
 * public theme, no preview).
 */
export const PREVIEW_SLOT_KEYS = { a: PREVIEW_STORAGE_KEY, b: `${PREVIEW_STORAGE_KEY}-b` };
export const PREVIEW_SLOT_PARAM = 'anth_preview';
export const PREVIEW_SLOTS = ['a', 'b', 'live'];

/** Reads a stored admin preview (localStorage value). Returns a theme or null when absent/expired/invalid. */
export function readPreview(raw, now = Date.now()) {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object' || !(Number(p.expiresAt) > now) || !p.theme) return null;
    const t = rowToTheme(p.theme, 'preview');
    if (!validateThemeTokens(p.theme.tokens).ok) return null;
    // Optional caption, e.g. "As the site will look on 25 Dec 2026, 10:00 IST".
    // eslint-disable-next-line no-control-regex
    const label = typeof p.label === 'string' ? p.label.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 120) : '';
    return label ? { ...t, previewLabel: label } : t;
  } catch {
    return null;
  }
}

/** Payload saved as a draft / sent to the activation RPCs. */
export function buildThemePayload(draft, cssText) {
  const css = sanitizeThemeCss(cssText);
  const tokens = validateThemeTokens(draft.tokens);
  const errors = [...validateThemeText(draft), ...(tokens.ok ? [] : tokens.errors), ...(css.valid ? [] : css.warnings)];
  if (draft.heroImage && !isSafeThemeImageUrl(draft.heroImage)) errors.push('Hero image must be an https:// address or verified /images/ asset.');
  if (errors.length) return { ok: false, errors };
  const experience = sanitizeExperienceConfig(draft.experience ?? draft.experience_config, draft.slug);
  return {
    ok: true,
    payload: {
      name: String(draft.name).trim(),
      occasion: String(draft.occasion || 'custom').replace(/[^a-z0-9_]/gi, '').toLowerCase().slice(0, 40) || 'custom',
      category: String(draft.category || findCatalogTheme(draft.slug)?.category || 'seasonal').replace(/[^a-z0-9_]/gi, '').toLowerCase().slice(0, 32) || 'seasonal',
      priority: Number.isFinite(Number(draft.priority)) ? Math.max(0, Math.min(100, Math.round(Number(draft.priority)))) : 50,
      timezone: 'Asia/Kolkata',
      date_confirmed: draft.dateConfirmed ?? draft.date_confirmed ?? true,
      recurrence_rule: draft.recurrence ?? draft.recurrence_rule ?? null,
      description: String(draft.description || '').trim().slice(0, 300),
      tokens: tokens.tokens,
      sanitized_css: css.css,
      banner_message: String(draft.bannerMessage || '').trim(),
      hero_image_override: draft.heroImage || null,
      experience_config: experience
    }
  };
}

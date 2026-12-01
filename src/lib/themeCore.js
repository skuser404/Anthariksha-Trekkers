/**
 * Theme Studio core — pure functions only (no React, no network), so they are
 * unit-tested by scripts/test_site.mjs and shared by the admin editor and the
 * public ThemeProvider (src/lib/theme.js).
 *
 *  - THEME_PRESETS: the 11 festival / seasonal identities (10 originals + Pongal).
 *  - themeCssVariables(): turns 4 base tokens into the full set of CSS design
 *    tokens the public site uses (tailwind.config.js reads them), with automatic
 *    contrast protection so a festival palette can never make text unreadable.
 *  - sanitizeThemeCss(): allow-list CSS sanitizer (properties, values, selectors).
 *  - validateThemeUploadFile() / parseThemeJson(): upload validation.
 *  - resolveEffectiveTheme(): picks the ONE theme that applies right now from
 *    the rows the database exposes publicly (active + in-window scheduled).
 */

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
  return THEME_PRESETS.find((p) => p.slug === slug) || null;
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
  return u.length > 0 && u.length <= 600 && /^https:\/\/[^\s"'<>\\()]+$/i.test(u);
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
export function validateScheduleWindow({ slug, startsAt, endsAt, scheduled = [], now = Date.now() }) {
  const errors = [];
  const s = ts(startsAt);
  const e = ts(endsAt);
  if (s == null) errors.push('Schedule Start is required to schedule a theme.');
  if (e == null) errors.push('Expiration End is required to schedule a theme.');
  if (errors.length) return errors;
  if (e <= s) errors.push('Expiration End must be after Schedule Start.');
  if (e <= now) errors.push('Expiration End is in the past.');
  if (e - s > MAX_SCHEDULE_DAYS * 86400000) errors.push(`A scheduled theme can run for at most ${MAX_SCHEDULE_DAYS} days.`);
  for (const r of scheduled) {
    if (!r || r.slug === slug || r.status !== 'scheduled') continue;
    const rs = ts(r.starts_at);
    const re = ts(r.ends_at);
    if (rs == null || re == null) continue;
    if (s < re && rs < e) errors.push(`Overlaps the scheduled theme "${r.name || r.slug}". Change the dates or cancel that schedule first.`);
  }
  return errors;
}

function inWindow(row, now) {
  const s = ts(row.starts_at);
  const e = ts(row.ends_at);
  return (s == null || s <= now) && (e == null || now < e);
}

/**
 * Picks the single theme that applies now. Rows are what the public RLS policy
 * returns (active rows and scheduled rows inside their window). The most recently
 * started one wins: a schedule that began after an activation overrides it, and
 * an activation made during a schedule overrides that schedule.
 * Returns { row, nextChangeAt } — row null means the built-in Forest Standard.
 */
export function resolveEffectiveTheme(rows, now = Date.now()) {
  const candidates = (Array.isArray(rows) ? rows : []).filter((r) => {
    if (!r || !inWindow(r, now)) return false;
    if (!validateThemeTokens(r.tokens).ok) return false;
    if (r.status === 'active' && r.is_active === true) return true;
    return r.status === 'scheduled' && ts(r.starts_at) != null && ts(r.ends_at) != null;
  });
  const effectiveAt = (r) => (r.status === 'scheduled' ? ts(r.starts_at) : ts(r.activated_at) ?? ts(r.updated_at) ?? 0);
  candidates.sort((a, b) => effectiveAt(b) - effectiveAt(a));
  const row = candidates[0] || null;
  const ends = candidates.map((r) => ts(r.ends_at)).filter((v) => v != null && v > now);
  return { row, nextChangeAt: ends.length ? Math.min(...ends) : null };
}

/** Database row (or draft payload) → theme object used by the site. Always re-sanitised. */
export function rowToTheme(row, source = 'live') {
  if (!row) return { ...DEFAULT_THEME, source: 'default', sanitizedCss: '' };
  const tokens = validateThemeTokens(row.tokens);
  const css = sanitizeThemeCss(row.sanitized_css ?? row.sanitizedCss ?? row.css ?? '');
  const hero = row.hero_image_override ?? row.heroImage ?? null;
  const banner = String(row.banner_message ?? row.bannerMessage ?? '').trim();
  return {
    slug: String(row.slug || 'custom'),
    name: String(row.name || 'Theme'),
    occasion: String(row.occasion || 'custom'),
    description: String(row.description || ''),
    tokens: tokens.ok ? tokens.tokens : { ...DEFAULT_THEME.tokens },
    bannerMessage: validateThemeText({ name: 'x', bannerMessage: banner }).length ? '' : banner,
    sanitizedCss: css.valid ? css.css : '',
    heroImage: isSafeThemeImageUrl(hero) ? hero : null,
    endsAt: row.ends_at || null,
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
const THEME_CACHE_FIELDS = ['slug', 'name', 'occasion', 'description', 'tokens', 'sanitized_css', 'hero_image_override',
  'banner_message', 'starts_at', 'ends_at', 'status', 'is_active', 'updated_at', 'activated_at'];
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

/** Returns the cached public rows, or [] when absent, stale (> 7 days), from the future or malformed. */
export function readThemeCache(raw, now = Date.now()) {
  if (!raw || typeof raw !== 'string' || raw.length > 100000) return [];
  try {
    const c = JSON.parse(raw);
    const saved = Number(c?.savedAt);
    if (!c || c.v !== 1 || !Number.isFinite(saved) || saved > now + 60000 || now - saved > THEME_CACHE_MAX_AGE_MS) return [];
    if (!Array.isArray(c.rows) || c.rows.length > THEME_CACHE_MAX_ROWS) return [];
    return c.rows.filter((r) => r && typeof r === 'object' && !Array.isArray(r)).map(pickCacheRow);
  } catch {
    return [];
  }
}

/** Reads a stored admin preview (localStorage value). Returns a theme or null when absent/expired/invalid. */
export function readPreview(raw, now = Date.now()) {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object' || !(Number(p.expiresAt) > now) || !p.theme) return null;
    const t = rowToTheme(p.theme, 'preview');
    return validateThemeTokens(p.theme.tokens).ok ? t : null;
  } catch {
    return null;
  }
}

/** Payload saved as a draft / sent to the activation RPCs. */
export function buildThemePayload(draft, cssText) {
  const css = sanitizeThemeCss(cssText);
  const tokens = validateThemeTokens(draft.tokens);
  const errors = [...validateThemeText(draft), ...(tokens.ok ? [] : tokens.errors), ...(css.valid ? [] : css.warnings)];
  if (draft.heroImage && !isSafeThemeImageUrl(draft.heroImage)) errors.push('Hero image must be an https:// address.');
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    payload: {
      name: String(draft.name).trim(),
      occasion: String(draft.occasion || 'custom').replace(/[^a-z0-9_]/gi, '').toLowerCase().slice(0, 40) || 'custom',
      description: String(draft.description || '').trim().slice(0, 300),
      tokens: tokens.tokens,
      sanitized_css: css.css,
      banner_message: String(draft.bannerMessage || '').trim(),
      hero_image_override: draft.heroImage || null
    }
  };
}

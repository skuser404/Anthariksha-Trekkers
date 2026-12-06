/**
 * Festival scene colours — plain data and colour maths, no React, so the same
 * numbers drive the artwork (layers.jsx), the hero text treatment
 * (FestivalSceneHero.jsx) and the contrast test (scripts/test_festival_scenes.mjs).
 */
import { mix } from './shared.js';

// [top, middle, bottom], night, far ridge colours [back, front]
export const SKIES = {
  alpine_blue: { stops: ['#2F6FA8', '#6FA6D6', '#D6EAF7'], night: false, far: ['#8FB2D2', '#5D88B0'] },
  autumn_amber: { stops: ['#C9783E', '#EBB477', '#FBE3BC'], night: false, far: ['#B97A55', '#8E5B3E'] },
  candle_night: { stops: ['#120B10', '#2B1A1E', '#4A2A26'], night: true, far: ['#3A2428', '#24161A'] },
  clear_ridge: { stops: ['#3F86C2', '#8EC1E6', '#E3F1FA'], night: false, far: ['#7EA3BF', '#55788F'] },
  cloud_dawn: { stops: ['#4E6C99', '#D79F8E', '#FCE2C8'], night: false, far: ['#8E8AA8', '#6A6A8A'] },
  crescent_night: { stops: ['#04201B', '#0C3A31', '#1B5445'], night: true, far: ['#164036', '#0C2B24'] },
  diwali_night: { stops: ['#120926', '#2B1140', '#57213E'], night: true, far: ['#2E1638', '#1C0D24'] },
  earth_green: { stops: ['#3E8CC9', '#9CD0E6', '#E8F5E4'], night: false, far: ['#6FA37A', '#4E8558'] },
  first_dawn: { stops: ['#141C44', '#86426E', '#F0A06E'], night: true, far: ['#4A3A66', '#2E2648'] },
  garba_night: { stops: ['#180A2A', '#3A114C', '#6E1C55'], night: true, far: ['#341646', '#200C2E'] },
  glacier_dawn: { stops: ['#2E5E8C', '#8DB8DC', '#EAF4FB'], night: false, far: ['#A9C4DC', '#7FA2C2'] },
  golden_noon: { stops: ['#E2A23E', '#F4D28A', '#FDF1CF'], night: false, far: ['#C79A5A', '#A77A40'] },
  harvest_dawn: { stops: ['#F3B85C', '#FADDA0', '#FFF4DC'], night: false, far: ['#9BBF7A', '#6F9E57'] },
  holi_day: { stops: ['#5FB6EC', '#B5E1F8', '#FFF5E6'], night: false, far: ['#9BC7A7', '#74A685'] },
  kerala_morning: { stops: ['#5FA8D2', '#BEE0EC', '#F2FAF2'], night: false, far: ['#6FA884', '#4D8A64'] },
  khadi_morning: { stops: ['#C9DAE6', '#EAF0EC', '#FBF7EE'], night: false, far: ['#B5C2B0', '#97A693'] },
  kite_noon: { stops: ['#2F8FD2', '#8FD0F2', '#E6F6FD'], night: false, far: ['#88B3C9', '#5F8FA8'] },
  midnight: { stops: ['#060918', '#10173A', '#212858'], night: true, far: ['#1A2148', '#0F1532'] },
  monsoon_bright: { stops: ['#5E91AE', '#A9CBD6', '#E6F1EE'], night: false, far: ['#5F9479', '#467A5E'] },
  monsoon_grey: { stops: ['#43576A', '#748896', '#B4C2C4'], night: false, far: ['#4E6A5E', '#3A5448'] },
  moon_lake: { stops: ['#0A1730', '#1A3052', '#2C476A'], night: true, far: ['#20344E', '#14243A'] },
  ocean_globe: { stops: ['#2373AE', '#78BEE2', '#E3F4FA'], night: false, far: ['#6E9FBC', '#4A7E9C'] },
  palace_dusk: { stops: ['#25123A', '#6C2E52', '#D27E56'], night: true, far: ['#3E2246', '#2A1630'] },
  pastel_dawn: { stops: ['#A9BEE4', '#EECBD6', '#FFF0E0'], night: false, far: ['#B7B0CC', '#958DB0'] },
  peacock_night: { stops: ['#061A28', '#0C3242', '#125050'], night: true, far: ['#123744', '#0A2530'] },
  pine_dusk: { stops: ['#0C1F2C', '#21435A', '#4B6C7A'], night: true, far: ['#26404E', '#182E3A'] },
  saffron_morning: { stops: ['#EE9B4C', '#F8C985', '#FFF0D6'], night: false, far: ['#B88B6A', '#8F6A50'] },
  spring_morning: { stops: ['#78BCE2', '#C8E8F1', '#F4FBEF'], night: false, far: ['#86B98C', '#62996B'] },
  summer_bright: { stops: ['#2E92DC', '#8ACDF4', '#EAF7FF'], night: false, far: ['#9DB89A', '#78997A'] },
  temple_night: { stops: ['#0D0922', '#211747', '#3B2966'], night: true, far: ['#231C48', '#161033'] },
  tricolour_dawn: { stops: ['#F0A868', '#FADFBE', '#EEF5E8'], night: false, far: ['#9FB39A', '#7C957A'] },
  velvet_night: { stops: ['#14060B', '#31111B', '#4D1B27'], night: true, far: ['#2E1119', '#1E0B11'] },
  winter_night: { stops: ['#06101F', '#0E2241', '#1D3A62'], night: true, far: ['#1F3758', '#142A45'] }
};

export function skyOf(key) {
  return SKIES[key] || SKIES.clear_ridge;
}

const NIGHT_INK = '#0A0F1E';
/** Darkens land colours for night skies so the props and lights stand out. */
export function landTint(color, night, amount = 0.42) {
  return night ? mix(color, NIGHT_INK, amount) : color;
}

export const GROUND_BASE = {
  earth_courtyard: '#C98F57', earth_dark: '#6B4A33', grass: '#6FA84A', grass_dark: '#2F5A33',
  leaf_litter: '#8A6A3A', riverbank: '#8A9A7A', rock_dark: '#3E434C', rock_light: '#9AA0A6', snow_drifts: '#EEF4FA'
};

/** The flat ground colour (also used to fill the strip behind the search panel). */
export function groundFill(kind, skyKey) {
  const { night } = skyOf(skyKey);
  const base = GROUND_BASE[kind] || GROUND_BASE.grass;
  return kind === 'snow_drifts' ? landTint(base, night, 0.28) : landTint(base, night);
}

/** Sky colour at scene height y (0 = top, 700 = bottom). */
export function skyColourAt(skyKey, y) {
  const { stops } = skyOf(skyKey);
  const t = Math.min(1, Math.max(0, y / 700));
  return t <= 0.55 ? mix(stops[0], stops[1], t / 0.55) : mix(stops[1], stops[2], (t - 0.55) / 0.45);
}

// ── Contrast ──────────────────────────────────────────────────────────────────
function channels(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  const n = m ? parseInt(m[1], 16) : 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function luminance(hex) {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Text colour on the hero for each scene tone. */
export const HERO_INK = { dark: '#FFFFFF', light: '#14201B' };
/** Colour of the veil laid behind hero text, per tone. */
export const SCRIM_COLOUR = { dark: '#060B14', light: '#FFFFFF' };
/** Where the compact (phone / tablet) sky gradient ends and the drawn stage starts. */
export const STAGE_TOP_Y = 280;
const TARGET = 4.6; // a little above WCAG AA 4.5:1 for normal-size text

/**
 * Colours the hero text can sit on. Desktop: sky from y 150 to 480 plus the far
 * ridges (and their snow caps). Compact: the sky gradient above the stage.
 */
export function heroBackdropSamples(design, mode = 'wide') {
  const scene = design && design.scene ? design.scene : {};
  const sky = skyOf(scene.sky);
  const out = [];
  if (mode === 'compact') {
    for (let y = 0; y <= STAGE_TOP_Y; y += 20) out.push(skyColourAt(scene.sky, y));
    return out;
  }
  for (let y = 150; y <= 480; y += 15) out.push(skyColourAt(scene.sky, y));
  out.push(landTint(sky.far[0], false), sky.far[1]);
  if (scene.far === 'himalaya_massif' || scene.far === 'snow_peaks') out.push('#F4F8FC');
  if (scene.far === 'misty_hills') out.push(mix(sky.far[0], '#FFFFFF', 0.22));
  return out;
}

/** Smallest veil opacity (0–0.92) that keeps the hero text at ≥ 4.6:1 on every sample. */
export function veilFor(design, mode = 'wide') {
  const tone = design && design.tone === 'light' ? 'light' : 'dark';
  const ink = HERO_INK[tone];
  const veil = SCRIM_COLOUR[tone];
  const samples = heroBackdropSamples(design, mode);
  let alpha = 0;
  for (; alpha <= 0.92; alpha = Math.round((alpha + 0.02) * 100) / 100) {
    const ok = samples.every((bg) => contrastRatio(ink, mix(bg, veil, alpha)) >= TARGET);
    if (ok) break;
  }
  alpha = Math.min(alpha, 0.92);
  const worst = samples.reduce((min, bg) => Math.min(min, contrastRatio(ink, mix(bg, veil, alpha))), Infinity);
  return { tone, ink, veil, alpha, minContrast: Math.round(worst * 100) / 100 };
}

// A light extra veil behind wide-screen text even when contrast does not need
// it, so the headline reads as one block against busy artwork.
const BASE_VEIL = { dark: 0.3, light: 0.16 };

const rgba = (hex, a) => {
  const [r, g, b] = channels(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
};

/**
 * Everything the hero needs to dress its text for one design:
 *   ink        — body text colour
 *   accent     — headline accent colour (≥ 3.6:1 on every backdrop sample;
 *                the accent line is large text, so WCAG needs 3:1)
 *   wideVeil / compactVeil — veil colour as rgba() strings
 *   skyTop / skyJoin — the compact sky gradient (joins the drawn stage)
 *   ground     — fill for the strip behind the overlapping search panel
 */
export function heroTreatment(design, palette) {
  const pal = palette || (design && design.palette) || {};
  const wide = veilFor(design, 'wide');
  const compact = veilFor(design, 'compact');
  const tone = wide.tone;
  const wideAlpha = Math.max(wide.alpha, BASE_VEIL[tone]);
  const backdrops = [
    ...heroBackdropSamples(design, 'wide').map((bg) => mix(bg, wide.veil, wideAlpha)),
    ...heroBackdropSamples(design, 'compact').map((bg) => mix(bg, compact.veil, compact.alpha))
  ];
  const start = tone === 'dark' ? (pal.highlight || '#F5C542') : (pal.cta || '#C2410C');
  const toward = tone === 'dark' ? '#FFFFFF' : HERO_INK.light;
  let accent = toward;
  for (let step = 0; step <= 20; step += 1) {
    const candidate = mix(start, toward, step / 20);
    if (backdrops.every((bg) => contrastRatio(candidate, bg) >= 3.6)) { accent = candidate; break; }
  }
  const scene = design && design.scene ? design.scene : {};
  return {
    tone,
    ink: wide.ink,
    accent,
    wideVeil: rgba(wide.veil, wideAlpha),
    wideVeilAlpha: wideAlpha,
    compactVeil: rgba(compact.veil, compact.alpha),
    compactVeilAlpha: compact.alpha,
    skyTop: skyColourAt(scene.sky, 0),
    skyJoin: skyColourAt(scene.sky, STAGE_TOP_Y),
    ground: groundFill(scene.ground, scene.sky)
  };
}

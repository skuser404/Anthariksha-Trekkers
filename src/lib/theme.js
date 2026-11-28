/**
 * Theme Studio Runtime & Sanitizer (`src/lib/theme.js`).
 *
 * - Provides 10 festival, seasonal, and occasion presets without modifying code deployments.
 * - Strictly sanitizes uploaded/edited CSS (`sanitizeThemeCss`) to block `<script>`,
 *   `javascript:`, `expression()`, `@import`, `behavior:`, and unsafe HTML.
 * - Applies active CSS custom properties + subtle optional occasion banner on the public site.
 */
import { createContext, createElement, useContext, useEffect, useState } from 'react';
import { supabase, supabaseEnabled } from './supabase.js';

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

const UNSAFE_CSS_PATTERNS = [
  /<script/i,
  /javascript\s*:/i,
  /expression\s*\(/i,
  /behavior\s*:/i,
  /@import/i,
  /-moz-binding/i,
  /vbscript\s*:/i
];

export function sanitizeThemeCss(rawCss = '') {
  const clean = String(rawCss || '').trim();
  if (!clean) return { valid: true, css: '', warnings: [] };
  const warnings = [];
  for (const rx of UNSAFE_CSS_PATTERNS) {
    if (rx.test(clean)) {
      warnings.push(`Blocked unsafe directive matching ${rx.source}`);
    }
  }
  if (warnings.length) {
    return { valid: false, css: '', warnings };
  }
  return { valid: true, css: clean.slice(0, 8000), warnings: [] };
}

export function validateThemeUploadFile(file) {
  if (!file) return { ok: false, error: 'No file selected.' };
  // SVG is deliberately NOT allowed: an SVG served from the storage origin can
  // execute script when opened directly. Raster images are verified by magic
  // bytes in platformClient.storage.uploadImage before upload.
  const ALLOWED_TYPES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/json',
    'text/css',
    'font/woff2'
  ]);
  const ext = String(file.name || '').split('.').pop()?.toLowerCase() || '';
  if (['js', 'mjs', 'cjs', 'html', 'htm', 'xhtml', 'xml', 'svg', 'svgz', 'php', 'exe', 'bat', 'sh'].includes(ext)) {
    return { ok: false, error: `.${ext} files are blocked in Theme Studio (scripts, markup and SVG can execute code).` };
  }
  if (!ALLOWED_TYPES.has(file.type) && !['json', 'css', 'webp', 'png', 'jpg', 'jpeg', 'woff2'].includes(ext)) {
    return { ok: false, error: 'Unsupported theme asset format. Use WebP/PNG/JPEG, JSON tokens, CSS variables, or WOFF2 fonts.' };
  }
  if (file.size > 5 * 1024 * 1024) {
    return { ok: false, error: 'Uploaded theme asset exceeds the 5 MB safety limit.' };
  }
  return { ok: true };
}

const ThemeContext = createContext({ activeTheme: THEME_PRESETS[0], previewTheme: null, setPreviewTheme: () => {} });

export function ThemeProvider({ children }) {
  const [activeTheme, setActiveTheme] = useState(THEME_PRESETS[0]);
  const [previewTheme, setPreviewTheme] = useState(null);

  useEffect(() => {
    if (!supabaseEnabled || !supabase) return;
    let cancelled = false;
    supabase
      .from('site_themes')
      .select('*')
      .eq('is_active', true)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const now = Date.now();
        if (data.starts_at && new Date(data.starts_at).getTime() > now) return;
        if (data.ends_at && new Date(data.ends_at).getTime() < now) return;
        setActiveTheme({
          slug: data.slug,
          name: data.name,
          occasion: data.occasion,
          tokens: data.tokens || THEME_PRESETS[0].tokens,
          bannerMessage: data.banner_message || '',
          sanitizedCss: data.sanitized_css || ''
        });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const current = previewTheme || activeTheme;

  useEffect(() => {
    const root = document.documentElement;
    const t = current?.tokens || {};
    if (t.primary) {
      root.style.setProperty('--anth-theme-primary', t.primary);
      root.style.setProperty('--anth-forest-900', t.primary);
    }
    if (t.accent) {
      root.style.setProperty('--anth-theme-accent', t.accent);
      root.style.setProperty('--anth-mountain-600', t.accent);
    }
    if (t.surface) {
      root.style.setProperty('--anth-theme-surface', t.surface);
      root.style.setProperty('--anth-mist-50', t.surface);
    }
    if (t.sand) {
      root.style.setProperty('--anth-theme-sand', t.sand);
      root.style.setProperty('--anth-sand-100', t.sand);
    }

    let styleTag = document.getElementById('anth-theme-custom-css');
    if (current?.sanitizedCss) {
      const check = sanitizeThemeCss(current.sanitizedCss);
      if (check.valid && check.css) {
        if (!styleTag) {
          styleTag = document.createElement('style');
          styleTag.id = 'anth-theme-custom-css';
          document.head.appendChild(styleTag);
        }
        styleTag.textContent = check.css;
      }
    } else if (styleTag) {
      styleTag.remove();
    }
  }, [current]);

  return createElement(ThemeContext.Provider, { value: { activeTheme, previewTheme, setPreviewTheme } }, children);
}

export function useSiteTheme() {
  return useContext(ThemeContext);
}

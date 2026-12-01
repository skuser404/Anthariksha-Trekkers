/**
 * Theme Studio runtime for the PUBLIC site (`src/lib/theme.js`).
 *
 * - Loads the publicly visible `site_themes` rows (RLS exposes only the active
 *   theme and scheduled themes inside their window) and resolves the ONE theme
 *   that applies now (themeCore.resolveEffectiveTheme). Re-checks when the
 *   current theme expires, every 5 minutes, and when the tab becomes visible,
 *   so schedules start and expire on their own.
 * - Applies the full set of CSS design tokens (themeCore.themeCssVariables) to
 *   <html>, which tailwind.config.js and index.css read everywhere on the site.
 * - Admin "Live Session Preview": the Theme Studio writes a preview into this
 *   browser's localStorage; only that browser shows it, with a visible bar and
 *   an Exit button. Nothing is published.
 * - Optional CSS is re-sanitised before it is applied and injected only as text
 *   into a <style> element (never as HTML).
 * - No flash for returning visitors: the public rows are cached in localStorage
 *   (`anth-theme-cache`, public data only) and applied before the first render.
 */
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, supabaseEnabled } from './supabase.js';
import {
  BASE_VARIABLES,
  DERIVED_VARIABLES,
  DEFAULT_THEME,
  PREVIEW_STORAGE_KEY,
  THEME_CACHE_KEY,
  readPreview,
  readThemeCache,
  resolveEffectiveTheme,
  rowToTheme,
  sanitizeThemeCss,
  serializeThemeCache,
  themeCssVariables
} from './themeCore.js';

export {
  THEME_PRESETS,
  sanitizeThemeCss,
  validateThemeUploadFile,
  PREVIEW_STORAGE_KEY,
  PREVIEW_TTL_MS
} from './themeCore.js';

const PUBLIC_COLUMNS = 'slug, name, occasion, description, tokens, sanitized_css, hero_image_override, banner_message, starts_at, ends_at, status, is_active, updated_at';
const RECHECK_MS = 5 * 60 * 1000;
const MAX_TIMER_MS = 2 ** 31 - 1;

const DEFAULT_RUNTIME = rowToTheme(null);

const ThemeContext = createContext({
  activeTheme: DEFAULT_RUNTIME,
  previewTheme: null,
  currentTheme: DEFAULT_RUNTIME,
  setPreviewTheme: () => {},
  exitPreview: () => {}
});

function readStoredPreview() {
  try {
    return readPreview(window.localStorage.getItem(PREVIEW_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Writes or clears the admin preview for this browser. */
export function storeThemePreview(theme, ttlMs) {
  try {
    if (!theme) window.localStorage.removeItem(PREVIEW_STORAGE_KEY);
    else window.localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify({ theme, expiresAt: Date.now() + ttlMs }));
    return true;
  } catch {
    return false;
  }
}

function readCachedRows() {
  try {
    return readThemeCache(window.localStorage.getItem(THEME_CACHE_KEY));
  } catch {
    return [];
  }
}

function writeCachedRows(rows) {
  try {
    window.localStorage.setItem(THEME_CACHE_KEY, serializeThemeCache(rows));
  } catch {
    /* storage unavailable (private mode, quota) — the site still themes after the fetch */
  }
}

function themeFor(rows, previewTheme) {
  const { row } = resolveEffectiveTheme(rows, Date.now());
  return previewTheme || rowToTheme(row, row?.status === 'scheduled' ? 'scheduled' : 'live');
}

/**
 * Called from src/main.jsx before the first render (a module script, so no
 * inline script and no CSP change). A returning visitor gets the last known
 * public theme — re-validated and re-checked against its schedule window —
 * before anything is painted. First-time visitors keep the default until the
 * live rows arrive.
 */
export function bootstrapThemeFromCache() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    applyThemeToDocument(themeFor(readCachedRows(), readStoredPreview()));
  } catch {
    /* never block the page; the provider applies the theme after loading */
  }
}

async function fetchPublicThemeRows() {
  // activated_at exists after staging step 20; fall back to the older column set before that.
  let res = await supabase.from('site_themes').select(`${PUBLIC_COLUMNS}, activated_at`).limit(20);
  if (res.error) res = await supabase.from('site_themes').select(PUBLIC_COLUMNS).limit(20);
  if (res.error) throw res.error;
  return res.data || [];
}

export function applyThemeToDocument(theme, root = document.documentElement) {
  const { vars } = themeCssVariables(theme || DEFAULT_THEME);
  for (const name of [...BASE_VARIABLES, ...DERIVED_VARIABLES]) {
    if (vars[name]) root.style.setProperty(name, vars[name]);
    else root.style.removeProperty(name);
  }
  root.dataset.anthTheme = theme?.slug || DEFAULT_THEME.slug;

  let styleTag = document.getElementById('anth-theme-custom-css');
  const check = sanitizeThemeCss(theme?.sanitizedCss || '');
  if (check.valid && check.css) {
    if (!styleTag) {
      styleTag = document.createElement('style');
      styleTag.id = 'anth-theme-custom-css';
      document.head.appendChild(styleTag);
    }
    styleTag.textContent = check.css;
  } else if (styleTag) {
    styleTag.remove();
  }
}

export function ThemeProvider({ children }) {
  // Start from the cached public rows so the first render matches the theme
  // bootstrapThemeFromCache() already painted (no flip back to the default).
  const [rows, setRows] = useState(() => (typeof window === 'undefined' ? [] : readCachedRows()));
  const [clock, setClock] = useState(() => Date.now());
  const [previewTheme, setPreviewState] = useState(() => (typeof window === 'undefined' ? null : readStoredPreview()));

  // Load public theme rows; refresh periodically and when the tab is shown again.
  useEffect(() => {
    if (!supabaseEnabled || !supabase) return undefined;
    let cancelled = false;
    const load = () => {
      fetchPublicThemeRows()
        .then((data) => {
          writeCachedRows(data);
          if (!cancelled) { setRows(data); setClock(Date.now()); }
        })
        .catch(() => { /* keep the last known theme (or the default) */ });
    };
    load();
    const interval = window.setInterval(load, RECHECK_MS);
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const resolved = useMemo(() => resolveEffectiveTheme(rows, clock), [rows, clock]);

  // Re-resolve exactly when the current theme expires (schedule end / expiry).
  useEffect(() => {
    if (!resolved.nextChangeAt) return undefined;
    const delay = Math.min(MAX_TIMER_MS, Math.max(1000, resolved.nextChangeAt - Date.now() + 500));
    const t = window.setTimeout(() => setClock(Date.now()), delay);
    return () => window.clearTimeout(t);
  }, [resolved.nextChangeAt]);

  // Follow preview changes made in the Theme Studio tab of this browser.
  useEffect(() => {
    const onStorage = (e) => { if (e.key === PREVIEW_STORAGE_KEY || e.key === null) setPreviewState(readStoredPreview()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const activeTheme = useMemo(() => rowToTheme(resolved.row, resolved.row?.status === 'scheduled' ? 'scheduled' : 'live'), [resolved.row]);
  const currentTheme = previewTheme || activeTheme;

  useEffect(() => { applyThemeToDocument(currentTheme); }, [currentTheme]);

  const setPreviewTheme = useCallback((theme) => setPreviewState(theme ? rowToTheme(theme, 'preview') : null), []);
  const exitPreview = useCallback(() => {
    storeThemePreview(null);
    setPreviewState(null);
  }, []);

  const value = useMemo(
    () => ({ activeTheme, previewTheme, currentTheme, setPreviewTheme, exitPreview }),
    [activeTheme, previewTheme, currentTheme, setPreviewTheme, exitPreview]
  );

  return createElement(
    ThemeContext.Provider,
    { value },
    children,
    previewTheme ? createElement(PreviewBar, { theme: previewTheme, onExit: exitPreview }) : null
  );
}

function PreviewBar({ theme, onExit }) {
  return createElement(
    'div',
    {
      role: 'status',
      'data-testid': 'theme-preview-bar',
      className: 'fixed top-2 left-1/2 -translate-x-1/2 z-[120] max-w-[calc(100vw-24px)] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full bg-charcoal text-white text-[13px] px-4 py-2 shadow-lift'
    },
    createElement('span', null, 'Previewing theme: ', createElement('strong', null, theme.name)),
    createElement('span', { className: 'text-white/70' }, 'Only this browser sees it — nothing is published.'),
    createElement(
      'button',
      { type: 'button', onClick: onExit, className: 'underline underline-offset-4 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-white rounded' },
      'Exit preview'
    )
  );
}

export function useSiteTheme() {
  return useContext(ThemeContext);
}

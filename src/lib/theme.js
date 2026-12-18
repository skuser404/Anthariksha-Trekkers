/**
 * Theme runtime for the PUBLIC site (`src/lib/theme.js`).
 *
 * Which theme is live is decided by the database (staging step 41,
 * public.get_site_theme_state()): server clock, Asia/Kolkata festival
 * calendar, admin priorities, time-boxed manual overrides and pauses. The
 * browser only applies that decision:
 * - First paint: the last server answer cached in `anth-theme-cache` (public
 *   data only), re-evaluated with the server-clock offset. A first visit uses
 *   the built-in festival calendar until the answer arrives (provisional).
 * - The answer is requested as soon as the page starts, again at the next
 *   change the server announced (a festival starting or ending), every
 *   5 minutes and when the tab becomes visible.
 * - Databases without step 41 (function missing) keep the previous path: the
 *   publicly visible `site_themes` rows (RLS exposes only the active theme and
 *   scheduled themes inside their window) resolved by
 *   themeCore.resolveEffectiveTheme.
 * - Content comes from the published theme row, else the catalogue design,
 *   else Forest Standard.
 * - Applies the full set of CSS design tokens (themeCore.themeCssVariables)
 *   and the festival data attributes to <html>, which tailwind.config.js and
 *   index.css read everywhere on the site.
 * - Admin "Live Session Preview": the Theme Studio writes a preview into this
 *   browser's localStorage; only that browser shows it, with a visible bar and
 *   an Exit button. Slot "b" and windows opened with ?anth_preview=a|b|live
 *   allow side-by-side comparisons. Nothing is published.
 * - Optional CSS is re-sanitised before it is applied and injected only as text
 *   into a <style> element (never as HTML).
 */
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, supabaseEnabled } from './supabase.js';
import {
  BASE_VARIABLES,
  DERIVED_VARIABLES,
  DEFAULT_THEME,
  FESTIVAL_VARIABLES,
  PREVIEW_SLOT_KEYS,
  PREVIEW_SLOT_PARAM,
  PREVIEW_SLOTS,
  PREVIEW_STORAGE_KEY,
  PREVIEW_TTL_MS,
  THEME_CACHE_KEY,
  decideSiteTheme,
  festivalDesignById,
  findCatalogTheme,
  readPreview,
  readThemeCache,
  readThemeStateCache,
  resolveEffectiveTheme,
  rowToTheme,
  sanitizeThemeCss,
  serializeThemeCache,
  serializeThemeStateCache,
  serverThemeSnapshot,
  themeCacheKind,
  themeCssVariables,
  themeForDecision
} from './themeCore.js';

export {
  THEME_PRESETS,
  FESTIVAL_THEME_LIBRARY,
  THEME_CATEGORIES,
  LAYOUT_ARCHETYPES,
  allAvailableThemes,
  sanitizeThemeCss,
  validateThemeUploadFile,
  PREVIEW_STORAGE_KEY,
  PREVIEW_TTL_MS,
  PREVIEW_SLOT_KEYS,
  PREVIEW_SLOT_PARAM
} from './themeCore.js';

const PUBLIC_COLUMNS = 'slug, name, occasion, description, tokens, sanitized_css, hero_image_override, banner_message, starts_at, ends_at, status, is_active, updated_at';
const PUBLIC_COLUMNS_V2 = `${PUBLIC_COLUMNS}, activated_at, category, priority, experience_config, recurrence_rule, date_confirmed, timezone`;
const STATE_RPC = 'get_site_theme_state';
const RECHECK_MS = 5 * 60 * 1000;
const MAX_TIMER_MS = 24 * 60 * 60 * 1000;
const VISIBLE_MIN_GAP_MS = 30 * 1000;
const SHARED_REQUEST_MS = 3000;
const PREVIEW_SLOT_SESSION_KEY = 'anth-admin-preview-slot';
/** Dispatch on window to make the provider ask the server again (e.g. after a Theme Studio change). */
export const THEME_REFRESH_EVENT = 'anth:theme-refresh';
// Same message for the other tabs of this browser (BroadcastChannel: nothing is stored).
const REFRESH_CHANNEL = 'anth-theme-refresh';

const DEFAULT_RUNTIME = rowToTheme(null);

const ThemeContext = createContext({
  activeTheme: DEFAULT_RUNTIME,
  previewTheme: null,
  currentTheme: DEFAULT_RUNTIME,
  decision: null,
  schedulerAvailable: false,
  setPreviewTheme: () => {},
  exitPreview: () => {}
});

// ── Admin preview (this browser only) ───────────────────────────────────────
/** Preview slot of this tab: ?anth_preview=a|b|live, remembered for the tab; "a" otherwise. */
function previewSlot() {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get(PREVIEW_SLOT_PARAM);
    if (fromUrl && PREVIEW_SLOTS.includes(fromUrl)) {
      window.sessionStorage.setItem(PREVIEW_SLOT_SESSION_KEY, fromUrl);
      return fromUrl;
    }
    const saved = window.sessionStorage.getItem(PREVIEW_SLOT_SESSION_KEY);
    return saved && PREVIEW_SLOTS.includes(saved) ? saved : 'a';
  } catch {
    return 'a';
  }
}

function readStoredPreview() {
  try {
    const host = window.location?.hostname || '';
    if (host === '127.0.0.1' || host === 'localhost') {
      const slug = new URLSearchParams(window.location.search).get('preview_preset');
      if (slug === 'clear') {
        storeThemePreview(null);
      } else if (slug) {
        const catalogPreset = findCatalogTheme(slug);
        if (catalogPreset) {
          storeThemePreview(catalogPreset, PREVIEW_TTL_MS, { slot: 'a', label: 'Local preview preset' });
          return rowToTheme(catalogPreset, 'preview');
        }
      }
    }
    const slot = previewSlot();
    if (slot === 'live') return null;
    return readPreview(window.localStorage.getItem(PREVIEW_SLOT_KEYS[slot]));
  } catch {
    return null;
  }
}

function anyStoredPreview() {
  try {
    return Object.values(PREVIEW_SLOT_KEYS).some((k) => readPreview(window.localStorage.getItem(k)) != null);
  } catch {
    return false;
  }
}

/**
 * Writes or clears the admin preview for this browser.
 * storeThemePreview(theme, ttlMs)                      → slot "a"
 * storeThemePreview(theme, ttlMs, { slot: 'b', label }) → slot "b" with a caption
 * storeThemePreview(null)                              → clears every slot
 */
export function storeThemePreview(theme, ttlMs, options = {}) {
  const slot = options && PREVIEW_SLOT_KEYS[options.slot] ? options.slot : null;
  try {
    if (!theme) {
      for (const key of slot ? [PREVIEW_SLOT_KEYS[slot]] : Object.values(PREVIEW_SLOT_KEYS)) window.localStorage.removeItem(key);
    } else {
      const label = options && typeof options.label === 'string' ? options.label.slice(0, 120) : undefined;
      window.localStorage.setItem(PREVIEW_SLOT_KEYS[slot || 'a'], JSON.stringify({ theme, expiresAt: Date.now() + ttlMs, ...(label ? { label } : {}) }));
    }
    return true;
  } catch {
    return false;
  }
}

// ── Public cache (`anth-theme-cache`) ───────────────────────────────────────
function readCacheRaw() {
  try {
    return window.localStorage.getItem(THEME_CACHE_KEY);
  } catch {
    return null;
  }
}

function readCachedRows() {
  return readThemeCache(readCacheRaw());
}

function readCachedSnapshot() {
  return readThemeStateCache(readCacheRaw());
}

/** True when the last visit found a database without step 41 (cache format v1). */
function readCachedLegacy() {
  return themeCacheKind(readCacheRaw()) === 'rows';
}

function writeCachedRows(rows) {
  try {
    window.localStorage.setItem(THEME_CACHE_KEY, serializeThemeCache(rows));
  } catch {
    /* storage unavailable (private mode, quota) — the site still themes after the fetch */
  }
}

function writeCachedState(json, receivedAt) {
  try {
    window.localStorage.setItem(THEME_CACHE_KEY, serializeThemeStateCache(json, receivedAt));
  } catch {
    /* storage unavailable — the server answer still applies for this visit */
  }
}

// ── Deciding the theme ──────────────────────────────────────────────────────
/**
 * The theme to show and when to look again.
 * legacy → database without step 41: public rows, resolved as before.
 * otherwise → the server decision (or the built-in calendar until it arrives).
 */
function computeLive({ legacy, rows, snapshot, clock }) {
  if (legacy) {
    const resolved = resolveEffectiveTheme(rows, clock);
    return {
      theme: rowToTheme(resolved.row, resolved.row?.status === 'scheduled' ? 'scheduled' : 'live'),
      decision: null,
      nextChangeAt: resolved.nextChangeAt
    };
  }
  const offset = snapshot?.offsetMs || 0;
  const decision = decideSiteTheme(snapshot, clock + offset);
  return {
    theme: themeForDecision(decision),
    decision,
    // back to this device's clock for the timer
    nextChangeAt: decision.nextChangeAt == null ? null : decision.nextChangeAt - offset
  };
}

/**
 * Called from src/main.jsx before the first render (a module script, so no
 * inline script and no CSP change). A returning visitor gets the last known
 * public decision — re-checked against the server-corrected clock — before
 * anything is painted; a first-time visitor gets the built-in festival
 * calendar. The server request starts here, before React mounts.
 */
export function bootstrapThemeFromCache() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  try {
    const live = computeLive({ legacy: readCachedLegacy(), rows: readCachedRows(), snapshot: readCachedSnapshot(), clock: Date.now() });
    applyThemeToDocument(readStoredPreview() || live.theme);
  } catch {
    /* never block the page; the provider applies the theme after loading */
  }
  try {
    if (supabaseEnabled && supabase) requestThemeState().catch(() => {});
  } catch {
    /* the provider retries */
  }
}

let supportsV2Columns = true;

async function fetchPublicThemeRows() {
  // Prefer Step 37 seasonal experience columns; gracefully fall back to Step 20 or base columns
  // and remember if the schema isn't migrated yet to avoid repeating 400s on background refreshes.
  let res = supportsV2Columns
    ? await supabase.from('site_themes').select(PUBLIC_COLUMNS_V2).limit(48)
    : { error: true };
  if (res.error) {
    if (supportsV2Columns) supportsV2Columns = false;
    res = await supabase.from('site_themes').select(`${PUBLIC_COLUMNS}, activated_at`).limit(20);
  }
  if (res.error) res = await supabase.from('site_themes').select(PUBLIC_COLUMNS).limit(20);
  if (res.error) throw res.error;
  return res.data || [];
}

let stateFunctionMissing = false;
let sharedRequest = null;
let sharedRequestAt = 0;

function isMissingFunction(error, status) {
  const code = String(error?.code || '');
  return code === 'PGRST202' || code === '42883' || Number(status) === 404;
}

/**
 * Asks the database for the live decision. Resolves { kind: 'server', ... }
 * or { kind: 'legacy' } when step 41 is not installed; rejects on network or
 * shape errors (the caller keeps the last known theme). The bootstrap and the
 * provider's first load share one request.
 */
function requestThemeState(fresh = false) {
  if (stateFunctionMissing) return Promise.resolve({ kind: 'legacy' });
  // A refresh after a Theme Studio change never reuses an answer from before it.
  if (!fresh && sharedRequest && Date.now() - sharedRequestAt < SHARED_REQUEST_MS) return sharedRequest;
  sharedRequestAt = Date.now();
  sharedRequest = (async () => {
    const res = await supabase.rpc(STATE_RPC);
    const receivedAt = Date.now();
    if (res.error) {
      if (isMissingFunction(res.error, res.status)) {
        stateFunctionMissing = true;
        return { kind: 'legacy' };
      }
      throw res.error;
    }
    const snapshot = serverThemeSnapshot(res.data, receivedAt);
    if (!snapshot) throw new Error('Unexpected theme state from the server.');
    return { kind: 'server', raw: res.data, receivedAt, snapshot };
  })();
  return sharedRequest;
}

export function applyThemeToDocument(theme, root = document.documentElement) {
  const effective = theme || DEFAULT_THEME;
  const { vars } = themeCssVariables(effective);
  // Every variable is set or removed, so nothing from the previous theme lingers.
  for (const name of [...BASE_VARIABLES, ...DERIVED_VARIABLES, ...FESTIVAL_VARIABLES]) {
    if (vars[name]) root.style.setProperty(name, vars[name]);
    else root.style.removeProperty(name);
  }
  const exp = effective.experience || {};
  root.dataset.anthTheme = effective.slug || DEFAULT_THEME.slug;
  root.dataset.experienceLayout = exp.layoutArchetype || 'editorial_left';
  root.dataset.headerVariant = exp.headerVariant || 'standard';
  root.dataset.footerVariant = exp.footerVariant || 'standard';
  root.dataset.cardVariant = exp.cardVariant || 'classic';
  root.dataset.btnVariant = exp.buttonVariant || 'pill';
  root.dataset.typographyVariant = exp.typographyVariant || 'editorial';
  root.dataset.motif = exp.motif || 'none';
  root.dataset.animation = exp.animationEffect || 'none';
  // Festival chrome (header, hero scene, buttons, state band, footer art).
  const design = exp.festivalDesign && effective.slug !== DEFAULT_THEME.slug ? festivalDesignById(exp.festivalDesign) : null;
  root.dataset.festivalDesign = design ? exp.festivalDesign : 'none';
  root.dataset.festivalTone = design ? design.tone || 'light' : 'none';
  root.dataset.heroScene = design ? exp.heroScene || 'off' : 'off';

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
  // Start from the cache so the first render matches the theme
  // bootstrapThemeFromCache() already painted (no flip back to the default).
  const [rows, setRows] = useState(() => (typeof window === 'undefined' ? [] : readCachedRows()));
  const [snapshot, setSnapshot] = useState(() => (typeof window === 'undefined' ? null : readCachedSnapshot()));
  const [legacy, setLegacy] = useState(() => (typeof window === 'undefined' ? false : readCachedLegacy()));
  const [clock, setClock] = useState(() => Date.now());
  const [previewTheme, setPreviewState] = useState(() => (typeof window === 'undefined' ? null : readStoredPreview()));
  const [comparisonWindow] = useState(() => (typeof window === 'undefined' ? false : previewSlot() === 'live' && anyStoredPreview()));
  const loadRef = useRef(() => {});

  // Ask the server; refresh periodically, when the tab is shown again and on request.
  useEffect(() => {
    if (!supabaseEnabled || !supabase) return undefined;
    let cancelled = false;
    let lastLoad = 0;
    const loadLegacyRows = () => fetchPublicThemeRows()
      .then((data) => {
        writeCachedRows(data);
        if (!cancelled) { setRows(data); setSnapshot(null); setLegacy(true); setClock(Date.now()); }
      });
    const load = (fresh) => {
      lastLoad = Date.now();
      requestThemeState(fresh === true)
        .then((res) => {
          if (res.kind === 'legacy') return loadLegacyRows();
          writeCachedState(res.raw, res.receivedAt);
          if (!cancelled) { setSnapshot(res.snapshot); setLegacy(false); setClock(Date.now()); }
          return undefined;
        })
        .catch(() => { /* keep the last known theme (or the default) */ });
    };
    loadRef.current = load;
    load();
    const interval = window.setInterval(load, RECHECK_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastLoad > VISIBLE_MIN_GAP_MS) {
        setClock(Date.now());
        load();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    const refresh = () => load(true);
    window.addEventListener(THEME_REFRESH_EVENT, refresh);
    let channel = null;
    try {
      if (typeof BroadcastChannel === 'function') {
        channel = new BroadcastChannel(REFRESH_CHANNEL);
        channel.onmessage = refresh;
      }
    } catch {
      channel = null;
    }
    return () => {
      cancelled = true;
      loadRef.current = () => {};
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(THEME_REFRESH_EVENT, refresh);
      if (channel) channel.close();
    };
  }, []);

  const live = useMemo(() => computeLive({ legacy, rows, snapshot, clock }), [legacy, rows, snapshot, clock]);

  // Switch exactly at the next boundary (festival start/end, override expiry),
  // then confirm with the server. Long waits are re-armed at least daily.
  useEffect(() => {
    if (live.nextChangeAt == null) return undefined;
    const delay = Math.min(MAX_TIMER_MS, Math.max(1000, live.nextChangeAt - Date.now() + 1500));
    const t = window.setTimeout(() => {
      setClock(Date.now());
      loadRef.current();
    }, delay);
    return () => window.clearTimeout(t);
  }, [live.nextChangeAt]);

  // Follow preview changes made in the Theme Studio tab of this browser.
  useEffect(() => {
    const keys = Object.values(PREVIEW_SLOT_KEYS);
    const onStorage = (e) => { if (e.key === null || keys.includes(e.key)) setPreviewState(readStoredPreview()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const activeTheme = live.theme;
  const currentTheme = previewTheme || activeTheme;

  useEffect(() => { applyThemeToDocument(currentTheme); }, [currentTheme]);

  const setPreviewTheme = useCallback((theme) => setPreviewState(theme ? rowToTheme(theme, 'preview') : null), []);
  const exitPreview = useCallback(() => {
    storeThemePreview(null);
    setPreviewState(null);
  }, []);

  const decision = live.decision;
  const value = useMemo(
    () => ({ activeTheme, previewTheme, currentTheme, decision, schedulerAvailable: !legacy && snapshot != null, setPreviewTheme, exitPreview }),
    [activeTheme, previewTheme, currentTheme, decision, legacy, snapshot, setPreviewTheme, exitPreview]
  );

  let bar = null;
  if (previewTheme) bar = createElement(PreviewBar, { theme: previewTheme, onExit: exitPreview });
  else if (comparisonWindow) bar = createElement(ComparisonBar, { theme: activeTheme });

  return createElement(ThemeContext.Provider, { value }, children, bar);
}

const BAR_CLASS = 'fixed bottom-[144px] md:bottom-4 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-max sm:max-w-[calc(100vw-32px)] z-[35] flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-2xl sm:rounded-full bg-charcoal/95 backdrop-blur-md border border-white/15 text-white text-[12px] sm:text-[13px] px-3.5 py-2 shadow-lift';

function PreviewBar({ theme, onExit }) {
  return createElement(
    'div',
    { role: 'status', 'data-testid': 'theme-preview-bar', className: BAR_CLASS },
    createElement('span', null, 'Previewing theme: ', createElement('strong', null, theme.name)),
    theme.previewLabel ? createElement('span', { className: 'text-white/80' }, theme.previewLabel) : null,
    createElement('span', { className: 'text-white/70' }, 'Only this browser sees it — nothing is published.'),
    createElement(
      'button',
      { type: 'button', onClick: onExit, className: 'underline underline-offset-4 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-white rounded' },
      'Exit preview'
    )
  );
}

/** Shown only in a comparison window opened by the Theme Studio (staff browser). */
function ComparisonBar({ theme }) {
  return createElement(
    'div',
    { role: 'status', 'data-testid': 'theme-comparison-bar', className: BAR_CLASS },
    createElement('span', null, 'Comparison window — live public theme: ', createElement('strong', null, theme.name))
  );
}

export function useSiteTheme() {
  return useContext(ThemeContext);
}

/**
 * Synchronizes the local cached theme state (`anth-theme-cache`) immediately
 * after a Theme Studio query or live mutation so browser refreshes in the same
 * session never flicker back to an older cached theme before the RPC returns.
 */
export function syncThemeStateCache(json, receivedAt = Date.now()) {
  if (!json) return false;
  const snap = serverThemeSnapshot(json, receivedAt);
  if (!snap) return false;
  writeCachedState(json, receivedAt);
  return true;
}

/**
 * Ask the provider to fetch the live decision again (e.g. after a Theme Studio
 * change): in this tab and in the other open tabs of this browser. Visitors'
 * browsers pick the change up on their own (5-minute re-check, tab focus).
 */
export function requestThemeRefresh() {
  stateFunctionMissing = false;
  sharedRequest = null;
  sharedRequestAt = 0;
  try {
    window.dispatchEvent(new Event(THEME_REFRESH_EVENT));
  } catch {
    /* not in a browser */
  }
  try {
    if (typeof BroadcastChannel === 'function') {
      const channel = new BroadcastChannel(REFRESH_CHANNEL);
      channel.postMessage('refresh');
      channel.close();
    }
  } catch {
    /* BroadcastChannel unavailable: other tabs re-check within 5 minutes */
  }
}

/**
 * Seasonal Experience Studio — full-website festival, seasonal, and campaign
 * experience engine for Anthariksha Trekkers.
 *
 *  Save Draft            → public.site_theme_drafts (admin-only). The public site is untouched.
 *  Publish Draft         → step-up + admin_publish_site_theme(): the draft becomes the content
 *                          shown whenever this theme is live. Does not make it live.
 *  Live Session Preview  → this browser only (localStorage, 2 h), opens chosen route
 *                          with an "Exit preview" bar. Nothing is published. Device-sized
 *                          windows, A/B and "compare with live" windows use the preview
 *                          slots (?anth_preview=a|b|live, see src/lib/theme.js).
 *  Schedule              → step-up + admin_schedule_site_theme() / admin_schedule_site_theme_v2():
 *                          runs cleanly within Asia/Kolkata (IST) windows + priority rules.
 *  Activate Live         → step-up + admin_activate_site_theme(): a time-boxed manual override
 *                          (Expiration End, default 7 days, at most 90). Never permanent.
 *  Rollback Default      → step-up + admin_rollback_site_theme(): ends the manual override and
 *                          any running schedule; the automatic calendar decides again.
 *  Live theme mode       → ThemeAutomationPanels.jsx: Automatic / Manual / Paused, Return to
 *                          Automatic, Pause, Restore Default, Manual override, festival calendar.
 * All date fields are Asia/Kolkata (IST) wall-clock times.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Palette, Eye, Play, RotateCcw, Monitor, Tablet, Smartphone, Upload,
  AlertTriangle, CalendarClock, Save, X, Info, Search, Copy, Plus, Archive,
  ArrowUp, ArrowDown, EyeOff, History, Sparkles, CheckCircle2, Clock, Send, Columns2, Pin
} from 'lucide-react';
import {
  THEME_PRESETS,
  FESTIVAL_THEME_LIBRARY,
  THEME_CATEGORIES,
  LAYOUT_ARCHETYPES,
  DEFAULT_THEME,
  DEFAULT_EXPERIENCE_CONFIG,
  ALL_HOME_SECTION_KEYS,
  PREVIEW_TTL_MS,
  TOKEN_KEYS,
  allAvailableThemes,
  analyzeScheduleConflicts,
  buildThemePayload,
  computeAnnualRecurrenceWindow,
  festivalDesignById,
  festivalPaletteVariables,
  isSafeThemeImageUrl,
  parseServerThemeState,
  parseThemeJson,
  presetBySlug,
  resolveEffectiveTheme,
  sanitizeExperienceConfig,
  sanitizeThemeCss,
  themeCssVariables,
  upcomingCalendarWindows,
  validateManualOverride,
  validateScheduleWindow,
  validateThemeUploadFile
} from '../../lib/themeCore.js';
import { requestThemeRefresh, storeThemePreview, syncThemeStateCache } from '../../lib/theme.js';
import { describeEnvironment } from '../../lib/environment.js';
import { ThemeArtworkMotif, ThemeHeaderStrip } from '../../modules/themes/ThemeIllustrations.jsx';
import FestivalSceneArt from '../../modules/themes/FestivalScene.jsx';
import { heroTreatment } from '../../modules/themes/festival/sceneColours.js';
import { festivalCategoryCards } from '../../modules/themes/FestivalHomeSections.jsx';
import { platformClient } from '../../services/platform/platformClient.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Field, TextInput, TextArea, Button, toast } from '../editors/_shared.jsx';
import {
  CalendarEntryEditor,
  DEFAULT_MANUAL_DAYS,
  FestivalDesignFields,
  LiveModePanel,
  UpcomingEventsList,
  fmtIst,
  fromIstInput,
  toIstInput
} from './ThemeAutomationPanels.jsx';
import RegionalFestivalPanel from './RegionalFestivalPanel.jsx';

const HEX_RE = /^#[0-9a-f]{6}$/i;
const DAY_MS = 24 * 60 * 60 * 1000;
const STEP20_HINT = 'Database step 20 is not installed on this project yet (Theme Studio drafts / scheduling RPCs).';
const STEP41_HINT = 'Database step 41 (automatic festival scheduling) is not installed on this project yet.';
const isMissingStep20 = (e) => /site_theme_drafts|admin_(activate|schedule|rollback|cancel)_site_theme|PGRST20[25]|42P01|42883|schema cache|does not exist/i.test(String(e?.message || e?.code || e || ''));
const isMissingStep37 = (e) => /theme_activation_history|admin_schedule_site_theme_v2|admin_set_theme_archive_status|PGRST20[25]|42P01|42883|does not exist/i.test(String(e?.message || e?.code || e || ''));
const isMissingObject = (e) => /PGRST20[25]|42P01|42883|could not find the function|schema cache|does not exist/i.test(String(e?.message || e?.code || e || ''));
// Who caused a history entry when no admin e-mail is recorded.
const HISTORY_SOURCE = { admin: 'an admin', scheduler: 'the automatic scheduler', fallback: 'the safety fallback', approval: 'an approved request', migration: 'a database migration' };
// RPCs and tables that only exist once staging step 41 is applied.
const STEP41_RPCS = [
  'get_site_theme_state', 'admin_set_theme_manual_override', 'admin_return_theme_to_automatic', 'admin_pause_automatic_themes',
  'admin_restore_default_theme', 'admin_update_theme_calendar_entry', 'admin_confirm_theme_event_dates',
  'admin_remove_theme_event_date', 'admin_publish_site_theme'
];

const CURATED_HERO_IMAGES = [
  { label: 'Christmas Himalayan Holiday Camp', url: '/images/festivals/christmas-himalayan-hero.jpg' },
  { label: 'Pongal Harvest Sunrise Courtyard', url: '/images/festivals/pongal-harvest-hero.jpg' },
  { label: 'New Year First Sunrise Camp', url: '/images/festivals/new-year-dawn-hero.jpg' },
  { label: 'Diwali Heritage Fort Diyas', url: '/images/festivals/diwali-festival-hero.jpg' },
  { label: 'Holi Spring Mountain Camp', url: '/images/festivals/holi-festival-hero.jpg' },
  { label: 'Onam Kerala Backwaters & Pookalam', url: '/images/festivals/onam-backwaters-hero.jpg' },
  { label: 'Makar Sankranti Kites & Harvest', url: '/images/festivals/makar-sankranti-hero.jpg' },
  { label: 'Republic & Independence Day Ridge', url: '/images/festivals/republic-day-hero.jpg' },
  { label: 'Navratri & Dussehra Hilltop Lamps', url: '/images/festivals/navratri-dussehra-hero.jpg' },
  { label: 'Eid Starlit Lake & Lanterns', url: '/images/festivals/eid-lanterns-hero.jpg' },
  { label: 'Valley of Flowers (Uttarakhand)', url: '/images/destinations/uttarakhand.jpg' },
  { label: 'Triund Dhauladhar Dawn (Himachal)', url: '/images/destinations/himachal.jpg' },
  { label: 'Everest Khumbu Trail (Nepal)', url: '/images/destinations/nepal.jpg' },
  { label: 'Western Ghats Sunrise', url: '/images/web/hero-sunrise-1600.webp' },
  { label: 'Emerald Green Ridge', url: '/images/web/green-ridge-1600.webp' },
  { label: 'Misty Pine Forest', url: '/images/web/misty-trees-1600.webp' },
  { label: 'Himalayan / Alpine Peak', url: '/images/web/ridge-peak-1600.webp' },
  { label: 'Monsoon Waterfall', url: '/images/web/waterfall-1600.webp' },
  { label: 'Starlight Night Camp', url: '/images/web/activity-night-stars-1600.webp' },
  { label: 'Hampi Heritage', url: '/images/web/monument-hampi-1600.webp' },
  { label: 'Kalasa Valley Temple', url: '/images/web/kalasa-front-view-1600.webp' },
  { label: 'Kerala Hanging Bridge', url: '/images/web/hanging-bridge-in-kalasa-1-1600.webp' }
];

const PREVIEW_ROUTES = [
  { label: 'Homepage (/)', path: '/' },
  { label: 'Explore Treks', path: '/explore' },
  { label: 'All Experiences', path: '/experiences' },
  { label: 'Destinations', path: '/destinations' },
  { label: 'Tamil Nadu Hub', path: '/tamil-nadu' },
  { label: 'Kerala Hub', path: '/kerala' },
  { label: 'Maharashtra Hub', path: '/maharashtra' },
  { label: 'Andhra Pradesh Hub', path: '/andhra-pradesh' },
  { label: 'Offers', path: '/offers' },
  { label: 'About', path: '/about' },
  { label: 'Contact', path: '/contact' },
  { label: 'Login', path: '/login' },
  { label: 'Register', path: '/register' },
  { label: 'My Bookings', path: '/my-bookings' }
];

// Preview window sizes (CSS px). The browser shrinks a window that does not fit the screen.
const PREVIEW_DEVICES = {
  desktop: { label: 'Desktop', w: 1440, h: 900 },
  tablet: { label: 'Tablet', w: 820, h: 1180 },
  mobile: { label: 'Mobile', w: 390, h: 844 }
};

/** Route with the preview slot parameter (?anth_preview=a|b|live). */
function previewUrl(route, slot) {
  const url = new URL(route || '/', window.location.origin);
  url.searchParams.set('anth_preview', slot);
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Opens a same-site window of the given size; returns null when the browser blocks it. */
function openSizedWindow(url, name, width, height, left = null) {
  const sw = window.screen?.availWidth || width;
  const sh = window.screen?.availHeight || height;
  const features = [`popup=yes`, `noopener`, `noreferrer`, `width=${Math.min(width, sw)}`, `height=${Math.min(height, sh)}`];
  if (left != null) features.push(`left=${left}`, 'top=0');
  return window.open(url, name, features.join(','));
}

function slugifyTheme(name) {
  return String(name || 'custom-theme')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56) || 'custom-theme';
}

function formFrom(source, preset) {
  const catalogPreset = presetBySlug(preset?.slug || source?.slug);
  const p = source || preset || catalogPreset || DEFAULT_THEME;
  const baseSlug = preset?.slug || p.slug || DEFAULT_THEME.slug;
  const exp = sanitizeExperienceConfig(
    p.experience_config ?? p.experienceConfig ?? p.experience ?? catalogPreset?.experience,
    baseSlug
  );
  return {
    slug: baseSlug,
    name: p.name ?? preset?.name ?? '',
    occasion: p.occasion ?? preset?.occasion ?? 'custom',
    category: p.category ?? catalogPreset?.category ?? 'seasonal',
    priority: Number.isFinite(Number(p.priority)) ? Number(p.priority) : (catalogPreset?.priority ?? 50),
    dateConfirmed: p.date_confirmed ?? p.dateConfirmed ?? !(catalogPreset?.recurrence?.dateRequiresConfirmation),
    recurrence: p.recurrence_rule ?? p.recurrence ?? catalogPreset?.recurrence ?? { timezone: 'Asia/Kolkata', mode: 'manual', dateRequiresConfirmation: false },
    description: p.description ?? catalogPreset?.description ?? '',
    tokens: { ...(catalogPreset?.tokens || DEFAULT_THEME.tokens), ...(p.tokens || {}) },
    bannerMessage: (p.banner_message ?? p.bannerMessage) || catalogPreset?.bannerMessage || '',
    heroImage: p.hero_image_override ?? p.heroImage ?? catalogPreset?.heroImage ?? null,
    css: p.sanitized_css ?? p.sanitizedCss ?? '',
    experience: exp
  };
}

export default function ThemeStudioView() {
  const { user, roleKey, canMutate: canMutateFn, requestStepUp } = useAdminControl();
  const canMutate = () => canMutateFn('cms', 'edit') || canMutateFn('cms', 'publish');
  const isSuper = roleKey === 'super_admin';

  const [rows, setRows] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [history, setHistory] = useState([]);
  const [step20, setStep20] = useState(true);
  const [step37Ready, setStep37Ready] = useState(true);

  // Library filtering & custom theme creation
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [customThemes, setCustomThemes] = useState([]);

  // Editor state
  const [selectedSlug, setSelectedSlug] = useState(DEFAULT_THEME.slug);
  const [form, setForm] = useState(() => formFrom(null, DEFAULT_THEME));
  const [editorTab, setEditorTab] = useState('brand');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [allowOverlap, setAllowOverlap] = useState(false);
  const [lunarConfirmed, setLunarConfirmed] = useState(true);

  // Preview state
  const [device, setDevice] = useState('desktop');
  const [previewRoute, setPreviewRoute] = useState('/');
  const [busy, setBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [pinnedB, setPinnedB] = useState(null);

  // Automatic scheduler (step 41): the server's answer + admin-only tables.
  const [serverState, setServerState] = useState(null);
  const [stateIssue, setStateIssue] = useState('loading');
  const [stateError, setStateError] = useState(null);
  const [clockOffset, setClockOffset] = useState(0);
  const [calendarReady, setCalendarReady] = useState(false);
  const [calendarRows, setCalendarRows] = useState([]);
  const [eventDates, setEventDates] = useState([]);

  const envInfo = useMemo(
    () => describeEnvironment({ url: typeof import.meta !== 'undefined' ? import.meta.env?.VITE_SUPABASE_URL : null }),
    []
  );
  const envSummary = envInfo.maskedRef ? `${envInfo.label} (${envInfo.maskedRef})` : envInfo.label;

  const load = useCallback(async () => {
    const [themes, draftRes, histRes, stateRes, calRes, datesRes] = await Promise.all([
      platformClient.repository.list('site_themes', { select: '*', orderBy: 'updated_at', ascending: false, limit: 150 }),
      platformClient.repository.list('site_theme_drafts', { select: 'slug, payload, updated_at', limit: 150 }),
      platformClient.repository.list('theme_activation_history', { select: '*', orderBy: 'effective_at', ascending: false, limit: 25 }).catch((error) => ({ data: [], error })),
      platformClient.repository.rpc('get_site_theme_state', {}).then((data) => ({ data, error: null }), (error) => ({ data: null, error })),
      platformClient.repository.list('site_theme_calendar', { select: '*', orderBy: 'slug', limit: 200 }).catch((error) => ({ data: [], error })),
      platformClient.repository.list('site_theme_event_dates', { select: '*', orderBy: 'starts_at', limit: 500 }).catch((error) => ({ data: [], error }))
    ]);
    if (themes.error) toast(themes.error.message || 'Could not load themes.', 'error');
    const rowList = themes.data || [];
    const draftMap = Object.fromEntries((draftRes.data || []).map((d) => [d.slug, d]));
    setRows(rowList);
    setStep20(!draftRes.error || !isMissingStep20(draftRes.error));
    setDrafts(draftMap);
    if (!histRes.error) {
      setHistory(histRes.data || []);
      setStep37Ready(true);
    } else {
      setStep37Ready(!isMissingStep37(histRes.error));
    }

    // Server decision + clock offset (validation and defaults use the server clock).
    const parsed = stateRes.error ? null : parseServerThemeState(stateRes.data);
    if (parsed && stateRes.data) {
      syncThemeStateCache(stateRes.data);
    }
    setServerState(parsed);
    setClockOffset(parsed ? parsed.serverNow - Date.now() : 0);
    setStateError(stateRes.error?.message || null);
    setStateIssue(parsed ? null : stateRes.error && isMissingObject(stateRes.error) ? 'missing' : 'error');
    setCalendarReady(!calRes.error);
    setCalendarRows(calRes.error ? [] : calRes.data || []);
    setEventDates(datesRes.error ? [] : datesRes.data || []);

    // Surface any DB or draft themes not present in built-in catalog
    const builtinSlugs = new Set(allAvailableThemes().map((t) => t.slug));
    const discovered = [];
    for (const r of rowList) {
      if (r.slug && !builtinSlugs.has(r.slug)) {
        discovered.push(formFrom(r, r));
        builtinSlugs.add(r.slug);
      }
    }
    for (const [slug, d] of Object.entries(draftMap)) {
      if (!builtinSlugs.has(slug)) {
        discovered.push(formFrom(d.payload, { slug, ...d.payload }));
        builtinSlugs.add(slug);
      }
    }
    setCustomThemes(discovered);
    return { rows: rowList, drafts: draftMap };
  }, []);

  useEffect(() => { load(); }, [load]);

  const allThemes = useMemo(() => [...allAvailableThemes(), ...customThemes], [customThemes]);
  const rowFor = useCallback((slug) => rows.find((r) => r.slug === slug) || null, [rows]);
  // Live theme: the server decision (step 41), else the legacy row rules.
  const legacyLive = useMemo(() => resolveEffectiveTheme(rows, Date.now()).row, [rows]);
  const liveSlug = serverState ? serverState.decision.slug : (legacyLive?.slug || DEFAULT_THEME.slug);
  const themeName = useCallback(
    (slug) => allThemes.find((t) => t.slug === slug)?.name || rowFor(slug)?.name || calendarRows.find((c) => c.slug === slug)?.name || slug || '—',
    [allThemes, rowFor, calendarRows]
  );
  const nowMs = Date.now() + clockOffset;
  const datesBySlug = useMemo(() => {
    const map = {};
    for (const d of eventDates) (map[d.slug] ||= []).push(d);
    return map;
  }, [eventDates]);
  const calendarWithDates = useMemo(
    () => (calendarReady ? calendarRows.map((c) => ({ ...c, dates: (datesBySlug[c.slug] || []).map((d) => ({ starts_at: d.starts_at, ends_at: d.ends_at })) })) : null),
    [calendarReady, calendarRows, datesBySlug]
  );
  // Movable festivals switched on in the calendar but with no future confirmed dates.
  const needsDates = useMemo(() => {
    const out = new Set();
    for (const c of calendarRows) {
      if (c.enabled && c.rule === 'confirmed_dates' && !(datesBySlug[c.slug] || []).some((d) => Date.parse(d.ends_at) > Date.now() + clockOffset)) out.add(c.slug);
    }
    return out;
  }, [calendarRows, datesBySlug, clockOffset]);
  const schedules = useMemo(
    () => rows.filter((r) => r.status === 'scheduled').sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)),
    [rows]
  );

  // Dashboard telemetry calculations
  const nextScheduled = useMemo(
    () => schedules.find((r) => Date.parse(r.starts_at) > Date.now()) || schedules[0] || null,
    [schedules]
  );
  const failedThemes = useMemo(
    () => rows.filter((r) => Number(r.failure_count) > 0 || Boolean(r.last_error)),
    [rows]
  );
  // Next automatic festival start (server calendar when step 41 is installed, else the built-in dates).
  const nowMinute = Math.floor(nowMs / 60000) * 60000;
  const nextAutomatic = useMemo(
    () => upcomingCalendarWindows(calendarWithDates, nowMinute, 370).find((w) => w.enabled && !w.runningNow) || null,
    [calendarWithDates, nowMinute]
  );

  function loadPreset(preset, source = { rows, drafts }) {
    const draft = source.drafts[preset.slug]?.payload;
    const row = source.rows.find((r) => r.slug === preset.slug) || null;
    const nextForm = formFrom(draft || row, preset);
    setSelectedSlug(preset.slug);
    setForm(nextForm);
    setStartsAt(row?.status === 'scheduled' ? toIstInput(row.starts_at) : '');
    setEndsAt(row?.status === 'scheduled' || (row?.is_active && row?.ends_at) ? toIstInput(row.ends_at) : '');
    setLunarConfirmed(Boolean(nextForm.dateConfirmed));
  }

  const statusOf = useCallback((slug) => {
    const r = rowFor(slug);
    if (liveSlug === slug) return { key: 'active', label: 'Live now', cls: 'bg-moss/25 text-emerald-200' };
    if (r?.status === 'scheduled') return { key: 'scheduled', label: `Scheduled ${new Date(r.starts_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' })}`, cls: 'bg-sky-400/15 text-sky-200' };
    if (r?.status === 'archived' || r?.status === 'disabled') return { key: 'archived', label: r.status === 'disabled' ? 'Disabled' : 'Archived', cls: 'bg-red-400/15 text-red-200' };
    if (drafts[slug]) return { key: 'draft', label: 'Draft saved', cls: 'bg-amber-400/15 text-amber-200' };
    if (needsDates.has(slug)) return { key: 'ready', label: 'Needs dates', cls: 'bg-amber-400/10 text-amber-100/80' };
    return { key: 'ready', label: null, cls: '' };
  }, [liveSlug, rowFor, drafts, needsDates]);

  const filteredLibrary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allThemes.filter((t) => {
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      const st = statusOf(t.slug).key;
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        String(t.name).toLowerCase().includes(q) ||
        String(t.slug).toLowerCase().includes(q) ||
        String(t.occasion).toLowerCase().includes(q) ||
        String(t.description || '').toLowerCase().includes(q)
      );
    });
  }, [allThemes, categoryFilter, statusFilter, searchQuery, statusOf]);

  const cssCheck = useMemo(() => sanitizeThemeCss(form.css), [form.css]);
  const palette = useMemo(() => themeCssVariables({ tokens: form.tokens }), [form.tokens]);
  const built = useMemo(() => buildThemePayload(form, form.css), [form]);
  const conflictAnalysis = useMemo(() => analyzeScheduleConflicts({
    slug: form.slug,
    startsAt: fromIstInput(startsAt),
    endsAt: fromIstInput(endsAt),
    priority: form.priority,
    scheduled: rows
  }), [form.slug, form.priority, startsAt, endsAt, rows]);

  const missingMigrations = useMemo(() => [
    !step20 && 'Step 20 (Theme Studio base drafts & RPCs)',
    !step37Ready && 'Step 37 (Seasonal columns, activation history & /images/ paths)',
    stateIssue === 'missing' && 'Step 41 (Automatic IST festival calendar & mode controls)'
  ].filter(Boolean), [step20, step37Ready, stateIssue]);
  const draftBlockedByMigration = !step20 || !step37Ready;
  const publishBlockedByMigration = !step20 || !step37Ready || stateIssue === 'missing';
  const migrationBlockHint = missingMigrations.length
    ? `Disabled until ${envSummary} migrations are installed: ${missingMigrations.join(' · ')}. Local previews remain enabled.`
    : '';

  function ensureMigrationsReady(requireStep41 = true) {
    const blocked = requireStep41 ? publishBlockedByMigration : draftBlockedByMigration;
    if (!blocked) return true;
    const isProdEnv = envInfo.key === 'production';
    toast(
      `Action disabled on ${envSummary} — missing database migration(s): ${missingMigrations.join('; ')}. ${isProdEnv ? 'Prepare an approved Production migration package before writing.' : 'Install Staging SQL Steps 37 → 42 or refresh schema cache before saving, publishing or activating themes.'}`,
      'error'
    );
    return false;
  }

  function requirePayload() {
    if (!built.ok) {
      toast(built.errors[0], 'error');
      return null;
    }
    return built.payload;
  }

  function previewLive() {
    const payload = requirePayload();
    if (!payload) return;
    const ok = storeThemePreview({ slug: form.slug, ...payload }, PREVIEW_TTL_MS);
    if (!ok) return toast('This browser blocks local storage, so the preview cannot be shown.', 'error');
    setPreviewing(true);
    window.open(previewRoute || '/', '_blank', 'noopener,noreferrer');
    toast(`Previewing "${payload.name}" (${previewRoute}) in this browser only. Nothing was published.`);
  }

  function endPreview() {
    storeThemePreview(null);
    setPreviewing(false);
    setPinnedB(null);
    toast('Preview ended.');
  }

  const storageBlocked = () => toast('This browser blocks local storage, so the preview cannot be shown.', 'error');
  const popupBlocked = () => toast('The browser blocked the preview window. Allow pop-ups for this site and try again.', 'error');

  /** Writes the editor's theme into a preview slot of this browser (nothing is published). */
  function storeFormPreview(slot, label) {
    const payload = requirePayload();
    if (!payload) return null;
    if (!storeThemePreview({ slug: form.slug, ...payload }, PREVIEW_TTL_MS, { slot, label })) { storageBlocked(); return null; }
    setPreviewing(true);
    return payload;
  }

  function openDevicePreview(key) {
    const d = PREVIEW_DEVICES[key];
    const payload = storeFormPreview('a', `${d.label} preview`);
    if (!payload) return;
    if (!openSizedWindow(previewUrl(previewRoute, 'a'), `anth-preview-${key}`, d.w, d.h)) return popupBlocked();
    toast(`${d.label} preview of "${payload.name}" opened (${previewRoute}). Only this browser sees it.`);
  }

  function pinAsComparisonB() {
    const payload = requirePayload();
    if (!payload) return;
    if (!storeThemePreview({ slug: form.slug, ...payload }, PREVIEW_TTL_MS, { slot: 'b', label: 'Comparison B' })) return storageBlocked();
    setPinnedB(payload.name);
    setPreviewing(true);
    toast(`"${payload.name}" pinned as B. Pick another theme, then "Compare A | B".`);
  }

  /** Two half-screen windows: A (this editor) beside B (pinned theme) or beside the live site. */
  function openComparison(other) {
    if (other === 'b' && !pinnedB) return toast('Pin a theme as B first.', 'error');
    const payload = storeFormPreview('a', other === 'live' ? 'A — beside the live site' : 'A');
    if (!payload) return;
    const half = Math.floor((window.screen?.availWidth || 1440) / 2);
    const height = window.screen?.availHeight || 900;
    const a = openSizedWindow(previewUrl(previewRoute, 'a'), 'anth-compare-a', half, height, 0);
    const b = openSizedWindow(previewUrl(previewRoute, other), `anth-compare-${other}`, half, height, half);
    if (!a || !b) popupBlocked();
  }

  /** Content visitors see while a theme is live: its published row, else the catalogue design. */
  function publicPayloadFor(slug) {
    const row = rowFor(slug);
    const published = row && ['active', 'scheduled', 'published'].includes(row.status) ? row : null;
    const preset = allThemes.find((t) => t.slug === slug) || presetBySlug(slug) || { slug, name: themeName(slug) };
    const f = formFrom(published, preset);
    const b = buildThemePayload(f, f.css);
    return b.ok ? { slug, ...b.payload } : null;
  }

  /** Preview of an upcoming automatic window, labelled with its IST dates. */
  function previewWindow(w) {
    const payload = publicPayloadFor(w.slug);
    if (!payload) return toast('This theme has no valid content to preview.', 'error');
    if (!storeThemePreview(payload, PREVIEW_TTL_MS, { slot: 'a', label: `As visitors will see it ${fmtIst(w.startsAt)} → ${fmtIst(w.endsAt)}` })) return storageBlocked();
    setPreviewing(true);
    if (!window.open(previewUrl(previewRoute, 'a'), '_blank', 'noopener,noreferrer')) popupBlocked();
  }

  /** Preview of the editor's theme labelled with the Schedule Start / Expiration End being prepared. */
  function previewAsScheduled() {
    const s = fromIstInput(startsAt);
    if (!s) return toast('Enter a Schedule Start first.', 'error');
    const e = fromIstInput(endsAt);
    const payload = storeFormPreview('a', `Scheduled ${fmtIst(s)}${e ? ` → ${fmtIst(e)}` : ''}`);
    if (!payload) return;
    if (!window.open(previewUrl(previewRoute, 'a'), '_blank', 'noopener,noreferrer')) popupBlocked();
  }

  async function saveDraft({ quiet = false } = {}) {
    if (!canMutate()) { toast('Your role cannot modify themes.', 'error'); return false; }
    if (!ensureMigrationsReady(false)) return false;
    const payload = requirePayload();
    if (!payload) return false;
    try {
      await platformClient.repository.upsert('site_theme_drafts', { slug: form.slug, payload }, { onConflict: 'slug' });
      if (!quiet) toast(`Draft saved for "${payload.name}". The public site is unchanged.`);
      const fresh = await load();
      setDrafts(fresh.drafts);
      return true;
    } catch (e) {
      const msg = String(e?.message || e || '').trim();
      const isSpecificUnsupported = /unsupported field\(s\):/i.test(msg);
      const isLegacySchemaMismatch = !isSpecificUnsupported && /unsupported field|hero image must be an https:\/\//i.test(msg);
      toast(
        isSpecificUnsupported
          ? msg
          : isLegacySchemaMismatch
            ? `${msg} Apply Staging SQL Steps 37 → 42 so drafts accept all 13 seasonal schema fields and /images/ assets.`
            : isMissingStep20(e) ? `${STEP20_HINT}${msg ? ` (${msg})` : ''}` : msg || 'Draft could not be saved.',
        'error'
      );
      return false;
    }
  }

  async function stepUp(scope) {
    try {
      await requestStepUp(scope);
      return true;
    } catch (e) {
      toast(e?.message || 'Step-up verification was cancelled.', 'error');
      return false;
    }
  }

  async function runRpc(fn, params) {
    try {
      return { data: await platformClient.repository.rpc(fn, params) };
    } catch (e) {
      const rawMsg = String(e?.message || '').trim();
      const isSpecificUnsupported = /unsupported field\(s\):/i.test(rawMsg);
      const isLegacySchemaMismatch = !isSpecificUnsupported && /unsupported field|hero image must be an https:\/\//i.test(rawMsg);
      const hint = isSpecificUnsupported
        ? rawMsg
        : isLegacySchemaMismatch
          ? `${rawMsg} Staging SQL Steps 37 & 41 must be installed before executing this operation.`
          : STEP41_RPCS.includes(fn) && isMissingObject(e) ? `${STEP41_HINT}${rawMsg ? ` (${rawMsg})` : ''}` : isMissingStep20(e) ? `${STEP20_HINT}${rawMsg ? ` (${rawMsg})` : ''}` : null;
      toast(hint || rawMsg || 'The database rejected the request.', 'error');
      return { error: e };
    }
  }

  /**
   * Step-up + one scheduler RPC (super administrators; the database checks the
   * role, step-up, every limit and writes audit + history). Afterwards the
   * Studio reloads and public tabs in this browser re-check the live theme.
   */
  async function act({ scope, rpc, params, confirm, done, saveFirst = false }) {
    if (!isSuper) {
      toast('Only a super administrator can change the live theme, its mode or the festival calendar.', 'error');
      return false;
    }
    if (confirm && !window.confirm(confirm)) return false;
    setBusy(true);
    let attempted = false;
    try {
      if (saveFirst && !(await saveDraft({ quiet: true }))) return false;
      if (!(await stepUp(scope))) return false;
      attempted = true;
      const res = await runRpc(rpc, params);
      if (res.error) return false;
      if (done) toast(done);
      return true;
    } finally {
      if (attempted) {
        await load();
        requestThemeRefresh();
      }
      setBusy(false);
    }
  }

  async function onSaveDraft() {
    if (!ensureMigrationsReady(false)) return;
    setBusy(true);
    try { await saveDraft(); } finally { setBusy(false); }
  }

  async function onPublish() {
    if (!ensureMigrationsReady(true)) return;
    if (!isSuper) return toast('Only a super administrator can publish theme content. Save a draft and ask for approval.', 'error');
    const payload = requirePayload();
    if (!payload) return;
    if (!window.confirm(`Publish the draft of "${payload.name}"?\nThis content is then used whenever the theme is live (festival calendar, schedule or manual override). It does not make the theme live now.`)) return;
    setBusy(true);
    try {
      if (!(await saveDraft({ quiet: true }))) return;
      if (!(await stepUp('theme_publish'))) return;
      const res = await runRpc('admin_publish_site_theme', { p_slug: form.slug });
      if (!res.error) toast(`"${payload.name}" published. It shows whenever this theme is live.`);
      await load();
      requestThemeRefresh();
    } finally {
      setBusy(false);
    }
  }

  function onAutoFillSolarWindow() {
    const rec = form.recurrence;
    if (!rec || rec.dateRequiresConfirmation) {
      return toast('This festival is movable/lunar. Please enter verified IST start & end dates manually.', 'error');
    }
    const now = Date.now();
    const yr = new Date(now + 330 * 60000).getUTCFullYear();
    let win = computeAnnualRecurrenceWindow(rec, yr);
    if (win.ok && Date.parse(win.endsAt) <= now) win = computeAnnualRecurrenceWindow(rec, yr + 1);
    if (!win.ok) return toast(win.error || 'No fixed solar template defined for this theme.', 'error');
    setStartsAt(toIstInput(win.startsAt));
    setEndsAt(toIstInput(win.endsAt));
    toast(`Loaded Asia/Kolkata (IST) dates: ${fmtIst(win.startsAt)} → ${fmtIst(win.endsAt)}.`);
  }

  async function onSchedule() {
    if (!ensureMigrationsReady(true)) return;
    if (!isSuper) return toast('Only a super administrator can schedule themes. Save a draft and ask for approval.', 'error');
    if (form.recurrence?.dateRequiresConfirmation && !lunarConfirmed) {
      return toast('Confirm the lunar/festival calendar date checkbox before scheduling.', 'error');
    }
    const isoStart = fromIstInput(startsAt);
    const isoEnd = fromIstInput(endsAt);
    const errs = validateScheduleWindow({ slug: form.slug, startsAt: isoStart, endsAt: isoEnd, scheduled: rows, allowOverlap });
    if (errs.length) return toast(errs[0], 'error');
    setBusy(true);
    try {
      if (!(await saveDraft({ quiet: true }))) return;
      if (!(await stepUp('theme_schedule'))) return;
      let res;
      if (allowOverlap || step37Ready) {
        res = await runRpc('admin_schedule_site_theme_v2', {
          p_slug: form.slug,
          p_starts_at: isoStart,
          p_ends_at: isoEnd,
          p_priority: Number(form.priority) || 50,
          p_allow_overlap: allowOverlap,
          p_date_confirmed: Boolean(lunarConfirmed)
        });
        if (res.error && isMissingStep37(res.error)) {
          res = await runRpc('admin_schedule_site_theme', { p_slug: form.slug, p_starts_at: isoStart, p_ends_at: isoEnd });
        }
      } else {
        res = await runRpc('admin_schedule_site_theme', { p_slug: form.slug, p_starts_at: isoStart, p_ends_at: isoEnd });
      }
      if (!res.error) toast(`"${form.name}" scheduled (Priority ${form.priority}): ${fmtIst(isoStart)} → ${fmtIst(isoEnd)}.`);
      await load();
      requestThemeRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function onActivate() {
    if (!ensureMigrationsReady(true)) return;
    if (!canMutate()) return toast('Your role cannot modify themes.', 'error');
    const payload = requirePayload();
    if (!payload) return;
    // A manual activation always expires (default 7 days, at most 90): there is
    // no permanent override. The database enforces the same rule.
    const typedEnd = fromIstInput(endsAt);
    const ends = typedEnd || new Date(Date.now() + clockOffset + DEFAULT_MANUAL_DAYS * DAY_MS).toISOString();
    const expiryErrors = validateManualOverride({ slug: form.slug, expiresAt: ends, now: Date.now() + clockOffset });
    if (expiryErrors.length) return toast(`Expiration End: ${expiryErrors[0]}`, 'error');

    if (!isSuper) {
      setBusy(true);
      try {
        if (!(await saveDraft({ quiet: true }))) return;
        const rev = await platformClient.repository.insert('content_revisions', {
          entity_type: 'site_theme', entity_id: form.slug, status: 'pending_approval', payload,
          change_summary: `Proposed theme activation: ${payload.name}`, risk_level: 'high',
          editor_id: user?.id || null, editor_email: user?.email || null
        });
        await platformClient.repository.insert('publish_requests', {
          revision_id: rev?.id || null, entity_type: 'site_theme', entity_id: form.slug,
          title: `Activate Theme "${payload.name}"`, affected_routes: ['/*'], risk_level: 'high',
          requires_dual_approval: true, status: 'pending_approval',
          submitted_by: user?.id || null, submitted_email: user?.email || null
        });
        toast(`"${payload.name}" queued for dual approval in Revisions & Approvals.`);
      } catch (e) {
        toast(e?.message || 'Could not queue the approval request.', 'error');
      } finally {
        setBusy(false);
      }
      return;
    }

    const note = startsAt ? '\n\nSchedule Start is ignored: use "Schedule", or the Manual override panel above, to start later.' : '';
    const expiryLine = typedEnd
      ? `Manual override until ${fmtIst(ends)}; automatic festival themes then resume.`
      : `No Expiration End was set, so it ends in ${DEFAULT_MANUAL_DAYS} days (${fmtIst(ends)}); automatic festival themes then resume. Set Expiration End in the Schedule tab to change this.`;
    if (!window.confirm(`Make "${payload.name}" the live theme for the whole public site now?\n${expiryLine}${note}`)) return;
    setBusy(true);
    try {
      if (!(await saveDraft({ quiet: true }))) return;
      if (!(await stepUp('theme_activation'))) return;
      const res = await runRpc('admin_activate_site_theme', { p_slug: form.slug, p_ends_at: ends });
      if (!res.error) {
        toast(`"${payload.name}" is live on the public site until ${fmtIst(ends)}.`);
        platformClient.repository.insert('content_revisions', {
          entity_type: 'site_theme', entity_id: form.slug, status: 'published', payload,
          change_summary: `Activated theme ${payload.name} until ${ends}`, risk_level: 'high',
          editor_id: user?.id || null, editor_email: user?.email || null
        }).catch(() => { /* best-effort revision mirror */ });
      }
      await load();
      requestThemeRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function onRollback() {
    if (!ensureMigrationsReady(true)) return;
    if (!isSuper) return toast('Only a super administrator can roll back the live theme.', 'error');
    if (!window.confirm('Roll back the live theme now?\nThe manual override and any schedule running now end; future schedules are kept. The automatic festival calendar then decides (Forest Standard when no festival is in its window).\nTo force the default theme for a while, use "Restore Default" in Live theme mode.')) return;
    setBusy(true);
    try {
      if (!(await stepUp('theme_rollback'))) return;
      const res = await runRpc('admin_rollback_site_theme', {});
      if (!res.error) {
        storeThemePreview(null);
        setPreviewing(false);
        setPinnedB(null);
        toast('Rolled back: manual override and running schedules ended.');
      }
      const fresh = await load();
      loadPreset(DEFAULT_THEME, fresh);
      requestThemeRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function onCancelSchedule(row) {
    if (!isSuper) return toast('Only a super administrator can cancel schedules.', 'error');
    if (!window.confirm(`Cancel the schedule for "${row.name}" (${fmtIst(row.starts_at)} → ${fmtIst(row.ends_at)})?`)) return;
    setBusy(true);
    try {
      if (!(await stepUp('theme_schedule'))) return;
      const res = await runRpc('admin_cancel_site_theme_schedule', { p_slug: row.slug });
      if (!res.error) toast('Schedule cancelled.');
      await load();
      requestThemeRefresh();
    } finally {
      setBusy(false);
    }
  }

  async function onArchiveToggle(targetStatus) {
    if (!ensureMigrationsReady(true)) return;
    if (!isSuper) return toast('Only a super administrator can archive or restore themes.', 'error');
    setBusy(true);
    try {
      if (!(await stepUp('theme_archive'))) return;
      const res = await runRpc('admin_set_theme_archive_status', { p_slug: form.slug, p_status: targetStatus });
      if (!res.error) toast(`Theme "${form.name}" set to ${targetStatus}.`);
      await load();
      requestThemeRefresh();
    } finally {
      setBusy(false);
    }
  }

  function onDuplicateCurrent() {
    const newName = window.prompt('Name for the duplicated seasonal experience:', `${form.name} Copy`);
    if (!newName) return;
    const baseSlug = slugifyTheme(newName);
    const uniqueSlug = allThemes.some((t) => t.slug === baseSlug) ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
    const clone = {
      ...form,
      slug: uniqueSlug,
      name: newName.trim().slice(0, 80),
      experience: { ...form.experience }
    };
    setCustomThemes((prev) => [clone, ...prev]);
    setSelectedSlug(uniqueSlug);
    setForm(clone);
    setStartsAt('');
    setEndsAt('');
    toast(`Duplicated as "${clone.name}". Click Save Draft to persist.`);
  }

  function onCreateNewCustom() {
    const newName = window.prompt('Title for your new seasonal / campaign experience:');
    if (!newName) return;
    const baseSlug = slugifyTheme(newName);
    const uniqueSlug = allThemes.some((t) => t.slug === baseSlug) ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
    const created = formFrom(
      { slug: uniqueSlug, name: newName.trim().slice(0, 80), occasion: 'custom', category: 'tourism_campaigns', priority: 60 },
      DEFAULT_THEME
    );
    created.slug = uniqueSlug;
    setCustomThemes((prev) => [created, ...prev]);
    setSelectedSlug(uniqueSlug);
    setForm(created);
    setStartsAt('');
    setEndsAt('');
    setEditorTab('brand');
    toast(`Created draft template "${created.name}". Customise and click Save Draft.`);
  }

  async function onUploadAsset(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const check = validateThemeUploadFile(file);
    if (!check.ok) return toast(check.error, 'error');
    if (check.kind === 'json') {
      const parsed = parseThemeJson(await file.text());
      if (!parsed.ok) return toast(`Theme JSON rejected: ${parsed.error}`, 'error');
      const d = parsed.data;
      setForm((f) => ({
        ...f,
        tokens: d.tokens ? { ...f.tokens, ...d.tokens } : f.tokens,
        name: d.name ?? f.name,
        bannerMessage: d.bannerMessage ?? f.bannerMessage,
        description: d.description ?? f.description,
        css: d.css ?? f.css
      }));
      return toast('Theme JSON validated and loaded into the editor (not saved yet).');
    }
    if (check.kind === 'css') {
      const c = sanitizeThemeCss(await file.text());
      if (!c.valid) return toast(`CSS upload blocked: ${c.warnings[0]}`, 'error');
      setForm((f) => ({ ...f, css: c.css }));
      return toast('CSS validated and sanitised (not saved yet).');
    }
    if (!canMutate()) return toast('Your role cannot upload theme assets.', 'error');
    try {
      const res = await platformClient.storage.uploadImage('hero-images', 'themes', file);
      if (!isSafeThemeImageUrl(res?.publicUrl)) return toast('Upload finished but returned an unexpected address.', 'error');
      setForm((f) => ({ ...f, heroImage: res.publicUrl }));
      toast('Hero image uploaded (verified image file). Save a draft to keep it.');
    } catch (err) {
      toast(err?.message || 'Upload failed', 'error');
    }
  }

  const updateExp = (patch) => setForm((f) => ({ ...f, experience: { ...f.experience, ...patch } }));
  const moveSection = (key, dir) => {
    const list = [...form.experience.sectionOrder];
    const idx = list.indexOf(key);
    const swap = idx + dir;
    if (idx <= 0 || swap <= 0 || swap >= list.length) return; // keep hero at index 0
    [list[idx], list[swap]] = [list[swap], list[idx]];
    updateExp({ sectionOrder: list });
  };
  const toggleSectionVisibility = (key) => {
    if (key === 'hero') return;
    const hidden = new Set(form.experience.hiddenSections || []);
    if (hidden.has(key)) hidden.delete(key);
    else hidden.add(key);
    updateExp({ hiddenSections: [...hidden] });
  };

  const setToken = (tok, value) => setForm((f) => ({ ...f, tokens: { ...f.tokens, [tok]: value } }));
  const v = palette.vars;
  const rgb = (name) => `rgb(${v[name]})`;
  const previewFrameW = device === 'mobile' ? 'max-w-[360px]' : device === 'tablet' ? 'max-w-[700px]' : 'max-w-full';
  const selectedRow = rowFor(selectedSlug);

  // Festival look of the editor's theme for the sandbox (same colour rules as the public site).
  const fDesign = festivalDesignById(form.experience.festivalDesign);
  const fTyped = fDesign ? { ...fDesign.palette, ...(form.experience.palette || {}) } : null;
  const fTypedVars = fTyped ? festivalPaletteVariables(fTyped) : {};
  const fPalette = fDesign ? (Object.keys(fTypedVars).length ? fTyped : fDesign.palette) : null;
  const fVars = fDesign ? (Object.keys(fTypedVars).length ? fTypedVars : festivalPaletteVariables(fDesign.palette)) : {};
  const fTreat = fDesign ? heroTreatment(fDesign, fPalette) : null;
  const fScene = fDesign && form.experience.heroScene && form.experience.heroScene !== 'off' ? form.experience.heroScene : null;

  const liveIsDefault = liveSlug === DEFAULT_THEME.slug;
  const SOURCE_WORD = { manual: 'Manual override', paused: 'Automatic paused', scheduled: 'Scheduled', calendar: 'Automatic', activation: 'Activation', default: 'Automatic' };
  const activeSubline = serverState
    ? (serverState.decision.endsAt ? `${SOURCE_WORD[serverState.decision.source] || 'Automatic'} · until ${fmtIst(serverState.decision.endsAt)}` : 'Automatic · no festival in its window')
    : legacyLive?.ends_at ? `Ends ${fmtIst(legacyLive.ends_at)}` : legacyLive ? 'No end date set (database without step 41)' : 'Default theme';

  return (
    <EditorShell
      title="Seasonal Experience Studio"
      subtitle={`Full-website festival, seasonal and tourism campaign engine: automatic IST festival calendar, time-boxed manual overrides, layouts, original hero artwork, animations and section order across ${FESTIVAL_THEME_LIBRARY.length} curated editions.`}
      action={
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={onRollback} disabled={busy || publishBlockedByMigration} title={migrationBlockHint || undefined}><RotateCcw size={14} /> Rollback Default</Button>
          <Button variant="ghost" onClick={onDuplicateCurrent} disabled={busy}><Copy size={14} /> Duplicate</Button>
          <Button variant="ghost" onClick={onCreateNewCustom} disabled={busy}><Plus size={14} /> New Theme</Button>
          <Button variant="ghost" onClick={previewLive} disabled={busy}><Eye size={14} /> Live Session Preview</Button>
          <Button variant="ghost" onClick={onSaveDraft} loading={busy} disabled={busy || draftBlockedByMigration} title={draftBlockedByMigration ? migrationBlockHint : undefined}><Save size={14} /> Save Draft</Button>
          <Button variant="ghost" onClick={onPublish} disabled={busy || publishBlockedByMigration} title={migrationBlockHint || undefined}><Send size={14} /> Publish Draft (Step-Up)</Button>
          <Button variant="ghost" onClick={onSchedule} disabled={busy || publishBlockedByMigration} title={migrationBlockHint || undefined}><CalendarClock size={14} /> Schedule</Button>
          <Button variant="primary" onClick={onActivate} disabled={busy || publishBlockedByMigration} title={migrationBlockHint || undefined}><Play size={14} /> Activate Live (Step-Up)</Button>
        </div>
      }
    >
      {/* ── Live theme mode: Automatic / Manual / Paused (server decision) ───── */}
      {/* Remounts once the server answer arrives, so the date defaults start from the server clock. */}
      <LiveModePanel
        key={serverState ? 'server' : 'pending'}
        state={serverState}
        rows={rows}
        stateIssue={stateIssue}
        stateError={stateError}
        envInfo={envInfo}
        fallbackName={`${themeName(liveSlug)}${liveIsDefault ? ' (default)' : ''}`}
        themeName={themeName}
        selected={{ slug: form.slug, name: form.name || themeName(form.slug) }}
        isSuper={isSuper}
        busy={busy}
        nowMs={nowMs}
        act={act}
        onRetry={() => load()}
      />

      {/* ── Dashboard Telemetry Summary Strip ──────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-5" role="status" data-testid="theme-live-status">
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-cream/55">Active Theme</div>
          <div className="text-sm font-semibold text-cream mt-1 truncate">{themeName(liveSlug)}{liveIsDefault ? ' (default)' : ''}</div>
          <div className="text-[11px] text-emerald-200/80 mt-0.5">{activeSubline}</div>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-cream/55">Next Scheduled (IST)</div>
          <div className="text-sm font-semibold text-cream mt-1 truncate">{nextScheduled ? nextScheduled.name : 'None queued'}</div>
          <div className="text-[11px] text-sky-200/80 mt-0.5">{nextScheduled ? fmtIst(nextScheduled.starts_at) : 'Schedule an event below'}</div>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-cream/55">Scheduled / Drafts</div>
          <div className="text-sm font-semibold text-cream mt-1">{schedules.length} scheduled · {Object.keys(drafts).length} drafts</div>
          <div className="text-[11px] text-cream/55 mt-0.5">{allThemes.length} total themes in studio</div>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-cream/55">Next Automatic Event</div>
          <div className="text-sm font-semibold text-cream mt-1 truncate">{nextAutomatic ? nextAutomatic.name : 'None in 12 months'}</div>
          <div className="text-[11px] text-amber-200/80 mt-0.5">{nextAutomatic ? fmtIst(nextAutomatic.startsAt) : 'Confirm movable festival dates below'}</div>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-cream/55">Sync / Failures</div>
          <div className="text-sm font-semibold text-cream mt-1">
            {failedThemes.length > 0 ? <span className="text-red-300">{failedThemes.length} issue(s)</span> : <span className="text-emerald-200">0 failed activations</span>}
          </div>
          <div className="text-[11px] text-cream/55 mt-0.5">{history[0] ? `Last: ${String(history[0].action || '').replace(/_/g, ' ')}` : 'Fallback guarded'}</div>
        </div>
      </div>

      {/* Warnings / Active Preview Bar & Migration Readiness */}
      {(previewing || missingMigrations.length > 0) && (
        <div className="mb-5 rounded-xl border border-amber-400/30 bg-amber-500/12 px-4 py-3 text-xs flex flex-col gap-1.5 text-amber-100" data-testid="theme-migration-alert" role="status">
          {previewing && (
            <span className="inline-flex items-center gap-2">
              Preview active in this browser ({previewRoute}){pinnedB ? ` · B: ${pinnedB}` : ''}
              <button type="button" onClick={endPreview} className="underline inline-flex items-center gap-1"><X size={12} /> End preview</button>
            </span>
          )}
          {missingMigrations.length > 0 && (
            <div className="flex items-start gap-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-300" />
              <div className="space-y-1">
                <div>
                  <strong>{envInfo.key === 'production' ? 'Production Migration Required — Live Writes Disabled:' : 'Staging Migration Required — Live Writes Disabled:'}</strong> Missing {missingMigrations.join('; ')}. ({envSummary})
                </div>
                <div className="text-amber-100/85">
                  Save Draft, Publish Draft, Schedule, Rollback, and Activate Live (7-day override) are safely disabled on {envSummary} until the pending SQL migrations are installed in dependency order
                  {envInfo.key === 'production'
                    ? ' via an owner-approved Production migration package (never execute Staging SQL directly on Production).'
                    : ' (see ANTHARIKSHA_STAGING_SQL/00_README_EXECUTION_GUIDE.md / Steps 37 → 42).'}
                  {' '}<strong>Local previews</strong> (Live Session Preview, Desktop/Tablet/Mobile, Compare A | B) continue working safely in this browser.
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Library Controls: Category Tabs, Status Filter & Search ─────────────── */}
      <div className="mb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {THEME_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryFilter(c.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                categoryFilter === c.id ? 'bg-ember text-base border-ember' : 'border-cream/15 text-cream/75 hover:border-cream/35'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-cream/45" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search festival, season, campaign…"
              aria-label="Search themes"
              className="pl-8 pr-3 py-1.5 rounded-full border border-cream/15 bg-base/50 text-xs text-cream placeholder:text-cream/40 focus:outline-none focus:border-ember w-56"
            />
          </div>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 rounded-full border border-cream/15 bg-base/50 text-xs text-cream focus:outline-none focus:border-ember"
          >
            <option value="all">All statuses</option>
            <option value="active">Live now</option>
            <option value="scheduled">Scheduled</option>
            <option value="draft">Draft saved</option>
            <option value="archived">Archived / Disabled</option>
          </select>
        </div>
      </div>

      {/* ── Scrollable Theme Library Grid ─────────────────────────────────────── */}
      <div className="max-h-[290px] overflow-y-auto modal-scroll-dark pr-1 mb-7">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
          {filteredLibrary.map((p) => {
            const on = selectedSlug === p.slug;
            const st = statusOf(p.slug);
            const isFull = p.experience?.maturity === 'full_custom_layout';
            return (
              <button
                key={p.slug}
                type="button"
                onClick={() => loadPreset(p)}
                aria-pressed={on}
                className={`rounded-xl border p-3 text-left transition-all ${on ? 'border-ember bg-ember/15' : 'border-cream/10 bg-cream/[0.03] hover:border-cream/30'}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex gap-1">
                    {TOKEN_KEYS.map((k) => (
                      <span key={k} className="h-3 w-3 rounded-full border border-white/20" style={{ backgroundColor: p.tokens?.[k] }} />
                    ))}
                  </div>
                  <span className="text-[10px] font-mono text-cream/55">P{p.priority ?? 50}</span>
                </div>
                <div className="text-xs font-semibold text-cream line-clamp-1">{p.name}</div>
                <div className="text-[10.5px] text-cream/55 mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <span className="capitalize">{String(p.occasion || 'custom').replace(/_/g, ' ')}</span>
                  {isFull && <span className="text-amber-200/85">· Full Layout</span>}
                  {p.recurrence?.dateRequiresConfirmation && <span className="text-sky-200/85">· Lunar IST</span>}
                </div>
                {st.label && <div className={`mt-2 inline-block px-2 py-0.5 rounded-full text-[10px] ${st.cls}`}>{st.label}</div>}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Main Studio Split: Editor (5 cols) + Sandbox & Queues (7 cols) ───── */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-cream/10 pb-3">
            <h3 className="text-sm font-semibold text-cream flex items-center gap-2"><Palette size={15} className="text-ember" /> Customize Experience</h3>
            <div className="flex gap-1">
              {[['brand', 'Brand & Copy'], ['layout', 'Layout & Order'], ['schedule', 'Schedule (IST)']].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEditorTab(id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${editorTab === id ? 'bg-ember text-base' : 'text-cream/70 hover:text-cream'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {editorTab === 'brand' && (
            <div className="space-y-4">
              <Field label="Theme Title"><TextInput value={form.name} maxLength={80} onChange={(val) => setForm((f) => ({ ...f, name: val }))} /></Field>
              <Field label="Occasion Banner Message" hint="Plain text, up to 160 characters. Shown as a dismissible banner on every page.">
                <TextInput value={form.bannerMessage} maxLength={160} onChange={(val) => setForm((f) => ({ ...f, bannerMessage: val }))} placeholder="Optional festive or seasonal announcement" />
              </Field>
              <Field label="Hero Eyebrow / Ribbon" hint="Short line above the headline (on festival designs, the ribbon).">
                <TextInput value={form.experience.heroEyebrow} maxLength={120} onChange={(val) => updateExp({ heroEyebrow: val })} />
              </Field>
              <Field label="Hero Headline">
                <TextInput value={form.experience.heroHeadline} maxLength={120} onChange={(val) => updateExp({ heroHeadline: val })} />
              </Field>
              <Field label="Hero Subline">
                <TextArea rows={2} value={form.experience.heroSubline} maxLength={240} onChange={(val) => updateExp({ heroSubline: val })} />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Primary CTA"><TextInput value={form.experience.heroCtaPrimary} maxLength={60} onChange={(val) => updateExp({ heroCtaPrimary: val })} /></Field>
                <Field label="Secondary CTA"><TextInput value={form.experience.heroCtaSecondary} maxLength={60} onChange={(val) => updateExp({ heroCtaSecondary: val })} /></Field>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {TOKEN_KEYS.map((tok) => (
                  <div key={tok} className="rounded-lg border border-cream/15 bg-base/40 px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="capitalize text-cream/80">{tok}</span>
                      <input
                        type="color"
                        aria-label={`${tok} colour picker`}
                        value={HEX_RE.test(form.tokens[tok] || '') ? form.tokens[tok] : '#14251E'}
                        onChange={(e) => setToken(tok, e.target.value.toUpperCase())}
                        className="h-6 w-8 bg-transparent border-0 cursor-pointer"
                      />
                    </div>
                    <input
                      type="text"
                      aria-label={`${tok} hex value`}
                      value={form.tokens[tok] || ''}
                      maxLength={7}
                      onChange={(e) => setToken(tok, e.target.value.trim())}
                      className={`mt-1.5 w-full bg-transparent border-b ${HEX_RE.test(form.tokens[tok] || '') ? 'border-cream/15' : 'border-red-400'} text-cream/80 font-mono text-[11px] focus:outline-none`}
                    />
                  </div>
                ))}
              </div>
              {palette.adjustments.length > 0 && (
                <div className="rounded-lg border border-sky-400/30 bg-sky-500/10 p-3 text-[11.5px] text-sky-100 flex gap-2">
                  <Info size={14} className="shrink-0 mt-0.5" />
                  <span>Accessibility: {palette.adjustments.join(' ')}</span>
                </div>
              )}

              <div>
                <div className="text-xs text-cream/75 mb-1.5">Verified Site Photography Preset</div>
                <select
                  aria-label="Choose curated hero image"
                  value={CURATED_HERO_IMAGES.some((i) => i.url === form.heroImage) ? form.heroImage : ''}
                  onChange={(e) => setForm((f) => ({ ...f, heroImage: e.target.value || null }))}
                  className="w-full rounded-lg border border-cream/15 bg-base/60 px-3 py-2 text-xs text-cream focus:outline-none focus:border-ember"
                >
                  <option value="">Default Western Ghats Ridge</option>
                  {CURATED_HERO_IMAGES.map((img) => (
                    <option key={img.url} value={img.url}>{img.label}</option>
                  ))}
                </select>
              </div>

              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-cream/20 text-xs text-cream hover:border-ember cursor-pointer">
                <Upload size={13} /> Upload Validated Theme Asset (.json / .css / image)
                <input
                  type="file"
                  accept=".json,.css,.jpg,.jpeg,.png,.webp,application/json,text/css,image/jpeg,image/png,image/webp"
                  onChange={onUploadAsset}
                  className="hidden"
                />
              </label>
              {form.heroImage && (
                <div className="flex items-center gap-3 text-xs text-cream/70">
                  <img src={form.heroImage} alt="" className="h-12 w-20 object-cover rounded border border-cream/15" />
                  <span className="flex-1 truncate">{form.heroImage}</span>
                  <button type="button" className="link-underline text-ember" onClick={() => setForm((f) => ({ ...f, heroImage: null }))}>Remove</button>
                </div>
              )}
            </div>
          )}

          {editorTab === 'layout' && (
            <div className="space-y-4">
              <FestivalDesignFields experience={form.experience} onChange={updateExp} />
              <Field label="Hero & Page Layout Archetype">
                <select
                  value={form.experience.layoutArchetype}
                  onChange={(e) => updateExp({ layoutArchetype: e.target.value })}
                  className="w-full rounded-lg border border-cream/15 bg-base/60 px-3 py-2 text-xs text-cream focus:outline-none focus:border-ember"
                >
                  {Object.values(LAYOUT_ARCHETYPES).map((a) => (
                    <option key={a.id} value={a.id}>{a.label}</option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="SVG Artwork Motif">
                  <select
                    value={form.experience.motif}
                    onChange={(e) => updateExp({ motif: e.target.value })}
                    className="w-full rounded-lg border border-cream/15 bg-base/60 px-2.5 py-2 text-xs text-cream focus:outline-none"
                  >
                    {['none', 'christmas_tree_snow', 'snowflakes_frost', 'christmas_gold_stars', 'fireworks_dawn', 'countdown_fireworks', 'grand_holiday_combo', 'himalayan_peaks', 'pongal_harvest_kolam', 'tricolour_chakra', 'shivaratri_moon_trishul', 'holi_splashes', 'diwali_diyas_toran', 'onam_pookalam', 'monsoon_rain_cascades', 'crescent_star_lantern', 'anniversary_crest', 'sunrise_crest', 'compass_globe'].map((m) => (
                      <option key={m} value={m}>{m.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Ambient Overlay Effect">
                  <select
                    value={form.experience.animationEffect}
                    onChange={(e) => updateExp({ animationEffect: e.target.value })}
                    className="w-full rounded-lg border border-cream/15 bg-base/60 px-2.5 py-2 text-xs text-cream focus:outline-none"
                  >
                    {['none', 'snowfall', 'snowfall_heavy', 'snow_and_sparkles', 'fireworks', 'diyas', 'gold_shimmer', 'monsoon_rain', 'colour_confetti'].map((ef) => (
                      <option key={ef} value={ef}>{ef.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Card Treatment">
                  <select
                    value={form.experience.cardVariant}
                    onChange={(e) => updateExp({ cardVariant: e.target.value })}
                    className="w-full rounded-lg border border-cream/15 bg-base/60 px-2.5 py-2 text-xs text-cream focus:outline-none"
                  >
                    {['classic', 'festive_framed', 'luxury_gold_border', 'kolam_trimmed', 'tricolour_edge', 'frosted_arctic', 'rain_slate', 'kasavu_framed', 'sacred_moonlit'].map((cv) => (
                      <option key={cv} value={cv}>{cv.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Button Shape">
                  <select
                    value={form.experience.buttonVariant}
                    onChange={(e) => updateExp({ buttonVariant: e.target.value })}
                    className="w-full rounded-lg border border-cream/15 bg-base/60 px-2.5 py-2 text-xs text-cream focus:outline-none"
                  >
                    {['pill', 'ribbon_pill', 'crisp_bevel', 'ceremonial_pill', 'warm_terracotta', 'champagne_pill', 'vibrant_pill'].map((bv) => (
                      <option key={bv} value={bv}>{bv.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Festival Campaign Spotlight Title">
                <TextInput value={form.experience.campaignTitle} maxLength={140} onChange={(val) => updateExp({ campaignTitle: val })} />
              </Field>
              <Field label="Campaign Spotlight Description">
                <TextArea rows={2} value={form.experience.campaignCopy} maxLength={280} onChange={(val) => updateExp({ campaignCopy: val })} />
              </Field>

              <div>
                <div className="text-xs font-semibold text-cream mb-1.5">Homepage Section Composition &amp; Visibility</div>
                <ul className="space-y-1 max-h-52 overflow-y-auto modal-scroll-dark pr-1">
                  {form.experience.sectionOrder.filter((k) => ALL_HOME_SECTION_KEYS.includes(k)).map((secKey, idx) => {
                    const isHidden = (form.experience.hiddenSections || []).includes(secKey);
                    return (
                      <li key={secKey} className="flex items-center justify-between gap-2 rounded-lg border border-cream/10 bg-base/40 px-3 py-1.5 text-xs">
                        <span className={`capitalize ${isHidden ? 'line-through text-cream/40' : 'text-cream/90'}`}>
                          {idx + 1}. {secKey.replace(/_/g, ' ')}
                        </span>
                        <div className="flex items-center gap-1">
                          {secKey !== 'hero' && (
                            <>
                              <button type="button" onClick={() => moveSection(secKey, -1)} disabled={idx <= 1} aria-label={`Move ${secKey} up`} className="p-1 text-cream/65 hover:text-cream disabled:opacity-25"><ArrowUp size={12} /></button>
                              <button type="button" onClick={() => moveSection(secKey, 1)} disabled={idx >= form.experience.sectionOrder.length - 1} aria-label={`Move ${secKey} down`} className="p-1 text-cream/65 hover:text-cream disabled:opacity-25"><ArrowDown size={12} /></button>
                              <button type="button" onClick={() => toggleSectionVisibility(secKey)} aria-label={`Toggle ${secKey} visibility`} className={`p-1 ${isHidden ? 'text-red-300' : 'text-emerald-200'}`}>
                                <EyeOff size={12} />
                              </button>
                            </>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          )}

          {editorTab === 'schedule' && (
            <div className="space-y-4">
              <CalendarEntryEditor
                key={`${form.slug}|${calendarRows.find((c) => c.slug === form.slug)?.updated_at || 'none'}`}
                slug={form.slug}
                name={form.name || themeName(form.slug)}
                entry={calendarRows.find((c) => c.slug === form.slug) || null}
                dates={datesBySlug[form.slug] || []}
                calendarReady={calendarReady}
                isSuper={isSuper}
                busy={busy}
                nowMs={nowMs}
                act={act}
                onPreviewWindow={previewWindow}
                notes={form.recurrence?.dateRequiresConfirmation ? null : form.recurrence?.notes}
              />
              <div className="text-xs font-semibold text-cream border-t border-cream/10 pt-3">One-off schedule window</div>
              {form.recurrence?.dateRequiresConfirmation && (
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-100 space-y-2">
                  <div className="font-semibold">Movable Lunar Festival — Date Confirmation Required</div>
                  <p className="text-[11px] opacity-85">{form.recurrence.notes}</p>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={lunarConfirmed} onChange={(e) => setLunarConfirmed(e.target.checked)} />
                    <span>I have verified this year&apos;s exact Asia/Kolkata (IST) dates</span>
                  </label>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Schedule Start"><TextInput type="datetime-local" value={startsAt} onChange={setStartsAt} /></Field>
                <Field label="Expiration End" hint={`Also the end of "Activate Live" (blank: ${DEFAULT_MANUAL_DAYS} days, at most 90).`}><TextInput type="datetime-local" value={endsAt} onChange={setEndsAt} /></Field>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 -mt-2">
                <p className="text-[11px] text-cream/45">Authoritative timezone: Asia/Kolkata (IST). Times are entered in IST.</p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" onClick={previewAsScheduled} className="text-[11px] text-amber-200 underline inline-flex items-center gap-1">
                    <Eye size={12} aria-hidden="true" /> Preview as Scheduled
                  </button>
                  {form.recurrence?.mode === 'annual_fixed' && (
                    <button type="button" onClick={onAutoFillSolarWindow} className="text-[11px] text-amber-200 underline">
                      Fill Upcoming Fixed IST Dates
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <Field label="Resolution Priority (0–100)" hint="Higher priority wins when two schedules overlap.">
                  <TextInput type="number" min={0} max={100} value={String(form.priority)} onChange={(val) => setForm((f) => ({ ...f, priority: Math.max(0, Math.min(100, Number(val) || 0)) }))} />
                </Field>
                <label className="flex items-center gap-2 rounded-lg border border-cream/15 bg-base/40 px-3 py-2.5 text-xs text-cream cursor-pointer mb-1">
                  <input type="checkbox" checked={allowOverlap} onChange={(e) => setAllowOverlap(e.target.checked)} />
                  <span>Allow overlap by priority</span>
                </label>
              </div>

              {conflictAnalysis.overlaps.length > 0 && (
                <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 p-3 text-xs text-sky-100 space-y-1.5">
                  <div className="font-semibold">
                    Overlaps with: {conflictAnalysis.overlaps.map((o) => `${o.name} (P${o.priority})`).join(', ')}
                  </div>
                  <div>
                    Expected deterministic winner: <strong>{conflictAnalysis.winnerSlug}</strong>
                  </div>
                  {conflictAnalysis.combinedSuggestion && (
                    <button
                      type="button"
                      onClick={() => {
                        const combo = presetBySlug(conflictAnalysis.combinedSuggestion);
                        if (combo) loadPreset(combo);
                      }}
                      className="underline text-amber-200 font-semibold block pt-1"
                    >
                      Recommended: Switch to Christmas + New Year Grand Celebration combined theme
                    </button>
                  )}
                </div>
              )}

              <Field label="Sanitized Optional CSS Overrides" hint="Allowed: colours, borders, radii, shadows, letter-spacing, font-weight/style, text-transform. Blocked: <script>, javascript:, expression(), @import, url(), @rules, layout and visibility properties, consent/legal/sign-in selectors.">
                <TextArea rows={3} value={form.css} onChange={(val) => setForm((f) => ({ ...f, css: val }))} placeholder=":root { --anth-radius: 18px; } .btn-primary { border-radius: 12px; }" />
              </Field>
              {!cssCheck.valid && (
                <div className="rounded-lg border border-red-400/40 bg-red-500/15 p-3 text-xs text-red-200 flex gap-2" role="alert">
                  <AlertTriangle size={15} className="shrink-0" /> {cssCheck.warnings.join(' · ')}
                </div>
              )}

              {selectedRow && selectedRow.slug !== DEFAULT_THEME.slug && (
                <div className="pt-2 border-t border-cream/10 flex flex-wrap gap-2">
                  {selectedRow.status === 'archived' || selectedRow.status === 'disabled' ? (
                    <Button variant="ghost" onClick={() => onArchiveToggle('draft')} disabled={busy || publishBlockedByMigration} title={migrationBlockHint || undefined}><CheckCircle2 size={13} /> Restore Theme</Button>
                  ) : (
                    <Button variant="ghost" onClick={() => onArchiveToggle('archived')} disabled={busy || publishBlockedByMigration} title={migrationBlockHint || undefined}><Archive size={13} /> Archive Theme</Button>
                  )}
                </div>
              )}
            </div>
          )}

          {!built.ok && cssCheck.valid && (
            <div className="rounded-lg border border-red-400/40 bg-red-500/15 p-3 text-xs text-red-200" role="alert">{built.errors[0]}</div>
          )}
          {selectedRow && (
            <p className="text-[11px] text-cream/45 pt-1">
              DB status: {selectedRow.status}{selectedRow.is_active ? ' · active' : ''} · Priority {selectedRow.priority ?? 50}
              {selectedRow.updated_at ? ` · updated ${fmtIst(selectedRow.updated_at)}` : ''}
            </p>
          )}
        </div>

        {/* ── Right Column: Visual Sandbox Preview, Scheduled Queue & History ──── */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-[0.16em] text-cream/60">Experience Sandbox Preview</span>
                <select
                  aria-label="Preview destination route"
                  value={previewRoute}
                  onChange={(e) => setPreviewRoute(e.target.value)}
                  className="rounded-full border border-cream/15 bg-base/60 px-2.5 py-1 text-[11px] text-cream"
                >
                  {PREVIEW_ROUTES.map((r) => <option key={r.path} value={r.path}>{r.label}</option>)}
                </select>
              </div>
              <div className="flex gap-1.5">
                {[['desktop', Monitor], ['tablet', Tablet], ['mobile', Smartphone]].map(([k, Icon]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setDevice(k)}
                    aria-pressed={device === k}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border ${device === k ? 'bg-ember/20 border-ember text-cream' : 'border-cream/15 text-cream/65'}`}
                  >
                    <Icon size={13} /> {k}
                  </button>
                ))}
              </div>
            </div>

            {/* Real-page previews in separate windows (this browser only, nothing is published). */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]" data-testid="theme-preview-windows">
              <span className="text-cream/50 mr-1">Open real pages:</span>
              {Object.entries(PREVIEW_DEVICES).map(([k, d]) => (
                <button key={k} type="button" onClick={() => openDevicePreview(k)} disabled={busy} className="inline-flex items-center gap-1 rounded-full border border-cream/15 px-2.5 py-1 text-cream/80 hover:border-cream/40 disabled:opacity-40">
                  {d.label} {d.w}×{d.h}
                </button>
              ))}
              <button type="button" onClick={() => openComparison('live')} disabled={busy} className="inline-flex items-center gap-1 rounded-full border border-cream/15 px-2.5 py-1 text-cream/80 hover:border-cream/40 disabled:opacity-40">
                <Columns2 size={12} aria-hidden="true" /> Compare with Live Site
              </button>
              <button type="button" onClick={pinAsComparisonB} disabled={busy} className="inline-flex items-center gap-1 rounded-full border border-cream/15 px-2.5 py-1 text-cream/80 hover:border-cream/40 disabled:opacity-40">
                <Pin size={12} aria-hidden="true" /> Pin as B
              </button>
              <button type="button" onClick={() => openComparison('b')} disabled={busy || !pinnedB} className="inline-flex items-center gap-1 rounded-full border border-cream/15 px-2.5 py-1 text-cream/80 hover:border-cream/40 disabled:opacity-40">
                <Columns2 size={12} aria-hidden="true" /> Compare A | B{pinnedB ? ` (${pinnedB})` : ''}
              </button>
            </div>
            <p className="-mt-2 text-[11px] text-cream/45">Previews stay in this browser for 2 hours and never change what visitors see.</p>

            <div className={`mx-auto transition-all duration-300 ${previewFrameW} rounded-2xl overflow-hidden border border-cream/15`} style={{ backgroundColor: v['--anth-mist-50'], color: '#18201D' }} data-testid="theme-sandbox">
              {form.bannerMessage && (
                <div className="px-4 py-2 text-center text-xs font-semibold text-white" style={{ backgroundColor: v['--anth-mountain-600'] }}>{form.bannerMessage}</div>
              )}
              <ThemeHeaderStrip variant={form.experience.headerVariant} />
              {fDesign ? (
                <>
                  <div className="flex items-center justify-between gap-2 px-4 py-1.5 text-[10px] text-white/85" style={{ backgroundColor: fVars['--anth-fest-contact'] }}>
                    <span>Contact bar · phone, email &amp; socials from the CMS</span>
                    <span className="rounded-full px-2 py-0.5 font-bold text-white" style={{ backgroundColor: fVars['--anth-fest-cta'] }}>Book a Trek</span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3 text-white" style={{ backgroundColor: fVars['--anth-fest-header'] }}>
                    <span className="serif text-base font-semibold">Anthariksha Trekkers</span>
                    <span className="text-[11px] font-semibold" style={{ color: fVars['--anth-fest-highlight'] }}>Explore · Destinations · Contact</span>
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between px-5 py-3 bg-white border-b border-black/5">
                  <span className="serif text-base font-semibold" style={{ color: v['--anth-forest-900'] }}>Anthariksha Trekkers</span>
                  <span className="text-[11px] font-semibold" style={{ color: v['--anth-mountain-600'] }}>Explore · Destinations · Contact</span>
                </div>
              )}

              {fDesign && fScene && fTreat && !form.heroImage ? (
                <div data-testid="theme-sandbox-festival-hero" style={{ backgroundColor: fTreat.skyJoin }}>
                  <div
                    className={`px-6 pt-6 pb-5 ${fScene === 'split' ? 'text-left' : 'text-center'}`}
                    style={{
                      color: fTreat.ink,
                      backgroundImage: `linear-gradient(180deg, ${fTreat.compactVeil} 0, ${fTreat.compactVeil} calc(100% - 2rem), rgba(0, 0, 0, 0) 100%), linear-gradient(180deg, ${fTreat.skyTop}, ${fTreat.skyJoin})`
                    }}
                  >
                    {form.experience.heroEyebrow && (
                      <span className="inline-block rounded px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white" style={{ backgroundColor: fVars['--anth-fest-ribbon'] }}>{form.experience.heroEyebrow}</span>
                    )}
                    <div className="serif text-2xl sm:text-3xl font-semibold mt-2 leading-tight">{form.experience.heroHeadline}</div>
                    {form.experience.heroHeadlineAccent && (
                      <div className="serif text-xl sm:text-2xl font-semibold leading-tight" style={{ color: fTreat.accent }}>{form.experience.heroHeadlineAccent}</div>
                    )}
                    <p className="text-[11.5px] mt-2 opacity-90">{form.experience.heroSubline}</p>
                    {(form.experience.heroChips || []).filter(Boolean).length > 0 && (
                      <div className={`mt-3 flex flex-wrap gap-1.5 ${fScene === 'split' ? '' : 'justify-center'}`}>
                        {(form.experience.heroChips || []).filter(Boolean).map((c) => (
                          <span key={c} className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${fTreat.tone === 'dark' ? 'bg-black/40 text-white' : 'bg-white/85 text-[#14201B]'}`}>{c}</span>
                        ))}
                      </div>
                    )}
                    <div className={`mt-4 flex flex-wrap gap-2 ${fScene === 'split' ? '' : 'justify-center'}`}>
                      <span className="px-4 py-1.5 rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: fVars['--anth-fest-cta'] }}>{form.experience.heroCtaPrimary}</span>
                      {form.experience.heroCtaSecondary && (
                        <span className="px-3.5 py-1.5 rounded-full text-[11px] font-semibold border" style={{ borderColor: fTreat.ink, color: fTreat.ink }}>{form.experience.heroCtaSecondary}</span>
                      )}
                    </div>
                  </div>
                  <FestivalSceneArt design={fDesign} layout={fScene} mode="stage" palette={fPalette} sign={form.experience.signText || ''} className="block w-full h-[150px] sm:h-[200px]" />
                </div>
              ) : (
              <div
                className="p-6 text-white relative overflow-hidden"
                style={{
                  backgroundColor: rgb('--anth-c-forest-950'),
                  backgroundImage: form.heroImage ? `linear-gradient(90deg, rgba(8,18,36,.84) 0%, rgba(10,18,16,.58) 60%, rgba(10,18,16,.35) 100%), url("${encodeURI(form.heroImage)}")` : undefined,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center'
                }}
              >
                <div className={`flex ${form.experience.layoutArchetype === 'centered_celebration_countdown' ? 'flex-col items-center text-center' : 'items-center justify-between gap-4'}`}>
                  <div className="max-w-md">
                    {form.experience.heroEyebrow && (
                      <div
                        className="inline-block rounded px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-white mb-2"
                        style={{ backgroundColor: fDesign ? fVars['--anth-fest-ribbon'] : rgb('--anth-mountain-600') }}
                      >
                        {form.experience.heroEyebrow}
                      </div>
                    )}
                    <div className="serif text-2xl sm:text-3xl font-semibold mt-0.5 leading-tight">{form.experience.heroHeadline}</div>
                    {form.experience.heroHeadlineAccent && (
                      <div className="serif text-xl sm:text-2xl font-semibold leading-tight text-amber-200">{form.experience.heroHeadlineAccent}</div>
                    )}
                    <p className="text-[11.5px] text-white/85 mt-2">{form.experience.heroSubline}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <span
                        className={`px-4 py-1.5 rounded-full text-[11px] font-bold ${fDesign ? 'text-white' : 'bg-white text-[#14251E]'}`}
                        style={fDesign ? { backgroundColor: fVars['--anth-fest-cta'] } : undefined}
                      >
                        {form.experience.heroCtaPrimary}
                      </span>
                      <span className="px-3.5 py-1.5 rounded-full text-[11px] font-semibold border border-white/40 text-white">{form.experience.heroCtaSecondary}</span>
                    </div>
                    {form.experience.signText && (
                      <div className="mt-3 inline-block rounded-lg border border-amber-200/40 bg-black/45 px-3 py-1 text-[10.5px] font-semibold text-amber-100">
                        {form.experience.signText}
                      </div>
                    )}
                  </div>
                  {form.experience.motif !== 'none' && (
                    <ThemeArtworkMotif motif={form.experience.motif} className="w-24 h-24 shrink-0 text-amber-100 hidden sm:block" />
                  )}
                </div>
              </div>
              )}

              {fDesign && (
                <div className="px-4 py-3 grid grid-cols-4 gap-1.5 bg-white" data-testid="theme-sandbox-categories">
                  {festivalCategoryCards(fDesign, form.experience).map((c) => (
                    <span
                      key={`${c.label}-${c.to}`}
                      className="rounded-lg border px-1 py-1.5 text-center text-[9.5px] font-semibold leading-tight"
                      style={c.featured ? { backgroundColor: fVars['--anth-fest-cta'], borderColor: fVars['--anth-fest-cta'], color: '#FFFFFF' } : { borderColor: '#DCE3DC', color: '#14201B' }}
                    >
                      {c.label}
                    </span>
                  ))}
                </div>
              )}

              {form.experience.campaignTitle && (
                <div className="px-5 py-3 text-white text-xs flex items-center justify-between gap-2" style={{ backgroundColor: v['--anth-forest-900'] }}>
                  <div>
                    <div className="font-bold">{form.experience.campaignTitle}</div>
                    <div className="text-[10.5px] opacity-80">{form.experience.campaignCopy}</div>
                  </div>
                  <Sparkles size={16} className="shrink-0 text-amber-200" />
                </div>
              )}

              <div className="p-5 grid sm:grid-cols-2 gap-3" style={{ backgroundColor: v['--anth-sand-100'] }}>
                <div className="rounded-xl bg-white p-4 shadow-sm border border-black/10">
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: v['--anth-mountain-600'] }}>Chikkamagaluru · Western Ghats</div>
                  <div className="font-bold text-sm mt-1" style={{ color: v['--anth-forest-900'] }}>Kudremukh Peak Trek</div>
                  <span className="mt-2 inline-block rounded-full px-2.5 py-1 text-[10px] font-semibold" style={{ backgroundColor: rgb('--anth-c-mountain-100'), color: v['--anth-mountain-600'] }}>Moderate · 2D/1N</span>
                </div>
                <div className="rounded-xl bg-white p-4 shadow-sm border border-black/10">
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: v['--anth-mountain-600'] }}>Kodagu · Certified Leads</div>
                  <div className="font-bold text-sm mt-1" style={{ color: v['--anth-forest-900'] }}>Tadiandamol Ridge Camp</div>
                  <span className="mt-2 inline-block rounded-full px-2.5 py-1 text-[10px] font-semibold" style={{ backgroundColor: rgb('--anth-c-mountain-100'), color: v['--anth-mountain-600'] }}>Easy-Moderate · Weekend</span>
                </div>
              </div>
              {fDesign && (
                <div className="px-5 py-3 text-white text-xs" style={{ backgroundColor: fVars['--anth-fest-band'] }}>
                  <div className="font-semibold">Explore India by State</div>
                  <div className="text-[10.5px] text-white/80">Karnataka · Tamil Nadu · Kerala · Maharashtra · Uttarakhand · Himachal</div>
                </div>
              )}
              <div className="px-6 py-3.5 text-[11px]" style={{ backgroundColor: v['--anth-forest-900'], color: v['--anth-sand-100'] }}>
                {form.experience.footerNote || 'Footer · Privacy Policy · Terms & Conditions · Safety Guidelines'}
              </div>
            </div>
          </div>

          {/* Scheduled Timeline */}
          <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5">
            <h3 className="text-sm font-semibold text-cream flex items-center gap-2 mb-3"><CalendarClock size={15} className="text-ember" /> Scheduled themes (Asia/Kolkata IST)</h3>
            {schedules.length === 0 ? (
              <p className="text-xs text-cream/55">No themes scheduled.</p>
            ) : (
              <ul className="space-y-2">
                {schedules.map((r) => {
                  const running = Date.parse(r.starts_at) <= Date.now() && Date.now() < Date.parse(r.ends_at);
                  return (
                    <li key={r.slug} className="flex flex-wrap items-center justify-between gap-2 text-xs rounded-lg border border-cream/10 px-3 py-2">
                      <span className="text-cream">
                        <strong>{r.name}</strong> <span className="text-[10.5px] font-mono text-amber-200/90">[P{r.priority ?? 50}]</span>{' '}
                        <span className="text-cream/60">{fmtIst(r.starts_at)} → {fmtIst(r.ends_at)}</span>
                        {running && <span className="ml-2 text-emerald-200 font-semibold">running</span>}
                      </span>
                      <span className="flex items-center gap-3">
                        <button type="button" className="inline-flex items-center gap-1 text-amber-200 underline" onClick={() => previewWindow({ slug: r.slug, startsAt: r.starts_at, endsAt: r.ends_at })}>
                          <Eye size={12} aria-hidden="true" /> Preview
                        </button>
                        <button type="button" className="link-underline text-ember" onClick={() => onCancelSchedule(r)} disabled={busy}>Cancel schedule</button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Automatic festival calendar (next 12 months, IST) */}
          <UpcomingEventsList calendar={calendarWithDates} builtIn={!calendarReady} nowMs={nowMs} onPreview={previewWindow} />

          {/* Activation & Failure History */}
          <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5">
            <h3 className="text-sm font-semibold text-cream flex items-center gap-2 mb-3"><History size={15} className="text-ember" /> Activation &amp; Scheduler History</h3>
            {history.length === 0 ? (
              <p className="text-xs text-cream/55">
                {step37Ready ? 'No activation history recorded yet.' : 'Run Step 37 staging SQL to enable persistent scheduler history telemetry.'}
              </p>
            ) : (
              <ul className="space-y-1.5 max-h-52 overflow-y-auto modal-scroll-dark pr-1">
                {history.map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cream/10 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-cream">{h.theme_name}</span>{' '}
                      <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase ${h.action === 'failed' ? 'bg-red-500/20 text-red-200' : 'bg-white/10 text-amber-100'}`}>
                        {String(h.action || '').replace(/_/g, ' ')}
                      </span>
                      <span className="block text-[11px] text-cream/55 mt-0.5" data-testid="theme-history-actor">
                        {h.actor_email ? `by ${h.actor_email}` : `by ${HISTORY_SOURCE[h.trigger_source] || h.trigger_source || 'system'}`}
                        {h.window_ends_at ? ` · ${h.window_starts_at ? fmtIst(h.window_starts_at) : 'now'} → ${fmtIst(h.window_ends_at)}` : ''}
                        {h.metadata && typeof h.metadata.reason === 'string' && h.metadata.reason ? ` · “${h.metadata.reason}”` : ''}
                      </span>
                      {h.error_message && <span className="block text-[11px] text-red-200 mt-0.5">{h.error_message}</span>}
                    </div>
                    <span className="text-[11px] text-cream/55 flex items-center gap-1"><Clock size={11} /> {fmtIst(h.effective_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* ── Karnataka-First Regional Festival & Greeting Engine ─────────────── */}
      <RegionalFestivalPanel isSuper={isSuper} requestStepUp={requestStepUp} />
    </EditorShell>
  );
}

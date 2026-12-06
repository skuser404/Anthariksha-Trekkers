/**
 * Seasonal theme scheduler — pure, deterministic and Asia/Kolkata (IST) based.
 *
 * One rule set decides which theme the public site shows at a given moment.
 * The same rules run in two places:
 *   1. The database — public.get_site_theme_state() (staging step 41). That
 *      answer is authoritative: it uses the server clock and the admin's
 *      calendar, manual override and pause settings.
 *   2. The browser — resolveSiteTheme() below. It is used only to paint the
 *      right theme before the server answer arrives, or when the server is
 *      unreachable. It works from the last server state the browser saw (or the
 *      built-in calendar), never from a browser-only setting.
 * scripts/test_theme_scheduler.mjs checks both sides against the same cases.
 *
 * Precedence (highest first):
 *   1. Manual override  — mode 'manual', inside [manual_starts_at, manual_expires_at).
 *                          Always time-boxed: an expired override is ignored.
 *   2. Automatic paused — auto_paused_until in the future → default theme.
 *   3. Automatic        — the highest-priority candidate active now among
 *                          explicit schedules, time-boxed activations and
 *                          calendar occurrences. Ties: explicit before calendar,
 *                          then the later start, then slug A→Z.
 *   4. Default          — Forest Standard.
 */
import { FESTIVAL_THEME_LIBRARY } from './themeCatalog.js';

export const IST_OFFSET_MINUTES = 330;
export const SCHEDULER_TIMEZONE = 'Asia/Kolkata';
export const DEFAULT_THEME_SLUG_FOR_SCHEDULE = 'forest-standard';
export const MAX_MANUAL_DAYS = 90;
export const MAX_PAUSE_DAYS = 30;
export const MAX_EVENT_DAYS = 30;
export const NEXT_CHANGE_HORIZON_DAYS = 400;

const IST_MS = IST_OFFSET_MINUTES * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;
const HEX_RE = /^#[0-9a-f]{6}$/i;
const TOKEN_KEYS = ['primary', 'accent', 'surface', 'sand'];

const toMs = (v) => {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const n = Date.parse(v);
  return Number.isFinite(n) ? n : null;
};
const iso = (ms) => (ms == null ? null : new Date(ms).toISOString());
const clampPriority = (p, fallback = 50) => {
  const n = Number(p);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fallback;
};

/** Calendar parts of a UTC instant as seen in IST. */
export function istParts(ms) {
  const d = new Date(ms + IST_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes()
  };
}

/** UTC milliseconds of 00:00 IST on the given calendar day. */
export function istMidnightUtcMs(year, month, day) {
  return Date.UTC(year, month - 1, day, 0, 0, 0) - IST_MS;
}

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** A fixed annual date must exist in every year, so 29 February is refused. */
export function isValidFixedDate(month, day) {
  return Number.isInteger(month) && month >= 1 && month <= 12 && Number.isInteger(day) && day >= 1 && day <= DAYS_IN_MONTH[month - 1];
}

/**
 * The built-in event calendar derived from the theme catalogue. The database
 * seed in step 41 is generated from the same data (see the test that compares
 * them), so the browser and the server start from identical rules.
 *   annual_fixed     → repeats every year on month/day (IST) for durationDays
 *   confirmed_dates  → movable/lunar; active only on admin-confirmed windows
 *   manual_only      → never automatic; manual activation or schedules only
 */
export function defaultEventCalendar(library = FESTIVAL_THEME_LIBRARY) {
  return library.map((t) => {
    const r = t.recurrence || {};
    const fixed = r.mode === 'annual_fixed' && isValidFixedDate(Number(r.month), Number(r.day));
    const movable = r.mode === 'lunar_confirm';
    return {
      slug: t.slug,
      name: t.name,
      category: t.category,
      priority: clampPriority(t.priority),
      rule: fixed ? 'annual_fixed' : movable ? 'confirmed_dates' : 'manual_only',
      month: fixed ? Number(r.month) : null,
      day: fixed ? Number(r.day) : null,
      durationDays: fixed ? Math.max(1, Math.min(MAX_EVENT_DAYS, Number(r.durationDays) || 3)) : null,
      enabled: fixed || movable,
      dates: []
    };
  });
}

/** Normalises a calendar entry from the server (snake_case) or the catalogue (camelCase). */
export function normalizeCalendarEntry(e) {
  if (!e || typeof e !== 'object') return null;
  const slug = String(e.slug || '').trim();
  if (!SLUG_RE.test(slug)) return null;
  const rule = ['annual_fixed', 'confirmed_dates', 'manual_only'].includes(e.rule) ? e.rule : 'manual_only';
  const month = Number(e.month);
  const day = Number(e.day);
  const duration = Number(e.durationDays ?? e.duration_days);
  const dates = (Array.isArray(e.dates) ? e.dates : [])
    .map((d) => ({ startsAt: toMs(d?.startsAt ?? d?.starts_at), endsAt: toMs(d?.endsAt ?? d?.ends_at) }))
    .filter((d) => d.startsAt != null && d.endsAt != null && d.endsAt > d.startsAt && d.endsAt - d.startsAt <= MAX_EVENT_DAYS * DAY_MS);
  return {
    slug,
    name: e.name ? String(e.name).slice(0, 80) : slug,
    category: e.category ? String(e.category).slice(0, 32) : null,
    priority: clampPriority(e.priority),
    rule: rule === 'annual_fixed' && !isValidFixedDate(month, day) ? 'manual_only' : rule,
    month: rule === 'annual_fixed' ? month : null,
    day: rule === 'annual_fixed' ? day : null,
    durationDays: rule === 'annual_fixed' ? Math.max(1, Math.min(MAX_EVENT_DAYS, Number.isFinite(duration) ? Math.round(duration) : 3)) : null,
    enabled: e.enabled !== false,
    dates
  };
}

/**
 * Concrete [start, end) windows of one calendar entry that overlap [fromMs, toMs).
 * Annual dates start at 00:00 IST and last durationDays whole days.
 */
export function occurrencesBetween(entry, fromMs, toMsExclusive) {
  const e = normalizeCalendarEntry(entry);
  if (!e || !e.enabled) return [];
  const out = [];
  if (e.rule === 'annual_fixed') {
    const y0 = istParts(fromMs).year - 1;
    const y1 = istParts(toMsExclusive).year + 1;
    for (let y = y0; y <= y1; y += 1) {
      const start = istMidnightUtcMs(y, e.month, e.day);
      const end = start + e.durationDays * DAY_MS;
      if (end > fromMs && start < toMsExclusive) out.push({ startsAt: start, endsAt: end });
    }
  } else if (e.rule === 'confirmed_dates') {
    for (const d of e.dates) {
      if (d.endsAt > fromMs && d.startsAt < toMsExclusive) out.push({ startsAt: d.startsAt, endsAt: d.endsAt });
    }
  }
  return out.sort((a, b) => a.startsAt - b.startsAt);
}

/** Server/cached settings → one shape. Unknown values fall back to automatic. */
export function normalizeScheduleSettings(s) {
  const src = s && typeof s === 'object' ? s : {};
  const mode = src.mode === 'manual' ? 'manual' : 'automatic';
  const manualSlug = String(src.manualSlug ?? src.manual_slug ?? '').trim();
  return {
    mode,
    manualSlug: SLUG_RE.test(manualSlug) ? manualSlug : null,
    manualStartsAt: toMs(src.manualStartsAt ?? src.manual_starts_at),
    manualExpiresAt: toMs(src.manualExpiresAt ?? src.manual_expires_at),
    autoPausedUntil: toMs(src.autoPausedUntil ?? src.auto_paused_until)
  };
}

function validTokens(tokens) {
  if (!tokens || typeof tokens !== 'object' || Array.isArray(tokens)) return false;
  if (Object.keys(tokens).some((k) => !TOKEN_KEYS.includes(k))) return false;
  return TOKEN_KEYS.every((k) => HEX_RE.test(String(tokens[k] || '')));
}

/**
 * Resolves the theme for `now`. Inputs:
 *   settings — normalizeScheduleSettings() shape (or raw server/cached object)
 *   calendar — calendar entries (defaults to the built-in catalogue calendar)
 *   rows     — public site_themes rows (explicit schedules / time-boxed activations)
 * Returns { slug, source, mode, startsAt, endsAt, priority, nextChangeAt, row, candidates }.
 *   source: 'manual' | 'scheduled' | 'activation' | 'calendar' | 'paused' | 'default'
 */
export function resolveSiteTheme({ now = Date.now(), settings = null, calendar = null, rows = [] } = {}) {
  const nowMs = toMs(now) ?? Date.now();
  const st = normalizeScheduleSettings(settings);
  const cal = (Array.isArray(calendar) ? calendar : defaultEventCalendar()).map(normalizeCalendarEntry).filter(Boolean);
  const horizon = nowMs + NEXT_CHANGE_HORIZON_DAYS * DAY_MS;
  const boundaries = [];
  const addBoundary = (ms) => { if (ms != null && ms > nowMs && ms <= horizon) boundaries.push(ms); };

  // 1. Manual override (always time-boxed).
  let manual = null;
  if (st.mode === 'manual' && st.manualSlug && st.manualExpiresAt != null) {
    const start = st.manualStartsAt ?? Number.NEGATIVE_INFINITY;
    addBoundary(st.manualExpiresAt);
    if (Number.isFinite(start)) addBoundary(start);
    if (start <= nowMs && nowMs < st.manualExpiresAt) {
      manual = { slug: st.manualSlug, startsAt: Number.isFinite(start) ? start : null, endsAt: st.manualExpiresAt };
    }
  }

  // 2. Pause.
  const paused = st.autoPausedUntil != null && st.autoPausedUntil > nowMs;
  if (paused) addBoundary(st.autoPausedUntil);

  // 3. Automatic candidates.
  const candidates = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    if (!r || typeof r !== 'object' || !SLUG_RE.test(String(r.slug || ''))) continue;
    if (!validTokens(r.tokens)) continue;
    const s = toMs(r.starts_at);
    const e = toMs(r.ends_at);
    let source = null;
    if (r.status === 'scheduled' && s != null && e != null && e > s) source = 'scheduled';
    // Activations count only when time-boxed: a permanent override is not honoured.
    else if (r.status === 'active' && r.is_active === true && e != null) source = 'activation';
    if (!source) continue;
    addBoundary(s);
    addBoundary(e);
    if ((s == null || s <= nowMs) && nowMs < e) {
      candidates.push({ slug: r.slug, priority: clampPriority(r.priority), rank: 0, source, startsAt: s, endsAt: e, row: r });
    }
  }
  for (const entry of cal) {
    for (const occ of occurrencesBetween(entry, nowMs - 2 * MAX_EVENT_DAYS * DAY_MS, horizon)) {
      addBoundary(occ.startsAt);
      addBoundary(occ.endsAt);
      if (occ.startsAt <= nowMs && nowMs < occ.endsAt) {
        candidates.push({ slug: entry.slug, priority: entry.priority, rank: 1, source: 'calendar', startsAt: occ.startsAt, endsAt: occ.endsAt, row: null });
      }
    }
  }
  candidates.sort((a, b) =>
    (b.priority - a.priority)
    || (a.rank - b.rank)
    || ((b.startsAt ?? Number.NEGATIVE_INFINITY) - (a.startsAt ?? Number.NEGATIVE_INFINITY))
    || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));

  const nextChangeAt = boundaries.length ? Math.min(...boundaries) : null;
  const base = { mode: st.mode, nextChangeAt, candidates };

  if (manual) {
    return { ...base, slug: manual.slug, source: 'manual', startsAt: manual.startsAt, endsAt: manual.endsAt, priority: 100, row: null };
  }
  if (paused) {
    return { ...base, slug: DEFAULT_THEME_SLUG_FOR_SCHEDULE, source: 'paused', startsAt: null, endsAt: st.autoPausedUntil, priority: 0, row: null };
  }
  const win = candidates[0];
  if (!win) {
    return { ...base, slug: DEFAULT_THEME_SLUG_FOR_SCHEDULE, source: 'default', startsAt: null, endsAt: null, priority: 0, row: null };
  }
  return { ...base, slug: win.slug, source: win.source, startsAt: win.startsAt, endsAt: win.endsAt, priority: win.priority, row: win.row };
}

/** Upcoming calendar windows (for the Theme Studio timeline), sorted by start. */
export function upcomingCalendarWindows(calendar, now = Date.now(), days = 370) {
  const nowMs = toMs(now) ?? Date.now();
  const end = nowMs + days * DAY_MS;
  const out = [];
  for (const raw of Array.isArray(calendar) ? calendar : defaultEventCalendar()) {
    const entry = normalizeCalendarEntry(raw);
    if (!entry) continue;
    for (const occ of occurrencesBetween({ ...entry, enabled: true }, nowMs, end)) {
      out.push({ slug: entry.slug, name: entry.name, priority: entry.priority, enabled: entry.enabled, rule: entry.rule, startsAt: occ.startsAt, endsAt: occ.endsAt, runningNow: occ.startsAt <= nowMs && nowMs < occ.endsAt });
    }
  }
  return out.sort((a, b) => a.startsAt - b.startsAt || b.priority - a.priority);
}

/** Client-side checks that mirror the step 41 RPC rules (the database re-checks everything). */
export function validateManualOverride({ slug, expiresAt, startsAt = null, now = Date.now() }) {
  const errors = [];
  const nowMs = toMs(now) ?? Date.now();
  const exp = toMs(expiresAt);
  const start = toMs(startsAt);
  if (!SLUG_RE.test(String(slug || ''))) errors.push('Choose a theme to activate.');
  if (exp == null) errors.push('Manual activation needs an expiry date and time — there are no permanent overrides.');
  else if (exp <= nowMs) errors.push('The expiry must be in the future.');
  else if (exp - nowMs > MAX_MANUAL_DAYS * DAY_MS) errors.push(`Manual activation can last at most ${MAX_MANUAL_DAYS} days.`);
  if (start != null && exp != null && start >= exp) errors.push('The start must be before the expiry.');
  if (start != null && start < nowMs - 5 * 60 * 1000) errors.push('The start cannot be in the past.');
  return errors;
}

export function validatePauseUntil(until, now = Date.now()) {
  const nowMs = toMs(now) ?? Date.now();
  const u = toMs(until);
  if (u == null) return ['Choose when automatic themes should resume.'];
  if (u <= nowMs) return ['The resume time must be in the future.'];
  if (u - nowMs > MAX_PAUSE_DAYS * DAY_MS) return [`Automatic themes can be paused for at most ${MAX_PAUSE_DAYS} days.`];
  return [];
}

export function validateEventWindow({ startsAt, endsAt, now = Date.now() }) {
  const s = toMs(startsAt);
  const e = toMs(endsAt);
  const nowMs = toMs(now) ?? Date.now();
  if (s == null || e == null) return ['Enter both the start and the end (IST).'];
  if (e <= s) return ['The end must be after the start.'];
  if (e - s > MAX_EVENT_DAYS * DAY_MS) return [`A festival window can last at most ${MAX_EVENT_DAYS} days.`];
  if (e <= nowMs) return ['The window has already ended.'];
  if (s - nowMs > NEXT_CHANGE_HORIZON_DAYS * DAY_MS) return ['Confirm dates at most 400 days ahead.'];
  return [];
}

/**
 * Parses the JSON returned by public.get_site_theme_state(). Returns null when
 * the shape is wrong, so the caller falls back to local resolution.
 */
export function parseServerThemeState(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
  const eff = json.effective;
  if (!eff || typeof eff !== 'object' || !SLUG_RE.test(String(eff.slug || ''))) return null;
  const serverNow = toMs(json.server_now);
  if (serverNow == null) return null;
  const calendar = Array.isArray(json.calendar) ? json.calendar.map(normalizeCalendarEntry).filter(Boolean) : null;
  const row = json.theme_row && typeof json.theme_row === 'object' && !Array.isArray(json.theme_row) && json.theme_row.slug === eff.slug ? json.theme_row : null;
  return {
    serverNow,
    decision: {
      slug: String(eff.slug),
      source: ['manual', 'scheduled', 'activation', 'calendar', 'paused', 'default'].includes(eff.source) ? eff.source : 'default',
      startsAt: toMs(eff.starts_at),
      endsAt: toMs(eff.ends_at),
      priority: clampPriority(eff.priority, 0),
      nextChangeAt: toMs(json.next_change_at)
    },
    settings: normalizeScheduleSettings({
      mode: json.mode,
      manual_slug: json.manual?.slug,
      manual_starts_at: json.manual?.starts_at,
      manual_expires_at: json.manual?.expires_at,
      auto_paused_until: json.auto_paused_until
    }),
    calendar,
    row
  };
}

/** Plain-language explanation of a decision, for the Theme Studio. */
export function describeDecision(decision) {
  if (!decision) return 'Unknown';
  const fmt = (ms) => (ms == null ? '' : `${new Date(ms).toLocaleString('en-IN', { timeZone: SCHEDULER_TIMEZONE, dateStyle: 'medium', timeStyle: 'short' })} IST`);
  switch (decision.source) {
    case 'manual': return `Manual override until ${fmt(decision.endsAt)}`;
    case 'scheduled': return `Scheduled window until ${fmt(decision.endsAt)}`;
    case 'activation': return `Time-boxed activation until ${fmt(decision.endsAt)}`;
    case 'calendar': return `Automatic calendar event until ${fmt(decision.endsAt)}`;
    case 'paused': return `Automatic themes paused until ${fmt(decision.endsAt)}`;
    default: return 'No event active — default theme';
  }
}

export { iso as scheduleIso };

/**
 * Theme Studio — automatic + manual festival theme controls (staging step 41)
 * and the festival design fields of the editor.
 *
 *   LiveModePanel         What the public site shows now, why and until when
 *                         (server answer: public.get_site_theme_state()), with
 *                         Return to Automatic, Pause automatic themes, Restore
 *                         default and a time-boxed Manual override.
 *   CalendarEntryEditor   The selected theme in the automatic festival calendar:
 *                         on/off, priority, repeat rule, fixed IST date, or the
 *                         admin-confirmed dates of a movable festival.
 *   UpcomingEventsList    The next automatic festival windows (IST) + preview.
 *   FestivalDesignFields  Festival recipe, hero composition, copy and colours.
 *
 * Every change is a SECURITY DEFINER RPC behind step-up MFA (the Studio's
 * `act`); the database re-validates it and writes the audit log and the theme
 * history. Nothing here writes a table. Date inputs are Asia/Kolkata (IST)
 * wall-clock times, whatever time zone the admin's computer uses.
 */
import { useMemo, useState } from 'react';
import { AlertTriangle, Bot, CalendarDays, Eye, Hand, Info, Pause, RefreshCw, ShieldCheck, Trash2, Undo2 } from 'lucide-react';
import {
  DEFAULT_THEME,
  FESTIVAL_DESIGNS,
  FESTIVAL_DESIGN_IDS,
  FESTIVAL_LINKS,
  FESTIVAL_PALETTE_KEYS,
  HERO_SCENE_LAYOUTS,
  MAX_MANUAL_DAYS,
  MAX_PAUSE_DAYS,
  describeDecision,
  festivalDesignById,
  festivalPaletteVariables,
  resolveSiteTheme,
  upcomingCalendarWindows,
  validateEventWindow,
  validateManualOverride,
  validatePauseUntil
} from '../../lib/themeCore.js';
import { Button, toast } from '../editors/_shared.jsx';

const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Expiry used by "Activate Live" when no Expiration End was entered. */
export const DEFAULT_MANUAL_DAYS = 7;
const DEFAULT_PAUSE_DAYS = 3;
const HEX_RE = /^#[0-9a-f]{6}$/i;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const inputCls = 'w-full rounded-lg border border-cream/15 bg-base/60 px-2.5 py-2 text-xs text-cream placeholder:text-cream/35 focus:outline-none focus:border-ember';
const labelCls = 'block text-[10px] uppercase tracking-[0.18em] text-cream/60 mb-1.5';
const cardCls = 'rounded-xl border border-cream/10 bg-base/40 p-3.5 space-y-2.5';

// ── IST date helpers ────────────────────────────────────────────────────────
const toMs = (value) => (typeof value === 'number' ? value : Date.parse(value || ''));

/** datetime-local value that shows an instant as Asia/Kolkata wall-clock time. */
export function toIstInput(value) {
  const ms = toMs(value);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 16);
}

/** ISO instant for a datetime-local value read as Asia/Kolkata wall-clock time. */
export function fromIstInput(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(value || ''));
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])) - IST_OFFSET_MS;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function fmtIst(value) {
  const ms = toMs(value);
  if (!Number.isFinite(ms)) return '';
  return `${new Date(ms).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })} IST`;
}

const plainNoteError = (text) => (text.length > 200 || /[<>]/.test(text) ? 'Use 200 plain characters or fewer, without < or >.' : '');

// ── Live mode ───────────────────────────────────────────────────────────────
const SOURCE_TEXT = {
  calendar: 'Automatic festival calendar',
  scheduled: 'Scheduled window',
  activation: 'Time-boxed activation',
  manual: 'Manual override',
  paused: 'Automatic themes paused',
  default: 'No festival in its window'
};

function modeOf(decision) {
  if (decision.source === 'manual') return { label: 'Manual override', Icon: Hand, cls: 'border-amber-400/40 bg-amber-500/15 text-amber-100' };
  if (decision.source === 'paused') return { label: 'Automatic paused', Icon: Pause, cls: 'border-sky-400/40 bg-sky-500/15 text-sky-100' };
  return { label: 'Automatic', Icon: Bot, cls: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-100' };
}

function Tile({ title, value, sub }) {
  return (
    <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5 min-w-0">
      <div className="text-[10.5px] uppercase tracking-[0.14em] text-cream/55">{title}</div>
      <div className="text-sm font-semibold text-cream mt-1 truncate">{value}</div>
      {sub && <div className="text-[11px] text-cream/60 mt-0.5">{sub}</div>}
    </div>
  );
}

/**
 * When the public theme really changes next, and to which theme. The server's
 * next_change_at is the next boundary of any window, a safe re-check time:
 * during a manual override, a pause or a higher-priority festival nothing may
 * change then. This steps through the boundaries with the shared resolver (the
 * same rules as the database function) until the visible theme differs.
 * Returns { at, slug }, { at: null } when nothing changes, or null when it
 * cannot tell (no calendar in the answer, or too many steps).
 */
export function nextThemeChange(state, rows = [], maxSteps = 150) {
  if (!state || !state.decision || !Array.isArray(state.calendar)) return null;
  const { decision, settings, calendar } = state;
  let t = decision.nextChangeAt;
  for (let i = 0; i < maxSteps; i += 1) {
    if (t == null) return { at: null, slug: null };
    const r = resolveSiteTheme({ now: t, settings, calendar, rows: Array.isArray(rows) ? rows : [] });
    if (r.slug !== decision.slug) return { at: t, slug: r.slug };
    if (r.nextChangeAt == null || r.nextChangeAt <= t) return { at: null, slug: null };
    t = r.nextChangeAt;
  }
  return null;
}

/**
 * state      — parseServerThemeState() result, or null
 * stateIssue — 'loading' (first answer pending) | 'missing' (step 41 not installed) | 'error' | null
 * act        — the Studio's step-up + RPC runner: act({ scope, rpc, params, confirm, done, saveFirst }) → Promise<boolean>
 */
export function LiveModePanel({ state, stateIssue, stateError = null, envInfo = null, fallbackName, themeName, selected, isSuper, busy, nowMs, act, onRetry, rows = [] }) {
  const [reason, setReason] = useState('');
  const [pauseUntil, setPauseUntil] = useState(() => toIstInput(nowMs + DEFAULT_PAUSE_DAYS * DAY_MS));
  const [manualStart, setManualStart] = useState('');
  const [manualEnd, setManualEnd] = useState(() => toIstInput(nowMs + DEFAULT_MANUAL_DAYS * DAY_MS));
  const upcoming = useMemo(() => nextThemeChange(state, rows), [state, rows]);

  const envSummary = envInfo?.label ? `${envInfo.label}${envInfo.maskedRef ? ` (${envInfo.maskedRef})` : ''}` : null;

  const heading = (
    <div>
      <h3 id="theme-live-mode-title" className="text-sm font-semibold text-cream flex items-center gap-2">
        <ShieldCheck size={15} className="text-ember" aria-hidden="true" /> Live theme mode
      </h3>
      <p className="text-[11.5px] text-cream/55 mt-0.5">
        Decided on the server clock in Asia/Kolkata (IST). Visitors&apos; browsers only apply the answer.
        {envSummary ? ` · Database: ${envSummary}` : ''}
      </p>
    </div>
  );

  if (!state) {
    const isProdEnv = envInfo?.key === 'production';
    return (
      <section aria-labelledby="theme-live-mode-title" className="mb-5 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-3" data-testid="theme-live-mode">
        {heading}
        <div role="status" className={`rounded-xl border p-3 text-xs flex flex-wrap items-center gap-3 ${stateIssue === 'loading' ? 'border-cream/10 bg-cream/[0.03] text-cream/70' : 'border-amber-400/30 bg-amber-500/10 text-amber-100'}`}>
          {stateIssue === 'loading' ? <RefreshCw size={14} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />}
          <span className="flex-1 min-w-[16rem]">
            {stateIssue === 'loading'
              ? 'Checking what the public site shows now…'
              : stateIssue === 'missing'
                ? `${envSummary || 'Connected'} database does not yet expose step 41 (automatic festival scheduling / get_site_theme_state), so the live theme falls back to site_themes rules: ${fallbackName}.${isProdEnv ? ' Prepare a Production-compatible migration rather than running Staging SQL directly.' : ' Mode, pause and calendar controls appear once step 41 is applied and PostgREST schema cache is refreshed.'}${stateError ? ` (${stateError})` : ''}`
                : `The theme scheduler could not be reached just now${stateError ? ` (${stateError})` : ''}. Nothing was changed.`}
          </span>
          {onRetry && stateIssue !== 'loading' && <button type="button" onClick={onRetry} className="underline font-semibold">Retry</button>}
        </div>
      </section>
    );
  }

  const { decision, settings, serverNow } = state;
  const mode = modeOf(decision);
  const isDefault = decision.slug === DEFAULT_THEME.slug;
  const pausedActive = settings.autoPausedUntil != null && settings.autoPausedUntil > serverNow;
  const manualPending = settings.mode === 'manual' && decision.source !== 'manual'
    && settings.manualStartsAt != null && settings.manualStartsAt > serverNow
    && settings.manualExpiresAt != null && settings.manualExpiresAt > serverNow;
  const manualEnded = settings.mode === 'manual' && settings.manualExpiresAt != null && settings.manualExpiresAt <= serverNow;
  const canReturn = settings.mode === 'manual' || pausedActive;
  const note = reason.trim();
  const noteError = plainNoteError(note);

  const guard = () => {
    if (noteError) { toast(noteError, 'error'); return false; }
    return true;
  };

  const onReturn = () => guard() && act({
    scope: 'theme_mode',
    rpc: 'admin_return_theme_to_automatic',
    params: { p_reason: note || null },
    confirm: 'Return to automatic mode now?\nAny manual override or pause ends, and the festival calendar and schedules decide the theme again.',
    done: 'Automatic mode is back on.'
  });

  const onPause = (kind) => {
    if (!guard()) return;
    const until = fromIstInput(pauseUntil);
    const errs = validatePauseUntil(until, nowMs);
    if (errs.length) { toast(errs[0], 'error'); return; }
    const restore = kind === 'default';
    act({
      scope: 'theme_mode',
      rpc: restore ? 'admin_restore_default_theme' : 'admin_pause_automatic_themes',
      params: { p_until: until, p_reason: note || null },
      confirm: restore
        ? `Show the default theme (${DEFAULT_THEME.name}) until ${fmtIst(until)}?\nAny manual override ends now. Automatic festival themes resume on their own at that time.`
        : `Pause automatic festival themes until ${fmtIst(until)}?\nThe default theme shows meanwhile; a manual override still applies. Automatic themes resume on their own at that time.`,
      done: restore ? `Default theme until ${fmtIst(until)}.` : `Automatic themes paused until ${fmtIst(until)}.`
    });
  };

  const onManual = () => {
    if (!guard()) return;
    const startsAt = manualStart ? fromIstInput(manualStart) : null;
    const expiresAt = fromIstInput(manualEnd);
    const errs = validateManualOverride({ slug: selected.slug, expiresAt, startsAt, now: nowMs });
    if (errs.length) { toast(errs[0], 'error'); return; }
    act({
      scope: 'theme_activation',
      rpc: 'admin_set_theme_manual_override',
      params: { p_slug: selected.slug, p_expires_at: expiresAt, p_starts_at: startsAt, p_reason: note || null },
      saveFirst: true,
      confirm: `Manual override: show "${selected.name}" on the whole public site ${startsAt ? `from ${fmtIst(startsAt)}` : 'now'} until ${fmtIst(expiresAt)}?\nIt overrides the festival calendar and schedules. Automatic themes resume on their own at the expiry, or earlier with "Return to Automatic".`,
      done: `Manual override set: "${selected.name}" until ${fmtIst(expiresAt)}.`
    });
  };

  return (
    <section aria-labelledby="theme-live-mode-title" className="mb-5 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-4" data-testid="theme-live-mode">
      <div className="flex flex-wrap items-start justify-between gap-3">
        {heading}
        <span role="status" data-testid="theme-mode-badge" className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${mode.cls}`}>
          <mode.Icon size={13} aria-hidden="true" /> {mode.label}
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <Tile title="Showing now" value={`${themeName(decision.slug)}${isDefault ? ' (default)' : ''}`} sub={SOURCE_TEXT[decision.source] || SOURCE_TEXT.default} />
        <Tile title="Why / until" value={decision.endsAt ? fmtIst(decision.endsAt) : 'No end — fallback theme'} sub={describeDecision(decision)} />
        {upcoming ? (
          <Tile
            title="Next change"
            value={upcoming.at ? fmtIst(upcoming.at) : 'None coming up'}
            sub={upcoming.at
              ? `Switches to ${themeName(upcoming.slug)}${upcoming.slug === DEFAULT_THEME.slug ? ' (default)' : ''} without a reload.`
              : 'The current theme stays until an admin changes it.'}
          />
        ) : (
          <Tile
            title="Next re-check"
            value={decision.nextChangeAt ? fmtIst(decision.nextChangeAt) : 'None in the next 400 days'}
            sub="The site checks again then and switches, without a reload, if the answer changes."
          />
        )}
      </div>

      {(manualPending || manualEnded || (pausedActive && decision.source === 'manual')) && (
        <ul className="space-y-1 text-[11.5px] text-cream/75">
          {manualPending && (
            <li className="flex gap-2"><Info size={13} className="shrink-0 mt-0.5 text-amber-200" aria-hidden="true" />
              Manual override of &quot;{themeName(settings.manualSlug)}&quot; is set to start {fmtIst(settings.manualStartsAt)} and end {fmtIst(settings.manualExpiresAt)}.
            </li>
          )}
          {manualEnded && (
            <li className="flex gap-2"><Info size={13} className="shrink-0 mt-0.5 text-sky-200" aria-hidden="true" />
              The last manual override ended {fmtIst(settings.manualExpiresAt)}; automatic themes are back. &quot;Return to Automatic&quot; clears the record.
            </li>
          )}
          {pausedActive && decision.source === 'manual' && (
            <li className="flex gap-2"><Info size={13} className="shrink-0 mt-0.5 text-sky-200" aria-hidden="true" />
              Automatic themes are also paused until {fmtIst(settings.autoPausedUntil)}.
            </li>
          )}
        </ul>
      )}

      {!isSuper ? (
        <p className="text-[11.5px] text-cream/55">
          Only a super administrator can change the live mode, pause automatic themes or edit the festival calendar. Save a draft and use &quot;Activate Live&quot; to request approval.
        </p>
      ) : (
        <div className="space-y-3">
          <label className="block max-w-xl">
            <span className={labelCls}>Reason (optional, saved in the history)</span>
            <input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} className={inputCls} placeholder="e.g. Owner asked to keep Pongal running for the weekend" aria-invalid={Boolean(noteError)} />
          </label>
          <div className="grid gap-3 lg:grid-cols-3">
            <div className={cardCls}>
              <div className="text-xs font-semibold text-cream flex items-center gap-1.5"><Bot size={13} className="text-emerald-200" aria-hidden="true" /> Automatic</div>
              <p className="text-[11px] text-cream/55">The festival calendar and schedules decide the theme. Ends a manual override or a pause early.</p>
              <Button variant="ghost" onClick={onReturn} disabled={busy || !canReturn}><Undo2 size={13} aria-hidden="true" /> Return to Automatic</Button>
            </div>
            <div className={cardCls}>
              <div className="text-xs font-semibold text-cream flex items-center gap-1.5"><Pause size={13} className="text-sky-200" aria-hidden="true" /> Pause automatic themes</div>
              <label className="block">
                <span className={labelCls}>Resume at (IST, at most {MAX_PAUSE_DAYS} days)</span>
                <input type="datetime-local" value={pauseUntil} onChange={(e) => setPauseUntil(e.target.value)} className={inputCls} />
              </label>
              <p className="text-[11px] text-cream/55">Pause shows the default theme (a manual override still applies). Restore Default also ends the manual override.</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" onClick={() => onPause('pause')} disabled={busy}><Pause size={13} aria-hidden="true" /> Pause Automatic</Button>
                <Button variant="ghost" onClick={() => onPause('default')} disabled={busy}><RefreshCw size={13} aria-hidden="true" /> Restore Default</Button>
              </div>
            </div>
            <div className={cardCls}>
              <div className="text-xs font-semibold text-cream flex items-center gap-1.5"><Hand size={13} className="text-amber-200" aria-hidden="true" /> Manual override</div>
              <p className="text-[11px] text-cream/70 truncate">Theme: <strong className="text-cream">{selected.name}</strong> (selected in the library)</p>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className={labelCls}>Start (blank = now)</span>
                  <input type="datetime-local" value={manualStart} onChange={(e) => setManualStart(e.target.value)} className={inputCls} />
                </label>
                <label className="block">
                  <span className={labelCls}>Expires (required)</span>
                  <input type="datetime-local" value={manualEnd} onChange={(e) => setManualEnd(e.target.value)} className={inputCls} required />
                </label>
              </div>
              <p className="text-[11px] text-cream/55">At most {MAX_MANUAL_DAYS} days. There is no permanent override: automatic themes resume at the expiry.</p>
              <Button variant="ghost" onClick={onManual} disabled={busy}><Hand size={13} aria-hidden="true" /> Set Manual Override</Button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// ── Festival calendar entry for the selected theme ──────────────────────────
const RULES = [
  { value: 'annual_fixed', label: 'Same date every year (IST)' },
  { value: 'confirmed_dates', label: 'Movable — confirm each year’s dates' },
  { value: 'manual_only', label: 'Manual only (never automatic)' }
];
const maxDay = (m) => (m === 2 ? 28 : [4, 6, 9, 11].includes(m) ? 30 : 31);

function draftFrom(entry) {
  return {
    enabled: entry ? entry.enabled !== false : true,
    priority: entry ? Number(entry.priority ?? 50) : 60,
    rule: entry?.rule || 'manual_only',
    month: entry?.month ? Number(entry.month) : 1,
    day: entry?.day ? Number(entry.day) : 1,
    duration: entry?.duration_days ? Number(entry.duration_days) : 3
  };
}

function ruleSummary(d) {
  if (!d.enabled) return 'Switched off — it will not start automatically.';
  if (d.rule === 'annual_fixed') return `Every year from ${d.day} ${MONTHS[d.month - 1]} (00:00 IST) for ${d.duration} day${Number(d.duration) === 1 ? '' : 's'}, priority ${d.priority}.`;
  if (d.rule === 'confirmed_dates') return `On the dates an admin confirms each year, priority ${d.priority}.`;
  return 'Never automatically (manual override or schedule only).';
}

/**
 * Render with key={slug + entry.updated_at} so the form resets when the
 * selection or the saved entry changes.
 */
export function CalendarEntryEditor({ slug, name, entry, dates, calendarReady, isSuper, busy, nowMs, act, onPreviewWindow, notes }) {
  const [draft, setDraft] = useState(() => draftFrom(entry));
  const [win, setWin] = useState({ start: '', end: '', note: '' });
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const minute = Math.floor(nowMs / 60000) * 60000;
  const myDates = useMemo(
    () => (Array.isArray(dates) ? dates : []).slice().sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)),
    [dates]
  );
  const upcoming = useMemo(() => {
    if (!entry) return [];
    const withDates = { ...entry, dates: myDates.map((d) => ({ starts_at: d.starts_at, ends_at: d.ends_at })) };
    return upcomingCalendarWindows([withDates], minute, 400).slice(0, 2);
  }, [entry, myDates, minute]);

  if (!calendarReady) {
    return (
      <div className="rounded-xl border border-cream/12 bg-base/40 p-3.5 text-[11.5px] text-cream/60" data-testid="theme-calendar-entry">
        <div className="text-xs font-semibold text-cream flex items-center gap-1.5 mb-1"><CalendarDays size={13} className="text-ember" aria-hidden="true" /> Automatic festival calendar</div>
        Apply staging step 41 to edit the automatic calendar. Until then the site uses the built-in festival dates.
      </div>
    );
  }
  if (slug === DEFAULT_THEME.slug) {
    return (
      <div className="rounded-xl border border-cream/12 bg-base/40 p-3.5 text-[11.5px] text-cream/60" data-testid="theme-calendar-entry">
        {DEFAULT_THEME.name} is the fallback theme: it shows whenever no festival, schedule or override applies, so it has no calendar entry.
      </div>
    );
  }

  const onSave = () => {
    const p = Math.round(Number(draft.priority));
    if (!Number.isFinite(p) || p < 0 || p > 100) { toast('Priority must be between 0 and 100.', 'error'); return; }
    const params = { p_slug: slug, p_enabled: Boolean(draft.enabled), p_priority: p, p_rule: draft.rule, p_month: null, p_day: null, p_duration_days: null };
    if (draft.rule === 'annual_fixed') {
      const m = Number(draft.month);
      const d = Number(draft.day);
      const dur = Number(draft.duration);
      if (!(m >= 1 && m <= 12) || !(d >= 1 && d <= maxDay(m))) { toast('Enter a date that exists every year (29 February is not allowed).', 'error'); return; }
      if (!(Number.isInteger(dur) && dur >= 1 && dur <= 30)) { toast('A festival can last 1 to 30 days.', 'error'); return; }
      Object.assign(params, { p_month: m, p_day: d, p_duration_days: dur });
    }
    act({
      scope: 'theme_calendar',
      rpc: 'admin_update_theme_calendar_entry',
      params,
      saveFirst: !entry,
      confirm: `${entry ? 'Update' : 'Add'} "${name}" in the automatic festival calendar?\n${ruleSummary({ ...draft, priority: p })}`,
      done: `Calendar updated for "${name}".`
    });
  };

  const onConfirmDates = async () => {
    const startsAt = fromIstInput(win.start);
    const endsAt = fromIstInput(win.end);
    const errs = validateEventWindow({ startsAt, endsAt, now: nowMs });
    if (errs.length) { toast(errs[0], 'error'); return; }
    const n = win.note.trim();
    const nErr = plainNoteError(n);
    if (nErr) { toast(nErr, 'error'); return; }
    const s = Date.parse(startsAt);
    const e = Date.parse(endsAt);
    if (myDates.some((d) => Date.parse(d.starts_at) < e && s < Date.parse(d.ends_at))) {
      toast('These dates overlap dates already confirmed for this festival.', 'error');
      return;
    }
    const ok = await act({
      scope: 'theme_calendar',
      rpc: 'admin_confirm_theme_event_dates',
      params: { p_slug: slug, p_starts_at: startsAt, p_ends_at: endsAt, p_note: n || null },
      confirm: `Confirm "${name}" from ${fmtIst(startsAt)} to ${fmtIst(endsAt)}?\nThe theme starts and ends on its own at these times (server clock, IST).`,
      done: `Dates confirmed for "${name}".`
    });
    if (ok) setWin({ start: '', end: '', note: '' });
  };

  const onRemove = (d) => act({
    scope: 'theme_calendar',
    rpc: 'admin_remove_theme_event_date',
    params: { p_id: d.id },
    confirm: `Remove the confirmed dates of "${name}": ${fmtIst(d.starts_at)} → ${fmtIst(d.ends_at)}?`,
    done: 'Confirmed dates removed.'
  });

  const savedRule = entry?.rule || null;
  const disabled = busy || !isSuper;
  return (
    <div className="rounded-xl border border-cream/12 bg-base/40 p-3.5 space-y-3" data-testid="theme-calendar-entry">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-cream flex items-center gap-1.5"><CalendarDays size={13} className="text-ember" aria-hidden="true" /> Automatic festival calendar</div>
        <span className={`rounded-full px-2 py-0.5 text-[10px] ${entry ? (entry.enabled ? 'bg-emerald-400/15 text-emerald-200' : 'bg-cream/10 text-cream/60') : 'bg-cream/10 text-cream/60'}`}>
          {entry ? `${entry.enabled ? 'On' : 'Off'} · ${RULES.find((r) => r.value === entry.rule)?.label || entry.rule} · P${entry.priority}` : 'Not in the calendar'}
        </span>
      </div>
      {notes && <p className="text-[11px] text-amber-100/80">{notes}</p>}

      <div className="grid grid-cols-2 gap-2.5">
        <label className="block col-span-2">
          <span className={labelCls}>Repeat rule</span>
          <select value={draft.rule} onChange={(e) => set({ rule: e.target.value })} className={inputCls} disabled={!isSuper}>
            {RULES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </label>
        {draft.rule === 'annual_fixed' && (
          <>
            <label className="block">
              <span className={labelCls}>Month</span>
              <select value={draft.month} onChange={(e) => set({ month: Number(e.target.value) })} className={inputCls} disabled={!isSuper}>
                {MONTHS.map((mName, i) => <option key={mName} value={i + 1}>{mName}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className={labelCls}>Day</span>
                <input type="number" min={1} max={maxDay(Number(draft.month))} value={draft.day} onChange={(e) => set({ day: e.target.value })} className={inputCls} disabled={!isSuper} />
              </label>
              <label className="block">
                <span className={labelCls}>Days</span>
                <input type="number" min={1} max={30} value={draft.duration} onChange={(e) => set({ duration: e.target.value })} className={inputCls} disabled={!isSuper} />
              </label>
            </div>
          </>
        )}
        <label className="block">
          <span className={labelCls}>Priority (0–100)</span>
          <input type="number" min={0} max={100} value={draft.priority} onChange={(e) => set({ priority: e.target.value })} className={inputCls} disabled={!isSuper} />
        </label>
        <label className="flex items-center gap-2 self-end rounded-lg border border-cream/15 bg-base/40 px-3 py-2 text-xs text-cream cursor-pointer">
          <input type="checkbox" checked={draft.enabled} onChange={(e) => set({ enabled: e.target.checked })} disabled={!isSuper} />
          <span>Start automatically</span>
        </label>
      </div>
      <p className="text-[11px] text-cream/55">{ruleSummary(draft)} When two festivals overlap, the higher priority shows.</p>
      {isSuper && (
        <Button variant="ghost" onClick={onSave} disabled={disabled}><CalendarDays size={13} aria-hidden="true" /> {entry ? 'Save Calendar Entry' : 'Add to Calendar'}</Button>
      )}

      {upcoming.length > 0 && (
        <ul className="space-y-1.5 border-t border-cream/10 pt-2.5">
          {upcoming.map((w) => (
            <li key={w.startsAt} className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-cream/75">
              <span>
                {w.runningNow ? 'Running now' : 'Next'}: {fmtIst(w.startsAt)} → {fmtIst(w.endsAt)}
                {!entry?.enabled && <span className="text-cream/45"> (switched off)</span>}
              </span>
              <button type="button" onClick={() => onPreviewWindow(w)} className="inline-flex items-center gap-1 text-amber-200 underline"><Eye size={12} aria-hidden="true" /> Preview this window</button>
            </li>
          ))}
        </ul>
      )}

      {savedRule === 'confirmed_dates' && (
        <div className="space-y-2 border-t border-cream/10 pt-2.5">
          <div className="text-[11px] font-semibold text-cream/85">Confirmed dates (movable festival)</div>
          {myDates.length === 0 ? (
            <p className="text-[11px] text-amber-100/85">No dates confirmed yet, so this festival will not start automatically.</p>
          ) : (
            <ul className="space-y-1">
              {myDates.map((d) => {
                const ended = Date.parse(d.ends_at) <= nowMs;
                return (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cream/10 px-2.5 py-1.5 text-[11.5px]">
                    <span className={ended ? 'text-cream/45' : 'text-cream/85'}>
                      {fmtIst(d.starts_at)} → {fmtIst(d.ends_at)}{d.note ? ` · ${d.note}` : ''}{ended ? ' (ended)' : ''}
                    </span>
                    {isSuper && (
                      <button type="button" onClick={() => onRemove(d)} disabled={busy} className="inline-flex items-center gap-1 text-red-200 underline disabled:opacity-40">
                        <Trash2 size={12} aria-hidden="true" /> Remove
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {isSuper && (
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className={labelCls}>Starts (IST)</span>
                <input type="datetime-local" value={win.start} onChange={(e) => setWin((w) => ({ ...w, start: e.target.value }))} className={inputCls} />
              </label>
              <label className="block">
                <span className={labelCls}>Ends (IST)</span>
                <input type="datetime-local" value={win.end} onChange={(e) => setWin((w) => ({ ...w, end: e.target.value }))} className={inputCls} />
              </label>
              <label className="block col-span-2">
                <span className={labelCls}>Source / note (optional)</span>
                <input value={win.note} maxLength={200} onChange={(e) => setWin((w) => ({ ...w, note: e.target.value }))} className={inputCls} placeholder="e.g. Verified against the official holiday list" />
              </label>
              <div className="col-span-2">
                <Button variant="ghost" onClick={onConfirmDates} disabled={busy}><CalendarDays size={13} aria-hidden="true" /> Confirm Dates</Button>
              </div>
            </div>
          )}
        </div>
      )}
      {draft.rule === 'confirmed_dates' && savedRule !== 'confirmed_dates' && (
        <p className="text-[11px] text-cream/55">Save the rule first; then confirm this year&apos;s dates here.</p>
      )}
    </div>
  );
}

// ── Upcoming automatic events ───────────────────────────────────────────────
function beats(a, b) {
  if (a.priority !== b.priority) return a.priority > b.priority;
  if (a.startsAt !== b.startsAt) return a.startsAt > b.startsAt;
  return a.slug < b.slug;
}

/** calendar: entries with dates (null → the built-in calendar). */
export function UpcomingEventsList({ calendar, builtIn, nowMs, onPreview, limit = 10 }) {
  const minute = Math.floor(nowMs / 60000) * 60000;
  const items = useMemo(() => {
    const all = upcomingCalendarWindows(calendar, minute, 370).filter((w) => w.enabled);
    return all.slice(0, limit).map((w) => {
      const winner = all.find((o) => o !== w && o.startsAt < w.endsAt && w.startsAt < o.endsAt && beats(o, w));
      return { ...w, shadowedBy: winner || null };
    });
  }, [calendar, minute, limit]);
  return (
    <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5" data-testid="theme-upcoming-events">
      <h3 className="text-sm font-semibold text-cream flex items-center gap-2 mb-1"><CalendarDays size={15} className="text-ember" aria-hidden="true" /> Automatic festival calendar — next 12 months (IST)</h3>
      <p className="text-[11px] text-cream/50 mb-3">
        {builtIn ? 'Built-in festival dates (staging step 41 not installed). ' : ''}Movable festivals appear once their dates are confirmed. Preview shows the theme as visitors will see it; nothing is published.
      </p>
      {items.length === 0 ? (
        <p className="text-xs text-cream/55">No automatic events in the next 12 months.</p>
      ) : (
        <ul className="space-y-1.5 max-h-64 overflow-y-auto modal-scroll-dark pr-1">
          {items.map((w) => (
            <li key={`${w.slug}-${w.startsAt}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cream/10 px-3 py-2 text-xs">
              <span className="text-cream min-w-0">
                <strong>{w.name}</strong> <span className="text-[10.5px] font-mono text-amber-200/90">[P{w.priority}]</span>{' '}
                <span className="text-cream/60">{fmtIst(w.startsAt)} → {fmtIst(w.endsAt)}</span>
                {w.runningNow && <span className="ml-2 text-emerald-200 font-semibold">running</span>}
                {w.shadowedBy && <span className="block text-[10.5px] text-cream/45">While it overlaps {w.shadowedBy.name}, {w.shadowedBy.name} shows (priority {w.shadowedBy.priority}).</span>}
              </span>
              <button type="button" onClick={() => onPreview(w)} className="inline-flex items-center gap-1 text-amber-200 underline"><Eye size={12} aria-hidden="true" /> Preview</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ── Festival design fields (editor, Layout tab) ─────────────────────────────
const SCENE_LABELS = {
  off: 'Photo hero (festival colours, header and sections only)',
  split: 'Split — text left, artwork right',
  centered: 'Centred — artwork on both sides',
  panorama: 'Panorama — text above a wide scene'
};
const PALETTE_LABELS = { header: 'Header bar', cta: 'Buttons', highlight: 'Highlight', band: 'State band', ribbon: 'Ribbon' };
const PALETTE_VARS = { header: '--anth-fest-header', cta: '--anth-fest-cta', highlight: '--anth-fest-highlight', band: '--anth-fest-band', ribbon: '--anth-fest-ribbon' };
const LINK_OPTIONS = [
  ['/explore', 'Explore treks'],
  ['/experiences', 'All experiences'],
  ['/destinations', 'Destinations'],
  ['/offers', 'Offers'],
  [FESTIVAL_LINKS.treks, 'Treks in India'],
  [FESTIVAL_LINKS.weekend, 'Weekend trips'],
  [FESTIVAL_LINKS.easyTreks, 'Easy / family treks'],
  [FESTIVAL_LINKS.sunrise, 'Sunrise treks'],
  [FESTIVAL_LINKS.camping, 'Camping'],
  [FESTIVAL_LINKS.homestays, 'Homestays'],
  [FESTIVAL_LINKS.heritage, 'Heritage & sightseeing'],
  [FESTIVAL_LINKS.international, 'International'],
  ['/tamil-nadu', 'Tamil Nadu'],
  ['/kerala', 'Kerala'],
  ['/maharashtra', 'Maharashtra'],
  ['/andhra-pradesh', 'Andhra Pradesh'],
  [FESTIVAL_LINKS.custom, 'Plan a custom trip (contact)']
];

function LinkSelect({ label, value, onChange, allowEmpty = false }) {
  const known = LINK_OPTIONS.some(([v]) => v === value);
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      <select value={value || ''} onChange={(e) => onChange(e.target.value)} className={inputCls}>
        {allowEmpty && <option value="">None</option>}
        {!known && value && <option value={value}>Current: {value}</option>}
        {LINK_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

export function FestivalDesignFields({ experience, onChange }) {
  const exp = experience || {};
  const design = festivalDesignById(exp.festivalDesign);
  const palette = design ? { ...design.palette, ...(exp.palette || {}) } : null;
  const paletteValid = Boolean(palette) && FESTIVAL_PALETTE_KEYS.every((k) => HEX_RE.test(String(palette[k] || '')));
  const applied = paletteValid ? festivalPaletteVariables(palette) : {};
  const adjusted = paletteValid
    ? FESTIVAL_PALETTE_KEYS.filter((k) => applied[PALETTE_VARS[k]] && applied[PALETTE_VARS[k]].toUpperCase() !== String(palette[k]).toUpperCase())
    : [];
  const chips = [0, 1, 2, 3].map((i) => (Array.isArray(exp.heroChips) && typeof exp.heroChips[i] === 'string' ? exp.heroChips[i] : ''));

  const pickDesign = (id) => {
    const d = festivalDesignById(id);
    onChange({
      festivalDesign: d ? id : '',
      palette: d ? { ...d.palette } : null,
      heroScene: d ? (exp.festivalDesign && HERO_SCENE_LAYOUTS.includes(exp.heroScene) ? exp.heroScene : 'split') : 'off'
    });
  };
  const setChip = (i, value) => {
    const next = [...chips];
    next[i] = value;
    onChange({ heroChips: next });
  };
  const setColour = (k, value) => onChange({ palette: { ...palette, [k]: value } });

  return (
    <div className="rounded-xl border border-amber-300/20 bg-amber-200/[0.04] p-3.5 space-y-3" data-testid="theme-festival-fields">
      <div>
        <div className="text-xs font-semibold text-cream">Festival look (whole public site)</div>
        <p className="text-[11px] text-cream/55 mt-0.5">Header, contact bar, hero artwork, buttons, category cards, state band and footer follow the recipe. All artwork is original vector drawing; no prices or offers are added.</p>
      </div>
      <label className="block">
        <span className={labelCls}>Festival Design</span>
        <select value={exp.festivalDesign || ''} onChange={(e) => pickDesign(e.target.value)} className={inputCls}>
          <option value="">None — standard site in the theme colours</option>
          {FESTIVAL_DESIGN_IDS.map((id) => <option key={id} value={id}>{FESTIVAL_DESIGNS[id].label}</option>)}
        </select>
      </label>
      {design && (
        <>
          <label className="block">
            <span className={labelCls}>Hero Composition</span>
            <select value={exp.heroScene || 'off'} onChange={(e) => onChange({ heroScene: e.target.value })} className={inputCls}>
              {HERO_SCENE_LAYOUTS.map((l) => <option key={l} value={l}>{SCENE_LABELS[l] || l}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="block">
              <span className={labelCls}>Headline Accent Line</span>
              <input value={exp.heroHeadlineAccent || ''} maxLength={120} onChange={(e) => onChange({ heroHeadlineAccent: e.target.value })} className={inputCls} />
            </label>
            <label className="block">
              <span className={labelCls}>Sign Text on Artwork</span>
              <input value={exp.signText || ''} maxLength={60} onChange={(e) => onChange({ signText: e.target.value })} className={inputCls} placeholder="e.g. Happy Pongal" />
            </label>
            <label className="block">
              <span className={labelCls}>Featured Category Card</span>
              <input value={exp.featuredCategoryLabel || ''} maxLength={40} onChange={(e) => onChange({ featuredCategoryLabel: e.target.value })} className={inputCls} />
            </label>
            <LinkSelect label="Primary Button Link" value={exp.heroCtaPrimaryTo} onChange={(v) => onChange({ heroCtaPrimaryTo: v })} />
          </div>
          <fieldset>
            <legend className={labelCls}>Hero Chips (up to 4, 32 characters each)</legend>
            <div className="grid grid-cols-2 gap-2">
              {chips.map((c, i) => (
                <input key={`chip-${i + 1}`} value={c} maxLength={32} onChange={(e) => setChip(i, e.target.value)} className={inputCls} aria-label={`Hero chip ${i + 1}`} />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className={labelCls}>Festival Colours</legend>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {FESTIVAL_PALETTE_KEYS.map((k) => {
                const val = String(palette[k] || '');
                const ok = HEX_RE.test(val);
                return (
                  <div key={k} className="rounded-lg border border-cream/15 bg-base/40 px-2.5 py-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-cream/80">{PALETTE_LABELS[k]}</span>
                      <input type="color" aria-label={`${PALETTE_LABELS[k]} colour picker`} value={ok ? val : '#000000'} onChange={(e) => setColour(k, e.target.value.toUpperCase())} className="h-6 w-8 bg-transparent border-0 cursor-pointer" />
                    </div>
                    <input
                      type="text"
                      aria-label={`${PALETTE_LABELS[k]} hex value`}
                      value={val}
                      maxLength={7}
                      onChange={(e) => setColour(k, e.target.value.trim())}
                      className={`mt-1 w-full bg-transparent border-b ${ok ? 'border-cream/15' : 'border-red-400'} text-cream/80 font-mono text-[11px] focus:outline-none`}
                    />
                  </div>
                );
              })}
            </div>
            <button type="button" onClick={() => onChange({ palette: { ...design.palette } })} className="mt-2 text-[11px] text-amber-200 underline">Reset to the design&apos;s colours</button>
          </fieldset>
          {!paletteValid && (
            <p className="text-[11px] text-red-200" role="alert">Every colour must be #RRGGBB; until then the design&apos;s own colours are used.</p>
          )}
          {adjusted.length > 0 && (
            <div className="rounded-lg border border-sky-400/30 bg-sky-500/10 p-2.5 text-[11px] text-sky-100 flex gap-2" role="note">
              <Info size={13} className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Adjusted on the live site so white text stays readable: {adjusted.map((k) => `${PALETTE_LABELS[k]} → ${applied[PALETTE_VARS[k]]}`).join(', ')}.
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

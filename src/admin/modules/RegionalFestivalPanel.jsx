import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCircle2, Database, Eye, Globe2, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import {
  FESTIVAL_REGIONS,
  REGIONAL_FESTIVALS,
  SUPPORTED_LANGUAGES,
  clearLocalRegionalOverrides,
  getLocalRegionalOverrides,
  mergeRegionalFestivals,
  resolveRegionalExperience,
  saveLocalRegionalOverrides,
  validateRegionalFestivalDraft
} from '../../lib/regionalFestivals.js';
import { FESTIVAL_BY_SLUG } from '../../lib/themeCatalog.js';
import FestivalGreetingRotator from '../../components/FestivalGreetingRotator.jsx';
import { Button, toast } from '../editors/_shared.jsx';
import { platformClient } from '../../services/platform/platformClient.js';

const VALID_THEME_SLUGS = new Set(['forest-standard', ...Object.keys(FESTIVAL_BY_SLUG)]);
const DB_SELECT_COLS = 'id, name, local_name, states, region_label, language, date_mode, month, day, duration_days, start_date, end_date, date_notes, greetings, theme_slug, festival_design, accent_palette, hero_image, cultural_note, priority, enabled';

const SIM_DATES = [
  { label: 'Today (Live)', iso: '' },
  { label: '14 Jan 2027 (Sankranti / Pongal)', iso: '2027-01-14T10:00:00+05:30' },
  { label: '1 Nov 2026 (Kannada Rajyotsava)', iso: '2026-11-01T10:00:00+05:30' },
  { label: '25 Dec 2026 (Christmas)', iso: '2026-12-25T10:00:00+05:30' },
  { label: '10 Feb 2027 (No Festival — Default)', iso: '2027-02-10T10:00:00+05:30' }
];

const inputCls = 'w-full rounded-lg border border-cream/15 bg-base/60 px-2.5 py-2 text-xs text-cream placeholder:text-cream/35 focus:outline-none focus:border-ember';
const labelCls = 'block text-[10px] uppercase tracking-[0.16em] text-cream/60 mb-1';

/**
 * Admin panel for the Karnataka-first Regional Festival & Cultural Experience
 * Engine. Embedded inside Theme Studio so admins can inspect, configure,
 * preview (with date/region simulation), enable/disable, and reset regional
 * festivals without modifying code.
 *
 * Persists locally in browser preview immediately; writes to PostgreSQL via
 * MFA-guarded `admin_upsert_site_regional_festival` once owner executes SQL 119.
 */
export default function RegionalFestivalPanel({ isSuper = false, requestStepUp = null }) {
  const [dbOverrides, setDbOverrides] = useState([]);
  const [dbStatus, setDbStatus] = useState('loading'); // 'loading' | 'ready' | 'missing_table' | 'error'
  const [overrides, setOverrides] = useState(() => getLocalRegionalOverrides());
  const [regionFilter, setRegionFilter] = useState('ALL');
  const [simRegion, setSimRegion] = useState('ALL_INDIA');
  const [simDateIso, setSimDateIso] = useState('2027-01-14T10:00:00+05:30');
  const [selectedId, setSelectedId] = useState('ka-makara-sankranti');
  const [saving, setSaving] = useState(false);

  const loadDbFestivals = useCallback(async () => {
    if (!platformClient.isConfigured?.()) {
      setDbStatus('missing_table');
      return;
    }
    try {
      const res = await platformClient.repository.list('site_regional_festivals', { select: DB_SELECT_COLS, limit: 150 });
      if (res?.error) {
        const msg = `${res.error.code || ''} ${res.error.message || ''}`;
        if (/PGRST20[245]|42P01|does not exist/i.test(msg)) setDbStatus('missing_table');
        else setDbStatus('error');
        setDbOverrides([]);
        return;
      }
      setDbOverrides(Array.isArray(res?.data) ? res.data : []);
      setDbStatus('ready');
    } catch (e) {
      const msg = String(e?.message || e || '');
      setDbStatus(/PGRST20[245]|42P01|does not exist/i.test(msg) ? 'missing_table' : 'error');
      setDbOverrides([]);
    }
  }, []);

  useEffect(() => { loadDbFestivals(); }, [loadDbFestivals]);

  const dbIdSet = useMemo(() => new Set(dbOverrides.map((d) => d.id)), [dbOverrides]);
  const localIdSet = useMemo(() => new Set(overrides.map((o) => o.id)), [overrides]);
  const merged = useMemo(
    () => mergeRegionalFestivals(mergeRegionalFestivals(REGIONAL_FESTIVALS, dbOverrides), overrides),
    [dbOverrides, overrides]
  );
  const allFestivalIds = useMemo(() => new Set(merged.map((f) => f.id)), [merged]);
  const getSourceBadge = (id) => {
    if (localIdSet.has(id)) return { label: 'Local preview', cls: 'bg-amber-500/15 text-amber-200 border-amber-400/35' };
    if (dbIdSet.has(id)) return { label: 'Saved in DB', cls: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35' };
    return { label: 'Built-in', cls: 'bg-cream/10 text-cream/70 border-cream/15' };
  };

  const visibleList = useMemo(() => {
    if (regionFilter === 'ALL') return merged;
    return merged.filter((f) => f.states.includes(regionFilter));
  }, [merged, regionFilter]);

  const selected = useMemo(
    () => merged.find((f) => f.id === selectedId) || merged[0],
    [merged, selectedId]
  );

  const [draft, setDraft] = useState(() => ({
    ...selected,
    greetingsText: (selected?.greetings || []).map((g) => g.text).join('\n')
  }));

  const pickFestival = (f) => {
    setSelectedId(f.id);
    setDraft({
      ...f,
      greetingsText: (f.greetings || []).map((g) => g.text).join('\n')
    });
  };

  const simExp = useMemo(
    () =>
      resolveRegionalExperience({
        now: simDateIso ? Date.parse(simDateIso) : Date.now(),
        region: simRegion,
        festivals: merged
      }),
    [simDateIso, simRegion, merged]
  );

  const toggleState = (stateId) => {
    setDraft((d) => {
      const next = d.states.includes(stateId)
        ? d.states.filter((s) => s !== stateId)
        : [...d.states, stateId];
      return { ...d, states: next };
    });
  };

  const buildCleanDraft = () => {
    const greetings = String(draft.greetingsText || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((text) => ({ text, lang: draft.language || 'en', regionLabel: draft.regionLabel || 'Karnataka' }));
    return {
      ...draft,
      greetings,
      priority: Math.max(0, Math.min(100, Number(draft.priority) || 0)),
      startDate: draft.startDate || null,
      endDate: draft.endDate || null
    };
  };

  const onSaveLocalPreview = () => {
    const clean = buildCleanDraft();
    const errs = validateRegionalFestivalDraft(clean, {
      validThemeSlugs: VALID_THEME_SLUGS,
      existingIds: allFestivalIds,
      editingId: selectedId
    });
    if (errs.length) {
      toast(errs[0], 'error');
      return;
    }
    const nextOverrides = [
      ...overrides.filter((o) => o.id !== clean.id),
      clean
    ];
    if (saveLocalRegionalOverrides(nextOverrides)) {
      setOverrides(nextOverrides);
      toast(`Saved local preview for "${clean.name}". Live DB unchanged until SQL 119 is applied.`);
    } else {
      toast('Could not save local preview in this browser.', 'error');
    }
  };

  const onSaveDatabase = async () => {
    if (!isSuper) {
      toast('Only a super administrator can persist regional festivals to the database.', 'error');
      return;
    }
    const clean = buildCleanDraft();
    const errs = validateRegionalFestivalDraft(clean, {
      validThemeSlugs: VALID_THEME_SLUGS,
      existingIds: allFestivalIds,
      editingId: selectedId
    });
    if (errs.length) {
      toast(errs[0], 'error');
      return;
    }
    setSaving(true);
    try {
      if (typeof requestStepUp === 'function') await requestStepUp('theme_calendar');
      await platformClient.repository.rpc('admin_upsert_site_regional_festival', {
        p_payload: {
          id: clean.id,
          name: clean.name,
          local_name: clean.localName,
          states: clean.states,
          region_label: clean.regionLabel,
          language: clean.language,
          date_mode: clean.dateMode,
          month: clean.month,
          day: clean.day,
          duration_days: clean.durationDays,
          start_date: clean.startDate,
          end_date: clean.endDate,
          date_notes: clean.dateNotes,
          greetings: clean.greetings,
          theme_slug: clean.themeSlug,
          festival_design: clean.festivalDesign,
          accent_palette: clean.accentPalette,
          hero_image: clean.heroImage,
          cultural_note: clean.culturalNote,
          priority: clean.priority,
          enabled: clean.enabled
        }
      });
      // Clear local preview override for this ID once DB save succeeds so DB truth is shown cleanly.
      const remaining = overrides.filter((o) => o.id !== clean.id);
      if (remaining.length !== overrides.length) {
        saveLocalRegionalOverrides(remaining);
        setOverrides(remaining);
      }
      await loadDbFestivals();
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('anth:regional-festivals-changed'));
      toast(`Saved "${clean.name}" to site_regional_festivals and reloaded from DB.`);
    } catch (e) {
      const msg = String(e?.message || e || '');
      if (/PGRST202|42883|42P01|does not exist/i.test(msg)) {
        toast('Optional SQL 119 (site_regional_festivals) is not installed yet. Local preview remains available.', 'error');
      } else {
        toast(msg || 'Database save failed.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const onResetDefaults = () => {
    clearLocalRegionalOverrides();
    setOverrides([]);
    const base = REGIONAL_FESTIVALS.find((f) => f.id === selectedId) || REGIONAL_FESTIVALS[0];
    pickFestival(base);
    toast('Restored built-in Karnataka-first regional festival defaults (local overrides cleared).');
  };

  return (
    <section
      data-testid="regional-festival-panel"
      aria-labelledby="regional-fest-title"
      className="mt-6 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="regional-fest-title" className="text-sm font-semibold text-cream flex items-center gap-2">
            <Globe2 size={15} className="text-ember" aria-hidden="true" />
            Regional Festival &amp; Greeting Engine (Pan-India Default · Karnataka Listed First)
          </h3>
          <p className="text-[11.5px] text-cream/60 mt-0.5 max-w-2xl">
            Manage festivals across {FESTIVAL_REGIONS.length - 1} Indian states/regions ({merged.length} entries). Visitors start in neutral Pan-India context until they select a region. Movable lunar dates stay unscheduled until confirmed in IST.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            data-testid="regional-festival-db-status"
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] ${
              dbStatus === 'ready'
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-100'
                : dbStatus === 'error'
                  ? 'bg-red-500/15 border-red-400/35 text-red-100'
                  : 'bg-cream/10 border-cream/20 text-cream/75'
            }`}
          >
            <Database size={12} aria-hidden="true" />
            {dbStatus === 'loading' && 'Checking DB…'}
            {dbStatus === 'ready' && `DB synced (${dbOverrides.length} saved)`}
            {dbStatus === 'missing_table' && 'SQL 119 not installed — built-in + preview'}
            {dbStatus === 'error' && 'DB read unavailable — built-in active'}
          </span>
          {overrides.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/35 px-3 py-1 text-[11px] text-amber-100">
              {overrides.length} local preview override{overrides.length === 1 ? '' : 's'}
            </span>
          )}
          <Button variant="ghost" onClick={onResetDefaults}>
            <RotateCcw size={13} aria-hidden="true" /> Restore Defaults
          </Button>
        </div>
      </div>

      {/* Live Typewriter Greeting Simulator */}
      <div className="rounded-xl border border-cream/10 bg-base/45 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-cream flex items-center gap-1.5">
            <Eye size={13} className="text-amber-200" aria-hidden="true" /> Live Greeting Sequence Simulator
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Simulate date"
              value={simDateIso}
              onChange={(e) => setSimDateIso(e.target.value)}
              className="rounded-full border border-cream/15 bg-base/80 px-3 py-1 text-[11px] text-cream"
            >
              {SIM_DATES.map((d) => <option key={d.label} value={d.iso}>{d.label}</option>)}
            </select>
            <select
              aria-label="Simulate region"
              value={simRegion}
              onChange={(e) => setSimRegion(e.target.value)}
              className="rounded-full border border-cream/15 bg-base/80 px-3 py-1 text-[11px] text-cream"
            >
              {FESTIVAL_REGIONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </div>
        </div>

        {simExp.hasActiveFestival ? (
          <FestivalGreetingRotator
            greetings={simExp.greetings}
            region={simRegion}
            onRegionChange={setSimRegion}
            variant="preview"
            showRegionSwitcher
          />
        ) : (
          <div className="rounded-xl border border-cream/10 bg-base/60 px-4 py-3 text-xs text-cream/65 flex items-center gap-2">
            <CheckCircle2 size={14} className="text-emerald-300 shrink-0" aria-hidden="true" />
            No active festival on this date — the website cleanly displays the standard Anthariksha Forest theme with zero clutter.
          </div>
        )}
        <div className="text-[11px] text-cream/55">
          Active count: <strong>{simExp.activeFestivals.length}</strong>
          {simExp.activeFestivals.length > 0 && ` · Order: ${simExp.activeFestivals.map((f) => `${f.name} (${f.regionLabel})`).join(' → ')}`}
        </div>
      </div>

      {/* Festival List + Editor */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-2.5">
          <div className="flex items-center gap-2">
            <select
              aria-label="Filter festivals by region"
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="w-full rounded-lg border border-cream/15 bg-base/60 px-3 py-2 text-xs text-cream"
            >
              <option value="ALL">All States &amp; Regions ({merged.length})</option>
              {FESTIVAL_REGIONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </div>

          <ul className="max-h-80 overflow-y-auto modal-scroll-dark pr-1 space-y-1.5">
            {visibleList.map((f) => {
              const active = f.id === draft.id;
              const badge = getSourceBadge(f.id);
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    onClick={() => pickFestival(f)}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors ${active ? 'border-ember bg-ember/15' : 'border-cream/10 bg-base/40 hover:border-cream/25'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-cream truncate">{f.name}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        <span className={`rounded-full border px-1.5 py-0.5 text-[9.5px] font-medium ${badge.cls}`}>{badge.label}</span>
                        <span className="text-[10px] font-mono text-amber-200/90">P{f.priority}</span>
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-cream/55 flex items-center justify-between gap-2">
                      <span className="truncate">{f.regionLabel} · {f.dateMode === 'fixed_annual' ? `${f.day}/${f.month} IST` : 'Confirm dates'}</span>
                      {!f.enabled && <span className="text-red-300 text-[10px]">Disabled</span>}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-cream/10 bg-base/45 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cream/10 pb-2.5">
            <div>
              <div className="text-xs font-semibold text-cream">{draft.name}</div>
              <div className="text-[11px] text-cream/55">{draft.localName} · Theme slug: <code>{draft.themeSlug}</code></div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-cream cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enabled !== false}
                onChange={(e) => setDraft((d) => ({ ...d, enabled: e.target.checked }))}
              />
              <span>Enabled</span>
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block">
              <span className={labelCls}>Festival Name</span>
              <input className={inputCls} value={draft.name || ''} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} />
            </label>
            <label className="block">
              <span className={labelCls}>Language</span>
              <select className={inputCls} value={draft.language || 'en'} onChange={(e) => setDraft((d) => ({ ...d, language: e.target.value }))}>
                {SUPPORTED_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </label>
            <label className="block">
              <span className={labelCls}>Start Date Override (IST, optional)</span>
              <input type="date" className={inputCls} value={draft.startDate || ''} onChange={(e) => setDraft((d) => ({ ...d, startDate: e.target.value }))} />
            </label>
            <label className="block">
              <span className={labelCls}>End Date Override (IST, optional)</span>
              <input type="date" className={inputCls} value={draft.endDate || ''} onChange={(e) => setDraft((d) => ({ ...d, endDate: e.target.value }))} />
            </label>
            <label className="block">
              <span className={labelCls}>Regional Priority (0–100)</span>
              <input type="number" min={0} max={100} className={inputCls} value={draft.priority ?? 50} onChange={(e) => setDraft((d) => ({ ...d, priority: e.target.value }))} />
            </label>
            <label className="block">
              <span className={labelCls}>Linked Site Theme Slug</span>
              <input
                list="anth-valid-theme-slugs"
                className={inputCls}
                value={draft.themeSlug || 'forest-standard'}
                onChange={(e) => setDraft((d) => ({ ...d, themeSlug: e.target.value }))}
              />
              <datalist id="anth-valid-theme-slugs">
                {[...VALID_THEME_SLUGS].sort().map((s) => <option key={s} value={s} />)}
              </datalist>
            </label>
          </div>

          {draft.dateNotes && (
            <p className="text-[11px] text-amber-100/80 flex items-start gap-1.5 rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-2">
              <CalendarDays size={13} className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>{draft.dateNotes}</span>
            </p>
          )}

          <div>
            <span className={labelCls}>Applicable States / Regions</span>
            <div className="flex flex-wrap gap-1.5">
              {FESTIVAL_REGIONS.map((r) => {
                const on = (draft.states || []).includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleState(r.id)}
                    aria-pressed={on}
                    className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold border transition-colors ${on ? 'border-ember bg-ember/20 text-cream' : 'border-cream/15 text-cream/65 hover:border-cream/35'}`}
                  >
                    {r.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block">
            <span className={labelCls}>Typewriter Greetings (one per line; English + verified local script)</span>
            <textarea
              rows={3}
              className={inputCls}
              value={draft.greetingsText || ''}
              onChange={(e) => setDraft((d) => ({ ...d, greetingsText: e.target.value }))}
            />
          </label>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button variant="ghost" onClick={onSaveLocalPreview}>
              <Eye size={13} aria-hidden="true" /> Save Local Preview
            </Button>
            <Button variant="primary" loading={saving} disabled={!isSuper || saving} onClick={onSaveDatabase}>
              <Save size={13} aria-hidden="true" /> Save to DB (SQL 119)
            </Button>
            {!isSuper && (
              <span className="text-[11px] text-cream/55 inline-flex items-center gap-1">
                <ShieldCheck size={12} aria-hidden="true" /> Super admin required for DB writes
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

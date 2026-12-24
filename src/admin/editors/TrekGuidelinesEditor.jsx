/**
 * Trek Guidelines Manager.
 *  - "General guidelines" edits the shared list (public.trek_guidelines, id 1)
 *    that every trek shows unless it has its own set. Saving is live at once (unchanged).
 *  - Selecting a trek edits ONLY that trek's Do's & Don'ts
 *    (public.trek_guideline_sets: one draft + one published row per trek_id).
 *    Save draft → Preview → Publish. Other treks are never touched: every write
 *    is keyed by the selected trek_id + state, and the database forbids moving a
 *    set to another trek.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, XCircle, Trash2, ArrowUp, ArrowDown, Eye, EyeOff, AlertTriangle } from 'lucide-react';
import { platformClient } from '../../services/platform/platformClient.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, LiveBadge, Field, TextArea, TextInput, Button, toast } from './_shared.jsx';
import TrekGuidelines, { DEFAULTS as GENERAL_DEFAULTS } from '../../components/TrekGuidelines.jsx';
import { GUIDELINE_LIMITS, effectiveGuidelines, moveItem, sameGuidelineSet, validateGuidelineSet } from '../../lib/trekGuidelinesCore.js';

const GENERAL = '';
const EMPTY_SET = { intro_note: '', dos: [''], donts: [''] };

function toEditable(set) {
  return {
    intro_note: set?.intro_note || '',
    dos: Array.isArray(set?.dos) && set.dos.length ? [...set.dos] : [''],
    donts: Array.isArray(set?.donts) && set.donts.length ? [...set.donts] : ['']
  };
}

// A list that is just the one empty starter row counts as empty, not as an error.
const cleanList = (l) => (Array.isArray(l) && l.length === 1 && !String(l[0] || '').trim() ? [] : l);
const cleanSet = (f) => ({ ...f, dos: cleanList(f.dos), donts: cleanList(f.donts) });

const isMissingTable = (err) => /trek_guideline_sets|PGRST205|42P01|does not exist|schema cache/i.test(String(err?.message || err?.code || err || ''));
const fmt = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');

export default function TrekGuidelinesEditor() {
  const { canMutate: canMutateFn } = useAdminControl();
  const canMutate = () => canMutateFn('treks', 'edit') || canMutateFn('cms', 'edit');
  const [treks, setTreks] = useState([]);
  const [selected, setSelected] = useState(GENERAL);
  const [general, setGeneral] = useState(null);
  const [rows, setRows] = useState({ draft: null, published: null });
  const [form, setForm] = useState(EMPTY_SET);
  const [baseline, setBaseline] = useState(EMPTY_SET);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [tableMissing, setTableMissing] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const loadSeq = useRef(0);

  const trek = treks.find((t) => t.id === selected) || null;
  const dirty = !sameGuidelineSet(form, baseline);
  const validation = useMemo(() => validateGuidelineSet(cleanSet(form)), [form]);

  // Trek list (existing records only; read-only here).
  useEffect(() => {
    let cancelled = false;
    platformClient.repository.list('treks', { select: 'id, name', orderBy: 'name', limit: 200 }).then(({ data }) => {
      if (!cancelled) setTreks((data || []).filter((t) => t?.id && t?.name));
    });
    return () => { cancelled = true; };
  }, []);

  const loadGeneral = useCallback(async () => {
    const { data, error } = await platformClient.repository.list('trek_guidelines', { select: 'intro_note, dos, donts', eq: { id: 1 }, limit: 1 });
    if (error) toast(error.message, 'error');
    const g = data?.[0] || null;
    const normal = g ? { intro_note: g.intro_note || '', dos: Array.isArray(g.dos) ? g.dos : [], donts: Array.isArray(g.donts) ? g.donts : [] } : null;
    setGeneral(normal);
    return normal;
  }, []);

  const load = useCallback(async (trekId) => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setPreview(false);
    setShowErrors(false);
    try {
      const g = await loadGeneral();
      if (seq !== loadSeq.current) return;
      if (trekId === GENERAL) {
        const editable = toEditable(g || GENERAL_DEFAULTS);
        setRows({ draft: null, published: null });
        setForm(editable);
        setBaseline(editable);
        return;
      }
      const { data, error } = await platformClient.repository.list('trek_guideline_sets', { select: '*', eq: { trek_id: trekId }, limit: 2 });
      if (seq !== loadSeq.current) return;
      if (error) {
        if (isMissingTable(error)) setTableMissing(true);
        else toast(error.message, 'error');
      } else {
        setTableMissing(false);
      }
      const own = (data || []).filter((r) => r.trek_id === trekId);
      const draft = own.find((r) => r.state === 'draft') || null;
      const published = own.find((r) => r.state === 'published') || null;
      setRows({ draft, published });
      const start = toEditable(draft || published || g || GENERAL_DEFAULTS);
      setForm(start);
      setBaseline(start);
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }, [loadGeneral]);

  useEffect(() => { load(selected); }, [selected, load]);

  function choose(next) {
    if (next === selected) return;
    if (dirty && !window.confirm('You have unsaved changes for this trek. Discard them?')) return;
    setSelected(next);
  }

  const setList = (list) => (fn) => setForm((f) => ({ ...f, [list]: fn(f[list]) }));

  function guard(forPublish) {
    if (!canMutate()) {
      toast('Your role cannot change guidelines.', 'error');
      return null;
    }
    const v = validateGuidelineSet(cleanSet(form), { forPublish });
    if (!v.ok) {
      setShowErrors(true);
      toast(v.errors[0].message, 'error');
      return null;
    }
    return v.value;
  }

  async function saveGeneral() {
    const value = guard(true);
    if (!value) return;
    setBusy(true);
    try {
      await platformClient.repository.upsert('trek_guidelines', { id: 1, ...value, updated_at: new Date().toISOString() }, { onConflict: 'id' });
      toast('General guidelines saved · live on every trek without its own guidelines');
      await load(GENERAL);
    } catch (e) {
      toast(e?.message || 'Save failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function saveDraft() {
    const value = guard(false);
    if (!value || !trek) return;
    setBusy(true);
    try {
      await platformClient.repository.upsert('trek_guideline_sets', { trek_id: trek.id, state: 'draft', ...value }, { onConflict: 'trek_id,state' });
      toast(`Draft saved for ${trek.name}. The public page is unchanged until you publish.`);
      await load(trek.id);
    } catch (e) {
      toast(isMissingTable(e) ? 'Database step 20 is not installed yet — trek-specific guidelines cannot be saved.' : e?.message || 'Save failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    const value = guard(true);
    if (!value || !trek) return;
    if (!window.confirm(`Publish these Do's & Don'ts for ${trek.name} only? Other treks are not changed.`)) return;
    setBusy(true);
    try {
      await platformClient.repository.upsert('trek_guideline_sets', { trek_id: trek.id, state: 'published', ...value }, { onConflict: 'trek_id,state' });
      if (rows.draft?.id) {
        try { await platformClient.repository.remove('trek_guideline_sets', rows.draft.id); } catch { /* the published copy is live; a leftover draft is harmless */ }
      }
      toast(`Published for ${trek.name}.`);
      await load(trek.id);
    } catch (e) {
      toast(isMissingTable(e) ? 'Database step 20 is not installed yet.' : e?.message || 'Publish failed — your role may not have treks.publish.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function discardDraft() {
    if (!rows.draft?.id || !trek) return;
    if (!window.confirm(`Discard the unpublished draft for ${trek.name}?`)) return;
    setBusy(true);
    try {
      await platformClient.repository.remove('trek_guideline_sets', rows.draft.id);
      toast('Draft discarded.');
      await load(trek.id);
    } catch (e) {
      toast(e?.message || 'Could not discard the draft.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function useGeneralInstead() {
    if (!trek || (!rows.published && !rows.draft)) return;
    if (!window.confirm(`Remove ${trek.name}'s own guidelines? The trek will show the general guidelines again. The trek itself is not changed.`)) return;
    setBusy(true);
    try {
      for (const r of [rows.published, rows.draft]) {
        if (r?.id && r.trek_id === trek.id) await platformClient.repository.remove('trek_guideline_sets', r.id);
      }
      toast(`${trek.name} now shows the general guidelines.`);
      await load(trek.id);
    } catch (e) {
      toast(e?.message || 'Could not remove the trek guidelines.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const errorsFor = (list) => (showErrors ? validation.errors.filter((e) => e.list === list) : []);
  const previewSet = effectiveGuidelines({
    published: { ...validation.value, dos: validation.value.dos, donts: validation.value.donts },
    general,
    fallback: GENERAL_DEFAULTS
  });

  const status = selected === GENERAL
    ? 'Shown on every trek that has no guidelines of its own, and on the Explore guide.'
    : rows.draft
      ? `Unpublished draft saved ${fmt(rows.draft.updated_at)}.${rows.published ? ` Published version from ${fmt(rows.published.published_at || rows.published.updated_at)} is live.` : ' The trek still shows the general guidelines.'}`
      : rows.published
        ? `Trek-specific guidelines published ${fmt(rows.published.published_at || rows.published.updated_at)}.`
        : 'This trek currently shows the general guidelines. Edit below to give it its own.';

  return (
    <EditorShell
      title="Trek Guidelines"
      subtitle="Choose the general list or one trek. Trek-specific Do's & Don'ts replace the general list on that trek's page and booking form only."
      previewHref={trek ? '/experiences' : '/explore#guidelines'}
      action={<LiveBadge />}
    >
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-4">
          <Field label="Guidelines for">
            <select
              value={selected}
              onChange={(e) => choose(e.target.value)}
              aria-label="Choose the general guidelines or a trek"
              className="w-full px-3.5 py-2.5 rounded-lg bg-cream/[0.05] border border-cream/15 focus:border-ember focus:outline-none focus:ring-2 focus:ring-ember/30 text-sm text-cream"
            >
              <option value={GENERAL} className="bg-base">General guidelines (all treks)</option>
              {treks.map((t) => <option key={t.id} value={t.id} className="bg-base">{t.name}</option>)}
            </select>
          </Field>
          <p className="text-xs text-cream/60 leading-relaxed" role="status">{status}</p>
          {tableMissing && selected !== GENERAL && (
            <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-100 flex gap-2">
              <AlertTriangle size={15} className="shrink-0" /> Database step 20 is not installed on this project yet, so trek-specific guidelines cannot be saved. General guidelines still work.
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {selected === GENERAL ? (
              <Button onClick={saveGeneral} loading={busy} disabled={loading || !dirty}>Save general guidelines</Button>
            ) : (
              <>
                <Button variant="ghost" onClick={saveDraft} loading={busy} disabled={loading || tableMissing}>Save draft</Button>
                <Button variant="ghost" onClick={() => setPreview((p) => !p)} disabled={loading}>
                  {preview ? <EyeOff size={14} /> : <Eye size={14} />} {preview ? 'Hide preview' : 'Preview'}
                </Button>
                <Button onClick={publish} loading={busy} disabled={loading || tableMissing}>Publish for this trek</Button>
              </>
            )}
          </div>
          {selected !== GENERAL && (rows.draft || rows.published) && (
            <div className="flex flex-wrap gap-3 text-xs">
              {rows.draft && <button type="button" onClick={discardDraft} className="link-underline text-cream/70">Discard draft</button>}
              <button type="button" onClick={useGeneralInstead} className="link-underline text-ember">Use general guidelines instead</button>
            </div>
          )}
          {dirty && <p className="text-xs text-amber-200">Unsaved changes.</p>}
        </div>

        <div className="lg:col-span-8 space-y-6">
          {loading ? (
            <div className="text-cream/40 text-sm">Loading…</div>
          ) : (
            <>
              <Field label="Note at the top (optional)" hint={selected === GENERAL ? 'Highlighted card, e.g. the mandatory lunch-box rule.' : 'Leave empty to keep showing the general note.'}>
                <TextArea rows={2} value={form.intro_note} onChange={(v) => setForm((f) => ({ ...f, intro_note: v }))} maxLength={GUIDELINE_LIMITS.intro} placeholder="Empty lunch boxes are mandatory…" />
              </Field>
              {errorsFor('intro').map((e) => <p key={e.message} className="text-xs text-red-300 -mt-3">{e.message}</p>)}

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <ListEditor title="Do's" icon={CheckCircle2} accent="emerald" items={form.dos} errors={errorsFor('dos')} update={setList('dos')} placeholder="Wear proper trekking shoes with strong grip" />
                <ListEditor title="Don'ts" icon={XCircle} accent="ember" items={form.donts} errors={errorsFor('donts')} update={setList('donts')} placeholder="Do not litter trails, campsites, or homestays" />
              </div>
              {errorsFor('all').map((e) => <p key={e.message} className="text-xs text-red-300">{e.message}</p>)}

              {preview && selected !== GENERAL && (
                <div className="rounded-2xl bg-mist-50 text-charcoal p-5 sm:p-7 border border-cream/15" data-testid="guidelines-admin-preview">
                  <div className="text-[11px] uppercase tracking-[0.16em] text-muted">Preview · {trek?.name} trek page (not published)</div>
                  <TrekGuidelines preview={previewSet} trekName={trek?.name || ''} />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </EditorShell>
  );
}

function ListEditor({ title, icon: Icon, accent, items, errors, update, placeholder }) {
  const isEmerald = accent === 'emerald';
  const borderCls = isEmerald ? 'border-emerald-500/30' : 'border-ember/35';
  const bgCls = isEmerald ? 'bg-emerald-500/[0.05]' : 'bg-ember/[0.05]';
  const iconCls = isEmerald ? 'text-emerald-400' : 'text-ember';
  const bad = new Set(errors.map((e) => e.index));
  const iconBtn = 'h-8 w-8 rounded-full text-cream/50 hover:text-cream hover:bg-cream/[0.06] grid place-items-center transition-colors flex-shrink-0 disabled:opacity-25';

  return (
    <div className={`rounded-2xl border ${borderCls} ${bgCls} p-4 sm:p-5`}>
      <div className="flex items-center justify-between gap-2.5 mb-4">
        <span className="flex items-center gap-2.5">
          <Icon size={18} strokeWidth={2} className={iconCls} />
          <span className={`eyebrow ${iconCls}`}>{title}</span>
        </span>
        <span className="text-[11px] text-cream/45">{items.filter((s) => s.trim()).length} / {GUIDELINE_LIMITS.items}</span>
      </div>
      <ol className="space-y-2.5">
        {items.map((it, i) => (
          <li key={i} className="flex items-start gap-1.5">
            <div className="flex-1 min-w-0">
              <TextInput
                value={it}
                onChange={(v) => update((list) => list.map((s, idx) => (idx === i ? v : s)))}
                placeholder={placeholder}
                maxLength={GUIDELINE_LIMITS.itemLength}
                aria-label={`${title} ${i + 1}`}
                aria-invalid={bad.has(i) || undefined}
                style={bad.has(i) ? { borderColor: 'rgba(248,113,113,0.8)' } : undefined}
              />
            </div>
            <button type="button" className={iconBtn} disabled={i === 0} onClick={() => update((list) => moveItem(list, i, i - 1))} title="Move up" aria-label={`Move ${title} ${i + 1} up`}><ArrowUp size={14} /></button>
            <button type="button" className={iconBtn} disabled={i === items.length - 1} onClick={() => update((list) => moveItem(list, i, i + 1))} title="Move down" aria-label={`Move ${title} ${i + 1} down`}><ArrowDown size={14} /></button>
            <button type="button" className={`${iconBtn} hover:text-ember`} onClick={() => update((list) => (list.length > 1 ? list.filter((_, idx) => idx !== i) : ['']))} title="Remove" aria-label={`Remove ${title} ${i + 1}`}><Trash2 size={14} /></button>
          </li>
        ))}
      </ol>
      {errors.filter((e) => e.index >= 0).map((e) => <p key={e.message} className="mt-2 text-xs text-red-300">{e.message}</p>)}
      <button
        type="button"
        onClick={() => update((list) => (list.length >= GUIDELINE_LIMITS.items ? list : [...list, '']))}
        className={`mt-4 text-xs link-underline ${iconCls}`}
      >
        + Add point
      </button>
    </div>
  );
}

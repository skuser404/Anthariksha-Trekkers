/**
 * States & regions (staging step 50: public.catalogue_states).
 *
 * The one list of states the public site reads. Each state can follow its
 * content automatically, always be shown, be listed as "Currently
 * unavailable" (no booking actions; the server also refuses enquiries for its
 * trips) or be hidden. Built-in states and union territories cannot be
 * deleted (hide them instead); custom regions can be deleted once no trek
 * uses them. Every change is audited on the server.
 */
import { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Search, Upload, AlertTriangle, MapPin } from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Field, TextInput, TextArea, Select, Button, EmptyState, toast, useTable } from '../editors/_shared.jsx';
import AdminDialog from '../editors/AdminDialog.jsx';
import {
  STATE_VISIBILITY_OPTIONS, saveState, deleteState, describeCatalogueError, isMissingCatalogueSchema,
  uploadCatalogueImage, slugify
} from '../../lib/catalogueAdmin.js';

const VISIBILITY_STYLES = {
  auto: 'bg-cream/10 text-cream/70 border-cream/20',
  enabled: 'bg-moss/20 text-moss border-moss/40',
  unavailable: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  hidden: 'bg-cream/5 text-cream/45 border-cream/15'
};
const VISIBILITY_SHORT = { auto: 'Automatic', enabled: 'Always shown', unavailable: 'Currently unavailable', hidden: 'Hidden' };

const ZONES = [
  { value: '', label: '—' },
  ...['north', 'north-east', 'east', 'central', 'west', 'south', 'islands'].map((z) => ({ value: z, label: z }))
];

function emptyForm() {
  return {
    code: '', name: '', region_type: 'region', zone: '', visibility: 'auto', unavailable_message: '',
    description: '', hero_image_url: '', display_order: '1000', is_custom: true
  };
}

function rowToForm(r) {
  return {
    code: r.code,
    name: r.name || '',
    region_type: r.region_type || 'state',
    zone: r.zone || '',
    visibility: r.visibility || 'auto',
    unavailable_message: r.unavailable_message || '',
    description: r.description || '',
    hero_image_url: r.hero_image_url || '',
    display_order: String(r.display_order ?? 100),
    is_custom: Boolean(r.is_custom)
  };
}

export default function StateManagerView() {
  const { canAccess, canMutate: canMutateFn } = useAdminControl();
  const canMutate = () => canMutateFn('treks', 'edit') || canMutateFn('cms', 'edit');
  const states = useTable('catalogue_states', { order: 'display_order' });
  const treks = useTable('treks', { select: 'id, name, state, publication_status', order: 'name' });
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null); // { form, isNew }
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const canEdit = canAccess('states') && canMutate();
  const missing = states.error && isMissingCatalogueSchema({ message: states.error });

  const treksByState = useMemo(() => {
    const m = new Map();
    for (const t of treks.rows) {
      const key = String(t.state || '').trim().toLowerCase();
      if (!key) continue;
      if (!m.has(key)) m.set(key, []);
      m.get(key).push(t);
    }
    return m;
  }, [treks.rows]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return states.rows
      .filter((s) => filter === 'all' || s.visibility === filter)
      .filter((s) => !q || `${s.name} ${s.code} ${s.zone || ''}`.toLowerCase().includes(q));
  }, [states.rows, filter, query]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await saveState(editing.form, { isNew: editing.isNew });
      toast(editing.isNew ? `${editing.form.name} added.` : `${editing.form.name} saved.`);
      setEditing(null);
      states.reload();
    } catch (err) {
      toast(describeCatalogueError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function quickVisibility(s, visibility) {
    setBusy(true);
    try {
      await saveState({ ...rowToForm(s), visibility }, { isNew: false });
      toast(`${s.name}: ${VISIBILITY_SHORT[visibility]}.`);
      states.reload();
    } catch (err) {
      toast(describeCatalogueError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    setBusy(true);
    try {
      await deleteState(deleting.code);
      toast(`${deleting.name} deleted.`);
      setDeleting(null);
      states.reload();
    } catch (err) {
      toast(describeCatalogueError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onUpload(file) {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadCatalogueImage('hero-images', 'states', file);
      setEditing((cur) => ({ ...cur, form: { ...cur.form, hero_image_url: url } }));
      toast('Image uploaded. Save to apply it.');
    } catch (err) {
      toast(err?.message || 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  }

  const counts = useMemo(() => {
    const c = { all: states.rows.length };
    for (const s of states.rows) c[s.visibility] = (c[s.visibility] || 0) + 1;
    return c;
  }, [states.rows]);

  return (
    <EditorShell
      title="States & Regions"
      subtitle="The single list of states the website uses. Mark a state unavailable to show “Currently Unavailable” with no booking buttons, or hide it. Trips are linked to a state through the State field in Trek Management."
      action={canEdit && (
        <Button type="button" onClick={() => setEditing({ form: emptyForm(), isNew: true })}>
          <Plus size={14} /> Add region
        </Button>
      )}
    >
      {missing && (
        <div className="mb-5 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-cream/85 flex gap-3">
          <AlertTriangle size={16} className="text-amber-300 shrink-0" aria-hidden />
          <div>The state list needs staging step 50 (<code>50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql</code>).</div>
        </div>
      )}
      {states.error && !missing && <p className="mb-3 text-xs text-ember">Could not load states: {states.error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap gap-2">
          {[['all', 'All'], ...Object.entries(VISIBILITY_SHORT)].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border ${filter === k ? 'bg-ember text-cream border-ember' : 'border-cream/15 bg-cream/[0.03] text-cream/70'}`}
            >
              {label}{counts[k] ? ` (${counts[k]})` : ''}
            </button>
          ))}
        </div>
        <label className="relative">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-cream/40" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search states"
            aria-label="Search states"
            className="pl-8 pr-3 py-2 rounded-full bg-cream/[0.05] border border-cream/15 text-xs text-cream focus:border-ember focus:outline-none"
          />
        </label>
      </div>

      {states.loading && states.rows.length === 0 ? (
        <EmptyState>Loading states…</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>No states match.</EmptyState>
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          {rows.map((s) => {
            const linked = treksByState.get(String(s.name || '').toLowerCase()) || [];
            return (
              <div key={s.code} data-testid={`state-row-${s.code}`} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-4 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <MapPin size={13} className="text-ember" aria-hidden />
                      <span className="font-semibold text-sm text-cream">{s.name}</span>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] uppercase tracking-[0.12em] ${VISIBILITY_STYLES[s.visibility] || VISIBILITY_STYLES.auto}`}>
                        {VISIBILITY_SHORT[s.visibility] || s.visibility}
                      </span>
                      {s.is_custom && <span className="text-[10px] uppercase text-sky-300">custom</span>}
                    </div>
                    <div className="text-cream/50 mt-1">
                      {s.region_type === 'ut' ? 'Union territory' : s.region_type === 'region' ? 'Region' : 'State'}
                      {s.zone ? ` · ${s.zone}` : ''} · {linked.length} trip{linked.length === 1 ? '' : 's'}
                    </div>
                    {linked.length > 0 && (
                      <div className="text-cream/40 mt-1 truncate" title={linked.map((t) => t.name || t.id).join(', ')}>
                        {linked.slice(0, 4).map((t) => t.name || t.id).join(', ')}{linked.length > 4 ? ` +${linked.length - 4}` : ''}
                      </div>
                    )}
                    {s.visibility === 'unavailable' && s.unavailable_message && (
                      <div className="text-amber-200/80 mt-1">“{s.unavailable_message}”</div>
                    )}
                  </div>
                  {canEdit && (
                    <div className="flex flex-col gap-1.5 items-end shrink-0">
                      <Select
                        value={s.visibility}
                        onChange={(v) => quickVisibility(s, v)}
                        aria-label={`Visibility of ${s.name}`}
                        disabled={busy}
                        options={Object.entries(VISIBILITY_SHORT).map(([value, label]) => ({ value, label }))}
                      />
                      <div className="flex gap-1.5">
                        <Button type="button" variant="ghost" onClick={() => setEditing({ form: rowToForm(s), isNew: false })}>
                          <Pencil size={12} /> Edit
                        </Button>
                        {s.is_custom && (
                          <Button type="button" variant="danger" onClick={() => setDeleting(s)}>
                            <Trash2 size={12} />
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <AdminDialog title={editing.isNew ? 'Add a region' : `Edit ${editing.form.name}`} onCancel={() => !busy && setEditing(null)} wide>
          <form onSubmit={submit} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Name" hint={editing.form.is_custom ? null : 'Built-in names cannot be changed.'}>
                <TextInput
                  value={editing.form.name}
                  disabled={!editing.form.is_custom}
                  onChange={(v) => setEditing({ ...editing, form: { ...editing.form, name: v, code: editing.isNew ? slugify(v) : editing.form.code } })}
                />
              </Field>
              <Field label="Code" hint={editing.isNew ? 'Lowercase, used in links. Cannot be changed later.' : 'Cannot be changed.'}>
                <TextInput value={editing.form.code} disabled={!editing.isNew} onChange={(v) => setEditing({ ...editing, form: { ...editing.form, code: v.toLowerCase() } })} />
              </Field>
            </div>
            {editing.isNew && (
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Type">
                  <Select
                    value={editing.form.region_type}
                    onChange={(v) => setEditing({ ...editing, form: { ...editing.form, region_type: v } })}
                    options={[{ value: 'region', label: 'Region' }, { value: 'state', label: 'State' }, { value: 'ut', label: 'Union territory' }]}
                  />
                </Field>
                <Field label="Zone">
                  <Select value={editing.form.zone} onChange={(v) => setEditing({ ...editing, form: { ...editing.form, zone: v } })} options={ZONES} />
                </Field>
              </div>
            )}
            <Field label="Visibility on the website">
              <Select value={editing.form.visibility} onChange={(v) => setEditing({ ...editing, form: { ...editing.form, visibility: v } })} options={STATE_VISIBILITY_OPTIONS} />
            </Field>
            {editing.form.visibility === 'unavailable' && (
              <Field label="Message shown to visitors (optional)" hint="Default: Currently Unavailable">
                <TextInput value={editing.form.unavailable_message} onChange={(v) => setEditing({ ...editing, form: { ...editing.form, unavailable_message: v } })} placeholder="Trips here reopen after the monsoon." />
              </Field>
            )}
            <Field label="Description (optional)">
              <TextArea rows={3} value={editing.form.description} onChange={(v) => setEditing({ ...editing, form: { ...editing.form, description: v } })} />
            </Field>
            <Field label="Hero image (optional)" hint="https:// or /images/ link, or upload one.">
              <div className="flex gap-2 items-center">
                <TextInput value={editing.form.hero_image_url} onChange={(v) => setEditing({ ...editing, form: { ...editing.form, hero_image_url: v } })} />
                <label className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-cream/20 text-xs text-cream/85 ${uploading ? 'opacity-50' : 'cursor-pointer hover:border-cream/60'}`}>
                  <Upload size={12} /> {uploading ? 'Uploading…' : 'Upload'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={uploading} onChange={(e) => onUpload(e.target.files?.[0])} />
                </label>
              </div>
            </Field>
            <Field label="Display order">
              <TextInput type="number" min="0" value={editing.form.display_order} onChange={(v) => setEditing({ ...editing, form: { ...editing.form, display_order: v } })} />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>{editing.isNew ? 'Add region' : 'Save'}</Button>
            </div>
          </form>
        </AdminDialog>
      )}

      {deleting && (
        <AdminDialog title={`Delete ${deleting.name}?`} onCancel={() => !busy && setDeleting(null)}>
          <p className="text-sm text-cream/80">
            This custom region will be removed from the website. If any trek still uses it, the server refuses and you will be told which step to take first.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setDeleting(null)}>Cancel</Button>
            <Button type="button" variant="danger" disabled={busy} onClick={confirmDelete}><Trash2 size={13} /> Delete</Button>
          </div>
        </AdminDialog>
      )}
    </EditorShell>
  );
}

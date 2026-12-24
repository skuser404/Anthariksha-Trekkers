/**
 * Homestays (staging step 50: public.homestays).
 *
 * Draft → published / listed-as-unavailable / archived. Visitors see only
 * published and unavailable rows (row-level security); only catalogue editors
 * can write, and every change is audited on the server.
 */
import { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Upload, AlertTriangle, Home, Search } from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Field, TextInput, TextArea, Select, Toggle, Button, EmptyState, toast, useTable } from '../editors/_shared.jsx';
import AdminDialog, { TrekMultiSelect } from '../editors/AdminDialog.jsx';
import {
  HOMESTAY_STATUS_OPTIONS, HOMESTAY_PRICE_UNITS, saveHomestay, deleteHomestay, describeCatalogueError,
  isMissingCatalogueSchema, uploadCatalogueImage, slugify
} from '../../lib/catalogueAdmin.js';

const STATUS_STYLES = {
  published: 'bg-moss/20 text-moss border-moss/40',
  unavailable: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  draft: 'bg-cream/10 text-cream/70 border-cream/20',
  archived: 'bg-cream/5 text-cream/45 border-cream/15'
};

function emptyForm() {
  return {
    id: null, slug: '', name: '', status: 'draft', short_description: '', description: '', state: 'Karnataka',
    district: '', location: '', map_url: '', price_inr: '', price_unit: 'per_person_per_night', price_notes: '',
    is_available: true, availability_note: '', amenities: '', cover_image_url: '', gallery: '', contact_phone: '',
    contact_whatsapp: '', contact_email: '', nearby_trek_ids: [], display_order: '100'
  };
}

function rowToForm(h) {
  return {
    ...emptyForm(),
    ...Object.fromEntries(Object.entries(h).map(([k, v]) => [k, v == null ? '' : v])),
    id: h.id,
    price_inr: h.price_inr != null ? String(h.price_inr) : '',
    is_available: h.is_available !== false,
    amenities: Array.isArray(h.amenities) ? h.amenities.join('\n') : '',
    gallery: Array.isArray(h.gallery) ? h.gallery.join('\n') : '',
    nearby_trek_ids: Array.isArray(h.nearby_trek_ids) ? h.nearby_trek_ids : [],
    display_order: String(h.display_order ?? 100)
  };
}

export default function HomestayManagerView() {
  const { canAccess, canMutate: canMutateFn } = useAdminControl();
  const canMutate = () => canMutateFn('treks', 'edit') || canMutateFn('cms', 'edit');
  const homestays = useTable('homestays', { order: 'display_order' });
  const treks = useTable('treks', { select: 'id, name, publication_status', order: 'name' });
  const states = useTable('catalogue_states', { select: 'code, name, display_order', order: 'display_order' });
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(null);
  const [query, setQuery] = useState('');

  const canEdit = canAccess('homestays') && canMutate();
  const missing = homestays.error && isMissingCatalogueSchema({ message: homestays.error });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return homestays.rows.filter((h) => !q || `${h.name} ${h.location || ''} ${h.district || ''} ${h.state || ''}`.toLowerCase().includes(q));
  }, [homestays.rows, query]);

  const set = (patch) => setEditing((cur) => ({ ...cur, ...patch }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await saveHomestay(editing);
      toast(editing.id ? 'Homestay saved.' : 'Homestay created.');
      setEditing(null);
      homestays.reload();
    } catch (err) {
      toast(describeCatalogueError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    setBusy(true);
    try {
      await deleteHomestay(deleting.id);
      toast(`${deleting.name} deleted.`);
      setDeleting(null);
      homestays.reload();
    } catch (err) {
      toast(describeCatalogueError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onUpload(file, target) {
    if (!file) return;
    setUploading(target);
    try {
      const url = await uploadCatalogueImage('trek-images', 'homestays', file);
      setEditing((cur) => (target === 'cover'
        ? { ...cur, cover_image_url: url }
        : { ...cur, gallery: [cur.gallery, url].filter(Boolean).join('\n') }));
      toast('Image uploaded. Save to apply it.');
    } catch (err) {
      toast(err?.message || 'Upload failed.', 'error');
    } finally {
      setUploading(null);
    }
  }

  const stateOptions = [{ value: '', label: '—' }, ...states.rows.map((s) => ({ value: s.name, label: s.name }))];
  if (editing?.state && !stateOptions.some((o) => o.value === editing.state)) stateOptions.push({ value: editing.state, label: editing.state });

  const uploadButton = (target) => (
    <label className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-cream/20 text-xs text-cream/85 shrink-0 ${uploading ? 'opacity-50' : 'cursor-pointer hover:border-cream/60'}`}>
      <Upload size={12} /> {uploading === target ? 'Uploading…' : 'Upload'}
      <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={Boolean(uploading)} onChange={(e) => onUpload(e.target.files?.[0], target)} />
    </label>
  );

  return (
    <EditorShell
      title="Homestays"
      subtitle="Homestays shown on the website. Drafts and archived stays are private; an unavailable stay stays listed with its note and no booking."
      previewHref="/homestays"
      action={canEdit && <Button type="button" onClick={() => setEditing(emptyForm())}><Plus size={14} /> New homestay</Button>}
    >
      {missing && (
        <div className="mb-5 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-cream/85 flex gap-3">
          <AlertTriangle size={16} className="text-amber-300 shrink-0" aria-hidden />
          <div>Homestays need staging step 50 (<code>50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql</code>).</div>
        </div>
      )}
      {homestays.error && !missing && <p className="mb-3 text-xs text-ember">Could not load homestays: {homestays.error}</p>}

      <div className="flex justify-end mb-4">
        <label className="relative">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-cream/40" aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search homestays" aria-label="Search homestays"
            className="pl-8 pr-3 py-2 rounded-full bg-cream/[0.05] border border-cream/15 text-xs text-cream focus:border-ember focus:outline-none" />
        </label>
      </div>

      {homestays.loading && homestays.rows.length === 0 ? (
        <EmptyState>Loading homestays…</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>{query ? 'No homestays match.' : 'No homestays yet.'}</EmptyState>
      ) : (
        <div className="grid md:grid-cols-2 gap-3">
          {rows.map((h) => (
            <div key={h.id} data-testid={`homestay-row-${h.slug}`} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-4 text-xs flex gap-3">
              {h.cover_image_url ? (
                <img src={h.cover_image_url} alt="" className="h-20 w-24 rounded-lg object-cover border border-cream/10" loading="lazy" />
              ) : (
                <div className="h-20 w-24 rounded-lg border border-cream/10 grid place-items-center text-cream/30"><Home size={18} /></div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-cream">{h.name}</span>
                  <span className={`px-2 py-0.5 rounded-full border text-[10px] uppercase tracking-[0.12em] ${STATUS_STYLES[h.status] || STATUS_STYLES.draft}`}>{h.status}</span>
                  {!h.is_available && h.status === 'published' && <span className="text-[10px] uppercase text-amber-300">not taking bookings</span>}
                </div>
                <div className="text-cream/55 mt-1">{[h.location, h.district, h.state].filter(Boolean).join(' · ') || 'No location yet'}</div>
                <div className="text-cream/55 mt-1">
                  {h.price_inr != null ? `₹${Number(h.price_inr).toLocaleString('en-IN')} ${HOMESTAY_PRICE_UNITS.find((u) => u.value === h.price_unit)?.label || ''}` : 'Price on request'}
                </div>
                {canEdit && (
                  <div className="flex gap-2 mt-2">
                    <Button type="button" variant="ghost" onClick={() => setEditing(rowToForm(h))}><Pencil size={12} /> Edit</Button>
                    <Button type="button" variant="danger" onClick={() => setDeleting(h)}><Trash2 size={12} /></Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <AdminDialog title={editing.id ? `Edit ${editing.name}` : 'New homestay'} onCancel={() => !busy && setEditing(null)} wide>
          <form onSubmit={submit} className="space-y-3">
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="Name"><TextInput value={editing.name} onChange={(v) => set({ name: v, slug: editing.id ? editing.slug : slugify(v) })} /></Field>
              <Field label="Address (slug)"><TextInput value={editing.slug} onChange={(v) => set({ slug: v.toLowerCase() })} /></Field>
              <Field label="Status"><Select value={editing.status} onChange={(v) => set({ status: v })} options={HOMESTAY_STATUS_OPTIONS} /></Field>
            </div>
            <Field label="Short description"><TextInput value={editing.short_description} onChange={(v) => set({ short_description: v })} /></Field>
            <Field label="Description"><TextArea rows={4} value={editing.description} onChange={(v) => set({ description: v })} /></Field>
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="State"><Select value={editing.state} onChange={(v) => set({ state: v })} options={stateOptions} /></Field>
              <Field label="District"><TextInput value={editing.district} onChange={(v) => set({ district: v })} /></Field>
              <Field label="Location / village"><TextInput value={editing.location} onChange={(v) => set({ location: v })} /></Field>
            </div>
            <Field label="Map link (https://, optional)"><TextInput value={editing.map_url} onChange={(v) => set({ map_url: v })} /></Field>
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="Price (₹, empty = on request)"><TextInput type="number" min="1" value={editing.price_inr} onChange={(v) => set({ price_inr: v })} /></Field>
              <Field label="Price unit"><Select value={editing.price_unit} onChange={(v) => set({ price_unit: v })} options={HOMESTAY_PRICE_UNITS} /></Field>
              <Field label="Price notes"><TextInput value={editing.price_notes} onChange={(v) => set({ price_notes: v })} placeholder="Includes dinner and breakfast" /></Field>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 items-end">
              <Toggle checked={editing.is_available} onChange={(v) => set({ is_available: v })} label="Taking bookings" />
              <Field label="Availability note (optional)"><TextInput value={editing.availability_note} onChange={(v) => set({ availability_note: v })} /></Field>
            </div>
            <Field label="Amenities (one per line)"><TextArea rows={3} value={editing.amenities} onChange={(v) => set({ amenities: v })} /></Field>
            <Field label="Cover image">
              <div className="flex gap-2 items-center"><TextInput value={editing.cover_image_url} onChange={(v) => set({ cover_image_url: v })} />{uploadButton('cover')}</div>
            </Field>
            <Field label="Gallery (one link per line)">
              <div className="flex gap-2 items-start"><TextArea rows={3} value={editing.gallery} onChange={(v) => set({ gallery: v })} />{uploadButton('gallery')}</div>
            </Field>
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="Phone"><TextInput value={editing.contact_phone} onChange={(v) => set({ contact_phone: v })} /></Field>
              <Field label="WhatsApp"><TextInput value={editing.contact_whatsapp} onChange={(v) => set({ contact_whatsapp: v })} /></Field>
              <Field label="E-mail"><TextInput type="email" value={editing.contact_email} onChange={(v) => set({ contact_email: v })} /></Field>
            </div>
            <Field label="Nearby trips (optional)">
              <TrekMultiSelect treks={treks.rows} value={editing.nearby_trek_ids} onChange={(ids) => set({ nearby_trek_ids: ids })} emptyLabel="None" />
            </Field>
            <Field label="Display order"><TextInput type="number" min="0" value={editing.display_order} onChange={(v) => set({ display_order: v })} /></Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>{editing.id ? 'Save' : 'Create homestay'}</Button>
            </div>
          </form>
        </AdminDialog>
      )}

      {deleting && (
        <AdminDialog title={`Delete ${deleting.name}?`} onCancel={() => !busy && setDeleting(null)}>
          <p className="text-sm text-cream/80">This removes the homestay from the website and the admin list. To hide it but keep it, set its status to Archived instead.</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setDeleting(null)}>Cancel</Button>
            <Button type="button" variant="danger" disabled={busy} onClick={confirmDelete}><Trash2 size={13} /> Delete</Button>
          </div>
        </AdminDialog>
      )}
    </EditorShell>
  );
}

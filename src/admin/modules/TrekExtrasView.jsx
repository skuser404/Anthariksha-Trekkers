/**
 * Trip extras (staging step 50: public.trek_add_ons).
 *
 * Optional extras such as the Honnavara boat ride on the Gokarna New Year
 * package: whether an extra is included in the package price, or charged
 * separately (with a price, or "confirmed by our team" when no price is set),
 * is configured here instead of being written into trip text.
 */
import { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, AlertTriangle, PackagePlus } from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Field, TextInput, TextArea, Select, Toggle, Button, EmptyState, toast, useTable } from '../editors/_shared.jsx';
import AdminDialog from '../editors/AdminDialog.jsx';
import { saveAddOn, deleteAddOn, describeCatalogueError, isMissingCatalogueSchema } from '../../lib/catalogueAdmin.js';

function emptyForm(trekId = '') {
  return { id: null, trek_id: trekId, title: '', description: '', price_inr: '', price_unit: 'per_person', is_included: false, is_active: true, display_order: '100' };
}

function rowToForm(a) {
  return {
    id: a.id,
    trek_id: a.trek_id,
    title: a.title || '',
    description: a.description || '',
    price_inr: a.price_inr != null ? String(a.price_inr) : '',
    price_unit: a.price_unit || 'per_person',
    is_included: Boolean(a.is_included),
    is_active: a.is_active !== false,
    display_order: String(a.display_order ?? 100)
  };
}

export function describeAddOnPrice(a) {
  if (a.is_included) return 'Included in the package price';
  if (a.price_inr == null) return 'Optional · charge confirmed by our team';
  return `Optional · ₹${Number(a.price_inr).toLocaleString('en-IN')} ${a.price_unit === 'per_group' ? 'per group' : 'per person'}`;
}

export default function TrekExtrasView() {
  const { canAccess, canMutate: canMutateFn } = useAdminControl();
  const canMutate = () => canMutateFn('treks', 'edit') || canMutateFn('cms', 'edit');
  const addOns = useTable('trek_add_ons', { order: 'display_order' });
  const treks = useTable('treks', { select: 'id, name, publication_status', order: 'name' });
  const [trekFilter, setTrekFilter] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const canEdit = canAccess('trek_extras') && canMutate();
  const missing = addOns.error && isMissingCatalogueSchema({ message: addOns.error });
  const names = useMemo(() => new Map(treks.rows.map((t) => [t.id, t.name || t.id])), [treks.rows]);

  const grouped = useMemo(() => {
    const m = new Map();
    for (const a of addOns.rows) {
      if (trekFilter && a.trek_id !== trekFilter) continue;
      if (!m.has(a.trek_id)) m.set(a.trek_id, []);
      m.get(a.trek_id).push(a);
    }
    return Array.from(m.entries()).sort((x, y) => (names.get(x[0]) || x[0]).localeCompare(names.get(y[0]) || y[0]));
  }, [addOns.rows, trekFilter, names]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await saveAddOn(editing);
      toast(editing.id ? 'Extra saved.' : 'Extra added.');
      setEditing(null);
      addOns.reload();
    } catch (err) {
      toast(describeCatalogueError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    setBusy(true);
    try {
      await deleteAddOn(deleting.id);
      toast(`“${deleting.title}” removed.`);
      setDeleting(null);
      addOns.reload();
    } catch (err) {
      toast(describeCatalogueError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  const trekOptions = treks.rows.map((t) => ({ value: t.id, label: `${t.name || t.id}${t.publication_status !== 'published' ? ` (${t.publication_status})` : ''}` }));

  return (
    <EditorShell
      title="Trip Extras"
      subtitle="Optional extras per trip, and whether each is included in the package price or charged separately. Shown on the trip page; never added to the price automatically."
      action={canEdit && <Button type="button" onClick={() => setEditing(emptyForm(trekFilter))}><Plus size={14} /> New extra</Button>}
    >
      {missing && (
        <div className="mb-5 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-cream/85 flex gap-3">
          <AlertTriangle size={16} className="text-amber-300 shrink-0" aria-hidden />
          <div>Trip extras need staging step 50 (<code>50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql</code>).</div>
        </div>
      )}
      {addOns.error && !missing && <p className="mb-3 text-xs text-ember">Could not load extras: {addOns.error}</p>}

      <div className="mb-4 max-w-sm">
        <Select value={trekFilter} onChange={setTrekFilter} aria-label="Filter by trip" options={[{ value: '', label: 'All trips' }, ...trekOptions]} />
      </div>

      {addOns.loading && addOns.rows.length === 0 ? (
        <EmptyState>Loading extras…</EmptyState>
      ) : grouped.length === 0 ? (
        <EmptyState>No extras yet.</EmptyState>
      ) : (
        <div className="space-y-4">
          {grouped.map(([trekId, list]) => (
            <div key={trekId} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-cream mb-2">
                <PackagePlus size={14} className="text-ember" aria-hidden /> {names.get(trekId) || trekId}
              </div>
              <div className="divide-y divide-cream/10 text-xs">
                {list.map((a) => (
                  <div key={a.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-cream">{a.title}{!a.is_active && <span className="ml-2 text-[10px] uppercase text-cream/45">hidden</span>}</div>
                      <div className="text-cream/55">{describeAddOnPrice(a)}</div>
                    </div>
                    {canEdit && (
                      <div className="flex gap-2">
                        <Button type="button" variant="ghost" onClick={() => setEditing(rowToForm(a))}><Pencil size={12} /> Edit</Button>
                        <Button type="button" variant="danger" onClick={() => setDeleting(a)}><Trash2 size={12} /></Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <AdminDialog title={editing.id ? `Edit “${editing.title}”` : 'New extra'} onCancel={() => !busy && setEditing(null)}>
          <form onSubmit={submit} className="space-y-3">
            <Field label="Trip">
              <Select value={editing.trek_id} disabled={Boolean(editing.id)} onChange={(v) => setEditing({ ...editing, trek_id: v })} options={[{ value: '', label: 'Choose a trip…' }, ...trekOptions]} />
            </Field>
            <Field label="Title"><TextInput value={editing.title} onChange={(v) => setEditing({ ...editing, title: v })} /></Field>
            <Field label="Description (optional)"><TextArea rows={2} value={editing.description} onChange={(v) => setEditing({ ...editing, description: v })} /></Field>
            <Toggle checked={editing.is_included} onChange={(v) => setEditing({ ...editing, is_included: v, price_inr: v ? '' : editing.price_inr })} label="Included in the package price" />
            {!editing.is_included && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Extra charge (₹)" hint="Leave empty if our team confirms it.">
                  <TextInput type="number" min="0" value={editing.price_inr} onChange={(v) => setEditing({ ...editing, price_inr: v })} />
                </Field>
                <Field label="Charged">
                  <Select value={editing.price_unit} onChange={(v) => setEditing({ ...editing, price_unit: v })} options={[{ value: 'per_person', label: 'per person' }, { value: 'per_group', label: 'per group' }]} />
                </Field>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 items-end">
              <Toggle checked={editing.is_active} onChange={(v) => setEditing({ ...editing, is_active: v })} label="Shown on the trip page" />
              <Field label="Display order"><TextInput type="number" min="0" value={editing.display_order} onChange={(v) => setEditing({ ...editing, display_order: v })} /></Field>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>{editing.id ? 'Save' : 'Add extra'}</Button>
            </div>
          </form>
        </AdminDialog>
      )}

      {deleting && (
        <AdminDialog title={`Remove “${deleting.title}”?`} onCancel={() => !busy && setDeleting(null)}>
          <p className="text-sm text-cream/80">The extra is removed from {names.get(deleting.trek_id) || deleting.trek_id}. To keep it but hide it, untick “Shown on the trip page” instead.</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setDeleting(null)}>Cancel</Button>
            <Button type="button" variant="danger" disabled={busy} onClick={confirmDelete}><Trash2 size={13} /> Remove</Button>
          </div>
        </AdminDialog>
      )}
    </EditorShell>
  );
}

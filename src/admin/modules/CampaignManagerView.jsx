/**
 * Seasonal campaigns (staging step 50: seasonal_campaigns + campaign_treks).
 *
 * A campaign groups selected trips under a title, banner, highlights, dates,
 * optional promotional prices and an optional coupon. It can be a draft,
 * scheduled (publish_at), live, ended (ends_at) or switched off. Highlights
 * belong to the campaign (and, per trip, to that trip only): nothing is copied
 * onto other treks. Prices shown on the site come from get_live_campaigns(),
 * which the server computes; promotional prices are charged by the server only
 * while the offer is active.
 */
import { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Upload, AlertTriangle, Megaphone, X } from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Field, TextInput, TextArea, Select, Toggle, Button, EmptyState, toast, useTable } from '../editors/_shared.jsx';
import AdminDialog from '../editors/AdminDialog.jsx';
import CampaignPackagesPanel from '../editors/CampaignPackagesPanel.jsx';
import { toLocalInput } from '../../lib/couponAdmin.js';
import {
  CAMPAIGN_STATUS_OPTIONS, saveCampaign, deleteCampaign, listCampaignTreks, saveCampaignTrek, removeCampaignTrek,
  describeCatalogueError, isMissingCatalogueSchema, uploadCatalogueImage, slugify
} from '../../lib/catalogueAdmin.js';

function campaignState(c, now = Date.now()) {
  if (c.status === 'archived') return 'archived';
  if (c.status !== 'published') return 'draft';
  if (!c.is_enabled) return 'off';
  if (c.ends_at && Date.parse(c.ends_at) <= now) return 'ended';
  if (c.publish_at && Date.parse(c.publish_at) > now) return 'scheduled';
  if (c.starts_at && Date.parse(c.starts_at) > now) return 'upcoming';
  return 'live';
}

const STATE_LABELS = {
  live: 'Live', upcoming: 'Shown · offer not started', scheduled: 'Scheduled', draft: 'Draft', off: 'Switched off', ended: 'Ended', archived: 'Archived'
};
const STATE_STYLES = {
  live: 'bg-moss/20 text-moss border-moss/40',
  upcoming: 'bg-sky-500/15 text-sky-300 border-sky-400/40',
  scheduled: 'bg-sky-500/15 text-sky-300 border-sky-400/40',
  draft: 'bg-cream/10 text-cream/70 border-cream/20',
  off: 'bg-cream/10 text-cream/70 border-cream/20',
  ended: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  archived: 'bg-cream/5 text-cream/45 border-cream/15'
};

function emptyForm() {
  return {
    id: null, slug: '', title: '', subtitle: '', description: '', status: 'draft', is_enabled: false,
    publish_at: '', starts_at: '', ends_at: '', banner_image_url: '', coupon_id: '', highlights: '',
    contact_phone: '', featured_on_homepage: false, display_order: '100'
  };
}

function rowToForm(c) {
  return {
    id: c.id,
    slug: c.slug || '',
    title: c.title || '',
    subtitle: c.subtitle || '',
    description: c.description || '',
    status: c.status || 'draft',
    is_enabled: Boolean(c.is_enabled),
    publish_at: toLocalInput(c.publish_at),
    starts_at: toLocalInput(c.starts_at),
    ends_at: toLocalInput(c.ends_at),
    banner_image_url: c.banner_image_url || '',
    coupon_id: c.coupon_id || '',
    highlights: Array.isArray(c.highlights) ? c.highlights.join('\n') : '',
    contact_phone: c.contact_phone || '',
    featured_on_homepage: Boolean(c.featured_on_homepage),
    display_order: String(c.display_order ?? 100)
  };
}

function TripsPanel({ campaign, treks, canEdit }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState('');
  const [edits, setEdits] = useState({});
  const names = useMemo(() => new Map(treks.map((t) => [t.id, t])), [treks]);

  async function load() {
    setLoading(true);
    try {
      const list = await listCampaignTreks(campaign.id);
      setRows(list);
      setEdits(Object.fromEntries(list.map((r) => [r.trek_id, {
        promo_price_inr: r.promo_price_inr != null ? String(r.promo_price_inr) : '',
        original_price_inr: r.original_price_inr != null ? String(r.original_price_inr) : '',
        without_transport_original_inr: r.without_transport_original_inr != null ? String(r.without_transport_original_inr) : '',
        without_transport_promo_inr: r.without_transport_promo_inr != null ? String(r.without_transport_promo_inr) : '',
        transport_price_inr: r.transport_price_inr != null ? String(r.transport_price_inr) : '',
        available_slots: r.available_slots != null ? String(r.available_slots) : '',
        variant_booking_open: r.variant_booking_open !== false,
        highlights: Array.isArray(r.highlights) ? r.highlights.join('\n') : '',
        is_featured: Boolean(r.is_featured),
        display_order: String(r.display_order ?? 100)
      }])));
    } catch (err) {
      toast(describeCatalogueError(err), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [campaign.id]);

  async function add() {
    if (!adding) return;
    setBusy(true);
    try {
      await saveCampaignTrek(campaign.id, adding, { display_order: String((rows.length + 1) * 10) }, { isNew: true });
      toast(`${names.get(adding)?.name || adding} added to the campaign.`);
      setAdding('');
      await load();
    } catch (err) {
      toast(describeCatalogueError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function save(trekId) {
    setBusy(true);
    try {
      const savedRow = await saveCampaignTrek(campaign.id, trekId, edits[trekId], { isNew: false });
      toast(
        savedRow?._variantColsPending
          ? 'Trip settings saved. Set transport-option prices and seats in “Transport options and prices” below.'
          : 'Trip & variant settings saved.'
      );
      await load();
    } catch (err) {
      toast(describeCatalogueError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function remove(trekId) {
    setBusy(true);
    try {
      await removeCampaignTrek(campaign.id, trekId);
      toast('Trip removed from the campaign (the trip itself is unchanged).');
      await load();
    } catch (err) {
      toast(describeCatalogueError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  const available = treks.filter((t) => !rows.some((r) => r.trek_id === t.id));

  return (
    <div className="space-y-3">
      {loading ? (
        <p className="text-xs text-cream/55">Loading trips…</p>
      ) : rows.length === 0 ? (
        <p className="text-xs text-cream/55">No trips in this campaign yet.</p>
      ) : (
        rows.map((r) => {
          const t = names.get(r.trek_id);
          const e = edits[r.trek_id] || {};
          return (
            <div key={r.trek_id} className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-cream font-semibold">{t?.name || r.trek_id}</span>
                  <span className="ml-2 text-cream/45">
                    Regular price: {t?.price != null ? `₹${Number(t.price).toLocaleString('en-IN')}` : 'not set'}
                    {t?.publication_status && t.publication_status !== 'published' ? ` · ${t.publication_status} (hidden)` : ''}
                    {t?.availability_status && t.availability_status !== 'available' ? ` · ${t.availability_status.replace('_', ' ')}` : ''}
                  </span>
                </div>
                {canEdit && (
                  <Button type="button" variant="danger" disabled={busy} onClick={() => remove(r.trek_id)} aria-label={`Remove ${t?.name || r.trek_id}`}>
                    <X size={12} />
                  </Button>
                )}
              </div>
              <div className="grid sm:grid-cols-3 gap-2">
                <Field label="With Transport Original (₹)" hint="Campaign regular price">
                  <TextInput type="number" min="1" disabled={!canEdit} value={e.original_price_inr} onChange={(v) => setEdits({ ...edits, [r.trek_id]: { ...e, original_price_inr: v } })} />
                </Field>
                <Field label="With Transport Offer (₹/pax)" hint="Charged while offer active">
                  <TextInput type="number" min="1" disabled={!canEdit} value={e.promo_price_inr} onChange={(v) => setEdits({ ...edits, [r.trek_id]: { ...e, promo_price_inr: v } })} />
                </Field>
                <Field label="Transport Tariff Ref (₹)" hint="Optional transport breakdown">
                  <TextInput type="number" min="0" disabled={!canEdit} value={e.transport_price_inr} onChange={(v) => setEdits({ ...edits, [r.trek_id]: { ...e, transport_price_inr: v } })} />
                </Field>
              </div>
              <div className="grid sm:grid-cols-3 gap-2">
                <Field label="Without Transport Original (₹)">
                  <TextInput type="number" min="1" disabled={!canEdit} value={e.without_transport_original_inr} onChange={(v) => setEdits({ ...edits, [r.trek_id]: { ...e, without_transport_original_inr: v } })} />
                </Field>
                <Field label="Without Transport Offer (₹/pax)">
                  <TextInput type="number" min="1" disabled={!canEdit} value={e.without_transport_promo_inr} onChange={(v) => setEdits({ ...edits, [r.trek_id]: { ...e, without_transport_promo_inr: v } })} />
                </Field>
                <Field label="Available Slots (optional)">
                  <TextInput type="number" min="0" disabled={!canEdit} value={e.available_slots} onChange={(v) => setEdits({ ...edits, [r.trek_id]: { ...e, available_slots: v } })} />
                </Field>
              </div>
              <div className="grid sm:grid-cols-3 gap-2 items-center">
                <Field label="Display order">
                  <TextInput type="number" min="0" disabled={!canEdit} value={e.display_order} onChange={(v) => setEdits({ ...edits, [r.trek_id]: { ...e, display_order: v } })} />
                </Field>
                <div className="pt-5">
                  <Toggle checked={Boolean(e.is_featured)} onChange={(v) => canEdit && setEdits({ ...edits, [r.trek_id]: { ...e, is_featured: v } })} label="Featured" />
                </div>
                <div className="pt-5">
                  <Toggle checked={e.variant_booking_open !== false} onChange={(v) => canEdit && setEdits({ ...edits, [r.trek_id]: { ...e, variant_booking_open: v } })} label="Booking Open" />
                </div>
              </div>
              <Field label="Highlights for this trip only (one per line)">
                <TextArea rows={2} disabled={!canEdit} value={e.highlights} onChange={(v) => setEdits({ ...edits, [r.trek_id]: { ...e, highlights: v } })} />
              </Field>
              {canEdit && (
                <div className="flex justify-end">
                  <Button type="button" variant="ghost" disabled={busy} onClick={() => save(r.trek_id)}>Save trip settings</Button>
                </div>
              )}
            </div>
          );
        })
      )}
      {canEdit && (
        <div className="flex gap-2 items-end">
          <Field label="Add a trip" className="flex-1">
            <Select
              value={adding}
              onChange={setAdding}
              options={[{ value: '', label: 'Choose a trip…' }, ...available.map((t) => ({ value: t.id, label: `${t.name || t.id}${t.publication_status !== 'published' ? ` (${t.publication_status})` : ''}` }))]}
            />
          </Field>
          <Button type="button" disabled={busy || !adding} onClick={add}><Plus size={13} /> Add</Button>
        </div>
      )}
    </div>
  );
}

export default function CampaignManagerView() {
  const { canAccess, canMutate: canMutateFn } = useAdminControl();
  const canMutate = () => canMutateFn('cms', 'edit') || canMutateFn('treks', 'edit');
  const campaigns = useTable('seasonal_campaigns', { order: 'display_order' });
  const treks = useTable('treks', { select: 'id, name, price, publication_status, availability_status', order: 'name' });
  const coupons = useTable('coupons', { select: 'id, code, title, is_active, archived_at', order: 'code' });
  const [editing, setEditing] = useState(null);
  const [tripsFor, setTripsFor] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const canEdit = canAccess('campaigns') && canMutate();
  const missing = campaigns.error && isMissingCatalogueSchema({ message: campaigns.error });
  const couponCodes = useMemo(() => new Map(coupons.rows.map((c) => [c.id, c])), [coupons.rows]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const saved = await saveCampaign(editing);
      toast(editing.id ? 'Campaign saved.' : 'Campaign created. Add its trips next.');
      setEditing(null);
      campaigns.reload();
      if (!editing.id && saved?.id) setTripsFor(saved);
    } catch (err) {
      toast(describeCatalogueError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    setBusy(true);
    try {
      await deleteCampaign(deleting.id);
      toast(`Campaign “${deleting.title}” deleted. Its trips are unchanged.`);
      setDeleting(null);
      campaigns.reload();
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
      const url = await uploadCatalogueImage('hero-images', 'campaigns', file);
      setEditing((cur) => ({ ...cur, banner_image_url: url }));
      toast('Banner uploaded. Save to apply it.');
    } catch (err) {
      toast(err?.message || 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  }

  const couponOptions = [
    { value: '', label: 'No coupon' },
    ...coupons.rows.filter((c) => !c.archived_at).map((c) => ({ value: c.id, label: `${c.code}${c.is_active ? '' : ' (paused)'}` }))
  ];

  return (
    <EditorShell
      title="Seasonal Campaigns"
      subtitle="Group trips under a seasonal offer with its own banner, dates, highlights, promotional prices and coupon. Highlights stay with the campaign; they are not added to other treks."
      action={canEdit && (
        <Button type="button" onClick={() => setEditing(emptyForm())}><Plus size={14} /> New campaign</Button>
      )}
    >
      {missing && (
        <div className="mb-5 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-cream/85 flex gap-3">
          <AlertTriangle size={16} className="text-amber-300 shrink-0" aria-hidden />
          <div>Campaigns need staging step 50 (<code>50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql</code>).</div>
        </div>
      )}
      {campaigns.error && !missing && <p className="mb-3 text-xs text-ember">Could not load campaigns: {campaigns.error}</p>}

      {campaigns.loading && campaigns.rows.length === 0 ? (
        <EmptyState>Loading campaigns…</EmptyState>
      ) : campaigns.rows.length === 0 ? (
        <EmptyState>No campaigns yet.</EmptyState>
      ) : (
        <div className="space-y-3">
          {campaigns.rows.map((c) => {
            const st = campaignState(c);
            const coupon = c.coupon_id ? couponCodes.get(c.coupon_id) : null;
            return (
              <div key={c.id} data-testid={`campaign-row-${c.slug}`} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-4 text-xs flex flex-wrap gap-4 justify-between">
                <div className="flex gap-3 min-w-0">
                  {c.banner_image_url ? (
                    <img src={c.banner_image_url} alt="" className="h-16 w-24 rounded-lg object-cover border border-cream/10" loading="lazy" />
                  ) : (
                    <div className="h-16 w-24 rounded-lg border border-cream/10 grid place-items-center text-cream/30"><Megaphone size={18} /></div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-cream">{c.title}</span>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] uppercase tracking-[0.12em] ${STATE_STYLES[st]}`}>{STATE_LABELS[st]}</span>
                      {c.featured_on_homepage && <span className="text-[10px] uppercase text-ember">homepage</span>}
                    </div>
                    <div className="text-cream/50 mt-1 font-mono">/{c.slug}</div>
                    <div className="text-cream/55 mt-1 flex flex-wrap gap-x-3">
                      {coupon && <span>Coupon {coupon.code}{coupon.is_active ? '' : ' (paused)'}</span>}
                      {c.publish_at && <span>Shown from {new Date(c.publish_at).toLocaleString('en-IN')}</span>}
                      {c.starts_at && <span>Offer from {new Date(c.starts_at).toLocaleString('en-IN')}</span>}
                      {c.ends_at && <span>Ends {new Date(c.ends_at).toLocaleString('en-IN')}</span>}
                      {Array.isArray(c.highlights) && c.highlights.length > 0 && <span>{c.highlights.length} highlights</span>}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 items-start">
                  <Button type="button" variant="ghost" onClick={() => setTripsFor(c)}>Trips</Button>
                  {canEdit && (
                    <>
                      <Button type="button" variant="ghost" onClick={() => setEditing(rowToForm(c))}><Pencil size={12} /> Edit</Button>
                      <Button type="button" variant="danger" onClick={() => setDeleting(c)}><Trash2 size={12} /></Button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <AdminDialog title={editing.id ? `Edit ${editing.title}` : 'New campaign'} onCancel={() => !busy && setEditing(null)} wide>
          <form onSubmit={submit} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Title">
                <TextInput value={editing.title} onChange={(v) => setEditing({ ...editing, title: v, slug: editing.id ? editing.slug : slugify(v) })} />
              </Field>
              <Field label="Address (slug)">
                <TextInput value={editing.slug} onChange={(v) => setEditing({ ...editing, slug: v.toLowerCase() })} />
              </Field>
            </div>
            <Field label="Subtitle (optional)">
              <TextInput value={editing.subtitle} onChange={(v) => setEditing({ ...editing, subtitle: v })} />
            </Field>
            <Field label="Description (optional)">
              <TextArea rows={3} value={editing.description} onChange={(v) => setEditing({ ...editing, description: v })} />
            </Field>
            <Field label="Campaign highlights (one per line)" hint="Only for this campaign. Do not list things a trip does not include.">
              <TextArea rows={4} value={editing.highlights} onChange={(v) => setEditing({ ...editing, highlights: v })} />
            </Field>
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="Status">
                <Select value={editing.status} onChange={(v) => setEditing({ ...editing, status: v })} options={CAMPAIGN_STATUS_OPTIONS} />
              </Field>
              <Field label="Coupon (optional)" hint="Managed under Coupons.">
                <Select value={editing.coupon_id} onChange={(v) => setEditing({ ...editing, coupon_id: v })} options={couponOptions} />
              </Field>
              <Field label="Contact phone (optional)">
                <TextInput value={editing.contact_phone} onChange={(v) => setEditing({ ...editing, contact_phone: v })} />
              </Field>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="Show on the site from (optional)">
                <TextInput type="datetime-local" value={editing.publish_at} onChange={(v) => setEditing({ ...editing, publish_at: v })} />
              </Field>
              <Field label="Offer starts (optional)">
                <TextInput type="datetime-local" value={editing.starts_at} onChange={(v) => setEditing({ ...editing, starts_at: v })} />
              </Field>
              <Field label="Ends (optional)">
                <TextInput type="datetime-local" value={editing.ends_at} onChange={(v) => setEditing({ ...editing, ends_at: v })} />
              </Field>
            </div>
            <Field label="Banner image (optional)" hint="https:// or /images/ link, or upload one.">
              <div className="flex gap-2 items-center">
                <TextInput value={editing.banner_image_url} onChange={(v) => setEditing({ ...editing, banner_image_url: v })} />
                <label className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-cream/20 text-xs text-cream/85 ${uploading ? 'opacity-50' : 'cursor-pointer hover:border-cream/60'}`}>
                  <Upload size={12} /> {uploading ? 'Uploading…' : 'Upload'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={uploading} onChange={(e) => onUpload(e.target.files?.[0])} />
                </label>
              </div>
            </Field>
            <div className="grid sm:grid-cols-3 gap-3 items-end">
              <Toggle checked={editing.is_enabled} onChange={(v) => setEditing({ ...editing, is_enabled: v })} label="Enabled" />
              <Toggle checked={editing.featured_on_homepage} onChange={(v) => setEditing({ ...editing, featured_on_homepage: v })} label="Feature on homepage" />
              <Field label="Display order">
                <TextInput type="number" min="0" value={editing.display_order} onChange={(v) => setEditing({ ...editing, display_order: v })} />
              </Field>
            </div>
            <p className="text-[11px] text-cream/50">Visitors see a campaign only when it is Published, Enabled, past “Show from” and before “Ends”.</p>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>{editing.id ? 'Save' : 'Create campaign'}</Button>
            </div>
          </form>
        </AdminDialog>
      )}

      {tripsFor && (
        <AdminDialog title={`Trips in “${tripsFor.title}”`} onCancel={() => setTripsFor(null)} wide>
          <TripsPanel campaign={tripsFor} treks={treks.rows} canEdit={canEdit} />
          <CampaignPackagesPanel campaign={tripsFor} canEdit={canEdit} />
          <div className="flex justify-end">
            <Button type="button" variant="ghost" onClick={() => setTripsFor(null)}>Close</Button>
          </div>
        </AdminDialog>
      )}

      {deleting && (
        <AdminDialog title={`Delete “${deleting.title}”?`} onCancel={() => !busy && setDeleting(null)}>
          <p className="text-sm text-cream/80">
            The campaign and its trip list are removed. The trips themselves, their prices and the coupon are not changed. To keep it for later, set its status to Archived instead.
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

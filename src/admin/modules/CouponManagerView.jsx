/**
 * Coupon manager (staging step 50).
 *
 * Create, edit, pause/activate, delete and audit coupons. Every write runs
 * through an admin RPC that checks the role and the step-up session on the
 * server; the list reloads from the database after each action, so what is
 * shown is what is stored. Deleting asks for the code to be typed; a coupon
 * that was already used is archived by the server (history kept) and the
 * admin is told so.
 */
import { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, History, Pause, Play, Search, AlertTriangle } from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Field, TextInput, TextArea, Select, Toggle, Button, EmptyState, toast, useTable } from '../editors/_shared.jsx';
import AdminDialog, { TrekMultiSelect } from '../editors/AdminDialog.jsx';
import { formatPaise } from '../../lib/pricing.js';
import {
  couponToForm, validateCouponForm, saveCoupon, setCouponActive, deleteCoupon, couponUsage,
  releaseCouponReservation, couponStatus, COUPON_STATUS_LABELS, describeDiscount, describeCouponError,
  isMissingCouponFunctions
} from '../../lib/couponAdmin.js';

const STEP_UP_SCOPE = 'coupon_management';

const FILTERS = [
  ['all', 'All'],
  ['active', 'Active'],
  ['scheduled', 'Scheduled'],
  ['paused', 'Paused'],
  ['expired', 'Expired'],
  ['used_up', 'Limit reached'],
  ['archived', 'Archived']
];

const STATUS_STYLES = {
  active: 'bg-moss/20 text-moss border-moss/40',
  scheduled: 'bg-sky-500/15 text-sky-300 border-sky-400/40',
  paused: 'bg-cream/10 text-cream/70 border-cream/20',
  expired: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  used_up: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  archived: 'bg-cream/5 text-cream/45 border-cream/15'
};

function formatDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : null;
}

export default function CouponManagerView({ embedded = false }) {
  const { canAccess, requestStepUp } = useAdminControl();
  const coupons = useTable('coupons', { order: 'created_at', ascending: false });
  const treks = useTable('treks', { select: 'id, name, publication_status', order: 'name' });

  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null); // form state
  const [deleting, setDeleting] = useState(null); // coupon row
  const [confirmText, setConfirmText] = useState('');
  const [usageFor, setUsageFor] = useState(null); // { coupon, rows, loading }
  const [busy, setBusy] = useState(false);
  const [needsMigration, setNeedsMigration] = useState(false);

  const canManage = canAccess('coupons');
  const trekNames = useMemo(() => new Map(treks.rows.map((t) => [t.id, t.name || t.id])), [treks.rows]);
  // Rows read before step 50 have no archived_at column at all.
  const schemaReady = coupons.rows.length === 0 || Object.prototype.hasOwnProperty.call(coupons.rows[0], 'archived_at');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return coupons.rows
      .map((c) => ({ ...c, _status: couponStatus(c) }))
      .filter((c) => (filter === 'all' ? c._status !== 'archived' : c._status === filter))
      .filter((c) => !q || `${c.code} ${c.title || ''} ${c.description || ''}`.toLowerCase().includes(q));
  }, [coupons.rows, filter, query]);

  const counts = useMemo(() => {
    const out = {};
    for (const c of coupons.rows) {
      const s = couponStatus(c);
      out[s] = (out[s] || 0) + 1;
    }
    out.all = coupons.rows.length - (out.archived || 0);
    return out;
  }, [coupons.rows]);

  function fail(err) {
    if (isMissingCouponFunctions(err)) setNeedsMigration(true);
    toast(describeCouponError(err), 'error');
  }

  async function withStepUp(fn) {
    await requestStepUp(STEP_UP_SCOPE);
    return fn();
  }

  async function submitForm(e) {
    e.preventDefault();
    const problem = validateCouponForm(editing);
    if (problem) return toast(problem, 'error');
    setBusy(true);
    try {
      const res = await withStepUp(() => saveCoupon(editing));
      toast(res?.created ? `Coupon ${res.code} created.` : `Coupon ${res?.code || editing.code} saved.`);
      setEditing(null);
      coupons.reload();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(c) {
    setBusy(true);
    try {
      const res = await withStepUp(() => setCouponActive(c.id, !c.is_active));
      toast(res?.is_active ? `Coupon ${c.code} is active.` : `Coupon ${c.code} is paused.`);
      coupons.reload();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete(e) {
    e.preventDefault();
    if (!deleting) return;
    if (confirmText.trim().toUpperCase() !== deleting.code) {
      return toast(`Type ${deleting.code} exactly to confirm.`, 'error');
    }
    setBusy(true);
    try {
      const res = await withStepUp(() => deleteCoupon(deleting.id, confirmText));
      toast(res?.message || `Coupon ${deleting.code} removed.`, res?.action === 'archived' ? 'warning' : 'success');
      setDeleting(null);
      setConfirmText('');
      coupons.reload();
    } catch (err) {
      fail(err);
      coupons.reload();
    } finally {
      setBusy(false);
    }
  }

  async function openUsage(c) {
    setUsageFor({ coupon: c, rows: [], loading: true });
    try {
      const list = await couponUsage(c.id);
      setUsageFor({ coupon: c, rows: list, loading: false });
    } catch (err) {
      fail(err);
      setUsageFor({ coupon: c, rows: [], loading: false, error: describeCouponError(err) });
    }
  }

  async function release(r) {
    const reason = window.prompt('Why is this reserved use being released? (for the audit log)', 'Enquiry did not become a booking');
    if (!reason || !reason.trim()) return;
    setBusy(true);
    try {
      await withStepUp(() => releaseCouponReservation(r.id, reason.trim()));
      toast('Reserved use released.');
      coupons.reload();
      if (usageFor?.coupon) await openUsage(usageFor.coupon);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([k, label]) => (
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
      <div className="flex items-center gap-2">
        <label className="relative">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-cream/40" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search code or title"
            aria-label="Search coupons"
            className="pl-8 pr-3 py-2 rounded-full bg-cream/[0.05] border border-cream/15 text-xs text-cream focus:border-ember focus:outline-none"
          />
        </label>
        {canManage && (
          <Button type="button" onClick={() => setEditing(couponToForm(null))}>
            <Plus size={14} /> New coupon
          </Button>
        )}
      </div>
    </div>
  );

  const body = (
    <>
      {(needsMigration || !schemaReady) && (
        <div className="mb-5 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-cream/85 flex gap-3">
          <AlertTriangle size={16} className="text-amber-300 shrink-0" aria-hidden />
          <div>
            Coupon editing, deletion and usage history need staging step 50
            (<code>50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql</code>). Until it is run, changes here will be refused by the server.
          </div>
        </div>
      )}
      {header}
      {coupons.error && <p className="mb-3 text-xs text-ember">Could not load coupons: {coupons.error}</p>}
      {coupons.loading && coupons.rows.length === 0 ? (
        <EmptyState>Loading coupons…</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>{filter === 'all' && !query ? 'No coupons yet.' : 'No coupons match this filter.'}</EmptyState>
      ) : (
        <div className="space-y-3">
          {rows.map((c) => {
            const eligible = Array.isArray(c.eligible_destinations) ? c.eligible_destinations : [];
            const archived = c._status === 'archived';
            return (
              <div key={c.id} data-testid={`coupon-row-${c.code}`} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-sm text-cream">{c.code}</span>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] uppercase tracking-[0.12em] ${STATUS_STYLES[c._status]}`}>
                        {COUPON_STATUS_LABELS[c._status]}
                      </span>
                    </div>
                    <div className="text-cream/80 mt-1">{c.title}</div>
                    <div className="text-cream/55 mt-1 flex flex-wrap gap-x-4 gap-y-1">
                      <span>{describeDiscount(c)}</span>
                      <span>Used {Number(c.usage_count || 0)}{c.usage_limit != null ? ` / ${c.usage_limit}` : ' (no limit)'}</span>
                      {c.per_user_limit != null && <span>{c.per_user_limit} per customer</span>}
                      {Number(c.min_booking_paise || 0) > 0 && <span>Min booking {formatPaise(c.min_booking_paise)}</span>}
                      {c.starts_at && <span>From {formatDate(c.starts_at)}</span>}
                      {c.expires_at && <span>Until {formatDate(c.expires_at)}</span>}
                    </div>
                    <div className="text-cream/45 mt-1">
                      {eligible.length ? `Only: ${eligible.map((id) => trekNames.get(id) || id).join(', ')}` : 'All trips'}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="ghost" onClick={() => openUsage(c)}>
                      <History size={13} /> Usage
                    </Button>
                    {canManage && !archived && (
                      <>
                        <Button type="button" variant="ghost" onClick={() => setEditing(couponToForm(c))}>
                          <Pencil size={13} /> Edit
                        </Button>
                        <Button type="button" variant="ghost" disabled={busy} onClick={() => toggleActive(c)}>
                          {c.is_active ? <><Pause size={13} /> Pause</> : <><Play size={13} /> Activate</>}
                        </Button>
                        <Button type="button" variant="danger" onClick={() => { setDeleting(c); setConfirmText(''); }}>
                          <Trash2 size={13} /> Delete
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <AdminDialog title={editing.id ? `Edit coupon ${editing.code}` : 'New coupon'} onCancel={() => !busy && setEditing(null)} wide>
          <form onSubmit={submitForm} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Code" hint={editing.id ? 'A code cannot be changed after it is created.' : '3–32 letters, digits, - or _'}>
                <TextInput value={editing.code} disabled={Boolean(editing.id)} onChange={(v) => setEditing({ ...editing, code: v.toUpperCase() })} placeholder="TREK10" />
              </Field>
              <Field label="Title">
                <TextInput value={editing.title} onChange={(v) => setEditing({ ...editing, title: v })} placeholder="Monsoon 10% off" />
              </Field>
            </div>
            <Field label="Description (optional)">
              <TextArea rows={2} value={editing.description} onChange={(v) => setEditing({ ...editing, description: v })} />
            </Field>
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="Discount type">
                <Select
                  value={editing.discount_type}
                  onChange={(v) => setEditing({ ...editing, discount_type: v, discount_per_person: v === 'fixed' ? editing.discount_per_person : false })}
                  options={[{ value: 'percentage', label: 'Percentage (%)' }, { value: 'fixed', label: 'Fixed amount (₹)' }]}
                />
              </Field>
              <Field label={editing.discount_type === 'percentage' ? 'Percent off' : 'Amount off (₹)'}>
                <TextInput type="number" min="1" value={editing.discount_value} onChange={(v) => setEditing({ ...editing, discount_value: v })} />
              </Field>
              {editing.discount_type === 'percentage' ? (
                <Field label="Maximum discount (₹, optional)">
                  <TextInput type="number" min="1" value={editing.max_discount_inr} onChange={(v) => setEditing({ ...editing, max_discount_inr: v })} />
                </Field>
              ) : (
                <Field label="Applies">
                  <Select
                    value={editing.discount_per_person ? 'person' : 'booking'}
                    onChange={(v) => setEditing({ ...editing, discount_per_person: v === 'person' })}
                    options={[{ value: 'booking', label: 'Once per booking' }, { value: 'person', label: 'Per person' }]}
                  />
                </Field>
              )}
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <Field label="Minimum booking (₹)">
                <TextInput type="number" min="0" value={editing.min_booking_inr} onChange={(v) => setEditing({ ...editing, min_booking_inr: v })} />
              </Field>
              <Field label="Total uses (empty = no limit)">
                <TextInput type="number" min="1" value={editing.usage_limit} onChange={(v) => setEditing({ ...editing, usage_limit: v })} />
              </Field>
              <Field label="Uses per customer (empty = no limit)">
                <TextInput type="number" min="1" value={editing.per_user_limit} onChange={(v) => setEditing({ ...editing, per_user_limit: v })} />
              </Field>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Starts (optional)">
                <TextInput type="datetime-local" value={editing.starts_at} onChange={(v) => setEditing({ ...editing, starts_at: v })} />
              </Field>
              <Field label="Expires (optional)">
                <TextInput type="datetime-local" value={editing.expires_at} onChange={(v) => setEditing({ ...editing, expires_at: v })} />
              </Field>
            </div>
            <Field label="Applicable trips" hint="Leave all unticked to allow every trip.">
              <TrekMultiSelect treks={treks.rows} value={editing.eligible_trek_ids} onChange={(ids) => setEditing({ ...editing, eligible_trek_ids: ids })} />
            </Field>
            <Toggle checked={editing.is_active} onChange={(v) => setEditing({ ...editing, is_active: v })} label="Active (customers can apply it)" />
            <p className="text-[11px] text-cream/50">
              The discount is calculated on the server when a customer previews a price or submits an enquiry. Saving asks for your authenticator code if your privileged session has expired.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" loading={busy}>{editing.id ? 'Save changes' : 'Create coupon'}</Button>
            </div>
          </form>
        </AdminDialog>
      )}

      {deleting && (
        <AdminDialog title={`Delete coupon ${deleting.code}?`} onCancel={() => !busy && setDeleting(null)}>
          <form onSubmit={confirmDelete} className="space-y-3 text-sm">
            {Number(deleting.usage_count || 0) > 0 ? (
              <p className="text-amber-200">
                This coupon has been used {deleting.usage_count} time(s). It will be <strong>archived</strong> instead of deleted: it stops working immediately, and its usage history stays on the enquiries and bookings it was used on.
              </p>
            ) : (
              <p className="text-cream/80">This coupon has not been used. It will be permanently deleted.</p>
            )}
            <Field label={`Type ${deleting.code} to confirm`}>
              <TextInput value={confirmText} autoFocus onChange={(v) => setConfirmText(v.toUpperCase())} aria-label="Confirm coupon code" />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setDeleting(null)}>Cancel</Button>
              <Button type="submit" variant="danger" disabled={busy || confirmText.trim().toUpperCase() !== deleting.code}>
                <Trash2 size={13} /> {busy ? 'Working…' : 'Delete coupon'}
              </Button>
            </div>
          </form>
        </AdminDialog>
      )}

      {usageFor && (
        <AdminDialog title={`Usage of ${usageFor.coupon.code}`} onCancel={() => setUsageFor(null)} wide>
          {usageFor.loading ? (
            <p className="text-sm text-cream/60">Loading…</p>
          ) : usageFor.error ? (
            <p className="text-sm text-ember">{usageFor.error}</p>
          ) : usageFor.rows.length === 0 ? (
            <p className="text-sm text-cream/60">This coupon has not been used yet.</p>
          ) : (
            <div className="divide-y divide-cream/10 text-xs">
              {usageFor.rows.map((r) => (
                <div key={r.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-cream">
                      {r.enquiry_ref || r.booking_ref || '—'} · {r.trek_name || 'Trip'}
                    </div>
                    <div className="text-cream/55">
                      {formatDate(r.redeemed_at)} · {formatPaise(r.subtotal_paise)} − {formatPaise(r.discount_paise)} = {formatPaise(r.final_amount_paise)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="uppercase text-[10px] tracking-[0.12em] text-ember">{r.status}</span>
                    {canManage && r.status === 'reserved' && (
                      <Button type="button" variant="ghost" disabled={busy} onClick={() => release(r)}>Release</Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end">
            <Button type="button" variant="ghost" onClick={() => setUsageFor(null)}>Close</Button>
          </div>
        </AdminDialog>
      )}
    </>
  );

  if (embedded) return body;
  return (
    <EditorShell
      title="Coupons"
      subtitle="Create, edit, pause and delete coupons. Discounts are checked and calculated on the server; a used coupon is archived instead of deleted so booking history stays intact."
    >
      {body}
    </EditorShell>
  );
}

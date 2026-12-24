/**
 * Trip Status (staging step 52): one place to publish trips, open or close
 * booking and mark them Coming Soon — without editing code.
 *
 * Draft · Under review · Published (listed, not bookable) · Booking open ·
 * Coming soon · Temporarily unavailable · Archived.
 *
 * The status is read from the trip's existing columns; changes go through
 * `admin_set_trek_lifecycle` (catalogue editors, authenticator step-up,
 * audited). The server refuses enquiries for any trip that is not Booking open.
 */
import { useMemo, useState } from 'react';
import { Search, AlertTriangle, ListChecks } from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Field, TextArea, Select, Button, EmptyState, toast, useTable } from '../editors/_shared.jsx';
import AdminDialog from '../editors/AdminDialog.jsx';
import {
  LIFECYCLE_STATES, LIFECYCLE_LABELS, deriveTripLifecycle, validateLifecycleChange, setTripLifecycle,
  describeLifecycleError, isMissingLifecycleFunction
} from '../../lib/tripLifecycle.js';

const STEP_UP_SCOPE = 'catalogue_management';

const STATE_STYLES = {
  draft: 'bg-cream/5 text-cream/55 border-cream/15',
  under_review: 'bg-sky-500/10 text-sky-300 border-sky-400/40',
  published: 'bg-cream/10 text-cream/80 border-cream/25',
  booking_open: 'bg-moss/20 text-moss border-moss/40',
  coming_soon: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  temporarily_unavailable: 'bg-rose-500/10 text-rose-300 border-rose-400/40',
  archived: 'bg-cream/5 text-cream/40 border-cream/10',
  hidden: 'bg-cream/5 text-cream/45 border-cream/15'
};

const formatPrice = (p) => (Number(p) > 0 ? `₹${Number(p).toLocaleString('en-IN')}` : 'No price');

export default function TripStatusView() {
  const { canAccess, canMutate: canMutateFn, requestStepUp } = useAdminControl();
  const canMutate = () => canMutateFn('treks', 'edit') || canMutateFn('treks', 'publish');
  const treks = useTable('treks', {
    select: 'id, name, region, district, price, publication_status, availability_status, is_active, is_open, bookable',
    order: 'name'
  });
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null); // { trip, state, reason }
  const [busy, setBusy] = useState(false);
  const [needsMigration, setNeedsMigration] = useState(false);

  const canEdit = canAccess('treks') && canMutate();

  const trips = useMemo(
    () => treks.rows.map((t) => ({ ...t, lifecycle: deriveTripLifecycle(t) })),
    [treks.rows]
  );
  const counts = useMemo(() => {
    const c = { all: trips.length };
    for (const t of trips) c[t.lifecycle] = (c[t.lifecycle] || 0) + 1;
    return c;
  }, [trips]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trips
      .filter((t) => filter === 'all' || t.lifecycle === filter)
      .filter((t) => !q || `${t.name} ${t.id} ${t.region || ''} ${t.district || ''}`.toLowerCase().includes(q));
  }, [trips, filter, query]);

  async function submit(e) {
    e.preventDefault();
    const problem = validateLifecycleChange({ state: editing.state, reason: editing.reason, price: editing.trip.price });
    if (problem) {
      toast(problem, 'error');
      return;
    }
    setBusy(true);
    try {
      await requestStepUp(STEP_UP_SCOPE);
      const res = await setTripLifecycle(editing.trip.id, editing.state, editing.reason);
      toast(`${editing.trip.name}: ${LIFECYCLE_LABELS[res?.after] || LIFECYCLE_LABELS[editing.state]}.`);
      for (const w of res?.warnings || []) toast(w, 'error');
      setEditing(null);
      treks.reload();
    } catch (err) {
      if (isMissingLifecycleFunction(err)) setNeedsMigration(true);
      toast(describeLifecycleError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  const chosen = editing ? LIFECYCLE_STATES.find((s) => s.value === editing.state) : null;

  return (
    <EditorShell
      title="Trip Status"
      subtitle="Publish trips, open or close booking, and mark trips Coming Soon. Only trips marked Booking open accept enquiries — the server refuses all others, whichever way the request arrives."
    >
      {needsMigration && (
        <div className="mb-5 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-xs text-cream/85 flex gap-3">
          <AlertTriangle size={16} className="text-amber-300 shrink-0" aria-hidden />
          <div>Changing status needs staging step 52 (<code>52_TRIP_LIFECYCLE_AND_BOOKING_GUARD_MIGRATION.sql</code>). The list below is read-only until then.</div>
        </div>
      )}
      {treks.error && <p className="mb-3 text-xs text-ember">Could not load trips: {treks.error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap gap-2">
          {[['all', 'All'], ...LIFECYCLE_STATES.map((s) => [s.value, s.label]), ['hidden', LIFECYCLE_LABELS.hidden]]
            .filter(([k]) => k === 'all' || counts[k])
            .map(([k, label]) => (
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
            placeholder="Search trips"
            aria-label="Search trips"
            className="pl-8 pr-3 py-2 rounded-full bg-cream/[0.05] border border-cream/15 text-xs text-cream focus:border-ember focus:outline-none"
          />
        </label>
      </div>

      {treks.loading && trips.length === 0 ? (
        <EmptyState>Loading trips…</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>No trips match.</EmptyState>
      ) : (
        <div className="space-y-2" data-trip-status-list>
          {rows.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-cream/10 bg-cream/[0.03] px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-cream truncate">{t.name}</div>
                <div className="text-[11px] text-cream/50 truncate">
                  {t.id} · {[t.district, t.region].filter(Boolean).join(' · ') || 'No region'} · {formatPrice(t.price)}
                </div>
              </div>
              <span className={`px-2.5 py-1 rounded-full border text-[11px] font-medium ${STATE_STYLES[t.lifecycle]}`} data-lifecycle={t.lifecycle}>
                {LIFECYCLE_LABELS[t.lifecycle]}
              </span>
              {canEdit && (
                <Button type="button" variant="ghost" onClick={() => setEditing({ trip: t, state: t.lifecycle === 'hidden' ? 'draft' : t.lifecycle, reason: '' })}>
                  <ListChecks size={14} /> Change
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      {editing && (
        <AdminDialog title={`Status — ${editing.trip.name}`} onCancel={() => !busy && setEditing(null)}>
          <form onSubmit={submit} className="space-y-4">
            <p className="text-xs text-cream/60">
              Now: <strong className="text-cream">{LIFECYCLE_LABELS[editing.trip.lifecycle]}</strong> · {formatPrice(editing.trip.price)}
            </p>
            <Field label="New status" hint={chosen?.hint}>
              <Select
                value={editing.state}
                onChange={(v) => setEditing((cur) => ({ ...cur, state: v }))}
                options={LIFECYCLE_STATES.map((s) => ({ value: s.value, label: s.label }))}
              />
            </Field>
            <Field label="Reason (kept in the audit log)" hint="Optional, up to 300 characters.">
              <TextArea rows={2} maxLength={300} value={editing.reason} onChange={(v) => setEditing((cur) => ({ ...cur, reason: v }))} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button>
              <Button type="submit" loading={busy} disabled={busy}>Save status</Button>
            </div>
          </form>
        </AdminDialog>
      )}
    </EditorShell>
  );
}

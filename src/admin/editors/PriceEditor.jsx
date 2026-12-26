/**
 * Master Trip Price & Availability Editor (Phase 4)
 *
 * Enforces three distinct operational states across the full public catalogue:
 *   1. Available   : Starting price required (> 0); currency, unit, offer, group rates supported.
 *   2. Closed      : Price input hidden & never required; disables booking; preserves history.
 *   3. Coming Soon : Optional starting price (can be undecided); marks Upcoming; booking disabled.
 */
import { useMemo, useRef, useState } from 'react';
import { History, Lock, Info } from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import {
  CURRENCY_OPTIONS,
  PRICE_UNIT_OPTIONS,
  PRICING_STATUS,
  PRICING_STATUS_OPTIONS,
  formatMoney,
  isLockedComingSoonTrek,
  priceUnitLabel,
  pricingStatusLabel,
  validatePricingInput
} from '../../lib/pricingRules.js';
import { EXPERIENCE_CATEGORIES } from '../../lib/unifiedCatalog.js';
import { useAdminCatalogue, saveUnifiedPricingRecord } from './useAdminCatalogue.js';
import { CatalogueFilterBar, filterCatalogueTrips } from './CatalogueFilterBar.jsx';
import { EditorShell, LiveBadge, Field, Button, TextInput, TextArea, Select, toast } from './_shared.jsx';

export default function PriceEditor() {
  const { user, canMutate } = useAdminControl();
  const canEdit = canMutate('treks', 'edit') || canMutate('cms', 'edit');
  const [includeLandmarks, setIncludeLandmarks] = useState(false);
  const { trips, raw, loading, step43Ready, reload } = useAdminCatalogue({ includeStateLandmarks: includeLandmarks });

  const [filters, setFilters] = useState({
    search: '',
    category: 'all',
    country: 'all',
    state: 'all',
    pubStatus: 'all',
    pricingStatus: 'all',
    completeness: 'all'
  });

  const [editingTrip, setEditingTrip] = useState(null);
  const [editingTierUpdatedAt, setEditingTierUpdatedAt] = useState(null);
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const activeTierFor = (trekId) =>
    raw.pricing?.find((p) => p.trek_id === trekId && p.is_active && p.tier_key === 'default') ||
    raw.pricing?.find((p) => p.trek_id === trekId && p.is_active && p.tier_key === 'standard') ||
    raw.pricing?.find((p) => p.trek_id === trekId && p.is_active) ||
    null;

  const visible = useMemo(() => filterCatalogueTrips(trips, filters), [trips, filters]);
  const historyRows = useMemo(() => raw.history || [], [raw.history]);

  function startEdit(t) {
    const tier = activeTierFor(t.id);
    setEditingTrip(t);
    setEditingTierUpdatedAt(tier?.updated_at || null);
    setDraft({
      status: t.availabilityStatus || PRICING_STATUS.COMING_SOON,
      startingPrice: t.availabilityStatus === PRICING_STATUS.CLOSED ? '' : (t.price ?? ''),
      offerPrice: t.offerPrice ?? '',
      groupPrice: t.groupPrice ?? '',
      minGroupSize: t.minGroupSize ?? '',
      withTransportPrice: tier?.with_transport_price_paise != null ? String(Math.round(tier.with_transport_price_paise / 100)) : '',
      withoutTransportPrice: tier?.without_transport_price_paise != null ? String(Math.round(tier.without_transport_price_paise / 100)) : '',
      withTransportAvailable: tier?.with_transport_available !== false,
      withoutTransportAvailable: tier?.without_transport_available !== false,
      transportDetails: tier?.transport_details || '',
      selfArrivalReportingPoint: tier?.self_arrival_reporting_point || '',
      currency: t.currency || 'INR',
      priceUnit: t.priceUnit || 'per_person',
      effectiveDate: t.effectiveDate || new Date().toISOString().slice(0, 10),
      notes: t.pricingNotes || ''
    });
  }

  function handleStatusChange(nextStatus) {
    if (
      (isLockedComingSoonTrek(editingTrip?.id) || isLockedComingSoonTrek(editingTrip?.slug)) &&
      nextStatus === PRICING_STATUS.AVAILABLE
    ) {
      toast('Skandagiri is owner-locked to Coming Soon. Available status is disabled.', 'error');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      status: nextStatus,
      // Never retain or prompt an entered starting price when switching to Closed.
      ...(nextStatus === PRICING_STATUS.CLOSED ? { startingPrice: '', offerPrice: '', groupPrice: '' } : {})
    }));
  }

  const validation = useMemo(() => validatePricingInput(draft), [draft]);

  async function save() {
    if (!editingTrip || savingRef.current) return;
    if (!canEdit) return toast('Your role cannot edit pricing.', 'error');
    if (
      (isLockedComingSoonTrek(editingTrip?.id) || isLockedComingSoonTrek(editingTrip?.slug)) &&
      draft.status === PRICING_STATUS.AVAILABLE
    ) {
      return toast('Skandagiri is owner-locked to Coming Soon. Available status cannot be saved.', 'error');
    }
    if (!validation.ok) return toast(validation.errors[0], 'error');

    savingRef.current = true;
    setSaving(true);
    try {
      const res = await saveUnifiedPricingRecord(editingTrip, draft, {
        user,
        expectedUpdatedAt: editingTierUpdatedAt
      });
      if (res?.warning) {
        toast(res.warning, 'warning');
      } else {
        toast(`Pricing saved for ${editingTrip.name} (${pricingStatusLabel(validation.normalized.status)}).`);
      }
      setEditingTrip(null);
      setEditingTierUpdatedAt(null);
      await reload();
    } catch (e) {
      toast(e?.message || 'Could not save pricing.', 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <EditorShell
      title="Trip Price & Availability Editor"
      subtitle="Configure Available, Closed, or Coming Soon status, starting & offer fares, currency, price unit, effective date, and audit history across all public trips."
      previewHref="/pricing"
      action={<LiveBadge />}
    >
      {!step43Ready && (
        <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100">
          Migration note: Step 43 pricing history table is not installed on this database yet. Core status and price updates save cleanly; run Step 43 SQL to enable immutable price history logs.
        </div>
      )}

      {editingTrip && (
        <div className="mb-6 rounded-2xl border border-ember/40 bg-cream/[0.04] p-5 space-y-4" data-testid="price-editor-panel">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-cream/10 pb-3">
            <div>
              <div className="text-[10.5px] uppercase tracking-[0.16em] text-ember">Editing Trip Pricing</div>
              <h3 className="text-lg font-semibold text-cream mt-0.5">{editingTrip.name}</h3>
              <div className="text-xs text-cream/55">ID: {editingTrip.id} · Current public state: {pricingStatusLabel(editingTrip.availabilityStatus)}</div>
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setEditingTrip(null)}>Cancel</Button>
              <Button onClick={save} loading={saving} disabled={!canEdit || !validation.ok}>Save Pricing</Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {PRICING_STATUS_OPTIONS.map((opt) => {
              const active = draft.status === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleStatusChange(opt.value)}
                  aria-pressed={active}
                  className={`rounded-xl border p-3.5 text-left transition-colors ${
                    active ? 'border-ember bg-ember/15 text-cream' : 'border-cream/15 bg-base/40 text-cream/70 hover:border-cream/35'
                  }`}
                >
                  <div className="text-sm font-semibold">{opt.label}</div>
                  <div className="text-[11px] mt-1 opacity-80">
                    {opt.value === PRICING_STATUS.AVAILABLE && 'Requires a valid starting price. Booking/enquiry enabled.'}
                    {opt.value === PRICING_STATUS.CLOSED && 'No price asked or required. Disables new bookings while preserving history.'}
                    {opt.value === PRICING_STATUS.COMING_SOON && 'Starting price optional. Shows Coming Soon publicly; booking locked.'}
                  </div>
                </button>
              );
            })}
          </div>

          {draft.status === PRICING_STATUS.CLOSED ? (
            <div className="rounded-xl border border-cream/15 bg-base/40 p-4 text-xs text-cream/80 flex items-start gap-2.5" data-testid="closed-no-price-notice">
              <Lock size={15} className="text-amber-300 shrink-0 mt-0.5" />
              <div>
                <strong>Closed mode selected:</strong> Starting price is intentionally not requested. Saving will mark this trip as Closed on cards, modals, pricing tables, and checkout while preserving all historical price and booking records.
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field
                label={draft.status === PRICING_STATUS.AVAILABLE ? 'Starting Price *' : 'Starting Price (Optional)'}
                hint={draft.status === PRICING_STATUS.AVAILABLE ? 'Required before saving when Available.' : 'Leave blank if price is not decided yet.'}
              >
                <TextInput
                  type="number"
                  min="1"
                  aria-label="Starting price"
                  value={draft.startingPrice}
                  onChange={(v) => setDraft((p) => ({ ...p, startingPrice: v }))}
                  placeholder={draft.status === PRICING_STATUS.COMING_SOON ? 'Optional / TBA' : '4499'}
                />
              </Field>
              <Field label="Currency">
                <Select
                  aria-label="Currency"
                  value={draft.currency}
                  onChange={(v) => setDraft((p) => ({ ...p, currency: v }))}
                  options={CURRENCY_OPTIONS}
                />
              </Field>
              <Field label="Price Unit">
                <Select
                  aria-label="Price unit"
                  value={draft.priceUnit}
                  onChange={(v) => setDraft((p) => ({ ...p, priceUnit: v }))}
                  options={PRICE_UNIT_OPTIONS}
                />
              </Field>
              <Field label="Offer Price (Optional)">
                <TextInput
                  type="number"
                  min="1"
                  value={draft.offerPrice}
                  onChange={(v) => setDraft((p) => ({ ...p, offerPrice: v }))}
                  placeholder="Optional discounted rate"
                />
              </Field>
              <Field label="Group Package Price (Optional)">
                <TextInput
                  type="number"
                  min="1"
                  value={draft.groupPrice}
                  onChange={(v) => setDraft((p) => ({ ...p, groupPrice: v }))}
                  placeholder="Optional flat group rate"
                />
              </Field>
              <Field label="Min Group Size (Optional)">
                <TextInput
                  type="number"
                  min="1"
                  value={draft.minGroupSize}
                  onChange={(v) => setDraft((p) => ({ ...p, minGroupSize: v }))}
                  placeholder="e.g. 6"
                />
              </Field>
            </div>
          )}

          {draft.status !== PRICING_STATUS.CLOSED && (
            <div className="rounded-xl border border-cream/15 bg-base/40 p-4 space-y-3" data-testid="transport-variant-admin-panel">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-200">
                Transport Package Options (With Transport vs Without Transport)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Field label="With Transport Price (INR)" hint="Leave blank to use Starting / Offer Price.">
                  <TextInput
                    type="number"
                    min="1"
                    value={draft.withTransportPrice}
                    onChange={(v) => setDraft((p) => ({ ...p, withTransportPrice: v }))}
                    placeholder="Optional override"
                  />
                </Field>
                <Field label="Without Transport Price (INR)" hint="Leave blank if not yet verified (shows 'On enquiry').">
                  <TextInput
                    type="number"
                    min="1"
                    value={draft.withoutTransportPrice}
                    onChange={(v) => setDraft((p) => ({ ...p, withoutTransportPrice: v }))}
                    placeholder="Not configured"
                  />
                </Field>
                <label className="flex items-center gap-2 text-xs text-cream/85 pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.withTransportAvailable !== false}
                    onChange={(e) => setDraft((p) => ({ ...p, withTransportAvailable: e.target.checked }))}
                  />
                  With Transport available
                </label>
                <label className="flex items-center gap-2 text-xs text-cream/85 pt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.withoutTransportAvailable !== false}
                    onChange={(e) => setDraft((p) => ({ ...p, withoutTransportAvailable: e.target.checked }))}
                  />
                  Without Transport available
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Transport Inclusions / Pickup Summary">
                  <TextInput
                    value={draft.transportDetails}
                    onChange={(v) => setDraft((p) => ({ ...p, transportDetails: v }))}
                    placeholder="e.g. Round-trip non-AC Tempo Traveller from Bangalore"
                  />
                </Field>
                <Field label="Self-Arrival Reporting Point">
                  <TextInput
                    value={draft.selfArrivalReportingPoint}
                    onChange={(v) => setDraft((p) => ({ ...p, selfArrivalReportingPoint: v }))}
                    placeholder="e.g. Mullodi base camp homestay by 6:00 AM"
                  />
                </Field>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Effective Date">
              <TextInput
                type="date"
                value={draft.effectiveDate}
                onChange={(v) => setDraft((p) => ({ ...p, effectiveDate: v }))}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Admin Notes">
                <TextArea
                  rows={2}
                  value={draft.notes}
                  onChange={(v) => setDraft((p) => ({ ...p, notes: v }))}
                  placeholder="Reason for tariff revision, seasonal notes, or reopening date…"
                />
              </Field>
            </div>
          </div>

          {!validation.ok && (
            <div className="rounded-lg border border-red-400/40 bg-red-500/15 p-3 text-xs text-red-200 flex items-center gap-2" role="alert">
              <Info size={14} className="shrink-0" /> {validation.errors[0]}
            </div>
          )}
        </div>
      )}

      <CatalogueFilterBar
        trips={trips}
        filters={filters}
        onChange={setFilters}
        includeLandmarks={includeLandmarks}
        onToggleLandmarks={setIncludeLandmarks}
        showCompleteness={false}
      />

      <div className="rounded-2xl border border-cream/10 overflow-x-auto mb-8">
        <table className="w-full text-sm">
          <thead className="bg-cream/[0.04] text-left">
            <tr>
              <th className="px-4 py-3 text-cream/55 text-xs uppercase tracking-wider">Trip</th>
              <th className="px-4 py-3 text-cream/55 text-xs uppercase tracking-wider">Category &amp; Region</th>
              <th className="px-4 py-3 text-cream/55 text-xs uppercase tracking-wider">Availability Status</th>
              <th className="px-4 py-3 text-cream/55 text-xs uppercase tracking-wider">Starting Price</th>
              <th className="px-4 py-3 text-cream/55 text-xs uppercase tracking-wider">Offer / Group</th>
              <th className="px-4 py-3 text-cream/55 text-xs uppercase tracking-wider">Unit &amp; Effective</th>
              <th className="px-4 py-3 text-right text-cream/55 text-xs uppercase tracking-wider">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="px-4 py-8 text-cream/40 text-center">Loading catalogue pricing…</td></tr>}
            {!loading && visible.map((t) => {
              const catLabel = EXPERIENCE_CATEGORIES.find((c) => c.value === t.experienceCategory)?.label || t.experienceCategory;
              return (
                <tr key={t.id} className="border-t border-cream/5 hover:bg-cream/[0.02]">
                  <td className="px-4 py-3">
                    <div className="font-medium text-cream">{t.name}</div>
                    <div className="text-xs text-cream/45">{t.id}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-cream/75">
                    <div>{catLabel}</div>
                    <div className="text-cream/50">{[t.state, t.country].filter(Boolean).join(' · ') || t.region || '—'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${
                      t.availabilityStatus === PRICING_STATUS.AVAILABLE
                        ? 'bg-moss/15 text-emerald-200 border-moss/40'
                        : t.availabilityStatus === PRICING_STATUS.CLOSED
                          ? 'bg-red-500/15 text-red-200 border-red-400/35'
                          : 'bg-amber-500/15 text-amber-200 border-amber-400/35'
                    }`}>
                      {pricingStatusLabel(t.availabilityStatus)}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-cream">
                    {t.availabilityStatus === PRICING_STATUS.CLOSED ? (
                      <span className="text-xs text-cream/45">Hidden (Closed)</span>
                    ) : t.price != null ? (
                      formatMoney(t.price, t.currency)
                    ) : (
                      <span className="text-xs text-amber-200/80">Undecided</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-cream/80">
                    {t.offerPrice ? <div className="text-ember font-semibold">Offer: {formatMoney(t.offerPrice, t.currency)}</div> : null}
                    {t.groupPrice ? <div>Group: {formatMoney(t.groupPrice, t.currency)}</div> : (!t.offerPrice && <span className="text-cream/35">—</span>)}
                    {(() => {
                      const tier = activeTierFor(t.id);
                      const hasWithout = tier?.without_transport_price_paise != null && tier.without_transport_price_paise > 0;
                      return (
                        <div className={`mt-1 text-[10.5px] font-semibold ${hasWithout ? 'text-emerald-300' : 'text-amber-200/75'}`}>
                          {hasWithout
                            ? `No-transport: ${formatMoney(Math.round(tier.without_transport_price_paise / 100), t.currency)}`
                            : 'Needs Without-Transport price'}
                        </div>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3 text-xs text-cream/70">
                    <div>{priceUnitLabel(t.priceUnit)} · {t.currency}</div>
                    {t.effectiveDate && <div className="text-cream/45">From {t.effectiveDate}</div>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => startEdit(t)} className="text-xs link-underline text-cream">
                      Configure
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="rounded-2xl border border-cream/10 bg-cream/[0.02] p-5">
        <h3 className="text-sm font-semibold text-cream flex items-center gap-2 mb-3">
          <History size={15} className="text-ember" /> Price &amp; Status Audit History
        </h3>
        {historyRows.length === 0 ? (
          <p className="text-xs text-cream/55">No recorded price changes yet (all future price/status changes append here automatically).</p>
        ) : (
          <ul className="space-y-2 max-h-56 overflow-y-auto pr-1 text-xs">
            {historyRows.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cream/10 px-3 py-2">
                <div>
                  <span className="font-semibold text-cream">{h.trek_id}</span>{' '}
                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-amber-100 uppercase text-[10px]">{h.availability_status}</span>
                  {h.starting_price_paise != null && (
                    <span className="ml-2 text-cream/85">{formatMoney(Math.round(h.starting_price_paise / 100), h.currency)} ({priceUnitLabel(h.price_unit)})</span>
                  )}
                  {h.notes && <span className="ml-2 text-cream/55">· {h.notes}</span>}
                </div>
                <span className="text-cream/50">
                  {h.changed_by_email || 'admin'} · {new Date(h.changed_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </EditorShell>
  );
}

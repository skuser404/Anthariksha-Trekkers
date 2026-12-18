/**
 * Campaign packages (with / without transport) for one campaign — staging steps 90–95.
 * Prices, seats, coupon use and the booking switch are saved through admin_save_campaign_package
 * (catalogue editors only, fresh MFA step-up, audited). Items waiting for verification block
 * opening bookings until they are verified or removed.
 */
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Save, Truck } from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import { Field, TextInput, TextArea, Toggle, Button, toast } from './_shared.jsx';
import {
  PACKAGE_KEYS, PACKAGE_DEFAULT_LABELS, packagePayloadFromForm, formFromPackage, describePackagePrice,
  loadCampaignPackages, saveCampaignPackage, addCampaignReviewItem, resolveCampaignReviewItem, isPackagesBackendMissing,
  saveDepartureSettings
} from '../../lib/campaignPackages.js';

function PackageForm({ campaign, trip, packageKey, pkg, couponCode, canEdit, onSaved }) {
  const { requestStepUp } = useAdminControl();
  const [form, setForm] = useState(() => formFromPackage(pkg, packageKey));
  const [busy, setBusy] = useState(false);
  useEffect(() => { setForm(formFromPackage(pkg, packageKey)); }, [pkg, packageKey]);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const seats = pkg?.seats;

  async function save() {
    const { value, error } = packagePayloadFromForm(form, {
      campaignSlug: campaign.slug, trekId: trip.trek_id, packageKey, id: pkg?.id || null
    });
    if (error) return toast(error, 'error');
    setBusy(true);
    try {
      await requestStepUp('campaign_package_prices');
      await saveCampaignPackage(value);
      toast(`${value.label} saved for ${trip.name}.`);
      await onSaved();
    } catch (err) {
      toast(err?.message || 'Could not save the package.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-cream/10 bg-cream/[0.02] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-cream flex items-center gap-1.5">
          <Truck size={13} aria-hidden /> {PACKAGE_DEFAULT_LABELS[packageKey]}
        </span>
        <span className="text-cream/50">
          {pkg ? `${pkg.is_enabled ? 'shown' : 'hidden'} · ${pkg.booking_open ? 'open for booking' : 'closed'}` : 'not created yet'}
          {seats ? ` · ${seats.held_seats} seat(s) held${seats.available_seats != null ? `, ${seats.available_seats} left` : ''}` : ''}
        </span>
      </div>
      <div className="grid sm:grid-cols-3 gap-2">
        <Field label="Label shown to customers">
          <TextInput disabled={!canEdit} value={form.label} onChange={set('label')} />
        </Field>
        <Field label="Original price (₹ / person)">
          <TextInput type="number" min="1" disabled={!canEdit} value={form.list_price_inr} onChange={set('list_price_inr')} />
        </Field>
        <Field label="Campaign price (₹ / person)" hint="Lower than the original">
          <TextInput type="number" min="1" disabled={!canEdit} value={form.campaign_price_inr} onChange={set('campaign_price_inr')} />
        </Field>
        <Field label="Seat limit" hint="Empty = no package limit (departure capacity still applies)">
          <TextInput type="number" min="1" disabled={!canEdit} value={form.seat_limit} onChange={set('seat_limit')} />
        </Field>
        <Field label="Inclusions (one per line)">
          <TextArea rows={3} disabled={!canEdit} value={form.inclusions} onChange={set('inclusions')} />
        </Field>
        <Field label="Exclusions (one per line)">
          <TextArea rows={3} disabled={!canEdit} value={form.exclusions} onChange={set('exclusions')} />
        </Field>
      </div>
      <div className="flex flex-wrap gap-4">
        <Toggle checked={form.coupon_eligible} onChange={(v) => canEdit && set('coupon_eligible')(v)} label={`Accept ${couponCode || 'the campaign coupon'}`} />
        <Toggle checked={form.campaign_price_requires_coupon} onChange={(v) => canEdit && set('campaign_price_requires_coupon')(v)} label="Campaign price needs the coupon" />
        <Toggle checked={form.is_enabled} onChange={(v) => canEdit && set('is_enabled')(v)} label="Show on the website" />
        <Toggle checked={form.booking_open} onChange={(v) => canEdit && set('booking_open')(v)} label="Open for booking" />
      </div>
      <p className="text-cream/60">{describePackagePrice(form, couponCode)}</p>
      {canEdit && (
        <div className="flex justify-end">
          <Button type="button" loading={busy} onClick={save}><Save size={13} /> Save package</Button>
        </div>
      )}
    </div>
  );
}

function ReviewItems({ campaign, trip, canEdit, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [newItem, setNewItem] = useState('');
  const pending = (trip.review_items || []).filter((r) => r.status === 'pending');
  const done = (trip.review_items || []).filter((r) => r.status !== 'pending');

  async function resolve(item, status) {
    const note = window.prompt(status === 'verified'
      ? `How was this verified?\n${item.item}`
      : `Why is it removed from the trip?\n${item.item}`);
    if (!note || note.trim().length < 3) return;
    setBusy(true);
    try {
      await resolveCampaignReviewItem(item.id, status, note.trim());
      await onChanged();
    } catch (err) {
      toast(err?.message || 'Could not update the item.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function add() {
    if (newItem.trim().length < 3) return;
    setBusy(true);
    try {
      await addCampaignReviewItem(campaign.slug, trip.trek_id, newItem.trim());
      setNewItem('');
      await onChanged();
    } catch (err) {
      toast(err?.message || 'Could not add the item.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <p className="font-semibold text-cream flex items-center gap-1.5">
        {pending.length ? <AlertTriangle size={13} className="text-amber-300" aria-hidden /> : <CheckCircle2 size={13} className="text-emerald-300" aria-hidden />}
        To verify before bookings open: {pending.length ? `${pending.length} pending` : 'nothing pending'}
      </p>
      {pending.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-2 rounded border border-amber-300/20 bg-amber-300/[0.04] px-2 py-1">
          <span className="text-cream/80">{r.item}</span>
          {canEdit && (
            <span className="flex gap-1 shrink-0">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => resolve(r, 'verified')}>Verified</Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => resolve(r, 'removed')}>Remove from trip</Button>
            </span>
          )}
        </div>
      ))}
      {done.length > 0 && (
        <details className="text-cream/55">
          <summary className="cursor-pointer">{done.length} resolved</summary>
          <ul className="list-disc pl-5">
            {done.map((r) => <li key={r.id}>{r.item} — {r.status}{r.resolution_note ? `: ${r.resolution_note}` : ''}</li>)}
          </ul>
        </details>
      )}
      {canEdit && (
        <div className="flex gap-2 items-end">
          <Field label="Add an item to verify" className="flex-1">
            <TextInput value={newItem} onChange={setNewItem} maxLength={300} />
          </Field>
          <Button type="button" variant="ghost" disabled={busy || newItem.trim().length < 3} onClick={add}>Add</Button>
        </div>
      )}
    </div>
  );
}

/** One departure of a campaign trip: seat capacity and the public listing switch (step 72). */
function DepartureRow({ dep, canEdit, onSaved }) {
  const seats = dep.seats || {};
  const [capacity, setCapacity] = useState(seats.capacity != null ? String(seats.capacity) : '');
  const [listed, setListed] = useState(Boolean(dep.listed_publicly));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setCapacity(dep.seats?.capacity != null ? String(dep.seats.capacity) : '');
    setListed(Boolean(dep.listed_publicly));
  }, [dep]);

  async function save() {
    const cap = capacity.trim();
    if (cap !== '' && !/^\d{1,3}$/.test(cap)) return toast('Seats must be a whole number.', 'error');
    setBusy(true);
    try {
      await saveDepartureSettings(dep.departure_id, { capacity: cap === '' ? null : Number(cap), listed_publicly: listed });
      toast('Departure saved.');
      await onSaved();
    } catch (err) {
      toast(err?.message || 'Could not save the departure.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-3 rounded border border-cream/10 px-2 py-1.5">
      <span className="text-cream min-w-[7rem]">{dep.departure_date} · {dep.status}</span>
      <span className="text-cream/55">
        booked {seats.booked_seats ?? 0} · requests {seats.pending_request_seats ?? 0}
        {seats.available_seats != null ? ` · ${seats.available_seats} left` : ' · no seat limit'}
        {' · '}{dep.open_for_booking ? 'open' : 'closed'}
      </span>
      <Field label="Seats on this date">
        <TextInput type="number" min="0" disabled={!canEdit} value={capacity} onChange={setCapacity} />
      </Field>
      <Toggle checked={listed} onChange={(v) => canEdit && setListed(v)} label="Listed on the website" />
      {canEdit && <Button type="button" variant="ghost" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save date'}</Button>}
    </div>
  );
}

export default function CampaignPackagesPanel({ campaign, canEdit }) {
  const [data, setData] = useState(null);
  const [state, setState] = useState('loading');

  async function load() {
    try {
      const res = await loadCampaignPackages(campaign.slug);
      setData(res);
      setState('ready');
    } catch (err) {
      setState(isPackagesBackendMissing(err) ? 'missing' : 'error');
      if (!isPackagesBackendMissing(err)) toast(err?.message || 'Could not load packages.', 'error');
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [campaign.slug]);

  if (state === 'loading') return <p className="text-xs text-cream/55">Loading transport options…</p>;
  if (state === 'missing') {
    return (
      <p className="text-xs text-cream/55">
        Transport options (with / without transport) need staging step 90. Until it is installed, campaign trips use their normal price.
      </p>
    );
  }
  if (state === 'error' || !data) return <p className="text-xs text-red-300">Transport options could not be loaded.</p>;
  const couponCode = data.campaign?.coupon_code || null;
  const trips = data.treks || [];

  return (
    <section className="space-y-3 text-xs" aria-label="Transport options and prices">
      <div>
        <h3 className="text-sm font-semibold text-cream">Transport options and prices</h3>
        <p className="text-cream/55">
          Each trip can offer “with transport” and “without transport”. Customers are charged what the server calculates
          from these values. Saving asks for your authenticator code and is recorded in the audit log.
        </p>
      </div>
      {trips.length === 0 && <p className="text-cream/55">No trips in this campaign.</p>}
      {trips.map((trip) => {
        const byKey = Object.fromEntries((trip.packages || []).map((p) => [p.package_key, p]));
        const deps = trip.departures || [];
        return (
          <div key={trip.trek_id} className="rounded-xl border border-cream/10 p-3 space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-cream font-semibold">{trip.name}</span>
              <span className="text-cream/50">
                Trip: {String(trip.lifecycle || '').replace(/_/g, ' ')}
                {trip.base_trek_id ? ` · itinerary from “${trip.base_trek_id}” (unchanged)` : ''}
                {' · '}{deps.length ? `${deps.length} departure(s)` : 'no departure yet — add one in Trek Leads, Pickups & Buses'}
              </span>
            </div>
            {PACKAGE_KEYS.map((key) => (
              <PackageForm key={key} campaign={campaign} trip={trip} packageKey={key} pkg={byKey[key] || null}
                couponCode={couponCode} canEdit={canEdit} onSaved={load} />
            ))}
            {deps.length > 0 && (
              <div className="space-y-1">
                <p className="font-semibold text-cream">Departure dates (customers can book only dates listed on the website)</p>
                {deps.map((d) => <DepartureRow key={d.departure_id} dep={d} canEdit={canEdit} onSaved={load} />)}
              </div>
            )}
            <ReviewItems campaign={campaign} trip={trip} canEdit={canEdit} onChanged={load} />
          </div>
        );
      })}
    </section>
  );
}

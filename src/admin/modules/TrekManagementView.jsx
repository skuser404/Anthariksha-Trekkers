/**
 * Master Trek & Experience Catalogue Management (Phase 3)
 *
 * Manages every public trip under one authoritative identifier (`treks.id`):
 * core treks (28 preserved), state tourism circuits, international trips,
 * domestic destinations, homestays, camping, activities, and custom trips.
 *
 * Updates propagate directly to Homepage, Explore, Destinations, Search,
 * State/Country views, Experience Categories, and Booking Enquiries.
 */
import { useMemo, useState } from 'react';
import { Plus, Copy, Edit3, Send, EyeOff, Archive, RotateCcw, ExternalLink, Info } from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EXPERIENCE_CATEGORIES, SOURCE_KIND_LABELS, slugifyTripId } from '../../lib/unifiedCatalog.js';
import { CURRENCY_OPTIONS, PRICE_UNIT_OPTIONS, PRICING_STATUS, PRICING_STATUS_OPTIONS, formatMoney, pricingStatusLabel, validatePricingInput } from '../../lib/pricingRules.js';
import { useAdminCatalogue, saveUnifiedTripRecord } from '../editors/useAdminCatalogue.js';
import { CatalogueFilterBar, filterCatalogueTrips } from '../editors/CatalogueFilterBar.jsx';
import { EditorShell, LiveBadge, Field, TextInput, TextArea, Select, Toggle, Button, toast } from '../editors/_shared.jsx';

function toManagementForm(trip = null, { duplicate = false } = {}) {
  if (!trip) {
    return {
      id: '',
      slug: '',
      name: '',
      sourceKind: 'custom',
      experienceCategory: 'trekking',
      country: 'India',
      state: '',
      district: '',
      destination: '',
      difficulty: 'Moderate',
      duration: '2 Days',
      distance: '',
      altitude: '',
      bestSeason: '',
      tag: '',
      overview: '',
      image: '',
      galleryText: '',
      pickupPointsText: '',
      inclusionsText: '',
      exclusionsText: '',
      thingsToCarryText: '',
      safetyInfo: '',
      permitsAndRestrictions: '',
      cancellationPolicy: '',
      bookable: true,
      featured: false,
      publicationStatus: 'draft',
      availabilityStatus: PRICING_STATUS.COMING_SOON,
      price: '',
      offerPrice: '',
      currency: 'INR',
      priceUnit: 'per_person',
      preservePrice: null,
      displayOrder: 500,
      itinerary: []
    };
  }
  const newId = duplicate ? slugifyTripId(`${trip.id}-copy-${Date.now().toString().slice(-3)}`) : trip.id;
  return {
    ...trip,
    id: newId,
    slug: newId,
    name: duplicate ? `${trip.name} Copy` : trip.name,
    sourceKind: duplicate ? 'custom' : trip.sourceKind,
    publicationStatus: duplicate ? 'draft' : trip.publicationStatus,
    galleryText: Array.isArray(trip.gallery) ? trip.gallery.join('\n') : '',
    pickupPointsText: Array.isArray(trip.pickupPoints) ? trip.pickupPoints.join('\n') : '',
    inclusionsText: Array.isArray(trip.inclusions) ? trip.inclusions.join('\n') : '',
    exclusionsText: Array.isArray(trip.exclusions) ? trip.exclusions.join('\n') : '',
    thingsToCarryText: Array.isArray(trip.thingsToCarry) ? trip.thingsToCarry.join('\n') : '',
    safetyInfo: trip.safetyInfo || '',
    permitsAndRestrictions: trip.permitsAndRestrictions || '',
    cancellationPolicy: trip.cancellationPolicy || '',
    altitude: trip.altitude || '',
    price: trip.availabilityStatus === PRICING_STATUS.CLOSED ? '' : (trip.price ?? ''),
    offerPrice: trip.offerPrice ?? '',
    preservePrice: trip.price ?? null
  };
}

export default function TrekManagementView() {
  const { user, canMutate } = useAdminControl();
  const canEdit = canMutate('treks', 'edit') || canMutate('cms', 'edit');
  const [includeLandmarks, setIncludeLandmarks] = useState(false);
  const { trips, dbTrekIds, allTripIds, loading, reload } = useAdminCatalogue({ includeStateLandmarks: includeLandmarks });

  const [filters, setFilters] = useState({
    search: '',
    category: 'all',
    country: 'all',
    state: 'all',
    pubStatus: 'all',
    pricingStatus: 'all',
    completeness: 'all'
  });

  const [editing, setEditing] = useState(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);

  const visible = useMemo(() => filterCatalogueTrips(trips, filters), [trips, filters]);
  const counts = useMemo(() => ({
    total: trips.length,
    published: trips.filter((t) => t.publicationStatus === 'published').length,
    bookable: trips.filter((t) => t.bookable && t.availabilityStatus === 'available').length,
    informational: trips.filter((t) => !t.bookable).length
  }), [trips]);

  const setField = (k, v) => setEditing((prev) => ({ ...prev, [k]: v }));

  async function save(overridePubStatus = null) {
    if (!editing) return;
    if (!canEdit) return toast('Read-only roles cannot modify catalogue records.', 'error');

    const check = validatePricingInput({
      status: editing.availabilityStatus,
      startingPrice: editing.price,
      offerPrice: editing.offerPrice,
      currency: editing.currency,
      priceUnit: editing.priceUnit
    });
    if (!check.ok) {
      return toast(check.errors[0], 'error');
    }

    setSaving(true);
    try {
      const targetStatus = overridePubStatus || editing.publicationStatus || 'published';
      const payload = {
        ...editing,
        id: editing.id.trim() || slugifyTripId(editing.name),
        publicationStatus: targetStatus,
        price: editing.availabilityStatus === PRICING_STATUS.CLOSED ? editing.preservePrice : check.normalized.startingPrice,
        offerPrice: check.normalized.offerPrice,
        gallery: String(editing.galleryText || '').split('\n').map((s) => s.trim()).filter(Boolean),
        pickupPoints: String(editing.pickupPointsText || '').split('\n').map((s) => s.trim()).filter(Boolean),
        inclusions: String(editing.inclusionsText || '').split('\n').map((s) => s.trim()).filter(Boolean),
        exclusions: String(editing.exclusionsText || '').split('\n').map((s) => s.trim()).filter(Boolean),
        thingsToCarry: String(editing.thingsToCarryText || '').split('\n').map((s) => s.trim()).filter(Boolean)
      };

      await saveUnifiedTripRecord(payload, {
        existingIds: new Set([...allTripIds, ...dbTrekIds]),
        isNew,
        user
      });
      toast(`${payload.name} saved (${targetStatus}).`);
      setEditing(null);
      setIsNew(false);
      await reload();
    } catch (e) {
      toast(e?.message || 'Could not save experience', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function quickStatus(trip, pubStatus) {
    if (!canEdit) return toast('Read-only roles cannot change publication status.', 'error');
    try {
      await saveUnifiedTripRecord({ ...trip, publicationStatus: pubStatus }, { existingIds: allTripIds, isNew: false, user, skipItinerarySync: true });
      toast(`${trip.name} → ${pubStatus}`);
      await reload();
    } catch (e) {
      toast(e?.message || 'Status update failed', 'error');
    }
  }

  return (
    <EditorShell
      title="Trek & Experience Management"
      subtitle="Single authoritative catalogue across Homepage, Explore, Destinations, Search, State/Country hubs & Bookings. All 28 core trek records are preserved."
      previewHref="/explore"
      action={
        <div className="flex flex-wrap items-center gap-2.5">
          <LiveBadge />
          {canEdit && !editing && (
            <Button onClick={() => { setIsNew(true); setEditing(toManagementForm(null)); }}>
              <Plus size={14} /> Add Public Experience
            </Button>
          )}
        </div>
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-cream/55">Total Catalogue</div>
          <div className="text-lg font-semibold text-cream mt-0.5">{counts.total}</div>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-cream/55">Published</div>
          <div className="text-lg font-semibold text-emerald-200 mt-0.5">{counts.published}</div>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-cream/55">Bookable &amp; Available</div>
          <div className="text-lg font-semibold text-cream mt-0.5">{counts.bookable}</div>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3.5">
          <div className="text-[10.5px] uppercase tracking-[0.14em] text-cream/55">Informational Guides</div>
          <div className="text-lg font-semibold text-sky-200 mt-0.5">{counts.informational}</div>
        </div>
      </div>

      {editing ? (
        <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cream/10 pb-4">
            <div>
              <h3 className="text-base font-semibold text-cream">{isNew ? 'Create New Experience' : `Edit ${editing.name}`}</h3>
              <p className="text-xs text-cream/55 mt-0.5">ID: {editing.id || '(generated on save)'} · {SOURCE_KIND_LABELS[editing.sourceKind] || 'Custom'}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => { setEditing(null); setIsNew(false); }}>Cancel</Button>
              <Button variant="ghost" onClick={() => save('draft')} loading={saving}>Save Draft</Button>
              <Button onClick={() => save('published')} loading={saving}><Send size={13} /> Save &amp; Publish</Button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Experience Name *">
              <TextInput value={editing.name} onChange={(v) => setField('name', v)} placeholder="e.g. Valley of Flowers Trek" />
            </Field>
            <Field label="Authoritative Slug / ID" hint={isNew ? 'Unique identifier' : 'Preserved across catalogue & bookings'}>
              <TextInput value={editing.id} onChange={(v) => setField('id', v.toLowerCase().replace(/[^a-z0-9-]/g, '-'))} disabled={!isNew} />
            </Field>
            <Field label="Experience Category">
              <Select value={editing.experienceCategory} onChange={(v) => setField('experienceCategory', v)} options={EXPERIENCE_CATEGORIES} />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Field label="Country"><TextInput value={editing.country} onChange={(v) => setField('country', v)} /></Field>
            <Field label="State / Province"><TextInput value={editing.state} onChange={(v) => setField('state', v)} /></Field>
            <Field label="District / Region"><TextInput value={editing.district} onChange={(v) => setField('district', v)} /></Field>
            <Field label="Destination"><TextInput value={editing.destination} onChange={(v) => setField('destination', v)} /></Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <Field label="Difficulty">
              <Select
                value={editing.difficulty}
                onChange={(v) => setField('difficulty', v)}
                options={[
                  { value: '', label: '— Unset —' },
                  { value: 'Easy', label: 'Easy' },
                  { value: 'Easy-Moderate', label: 'Easy-Moderate' },
                  { value: 'Moderate', label: 'Moderate' },
                  { value: 'Difficult', label: 'Difficult' },
                  { value: 'Tough', label: 'Tough' }
                ]}
              />
            </Field>
            <Field label="Duration"><TextInput value={editing.duration} onChange={(v) => setField('duration', v)} /></Field>
            <Field label="Distance"><TextInput value={editing.distance} onChange={(v) => setField('distance', v)} /></Field>
            <div className="pb-2">
              <Toggle
                checked={editing.bookable}
                onChange={(v) => setField('bookable', v)}
                label={editing.bookable ? 'Bookable experience' : 'Informational guide only'}
              />
            </div>
          </div>

          <div className="rounded-xl border border-cream/10 bg-base/40 p-4 space-y-3">
            <div className="text-xs font-semibold text-cream">Availability &amp; Pricing Status</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Field label="Availability Status">
                <Select
                  value={editing.availabilityStatus}
                  onChange={(v) => setField('availabilityStatus', v)}
                  options={PRICING_STATUS_OPTIONS}
                />
              </Field>
              {editing.availabilityStatus !== PRICING_STATUS.CLOSED && (
                <>
                  <Field label={editing.availabilityStatus === PRICING_STATUS.AVAILABLE ? 'Starting Price *' : 'Starting Price (Optional)'}>
                    <TextInput type="number" min="1" value={editing.price} onChange={(v) => setField('price', v)} placeholder={editing.availabilityStatus === PRICING_STATUS.COMING_SOON ? 'Optional / TBA' : '4499'} />
                  </Field>
                  <Field label="Currency">
                    <Select value={editing.currency} onChange={(v) => setField('currency', v)} options={CURRENCY_OPTIONS} />
                  </Field>
                  <Field label="Price Unit">
                    <Select value={editing.priceUnit} onChange={(v) => setField('priceUnit', v)} options={PRICE_UNIT_OPTIONS} />
                  </Field>
                </>
              )}
              {editing.availabilityStatus === PRICING_STATUS.CLOSED && (
                <div className="sm:col-span-3 flex items-center gap-2 text-xs text-cream/70 pt-4">
                  <Info size={14} className="text-amber-300 shrink-0" />
                  <span>Closed trips do not prompt for a price and preserve prior booking &amp; price history automatically.</span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Field label="Short Tagline"><TextInput value={editing.tag} onChange={(v) => setField('tag', v)} /></Field>
            <Field label="Altitude / Elevation"><TextInput value={editing.altitude} onChange={(v) => setField('altitude', v)} placeholder="e.g. 1,894 m" /></Field>
            <Field label="Best Season"><TextInput value={editing.bestSeason} onChange={(v) => setField('bestSeason', v)} placeholder="Oct–Feb" /></Field>
            <Field label="Cover Image URL (/images/... or https://)"><TextInput value={editing.image} onChange={(v) => setField('image', v)} /></Field>
            <Field label="Description / Overview"><TextArea rows={4} value={editing.overview} onChange={(v) => setField('overview', v)} /></Field>
            <Field label="Gallery Image URLs (one per line)"><TextArea rows={4} value={editing.galleryText} onChange={(v) => setField('galleryText', v)} /></Field>
            <Field label="Inclusions (one per line)"><TextArea rows={3} value={editing.inclusionsText} onChange={(v) => setField('inclusionsText', v)} /></Field>
            <Field label="Exclusions (one per line)"><TextArea rows={3} value={editing.exclusionsText} onChange={(v) => setField('exclusionsText', v)} /></Field>
            <Field label="Equipment / Things to Carry (one per line)"><TextArea rows={3} value={editing.thingsToCarryText} onChange={(v) => setField('thingsToCarryText', v)} /></Field>
            <Field label="Pickup & Reporting Points (one per line)"><TextArea rows={3} value={editing.pickupPointsText} onChange={(v) => setField('pickupPointsText', v)} /></Field>
            <Field label="Safety Instructions & Briefing"><TextArea rows={2} value={editing.safetyInfo} onChange={(v) => setField('safetyInfo', v)} /></Field>
            <Field label="Permits & Permissions"><TextArea rows={2} value={editing.permitsAndRestrictions} onChange={(v) => setField('permitsAndRestrictions', v)} /></Field>
            <Field label="Cancellation & Refund Notes" className="lg:col-span-2"><TextArea rows={2} value={editing.cancellationPolicy} onChange={(v) => setField('cancellationPolicy', v)} /></Field>
          </div>
        </div>
      ) : (
        <>
          <CatalogueFilterBar
            trips={trips}
            filters={filters}
            onChange={setFilters}
            includeLandmarks={includeLandmarks}
            onToggleLandmarks={setIncludeLandmarks}
          />

          <div className="rounded-2xl border border-cream/10 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-cream/[0.04] text-left">
                <tr>
                  <th className="px-4 py-3 text-cream/55 text-xs uppercase tracking-wider">Experience</th>
                  <th className="px-4 py-3 text-cream/55 text-xs uppercase tracking-wider">Category &amp; Geo</th>
                  <th className="px-4 py-3 text-cream/55 text-xs uppercase tracking-wider">Specs</th>
                  <th className="px-4 py-3 text-cream/55 text-xs uppercase tracking-wider">Pricing / Status</th>
                  <th className="px-4 py-3 text-cream/55 text-xs uppercase tracking-wider">Publication</th>
                  <th className="px-4 py-3 text-right text-cream/55 text-xs uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-cream/40">Loading complete catalogue…</td></tr>
                )}
                {!loading && visible.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-cream/45">No matching experiences.</td></tr>
                )}
                {!loading && visible.map((t) => {
                  const catLabel = EXPERIENCE_CATEGORIES.find((c) => c.value === t.experienceCategory)?.label || t.experienceCategory;
                  return (
                    <tr key={t.id} className="border-t border-cream/5 hover:bg-cream/[0.02]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {t.image && <img src={t.image} alt="" className="h-10 w-14 rounded-lg object-cover border border-cream/10 shrink-0" />}
                          <div>
                            <div className="font-medium text-cream flex items-center gap-2">
                              {t.name}
                              {!t.bookable && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-200">Info only</span>
                              )}
                            </div>
                            <div className="text-[11px] text-cream/45">{t.id} · {SOURCE_KIND_LABELS[t.sourceKind] || t.sourceKind}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-cream/75">
                        <div className="font-medium text-cream/90">{catLabel}</div>
                        <div className="text-cream/55">{[t.destination, t.state, t.country].filter(Boolean).join(' · ') || '—'}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-cream/70">
                        <div>{t.duration || 'Duration unset'}</div>
                        <div className="text-cream/50">{t.difficulty || 'Difficulty unset'}</div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                          t.availabilityStatus === PRICING_STATUS.AVAILABLE
                            ? 'bg-moss/20 text-emerald-200'
                            : t.availabilityStatus === PRICING_STATUS.CLOSED
                              ? 'bg-red-500/15 text-red-200'
                              : 'bg-amber-500/15 text-amber-200'
                        }`}>
                          {pricingStatusLabel(t.availabilityStatus)}
                        </span>
                        {t.availabilityStatus !== PRICING_STATUS.CLOSED && t.price != null && (
                          <div className="text-cream/75 mt-1">{formatMoney(t.price, t.currency)}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span className={`px-2 py-0.5 rounded-full text-[10.5px] uppercase ${
                          t.publicationStatus === 'archived'
                            ? 'bg-red-500/15 text-red-200'
                            : t.publicationStatus === 'draft'
                              ? 'bg-amber-500/15 text-amber-200'
                              : 'bg-moss/20 text-emerald-200'
                        }`}>
                          {t.publicationStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-xs space-x-2">
                        {t.publicRoute && (
                          <a href={t.publicRoute} target="_blank" rel="noopener noreferrer" className="inline-flex items-center text-cream/65 hover:text-cream" title="View on site">
                            <ExternalLink size={13} />
                          </a>
                        )}
                        <button type="button" onClick={() => { setIsNew(false); setEditing(toManagementForm(t)); }} className="inline-flex items-center gap-1 link-underline text-cream">
                          <Edit3 size={12} /> Edit
                        </button>
                        <button type="button" onClick={() => { setIsNew(true); setEditing(toManagementForm(t, { duplicate: true })); }} className="inline-flex items-center gap-1 text-cream/70 hover:text-cream" title="Duplicate">
                          <Copy size={12} />
                        </button>
                        {t.publicationStatus === 'published' ? (
                          <button type="button" onClick={() => quickStatus(t, 'draft')} className="text-amber-200 hover:underline" title="Unpublish to draft">
                            <EyeOff size={12} />
                          </button>
                        ) : t.publicationStatus === 'archived' ? (
                          <button type="button" onClick={() => quickStatus(t, 'draft')} className="text-emerald-200 hover:underline" title="Restore">
                            <RotateCcw size={12} />
                          </button>
                        ) : (
                          <button type="button" onClick={() => quickStatus(t, 'published')} className="text-emerald-200 hover:underline" title="Publish">
                            <Send size={12} />
                          </button>
                        )}
                        {t.publicationStatus !== 'archived' && (
                          <button type="button" onClick={() => quickStatus(t, 'archived')} className="text-rose-300 hover:underline" title="Archive">
                            <Archive size={12} />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </EditorShell>
  );
}

/**
 * Unified Itinerary Editor (Phase 2)
 *
 * Discovers and manages EVERY public trip on Anthariksha Trekkers:
 * Indian treks, domestic trips, state tourism circuits (TN/KL/MH/AP),
 * international explorer trips, homestays, camping, activities, and custom trips.
 *
 * Never invents missing itinerary data — clearly marks incomplete fields.
 */
import { useMemo, useState } from 'react';
import { Plus, Copy, Eye, Save, Send, EyeOff, Archive, RotateCcw, AlertTriangle, CheckCircle2, ArrowUp, ArrowDown, X } from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import { platformClient } from '../../services/platform/platformClient.js';
import { ITINERARY_STATUS_OPTIONS, ITINERARY_STATUS_META, isItineraryApproved, normalizeItineraryStatus } from '../../lib/announcements.js';
import { EXPERIENCE_CATEGORIES, SOURCE_KIND_LABELS, slugifyTripId } from '../../lib/unifiedCatalog.js';
import { isLockedComingSoonTrek, pricingStatusLabel, formatMoney } from '../../lib/pricingRules.js';
import { useAdminCatalogue, saveUnifiedTripRecord } from './useAdminCatalogue.js';
import { CatalogueFilterBar, filterCatalogueTrips } from './CatalogueFilterBar.jsx';
import AdminDialog from './AdminDialog.jsx';
import { EditorShell, LiveBadge, Field, TextInput, TextArea, Select, Toggle, Button, toast } from './_shared.jsx';

const EMPTY_DAY = {
  day: 'Day 1',
  title: '',
  description: '',
  start_location: '',
  end_location: '',
  reporting_time: '',
  travel_distance: '',
  estimated_duration: '',
  elevation_info: '',
  meals: '',
  accommodation: '',
  transportation: '',
  optional_activities: '',
  safety_notes: '',
  important_notes: '',
  imagesText: '',
  images: [],
  items: ['']
};

const linesToList = (text) => String(text || '').split('\n').map((s) => s.trim()).filter(Boolean);
const listToLines = (arr) => (Array.isArray(arr) ? arr.join('\n') : '');

function buildEditorForm(trip, { duplicate = false } = {}) {
  const newName = duplicate ? `${trip.name} Copy` : trip.name;
  const newId = duplicate ? slugifyTripId(`${trip.id}-copy-${Date.now().toString().slice(-3)}`) : trip.id;
  return {
    id: newId,
    slug: newId,
    name: newName,
    sourceKind: duplicate ? 'custom' : (trip.sourceKind || 'custom'),
    publicRoute: duplicate ? `/experiences/${newId}` : (trip.publicRoute || `/experiences/${trip.slug || trip.id}`),
    country: trip.country || 'India',
    state: trip.state || '',
    district: trip.district || '',
    destination: trip.destination || '',
    region: trip.region || '',
    experienceCategory: trip.experienceCategory || 'trekking',
    bookable: trip.bookable !== false,
    difficulty: trip.difficulty || '',
    duration: trip.duration || '',
    distance: trip.distance || '',
    altitude: trip.altitude || '',
    bestSeason: trip.bestSeason || '',
    tag: trip.tag || '',
    shortDescription: trip.shortDescription || '',
    overview: trip.overview || '',
    highlightsText: listToLines(trip.highlights),
    pickupPointsText: listToLines(trip.pickupPoints),
    inclusionsText: listToLines(trip.inclusions),
    exclusionsText: listToLines(trip.exclusions),
    thingsToCarryText: listToLines(trip.thingsToCarry),
    importantInfoText: listToLines(trip.importantInfo),
    safetyInfo: trip.safetyInfo || '',
    permitsAndRestrictions: trip.permitsAndRestrictions || '',
    cancellationPolicy: trip.cancellationPolicy || '',
    image: trip.image || '',
    galleryText: listToLines(trip.gallery),
    imageLicenceNotes: Array.isArray(trip.imageLicenceNotes) ? trip.imageLicenceNotes : [],
    price: trip.price ?? '',
    offerPrice: trip.offerPrice ?? '',
    availabilityStatus: trip.availabilityStatus || 'coming_soon',
    currency: trip.currency || 'INR',
    priceUnit: trip.priceUnit || 'per_person',
    groupPrice: trip.groupPrice ?? '',
    effectiveDate: trip.effectiveDate || '',
    pricingNotes: trip.pricingNotes || '',
    publicationStatus: duplicate ? 'draft' : (trip.publicationStatus || 'published'),
    displayOrder: trip.displayOrder ?? 500,
    itinerary: Array.isArray(trip.itinerary) && trip.itinerary.length
      ? trip.itinerary.map((d, i) => ({
          ...EMPTY_DAY,
          ...d,
          day: d.day || d.day_label || `Day ${i + 1}`,
          imagesText: listToLines(d.images),
          images: Array.isArray(d.images) ? d.images : [],
          items: Array.isArray(d.items) && d.items.length ? d.items : ['']
        }))
      : [{ ...EMPTY_DAY }],
    completeness: trip.completeness
  };
}

function newBlankTripForm() {
  return buildEditorForm({
    id: '',
    name: '',
    sourceKind: 'custom',
    country: 'India',
    state: '',
    district: '',
    destination: '',
    experienceCategory: 'trekking',
    bookable: true,
    availabilityStatus: 'coming_soon',
    publicationStatus: 'draft',
    itinerary: [{ ...EMPTY_DAY }]
  });
}

export default function ItineraryEditor() {
  const { user, canMutate, requestStepUp } = useAdminControl();
  const canEdit = canMutate('treks', 'edit') || canMutate('cms', 'edit');
  // Matches Step 115 public.admin_set_trek_itinerary_status() (treks.edit + aal2 MFA)
  // and Step 120 public.admin_set_state_itinerary_status() (cms.publish + aal2 MFA).
  const canApproveItinerary = canMutate('treks', 'edit');
  const canApproveStateItinerary = canMutate('cms', 'publish');
  const [includeLandmarks, setIncludeLandmarks] = useState(false);
  const { trips, raw, dbTrekIds, allTripIds, loading, error, reload } = useAdminCatalogue({ includeStateLandmarks: includeLandmarks });
  const stateItnById = useMemo(() => {
    const map = new Map();
    for (const r of raw?.itineraries || []) {
      if (r?.id) map.set(r.id, r);
      if (r?.slug) map.set(r.slug, r);
    }
    return map;
  }, [raw?.itineraries]);
  const [approvalNote, setApprovalNote] = useState('');
  const [approvalBusy, setApprovalBusy] = useState(false);

  const [filters, setFilters] = useState({
    search: '',
    category: 'all',
    country: 'all',
    state: 'all',
    pubStatus: 'all',
    pricingStatus: 'all',
    completeness: 'all'
  });

  const [form, setForm] = useState(null);
  const [isNewTrip, setIsNewTrip] = useState(false);
  const [editorTab, setEditorTab] = useState('overview');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const visible = useMemo(() => filterCatalogueTrips(trips, filters), [trips, filters]);

  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const updateDay = (i, patch) => setForm((prev) => ({
    ...prev,
    itinerary: prev.itinerary.map((d, idx) => (idx === i ? { ...d, ...patch } : d))
  }));
  const updateItem = (dayIdx, itemIdx, val) => setForm((prev) => ({
    ...prev,
    itinerary: prev.itinerary.map((d, idx) =>
      idx === dayIdx ? { ...d, items: d.items.map((it, j) => (j === itemIdx ? val : it)) } : d
    )
  }));
  const addItem = (dayIdx) => updateDay(dayIdx, { items: [...(form.itinerary[dayIdx].items || []), ''] });
  const removeItem = (dayIdx, itemIdx) => updateDay(dayIdx, { items: form.itinerary[dayIdx].items.filter((_, j) => j !== itemIdx) });
  const addDay = () => setForm((prev) => ({
    ...prev,
    itinerary: [...prev.itinerary, { ...EMPTY_DAY, day: `Day ${prev.itinerary.length + 1}` }]
  }));
  const duplicateDay = (i) => setForm((prev) => {
    const src = prev.itinerary[i];
    if (!src) return prev;
    const copy = {
      ...src,
      items: [...(src.items || [''])],
      images: [...(src.images || [])]
    };
    const next = [...prev.itinerary];
    next.splice(i + 1, 0, copy);
    return {
      ...prev,
      itinerary: next.map((d, idx) => ({
        ...d,
        day: /^Day \d+$/i.test(String(d.day || '').trim()) ? `Day ${idx + 1}` : d.day
      }))
    };
  });
  const moveDay = (i, delta) => setForm((prev) => {
    const target = i + delta;
    if (target < 0 || target >= prev.itinerary.length) return prev;
    const next = [...prev.itinerary];
    const [moved] = next.splice(i, 1);
    next.splice(target, 0, moved);
    return {
      ...prev,
      itinerary: next.map((d, idx) => ({
        ...d,
        day: /^Day \d+$/i.test(String(d.day || '').trim()) ? `Day ${idx + 1}` : d.day
      }))
    };
  });
  const removeDay = (i) => setForm((prev) => ({
    ...prev,
    itinerary: prev.itinerary.filter((_, idx) => idx !== i).map((d, idx) => ({
      ...d,
      day: /^Day \d+$/i.test(String(d.day || '').trim()) ? `Day ${idx + 1}` : d.day
    }))
  }));

  async function persist(nextStatus = null) {
    if (!form) return;
    if (!canEdit) return toast('Your role has read-only access to itineraries.', 'error');
    const resolvedId = form.id.trim() || slugifyTripId(form.name);
    if (
      (isLockedComingSoonTrek(resolvedId) || isLockedComingSoonTrek(form.slug)) &&
      (form.bookable === true || form.isOpen === true || form.availabilityStatus === 'available')
    ) {
      return toast('Skandagiri is owner-locked to Coming Soon and cannot be saved as open or bookable.', 'error');
    }
    setSaving(true);
    try {
      const targetPub = nextStatus || form.publicationStatus || 'draft';
      const payloadForm = {
        ...form,
        id: form.id.trim() || slugifyTripId(form.name),
        publicationStatus: targetPub,
        highlights: linesToList(form.highlightsText),
        pickupPoints: linesToList(form.pickupPointsText),
        inclusions: linesToList(form.inclusionsText),
        exclusions: linesToList(form.exclusionsText),
        thingsToCarry: linesToList(form.thingsToCarryText),
        importantInfo: linesToList(form.importantInfoText),
        gallery: linesToList(form.galleryText),
        itinerary: (form.itinerary || []).map((d) => ({
          ...d,
          images: linesToList(d.imagesText)
        }))
      };

      const res = await saveUnifiedTripRecord(payloadForm, {
        existingIds: new Set([...allTripIds, ...dbTrekIds]),
        isNew: isNewTrip,
        user
      });

      toast(
        `${payloadForm.name} saved (${targetPub})${res.schemaPartial ? ' — core fields synced (run Step 43 SQL for extended catalogue columns)' : ''}.`
      );
      setIsNewTrip(false);
      setForm((prev) => ({ ...prev, id: res.id, slug: res.id, publicationStatus: targetPub }));
      await reload();
    } catch (e) {
      toast(e?.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleSetItineraryStatus(nextApprovalStatus, targetKind = 'trek', stateRowId = null) {
    if (isNewTrip) {
      toast('Save this itinerary to the database first before changing approval status.', 'error');
      return;
    }
    const isState = targetKind === 'state_itinerary';
    if (isState) {
      if (!stateRowId) {
        toast('This state circuit is not yet stored in public.itineraries.', 'error');
        return;
      }
      if (!canApproveStateItinerary) {
        toast('Permission denied: cms.publish permission (super_admin/content_admin) is required.', 'error');
        return;
      }
    } else {
      if (!form?.id || !dbTrekIds.has(form.id)) {
        toast('Save this itinerary to the database first before changing approval status.', 'error');
        return;
      }
      if (!canApproveItinerary) {
        toast('Permission denied: treks.edit permission is required to change itinerary approval status.', 'error');
        return;
      }
    }
    setApprovalBusy(true);
    try {
      if (typeof requestStepUp === 'function') {
        await requestStepUp(isState ? 'state_itinerary_status' : 'trek_itinerary_status');
      }
      if (isState) {
        await platformClient.repository.rpc('admin_set_state_itinerary_status', {
          p_id: stateRowId,
          p_status: nextApprovalStatus,
          p_reason: approvalNote.trim() || null
        });
      } else {
        await platformClient.repository.rpc('admin_set_trek_itinerary_status', {
          p_trek_id: form.id,
          p_status: nextApprovalStatus,
          p_reason: approvalNote.trim() || null
        });
      }
      toast(`Itinerary approval status set to ${ITINERARY_STATUS_META[normalizeItineraryStatus(nextApprovalStatus)].label}.`);
      setApprovalNote('');
      await reload();
    } catch (e) {
      const msg = String(e?.message || e || 'Failed to update itinerary approval status.');
      if (isState && /PGRST202|42883|42703|does not exist/i.test(msg)) {
        toast('SQL 120 (admin_set_state_itinerary_status) is not installed on this database yet. State circuits remain provisional.', 'error');
      } else {
        toast(msg, 'error');
      }
    } finally {
      setApprovalBusy(false);
    }
  }

  function handleDuplicate() {
    if (!form) return;
    const cloned = buildEditorForm(form, { duplicate: true });
    cloned.highlightsText = form.highlightsText;
    cloned.pickupPointsText = form.pickupPointsText;
    cloned.inclusionsText = form.inclusionsText;
    cloned.exclusionsText = form.exclusionsText;
    cloned.thingsToCarryText = form.thingsToCarryText;
    cloned.importantInfoText = form.importantInfoText;
    cloned.galleryText = form.galleryText;
    setIsNewTrip(true);
    setForm(cloned);
    toast(`Duplicated as draft "${cloned.name}". Edit and save when ready.`);
  }

  if (!form) {
    return (
      <EditorShell
        title="Unified Itinerary Editor"
        subtitle={`Complete public trip catalogue (${trips.length} experiences loaded across Indian treks, state circuits, international, homestays, camping & activities).`}
        previewHref="/experiences"
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <LiveBadge />
            {canEdit && (
              <Button onClick={() => { setIsNewTrip(true); setForm(newBlankTripForm()); setEditorTab('overview'); }}>
                <Plus size={14} /> Add Trip Itinerary
              </Button>
            )}
          </div>
        }
      >
        {error && (
          <div className="mb-4 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs text-amber-100">
            Backend notice: {error}
          </div>
        )}

        <CatalogueFilterBar
          trips={trips}
          filters={filters}
          onChange={setFilters}
          includeLandmarks={includeLandmarks}
          onToggleLandmarks={setIncludeLandmarks}
        />

        <div className="mb-3 flex items-center justify-between text-xs text-cream/55">
          <span>Showing {visible.length} of {trips.length} trips</span>
          <span>Incomplete records show missing fields explicitly (zero fabricated content)</span>
        </div>

        {loading ? (
          <div className="text-cream/40 text-sm py-8">Loading unified catalogue…</div>
        ) : visible.length === 0 ? (
          <div className="text-cream/45 text-sm py-10 text-center rounded-2xl border border-cream/10">
            No trips match the active filters.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {visible.map((t) => {
              const catLabel = EXPERIENCE_CATEGORIES.find((c) => c.value === t.experienceCategory)?.label || t.experienceCategory;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { setIsNewTrip(false); setForm(buildEditorForm(t)); setEditorTab('overview'); }}
                  className="text-left rounded-xl p-4 bg-cream/[0.04] border border-cream/10 hover:border-ember/45 transition-colors flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-cream">{t.name}</div>
                      <div className="text-[11px] text-cream/55 mt-0.5">
                        {[t.destination, t.state, t.country].filter(Boolean).join(' · ') || t.region || t.id}
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider shrink-0 ${
                      t.publicationStatus === 'archived'
                        ? 'bg-red-500/15 text-red-200'
                        : t.publicationStatus === 'draft'
                          ? 'bg-amber-500/15 text-amber-200'
                          : 'bg-moss/20 text-emerald-200'
                    }`}>
                      {t.publicationStatus}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[10.5px] text-cream/70">
                    <span className="px-2 py-0.5 rounded bg-cream/10">{catLabel}</span>
                    {t.duration && <span className="px-2 py-0.5 rounded bg-cream/10">{t.duration}</span>}
                    <span className="px-2 py-0.5 rounded bg-cream/10">{t.itinerary?.length || 0} day(s)</span>
                    <span className="px-2 py-0.5 rounded bg-cream/10">{pricingStatusLabel(t.availabilityStatus)}</span>
                  </div>

                  {!t.completeness?.complete ? (
                    <div className="text-[11px] text-amber-200/90 flex items-start gap-1.5 mt-auto pt-1">
                      <AlertTriangle size={12} className="shrink-0 mt-0.5" />
                      <span>Incomplete: {t.completeness.missing.slice(0, 3).join(', ')}{t.completeness.missing.length > 3 ? ` +${t.completeness.missing.length - 3}` : ''}</span>
                    </div>
                  ) : (
                    <div className="text-[11px] text-emerald-200/80 flex items-center gap-1 mt-auto pt-1">
                      <CheckCircle2 size={12} /> Complete itinerary profile
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </EditorShell>
    );
  }

  return (
    <EditorShell
      title={form.name || 'New Trip Itinerary'}
      subtitle={`Trip ID: ${form.id || '(generated on save)'} · Source: ${SOURCE_KIND_LABELS[form.sourceKind] || 'Custom'} · Status: ${form.publicationStatus}`}
      previewHref={form.publicRoute || `/experiences/${form.slug || form.id}`}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" onClick={() => setForm(null)}>← All Trips</Button>
          {!isNewTrip && (
            <Button variant="ghost" onClick={handleDuplicate} disabled={saving}><Copy size={13} /> Duplicate</Button>
          )}
          <Button variant="ghost" onClick={() => setPreviewOpen(true)}>
            <Eye size={13} /> Preview Itinerary
          </Button>
          {form.publicRoute && !isNewTrip && (
            <a
              href={form.publicRoute}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-cream/20 text-xs text-cream/85 hover:border-cream/60"
            >
              <Eye size={13} /> Public Page
            </a>
          )}
          <Button variant="ghost" onClick={() => persist('draft')} loading={saving} disabled={!canEdit}>
            <Save size={13} /> Save Draft
          </Button>
          <Button onClick={() => persist('published')} loading={saving} disabled={!canEdit}>
            <Send size={13} /> Publish
          </Button>
          {form.publicationStatus === 'published' && (
            <Button variant="ghost" onClick={() => persist('draft')} disabled={saving || !canEdit}>
              <EyeOff size={13} /> Unpublish
            </Button>
          )}
          {form.publicationStatus === 'archived' ? (
            <Button variant="ghost" onClick={() => persist('draft')} disabled={saving || !canEdit}>
              <RotateCcw size={13} /> Restore
            </Button>
          ) : (
            <Button variant="danger" onClick={() => persist('archived')} disabled={saving || !canEdit}>
              <Archive size={13} /> Archive
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-wrap gap-2 mb-6 border-b border-cream/10 pb-3">
        {[
          ['overview', '1. Overview, Geo & Highlights'],
          ['days', `2. Day-Wise Plan (${form.itinerary.length})`],
          ['logistics', '3. Routes, Safety, Permits & Media']
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setEditorTab(id)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              editorTab === id ? 'bg-ember text-cream' : 'bg-cream/[0.05] text-cream/70 hover:text-cream'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {editorTab === 'overview' && (
        <div className="space-y-5">
          {!isNewTrip && (dbTrekIds.has(form.id) || (form.sourceKind === 'state_itinerary' && stateItnById.has(form.id))) && (() => {
            const isStateCircuit = form.sourceKind === 'state_itinerary' && stateItnById.has(form.id) && !dbTrekIds.has(form.id);
            const liveRow = isStateCircuit
              ? stateItnById.get(form.id)
              : (raw?.treks || []).find((r) => r.id === form.id);
            const pubStatus = isStateCircuit ? (liveRow?.publication_status || form.publicationStatus) : form.publicationStatus;
            const curStatus = normalizeItineraryStatus(liveRow?.itinerary_status);
            const approved = isItineraryApproved(liveRow?.itinerary_status, pubStatus);
            const meta = ITINERARY_STATUS_META[curStatus];
            const canAct = isStateCircuit ? canApproveStateItinerary : canApproveItinerary;
            return (
              <div
                data-testid="admin-itinerary-approval-panel"
                className={`rounded-2xl border p-4 space-y-3 ${approved ? 'border-emerald-400/35 bg-emerald-500/10' : 'border-amber-400/35 bg-amber-500/10'}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-cream">
                      Itinerary Approval Status: <span className={approved ? 'text-emerald-200' : 'text-amber-200'}>{approved ? 'Confirmed (Final Approved)' : `${meta.label} (Provisional Notice Shown)`}</span>
                    </div>
                    <p className="text-[11px] text-cream/65 mt-0.5">
                      {isStateCircuit ? (
                        <>Backed by <code>public.itineraries.itinerary_status</code> (SQL 120 MFA RPC). Research fact-check status (<code>{liveRow?.verification_status || 'unverified'}</code>) is separate and never marks a circuit confirmed.</>
                      ) : (
                        <>Backed by <code>public.treks.itinerary_status</code> (Step 115 MFA RPC). Public pages automatically hide the provisional notice only when status is <strong>Confirmed</strong> and published.</>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={approvalNote}
                    onChange={(e) => setApprovalNote(e.target.value)}
                    placeholder="Optional audit note (e.g. Verified trail timings)"
                    disabled={!canAct || approvalBusy}
                    className="flex-1 min-w-[200px] rounded-lg border border-cream/15 bg-base/60 px-3 py-1.5 text-xs text-cream placeholder:text-cream/35 focus:outline-none focus:border-ember"
                  />
                  {ITINERARY_STATUS_OPTIONS.map((opt) => (
                    <Button
                      key={opt.value}
                      variant={opt.value === 'confirmed' ? 'primary' : 'ghost'}
                      disabled={!canAct || approvalBusy || curStatus === opt.value}
                      onClick={() => handleSetItineraryStatus(opt.value, isStateCircuit ? 'state_itinerary' : 'trek', isStateCircuit ? liveRow?.id : null)}
                    >
                      {opt.value === 'confirmed' ? 'Approve & Confirm' : opt.label}
                    </Button>
                  ))}
                </div>
                {!canAct && (
                  <p className="text-[11px] text-amber-200/85">
                    Read-only: changing approval status requires <code>{isStateCircuit ? 'cms.publish' : 'treks.edit'}</code> permission and MFA (aal2) verification.
                  </p>
                )}
              </div>
            );
          })()}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Trip Name *">
              <TextInput value={form.name} onChange={(v) => setField('name', v)} placeholder="e.g. Kudremukh Trek" />
            </Field>
            <Field label="Authoritative Trip ID / Slug" hint={isNewTrip ? 'Lowercase letters, numbers, hyphens' : 'Locked to preserve bookings & URLs'}>
              <TextInput
                value={form.id}
                onChange={(v) => setField('id', v.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                disabled={!isNewTrip}
              />
            </Field>
            <Field label="Experience Category">
              <Select
                value={form.experienceCategory}
                onChange={(v) => setField('experienceCategory', v)}
                options={EXPERIENCE_CATEGORIES}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Field label="Country">
              <TextInput value={form.country} onChange={(v) => setField('country', v)} placeholder="India" />
            </Field>
            <Field label="State / Province">
              <TextInput value={form.state} onChange={(v) => setField('state', v)} placeholder="Karnataka" />
            </Field>
            <Field label="District / Region">
              <TextInput value={form.district} onChange={(v) => setField('district', v)} placeholder="Chikkamagaluru" />
            </Field>
            <Field label="Destination Name">
              <TextInput value={form.destination} onChange={(v) => setField('destination', v)} placeholder="Kudremukh" />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
            <Field label="Difficulty">
              <Select
                value={form.difficulty}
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
            <Field label="Duration">
              <TextInput value={form.duration} onChange={(v) => setField('duration', v)} placeholder="2 Days / 1 Night" />
            </Field>
            <Field label="Distance (where applicable)">
              <TextInput value={form.distance} onChange={(v) => setField('distance', v)} placeholder="22 km" />
            </Field>
            <Field label="Best Season">
              <TextInput value={form.bestSeason} onChange={(v) => setField('bestSeason', v)} placeholder="Oct–Feb" />
            </Field>
            <div className="pb-2">
              <Toggle
                checked={form.bookable}
                onChange={(v) => setField('bookable', v)}
                label={form.bookable ? 'Bookable trip' : 'Informational guide'}
              />
            </div>
          </div>

          <div className="rounded-xl border border-cream/10 bg-cream/[0.02] p-4 text-xs flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-cream/55">Pricing &amp; Availability (managed in Trip Price Editor): </span>
              <strong className="text-cream">{pricingStatusLabel(form.availabilityStatus)}</strong>
              {form.price ? ` · Starting ${formatMoney(form.price, form.currency)}` : ' · No price configured'}
            </div>
            <span className="text-cream/50">Publication status: <strong>{form.publicationStatus}</strong></span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Field label="Tagline / Short Summary">
              <TextInput value={form.tag} onChange={(v) => setField('tag', v)} placeholder="Short headline for cards" />
            </Field>
            <Field label="Altitude / Elevation">
              <TextInput value={form.altitude} onChange={(v) => setField('altitude', v)} placeholder="1,894 m (optional)" />
            </Field>
            <Field label="Overview & Detailed Description">
              <TextArea rows={6} value={form.overview} onChange={(v) => setField('overview', v)} placeholder="Verified trip overview…" />
            </Field>
            <Field label="Highlights — one per line">
              <TextArea rows={6} value={form.highlightsText} onChange={(v) => setField('highlightsText', v)} placeholder="Ridge traverse&#10;Forest streams" />
            </Field>
          </div>
        </div>
      )}

      {editorTab === 'days' && (
        <div className="space-y-4">
          {form.itinerary.map((d, i) => (
            <div key={i} className="rounded-2xl border border-cream/10 p-5 bg-cream/[0.02] space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-[140px,1fr] gap-3 flex-1 min-w-[240px]">
                  <Field label="Day label">
                    <TextInput value={d.day} onChange={(v) => updateDay(i, { day: v })} />
                  </Field>
                  <Field label="Day title">
                    <TextInput value={d.title} onChange={(v) => updateDay(i, { title: v })} placeholder="Summit & Descent" />
                  </Field>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button variant="ghost" onClick={() => moveDay(i, -1)} disabled={i === 0} title="Move day up">
                    <ArrowUp size={12} />
                  </Button>
                  <Button variant="ghost" onClick={() => moveDay(i, 1)} disabled={i === form.itinerary.length - 1} title="Move day down">
                    <ArrowDown size={12} />
                  </Button>
                  <Button variant="ghost" onClick={() => duplicateDay(i)} title="Duplicate this day">
                    <Copy size={12} /> Duplicate Day
                  </Button>
                  <Button variant="danger" onClick={() => removeDay(i)} disabled={form.itinerary.length <= 1}>
                    Remove day
                  </Button>
                </div>
              </div>
              <Field label="Day Summary">
                <TextArea rows={2} value={d.description} onChange={(v) => updateDay(i, { description: v })} placeholder="Optional narrative summary for this day…" />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <Field label="Start Point"><TextInput value={d.start_location} onChange={(v) => updateDay(i, { start_location: v })} /></Field>
                <Field label="End Point"><TextInput value={d.end_location} onChange={(v) => updateDay(i, { end_location: v })} /></Field>
                <Field label="Reporting Time"><TextInput value={d.reporting_time} onChange={(v) => updateDay(i, { reporting_time: v })} placeholder="05:30 AM" /></Field>
                <Field label="Distance"><TextInput value={d.travel_distance} onChange={(v) => updateDay(i, { travel_distance: v })} placeholder="12 km" /></Field>
                <Field label="Duration"><TextInput value={d.estimated_duration} onChange={(v) => updateDay(i, { estimated_duration: v })} placeholder="5–6 hrs" /></Field>
                <Field label="Altitude / Elevation"><TextInput value={d.elevation_info} onChange={(v) => updateDay(i, { elevation_info: v })} placeholder="+650 m / -400 m" /></Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="Meals"><TextInput value={d.meals} onChange={(v) => updateDay(i, { meals: v })} placeholder="Breakfast, Packed Lunch, Dinner" /></Field>
                <Field label="Stay / Accommodation"><TextInput value={d.accommodation} onChange={(v) => updateDay(i, { accommodation: v })} placeholder="Homestay / Twin-sharing camp" /></Field>
                <Field label="Transportation"><TextInput value={d.transportation} onChange={(v) => updateDay(i, { transportation: v })} placeholder="Non-AC Tempo Traveller / Trek on foot" /></Field>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <Field label="Optional Activities">
                  <TextInput value={d.optional_activities} onChange={(v) => updateDay(i, { optional_activities: v })} placeholder="e.g. Kayaking / Boat ride (charged separately)" />
                </Field>
                <Field label="Safety Information">
                  <TextInput value={d.safety_notes} onChange={(v) => updateDay(i, { safety_notes: v })} placeholder="e.g. Carry 2L water; trek lead sweep check at ridge" />
                </Field>
                <Field label="Important Instructions">
                  <TextInput value={d.important_notes} onChange={(v) => updateDay(i, { important_notes: v })} placeholder="e.g. Keep reusable lunchbox ready at briefing" />
                </Field>
                <Field label="Day Images (one URL per line)">
                  <TextArea rows={2} value={d.imagesText} onChange={(v) => updateDay(i, { imagesText: v })} placeholder="/images/treks/..." />
                </Field>
              </div>
              <div>
                <div className="eyebrow text-cream/55 mb-2">Schedule / Activities</div>
                <div className="space-y-2">
                  {(d.items || []).map((it, j) => (
                    <div key={j} className="flex gap-2">
                      <TextInput value={it} onChange={(v) => updateItem(i, j, v)} placeholder="6:00 AM arrive at base" />
                      <button
                        type="button"
                        onClick={() => removeItem(i, j)}
                        className="px-3 text-xs text-cream/55 hover:text-ember"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => addItem(i)} className="mt-2.5 text-xs text-ember link-underline">
                  + Add schedule item
                </button>
              </div>
            </div>
          ))}
          <Button variant="ghost" onClick={addDay}>+ Add day</Button>
        </div>
      )}

      {editorTab === 'logistics' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Field label="Route & Pickup Points — one per line">
            <TextArea rows={4} value={form.pickupPointsText} onChange={(v) => setField('pickupPointsText', v)} placeholder="Majestic, Bangalore&#10;Mysuru Road Satellite Bus Stand" />
          </Field>
          <Field label="Inclusions — one per line">
            <TextArea rows={4} value={form.inclusionsText} onChange={(v) => setField('inclusionsText', v)} placeholder="Non-AC transport&#10;Certified trek lead" />
          </Field>
          <Field label="Exclusions — one per line">
            <TextArea rows={4} value={form.exclusionsText} onChange={(v) => setField('exclusionsText', v)} placeholder="Personal gear&#10;Meals in transit" />
          </Field>
          <Field label="Things to Carry — one per line">
            <TextArea rows={4} value={form.thingsToCarryText} onChange={(v) => setField('thingsToCarryText', v)} placeholder="Reusable lunchbox&#10;2L water bottles" />
          </Field>
          <Field label="Safety Guidelines">
            <TextArea rows={3} value={form.safetyInfo} onChange={(v) => setField('safetyInfo', v)} placeholder="Trail safety and briefing notes…" />
          </Field>
          <Field label="Permits & Restrictions">
            <TextArea rows={3} value={form.permitsAndRestrictions} onChange={(v) => setField('permitsAndRestrictions', v)} placeholder="Forest Dept permit rules, Aranya Vihara booking, etc." />
          </Field>
          <Field label="Cover Image URL (https:// or /images/...)">
            <TextInput value={form.image} onChange={(v) => setField('image', v)} placeholder="/images/web/ridge-peak-1600.webp" />
          </Field>
          <Field label="Gallery Image URLs — one per line">
            <TextArea rows={3} value={form.galleryText} onChange={(v) => setField('galleryText', v)} placeholder="/images/web/..." />
          </Field>
          {form.imageLicenceNotes?.length > 0 && (
            <div className="lg:col-span-2 rounded-xl border border-cream/10 bg-cream/[0.02] p-4 space-y-1.5 text-xs text-cream/70">
              <div className="font-semibold text-cream">Recorded Licence Attributions</div>
              {form.imageLicenceNotes.slice(0, 5).map((lic, idx) => (
                <div key={idx} className="truncate">
                  {lic.photographer || 'Source'} · {lic.licence || 'Attribution recorded'} · {lic.attribution || lic.sourceUrl}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {previewOpen && (
        <AdminDialog title={`Itinerary Preview — ${form.name || 'Untitled Trip'}`} onCancel={() => setPreviewOpen(false)} wide>
          <div className="flex items-start justify-between gap-3 border-b border-cream/10 pb-3 -mt-2">
            <div className="text-xs text-cream/60">
              {[form.duration, form.difficulty, form.distance, form.altitude].filter(Boolean).join(' · ') || 'Draft specification'}
            </div>
            <button type="button" onClick={() => setPreviewOpen(false)} aria-label="Close itinerary preview" className="h-8 w-8 rounded-full bg-cream/10 grid place-items-center text-cream hover:bg-ember">
              <X size={15} />
            </button>
          </div>
          <div className="space-y-3">
            {form.itinerary.map((d, idx) => (
              <div key={idx} className="rounded-xl border border-cream/10 bg-cream/[0.03] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-sm text-cream">{d.day}: {d.title || 'Day Plan'}</div>
                  <div className="text-[11px] text-cream/60">
                    {[d.reporting_time && `Report ${d.reporting_time}`, d.travel_distance, d.estimated_duration, d.elevation_info].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {(d.start_location || d.end_location) && (
                  <div className="text-xs text-ember">{d.start_location || '—'} → {d.end_location || '—'}</div>
                )}
                {d.description && <p className="text-xs text-cream/80">{d.description}</p>}
                {(d.items || []).filter(Boolean).length > 0 && (
                  <ul className="list-disc pl-5 text-xs text-cream/75 space-y-1">
                    {d.items.filter(Boolean).map((it, j) => <li key={j}>{it}</li>)}
                  </ul>
                )}
                <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-cream/60">
                  {d.meals && <span>Meals: {d.meals}</span>}
                  {d.accommodation && <span>Stay: {d.accommodation}</span>}
                  {d.transportation && <span>Transport: {d.transportation}</span>}
                  {d.optional_activities && <span>Optional: {d.optional_activities}</span>}
                </div>
                {(d.safety_notes || d.important_notes) && (
                  <div className="text-[11px] text-amber-200/85 pt-1">
                    {[d.safety_notes && `Safety: ${d.safety_notes}`, d.important_notes && `Note: ${d.important_notes}`].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        </AdminDialog>
      )}
    </EditorShell>
  );
}

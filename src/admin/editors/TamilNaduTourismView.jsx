import { useMemo, useState } from 'react';
import {
  Camera, CheckCircle2, ExternalLink, FileCheck2, Globe2, Lock, MapPin,
  Plus, Route, Save, ShieldCheck, Trash2
} from 'lucide-react';
import { platformClient } from '../../services/platform/platformClient.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import {
  Button, EditorShell, EmptyState, Field, LiveBadge, Select, TextArea, TextInput, Toggle, toast, useTable
} from './_shared.jsx';
import { TAMIL_NADU_CATEGORIES } from '../../data/tamilNaduDestinations.js';

const TABS = [
  { id: 'destinations', label: 'Destinations' },
  { id: 'images', label: 'Images & Licences' },
  { id: 'itineraries', label: 'Itineraries & Routes' },
  { id: 'sources', label: 'Verified Sources' }
];

const PRICING_OPTIONS = [
  { value: 'coming_soon', label: 'Price Coming Soon' },
  { value: 'enquiry_only', label: 'Enquiry Only' },
  { value: 'booking_open', label: 'Online Booking Open' },
  { value: 'temporarily_unavailable', label: 'Temporarily Unavailable' }
];

const VERIFY_OPTIONS = [
  { value: 'verified', label: 'Research Fact-Checked' },
  { value: 'needs_verification', label: 'Research Needs Review' },
  { value: 'unverified', label: 'Research Unverified' }
];

export default function TamilNaduTourismView() {
  const { canMutate, requestStepUp } = useAdminControl();
  const editable = canMutate('cms', 'edit');
  // Matches Step 23 approve_tourism_content() server gate (requires fn_can_publish_tourism_cms + aal2 MFA).
  const canPublish = canMutate('cms', 'publish');

  const destTable = useTable('destinations', { order: 'display_order', ascending: true, limit: 300 });
  const imgTable = useTable('destination_images', { order: 'display_order', ascending: true, limit: 500 });
  const itnTable = useTable('itineraries', { order: 'display_order', ascending: true, limit: 150 });
  const srcTable = useTable('destination_sources', { order: 'verified_at', ascending: false, limit: 300 });

  const [tab, setTab] = useState('destinations');
  const [stateFilter, setStateFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selectedDest, setSelectedDest] = useState(null);
  const [selectedItn, setSelectedItn] = useState(null);
  const [saving, setSaving] = useState(false);

  const [newImg, setNewImg] = useState({
    destination_id: '',
    image_url: '',
    source_page_url: '',
    source_provider: 'Wikimedia Commons',
    photographer: '',
    licence_name: 'CC BY-SA 4.0',
    licence_url: 'https://creativecommons.org/licenses/by-sa/4.0',
    attribution_text: '',
    alt_text: '',
    caption: '',
    is_verified_copyright_safe: true
  });

  const [newSource, setNewSource] = useState({
    destination_id: '',
    title: '',
    organization: '',
    url: '',
    source_type: 'official_portal',
    verified_at: new Date().toISOString().slice(0, 10),
    notes: ''
  });

  const STATE_META = {
    ALL: { label: 'All States', href: '/tamil-nadu', anchorId: null },
    TN: { label: 'Tamil Nadu', href: '/tamil-nadu', anchorId: 'in-tn', prefix: 'tn-' },
    KL: { label: 'Kerala', href: '/kerala', anchorId: 'in-kl', prefix: 'kl-' },
    MH: { label: 'Maharashtra', href: '/maharashtra', anchorId: 'in-mh', prefix: 'mh-' },
    AP: { label: 'Andhra Pradesh', href: '/andhra-pradesh', anchorId: 'in-ap', prefix: 'ap-' }
  };

  const matchesStateCode = (row, code) => {
    if (code === 'ALL') return true;
    const sc = String(row.state_code || '').toUpperCase();
    const idStr = String(row.id || '');
    if (code === 'TN') return sc === 'TN' || sc === 'TAMIL-NADU' || idStr.startsWith('tn-');
    return sc === code || idStr.startsWith(`${code.toLowerCase()}-`);
  };

  const tnDestinations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (destTable.rows || [])
      .filter((d) => {
        if (['in-tn', 'in-kl', 'in-mh', 'in-ap'].includes(d.id)) return false;
        const isStateTourism = ['TN', 'KL', 'MH', 'AP'].some((code) => matchesStateCode(d, code));
        if (!isStateTourism) return false;
        return matchesStateCode(d, stateFilter);
      })
      .filter((d) => !q || `${d.name} ${d.district} ${d.slug} ${d.state_code}`.toLowerCase().includes(q));
  }, [destTable.rows, search, stateFilter]);

  const tnItineraries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (itnTable.rows || [])
      .filter((i) => matchesStateCode(i, stateFilter))
      .filter((i) => !q || `${i.title} ${i.theme} ${i.slug} ${i.state_code}`.toLowerCase().includes(q));
  }, [itnTable.rows, search, stateFilter]);

  const missingSchemaNotice = Boolean(imgTable.error || itnTable.error);

  async function saveDestinationEdit(e) {
    e.preventDefault();
    if (!editable || !selectedDest) return;
    setSaving(true);
    try {
      const payload = {
        name: selectedDest.name,
        district: selectedDest.district,
        primary_category: selectedDest.primary_category,
        short_description: selectedDest.short_description,
        full_description: selectedDest.full_description,
        best_season: selectedDest.best_season,
        recommended_duration: selectedDest.recommended_duration,
        official_timings: selectedDest.official_timings,
        entry_fee_notes: selectedDest.entry_fee_notes,
        nearest_railway_station: selectedDest.nearest_railway_station,
        nearest_airport: selectedDest.nearest_airport,
        permit_requirements: selectedDest.permit_requirements,
        safety_advisory: selectedDest.safety_advisory,
        verification_status: selectedDest.verification_status,
        pricing_status: selectedDest.pricing_status,
        booking_enabled: Boolean(selectedDest.booking_enabled && selectedDest.pricing_status === 'booking_open'),
        last_verified_at: new Date().toISOString().slice(0, 10),
        updated_at: new Date().toISOString()
      };
      const res = await platformClient.repository.update('destinations', selectedDest.id, payload);
      if (res?.error) throw new Error(res.error.message || 'Destination save failed');
      toast(`${selectedDest.name} saved`);
      destTable.reload();
    } catch (err) {
      toast(err?.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function saveItineraryEdit(e) {
    e.preventDefault();
    if (!editable || !selectedItn) return;
    setSaving(true);
    try {
      const payload = {
        title: selectedItn.title,
        subtitle: selectedItn.subtitle,
        theme: selectedItn.theme,
        difficulty: selectedItn.difficulty,
        total_distance_km_estimate: Number(selectedItn.total_distance_km_estimate) || null,
        total_duration_estimate: selectedItn.total_duration_estimate,
        route_maps_url: selectedItn.route_maps_url || null,
        overview: selectedItn.overview,
        pricing_status: selectedItn.pricing_status,
        booking_enabled: Boolean(selectedItn.booking_enabled && selectedItn.pricing_status === 'booking_open'),
        verification_status: selectedItn.verification_status,
        last_verified_at: new Date().toISOString().slice(0, 10),
        updated_at: new Date().toISOString()
      };
      const res = await platformClient.repository.update('itineraries', selectedItn.id, payload);
      if (res?.error) throw new Error(res.error.message || 'Itinerary save failed');
      toast(`${selectedItn.title} updated`);
      itnTable.reload();
    } catch (err) {
      toast(err?.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function runApprovalRpc(entityType, entityId, decision) {
    if (!canPublish) {
      toast('Permission denied: cms.publish permission (super_admin/content_admin) is required to approve or publish.', 'error');
      return;
    }
    if (decision === 'archive' && !window.confirm('Archive this item from public state tourism pages?')) return;
    setSaving(true);
    try {
      await requestStepUp(`Approve State Tourism ${entityType} (${decision})`);
      const res = await platformClient.repository.rpc('approve_tourism_content', {
        p_entity_type: entityType,
        p_entity_id: entityId,
        p_decision: decision,
        p_reason: 'Admin Control Room action'
      });
      if (res?.error) throw new Error(res.error.message || 'Approval failed');
      toast(`${entityType} → ${decision}`);
      destTable.reload();
      itnTable.reload();
    } catch (err) {
      toast(err?.message || 'MFA step-up or permission required', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddImage(e) {
    e.preventDefault();
    if (!editable) return;
    if (!newImg.destination_id || !newImg.photographer.trim() || !newImg.licence_name.trim() || !newImg.image_url.startsWith('https://')) {
      toast('Valid destination, https:// image URL, photographer & licence are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const stateTag = String(newImg.destination_id || 'tn').split('-')[0] || 'st';
      const res = await platformClient.repository.insert('destination_images', {
        ...newImg,
        id: `${stateTag}-img-${Date.now()}`,
        attribution_text: newImg.attribution_text || `${newImg.caption || 'Photo'} — ${newImg.photographer} (${newImg.licence_name})`,
        is_primary: false,
        display_order: 50
      });
      if (res?.error) throw new Error(res.error.message);
      toast('Copyright-attributed image added');
      setNewImg((p) => ({ ...p, image_url: '', source_page_url: '', photographer: '', attribution_text: '', alt_text: '', caption: '' }));
      imgTable.reload();
    } catch (err) {
      toast(err?.message || 'Image insert failed', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteImage(id) {
    if (!editable || !window.confirm('Delete this image attribution record?')) return;
    try {
      const res = await platformClient.repository.remove('destination_images', id);
      if (res?.error) throw new Error(res.error.message);
      toast('Image removed');
      imgTable.reload();
    } catch (err) {
      toast(err?.message || 'Delete failed', 'error');
    }
  }

  async function handleAddSource(e) {
    e.preventDefault();
    if (!editable) return;
    if (!newSource.destination_id || !/^https:\/\//i.test(String(newSource.url || '').trim())) {
      toast('Select destination & valid https:// source URL.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await platformClient.repository.insert('destination_sources', {
        ...newSource,
        id: `${newSource.destination_id}-src-${Date.now()}`
      });
      if (res?.error) throw new Error(res.error.message);
      toast('Verified source linked');
      setNewSource((p) => ({ ...p, title: '', organization: '', url: '', notes: '' }));
      srcTable.reload();
    } catch (err) {
      toast(err?.message || 'Source save failed', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <EditorShell
      title="State Tourism Control Room (TN, KL, MH & AP)"
      subtitle="Manage Tamil Nadu, Kerala, Maharashtra & Andhra Pradesh destinations, copyright-cleared Wikimedia attributions, ordered itineraries, official sources & AAL2 publishing approvals. Existing 28 treks remain untouched."
      previewHref={STATE_META[stateFilter]?.href || '/tamil-nadu'}
      action={<LiveBadge />}
    >
      {missingSchemaNotice && (
        <div className="mb-6 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-cream/90">
          <strong>Staging SQL Steps 23–31 Notice:</strong> Some tourism tables (`destination_images` or `itineraries`) returned schema-not-yet-applied or empty state (`{imgTable.error || itnTable.error}`). Public pages safely display the verified local dataset until Steps 23–31 are run in Supabase Staging.
        </div>
      )}

      {/* Sub-Navigation + State Switcher + Search */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-full text-xs uppercase tracking-[0.14em] transition-colors ${
                tab === t.id
                  ? 'bg-ember text-cream font-medium'
                  : 'border border-cream/15 text-cream/65 hover:border-cream/40'
              }`}
            >
              {t.label}
            </button>
          ))}
          <span className="h-5 w-px bg-cream/15 mx-1" aria-hidden />
          {['ALL', 'TN', 'KL', 'MH', 'AP'].map((sc) => (
            <button
              key={sc}
              type="button"
              onClick={() => setStateFilter(sc)}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold tracking-wider transition-colors ${
                stateFilter === sc
                  ? 'bg-cream text-ink'
                  : 'border border-cream/15 text-cream/60 hover:border-cream/40'
              }`}
            >
              {STATE_META[sc]?.label || sc}
            </button>
          ))}
        </div>
        <div className="w-full sm:w-64">
          <TextInput
            value={search}
            onChange={setSearch}
            placeholder="Filter state items..."
          />
        </div>
      </div>

      {/* DESTINATIONS TAB */}
      {tab === 'destinations' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-2.5 max-h-[680px] overflow-y-auto pr-1">
            {destTable.loading && <div className="py-10 text-center text-cream/45 text-sm">Loading destinations…</div>}
            {!destTable.loading && tnDestinations.length === 0 && (
              <EmptyState>
                No Tamil Nadu destination rows in Supabase yet. Run Steps 23–25 in Staging SQL Editor to populate all 36 records.
              </EmptyState>
            )}
            {tnDestinations.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedDest({ ...d })}
                className={`w-full text-left p-4 rounded-xl border transition-colors ${
                  selectedDest?.id === d.id
                    ? 'border-ember bg-ember/10'
                    : 'border-cream/10 bg-cream/[0.02] hover:border-cream/30'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-cream/55">
                  <span className="inline-flex items-center gap-1"><MapPin size={11} /> {d.district || 'TN'}</span>
                  <span className="uppercase">{d.publication_status} · {d.verification_status}</span>
                </div>
                <div className="mt-1 font-medium text-cream">{d.name}</div>
                <div className="mt-1 text-[11px] text-amber-300/80">
                  {d.pricing_status === 'booking_open' ? 'Booking Open' : 'Price Coming Soon / Enquiry'}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7">
            {!selectedDest ? (
              <EmptyState>Select a Tamil Nadu destination on the left to inspect, verify, or publish via MFA approval.</EmptyState>
            ) : (
              <form onSubmit={saveDestinationEdit} className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-cream/10">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.2em] text-ember">{selectedDest.id}</span>
                    <h3 className="serif text-xl text-cream mt-0.5">{selectedDest.name}</h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={!canPublish || saving}
                      onClick={() => runApprovalRpc('destination', selectedDest.id, 'publish')}
                    >
                      <ShieldCheck size={14} /> MFA Approve &amp; Publish
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      disabled={!canPublish || saving}
                      onClick={() => runApprovalRpc('destination', selectedDest.id, 'archive')}
                    >
                      Archive
                    </Button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Destination Name">
                    <TextInput value={selectedDest.name} onChange={(v) => setSelectedDest((p) => ({ ...p, name: v }))} />
                  </Field>
                  <Field label="District">
                    <TextInput value={selectedDest.district} onChange={(v) => setSelectedDest((p) => ({ ...p, district: v }))} />
                  </Field>
                  <Field label="Primary Category">
                    <Select
                      value={selectedDest.primary_category}
                      onChange={(v) => setSelectedDest((p) => ({ ...p, primary_category: v }))}
                      options={TAMIL_NADU_CATEGORIES.map((c) => ({ value: c.key, label: c.label }))}
                    />
                  </Field>
                  <Field label="Verification Status">
                    <Select
                      value={selectedDest.verification_status}
                      onChange={(v) => setSelectedDest((p) => ({ ...p, verification_status: v }))}
                      options={VERIFY_OPTIONS}
                    />
                  </Field>
                  <Field label="Pricing / Booking Status">
                    <Select
                      value={selectedDest.pricing_status}
                      onChange={(v) => setSelectedDest((p) => ({ ...p, pricing_status: v }))}
                      options={PRICING_OPTIONS}
                    />
                  </Field>
                  <Field label="Official Timings & Closures">
                    <TextInput value={selectedDest.official_timings} onChange={(v) => setSelectedDest((p) => ({ ...p, official_timings: v }))} />
                  </Field>
                </div>

                <Field label="Short Summary">
                  <TextArea rows={2} value={selectedDest.short_description} onChange={(v) => setSelectedDest((p) => ({ ...p, short_description: v }))} />
                </Field>
                <Field label="Government Entry Tariffs / Fee Notes">
                  <TextArea rows={2} value={selectedDest.entry_fee_notes} onChange={(v) => setSelectedDest((p) => ({ ...p, entry_fee_notes: v }))} />
                </Field>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Nearest Railhead">
                    <TextInput value={selectedDest.nearest_railway_station} onChange={(v) => setSelectedDest((p) => ({ ...p, nearest_railway_station: v }))} />
                  </Field>
                  <Field label="Nearest Airport">
                    <TextInput value={selectedDest.nearest_airport} onChange={(v) => setSelectedDest((p) => ({ ...p, nearest_airport: v }))} />
                  </Field>
                </div>
                <Field label="Permits & Access Requirements">
                  <TextArea rows={2} value={selectedDest.permit_requirements} onChange={(v) => setSelectedDest((p) => ({ ...p, permit_requirements: v }))} />
                </Field>
                <Field label="Safety Advisory">
                  <TextArea rows={2} value={selectedDest.safety_advisory} onChange={(v) => setSelectedDest((p) => ({ ...p, safety_advisory: v }))} />
                </Field>

                <div className="pt-2 flex items-center justify-between gap-3">
                  <span className="text-xs text-cream/45">
                    <Lock size={12} className="inline mr-1" /> Publish requires Super / Content Admin MFA AAL2 step-up.
                  </span>
                  <Button type="submit" loading={saving} disabled={!editable}>
                    <Save size={14} /> Save Draft / Edits
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* IMAGES & LICENCES TAB */}
      {tab === 'images' && (
        <div className="space-y-6">
          <form onSubmit={handleAddImage} className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-4">
            <h3 className="serif text-lg text-cream flex items-center gap-2">
              <Camera size={16} className="text-ember" /> Add Copyright-Verified Destination Image
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field label="Destination *">
                <Select
                  value={newImg.destination_id}
                  onChange={(v) => setNewImg((p) => ({ ...p, destination_id: v }))}
                  options={[{ value: '', label: 'Select TN destination…' }, ...tnDestinations.map((d) => ({ value: d.id, label: `${d.name} (${d.district})` }))]}
                />
              </Field>
              <Field label="HTTPS Image URL *">
                <TextInput value={newImg.image_url} onChange={(v) => setNewImg((p) => ({ ...p, image_url: v }))} placeholder="https://upload.wikimedia.org/..." />
              </Field>
              <Field label="Source Page URL *">
                <TextInput value={newImg.source_page_url} onChange={(v) => setNewImg((p) => ({ ...p, source_page_url: v }))} placeholder="https://commons.wikimedia.org/wiki/File:..." />
              </Field>
              <Field label="Photographer / Creator *">
                <TextInput value={newImg.photographer} onChange={(v) => setNewImg((p) => ({ ...p, photographer: v }))} placeholder="Exact author / contributor name" />
              </Field>
              <Field label="Licence Name *">
                <TextInput value={newImg.licence_name} onChange={(v) => setNewImg((p) => ({ ...p, licence_name: v }))} placeholder="CC BY-SA 4.0 / CC0 / Public Domain" />
              </Field>
              <Field label="Licence URL *">
                <TextInput value={newImg.licence_url} onChange={(v) => setNewImg((p) => ({ ...p, licence_url: v }))} />
              </Field>
              <Field label="Alt Text *">
                <TextInput value={newImg.alt_text} onChange={(v) => setNewImg((p) => ({ ...p, alt_text: v }))} placeholder="Accessible photo description" />
              </Field>
              <Field label="Caption">
                <TextInput value={newImg.caption} onChange={(v) => setNewImg((p) => ({ ...p, caption: v }))} />
              </Field>
              <div className="flex items-end pb-1">
                <Toggle
                  checked={newImg.is_verified_copyright_safe}
                  onChange={(v) => setNewImg((p) => ({ ...p, is_verified_copyright_safe: v }))}
                  label="Licence checked commercial-safe"
                />
              </div>
            </div>
            <Button type="submit" loading={saving} disabled={!editable}>
              <Plus size={14} /> Add Verified Image
            </Button>
          </form>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(imgTable.rows || []).map((img) => (
              <div key={img.id} className="rounded-xl border border-cream/10 bg-cream/[0.02] p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="aspect-video rounded-lg overflow-hidden bg-black/30 mb-3">
                    <img src={img.image_url} alt={img.alt_text} className="w-full h-full object-cover" />
                  </div>
                  <div className="text-xs font-medium text-cream truncate">{img.caption || img.alt_text}</div>
                  <div className="mt-1 text-[11px] text-cream/60">
                    {img.photographer} · <span className="text-emerald-300">{img.licence_name}</span>
                  </div>
                  <div className="mt-1 text-[10px] text-cream/40 truncate">{img.destination_id}</div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-cream/10 text-xs">
                  <a href={img.source_page_url} target="_blank" rel="noopener noreferrer" className="text-ember inline-flex items-center gap-1 hover:underline">
                    Source <ExternalLink size={11} />
                  </a>
                  <button
                    type="button"
                    disabled={!editable}
                    onClick={() => handleDeleteImage(img.id)}
                    className="text-red-400 hover:text-red-300 inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <Trash2 size={12} /> Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ITINERARIES & ROUTES TAB */}
      {tab === 'itineraries' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-2.5">
            {tnItineraries.length === 0 && (
              <EmptyState>No itineraries loaded from Supabase yet. Execute Steps 23–25 to populate live routes.</EmptyState>
            )}
            {tnItineraries.map((itn) => (
              <button
                key={itn.id}
                type="button"
                onClick={() => setSelectedItn({ ...itn })}
                className={`w-full text-left p-4 rounded-xl border transition-colors ${
                  selectedItn?.id === itn.id
                    ? 'border-ember bg-ember/10'
                    : 'border-cream/10 bg-cream/[0.02] hover:border-cream/30'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-cream/55">
                  <span className="inline-flex items-center gap-1"><Route size={11} /> {itn.duration_days}D/{itn.duration_nights}N · {itn.difficulty}</span>
                  <span className="uppercase">{itn.publication_status}</span>
                </div>
                <div className="mt-1 font-medium text-cream">{itn.title}</div>
                <div className="mt-1 text-[11px] text-cream/50">
                  Pricing: {itn.pricing_status} · Booking: {itn.booking_enabled ? 'Open' : 'Disabled'}
                </div>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7">
            {!selectedItn ? (
              <EmptyState>Select an itinerary on the left to update route map URLs, pricing disclosure, or publish state.</EmptyState>
            ) : (
              <form onSubmit={saveItineraryEdit} className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-cream/10">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.2em] text-ember">{selectedItn.slug}</span>
                    <h3 className="serif text-xl text-cream mt-0.5">{selectedItn.title}</h3>
                  </div>
                  <div className="flex gap-2">
                    <Button type="button" variant="ghost" disabled={!canPublish || saving} onClick={() => runApprovalRpc('itinerary', selectedItn.id, 'publish')}>
                      <CheckCircle2 size={14} /> MFA Publish
                    </Button>
                    <Button type="button" variant="danger" disabled={!canPublish || saving} onClick={() => runApprovalRpc('itinerary', selectedItn.id, 'archive')}>
                      Archive
                    </Button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Title">
                    <TextInput value={selectedItn.title} onChange={(v) => setSelectedItn((p) => ({ ...p, title: v }))} />
                  </Field>
                  <Field label="Theme">
                    <TextInput value={selectedItn.theme} onChange={(v) => setSelectedItn((p) => ({ ...p, theme: v }))} />
                  </Field>
                  <Field label="Approx. Distance (km)">
                    <TextInput type="number" value={selectedItn.total_distance_km_estimate} onChange={(v) => setSelectedItn((p) => ({ ...p, total_distance_km_estimate: v }))} />
                  </Field>
                  <Field label="Pricing Status">
                    <Select
                      value={selectedItn.pricing_status}
                      onChange={(v) => setSelectedItn((p) => ({ ...p, pricing_status: v }))}
                      options={PRICING_OPTIONS}
                    />
                  </Field>
                </div>

                <Field label="Ordered Google Maps Directions URL">
                  <TextInput value={selectedItn.route_maps_url} onChange={(v) => setSelectedItn((p) => ({ ...p, route_maps_url: v }))} />
                </Field>
                <Field label="Overview">
                  <TextArea rows={3} value={selectedItn.overview} onChange={(v) => setSelectedItn((p) => ({ ...p, overview: v }))} />
                </Field>

                <Toggle
                  checked={selectedItn.booking_enabled}
                  onChange={(v) => setSelectedItn((p) => ({ ...p, booking_enabled: v }))}
                  label="Enable live booking button (requires pricing_status = booking_open)"
                />

                <div className="flex justify-end pt-2">
                  <Button type="submit" loading={saving} disabled={!editable}>
                    <Save size={14} /> Save Itinerary
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* VERIFIED SOURCES TAB */}
      {tab === 'sources' && (
        <div className="space-y-6">
          <form onSubmit={handleAddSource} className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-4">
            <h3 className="serif text-lg text-cream flex items-center gap-2">
              <FileCheck2 size={16} className="text-ember" /> Link Official Portal / Research Source
            </h3>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <Field label="Destination *">
                <Select
                  value={newSource.destination_id}
                  onChange={(v) => setNewSource((p) => ({ ...p, destination_id: v }))}
                  options={[{ value: '', label: 'Select destination…' }, ...tnDestinations.map((d) => ({ value: d.id, label: d.name }))]}
                />
              </Field>
              <Field label="Source Title *">
                <TextInput value={newSource.title} onChange={(v) => setNewSource((p) => ({ ...p, title: v }))} />
              </Field>
              <Field label="Official Organization *">
                <TextInput value={newSource.organization} onChange={(v) => setNewSource((p) => ({ ...p, organization: v }))} />
              </Field>
              <Field label="URL *">
                <TextInput value={newSource.url} onChange={(v) => setNewSource((p) => ({ ...p, url: v }))} placeholder="https://..." />
              </Field>
              <Field label="Verified Date">
                <TextInput type="date" value={newSource.verified_at} onChange={(v) => setNewSource((p) => ({ ...p, verified_at: v }))} />
              </Field>
              <Field label="Verification Notes">
                <TextInput value={newSource.notes} onChange={(v) => setNewSource((p) => ({ ...p, notes: v }))} />
              </Field>
            </div>
            <Button type="submit" loading={saving} disabled={!editable}>
              <Globe2 size={14} /> Save Source Reference
            </Button>
          </form>

          <div className="space-y-2.5">
            {(srcTable.rows || []).map((s) => (
              <div key={s.id} className="rounded-xl border border-cream/10 bg-cream/[0.02] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-cream">{s.title}</div>
                  <div className="text-xs text-cream/55">{s.organization} · {s.destination_id} · Verified {s.verified_at}</div>
                  {s.notes && <div className="mt-1 text-xs text-cream/45">{s.notes}</div>}
                </div>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-xs text-ember inline-flex items-center gap-1 hover:underline">
                  Visit <ExternalLink size={12} />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}
    </EditorShell>
  );
}

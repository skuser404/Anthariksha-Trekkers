import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Upload,
  Mail,
  Send,
  AlertTriangle,
  CheckCircle2,
  Download,
  Smartphone,
  Monitor,
  Plus,
  Trash2,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Loader2,
  Ban,
  Users,
} from 'lucide-react';
import GoogleIntegrationsPanel from './GoogleIntegrationsPanel.jsx';
import { mergeMultiGroupRecipients } from '../../lib/googleIntegrations.js';
import { supabase } from '../../lib/supabase.js';
import { TREKS } from '../../data/trekCatalog.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, LiveBadge, toast } from '../editors/_shared.jsx';
import {
  buildImportErrorCsv,
  buildSanitizedCsv,
  parseSpreadsheetBuffer,
  triggerCsvDownload,
  validateImportedRecipients,
} from '../../lib/spreadsheetImport.js';
import {
  GROUP_OPS_TEMPLATES,
  isValidWhatsAppInviteUrl,
  renderGroupUpdateEmail,
} from '../../lib/groupTemplates.js';

export default function GroupUpdatesView() {
  const { user, canAccess, canMutate: canMutateFn, requestStepUp } = useAdminControl();
  const canMutate = canMutateFn('bookings', 'update') || canMutateFn('bookings', 'approve');
  const [treks, setTreks] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [senders, setSenders] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [templateVersions, setTemplateVersions] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [campaignRecipients, setCampaignRecipients] = useState([]);

  const [selectedTrekId, setSelectedTrekId] = useState(TREKS[0]?.id || '');
  const [departureDate, setDepartureDate] = useState(new Date().toISOString().slice(0, 10));
  const [departureId, setDepartureId] = useState(null);

  const [senderId, setSenderId] = useState('');
  const [templateKey, setTemplateKey] = useState(GROUP_OPS_TEMPLATES[0].template_key);
  const [subject, setSubject] = useState(GROUP_OPS_TEMPLATES[0].subject);
  const [bodyText, setBodyText] = useState(GROUP_OPS_TEMPLATES[0].body_text);
  const [sections, setSections] = useState(GROUP_OPS_TEMPLATES[0].defaultSections || []);

  const [tripVars, setTripVars] = useState({
    reporting_time: '05:30 AM',
    pickup_location: 'Configured Pickup Point',
    bus_info: 'Assigned Coach / Tempo',
    lead_contact: 'Assigned Trek Lead',
    trek_rules: 'Carry reusable water bottle. Follow trek lead pace & forest guidelines.',
    dos_and_donts: 'Leave no trace on the trail. Alcohol and littering strictly prohibited.',
    things_to_carry: 'Trekking shoes, 2L water, rain jacket, torch, personal first aid.',
    weather_guidance: 'Check evening mountain forecast before packing layers.',
    safety_instructions: 'Stay with the group sweep at all times.',
    trip_instructions: '',
    emergency_contact: '+91 99027 04361',
  });

  const [waInviteUrl, setWaInviteUrl] = useState('');
  const [waPolicyMode, setWaPolicyMode] = useState('optional');
  const [previewDevice, setPreviewDevice] = useState('desktop');
  const [testEmail, setTestEmail] = useState('');

  const [importRows, setImportRows] = useState([]);
  const [validationResult, setValidationResult] = useState(null);
  const [importError, setImportError] = useState('');

  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [activeCampaignId, setActiveCampaignId] = useState(null);
  const [leads, setLeads] = useState([]);
  const [planParticipants, setPlanParticipants] = useState([]);
  const [selectedLeadIds, setSelectedLeadIds] = useState([]);
  const [selectedTrekIds, setSelectedTrekIds] = useState([]);

  const trekOptions = useMemo(() => {
    const map = new Map();
    for (const t of TREKS) map.set(t.id, { id: t.id, name: t.name });
    for (const dbT of treks || []) map.set(dbT.id, { id: dbT.id, name: dbT.name || dbT.id });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [treks]);

  const selectedTrekName = useMemo(
    () => trekOptions.find((t) => t.id === selectedTrekId)?.name || selectedTrekId,
    [trekOptions, selectedTrekId]
  );

  const loadData = useCallback(async () => {
    const [tRes, bRes, sRes, tplRes, verRes, campRes, lRes, ppRes] = await Promise.all([
      supabase.from('treks').select('id, name').order('name'),
      supabase
        .from('bookings')
        .select('id, booking_code, booking_ref, trek_id, trek_name, trek_date, full_name, customer_email, phone, party_size, status, payment_status')
        .order('created_at', { ascending: false })
        .limit(500),
      supabase.from('email_sender_identities').select('*').order('is_default', { ascending: false }),
      supabase.from('email_templates').select('*').eq('template_group', 'group_ops').order('template_key'),
      supabase.from('email_template_versions').select('*').order('version_no', { ascending: false }).limit(200),
      supabase.from('group_communication_campaigns').select('*').order('created_at', { ascending: false }).limit(25),
      supabase.from('trek_lead_profiles').select('id, lead_name, lead_email, lead_phone, is_active').eq('is_active', true).order('lead_name'),
      supabase.from('trek_lead_plan_participants').select('id, plan_id, booking_ref, participant_name, email, phone, trek_lead_plans(trek_id)').limit(500),
    ]);
    setTreks(tRes.data || []);
    setBookings(bRes.data || []);
    setLeads(lRes.data || []);
    setPlanParticipants((ppRes.data || []).map((px) => ({
      ...px,
      trek_id: px.trek_id || px.trek_lead_plans?.trek_id || '',
    })));
    setSenders(sRes.data || []);
    if (sRes.data?.[0]) setSenderId((prev) => prev || sRes.data[0].id);
    setTemplates(tplRes.data?.length ? tplRes.data : GROUP_OPS_TEMPLATES);
    setTemplateVersions(verRes.data || []);
    setCampaigns(campRes.data || []);
    if (campRes.data?.[0]) setActiveCampaignId((prev) => prev || campRes.data[0].id);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Sync matching trek_departure if created
  useEffect(() => {
    if (!selectedTrekId || !departureDate) return;
    supabase
      .from('trek_departures')
      .select('*')
      .eq('trek_id', selectedTrekId)
      .eq('departure_date', departureDate)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setDepartureId(data.id);
          if (data.whatsapp_group_link && !data.whatsapp_link_revoked_at) {
            setWaInviteUrl(data.whatsapp_group_link);
          } else {
            setWaInviteUrl('');
          }
          setWaPolicyMode(data.whatsapp_policy_mode || 'optional');
        } else {
          setDepartureId(null);
          setWaInviteUrl('');
        }
      });
  }, [selectedTrekId, departureDate]);

  useEffect(() => {
    if (!activeCampaignId) {
      setCampaignRecipients([]);
      return;
    }
    supabase
      .from('email_campaign_recipients')
      .select('*')
      .eq('campaign_id', activeCampaignId)
      .order('created_at')
      .then(({ data }) => setCampaignRecipients(data || []));
  }, [activeCampaignId]);

  if (!canAccess('bookings')) {
    return (
      <EditorShell title="Group Updates & Communication" subtitle="Access restricted.">
        <p className="text-xs text-red-300">Booking or communications admin permission required.</p>
      </EditorShell>
    );
  }

  function handleSelectTemplate(key) {
    setTemplateKey(key);
    const fromDb = templates.find((t) => t.template_key === key);
    const fromBuiltin = GROUP_OPS_TEMPLATES.find((t) => t.template_key === key);
    const chosen = fromDb || fromBuiltin;
    if (!chosen) return;
    setSubject(chosen.subject || '');
    setBodyText(chosen.body_text || '');
    setSections(chosen.sections_json?.length ? chosen.sections_json : fromBuiltin?.defaultSections || []);
  }

  async function saveTemplateVersion() {
    if (!canMutate) return;
    setBusy(true);
    try {
      const currentTpl = templates.find((t) => t.template_key === templateKey);
      const nextVersion = Number(currentTpl?.version || 1) + 1;
      const { error: verErr } = await supabase.from('email_template_versions').insert({
        template_key: templateKey,
        version_no: nextVersion,
        name: currentTpl?.name || templateKey,
        subject,
        body_text: bodyText,
        sections_json: sections,
        change_note: `Saved custom version v${nextVersion}`,
        edited_by: user?.id || null,
      });
      if (verErr) throw new Error(verErr.message);

      await supabase
        .from('email_templates')
        .update({
          subject,
          body_text: bodyText,
          sections_json: sections,
          version: nextVersion,
          updated_by: user?.id || null,
          updated_at: new Date().toISOString(),
        })
        .eq('template_key', templateKey);

      toast(`Saved version v${nextVersion} (original locked v1 preserved)`);
      loadData();
    } catch (err) {
      toast(err?.message || 'Failed to save template version', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError('');
    if (file.size > 5 * 1024 * 1024) {
      setImportError('Spreadsheet exceeds the 5 MB upload limit.');
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const parsed = await parseSpreadsheetBuffer(buf, file.name);
      setImportRows(parsed);
      const val = validateImportedRecipients(parsed, {
        selectedTrekId,
        selectedTrekName,
        selectedDepartureDate: departureDate,
        existingBookings: bookings,
      });
      setValidationResult(val);
      toast(`Parsed ${val.summary.total} rows (${val.summary.valid} valid, ${val.summary.invalid} blocked)`);
    } catch (err) {
      setImportError(err?.message || 'Could not parse spreadsheet.');
      setImportRows([]);
      setValidationResult(null);
    }
  }

  function loadMatchedDbBookings() {
    const matched = bookings.filter(
      (b) =>
        (b.trek_id === selectedTrekId || String(b.trek_name || '').toLowerCase() === selectedTrekName.toLowerCase()) &&
        (!departureDate || String(b.trek_date || '').slice(0, 10) === departureDate) &&
        b.status !== 'cancelled'
    );
    const asRows = matched.map((b, i) => ({
      rowNumber: i + 1,
      customer_name: b.full_name || '',
      email: (b.customer_email || '').trim().toLowerCase(),
      phone: b.phone || '',
      trek_name: b.trek_name || selectedTrekName,
      departure_date: String(b.trek_date || departureDate).slice(0, 10),
      booking_id: b.booking_code || b.booking_ref || b.id,
      traveller_count: b.party_size || 1,
    }));
    const val = validateImportedRecipients(asRows, {
      selectedTrekId,
      selectedTrekName,
      selectedDepartureDate: departureDate,
      existingBookings: bookings,
    });
    setImportRows(asRows);
    setValidationResult(val);
    toast(`Loaded ${asRows.length} booking(s) for ${selectedTrekName} (${departureDate})`);
  }

  function loadMultiGroupSelection() {
    const targetTreks = selectedTrekIds.length > 0 ? selectedTrekIds : [selectedTrekId].filter(Boolean);
    const merged = mergeMultiGroupRecipients({
      leads,
      selectedLeadIds,
      bookings,
      planParticipants,
      selectedTrekIds: targetTreks,
      uploadedRows: importRows,
    });
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const rows = merged.map((r) => {
      const okEmail = emailRe.test(r.email);
      const bk = bookings.find((b) => String(b.customer_email || '').toLowerCase() === r.email && b.status !== 'cancelled');
      return {
        ...r,
        authoritative_name: bk?.full_name || r.customer_name,
        authoritative_traveller_count: bk?.party_size || r.traveller_count || 1,
        matched_booking_id: bk?.id || null,
        booking_id: bk?.booking_code || bk?.booking_ref || r.booking_id || '',
        validation_status: okEmail && r.customer_name.length >= 2 ? 'valid' : !okEmail ? 'invalid_email' : 'missing_name',
        validation_error: okEmail && r.customer_name.length >= 2 ? '' : !okEmail ? 'Invalid or missing recipient email' : 'Participant/Lead name missing',
      };
    });
    const validRows = rows.filter((r) => r.validation_status === 'valid');
    const invalidRows = rows.filter((r) => r.validation_status !== 'valid');
    setValidationResult({
      rows,
      validRows,
      invalidRows,
      summary: { total: rows.length, valid: validRows.length, invalid: invalidRows.length },
    });
    toast(`Merged multi-group queue: ${validRows.length} valid recipient(s) across ${selectedLeadIds.length} lead(s) & ${targetTreks.length} trek(s).`);
  }

  async function retryFailedCampaignRecipients() {
    if (!canMutate || !activeCampaignId) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
        body: { action: 'ops_retry_failed_campaign_emails', campaign_id: activeCampaignId },
      });
      if (error || !data?.ok) throw new Error(data?.error || error?.message || 'Retry failed');
      const { data: batchRes } = await supabase.functions.invoke('admin-secure-ops', {
        body: { action: 'ops_process_campaign_batch', campaign_id: activeCampaignId, batch_size: 25 },
      });
      toast(`Re-queued ${data.requeued_count || 0} recipient(s); batch sent: ${batchRes?.batchSent || 0}`);
      await loadData();
    } catch (err) {
      toast(err?.message || 'Retry failed recipients error', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeWhatsAppLink() {
    if (!canMutate) return;
    if (departureId) {
      await supabase
        .from('trek_departures')
        .update({ whatsapp_group_link: null, whatsapp_link_revoked_at: new Date().toISOString() })
        .eq('id', departureId);
    }
    setWaInviteUrl('');
    toast('WhatsApp invitation link cleared & marked revoked. Configure a regenerated link in WhatsApp and paste above.');
  }

  const sampleCustomerVars = {
    customer_name: validationResult?.validRows?.[0]?.authoritative_name || 'Aarav Sharma',
    trek_name: selectedTrekName,
    departure_date: departureDate,
    ...tripVars,
  };

  const emailPreview = useMemo(
    () =>
      renderGroupUpdateEmail({
        subject,
        bodyText,
        sections,
        vars: sampleCustomerVars,
        whatsappGroupLink: waInviteUrl,
        whatsappPolicyMode: waPolicyMode,
      }),
    [subject, bodyText, sections, sampleCustomerVars, waInviteUrl, waPolicyMode]
  );

  async function handleSendTestEmail() {
    if (!testEmail || !testEmail.includes('@')) {
      toast('Enter a test recipient email address first.', 'error');
      return;
    }
    setBusy(true);
    try {
      const priv = await requestStepUp('ops_send_test_campaign_email');
      const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
        body: {
          action: 'ops_send_test_campaign_email',
          privileged_session_id: priv?.sessionId || '',
          test_email: testEmail.trim(),
          template_key: templateKey,
          subject: emailPreview.subject,
          text: emailPreview.text,
        },
      });
      if (error || !data?.ok) throw new Error(data?.error || error?.message || 'Test dispatch failed');
      toast(data.message || `Test email status: ${data.deliveryStatus}`);
    } catch (err) {
      toast(err?.message || 'Test email failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmBulkSend() {
    if (!canMutate || !validationResult || validationResult.validRows.length === 0) return;
    if (waInviteUrl && !isValidWhatsAppInviteUrl(waInviteUrl)) {
      toast('WhatsApp group link must start with https://chat.whatsapp.com/ or https://wa.me/', 'error');
      return;
    }

    setBusy(true);
    try {
      const campNonce = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());

      const { data: camp, error: campErr } = await supabase
        .from('group_communication_campaigns')
        .insert({
          departure_id: departureId,
          trek_id: selectedTrekId,
          trek_name: selectedTrekName,
          departure_date: departureDate,
          sender_identity_id: senderId || null,
          template_key: templateKey,
          subject: emailPreview.subject,
          body_text: renderGroupUpdateEmail({
            subject,
            bodyText,
            sections,
            vars: { ...tripVars, trek_name: selectedTrekName, departure_date: departureDate, customer_name: '{{customer_name}}' },
            whatsappGroupLink: waInviteUrl,
            whatsappPolicyMode: waPolicyMode,
          }).text,
          trip_instructions: tripVars.trip_instructions,
          whatsapp_group_link: waInviteUrl || null,
          whatsapp_policy_note: waPolicyMode,
          import_summary: validationResult.summary,
          status: 'queued',
          total_recipients: validationResult.summary.total,
          valid_recipients: validationResult.summary.valid,
          invalid_recipients: validationResult.summary.invalid,
          queued_count: validationResult.summary.valid,
          pending_count: validationResult.summary.valid,
          created_by: user?.id || null,
          confirmed_by: user?.id || null,
          confirmed_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (campErr) throw new Error(campErr.message);

      const recipientInserts = validationResult.rows.map((r, idx) => {
        const mask = r.email ? `${r.email.split('@')[0].slice(0, 2)}***@${r.email.split('@')[1] || ''}` : '***';
        const isValid = r.validation_status === 'valid';
        return {
          campaign_id: camp.id,
          booking_id: r.matched_booking_id,
          customer_name: r.authoritative_name || r.customer_name || 'Unknown',
          recipient_email: r.email || `invalid-${idx}@blocked.local`,
          recipient_masked: mask,
          traveller_count: r.authoritative_traveller_count || 1,
          validation_status: r.validation_status,
          validation_error: r.validation_error || null,
          delivery_status: isValid ? 'queued' : 'skipped_invalid',
          idempotency_key: `camp:${camp.id}:${r.matched_booking_id || r.email || idx}:${campNonce}`,
        };
      });

      const { error: recErr } = await supabase.from('email_campaign_recipients').insert(recipientInserts);
      if (recErr) throw new Error(recErr.message);

      // Process in background-style chunks of 25 via Edge Function
      const { data: batchRes } = await supabase.functions.invoke('admin-secure-ops', {
        body: { action: 'ops_process_campaign_batch', campaign_id: camp.id, batch_size: 25 },
      });

      setBulkConfirmOpen(false);
      setActiveCampaignId(camp.id);
      toast(
        `Campaign ${camp.id.slice(0, 8)} processed: ${batchRes?.batchSent || 0} sent, ${batchRes?.batchPendingConfig || 0} awaiting mail secret, ${validationResult.summary.invalid} invalid rows blocked`
      );
      await loadData();
    } catch (err) {
      toast(err?.message || 'Bulk dispatch failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <EditorShell
      title="Group Updates & Communication Centre"
      subtitle="Excel/CSV import validation, 12 versioned pre-trek templates, WhatsApp group invitation controls, desktop/mobile preview & batch dispatch."
      action={<LiveBadge />}
    >
      <div className="space-y-6 text-xs">
        {/* Step 1: Select Trek, Departure Date & Load / Upload Customers */}
        <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-4">
          <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-ember">
            Step 1 — Select Departure &amp; Validate Recipients (.xlsx / .csv or DB Match)
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-cream/65 mb-1">Trek / Package</label>
              <select
                value={selectedTrekId}
                onChange={(e) => setSelectedTrekId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15 text-xs text-cream"
              >
                {trekOptions.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-cream/65 mb-1">Departure Date</label>
              <input
                type="date"
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15 text-xs text-cream"
              />
            </div>
            <div>
              <label className="block text-cream/65 mb-1">Upload Excel / CSV (.xlsx / .xls / .csv)</label>
              <label className="h-9 px-3 rounded-lg border border-cream/25 bg-base flex items-center gap-2 cursor-pointer hover:border-ember">
                <Upload size={14} className="text-ember" />
                <span>Choose .xlsx, .xls or .csv</span>
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={loadMatchedDbBookings}
                className="w-full h-9 px-3 rounded-lg bg-cream/10 border border-cream/20 hover:border-ember font-semibold"
              >
                Load Confirmed DB Bookings
              </button>
            </div>
          </div>

          {/* Multi-Recipient Operations Selection (Multiple Leads & Multi-Treks) */}
          <div className="rounded-xl border border-cream/10 bg-base/60 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-cream/85 flex items-center gap-1.5">
                <Users size={13} className="text-ember" /> Multi-Recipient Selector (Trek Leads + Multiple Treks + Sheet Merge)
              </span>
              <button
                type="button"
                onClick={loadMultiGroupSelection}
                className="px-3 py-1 rounded-lg bg-ember text-base font-bold text-[11px]"
              >
                Merge Selected Groups ({selectedLeadIds.length} Leads, {selectedTrekIds.length || 1} Treks)
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <div className="text-[10.5px] text-cream/60 mb-1">Include Assigned Trek Leads ({leads.length})</div>
                <div className="max-h-24 overflow-y-auto flex flex-wrap gap-1.5">
                  {leads.map((l) => (
                    <label key={l.id} className="inline-flex items-center gap-1 rounded border border-cream/15 bg-base px-2 py-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedLeadIds.includes(l.id)}
                        onChange={(e) => setSelectedLeadIds((p) => e.target.checked ? [...p, l.id] : p.filter((x) => x !== l.id))}
                      />
                      <span>{l.lead_name}</span>
                    </label>
                  ))}
                  {leads.length === 0 && <span className="text-cream/45">No active leads loaded</span>}
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-cream/60 mb-1">Include Additional Treks (Multi-Batch Merge)</div>
                <div className="max-h-24 overflow-y-auto flex flex-wrap gap-1.5">
                  {trekOptions.slice(0, 12).map((t) => (
                    <label key={t.id} className="inline-flex items-center gap-1 rounded border border-cream/15 bg-base px-2 py-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedTrekIds.includes(t.id)}
                        onChange={(e) => setSelectedTrekIds((p) => e.target.checked ? [...p, t.id] : p.filter((x) => x !== t.id))}
                      />
                      <span>{t.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {importError && (
            <div className="rounded-lg border border-red-400/35 bg-red-500/10 p-3 text-red-200 flex items-center gap-2">
              <AlertTriangle size={14} /> {importError}
            </div>
          )}

          {validationResult && (
            <div className="space-y-3 pt-2 border-t border-cream/10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-3">
                  <span className="px-2.5 py-1 rounded bg-cream/10">Total: <strong>{validationResult.summary.total}</strong></span>
                  <span className="px-2.5 py-1 rounded bg-moss/15 text-moss">Valid: <strong>{validationResult.summary.valid}</strong></span>
                  <span className="px-2.5 py-1 rounded bg-red-500/15 text-red-300">Invalid / Blocked: <strong>{validationResult.summary.invalid}</strong></span>
                </div>
                {validationResult.invalidRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => triggerCsvDownload(buildImportErrorCsv(validationResult.invalidRows), 'import-validation-errors.csv')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-400/35 text-red-200 hover:bg-red-500/10"
                  >
                    <Download size={13} /> Download Error Report CSV
                  </button>
                )}
              </div>

              <div className="max-h-48 overflow-x-auto overflow-y-auto rounded-lg border border-cream/10">
                <table className="w-full min-w-[540px] text-[11px]">
                  <thead className="bg-base text-cream/55">
                    <tr>
                      <th className="py-2 px-2.5 text-left">Row</th>
                      <th className="py-2 px-2.5 text-left">Customer</th>
                      <th className="py-2 px-2.5 text-left">Email</th>
                      <th className="py-2 px-2.5 text-left">Matched Booking ID</th>
                      <th className="py-2 px-2.5 text-left">Validation Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cream/10">
                    {validationResult.rows.map((r, i) => (
                      <tr key={i} className={r.validation_status === 'valid' ? '' : 'bg-red-500/5'}>
                        <td className="py-1.5 px-2.5">{r.rowNumber}</td>
                        <td className="py-1.5 px-2.5">{r.authoritative_name || r.customer_name || '-'}</td>
                        <td className="py-1.5 px-2.5 font-mono">{r.email || '-'}</td>
                        <td className="py-1.5 px-2.5 font-mono text-ember">{r.matched_booking_code || 'Unlinked'}</td>
                        <td className="py-1.5 px-2.5">
                          {r.validation_status === 'valid' ? (
                            <span className="text-moss font-semibold">Valid</span>
                          ) : (
                            <span className="text-red-300">{r.validation_error}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Step 2: 12 Templates, Sections, Instructions & WhatsApp Group Button */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-ember">
                Step 2 — Pre-Trek Template &amp; Trip Content
              </span>
              {canMutate && (
                <button
                  type="button"
                  onClick={saveTemplateVersion}
                  disabled={busy}
                  className="px-2.5 py-1 rounded border border-cream/20 hover:border-ember text-[11px]"
                >
                  Save New Template Version
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-cream/65 mb-1">12 Approved Pre-Trek Templates</label>
                <select
                  value={templateKey}
                  onChange={(e) => handleSelectTemplate(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15 text-xs text-cream"
                >
                  {templates.map((t) => (
                    <option key={t.template_key} value={t.template_key}>
                      {t.name} {t.version ? `(v${t.version})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-cream/65 mb-1">Reuse Saved Version</label>
                <select
                  value=""
                  onChange={(e) => {
                    const ver = templateVersions.find((v) => String(v.version_no) === e.target.value && v.template_key === templateKey);
                    if (!ver) return;
                    setSubject(ver.subject);
                    setBodyText(ver.body_text);
                    if (Array.isArray(ver.sections_json)) setSections(ver.sections_json);
                    toast(`Loaded version v${ver.version_no}`);
                  }}
                  className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15 text-xs text-cream"
                >
                  <option value="">-- Current / Pick Saved v# --</option>
                  {templateVersions
                    .filter((v) => v.template_key === templateKey)
                    .map((v) => (
                      <option key={v.id} value={v.version_no}>
                        v{v.version_no} ({v.change_note || String(v.created_at).slice(0, 10)})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-cream/65 mb-1">Sender Identity</label>
                <select
                  value={senderId}
                  onChange={(e) => setSenderId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15 text-xs text-cream"
                >
                  <option value="">Default Verified System Sender</option>
                  {senders.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sender_name} &lt;{s.sender_email}&gt; ({s.verification_status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-cream/65 mb-1">Email Subject</label>
              <input value={subject} onChange={(e) => setSubject(e.target.value)} className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15" />
            </div>

            <div>
              <label className="block text-cream/65 mb-1">Message Body</label>
              <textarea rows={5} value={bodyText} onChange={(e) => setBodyText(e.target.value)} className="w-full p-2.5 rounded-lg bg-base border border-cream/15" />
            </div>

            {/* Editable Content Sections */}
            <div className="space-y-2 pt-2 border-t border-cream/10">
              <div className="flex justify-between items-center">
                <span className="text-[11px] font-semibold text-cream/75">Custom Content Sections</span>
                <button
                  type="button"
                  onClick={() => setSections((p) => [...p, { id: String(Date.now()), title: 'Additional Note', body: '' }])}
                  className="inline-flex items-center gap-1 text-[11px] text-ember"
                >
                  <Plus size={12} /> Add Section
                </button>
              </div>
              {sections.map((s, idx) => (
                <div key={s.id || idx} className="rounded-lg border border-cream/10 bg-base p-2.5 space-y-1.5">
                  <div className="flex gap-2">
                    <input
                      value={s.title}
                      onChange={(e) => setSections((prev) => prev.map((it, i) => (i === idx ? { ...it, title: e.target.value } : it)))}
                      placeholder="Section Title"
                      className="flex-1 h-7 px-2 rounded bg-cream/[0.04] border border-cream/15 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() => setSections((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-red-300 hover:text-red-200 px-1"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={s.body}
                    onChange={(e) => setSections((prev) => prev.map((it, i) => (i === idx ? { ...it, body: e.target.value } : it)))}
                    placeholder="Section content..."
                    className="w-full p-2 rounded bg-cream/[0.04] border border-cream/15 text-[11px]"
                  />
                </div>
              ))}
            </div>

            {/* Trip-Specific Overrides & WhatsApp Group Invitation */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-cream/10">
              <MiniField label="Reporting Time" val={tripVars.reporting_time} onChange={(v) => setTripVars({ ...tripVars, reporting_time: v })} />
              <MiniField label="Pickup Summary" val={tripVars.pickup_location} onChange={(v) => setTripVars({ ...tripVars, pickup_location: v })} />
              <MiniField label="Bus / Vehicle Info" val={tripVars.bus_info} onChange={(v) => setTripVars({ ...tripVars, bus_info: v })} />
              <MiniField label="Lead Contact" val={tripVars.lead_contact} onChange={(v) => setTripVars({ ...tripVars, lead_contact: v })} />
              <MiniField label="Emergency Contact" val={tripVars.emergency_contact} onChange={(v) => setTripVars({ ...tripVars, emergency_contact: v })} />
              <MiniField label="Weather Guidance" val={tripVars.weather_guidance} onChange={(v) => setTripVars({ ...tripVars, weather_guidance: v })} />
            </div>

            <div className="rounded-xl border border-moss/30 bg-moss/10 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-moss flex items-center gap-1.5">
                  <MessageCircle size={14} /> WhatsApp Group Invitation Button (Voluntary Join Only)
                </span>
                {waInviteUrl && (
                  <button type="button" onClick={handleRevokeWhatsAppLink} className="inline-flex items-center gap-1 text-[11px] text-red-300 hover:underline">
                    <Ban size={11} /> Revoke / Clear Link
                  </button>
                )}
              </div>
              <input
                value={waInviteUrl}
                onChange={(e) => setWaInviteUrl(e.target.value)}
                placeholder="https://chat.whatsapp.com/..."
                className="w-full h-8 px-2.5 rounded bg-base border border-cream/15 text-xs"
              />
              <select
                value={waPolicyMode}
                onChange={(e) => setWaPolicyMode(e.target.value)}
                className="w-full h-8 px-2 rounded bg-base border border-cream/15 text-[11px]"
              >
                <option value="optional">Optional — Voluntary group join (Recommended)</option>
                <option value="required_for_coordination">Required for live departure coordination per trip policy</option>
              </select>
              <p className="text-[10.5px] text-cream/70">
                Renders strictly as a <strong>JOIN WHATSAPP GROUP</strong> button without printing the raw URL. Sending an email never marks a customer as joined.
              </p>
            </div>
          </div>

          {/* Live Desktop/Mobile Preview & Confirmed Dispatch */}
          <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-ember">
                Step 3 — Desktop / Mobile Preview &amp; Batch Dispatch
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`px-2.5 py-1 rounded border text-[11px] inline-flex items-center gap-1 ${
                    previewDevice === 'desktop' ? 'bg-ember text-base border-ember font-bold' : 'border-cream/20'
                  }`}
                >
                  <Monitor size={12} /> Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`px-2.5 py-1 rounded border text-[11px] inline-flex items-center gap-1 ${
                    previewDevice === 'mobile' ? 'bg-ember text-base border-ember font-bold' : 'border-cream/20'
                  }`}
                >
                  <Smartphone size={12} /> Mobile
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-slate-200 p-3 flex justify-center overflow-auto max-h-[420px]">
              <iframe
                title="Email template preview"
                sandbox=""
                srcDoc={emailPreview.html}
                className={`border-0 rounded-lg bg-white transition-all min-h-[380px] ${previewDevice === 'mobile' ? 'w-[340px]' : 'w-full'}`}
              />
            </div>

            {/* Test Send + Confirm Bulk Dispatch */}
            <div className="rounded-xl border border-cream/10 bg-base p-3.5 space-y-3">
              <div className="flex gap-2">
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="Enter admin test email address…"
                  className="flex-1 h-9 px-3 rounded-lg bg-cream/[0.04] border border-cream/15"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSendTestEmail}
                  className="px-4 h-9 rounded-lg border border-cream/25 hover:border-ember font-semibold inline-flex items-center gap-1.5"
                >
                  <Mail size={13} /> Send Test
                </button>
              </div>

              {canMutate && (
                <>
                  {!bulkConfirmOpen ? (
                    <button
                      type="button"
                      disabled={busy || !validationResult || validationResult.summary.valid === 0}
                      onClick={() => setBulkConfirmOpen(true)}
                      className="w-full py-2.5 rounded-xl bg-ember text-base font-bold inline-flex items-center justify-center gap-2 disabled:opacity-45"
                    >
                      <Send size={14} /> Review &amp; Confirm Bulk Send ({validationResult?.summary.valid || 0} Valid Recipients)
                    </button>
                  ) : (
                    <div className="rounded-lg border border-amber-400/35 bg-amber-500/10 p-3 space-y-2">
                      <div className="font-bold text-amber-200 flex items-center gap-1.5">
                        <ShieldCheck size={15} /> Confirm Pre-Trek Transactional Dispatch
                      </div>
                      <p className="text-cream/80">
                        Queues <strong>{validationResult?.summary.valid || 0}</strong> valid recipient(s) in chunks of 25 and permanently skips{' '}
                        <strong>{validationResult?.summary.invalid || 0}</strong> invalid/duplicate row(s). Operational updates are strictly transactional.
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleConfirmBulkSend}
                          className="px-4 py-1.5 rounded-lg bg-moss text-base font-bold inline-flex items-center gap-1.5"
                        >
                          {busy ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} Confirm &amp; Run Batch Job
                        </button>
                        <button type="button" onClick={() => setBulkConfirmOpen(false)} className="px-3 py-1.5 rounded-lg border border-cream/20">
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Step 4: Delivery Progress & Campaign History */}
        <div className="rounded-2xl border border-cream/15 bg-cream/[0.02] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Bulk Email Campaign Delivery Tracker</h3>
            <div className="flex flex-wrap gap-2">
              {activeCampaignId && campaignRecipients.some((r) => r.delivery_status === 'failed' || r.delivery_status === 'bounced' || r.delivery_status === 'skipped_invalid') && (
                <button
                  type="button"
                  onClick={() => {
                    const errs = campaignRecipients.filter((r) => ['failed', 'bounced', 'skipped_invalid'].includes(r.delivery_status));
                    triggerCsvDownload(
                      buildSanitizedCsv(
                        ['Customer', 'Recipient', 'Validation', 'Delivery Status', 'Error'],
                        errs.map((r) => [r.customer_name, r.recipient_masked, r.validation_status, r.delivery_status, r.last_error || ''])
                      ),
                      `campaign-failed-${String(activeCampaignId).slice(0, 8)}.csv`
                    );
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-400/35 text-red-200 text-[11px]"
                >
                  <Download size={12} /> Failed Emails Report
                </button>
              )}
              {canMutate && activeCampaignId && campaignRecipients.some((r) => ['failed', 'pending_provider_config'].includes(r.delivery_status)) && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={retryFailedCampaignRecipients}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-amber-400/35 text-amber-200 text-[11px]"
                >
                  <RefreshCw size={11} /> Retry Failed Recipients
                </button>
              )}
              {canMutate && activeCampaignId && campaignRecipients.some((r) => r.delivery_status === 'queued') && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    const { data } = await supabase.functions.invoke('admin-secure-ops', {
                      body: { action: 'ops_process_campaign_batch', campaign_id: activeCampaignId, batch_size: 25 },
                    });
                    setBusy(false);
                    toast(`Batch run: ${data?.batchSent || 0} sent`);
                    loadData();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-ember text-base font-bold text-[11px]"
                >
                  <Send size={11} /> Process Next Batch (25)
                </button>
              )}
              <button type="button" onClick={loadData} className="inline-flex items-center gap-1 text-cream/70 hover:text-cream">
                <RefreshCw size={12} /> Refresh Status
              </button>
            </div>
          </div>
          {campaigns.length === 0 ? (
            <p className="text-cream/55">No group communication campaigns created yet.</p>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {campaigns.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveCampaignId(c.id)}
                    className={`px-3 py-1.5 rounded-lg border text-left ${
                      activeCampaignId === c.id ? 'border-ember bg-ember/15' : 'border-cream/15 bg-cream/[0.02]'
                    }`}
                  >
                    <div className="font-semibold">{c.trek_name} ({c.departure_date})</div>
                    <div className="text-[10.5px] text-cream/65">
                      {c.status} · Valid {c.valid_recipients} · Sent {c.sent_count} · Failed {c.failed_count}
                    </div>
                  </button>
                ))}
              </div>

              {campaignRecipients.length > 0 && (
                <div className="max-h-48 overflow-x-auto overflow-y-auto border border-cream/10 rounded-lg">
                  <table className="w-full min-w-[520px] text-[11px]">
                    <thead className="bg-base text-cream/55">
                      <tr>
                        <th className="py-2 px-3 text-left">Recipient</th>
                        <th className="py-2 px-3 text-left">Validation</th>
                        <th className="py-2 px-3 text-left">Delivery Status</th>
                        <th className="py-2 px-3 text-left">Message / Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cream/10">
                      {campaignRecipients.map((r) => (
                        <tr key={r.id}>
                          <td className="py-1.5 px-3">{r.customer_name} ({r.recipient_masked})</td>
                          <td className="py-1.5 px-3">{r.validation_status}</td>
                          <td className="py-1.5 px-3 font-semibold text-ember">{r.delivery_status}</td>
                          <td className="py-1.5 px-3 text-cream/60">{r.last_error || r.provider_message_id || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Step 5: Google OAuth 2.0 Integration Settings Adapter */}
        <GoogleIntegrationsPanel canMutate={canMutate} />
      </div>
    </EditorShell>
  );
}

function MiniField({ label, val, onChange }) {
  return (
    <div>
      <label className="block text-[10.5px] text-cream/60 mb-1">{label}</label>
      <input
        value={val}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-8 px-2 rounded bg-base border border-cream/15 text-[11px]"
      />
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Send,
  AlertTriangle,
  CheckCircle2,
  Download,
  Plus,
  Trash2,
  Users,
  ClipboardCheck,
  Image as ImageIcon,
  ShieldCheck
} from 'lucide-react';
import { supabase } from '../../lib/supabase.js';
import { toast } from '../editors/_shared.jsx';
import { parseSpreadsheetBuffer } from '../../lib/spreadsheetImport.js';
import { triggerXlsxDownload } from '../../lib/xlsxExport.js';
import {
  TREK_LOCATION_OPTIONS,
  validateParticipantSheetRows,
  buildParticipantSheetErrorWorkbook,
  resolveOpsRoleTier,
  canPerformOpsAction
} from '../../lib/trekLeadOperations.js';
import { formatPaise } from '../../lib/pricing.js';

function genPlanCode(trekId) {
  const slug = String(trekId || 'TREK').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'TREK';
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `AT-${slug}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${rand}`;
}

export default function TrekLeadParticipantSheetPanel({
  trekOptions = [],
  leads = [],
  departures = [],
  canMutate = false,
  roleKey = 'super_admin'
}) {
  const opsRole = resolveOpsRoleTier(roleKey, false);
  const canUploadSheets = canPerformOpsAction(opsRole, 'sheet_upload') && canMutate;
  const canApproveReports = canPerformOpsAction(opsRole, 'reports_review') && canMutate;

  const [plans, setPlans] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [planGuides, setPlanGuides] = useState([]);
  const [planParticipants, setPlanParticipants] = useState([]);
  const [planAttendanceLogs, setPlanAttendanceLogs] = useState([]);
  const [planReports, setPlanReports] = useState([]);
  const [planReportVersions, setPlanReportVersions] = useState([]);
  const [planCollections, setPlanCollections] = useState([]);
  const [evidencePhotos, setEvidencePhotos] = useState([]);
  const [signedUrls, setSignedUrls] = useState({});
  const [migrationMissing, setMigrationMissing] = useState(false);

  const [planForm, setPlanForm] = useState({
    plan_code: genPlanCode(trekOptions[0]?.id || 'kudremukh'),
    title: '',
    trek_id: trekOptions[0]?.id || 'kudremukh',
    trek_name: trekOptions[0]?.name || 'Kudremukh Trek',
    location: TREK_LOCATION_OPTIONS[0],
    departure_date: new Date().toISOString().slice(0, 10),
    reporting_time: '05:30 AM',
    assigned_lead_id: '',
    departure_id: '',
    notes: ''
  });

  const [guidesDraft, setGuidesDraft] = useState([
    { guide_name: '', role_label: 'Co-Guide', phone: '', emergency_notes: '' }
  ]);

  const [sheetName, setSheetName] = useState('');
  const [parsedPreview, setParsedPreview] = useState(null);
  const [sheetError, setSheetError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tokenExpiryHours, setTokenExpiryHours] = useState(168);
  const [reportFeedbackMap, setReportFeedbackMap] = useState({});

  const loadPlansData = useCallback(async () => {
    const pRes = await supabase
      .from('trek_lead_plans')
      .select('*')
      .order('departure_date', { ascending: false })
      .limit(80);

    if (pRes.error) {
      const msg = String(pRes.error.message || '');
      if (msg.includes('does not exist') || msg.includes('schema cache')) {
        setMigrationMissing(true);
      }
      setPlans([]);
      return;
    }

    setMigrationMissing(false);
    const list = pRes.data || [];
    setPlans(list);

    const activeId = selectedPlanId || list[0]?.id || '';
    if (activeId && !selectedPlanId) setSelectedPlanId(activeId);
    if (!activeId) return;

    const [gRes, paRes, aRes, rRes, cRes, eRes] = await Promise.all([
      supabase.from('trek_lead_plan_guides').select('*').eq('plan_id', activeId).order('display_order'),
      supabase.from('trek_lead_plan_participants').select('*').eq('plan_id', activeId).order('participant_name'),
      supabase.from('trek_lead_attendance_logs').select('*').eq('plan_id', activeId).order('recorded_at', { ascending: false }).limit(20),
      supabase.from('trek_lead_completion_reports').select('*').eq('plan_id', activeId).order('updated_at', { ascending: false }),
      supabase.from('trek_lead_plan_collections').select('*').eq('plan_id', activeId).order('collected_at', { ascending: false }),
      supabase.from('trek_lead_evidence_photos').select('*').eq('plan_id', activeId).order('created_at', { ascending: false }).limit(30)
    ]);

    setPlanGuides(gRes.data || []);
    setPlanParticipants(paRes.data || []);
    setPlanAttendanceLogs(aRes.data || []);
    const reports = rRes.data || [];
    setPlanReports(reports);
    setPlanCollections(cRes.data || []);
    const photos = eRes.data || [];
    setEvidencePhotos(photos);

    if (reports.length > 0) {
      const vRes = await supabase
        .from('trek_lead_report_versions')
        .select('*')
        .eq('report_id', reports[0].id)
        .order('version_no', { ascending: false });
      setPlanReportVersions(vRes.data || []);
    } else {
      setPlanReportVersions([]);
    }

    const paths = photos.map((ph) => ph.storage_path).filter(Boolean);
    if (paths.length > 0 && supabase.storage?.from) {
      const { data: signed } = await supabase.storage.from('ops-evidence').createSignedUrls(paths, 600);
      if (Array.isArray(signed)) {
        const map = {};
        for (const row of signed) {
          if (row?.path && row?.signedUrl) map[row.path] = row.signedUrl;
        }
        setSignedUrls(map);
      }
    } else {
      setSignedUrls({});
    }
  }, [selectedPlanId]);

  useEffect(() => {
    loadPlansData();
  }, [loadPlansData]);

  async function handleFileSelect(e) {
    setSheetError('');
    setParsedPreview(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setSheetError('Spreadsheet exceeds the 5 MB upload limit.');
      return;
    }
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const rows = await parseSpreadsheetBuffer(buf, file.name);
      const validated = validateParticipantSheetRows(rows, { defaultPickup: planForm.location });
      setSheetName(file.name);
      setParsedPreview(validated);
      toast(`Parsed ${validated.summary.validCount} valid & ${validated.summary.invalidCount} invalid rows.`);
    } catch (err) {
      setSheetError(err?.message || 'Spreadsheet could not be read.');
    }
  }

  function downloadErrorReport() {
    if (!parsedPreview?.invalidRows?.length) return;
    const wb = buildParticipantSheetErrorWorkbook(parsedPreview.invalidRows);
    triggerXlsxDownload(wb, `participant-sheet-errors-${Date.now()}.xlsx`);
  }

  function addGuideRow() {
    setGuidesDraft((prev) => [...prev, { guide_name: '', role_label: 'Local Trail Guide', phone: '', emergency_notes: '' }]);
  }

  function removeGuideRow(idx) {
    setGuidesDraft((prev) => prev.filter((_, i) => i !== idx));
  }

  async function savePlanAndSheet(e) {
    e.preventDefault();
    if (!canUploadSheets) return toast('Operations or Admin permission required.', 'error');
    const titleTrim = planForm.title.trim() || `${planForm.trek_name} — ${planForm.departure_date}`;
    if (titleTrim.length < 3) return toast('Plan title is required.', 'error');

    setBusy(true);
    try {
      const { data: planRow, error: planErr } = await supabase
        .from('trek_lead_plans')
        .upsert(
          {
            plan_code: planForm.plan_code.trim() || genPlanCode(planForm.trek_id),
            title: titleTrim,
            trek_id: planForm.trek_id || null,
            trek_name: planForm.trek_name || titleTrim,
            location: planForm.location || TREK_LOCATION_OPTIONS[0],
            departure_date: planForm.departure_date,
            reporting_time: planForm.reporting_time || null,
            assigned_lead_id: planForm.assigned_lead_id || null,
            departure_id: planForm.departure_id || null,
            notes: planForm.notes.trim() || null,
            sheet_filename: sheetName || null,
            participant_count: parsedPreview?.validRows?.length > 0
              ? parsedPreview.validRows.length
              : (plans.find((p) => p.plan_code === planForm.plan_code)?.participant_count ?? 0),
            status: 'upcoming'
          },
          { onConflict: 'plan_code' }
        )
        .select('*')
        .single();

      if (planErr) throw planErr;

      const validGuides = guidesDraft
        .map((g, idx) => ({
          plan_id: planRow.id,
          guide_name: String(g.guide_name || '').trim(),
          role_label: String(g.role_label || 'Co-Guide').trim(),
          phone: String(g.phone || '').trim() || null,
          emergency_notes: String(g.emergency_notes || '').trim() || null,
          display_order: (idx + 1) * 10
        }))
        .filter((g) => g.guide_name.length >= 2);

      if (validGuides.length > 0) {
        const { data: oldGuides, error: oldGuideErr } = await supabase
          .from('trek_lead_plan_guides')
          .select('id')
          .eq('plan_id', planRow.id);
        if (oldGuideErr) throw oldGuideErr;
        const oldIds = (oldGuides || []).map((g) => g.id);

        // Insert new guide rows FIRST so a failure never destroys the existing guide list.
        const { data: insertedGuides, error: gErr } = await supabase
          .from('trek_lead_plan_guides')
          .insert(validGuides)
          .select('id');
        if (gErr) throw gErr;

        if (oldIds.length > 0) {
          const { error: delGuideErr } = await supabase
            .from('trek_lead_plan_guides')
            .delete()
            .in('id', oldIds);
          if (delGuideErr) {
            const newIds = (insertedGuides || []).map((g) => g.id);
            if (newIds.length > 0) {
              await supabase.from('trek_lead_plan_guides').delete().in('id', newIds);
            }
            throw delGuideErr;
          }
        }
      }

      if (parsedPreview?.validRows?.length > 0) {
        const paxPayloads = parsedPreview.validRows.map((r) => ({
          plan_id: planRow.id,
          booking_ref: r.booking_ref,
          participant_name: r.participant_name,
          email: r.email,
          phone: r.phone || null,
          pickup_location: r.pickup_location || planRow.location,
          emergency_contact: r.emergency_contact,
          expected_amount_paise: r.expected_amount_paise,
          paid_before_trek_paise: r.paid_before_trek_paise,
          pending_amount_paise: r.pending_amount_paise,
          notes: r.notes
        }));

        const { error: pErr } = await supabase
          .from('trek_lead_plan_participants')
          .upsert(paxPayloads, { onConflict: 'plan_id,email' });
        if (pErr) throw pErr;
      }

      setSelectedPlanId(planRow.id);
      setPlanForm((prev) => ({ ...prev, plan_code: genPlanCode(prev.trek_id) }));
      toast('Trek Plan & Participant Sheet saved to Staging.');
      await loadPlansData();
    } catch (err) {
      toast(err?.message || 'Failed to save Trek Plan.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function sendPlanAssignmentEmail(plan) {
    if (!canUploadSheets) return toast('Permission denied.', 'error');
    if (!plan?.assigned_lead_id) {
      return toast('Assign a Trek Lead to this plan before sending notification.', 'error');
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
        body: {
          action: 'ops_send_lead_plan_assignment',
          plan_id: plan.id,
          lead_id: plan.assigned_lead_id,
          expires_in_hours: Number(tokenExpiryHours || 168)
        }
      });
      if (error || !data?.ok) {
        throw new Error(data?.error || error?.message || 'Assignment dispatch failed.');
      }
      toast(
        data.deliveryStatus === 'sent'
          ? `Assignment emailed to ${data.recipientMasked} (token prefix ${data.token_prefix})`
          : `Token ${data.token_prefix} created (${data.deliveryStatus} — configure SMTP in Email Settings for live delivery).`
      );
      await loadPlansData();
    } catch (err) {
      toast(err?.message || 'Assignment dispatch failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function reviewReport(reportId, status) {
    if (!canApproveReports) return toast('Operations manager or admin approval required.', 'error');
    const feedback = String(reportFeedbackMap[reportId] || '').trim();
    if (status !== 'approved' && feedback.length < 5) {
      return toast('Enter feedback (minimum 5 characters) when requesting corrections or rejecting.', 'error');
    }
    const { data, error } = await supabase.rpc('admin_review_plan_report', {
      p_report_id: reportId,
      p_status: status,
      p_feedback: feedback || null
    });
    if (error || !data?.ok) {
      return toast(error?.message || data?.error || 'Could not update report status.', 'error');
    }
    toast(`Trek report marked ${status.replace('_', ' ')}.`);
    await loadPlansData();
  }

  const activePlan = plans.find((p) => p.id === selectedPlanId) || null;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-emerald-100 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <ShieldCheck size={15} className="text-emerald-300 shrink-0" />
          RBAC Active Role: <strong className="uppercase">{opsRole.replace('_', ' ')}</strong> · Excel/CSV Upload ({canUploadSheets ? 'Allowed' : 'Read-Only'}) · Report Approval ({canApproveReports ? 'Allowed' : 'Restricted'})
        </span>
      </div>

      {migrationMissing && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-amber-100 flex items-start gap-2.5">
          <AlertTriangle size={16} className="text-amber-300 shrink-0 mt-0.5" />
          <div>
            <strong>Pending Staging SQL Step 99:</strong> Execute{' '}
            <code className="px-1.5 py-0.5 rounded bg-black/40">99_TREK_LEAD_OPERATIONS_SUITE.sql</code> in the Staging SQL Editor to activate{' '}
            <code>trek_lead_plans</code>, participant sheet storage, expiring assignment tokens, attendance logs, and private evidence photos.
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Create Trek Plan + Multi-Guide + Upload Participant Spreadsheet */}
        <form onSubmit={savePlanAndSheet} className="lg:col-span-6 rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-3">
          <div className="font-bold text-sm flex items-center gap-2">
            <FileSpreadsheet size={16} className="text-ember" /> Create Trek Plan &amp; Upload Participant Sheet
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10.5px] text-cream/65 mb-1">Plan Code</label>
              <input
                required
                value={planForm.plan_code}
                onChange={(e) => setPlanForm({ ...planForm, plan_code: e.target.value })}
                className="w-full h-9 px-2.5 rounded bg-base border border-cream/15 font-mono"
              />
            </div>
            <div>
              <label className="block text-[10.5px] text-cream/65 mb-1">Trek Package</label>
              <select
                value={planForm.trek_id}
                onChange={(e) => {
                  const found = trekOptions.find((t) => t.id === e.target.value);
                  setPlanForm({ ...planForm, trek_id: e.target.value, trek_name: found?.name || e.target.value });
                }}
                className="w-full h-9 px-2 rounded bg-base border border-cream/15"
              >
                {trekOptions.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[10.5px] text-cream/65 mb-1">Plan Title</label>
            <input
              placeholder="e.g. Kudremukh Weekend Batch — Dec 2026"
              value={planForm.title}
              onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })}
              className="w-full h-9 px-2.5 rounded bg-base border border-cream/15"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[10.5px] text-cream/65 mb-1">Trek Location</label>
              <select
                value={planForm.location}
                onChange={(e) => setPlanForm({ ...planForm, location: e.target.value })}
                className="w-full h-9 px-2 rounded bg-base border border-cream/15"
              >
                {TREK_LOCATION_OPTIONS.map((loc) => (
                  <option key={loc} value={loc}>{loc}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] text-cream/65 mb-1">Departure Date</label>
              <input
                type="date"
                required
                value={planForm.departure_date}
                onChange={(e) => setPlanForm({ ...planForm, departure_date: e.target.value })}
                className="w-full h-9 px-2.5 rounded bg-base border border-cream/15"
              />
            </div>
            <div>
              <label className="block text-[10.5px] text-cream/65 mb-1">Reporting Time</label>
              <input
                value={planForm.reporting_time}
                onChange={(e) => setPlanForm({ ...planForm, reporting_time: e.target.value })}
                className="w-full h-9 px-2.5 rounded bg-base border border-cream/15"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10.5px] text-cream/65 mb-1">Assigned Primary Trek Lead</label>
              <select
                value={planForm.assigned_lead_id}
                onChange={(e) => setPlanForm({ ...planForm, assigned_lead_id: e.target.value })}
                className="w-full h-9 px-2 rounded bg-base border border-cream/15"
              >
                <option value="">-- Select Lead --</option>
                {leads.filter((l) => l.is_active).map((l) => (
                  <option key={l.id} value={l.id}>{l.lead_name} ({l.lead_email})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] text-cream/65 mb-1">Linked Departure (Optional)</label>
              <select
                value={planForm.departure_id}
                onChange={(e) => setPlanForm({ ...planForm, departure_id: e.target.value })}
                className="w-full h-9 px-2 rounded bg-base border border-cream/15"
              >
                <option value="">-- Optional --</option>
                {departures.map((d) => (
                  <option key={d.id} value={d.id}>{d.trek_id} · {d.departure_date}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Trek Guides Draft */}
          <div className="pt-2 border-t border-cream/10 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-cream/85 flex items-center gap-1.5"><Users size={13} /> Trek Guides / Co-Leads</span>
              <button type="button" onClick={addGuideRow} className="px-2 py-1 rounded border border-cream/20 text-[11px] inline-flex items-center gap-1">
                <Plus size={11} /> Add Guide
              </button>
            </div>
            {guidesDraft.map((g, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                <input
                  placeholder="Guide name"
                  value={g.guide_name}
                  onChange={(e) => setGuidesDraft((prev) => prev.map((row, i) => (i === idx ? { ...row, guide_name: e.target.value } : row)))}
                  className="col-span-4 h-8 px-2 rounded bg-base border border-cream/15"
                />
                <input
                  placeholder="Role"
                  value={g.role_label}
                  onChange={(e) => setGuidesDraft((prev) => prev.map((row, i) => (i === idx ? { ...row, role_label: e.target.value } : row)))}
                  className="col-span-3 h-8 px-2 rounded bg-base border border-cream/15"
                />
                <input
                  placeholder="Phone"
                  value={g.phone}
                  onChange={(e) => setGuidesDraft((prev) => prev.map((row, i) => (i === idx ? { ...row, phone: e.target.value } : row)))}
                  className="col-span-4 h-8 px-2 rounded bg-base border border-cream/15"
                />
                <button
                  type="button"
                  onClick={() => removeGuideRow(idx)}
                  aria-label="Remove guide"
                  className="col-span-1 h-8 grid place-items-center text-red-300"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>

          {/* Excel / CSV Participant Roster Upload */}
          <div className="pt-2 border-t border-cream/10 space-y-2">
            <label className="block font-semibold text-cream/85">
              Participant Sheet Upload (`.xlsx`, XML `.xls`, `.csv`)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <label className="px-3 py-2 rounded-lg border border-cream/25 bg-base cursor-pointer inline-flex items-center gap-1.5 hover:border-ember">
                <Upload size={13} /> Choose Spreadsheet
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileSelect} className="sr-only" />
              </label>
              {sheetName && <span className="text-emerald-300 font-mono">{sheetName}</span>}
            </div>
            <p className="text-[11px] text-cream/60">
              Required headers: <code>Customer name</code>, <code>Email address</code>. Optional financial columns:{' '}
              <code>Expected Amount</code>, <code>Paid Amount</code>, <code>Pending Amount</code>, <code>Pickup</code>, <code>Phone</code>, <code>Booking ID</code>.
            </p>
            {sheetError && <div className="text-red-300 font-semibold">{sheetError}</div>}

            {parsedPreview && (
              <div className="rounded-xl border border-cream/15 bg-base p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-3">
                    <span className="text-emerald-300 font-bold"><CheckCircle2 size={12} className="inline mr-1" /> Valid: {parsedPreview.summary.validCount}</span>
                    <span className={parsedPreview.summary.invalidCount > 0 ? 'text-red-300 font-bold' : 'text-cream/60'}>
                      Invalid: {parsedPreview.summary.invalidCount}
                    </span>
                    <span className="text-cream/80">
                      Expected ₹{parsedPreview.summary.expectedTotalInr.toLocaleString('en-IN')} · Paid ₹{parsedPreview.summary.paidTotalInr.toLocaleString('en-IN')} · Pending ₹{parsedPreview.summary.pendingTotalInr.toLocaleString('en-IN')}
                    </span>
                  </div>
                  {parsedPreview.invalidRows.length > 0 && (
                    <button type="button" onClick={downloadErrorReport} className="px-2.5 py-1 rounded border border-red-400/35 text-red-200 inline-flex items-center gap-1">
                      <Download size={11} /> Download Errors (.xlsx)
                    </button>
                  )}
                </div>

                {parsedPreview.validRows.length > 0 && (
                  <div className="max-h-36 overflow-y-auto border-t border-cream/10 pt-2 space-y-1">
                    {parsedPreview.validRows.slice(0, 8).map((r) => (
                      <div key={`${r.rowNumber}-${r.email}`} className="flex justify-between text-[11px] text-cream/80">
                        <span>{r.participant_name} ({r.email}) · {r.pickup_location}</span>
                        <span className="font-mono">Bal ₹{r.pending_amount_inr}</span>
                      </div>
                    ))}
                    {parsedPreview.validRows.length > 8 && (
                      <div className="text-[10.5px] text-cream/55">+{parsedPreview.validRows.length - 8} more validated rows ready to save</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <textarea
            rows={2}
            placeholder="Operations briefing / notes for Trek Lead"
            value={planForm.notes}
            onChange={(e) => setPlanForm({ ...planForm, notes: e.target.value })}
            className="w-full p-2.5 rounded bg-base border border-cream/15"
          />

          {canUploadSheets && (
            <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-ember text-base font-bold disabled:opacity-60">
              {busy ? 'Saving…' : 'Save Trek Plan & Participant Sheet'}
            </button>
          )}
        </form>

        {/* Right: Existing Plans + Dispatch Email + Reports/Attendance Audit + Evidence */}
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-sm">Saved Trek Plans ({plans.length})</div>
              <div className="flex items-center gap-2">
                <label className="text-[11px] text-cream/65">Token TTL (h):</label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={tokenExpiryHours}
                  onChange={(e) => setTokenExpiryHours(Number(e.target.value || 168))}
                  className="w-16 h-8 px-2 rounded bg-base border border-cream/15"
                />
              </div>
            </div>

            {plans.length === 0 ? (
              <p className="text-cream/60">No uploaded Trek Plans yet.</p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {plans.map((p) => {
                  const leadObj = leads.find((l) => l.id === p.assigned_lead_id);
                  const active = p.id === selectedPlanId;
                  return (
                    <div
                      key={p.id}
                      className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2 ${
                        active ? 'border-ember bg-ember/10' : 'border-cream/10 bg-base'
                      }`}
                    >
                      <button type="button" onClick={() => setSelectedPlanId(p.id)} className="text-left flex-1 min-w-[200px]">
                        <div className="font-bold">{p.title} <span className="font-mono text-amber-200">({p.plan_code})</span></div>
                        <div className="text-cream/65 text-[11px]">
                          {p.location} · {p.departure_date} · {p.participant_count} participants · Lead: {leadObj?.lead_name || 'Unassigned'}
                        </div>
                      </button>
                      {canUploadSheets && (
                        <button
                          type="button"
                          disabled={busy || !p.assigned_lead_id}
                          onClick={() => sendPlanAssignmentEmail(p)}
                          className="px-3 py-1.5 rounded-lg bg-moss text-base font-bold text-[11px] inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <Send size={11} /> Send Assignment
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {activePlan && (
            <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-4">
              <div className="font-bold text-sm flex items-center gap-2">
                <ClipboardCheck size={15} className="text-emerald-300" /> Field Activity: {activePlan.title}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-base p-2.5 border border-cream/10">
                  <div className="text-cream/60 text-[10.5px]">Roster Rows</div>
                  <div className="font-bold text-base text-white">{planParticipants.length}</div>
                </div>
                <div className="rounded-lg bg-base p-2.5 border border-cream/10">
                  <div className="text-cream/60 text-[10.5px]">Latest Attendance</div>
                  <div className="font-bold text-base text-emerald-300">
                    {planAttendanceLogs[0] ? `${planAttendanceLogs[0].attendance_percentage}%` : 'Pending'}
                  </div>
                </div>
                <div className="rounded-lg bg-base p-2.5 border border-cream/10">
                  <div className="text-cream/60 text-[10.5px]">Field Ledger</div>
                  <div className="font-bold text-base text-amber-200">
                    {formatPaise(planCollections.reduce((s, c) => s + Number(c.amount_paise || 0), 0))}
                  </div>
                </div>
              </div>

              {planGuides.length > 0 && (
                <div>
                  <div className="font-semibold text-cream/80 mb-1">Assigned Guides</div>
                  <div className="flex flex-wrap gap-1.5">
                    {planGuides.map((g) => (
                      <span key={g.id} className="rounded-full border border-cream/15 bg-base px-2.5 py-1 text-[11px]">
                        {g.guide_name} ({g.role_label}) {g.phone ? `· ${g.phone}` : ''}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Completion Report Review */}
              {planReports.length > 0 ? (
                <div className="space-y-2 border-t border-cream/10 pt-3">
                  <div className="font-semibold text-cream/85">Trek Completion Report Review (v{planReports[0].current_version})</div>
                  {planReports.map((rep) => (
                    <div key={rep.id} className="rounded-xl border border-cream/15 bg-base p-3 space-y-2">
                      <div className="flex justify-between items-center">
                        <span className="uppercase font-bold text-amber-200">Status: {rep.review_status.replace('_', ' ')}</span>
                        <span className="text-[11px] text-cream/60">{planReportVersions.length} version(s)</span>
                      </div>
                      <p className="text-cream/90 leading-relaxed">{rep.summary}</p>
                      {canApproveReports && (
                        <div className="space-y-2 pt-2 border-t border-cream/10">
                          <input
                            placeholder="Review notes / correction instructions"
                            value={reportFeedbackMap[rep.id] ?? rep.admin_feedback ?? ''}
                            onChange={(e) => setReportFeedbackMap((m) => ({ ...m, [rep.id]: e.target.value }))}
                            className="w-full h-8 px-2.5 rounded bg-cream/[0.04] border border-cream/15"
                          />
                          <div className="flex gap-2">
                            <button type="button" onClick={() => reviewReport(rep.id, 'approved')} className="px-3 py-1 rounded bg-emerald-500 text-slate-950 font-bold">
                              Approve Report
                            </button>
                            <button type="button" onClick={() => reviewReport(rep.id, 'needs_corrections')} className="px-3 py-1 rounded bg-amber-400 text-slate-950 font-bold">
                              Request Corrections
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-cream/55">No Trek Lead completion report submitted for this plan yet.</p>
              )}

              {/* Evidence Photos Signed Previews */}
              {evidencePhotos.length > 0 && (
                <div className="border-t border-cream/10 pt-3 space-y-2">
                  <div className="font-semibold text-cream/85 flex items-center gap-1.5">
                    <ImageIcon size={13} /> Private Ops Evidence Photos ({evidencePhotos.length})
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {evidencePhotos.map((ph) => (
                      <a
                        key={ph.id}
                        href={signedUrls[ph.storage_path] || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-cream/15 bg-base p-1.5 block text-[10.5px] text-cream/75"
                      >
                        {signedUrls[ph.storage_path] ? (
                          <img src={signedUrls[ph.storage_path]} alt={ph.caption || ph.category} className="w-full h-16 object-cover rounded mb-1" />
                        ) : (
                          <div className="h-16 grid place-items-center bg-black/30 rounded mb-1">Signed URL</div>
                        )}
                        <div className="truncate font-semibold">{ph.category.replace('_', ' ')}</div>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Download,
  Send,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  FileSpreadsheet,
  Users,
  XCircle
} from 'lucide-react';
import { supabase } from '../../lib/supabase.js';
import { TREKS } from '../../data/trekCatalog.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, LiveBadge, toast } from '../editors/_shared.jsx';
import { triggerXlsxDownload } from '../../lib/xlsxExport.js';
import { buildSanitizedCsv, triggerCsvDownload } from '../../lib/spreadsheetImport.js';
import { generateCompletionCertificatePdf, triggerPdfDownload } from '../../lib/pdfDocument.js';
import {
  normalizeCertificateName,
  buildCertificateBatchCandidates,
  assertBatchCanDispatch,
  buildColabCertificateWorkbook
} from '../../lib/certificateBatch.js';

function newBatchCode(trekId) {
  const slug = String(trekId || 'TREK').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'TREK';
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `CERT-${slug}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${suffix}`;
}

export default function CertificateManagementView() {
  const { user, canAccess, canMutate: canMutateFn, requestStepUp } = useAdminControl();
  const canMutate = canMutateFn('bookings', 'approve') || canMutateFn('reviews', 'moderate');
  const [tab, setTab] = useState('management');
  const [treks, setTreks] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [reviewCertRows, setReviewCertRows] = useState([]);
  const [batches, setBatches] = useState([]);
  const [batchItems, setBatchItems] = useState([]);

  const [selectedTrekId, setSelectedTrekId] = useState('');
  const [departureDate, setDepartureDate] = useState('');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [stagedRows, setStagedRows] = useState([]);
  const [nameEdits, setNameEdits] = useState({});
  const [approvalNotes, setApprovalNotes] = useState('');
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [migrationMissing, setMigrationMissing] = useState(false);
  const [busy, setBusy] = useState(false);

  const trekOptions = useMemo(() => {
    const map = new Map();
    for (const t of TREKS) map.set(t.id, t.name);
    for (const d of treks || []) map.set(d.id, d.name || d.id);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [treks]);

  const loadAll = useCallback(async () => {
    const [tRes, bRes, cRes, batRes, revRes] = await Promise.all([
      supabase.from('treks').select('id, name').order('name'),
      supabase.from('bookings').select('id, booking_code, booking_ref, trek_id, trek_name, trek_date, full_name, customer_email, party_size, status').eq('status', 'completed').order('trek_date', { ascending: false }).limit(300),
      supabase.from('trek_certificates').select('*').order('issued_at', { ascending: false }).limit(400),
      supabase.from('certificate_batches').select('*').order('created_at', { ascending: false }).limit(40),
      supabase.rpc('admin_export_certificate_reviews', { p_trek_id: null }).then((r) => r, () => ({ data: [] }))
    ]);

    if (batRes.error && String(batRes.error.message || '').includes('does not exist')) {
      setMigrationMissing(true);
    } else {
      setMigrationMissing(false);
    }

    setTreks(tRes.data || []);
    setBookings(bRes.data || []);
    setCertificates(cRes.data || []);
    const batchList = batRes.data || [];
    setBatches(batchList);
    setReviewCertRows(Array.isArray(revRes.data) ? revRes.data : []);

    const activeId = selectedBatchId || batchList[0]?.id || '';
    if (activeId && !selectedBatchId) setSelectedBatchId(activeId);
    if (activeId && !batRes.error) {
      const itRes = await supabase
        .from('certificate_batch_items')
        .select('*')
        .eq('batch_id', activeId)
        .order('created_at', { ascending: true });
      setBatchItems(itRes.data || []);
    } else {
      setBatchItems([]);
    }
  }, [selectedBatchId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!canAccess('reviews') && !canAccess('bookings')) {
    return (
      <EditorShell title="Certificate Batch Management" subtitle="Restricted module.">
        <p className="text-xs text-red-300">Bookings or Reviews permission required.</p>
      </EditorShell>
    );
  }

  const activeBatch = batches.find((b) => b.id === selectedBatchId) || null;
  const activeTrekName = trekOptions.find((t) => t.id === selectedTrekId)?.name || 'All Completed Treks';

  function handleStageCandidates() {
    const candidates = buildCertificateBatchCandidates({
      trekId: selectedTrekId,
      trekName: activeTrekName,
      departureDate,
      bookings,
      existingCertificates: certificates,
      reviewRequests: reviewCertRows
    });
    setStagedRows(candidates);
    toast(`Staged ${candidates.length} candidate(s) (${candidates.filter((c) => c.eligibility_status === 'eligible').length} ready).`);
  }

  async function saveCertificateBatch() {
    if (!canMutate) return toast('Unlock Control Room mutations first.', 'error');
    const sourceRows = stagedRows.length ? stagedRows : buildCertificateBatchCandidates({
      trekId: selectedTrekId,
      trekName: activeTrekName,
      departureDate,
      bookings,
      existingCertificates: certificates,
      reviewRequests: reviewCertRows
    });
    if (sourceRows.length === 0) {
      return toast('No completed-trek certificate candidates matched your filter.', 'error');
    }

    setBusy(true);
    try {
      const code = newBatchCode(selectedTrekId || sourceRows[0]?.trek_id);
      const { data: batchRow, error: batErr } = await supabase
        .from('certificate_batches')
        .insert({
          batch_code: code,
          trek_id: selectedTrekId || null,
          trek_name: activeTrekName,
          departure_date: departureDate || null,
          source_type: 'combined',
          status: 'ready_for_approval',
          candidate_count: sourceRows.length,
          created_by: user?.id || null
        })
        .select('*')
        .single();
      if (batErr) throw batErr;

      const itemsPayload = sourceRows.map((c) => ({
        batch_id: batchRow.id,
        certificate_id: c.certificate_id,
        booking_id: c.booking_id,
        review_id: c.review_id,
        trek_id: c.trek_id,
        trek_name: c.trek_name,
        trek_date: c.trek_date,
        participant_key: c.participant_key,
        participant_name: (nameEdits[c.idempotency_key] || c.participant_name).trim(),
        recipient_email: c.recipient_email,
        certificate_ref: c.certificate_ref,
        eligibility_status: nameEdits[c.idempotency_key] ? 'name_corrected' : c.eligibility_status,
        approval_selected: c.approval_selected,
        email_status: 'pending_approval',
        idempotency_key: `${code}:${c.idempotency_key}`
      }));

      const { error: itemErr } = await supabase.from('certificate_batch_items').insert(itemsPayload);
      if (itemErr) throw itemErr;

      setSelectedBatchId(batchRow.id);
      setStagedRows([]);
      toast(`Saved Certificate Batch ${code} (${sourceRows.length} items) — awaiting Admin approval.`);
      await loadAll();
    } catch (err) {
      toast(err?.message || 'Failed to save certificate batch.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function toggleItemApproval(item) {
    if (!canMutate || activeBatch?.status === 'dispatched') return;
    const { error } = await supabase
      .from('certificate_batch_items')
      .update({ approval_selected: !item.approval_selected, updated_at: new Date().toISOString() })
      .eq('id', item.id);
    if (error) return toast(error.message || 'Could not update participant selection.', 'error');
    await loadAll();
  }

  async function saveCorrectedName(item) {
    if (!canMutate) return;
    const raw = nameEdits[item.id] ?? item.participant_name;
    const check = normalizeCertificateName(raw);
    if (!check.ok) return toast(check.error, 'error');
    const { error } = await supabase
      .from('certificate_batch_items')
      .update({
        participant_name: check.value,
        eligibility_status: 'name_corrected',
        updated_at: new Date().toISOString()
      })
      .eq('id', item.id);
    if (error) return toast(error.message, 'error');
    toast(`Updated certificate spelling to "${check.value}"`);
    await loadAll();
  }

  async function issueSingleForBatchItem(item) {
    if (!canMutate || !item.booking_id) {
      return toast('Verified Booking ID required for Step 92 per-participant issuance.', 'error');
    }
    setBusy(true);
    try {
      await requestStepUp('issue_completion_certificate');
      const { data, error } = await supabase.rpc('admin_issue_trek_certificate', {
        p_booking_id: item.booking_id,
        p_batch_code: activeBatch?.batch_code || null,
        p_participant_name: item.participant_name,
        p_traveller_id: null
      });
      if (error) throw error;
      if (data?.certificate_ref) {
        const { error: linkErr } = await supabase
          .from('certificate_batch_items')
          .update({
            certificate_id: data.certificate_id || null,
            certificate_ref: data.certificate_ref,
            updated_at: new Date().toISOString()
          })
          .eq('id', item.id);
        if (linkErr) {
          toast(`Issued ${data.certificate_ref}, but failed to link it to the batch item: ${linkErr.message}`, 'error');
          await loadAll();
          return;
        }
      }
      toast(data?.already_issued ? `Reused existing ${data.certificate_ref}` : `Issued ${data?.certificate_ref}`);
      await loadAll();
    } catch (err) {
      toast(err?.message || 'Certificate issuance failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function approveActiveBatch() {
    if (!canMutate || !activeBatch) return;
    setBusy(true);
    try {
      await requestStepUp('approve_certificate_batch');
      const { data, error } = await supabase.rpc('admin_approve_certificate_batch', {
        p_batch_id: activeBatch.id,
        p_notes: approvalNotes.trim() || null
      });
      if (error || !data?.ok) throw new Error(error?.message || data?.error || 'Batch approval failed.');
      toast(`Batch approved! ${data.queued_count} item(s) unlocked for email delivery.`);
      await loadAll();
    } catch (err) {
      toast(err?.message || 'Could not approve batch.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function dispatchBatchEmails() {
    const check = assertBatchCanDispatch({ batch: activeBatch, items: batchItems });
    if (!check.ok) return toast(check.error, 'error');
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
        body: { action: 'ops_send_certificate_batch_emails', batch_id: activeBatch.id }
      });
      if (error || !data?.ok) throw new Error(data?.error || error?.message || 'Dispatch failed.');
      toast(`Dispatched: ${data.sent || 0} sent, ${data.pendingConfig || 0} awaiting SMTP config, ${data.failedCount || 0} failed.`);
      await loadAll();
    } catch (err) {
      toast(err?.message || 'Email dispatch failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function revokeCertificate(e) {
    e.preventDefault();
    if (!revokeTarget || revokeReason.trim().length < 5) {
      return toast('Enter a clear revocation reason (min 5 chars).', 'error');
    }
    setBusy(true);
    try {
      await requestStepUp('revoke_completion_certificate');
      const { error } = await supabase.rpc('admin_revoke_trek_certificate', {
        p_certificate_id: revokeTarget.id,
        p_reason: revokeReason.trim()
      });
      if (error) throw error;
      setRevokeTarget(null);
      setRevokeReason('');
      toast('Certificate revoked and audited.');
      await loadAll();
    } catch (err) {
      toast(err?.message || 'Revocation failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  function exportColabSheet(format) {
    const rowsToExport = batchItems.length ? batchItems : stagedRows.length ? stagedRows : certificates.map((c) => ({
      certificate_ref: c.certificate_ref,
      participant_name: c.participant_name,
      recipient_email: '',
      trek_id: c.trek_id,
      trek_name: c.trek_name,
      trek_date: c.trek_date,
      eligibility_status: c.status,
      approval_selected: c.status === 'issued',
      email_status: c.status
    }));
    const wb = buildColabCertificateWorkbook({ batch: activeBatch || { batch_code: 'ALL-ISSUED', trek_name: activeTrekName }, items: rowsToExport });
    if (format === 'csv') {
      triggerCsvDownload(buildSanitizedCsv(wb.headers, wb.rows), `colab-certificates-${Date.now()}.csv`);
    } else {
      triggerXlsxDownload(wb, `colab-certificates-${Date.now()}.xlsx`);
    }
  }

  return (
    <EditorShell
      title="Certificate Automation & Batch Approval Centre"
      subtitle="Stage completed-trek & review-verified participants, prevent duplicate issuance, approve batches before bulk emailing & export Colab-ready sheets."
      action={
        <div className="flex items-center gap-2">
          <LiveBadge />
          <button type="button" onClick={loadAll} className="px-3 py-1 rounded-full border border-cream/15 text-xs inline-flex items-center gap-1">
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      }
    >
      <div className="space-y-6 text-xs">
        {migrationMissing && (
          <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-amber-100 flex items-start gap-2.5">
            <AlertTriangle size={16} className="text-amber-300 shrink-0 mt-0.5" />
            <div>
              <strong>Pending Staging SQL Step 101:</strong> Run <code>101_CERTIFICATE_BATCH_WORKFLOW.sql</code> manually on Staging after Step <code>92</code> &amp; <code>96</code> to persist batch approvals and email tracking.
            </div>
          </div>
        )}

        {/* Sub-navigation tabs */}
        <div className="flex flex-wrap gap-1.5">
          {[
            ['management', '1. Certificate Management', ShieldCheck],
            ['verification', '2. Participant Verification', Users],
            ['exports', '3. Certificate Exports (Colab)', FileSpreadsheet],
            ['issued', `4. Issued Certificates (${certificates.length})`, Award]
          ].map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 rounded-lg border inline-flex items-center gap-1.5 ${
                tab === k ? 'bg-ember border-ember text-base font-bold' : 'border-cream/15 bg-base'
              }`}
            >
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>

        {/* TAB 1: Batch Staging, Explicit Approval Gate & Dispatch */}
        {tab === 'management' && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-4">
              <div className="font-bold text-sm">Stage Candidate Batch (Completed Bookings + Approved Review Requests)</div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <select value={selectedTrekId} onChange={(e) => setSelectedTrekId(e.target.value)} className="h-9 px-2.5 rounded-lg bg-base border border-cream/15">
                  <option value="">All Completed Treks</option>
                  {trekOptions.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <input type="date" value={departureDate} onChange={(e) => setDepartureDate(e.target.value)} className="h-9 px-2.5 rounded-lg bg-base border border-cream/15" />
                <button type="button" onClick={handleStageCandidates} className="h-9 px-3 rounded-lg bg-cream/10 border border-cream/20 font-semibold">
                  Load Eligible Candidates
                </button>
                {canMutate && (
                  <button type="button" disabled={busy} onClick={saveCertificateBatch} className="h-9 px-3 rounded-lg bg-ember text-base font-bold disabled:opacity-50">
                    Save Staging Batch
                  </button>
                )}
              </div>

              {stagedRows.length > 0 && (
                <div className="rounded-xl border border-cream/10 bg-base p-3 space-y-1.5 max-h-48 overflow-y-auto">
                  <div className="font-semibold text-emerald-300">Staged Preview ({stagedRows.length} unique candidate(s))</div>
                  {stagedRows.map((c) => (
                    <div key={c.idempotency_key} className="flex flex-wrap justify-between gap-2 border-b border-cream/10 py-1 text-[11px]">
                      <span><strong>{c.participant_name}</strong> ({c.recipient_email || 'No email'}) · {c.trek_name}</span>
                      <span className="font-mono text-amber-200">{c.eligibility_status} {c.certificate_ref ? `(${c.certificate_ref})` : ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-3">
                <div className="font-bold text-sm">Saved Certificate Batches ({batches.length})</div>
                {batches.length === 0 ? (
                  <p className="text-cream/60">No certificate batches saved yet.</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {batches.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedBatchId(b.id)}
                        className={`w-full text-left rounded-xl border p-3 ${selectedBatchId === b.id ? 'border-ember bg-ember/15' : 'border-cream/10 bg-base'}`}
                      >
                        <div className="flex justify-between font-bold">
                          <span className="font-mono">{b.batch_code}</span>
                          <span className="uppercase text-amber-200 text-[10.5px]">{b.status.replace(/_/g, ' ')}</span>
                        </div>
                        <div className="text-cream/65 text-[11px]">{b.trek_name} · {b.candidate_count} candidates</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-3">
                {!activeBatch ? (
                  <p className="text-cream/60">Select a batch to verify names, approve &amp; dispatch emails.</p>
                ) : (
                  <>
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div>
                        <div className="font-bold text-sm">{activeBatch.batch_code}</div>
                        <div className="text-cream/60">Status: <strong className="uppercase text-emerald-300">{activeBatch.status.replace(/_/g, ' ')}</strong></div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {canMutate && activeBatch.status !== 'approved' && activeBatch.status !== 'dispatched' && (
                          <button type="button" disabled={busy} onClick={approveActiveBatch} className="px-3 py-1.5 rounded-lg bg-moss text-base font-bold inline-flex items-center gap-1">
                            <CheckCircle2 size={13} /> Approve Batch (Step-Up)
                          </button>
                        )}
                        {canMutate && (
                          <button
                            type="button"
                            disabled={busy || activeBatch.status !== 'approved'}
                            onClick={dispatchBatchEmails}
                            className="px-3 py-1.5 rounded-lg bg-ember text-base font-bold inline-flex items-center gap-1 disabled:opacity-45"
                          >
                            <Send size={13} /> Bulk Send Approved Emails
                          </button>
                        )}
                      </div>
                    </div>

                    <input
                      placeholder="Optional approval note logged to audit trail"
                      value={approvalNotes}
                      onChange={(e) => setApprovalNotes(e.target.value)}
                      className="w-full h-8 px-2.5 rounded bg-base border border-cream/15"
                    />

                    <div className="space-y-1.5 max-h-56 overflow-y-auto">
                      {batchItems.map((it) => (
                        <div key={it.id} className="rounded-lg bg-base border border-cream/10 p-2.5 flex flex-wrap items-center justify-between gap-2">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" checked={it.approval_selected} onChange={() => toggleItemApproval(it)} />
                            <span>
                              <strong>{it.participant_name}</strong> ({it.recipient_email || 'No email'}) · <span className="font-mono text-amber-200">{it.certificate_ref || 'Pending Ref'}</span>
                            </span>
                          </label>
                          <span className="text-[11px] font-semibold text-cream/70">{it.email_status.replace(/_/g, ' ')}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Participant Spelling Verification & Step 92 Issuance */}
        {tab === 'verification' && (
          <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-3">
            <div className="font-bold text-sm">Participant Certificate Name Spelling Verification &amp; Single Issuance</div>
            {batchItems.length === 0 ? (
              <p className="text-cream/60">Create or select a batch in Tab 1 to verify participant certificate spellings.</p>
            ) : (
              <div className="space-y-2">
                {batchItems.map((it) => (
                  <div key={it.id} className="rounded-xl bg-base border border-cream/10 p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex-1 min-w-[240px] flex items-center gap-2">
                      <input
                        value={nameEdits[it.id] ?? it.participant_name}
                        onChange={(e) => setNameEdits((m) => ({ ...m, [it.id]: e.target.value }))}
                        className="h-8 px-2.5 rounded bg-cream/[0.04] border border-cream/20 flex-1"
                      />
                      {canMutate && (
                        <button type="button" onClick={() => saveCorrectedName(it)} className="px-2.5 py-1 rounded border border-cream/25">
                          Save Name
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-amber-200">{it.certificate_ref || it.eligibility_status}</span>
                      {canMutate && !it.certificate_ref && it.booking_id && (
                        <button type="button" disabled={busy} onClick={() => issueSingleForBatchItem(it)} className="px-2.5 py-1 rounded bg-moss text-base font-bold">
                          Issue Ref
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Colab Ready Exports */}
        {tab === 'exports' && (
          <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-4">
            <div className="font-bold text-sm">Colab Automation &amp; Certificate Registry Exports</div>
            <p className="text-cream/70">
              Exports formula-injection-sanitized spreadsheets including verified certificate refs, participant display names, email addresses, trek details, and public verification URLs.
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="button" onClick={() => exportColabSheet('xlsx')} className="px-4 py-2 rounded-lg bg-ember text-base font-bold inline-flex items-center gap-2">
                <Download size={14} /> Download Colab Automation (.XLSX)
              </button>
              <button type="button" onClick={() => exportColabSheet('csv')} className="px-4 py-2 rounded-lg border border-cream/25 inline-flex items-center gap-2">
                <Download size={14} /> Download Sanitized (.CSV)
              </button>
            </div>
          </div>
        )}

        {/* TAB 4: Issued Certificates Registry */}
        {tab === 'issued' && (
          <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-3">
            <div className="font-bold text-sm">Issued Completion Certificates ({certificates.length})</div>
            {revokeTarget && (
              <form onSubmit={revokeCertificate} className="rounded-xl border border-red-400/35 bg-red-500/10 p-4 space-y-2">
                <div className="font-bold text-red-200">Revoke Certificate {revokeTarget.certificate_ref} ({revokeTarget.participant_name})</div>
                <input required placeholder="Mandatory revocation reason (min 5 chars)" value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} className="w-full h-9 px-2.5 rounded bg-base border border-red-400/30" />
                <div className="flex gap-2">
                  <button type="submit" disabled={busy} className="px-3 py-1 rounded bg-red-500 text-white font-bold">Confirm Revoke</button>
                  <button type="button" onClick={() => setRevokeTarget(null)} className="px-3 py-1 rounded border border-cream/20">Cancel</button>
                </div>
              </form>
            )}
            <div className="space-y-1.5 max-h-96 overflow-y-auto">
              {certificates.map((c) => (
                <div key={c.id} className="rounded-lg bg-base border border-cream/10 p-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold">{c.participant_name} · <span className="font-mono text-amber-200">{c.certificate_ref}</span></div>
                    <div className="text-cream/60 text-[11px]">{c.trek_name} · {c.trek_date || ''} · Status: <strong>{c.status}</strong></div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => triggerPdfDownload(generateCompletionCertificatePdf({
                        certificateRef: c.certificate_ref,
                        participantName: c.participant_name,
                        trekName: c.trek_name,
                        batchCode: c.batch_code,
                        trekDate: c.trek_date,
                        issuedAt: c.issued_at
                      }))}
                      className="px-2.5 py-1 rounded border border-cream/20 inline-flex items-center gap-1"
                    >
                      <Download size={12} /> PDF
                    </button>
                    {canMutate && c.status === 'issued' && (
                      <button type="button" onClick={() => { setRevokeTarget(c); setRevokeReason(''); }} className="px-2.5 py-1 rounded border border-red-400/35 text-red-200 inline-flex items-center gap-1">
                        <XCircle size={12} /> Revoke
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </EditorShell>
  );
}

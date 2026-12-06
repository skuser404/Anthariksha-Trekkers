import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Download, RefreshCw } from 'lucide-react';
import { supabase } from '../../lib/supabase.js';
import { formatPaise } from '../../lib/pricing.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, LiveBadge, toast } from '../editors/_shared.jsx';
import { buildSanitizedCsv, triggerCsvDownload } from '../../lib/spreadsheetImport.js';
import { generateBookingPdfDocument, generateOperationsSummaryPdf, triggerPdfDownload } from '../../lib/pdfDocument.js';
import { fetchBusinessBillingConfig, uploadPrivateBookingPdf } from '../../lib/bookingService.js';

export default function CollectionMonitoringView() {
  const { user, canAccess, canMutate } = useAdminControl();
  const [reports, setReports] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [leads, setLeads] = useState([]);
  const [departures, setDepartures] = useState([]);
  const [pickups, setPickups] = useState([]);
  const [buses, setBuses] = useState([]);
  const [paxAssigns, setPaxAssigns] = useState([]);
  const [business, setBusiness] = useState(null);

  const [filterLeadId, setFilterLeadId] = useState('');
  const [filterDepId, setFilterDepId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [reviewNotes, setReviewNotes] = useState({});
  const [busyId, setBusyId] = useState(null);

  const loadAll = useCallback(async () => {
    const [rRes, bkRes, lRes, depRes, pkRes, busRes, paRes, biz] = await Promise.all([
      supabase.from('collection_reports').select('*').order('created_at', { ascending: false }).limit(300),
      supabase.from('bookings').select('id, booking_code, booking_ref, user_id, trek_id, trek_name, trek_date, return_date, full_name, customer_email, phone, party_size, status, payment_status, total_amount_paise, total_paid_paise, outstanding_paise').limit(500),
      supabase.from('trek_lead_profiles').select('*'),
      supabase.from('trek_departures').select('*').order('departure_date', { ascending: false }),
      supabase.from('departure_pickup_points').select('*'),
      supabase.from('bus_assignments').select('*'),
      supabase.from('departure_passenger_assignments').select('*'),
      fetchBusinessBillingConfig(),
    ]);
    setReports(rRes.data || []);
    setBookings(bkRes.data || []);
    setLeads(lRes.data || []);
    setDepartures(depRes.data || []);
    setPickups(pkRes.data || []);
    setBuses(busRes.data || []);
    setPaxAssigns(paRes.data || []);
    setBusiness(biz);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (filterLeadId && r.lead_id !== filterLeadId) return false;
      if (filterDepId && r.departure_id !== filterDepId) return false;
      if (filterStatus && r.verification_status !== filterStatus) return false;
      return true;
    });
  }, [reports, filterLeadId, filterDepId, filterStatus]);

  if (!canAccess('bookings') && !canAccess('finance')) {
    return (
      <EditorShell title="Collection Monitoring & Reports" subtitle="Restricted module.">
        <p className="text-xs text-red-300">Finance or bookings permission required.</p>
      </EditorShell>
    );
  }

  const awaitingCount = reports.filter((r) => r.verification_status === 'awaiting_verification' || r.verification_status === 'submitted').length;
  const cashVerifiedPaise = reports.filter((r) => r.verification_status === 'verified' && r.collection_method === 'cash').reduce((s, r) => s + Number(r.amount_paise || 0), 0);
  const upiVerifiedPaise = reports.filter((r) => r.verification_status === 'verified' && r.collection_method === 'upi').reduce((s, r) => s + Number(r.amount_paise || 0), 0);
  const rejectedCount = reports.filter((r) => r.verification_status === 'rejected' || r.verification_status === 'correction_required').length;
  const totalOutstandingPaise = bookings.filter((b) => b.status !== 'cancelled').reduce((s, b) => s + Number(b.outstanding_paise || 0), 0);

  function exportReconciliationPdf() {
    const pdf = generateOperationsSummaryPdf({
      title: 'Collection Reconciliation & Ledger Report',
      subtitle: `Filtered Reports: ${filteredReports.length}`,
      summaryLines: [
        `Awaiting Verification: ${awaitingCount} | Rejected/Correction: ${rejectedCount}`,
        `Cash Verified: ${formatPaise(cashVerifiedPaise)} | UPI Verified: ${formatPaise(upiVerifiedPaise)}`,
        `Total Outstanding Balance: ${formatPaise(totalOutstandingPaise)}`,
      ],
      columns: ['Booking ID', 'Customer', 'Lead', 'Method', 'Amount', 'Status'],
      rows: filteredReports.map((r) => {
        const bk = bookings.find((b) => b.id === r.booking_id);
        const ld = leads.find((l) => l.id === r.lead_id);
        return [
          bk?.booking_code || bk?.booking_ref || String(r.booking_id).slice(0, 8),
          bk?.full_name || '',
          ld?.lead_name || '',
          String(r.collection_method).toUpperCase(),
          formatPaise(r.amount_paise),
          r.verification_status,
        ];
      }),
    });
    triggerPdfDownload(pdf);
  }

  function exportRosterPdf() {
    const pdf = generateOperationsSummaryPdf({
      title: 'Departure, Pickup & Bus Allocation Roster',
      subtitle: `Assigned Passengers: ${paxAssigns.length}`,
      columns: ['Booking ID', 'Customer', 'Pax', 'Pickup Point', 'Bus', 'Status'],
      rows: paxAssigns.map((pa) => {
        const bk = bookings.find((b) => b.id === pa.booking_id);
        const pk = pickups.find((p) => p.id === pa.pickup_point_id);
        const bus = buses.find((b) => b.id === pa.bus_id);
        return [
          bk?.booking_code || bk?.booking_ref || String(pa.booking_id).slice(0, 8),
          bk?.full_name || '',
          bk?.party_size || 1,
          pk?.location_name || 'Unassigned',
          bus?.bus_name || 'Unassigned',
          pa.pickup_status,
        ];
      }),
    });
    triggerPdfDownload(pdf);
  }

  async function processReport(reportRow, decision) {
    if (!canMutate) return;
    setBusyId(reportRow.id);
    try {
      const notes = reviewNotes[reportRow.id] || '';
      const { data, error } = await supabase.rpc('admin_verify_collection_report', {
        p_report_id: reportRow.id,
        p_decision: decision,
        p_notes: notes || null,
      });
      if (error) throw new Error(error.message);
      if (!data?.ok) throw new Error(data?.error || 'Could not process collection verification.');

      // If verified -> generate PDF receipt + dispatch verified customer email updating My Bookings
      if (decision === 'verified' && data.payment_result) {
        const bk = bookings.find((b) => b.id === reportRow.booking_id);
        const pr = data.payment_result;
        if (bk && pr.invoice_id) {
          const pdf = generateBookingPdfDocument({
            documentKind: pr.document_kind || 'advance_receipt',
            bookingCode: bk.booking_code || bk.booking_ref,
            invoiceNumber: pr.invoice_number,
            customerName: bk.full_name,
            customerEmail: bk.customer_email,
            contactPhone: bk.phone,
            trekName: bk.trek_name || bk.trek_id,
            departureDate: bk.trek_date,
            returnDate: bk.return_date,
            travellerCount: bk.party_size || 1,
            totalAmountPaise: bk.total_amount_paise || 0,
            totalPaidPaise: pr.total_paid_paise || 0,
            paymentStatus: pr.payment_status,
            payments: [
              {
                payment_date: String(reportRow.collected_at).slice(0, 10),
                payment_stage: pr.payment_status === 'fully_paid' ? 'final' : 'installment',
                payment_method: reportRow.collection_method,
                payment_reference: reportRow.upi_reference || reportRow.cash_receipt_ref || reportRow.id.slice(0, 8),
                verification_status: 'verified',
                amount_paise: reportRow.amount_paise,
              },
            ],
            business,
          });
          const storagePath = `${bk.user_id || 'manual-customers'}/${bk.id}/${pr.invoice_number}.pdf`;
          const up = await uploadPrivateBookingPdf({ storagePath, pdfBytes: pdf.bytes });
          if (up.ok) {
            await supabase.from('booking_documents').insert({
              booking_id: bk.id,
              invoice_id: pr.invoice_id,
              user_id: bk.user_id || null,
              document_kind: pr.document_kind,
              storage_bucket: 'booking-documents',
              storage_path: storagePath,
              mime_type: 'application/pdf',
              file_size_bytes: pdf.bytes.byteLength,
              generated_by: user?.id || null,
            });
          }
          await supabase.functions.invoke('admin-secure-ops', {
            body: {
              action: 'send_booking_email',
              booking_id: bk.id,
              invoice_id: pr.invoice_id,
              payment_id: pr.payment_id,
              template_key: pr.payment_status === 'fully_paid' ? 'payment_final_receipt' : 'payment_advance_receipt',
              idempotency_key: `verified_col:${reportRow.id}`,
              attachment: pdf.base64 ? { filename: pdf.fileName, contentBase64: pdf.base64 } : undefined,
            },
          }).catch(() => {});
        }
      }

      toast(`Collection ${decision} & ledger updated safely`);
      await loadAll();
    } catch (err) {
      toast(err?.message || 'Verification failed', 'error');
    } finally {
      setBusyId(null);
    }
  }

  function exportReconciliationCsv() {
    const headers = ['Report ID', 'Booking ID', 'Customer', 'Trek Lead', 'Method', 'Amount (INR)', 'Ref', 'Status', 'Collected At'];
    const rows = filteredReports.map((r) => {
      const bk = bookings.find((b) => b.id === r.booking_id);
      const ld = leads.find((l) => l.id === r.lead_id);
      return [
        r.id,
        bk?.booking_code || bk?.booking_ref || r.booking_id,
        bk?.full_name || '',
        ld?.lead_name || r.lead_id,
        r.collection_method,
        (Number(r.amount_paise || 0) / 100).toFixed(2),
        r.upi_reference || r.cash_receipt_ref || '',
        r.verification_status,
        String(r.collected_at || '').slice(0, 19),
      ];
    });
    triggerCsvDownload(buildSanitizedCsv(headers, rows), `collection-reconciliation-${new Date().toISOString().slice(0, 10)}.csv`);
  }

  function exportRosterCsv() {
    const headers = ['Departure ID', 'Booking ID', 'Customer', 'Pax', 'Pickup', 'Bus', 'Pickup Status', 'Payment Status', 'Outstanding (INR)'];
    const rows = paxAssigns.map((pa) => {
      const bk = bookings.find((b) => b.id === pa.booking_id);
      const pk = pickups.find((p) => p.id === pa.pickup_point_id);
      const bus = buses.find((b) => b.id === pa.bus_id);
      return [
        pa.departure_id,
        bk?.booking_code || bk?.booking_ref || pa.booking_id,
        bk?.full_name || '',
        bk?.party_size || 1,
        pk?.location_name || 'Unassigned',
        bus?.bus_name || 'Unassigned',
        pa.pickup_status,
        bk?.payment_status || '',
        (Number(bk?.outstanding_paise || 0) / 100).toFixed(2),
      ];
    });
    triggerCsvDownload(buildSanitizedCsv(headers, rows), `departure-bus-pickup-roster-${new Date().toISOString().slice(0, 10)}.csv`);
  }

  function exportReconciliationPdf() {
    const pdf = generateOperationsSummaryPdf({
      title: 'Collection Reconciliation & Ledger Report',
      subtitle: `Filtered Reports: ${filteredReports.length}`,
      summaryLines: [
        `Awaiting Verification: ${awaitingCount} | Rejected/Correction: ${rejectedCount}`,
        `Cash Verified: ${formatPaise(cashVerifiedPaise)} | UPI Verified: ${formatPaise(upiVerifiedPaise)}`,
        `Total Outstanding Balance: ${formatPaise(totalOutstandingPaise)}`,
      ],
      columns: ['Booking ID', 'Customer', 'Lead', 'Method', 'Amount', 'Status'],
      rows: filteredReports.map((r) => {
        const bk = bookings.find((b) => b.id === r.booking_id);
        const ld = leads.find((l) => l.id === r.lead_id);
        return [
          bk?.booking_code || bk?.booking_ref || String(r.booking_id).slice(0, 8),
          bk?.full_name || '',
          ld?.lead_name || '',
          String(r.collection_method).toUpperCase(),
          formatPaise(r.amount_paise),
          r.verification_status,
        ];
      }),
    });
    triggerPdfDownload(pdf);
  }

  function exportRosterPdf() {
    const pdf = generateOperationsSummaryPdf({
      title: 'Departure, Pickup & Bus Allocation Roster',
      subtitle: `Assigned Passengers: ${paxAssigns.length}`,
      columns: ['Booking ID', 'Customer', 'Pax', 'Pickup Point', 'Bus', 'Status'],
      rows: paxAssigns.map((pa) => {
        const bk = bookings.find((b) => b.id === pa.booking_id);
        const pk = pickups.find((p) => p.id === pa.pickup_point_id);
        const bus = buses.find((b) => b.id === pa.bus_id);
        return [
          bk?.booking_code || bk?.booking_ref || String(pa.booking_id).slice(0, 8),
          bk?.full_name || '',
          bk?.party_size || 1,
          pk?.location_name || 'Unassigned',
          bus?.bus_name || 'Unassigned',
          pa.pickup_status,
        ];
      }),
    });
    triggerPdfDownload(pdf);
  }

  return (
    <EditorShell
      title="Admin Collection Monitoring & Operations Reports"
      subtitle="Verify Trek Lead Cash/UPI collection reports before updating authoritative balances, and export sanitized reconciliation & roster reports."
      actions={
        <div className="flex items-center gap-2">
          <LiveBadge />
          <button type="button" onClick={loadAll} className="px-3 py-1 rounded-full border border-cream/15 text-xs inline-flex items-center gap-1">
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      }
    >
      <div className="space-y-6 text-xs">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Stat label="Awaiting Verification" value={awaitingCount} tone="text-amber-300" />
          <Stat label="Cash Collected & Verified" value={formatPaise(cashVerifiedPaise)} tone="text-moss" />
          <Stat label="UPI Collected & Verified" value={formatPaise(upiVerifiedPaise)} tone="text-moss" />
          <Stat label="Rejected / Corrections" value={rejectedCount} tone="text-red-300" />
          <Stat label="Total Outstanding" value={formatPaise(totalOutstandingPaise)} tone="text-ember" />
        </div>

        {/* Filters & Export */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cream/15 bg-cream/[0.03] p-4">
          <div className="flex flex-wrap gap-2">
            <select value={filterLeadId} onChange={(e) => setFilterLeadId(e.target.value)} className="h-9 px-2.5 rounded bg-base border border-cream/15">
              <option value="">All Trek Leads</option>
              {leads.map((l) => <option key={l.id} value={l.id}>{l.lead_name}</option>)}
            </select>
            <select value={filterDepId} onChange={(e) => setFilterDepId(e.target.value)} className="h-9 px-2.5 rounded bg-base border border-cream/15">
              <option value="">All Departures</option>
              {departures.map((d) => <option key={d.id} value={d.id}>{d.trek_id} ({d.departure_date})</option>)}
            </select>
            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="h-9 px-2.5 rounded bg-base border border-cream/15">
              <option value="">All States</option>
              <option value="awaiting_verification">Awaiting Verification</option>
              <option value="verified">Verified</option>
              <option value="correction_required">Correction Required</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={exportReconciliationCsv} className="px-3 py-1.5 rounded-lg bg-ember text-base font-bold inline-flex items-center gap-1.5">
              <Download size={13} /> Reconciliation CSV
            </button>
            <button type="button" onClick={exportReconciliationPdf} className="px-3 py-1.5 rounded-lg border border-ember/50 text-ember font-semibold inline-flex items-center gap-1.5">
              <Download size={13} /> Reconciliation PDF
            </button>
            <button type="button" onClick={exportRosterCsv} className="px-3 py-1.5 rounded-lg border border-cream/25 hover:border-ember font-semibold inline-flex items-center gap-1.5">
              <Download size={13} /> Roster CSV
            </button>
            <button type="button" onClick={exportRosterPdf} className="px-3 py-1.5 rounded-lg border border-cream/25 hover:border-ember font-semibold inline-flex items-center gap-1.5">
              <Download size={13} /> Roster PDF
            </button>
          </div>
        </div>

        {/* Collection Verification Queue */}
        <div className="rounded-2xl border border-cream/15 bg-cream/[0.02] p-5 space-y-3">
          <h3 className="text-sm font-bold">Lead Collection Reports Review</h3>
          {filteredReports.length === 0 ? (
            <p className="text-cream/60">No collection reports matching filters.</p>
          ) : (
            <div className="space-y-3">
              {filteredReports.map((r) => {
                const bk = bookings.find((b) => b.id === r.booking_id);
                const ld = leads.find((l) => l.id === r.lead_id);
                const pending = r.verification_status === 'awaiting_verification' || r.verification_status === 'submitted';
                const selfBlocked = ld?.user_id === user?.id;
                function exportReconciliationPdf() {
    const pdf = generateOperationsSummaryPdf({
      title: 'Collection Reconciliation & Ledger Report',
      subtitle: `Filtered Reports: ${filteredReports.length}`,
      summaryLines: [
        `Awaiting Verification: ${awaitingCount} | Rejected/Correction: ${rejectedCount}`,
        `Cash Verified: ${formatPaise(cashVerifiedPaise)} | UPI Verified: ${formatPaise(upiVerifiedPaise)}`,
        `Total Outstanding Balance: ${formatPaise(totalOutstandingPaise)}`,
      ],
      columns: ['Booking ID', 'Customer', 'Lead', 'Method', 'Amount', 'Status'],
      rows: filteredReports.map((r) => {
        const bk = bookings.find((b) => b.id === r.booking_id);
        const ld = leads.find((l) => l.id === r.lead_id);
        return [
          bk?.booking_code || bk?.booking_ref || String(r.booking_id).slice(0, 8),
          bk?.full_name || '',
          ld?.lead_name || '',
          String(r.collection_method).toUpperCase(),
          formatPaise(r.amount_paise),
          r.verification_status,
        ];
      }),
    });
    triggerPdfDownload(pdf);
  }

  function exportRosterPdf() {
    const pdf = generateOperationsSummaryPdf({
      title: 'Departure, Pickup & Bus Allocation Roster',
      subtitle: `Assigned Passengers: ${paxAssigns.length}`,
      columns: ['Booking ID', 'Customer', 'Pax', 'Pickup Point', 'Bus', 'Status'],
      rows: paxAssigns.map((pa) => {
        const bk = bookings.find((b) => b.id === pa.booking_id);
        const pk = pickups.find((p) => p.id === pa.pickup_point_id);
        const bus = buses.find((b) => b.id === pa.bus_id);
        return [
          bk?.booking_code || bk?.booking_ref || String(pa.booking_id).slice(0, 8),
          bk?.full_name || '',
          bk?.party_size || 1,
          pk?.location_name || 'Unassigned',
          bus?.bus_name || 'Unassigned',
          pa.pickup_status,
        ];
      }),
    });
    triggerPdfDownload(pdf);
  }

  return (
                  <div key={r.id} className="rounded-xl border border-cream/15 bg-base p-4 space-y-2.5">
                    <div className="flex flex-wrap justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm">
                          <span className="font-mono text-ember">{bk?.booking_code || bk?.booking_ref || r.booking_id.slice(0, 8)}</span> · {bk?.full_name || 'Customer'} — {formatPaise(r.amount_paise)} ({r.collection_method.toUpperCase()})
                        </div>
                        <div className="text-[11px] text-cream/65">
                          Reported by Lead: <strong>{ld?.lead_name || r.lead_id}</strong> · Ref: <span className="font-mono">{r.upi_reference || r.cash_receipt_ref || 'None'}</span> · Remark: {r.lead_remarks || '-'}
                        </div>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold h-fit ${r.verification_status === 'verified' ? 'bg-moss/15 text-moss' : r.verification_status === 'rejected' ? 'bg-red-500/15 text-red-300' : 'bg-amber-500/15 text-amber-200'}`}>
                        {r.verification_status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    {pending && canMutate && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-cream/10">
                        <input
                          placeholder="Verification note / correction reason…"
                          value={reviewNotes[r.id] || ''}
                          onChange={(e) => setReviewNotes((p) => ({ ...p, [r.id]: e.target.value }))}
                          className="flex-1 min-w-[200px] h-8 px-2.5 rounded bg-cream/[0.04] border border-cream/15"
                        />
                        {selfBlocked ? (
                          <span className="text-red-300 text-[11px]">Self-verification blocked (submitted by your account).</span>
                        ) : (
                          <>
                            <button type="button" disabled={busyId === r.id} onClick={() => processReport(r, 'verified')} className="px-3 py-1.5 rounded bg-moss text-base font-bold inline-flex items-center gap-1">
                              <CheckCircle2 size={12} /> Verify &amp; Credit
                            </button>
                            <button type="button" disabled={busyId === r.id} onClick={() => processReport(r, 'correction_required')} className="px-3 py-1.5 rounded border border-amber-400/40 text-amber-200 inline-flex items-center gap-1">
                              <AlertTriangle size={12} /> Correction
                            </button>
                            <button type="button" disabled={busyId === r.id} onClick={() => processReport(r, 'rejected')} className="px-3 py-1.5 rounded border border-red-400/40 text-red-200 inline-flex items-center gap-1">
                              <XCircle size={12} /> Reject
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </EditorShell>
  );
}

function Stat({ label, value, tone = 'text-cream' }) {
  function exportReconciliationPdf() {
    const pdf = generateOperationsSummaryPdf({
      title: 'Collection Reconciliation & Ledger Report',
      subtitle: `Filtered Reports: ${filteredReports.length}`,
      summaryLines: [
        `Awaiting Verification: ${awaitingCount} | Rejected/Correction: ${rejectedCount}`,
        `Cash Verified: ${formatPaise(cashVerifiedPaise)} | UPI Verified: ${formatPaise(upiVerifiedPaise)}`,
        `Total Outstanding Balance: ${formatPaise(totalOutstandingPaise)}`,
      ],
      columns: ['Booking ID', 'Customer', 'Lead', 'Method', 'Amount', 'Status'],
      rows: filteredReports.map((r) => {
        const bk = bookings.find((b) => b.id === r.booking_id);
        const ld = leads.find((l) => l.id === r.lead_id);
        return [
          bk?.booking_code || bk?.booking_ref || String(r.booking_id).slice(0, 8),
          bk?.full_name || '',
          ld?.lead_name || '',
          String(r.collection_method).toUpperCase(),
          formatPaise(r.amount_paise),
          r.verification_status,
        ];
      }),
    });
    triggerPdfDownload(pdf);
  }

  function exportRosterPdf() {
    const pdf = generateOperationsSummaryPdf({
      title: 'Departure, Pickup & Bus Allocation Roster',
      subtitle: `Assigned Passengers: ${paxAssigns.length}`,
      columns: ['Booking ID', 'Customer', 'Pax', 'Pickup Point', 'Bus', 'Status'],
      rows: paxAssigns.map((pa) => {
        const bk = bookings.find((b) => b.id === pa.booking_id);
        const pk = pickups.find((p) => p.id === pa.pickup_point_id);
        const bus = buses.find((b) => b.id === pa.bus_id);
        return [
          bk?.booking_code || bk?.booking_ref || String(pa.booking_id).slice(0, 8),
          bk?.full_name || '',
          bk?.party_size || 1,
          pk?.location_name || 'Unassigned',
          bus?.bus_name || 'Unassigned',
          pa.pickup_status,
        ];
      }),
    });
    triggerPdfDownload(pdf);
  }

  return (
    <div className="rounded-xl border border-cream/10 bg-cream/[0.03] px-4 py-3">
      <div className="text-[10px] uppercase tracking-wider text-cream/55">{label}</div>
      <div className={`text-base font-bold mt-1 ${tone}`}>{value}</div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  CheckCircle2,
  FilePlus2,
  IndianRupee,
  FileText,
  XCircle,
  RotateCcw,
  Award,
  Mail,
  BarChart3,
  RefreshCw,
  Download,
  Send,
  ShieldAlert,
  Search,
  Lock,
  ExternalLink,
} from 'lucide-react';
import { supabase } from '../../lib/supabase.js';
import { formatPaise, inrToPaise } from '../../lib/pricing.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, LiveBadge, toast } from '../editors/_shared.jsx';
import CertificateParticipantsPanel from '../editors/CertificateParticipantsPanel.jsx';
import TicketCreationForm from './TicketCreationForm.jsx';
import { isTrekBookingEligibleForCertificate } from '../../lib/reviewCompliance.js';
import {
  generateBookingPdfDocument,
  generateCompletionCertificatePdf,
  triggerPdfDownload
} from '../../lib/pdfDocument.js';
import {
  fetchBusinessBillingConfig,
  getSignedBookingDocumentUrl,
  uploadPrivateBookingPdf,
} from '../../lib/bookingService.js';
import {
  GOOGLE_SHEETS_SYNC_STATUS,
  PAYMENT_GATEWAY_STATUS,
  WHATSAPP_API_STATUS,
  queueGoogleSheetSyncPrep,
} from '../../lib/integrations.js';
import { CANCELLATION_POLICY } from '../../config/cancellationPolicy.js';

const SECTIONS = [
  { id: 'A', label: 'A. Booking Enquiries', icon: ClipboardList },
  { id: 'B', label: 'B. Confirmed Bookings', icon: CheckCircle2 },
  { id: 'C', label: 'C. Ticket Creation', icon: FilePlus2 },
  { id: 'D', label: 'D. Payment Records', icon: IndianRupee },
  { id: 'E', label: 'E. Invoice & PDF History', icon: FileText },
  { id: 'F', label: 'F. Cancellation Requests', icon: XCircle },
  { id: 'G', label: 'G. Refund Records', icon: RotateCcw },
  { id: 'H', label: 'H. Completed Treks', icon: Award },
  { id: 'I', label: 'I. Email Delivery History', icon: Mail },
  { id: 'J', label: 'J. Booking Reports', icon: BarChart3 },
];

export function buildTicketQrPayload(booking) {
  if (!booking) return '';
  const code = String(booking.booking_code || booking.booking_ref || booking.id || '').trim();
  const trek = String(booking.trek_id || booking.trek_slug || 'TREK').trim();
  const dep = String(booking.trek_date || booking.departure_date || 'TBD').trim();
  return `AT-TKT|${code}|${trek}|${dep}`;
}

export default function TicketBookingManagementView({ initialTab = 'A' }) {
  const { canAccess, canMutate: canMutateFn, requestStepUp } = useAdminControl();
  const canMutate = canMutateFn('bookings', 'update') || canMutateFn('bookings', 'approve');
  const [tab, setTab] = useState(initialTab);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [trekFilter, setTrekFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [business, setBusiness] = useState(null);

  const [enquiries, setEnquiries] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [payments, setPayments] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [cancellations, setCancellations] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [emailEvents, setEmailEvents] = useState([]);
  const [statusHistory, setStatusHistory] = useState([]);
  const [syncJobs, setSyncJobs] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [treks, setTreks] = useState([]);
  const [paxAssigns, setPaxAssigns] = useState([]);
  const [pickupPoints, setPickupPoints] = useState([]);
  const [busAssigns, setBusAssigns] = useState([]);
  const [trekLeads, setTrekLeads] = useState([]);
  const [groupComms, setGroupComms] = useState([]);
  const [collectionReports, setCollectionReports] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [batchesList, setBatchesList] = useState([]);
  const [certTargetBooking, setCertTargetBooking] = useState(null);
  const [certBatchCode, setCertBatchCode] = useState('');
  const [certBusy, setCertBusy] = useState(false);

  const [convertEnquiry, setConvertEnquiry] = useState(null);
  const [paymentModalBooking, setPaymentModalBooking] = useState(null);
  const [historyBooking, setHistoryBooking] = useState(null);
  const [selectedCompletionIds, setSelectedCompletionIds] = useState([]);
  const [completionFilterDate, setCompletionFilterDate] = useState('');
  const [completionConfirmOpen, setCompletionConfirmOpen] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [
        bizCfg,
        enqRes,
        bkRes,
        payRes,
        invRes,
        docRes,
        cancRes,
        refRes,
        mailRes,
        histRes,
        syncRes,
        profRes,
        trekRes,
        paRes,
        pkRes,
        busRes,
        leadRes,
        gcRes,
        colRes,
        certRes,
        batchRes,
      ] = await Promise.all([
        fetchBusinessBillingConfig(),
        supabase.from('booking_enquiries').select('*').order('created_at', { ascending: false }).limit(250),
        supabase.from('bookings').select('*').order('created_at', { ascending: false }).limit(300),
        supabase.from('booking_payments').select('*').order('created_at', { ascending: false }).limit(300),
        supabase.from('invoices').select('*').order('issued_at', { ascending: false }).limit(300),
        supabase.from('booking_documents').select('*').order('created_at', { ascending: false }).limit(300),
        supabase.from('cancellations').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('refunds').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('email_events').select('*').order('created_at', { ascending: false }).limit(250),
        supabase.from('booking_status_history').select('*').order('created_at', { ascending: false }).limit(250),
        supabase.from('spreadsheet_sync_jobs').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('profiles').select('id, full_name, email, phone').order('created_at', { ascending: false }).limit(200),
        supabase.from('treks').select('id, name, price, experience_category').order('name', { ascending: true }),
        supabase.from('departure_passenger_assignments').select('*').limit(500),
        supabase.from('departure_pickup_points').select('*').limit(500),
        supabase.from('bus_assignments').select('*').limit(300),
        supabase.from('trek_lead_profiles').select('*').limit(200),
        supabase.from('email_campaign_recipients').select('*').limit(500),
        supabase.from('collection_reports').select('*').order('created_at', { ascending: false }).limit(300),
        supabase.from('trek_certificates').select('*').order('issued_at', { ascending: false }).limit(300).then((r) => r, () => ({ data: [] })),
        supabase.from('batches').select('id, trek_id, start_date, date_label').order('start_date', { ascending: false }).limit(200).then((r) => r, () => ({ data: [] })),
      ]);

      setBusiness(bizCfg);
      setEnquiries(enqRes.data || []);
      setBookings(bkRes.data || []);
      setPayments(payRes.data || []);
      setInvoices(invRes.data || []);
      setDocuments(docRes.data || []);
      setCancellations(cancRes.data || []);
      setRefunds(refRes.data || []);
      setEmailEvents(mailRes.data || []);
      setStatusHistory(histRes.data || []);
      setSyncJobs(syncRes.data || []);
      setCustomers(profRes.data || []);
      setTreks(trekRes.data || []);
      setPaxAssigns(paRes.data || []);
      setPickupPoints(pkRes.data || []);
      setBusAssigns(busRes.data || []);
      setTrekLeads(leadRes.data || []);
      setGroupComms(gcRes.data || []);
      setCollectionReports(colRes.data || []);
      setCertificates(certRes?.data || []);
      setBatchesList(batchRes?.data || []);
      const failedCount = [
        enqRes, bkRes, payRes, invRes, docRes, cancRes, refRes, mailRes,
        histRes, syncRes, profRes, trekRes, paRes, pkRes, busRes, leadRes,
        gcRes, colRes,
      ].filter((r) => r?.error).length;
      if (failedCount > 0) {
        toast(`${failedCount} booking data table(s) could not be loaded (permissions or pending migration).`, 'error');
      }
    } catch (err) {
      toast(err?.message || 'Error loading ticketing tables', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const query = search.trim().toLowerCase();
  const matchSearch = (row) => {
    if (statusFilter !== 'all' && String(row?.status || '').toLowerCase() !== statusFilter) return false;
    if (trekFilter !== 'all') {
      const rowTrek = String(row?.trek_id || row?.trek_name || '').toLowerCase();
      if (rowTrek !== trekFilter.toLowerCase()) return false;
    }
    if (dateFilter) {
      const rowDate = String(row?.trek_date || row?.departure_date || '').slice(0, 10);
      if (rowDate !== dateFilter) return false;
    }
    if (!query) return true;
    return JSON.stringify(row).toLowerCase().includes(query);
  };

  const confirmedBookings = useMemo(
    () => bookings.filter((b) => b.status === 'confirmed' || b.status === 'new' || b.status === 'contacted' || b.status === 'pending'),
    [bookings]
  );
  const completedBookings = useMemo(
    () => bookings.filter((b) => b.status === 'completed'),
    [bookings]
  );

  if (!canAccess('bookings')) {
    return (
      <EditorShell
        title="Ticket & Booking Management"
        subtitle="Access denied for current administrator role."
      >
        <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-6 text-sm text-red-200 flex items-center gap-3">
          <Lock size={18} />
          <span>Your role does not permit viewing Ticket &amp; Booking Management.</span>
        </div>
      </EditorShell>
    );
  }

  async function handleDownloadDocument(docRow) {
    if (docRow.storage_path) {
      const signed = await getSignedBookingDocumentUrl(docRow.storage_path, 180);
      if (signed) {
        window.open(signed, '_blank', 'noopener,noreferrer');
        return;
      }
    }
    const bk = bookings.find((b) => b.id === docRow.booking_id);
    const inv = invoices.find((i) => i.id === docRow.invoice_id);
    if (!bk && !inv) {
      toast('Stored PDF signed URL unavailable on this environment.', 'error');
      return;
    }
    const bkPayments = payments.filter((p) => p.booking_id === bk?.id && p.verification_status === 'verified');
    const variantLabel = bk?.package_variant === 'without_transport'
      ? 'Without Transport'
      : bk?.package_variant === 'with_transport'
        ? 'With Transport'
        : (bk?.package_label || null);
    const pdf = generateBookingPdfDocument({
      documentKind: docRow.document_kind || inv?.document_kind || 'booking_confirmation',
      bookingCode: bk?.booking_code || bk?.booking_ref || '',
      invoiceNumber: inv?.invoice_number || docRow.storage_path?.split('/').pop() || 'DRAFT',
      customerName: bk?.full_name || '',
      customerEmail: bk?.customer_email || '',
      contactPhone: bk?.phone || '',
      trekName: bk?.trek_name || '',
      packageVariantLabel: variantLabel,
      departureDate: bk?.trek_date || '',
      returnDate: bk?.return_date || '',
      travellerCount: bk?.party_size || 1,
      transportPref: bk?.transport_pref || undefined,
      totalAmountPaise: bk?.total_amount_paise ?? bk?.final_amount_paise ?? 0,
      taxRateBps: bk?.tax_rate_bps || 0,
      taxAmountPaise: bk?.tax_amount_paise || 0,
      totalPaidPaise: bk?.total_paid_paise ?? 0,
      paymentStatus: bk?.payment_status || 'unpaid',
      payments: bkPayments,
      business,
    });
    triggerPdfDownload(pdf);
  }

  async function handleIssueCertificate(booking) {
    if (!canMutate) return;
    if (booking.status !== 'completed') {
      toast('Certificates can ONLY be issued after the trek is marked Completed.', 'error');
      return;
    }
    const trekRow = treks.find((t) => t.id === booking.trek_id) || null;
    if (!isTrekBookingEligibleForCertificate(booking, trekRow)) {
      toast('Completion certificates apply strictly to completed trek departures (sightseeing & custom non-trek bookings are excluded).', 'error');
      return;
    }
    setCertBusy(true);
    try {
      await requestStepUp('issue_completion_certificate');
      const { data, error } = await supabase.rpc('admin_issue_trek_certificate', {
        p_booking_id: booking.id,
        p_batch_code: certBatchCode.trim() || null,
        p_participant_name: booking.full_name || null,
        p_traveller_id: null,
      });
      if (error) {
        if (error.code === 'PGRST202' || /could not find the function/i.test(error.message || '')) {
          toast('Completion certificates need staging step 92 (92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql). Do not run 84_NY27.', 'warning');
          return;
        }
        throw error;
      }
      toast(`Completion certificate issued: ${data?.certificate_ref || 'Saved'}`);
      setCertTargetBooking(null);
      setCertBatchCode('');
      await loadAll();
    } catch (err) {
      toast(err?.message || 'Certificate issuance failed', 'error');
    } finally {
      setCertBusy(false);
    }
  }

  async function handleRevokeCertificate(certRow) {
    if (!canMutate) return;
    const reason = window.prompt(`Reason for revoking certificate ${certRow.certificate_ref}:`);
    if (!reason || reason.trim().length < 5) {
      toast('Revocation reason (min 5 chars) is required.', 'warning');
      return;
    }
    try {
      await requestStepUp('revoke_completion_certificate');
      const { error } = await supabase.rpc('admin_revoke_trek_certificate', {
        p_certificate_id: certRow.id,
        p_reason: reason.trim(),
      });
      if (error) throw error;
      toast(`Certificate ${certRow.certificate_ref} revoked and audit logged.`);
      await loadAll();
    } catch (err) {
      toast(err?.message || 'Certificate revocation failed', 'error');
    }
  }

  async function handleBulkComplete() {
    if (!canMutate || selectedCompletionIds.length === 0) return;
    try {
      const { data, error } = await supabase.rpc('admin_complete_bookings', {
        p_booking_ids: selectedCompletionIds,
        p_notes: 'Bulk trek completion verified in Admin Control Room',
      });
      if (error) throw new Error(error.message);
      if (!data?.ok) throw new Error(data?.error || 'Bulk completion failed.');

      for (const bid of selectedCompletionIds) {
        await supabase.functions.invoke('admin-secure-ops', {
          body: {
            action: 'send_booking_email',
            booking_id: bid,
            template_key: 'trip_completed',
            idempotency_key: `completed:${bid}`,
          },
        }).catch(() => {});
      }

      toast(`Marked ${data.completed_count} booking(s) Completed`);
      setSelectedCompletionIds([]);
      setCompletionConfirmOpen(false);
      await loadAll();
    } catch (err) {
      toast(err?.message || 'Completion action failed', 'error');
    }
  }

  async function handleRetryEmail(evRow) {
    if (!canMutate) return;
    const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
      body: { action: 'retry_booking_email', email_event_id: evRow.id },
    });
    if (error || !data?.ok) {
      toast(data?.error || error?.message || 'Email retry failed', 'error');
    } else {
      toast(`Email event retried (${data.deliveryStatus})`);
      loadAll();
    }
  }

  function exportBookingsCsv() {
    const headers = ['Booking ID', 'Customer', 'Email', 'Trek', 'Departure', 'Travellers', 'Status', 'Payment Status', 'Total (INR)', 'Paid (INR)', 'Outstanding (INR)'];
    const sanitizeCell = (v) => {
      const s = String(v ?? '');
      const escaped = /^[=+\-@\t\r\n]/.test(s) ? `'${s}` : s;
      return `"${escaped.replace(/"/g, '""')}"`;
    };
    const lines = [headers.join(',')];
    for (const b of bookings.filter(matchSearch)) {
      const basePaise = Number(b.total_amount_paise ?? b.final_amount_paise ?? 0);
      const taxPaise = Number(b.tax_amount_paise ?? 0);
      const totPaise = basePaise + taxPaise;
      const pdPaise = Number(b.total_paid_paise ?? 0);
      const tot = totPaise / 100;
      const pd = pdPaise / 100;
      const out = Number(b.outstanding_paise ?? Math.max(0, totPaise - pdPaise)) / 100;
      lines.push(
        [
          b.booking_code || b.booking_ref || b.id,
          b.full_name,
          b.customer_email || '',
          b.trek_name || b.trek_id,
          b.trek_date,
          b.party_size,
          b.status,
          b.payment_status,
          tot,
          pd,
          out,
        ]
          .map(sanitizeCell)
          .join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anthariksha-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  const totalRevenuePaise = bookings.reduce((s, b) => s + Number(b.total_paid_paise ?? b.amount_paid_paise ?? 0), 0);
  const totalOutstandingPaise = bookings
    .filter((b) => b.status !== 'cancelled')
    .reduce((s, b) => s + Number(b.outstanding_paise ?? 0), 0);

  return (
    <EditorShell
      title="Ticket & Booking Management"
      subtitle="Manual ticketing, verified payment ledger, private PDF invoices, email delivery history, bulk trek completion, cancellations & reports."
      action={
        <div className="flex items-center gap-2">
          <LiveBadge />
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-cream/15 text-xs hover:border-ember"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      }
    >
      {/* Connector Readiness & Hard Safety Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-5 text-xs">
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-cream/70">Payment Mode</span>
          <span className="font-semibold text-amber-300">{PAYMENT_GATEWAY_STATUS.statusLabel}</span>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-cream/70">WhatsApp Automation</span>
          <span className="font-semibold text-amber-300">{WHATSAPP_API_STATUS.statusLabel}</span>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-cream/70">Sheets Connector</span>
          <span className="font-semibold text-amber-300">{GOOGLE_SHEETS_SYNC_STATUS.statusLabel}</span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        <KpiCard label="Pending Enquiries" value={enquiries.filter((e) => e.status === 'new').length} />
        <KpiCard label="Confirmed Active" value={bookings.filter((b) => b.status === 'confirmed').length} />
        <KpiCard label="Completed Treks" value={completedBookings.length} />
        <KpiCard label="Verified Collected" value={formatPaise(totalRevenuePaise)} accent="text-moss" />
        <KpiCard label="Outstanding Balance" value={formatPaise(totalOutstandingPaise)} accent="text-ember" />
      </div>

      {/* Navigation Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap gap-1.5">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            const active = tab === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setTab(s.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-ember border-ember text-base font-bold'
                    : 'bg-cream/[0.03] border-cream/15 text-cream/80 hover:border-ember/60'
                }`}
              >
                <Icon size={13} />
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-3 rounded-full bg-base border border-cream/15 text-xs text-cream outline-none focus:border-ember"
          >
            <option value="all">All Statuses</option>
            <option value="new">Enquiry New</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select
            aria-label="Filter by trek"
            value={trekFilter}
            onChange={(e) => setTrekFilter(e.target.value)}
            className="h-9 px-3 rounded-full bg-base border border-cream/15 text-xs text-cream outline-none focus:border-ember max-w-[180px]"
          >
            <option value="all">All Treks</option>
            {treks.map((t) => (
              <option key={t.id} value={t.id}>{t.name || t.id}</option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Filter by departure date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="h-9 px-3 rounded-full bg-base border border-cream/15 text-xs text-cream outline-none focus:border-ember"
          />
          <div className="relative w-full sm:w-56">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-cream/45" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, customer, trek…"
              className="w-full h-9 pl-8 pr-3 rounded-full bg-base border border-cream/15 text-xs text-cream outline-none focus:border-ember"
            />
          </div>
        </div>
      </div>

      {/* SECTION A: Booking Enquiries */}
      {tab === 'A' && (
        <TableCard title="Customer Booking Enquiries (Unconfirmed & Unpaid Until Approved)">
          {enquiries.filter(matchSearch).length === 0 ? (
            <EmptyState text="No customer enquiries recorded yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-cream/10 text-cream/55 text-[10.5px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Enquiry Ref</th>
                    <th className="py-2.5 px-3 text-left">Customer</th>
                    <th className="py-2.5 px-3 text-left">Trek &amp; Date</th>
                    <th className="py-2.5 px-3 text-left">Pax / Prefs</th>
                    <th className="py-2.5 px-3 text-left">Status</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream/10">
                  {enquiries.filter(matchSearch).map((e) => (
                    <tr key={e.id} className="hover:bg-cream/[0.02]">
                      <td className="py-3 px-3 font-mono font-bold text-ember">{e.enquiry_ref}</td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-cream">{e.customer_name}</div>
                        <div className="text-[11px] text-cream/55">{e.customer_email} · {e.contact_phone}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div>{e.trek_name}</div>
                        <div className="text-[11px] text-cream/55">{e.departure_date}</div>
                      </td>
                      <td className="py-3 px-3 text-[11px] text-cream/75">
                        <div>{e.traveller_count} pax · Pickup: {e.pickup_location || '-'}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          {e.package_variant && (
                            <span className="px-1.5 py-0.5 rounded bg-cream/10 text-[10px] font-semibold">
                              {e.package_variant === 'without_transport' ? 'Without Transport' : 'With Transport'}
                            </span>
                          )}
                          {e.quote_final_paise != null && (
                            <span className="font-mono text-moss">{formatPaise(e.quote_final_paise)}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <StatusPill status={e.status} />
                      </td>
                      <td className="py-3 px-3 text-right">
                        {canMutate && !e.converted_booking_id && (
                          <button
                            type="button"
                            onClick={() => {
                              setConvertEnquiry(e);
                              setTab('C');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-ember text-base font-bold text-[11px]"
                          >
                            Convert to Ticket
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TableCard>
      )}

      {/* SECTION B: Confirmed Bookings / Ticket Store */}
      {tab === 'B' && (
        <TableCard title="Confirmed Bookings & Official Ticket Store">
          {confirmedBookings.filter(matchSearch).length === 0 ? (
            <EmptyState text="No confirmed or pending tickets in store." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-cream/10 text-cream/55 text-[10.5px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Booking ID</th>
                    <th className="py-2.5 px-3 text-left">Customer</th>
                    <th className="py-2.5 px-3 text-left">Trek / Dates</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-3 text-right">Paid</th>
                    <th className="py-2.5 px-3 text-right">Outstanding</th>
                    <th className="py-2.5 px-3 text-left">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream/10">
                  {confirmedBookings.filter(matchSearch).map((b) => (
                    <tr key={b.id} className="hover:bg-cream/[0.02]">
                      <td className="py-3 px-3">
                        <div className="font-mono font-bold text-ember">{b.booking_code || b.booking_ref || b.id.slice(0, 8)}</div>
                        <div className="text-[10px] font-mono text-cream/45 mt-0.5" title="Non-PII QR verification reference">
                          {buildTicketQrPayload(b)}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium">{b.full_name}</div>
                        <div className="text-[11px] text-cream/55">{b.customer_email || b.phone}</div>
                      </td>
                      <td className="py-3 px-3">
                        <div>{b.trek_name || b.trek_id}</div>
                        <div className="text-[11px] text-cream/55 flex flex-wrap items-center gap-1.5">
                          <span>{b.trek_date} ({b.party_size} pax)</span>
                          {b.package_variant && (
                            <span className="px-1.5 py-0.5 rounded bg-cream/10 text-[10px] font-semibold text-cream/85">
                              {b.package_variant === 'without_transport' ? 'Without Transport' : 'With Transport'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono">{formatPaise(b.total_amount_paise ?? b.final_amount_paise)}</td>
                      <td className="py-3 px-3 text-right font-mono text-moss">{formatPaise(b.total_paid_paise ?? 0)}</td>
                      <td className="py-3 px-3 text-right font-mono text-amber-300">{formatPaise(b.outstanding_paise)}</td>
                      <td className="py-3 px-3">
                        <div className="flex flex-col gap-1">
                          <StatusPill status={b.status} />
                          <StatusPill status={b.payment_status} />
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setHistoryBooking(b)}
                          className="px-2.5 py-1 rounded-lg border border-cream/20 hover:border-ember text-[11px]"
                        >
                          Full History
                        </button>
                        {canMutate && (
                          <button
                            type="button"
                            onClick={() => setPaymentModalBooking(b)}
                            className="px-2.5 py-1 rounded-lg border border-moss/40 bg-moss/15 text-moss font-semibold text-[11px]"
                          >
                            + Record Payment
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {statusHistory.length > 0 && (
            <div className="mt-5 pt-4 border-t border-cream/10">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-cream/60 mb-2">Recent Booking Audit History</div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto text-[11px] text-cream/70">
                {statusHistory.slice(0, 12).map((h) => (
                  <div key={h.id} className="flex justify-between gap-2 bg-cream/[0.02] px-2.5 py-1.5 rounded">
                    <span>{h.from_status || '-'} → <strong>{h.to_status || '-'}</strong> ({h.reason || ''})</span>
                    <span className="text-cream/45 shrink-0">{String(h.created_at).slice(0, 16)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </TableCard>
      )}

      {/* SECTION C: Ticket Creation (Excel-like Form) */}
      {tab === 'C' && (
        <TicketCreationForm
          preselectedEnquiry={convertEnquiry}
          customers={customers}
          treks={treks}
          businessConfig={business}
          canMutate={canMutate}
          onClearEnquiry={() => setConvertEnquiry(null)}
          onCreated={() => {
            loadAll();
            setTab('B');
          }}
        />
      )}

      {/* SECTION D: Payment Records */}
      {tab === 'D' && (
        <TableCard title="Verified Manual Payment Ledger">
          {payments.filter(matchSearch).length === 0 ? (
            <EmptyState text="No payment ledger entries recorded yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-cream/10 text-cream/55 text-[10.5px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Date</th>
                    <th className="py-2.5 px-3 text-left">Booking</th>
                    <th className="py-2.5 px-3 text-left">Stage</th>
                    <th className="py-2.5 px-3 text-left">Method</th>
                    <th className="py-2.5 px-3 text-left">Reference / UTR</th>
                    <th className="py-2.5 px-3 text-left">Verification</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream/10">
                  {payments.filter(matchSearch).map((p) => {
                    const bk = bookings.find((b) => b.id === p.booking_id);
                    return (
                      <tr key={p.id}>
                        <td className="py-2.5 px-3">{p.payment_date || String(p.created_at).slice(0, 10)}</td>
                        <td className="py-2.5 px-3 font-mono text-ember">{bk?.booking_code || p.booking_id?.slice(0, 8)}</td>
                        <td className="py-2.5 px-3 capitalize">{String(p.payment_stage).replace(/_/g, ' ')}</td>
                        <td className="py-2.5 px-3 uppercase">{p.payment_method}</td>
                        <td className="py-2.5 px-3 font-mono">{p.payment_reference}</td>
                        <td className="py-2.5 px-3"><StatusPill status={p.verification_status} /></td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-moss">{formatPaise(p.amount_paise)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </TableCard>
      )}

      {/* SECTION E: Invoice & PDF History */}
      {tab === 'E' && (
        <TableCard title="Invoices & Private Booking Document Vault">
          {invoices.filter(matchSearch).length === 0 ? (
            <EmptyState text="No generated invoices or receipts yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-cream/10 text-cream/55 text-[10.5px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Bill / Invoice ID</th>
                    <th className="py-2.5 px-3 text-left">Kind</th>
                    <th className="py-2.5 px-3 text-left">Issued</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-3 text-right">Paid</th>
                    <th className="py-2.5 px-3 text-right">Outstanding</th>
                    <th className="py-2.5 px-3 text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream/10">
                  {invoices.filter(matchSearch).map((inv) => {
                    const doc = documents.find((d) => d.invoice_id === inv.id);
                    return (
                      <tr key={inv.id}>
                        <td className="py-2.5 px-3 font-mono font-bold text-ember">{inv.invoice_number}</td>
                        <td className="py-2.5 px-3 capitalize">{String(inv.document_kind).replace(/_/g, ' ')}</td>
                        <td className="py-2.5 px-3">{String(inv.issued_at).slice(0, 10)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatPaise(inv.total_amount_paise)}</td>
                        <td className="py-2.5 px-3 text-right font-mono text-moss">{formatPaise(inv.paid_amount_paise)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatPaise(inv.pending_amount_paise)}</td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              handleDownloadDocument(
                                doc || { booking_id: inv.booking_id, invoice_id: inv.id, document_kind: inv.document_kind, file_name: inv.invoice_number }
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-cream/20 hover:border-ember text-[11px]"
                          >
                            <Download size={12} /> PDF
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </TableCard>
      )}

      {/* SECTION F: Cancellation Requests */}
      {tab === 'F' && (
        <CancellationPanel
          cancellations={cancellations.filter(matchSearch)}
          bookings={bookings}
          canMutate={canMutate}
          business={business}
          onUpdated={loadAll}
        />
      )}

      {/* SECTION G: Refund Records */}
      {tab === 'G' && (
        <TableCard title="Refund Ledger Records">
          {refunds.filter(matchSearch).length === 0 ? (
            <EmptyState text="No refund records entered yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-cream/10 text-cream/55 text-[10.5px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Created</th>
                    <th className="py-2.5 px-3 text-left">Booking</th>
                    <th className="py-2.5 px-3 text-left">Status</th>
                    <th className="py-2.5 px-3 text-left">Method / Reference</th>
                    <th className="py-2.5 px-3 text-right">Refund Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream/10">
                  {refunds.filter(matchSearch).map((r) => {
                    const bk = bookings.find((b) => b.id === r.booking_id);
                    return (
                      <tr key={r.id}>
                        <td className="py-2.5 px-3">{String(r.created_at).slice(0, 10)}</td>
                        <td className="py-2.5 px-3 font-mono text-ember">{bk?.booking_code || r.booking_id?.slice(0, 8)}</td>
                        <td className="py-2.5 px-3"><StatusPill status={r.refund_status} /></td>
                        <td className="py-2.5 px-3">{r.refund_method || '-'} · {r.refund_reference || 'Pending'}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold">
                          {r.refund_amount_paise != null ? formatPaise(r.refund_amount_paise) : 'Pending approval'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </TableCard>
      )}

      {/* SECTION H: Completed Treks (Strict Admin Bulk Selection & Explicit Confirmation) */}
      {tab === 'H' && (
        <div className="space-y-5">
          <TableCard title="Mark Confirmed Treks Completed (Never Auto-Completed by Date)">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 text-xs">
              <div className="flex items-center gap-2">
                <label className="text-cream/65">Filter by Departure Date:</label>
                <input
                  type="date"
                  value={completionFilterDate}
                  onChange={(e) => setCompletionFilterDate(e.target.value)}
                  className="h-8 px-2.5 rounded bg-base border border-cream/15 text-xs"
                />
                {completionFilterDate && (
                  <button type="button" onClick={() => setCompletionFilterDate('')} className="underline text-cream/60">
                    Show all
                  </button>
                )}
              </div>

              {canMutate && selectedCompletionIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCompletionConfirmOpen(true)}
                  className="px-4 py-2 rounded-lg bg-moss text-base font-bold text-xs"
                >
                  Review &amp; Mark {selectedCompletionIds.length} Completed
                </button>
              )}
            </div>

            {completionConfirmOpen && (
              <div className="mb-4 rounded-xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs space-y-2">
                <div className="font-bold text-amber-200 flex items-center gap-2">
                  <ShieldAlert size={15} /> Confirm Trek Completion Update ({selectedCompletionIds.length} bookings)
                </div>
                <p className="text-cream/80">
                  Selected bookings will move from Confirmed to Completed, log admin user &amp; timestamp, and trigger completion notifications.
                </p>
                <div className="flex gap-2">
                  <button type="button" onClick={handleBulkComplete} className="px-3.5 py-1.5 rounded bg-moss text-base font-bold">
                    Confirm &amp; Mark Completed
                  </button>
                  <button type="button" onClick={() => setCompletionConfirmOpen(false)} className="px-3.5 py-1.5 rounded border border-cream/20">
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-cream/10 text-cream/55 text-[10.5px] uppercase">
                  <tr>
                    <th className="py-2 px-3 text-left">Select</th>
                    <th className="py-2 px-3 text-left">Booking ID</th>
                    <th className="py-2 px-3 text-left">Customer</th>
                    <th className="py-2 px-3 text-left">Trek &amp; Date</th>
                    <th className="py-2 px-3 text-left">Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream/10">
                  {bookings
                    .filter((b) => b.status === 'confirmed')
                    .filter((b) => !completionFilterDate || String(b.trek_date).slice(0, 10) === completionFilterDate)
                    .filter(matchSearch)
                    .map((b) => (
                      <tr key={b.id}>
                        <td className="py-2.5 px-3">
                          <input
                            type="checkbox"
                            checked={selectedCompletionIds.includes(b.id)}
                            onChange={(e) =>
                              setSelectedCompletionIds((prev) =>
                                e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id)
                              )
                            }
                          />
                        </td>
                        <td className="py-2.5 px-3 font-mono text-ember">{b.booking_code}</td>
                        <td className="py-2.5 px-3">{b.full_name}</td>
                        <td className="py-2.5 px-3">{b.trek_name} · {b.trek_date}</td>
                        <td className="py-2.5 px-3"><StatusPill status={b.payment_status} /></td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </TableCard>

          <TableCard title={`Completed Trek Archive & Completion Certificates (${completedBookings.length})`}>
            {certTargetBooking && (
              <div className="mb-4 rounded-xl border border-moss/40 bg-moss/10 p-4 text-xs space-y-2">
                <div className="font-bold text-cream">
                  Issue Official Completion Certificate — {certTargetBooking.full_name} ({certTargetBooking.trek_name || certTargetBooking.trek_id})
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={certBatchCode}
                    onChange={(e) => setCertBatchCode(e.target.value.toUpperCase())}
                    placeholder="Batch Code (e.g. AT-KUD-001)"
                    className="h-9 px-3 rounded bg-base border border-cream/20 text-xs text-cream"
                  />
                  {batchesList.filter((bt) => bt.trek_id === certTargetBooking.trek_id).slice(0, 4).map((bt) => (
                    <button
                      key={bt.id}
                      type="button"
                      onClick={() => setCertBatchCode(bt.date_label || '')}
                      className="px-2.5 py-1 rounded border border-cream/20 text-[11px] hover:border-ember"
                    >
                      Use {bt.date_label || bt.start_date}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={certBusy}
                    onClick={() => handleIssueCertificate(certTargetBooking)}
                    className="px-3.5 py-1.5 rounded bg-moss text-base font-bold"
                  >
                    {certBusy ? 'Issuing…' : 'Issue Certificate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setCertTargetBooking(null); setCertBatchCode(''); }}
                    className="px-3 py-1.5 rounded border border-cream/20"
                  >
                    Cancel
                  </button>
                </div>
                <CertificateParticipantsPanel bookingId={certTargetBooking.id} batchCode={certBatchCode} onIssued={loadAll} />
              </div>
            )}
            {completedBookings.length === 0 ? (
              <EmptyState text="No bookings have been marked Completed yet. Only completed treks may receive certificates." />
            ) : (
              <div className="space-y-2 text-xs">
                {completedBookings.filter(matchSearch).map((b) => {
                  const cert = certificates.find((c) => c.booking_id === b.id && c.status === 'issued');
                  return (
                    <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cream/10 bg-cream/[0.02] px-3 py-2">
                      <span>
                        <strong className="font-mono text-ember">{b.booking_code}</strong> · {b.full_name} · {b.trek_name} ({b.trek_date})
                        {b.package_variant && (
                          <span className="ml-2 px-2 py-0.5 rounded bg-cream/10 text-[10px]">
                            {b.package_variant === 'without_transport' ? 'Without Transport' : 'With Transport'}
                          </span>
                        )}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-moss font-semibold">Completed {String(b.completed_at || '').slice(0, 10)}</span>
                        {cert ? (
                          <>
                            <span className="px-2 py-0.5 rounded-full bg-moss/20 text-moss font-mono text-[10.5px]">
                              {cert.certificate_ref}
                            </span>
                            <button
                              type="button"
                              onClick={() => triggerPdfDownload(generateCompletionCertificatePdf({
                                certificateRef: cert.certificate_ref,
                                participantName: cert.participant_name,
                                trekName: cert.trek_name,
                                batchCode: cert.batch_code,
                                trekDate: cert.trek_date,
                                issuedAt: cert.issued_at,
                                bookingCode: b.booking_code,
                              }))}
                              className="px-2.5 py-1 rounded border border-cream/20 hover:border-ember text-[11px]"
                            >
                              PDF
                            </button>
                            {canMutate && (
                              <button
                                type="button"
                                onClick={() => handleRevokeCertificate(cert)}
                                className="px-2.5 py-1 rounded border border-red-400/40 text-red-300 text-[11px]"
                              >
                                Revoke
                              </button>
                            )}
                          </>
                        ) : (
                          canMutate && (
                            isTrekBookingEligibleForCertificate(b, treks.find((t) => t.id === b.trek_id) || null) ? (
                              <button
                                type="button"
                                onClick={() => { setCertTargetBooking(b); setCertBatchCode(''); }}
                                className="px-2.5 py-1 rounded bg-ember text-base font-bold text-[11px]"
                              >
                                Issue Certificate
                              </button>
                            ) : (
                              <span className="px-2 py-0.5 rounded bg-cream/10 text-cream/55 text-[10.5px]">
                                Non-trek (no cert)
                              </span>
                            )
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TableCard>
        </div>
      )}

      {/* SECTION I: Email Delivery History */}
      {tab === 'I' && (
        <TableCard title="Transactional Email Events & Safe Retry History">
          {emailEvents.filter(matchSearch).length === 0 ? (
            <EmptyState text="No email events recorded yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-cream/10 text-cream/55 text-[10.5px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Time</th>
                    <th className="py-2.5 px-3 text-left">Template</th>
                    <th className="py-2.5 px-3 text-left">Recipient</th>
                    <th className="py-2.5 px-3 text-left">Subject</th>
                    <th className="py-2.5 px-3 text-left">Status</th>
                    <th className="py-2.5 px-3 text-right">Retry</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream/10">
                  {emailEvents.filter(matchSearch).map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2.5 px-3 text-cream/60">{String(ev.created_at).slice(0, 16)}</td>
                      <td className="py-2.5 px-3 font-mono">{ev.template_key}</td>
                      <td className="py-2.5 px-3">{ev.recipient_masked}</td>
                      <td className="py-2.5 px-3 max-w-xs truncate">{ev.subject}</td>
                      <td className="py-2.5 px-3">
                        <StatusPill status={ev.status} />
                        {ev.last_error && <div className="text-[10px] text-cream/50 mt-0.5">{ev.last_error}</div>}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {canMutate && ev.status !== 'sent' && (
                          <button
                            type="button"
                            onClick={() => handleRetryEmail(ev)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-cream/20 hover:border-ember text-[11px]"
                          >
                            <Send size={11} /> Retry ({ev.attempt_count || 0})
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TableCard>
      )}

      {/* SECTION J: Booking Reports & Google Sheets Sync Prep */}
      {tab === 'J' && (
        <div className="space-y-5">
          <TableCard title="Booking Summary Reports & CSV Export">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 text-xs">
              <span className="text-cream/70">
                Includes formula-injection safe CSV export and non-secret Google Sheets queue telemetry.
              </span>
              <button
                type="button"
                onClick={exportBookingsCsv}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-ember text-base font-bold text-xs"
              >
                <Download size={14} /> Export Sanitized Bookings CSV
              </button>
            </div>
            <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3.5 text-xs text-amber-100 flex items-start gap-2.5">
              <ExternalLink size={15} className="shrink-0 mt-0.5 text-amber-300" />
              <div>
                <strong>{GOOGLE_SHEETS_SYNC_STATUS.statusLabel}:</strong> OAuth credentials / Sheet ID are not stored in frontend code. Structured sync envelopes stay in <code>spreadsheet_sync_jobs</code> with status <code>disabled</code> until connected via server secrets.
              </div>
            </div>
            {syncJobs.length > 0 && (
              <div className="mt-4 space-y-1.5 text-[11px]">
                {syncJobs.slice(0, 10).map((j) => (
                  <div key={j.id} className="flex justify-between rounded bg-cream/[0.03] px-3 py-1.5">
                    <span>{j.sheet_row_key} · {j.action}</span>
                    <StatusPill status={j.status} />
                  </div>
                ))}
              </div>
            )}
          </TableCard>
        </div>
      )}

      {/* Record Verified Payment Modal Drawer */}
      {paymentModalBooking && (
        <RecordPaymentModal
          booking={paymentModalBooking}
          business={business}
          payments={payments.filter((p) => p.booking_id === paymentModalBooking.id)}
          onClose={() => setPaymentModalBooking(null)}
          onSaved={() => {
            setPaymentModalBooking(null);
            loadAll();
          }}
        />
      )}

      {/* Full Integrated Ticket & Operations History Modal (Module 9) */}
      {historyBooking && (() => {
        const pa = paxAssigns.find((x) => x.booking_id === historyBooking.id);
        const pk = pa ? pickupPoints.find((p) => p.id === pa.pickup_point_id) : null;
        const bs = pa ? busAssigns.find((b) => b.id === pa.bus_id) : null;
        const ld = pa?.assigned_lead_id ? trekLeads.find((l) => l.id === pa.assigned_lead_id) : null;
        const bkPays = payments.filter((p) => p.booking_id === historyBooking.id);
        const bkCols = collectionReports.filter((c) => c.booking_id === historyBooking.id);
        const bkComms = groupComms.filter((g) => g.booking_id === historyBooking.id);
        const bkEmails = emailEvents.filter((e) => e.booking_id === historyBooking.id);
        const bkDocs = documents.filter((d) => d.booking_id === historyBooking.id);
        const bkCancs = cancellations.filter((c) => c.booking_id === historyBooking.id);
        return (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl border border-cream/20 bg-base p-5 space-y-4 text-xs">
              <div className="flex justify-between items-center border-b border-cream/10 pb-2.5">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-ember font-bold">Unified Ticket &amp; Operations Trail</div>
                  <div className="font-mono font-bold text-sm">{historyBooking.booking_code || historyBooking.booking_ref} — {historyBooking.full_name}</div>
                </div>
                <button type="button" onClick={() => setHistoryBooking(null)} className="px-2.5 py-1 rounded border border-cream/20">Close</button>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 rounded-xl bg-cream/[0.03] border border-cream/10 p-3">
                <div>Trek / Date: <strong>{historyBooking.trek_name || historyBooking.trek_id} ({historyBooking.trek_date})</strong></div>
                <div>Customer Contact: <strong>{historyBooking.customer_email || '-'} · {historyBooking.phone}</strong></div>
                <div>Assigned Pickup: <strong>{pk?.location_name || historyBooking.pickup_location || 'Unassigned'}</strong> ({pa?.pickup_status || 'pending'})</div>
                <div>Assigned Bus &amp; Lead: <strong>{bs?.bus_name || 'Unassigned'}</strong> · Lead: <strong>{ld?.lead_name || 'Unassigned'}</strong></div>
              </div>
              <div className="space-y-1">
                <div className="font-bold text-cream/75">Payment Ledger ({bkPays.length}) &amp; Lead Collections ({bkCols.length})</div>
                {bkPays.map((p) => <div key={p.id} className="rounded bg-cream/[0.02] px-2.5 py-1">Payment {formatPaise(p.amount_paise)} ({p.payment_method}) · {p.payment_reference} [{p.verification_status}]</div>)}
                {bkCols.map((c) => <div key={c.id} className="rounded bg-amber-500/10 px-2.5 py-1">Lead Report {formatPaise(c.amount_paise)} ({c.collection_method}) [{c.verification_status}]</div>)}
              </div>
              <div className="space-y-1">
                <div className="font-bold text-cream/75">Group Updates ({bkComms.length}), Emails ({bkEmails.length}), Docs ({bkDocs.length}) &amp; Cancellations ({bkCancs.length})</div>
                {bkComms.map((g) => <div key={g.id} className="rounded bg-cream/[0.02] px-2.5 py-1">Group Campaign: {g.delivery_status} ({String(g.created_at).slice(0, 16)})</div>)}
                {bkEmails.map((e) => <div key={e.id} className="rounded bg-cream/[0.02] px-2.5 py-1">Email: {e.template_key} — {e.status}</div>)}
                {bkDocs.map((d) => <div key={d.id} className="rounded bg-cream/[0.02] px-2.5 py-1">PDF Doc: {d.document_kind} ({d.storage_path})</div>)}
                {bkCancs.map((c) => <div key={c.id} className="rounded bg-red-500/10 px-2.5 py-1">Cancellation: {c.status} — {c.reason}</div>)}
              </div>
            </div>
          </div>
        );
      })()}
    </EditorShell>
  );
}

function RecordPaymentModal({ booking, business, payments, onClose, onSaved }) {
  const [amountInr, setAmountInr] = useState(
    String(Math.max(0, Number(booking.outstanding_paise || 0) / 100))
  );
  const [method, setMethod] = useState('upi');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [stage, setStage] = useState(Number(booking.total_paid_paise || 0) === 0 ? 'advance' : 'final');
  const [notes, setNotes] = useState('');
  const [allowAdj, setAllowAdj] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e) {
    e.preventDefault();
    const amountPaise = inrToPaise(Number(amountInr || 0));
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) return setErr('Enter a positive payment amount.');
    if (!reference.trim()) return setErr('Verified transaction/reference ID is required.');
    setBusy(true);
    setErr('');
    try {
      const idempotencyKey = `pay:${booking.id}:${method}:${reference.trim()}`;
      const { data, error } = await supabase.rpc('admin_record_payment', {
        p_booking_id: booking.id,
        p_amount_paise: amountPaise,
        p_payment_method: method,
        p_payment_reference: reference.trim(),
        p_payment_date: date,
        p_payment_stage: stage,
        p_notes: notes.trim() || null,
        p_allow_adjustment: allowAdj,
        p_idempotency_key: idempotencyKey,
      });
      if (error) throw new Error(error.message);
      if (!data?.ok) throw new Error(data?.error || 'Could not record payment.');

      const updatedPayments = [
        ...payments,
        {
          payment_date: date,
          payment_stage: stage,
          payment_method: method,
          payment_reference: reference.trim(),
          verification_status: 'verified',
          amount_paise: amountPaise,
        },
      ];
      const pdf = generateBookingPdfDocument({
        documentKind: data.document_kind,
        bookingCode: booking.booking_code || booking.booking_ref,
        invoiceNumber: data.invoice_number,
        customerName: booking.full_name,
        customerEmail: booking.customer_email,
        contactPhone: booking.phone,
        trekName: booking.trek_name,
        departureDate: booking.trek_date,
        returnDate: booking.return_date,
        travellerCount: booking.party_size,
        totalAmountPaise: booking.total_amount_paise ?? booking.final_amount_paise ?? 0,
        taxRateBps: booking.tax_rate_bps || 0,
        taxAmountPaise: booking.tax_amount_paise || 0,
        totalPaidPaise: data.total_paid_paise,
        paymentStatus: data.payment_status,
        payments: updatedPayments,
        business,
      });

      const storagePath = `${booking.user_id || 'manual-customers'}/${booking.id}/${data.invoice_number}.pdf`;
      const up = await uploadPrivateBookingPdf({ storagePath, pdfBytes: pdf.bytes });
      if (up.ok) {
        const { error: docErr } = await supabase.from('booking_documents').insert({
          booking_id: booking.id,
          invoice_id: data.invoice_id,
          user_id: booking.user_id || null,
          document_kind: data.document_kind,
          storage_bucket: 'booking-documents',
          storage_path: storagePath,
          mime_type: 'application/pdf',
          file_size_bytes: pdf.bytes.byteLength,
        });
        if (docErr) toast(`Payment recorded, but PDF metadata save failed: ${docErr.message}`, 'error');
      }

      const tmpl = data.payment_status === 'fully_paid' || data.payment_status === 'paid'
        ? 'payment_final_receipt'
        : 'payment_advance_receipt';
      await supabase.functions.invoke('admin-secure-ops', {
        body: {
          action: 'send_booking_email',
          booking_id: booking.id,
          invoice_id: data.invoice_id,
          payment_id: data.payment_id,
          template_key: tmpl,
          idempotency_key: `pay_email:${data.payment_id}`,
          attachment: pdf.base64 ? { filename: pdf.fileName, contentBase64: pdf.base64 } : undefined,
        },
      }).catch(() => {});

      await queueGoogleSheetSyncPrep(supabase, {
        bookingId: booking.id,
        sheetRowKey: booking.booking_code || booking.booking_ref || booking.id,
        payloadSummary: { booking_code: booking.booking_code, amount_paise: amountPaise, payment_status: data.payment_status },
      });

      toast(`Verified payment recorded · Bill ${data.invoice_number}`);
      onSaved();
    } catch (error) {
      setErr(error?.message || 'Payment verification failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-cream/20 bg-base p-5 space-y-3.5 text-xs">
        <div className="flex justify-between items-center border-b border-cream/10 pb-2.5">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-ember font-bold">Record Verified Payment</div>
            <div className="font-mono font-bold text-sm">{booking.booking_code} — {booking.full_name || booking.customer_name}</div>
          </div>
          <button type="button" onClick={onClose} className="text-cream/60 hover:text-cream">Close</button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-cream/65 mb-1">Verified Amount (INR) *</label>
            <input type="number" min={1} step="0.01" value={amountInr} onChange={(e) => setAmountInr(e.target.value)} className="w-full h-9 px-2.5 rounded bg-cream/[0.04] border border-cream/15" />
          </div>
          <div>
            <label className="block text-cream/65 mb-1">Stage</label>
            <select value={stage} onChange={(e) => setStage(e.target.value)} className="w-full h-9 px-2 rounded bg-base border border-cream/15">
              <option value="advance">Advance</option>
              <option value="installment">Additional Payment</option>
              <option value="final">Final Settlement</option>
              <option value="adjustment">Adjustment</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-cream/65 mb-1">Method</label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="w-full h-9 px-2 rounded bg-base border border-cream/15">
              <option value="upi">UPI</option>
              <option value="bank_transfer">Bank Transfer</option>
              <option value="card">Card</option>
              <option value="cash">Cash</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-cream/65 mb-1">Payment Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full h-9 px-2 rounded bg-cream/[0.04] border border-cream/15" />
          </div>
        </div>

        <div>
          <label className="block text-cream/65 mb-1">Transaction / UTR Reference ID *</label>
          <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Mandatory reference to prevent duplicates" className="w-full h-9 px-2.5 rounded bg-cream/[0.04] border border-cream/15" />
        </div>

        <div>
          <label className="block text-cream/65 mb-1">Admin Verification Notes</label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-9 px-2.5 rounded bg-cream/[0.04] border border-cream/15" />
        </div>

        <label className="flex items-center gap-2 text-cream/75">
          <input type="checkbox" checked={allowAdj} onChange={(e) => setAllowAdj(e.target.checked)} />
          <span>Allow adjustment if exceeding outstanding balance</span>
        </label>

        {err && <p className="text-red-300 bg-red-500/10 border border-red-400/30 rounded p-2">{err}</p>}

        <button type="submit" disabled={busy} className="w-full py-2.5 rounded-xl bg-moss text-base font-bold">
          {busy ? 'Verifying & Issuing Receipt…' : 'Verify Payment & Send Receipt'}
        </button>
      </form>
    </div>
  );
}

function CancellationPanel({ cancellations, bookings, canMutate, business, onUpdated }) {
  const [active, setActive] = useState(null);
  const [decision, setDecision] = useState('approved');
  const [refundStatus, setRefundStatus] = useState('under_review');
  const [refundAmountInr, setRefundAmountInr] = useState('');
  const [refundRef, setRefundRef] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  async function processDecision(e) {
    e.preventDefault();
    if (!active || !canMutate) return;
    const bkForCheck = bookings.find((b) => b.id === active.booking_id);
    const parsedRefundInr = refundAmountInr === '' ? 0 : Number(refundAmountInr);
    if (!Number.isFinite(parsedRefundInr) || parsedRefundInr < 0) {
      toast('Refund amount must be a valid non-negative number.', 'error');
      return;
    }
    const amountPaise = refundAmountInr !== '' ? inrToPaise(parsedRefundInr) : 0;
    const paidCapPaise = Number(bkForCheck?.total_paid_paise ?? 0);
    if (bkForCheck && amountPaise > paidCapPaise) {
      toast(`Refund amount cannot exceed verified paid amount (₹${(paidCapPaise / 100).toLocaleString('en-IN')}).`, 'error');
      return;
    }
    if (active.status === 'approved' || active.status === 'rejected') {
      toast(`Cancellation request is already finalized (${active.status}).`, 'error');
      return;
    }
    if (decision === 'rejected' && ['approved', 'refund_processing', 'partially_refunded', 'refunded'].includes(refundStatus)) {
      toast('Rejected cancellations cannot use an approved or payout refund status.', 'error');
      return;
    }
    if (decision === 'rejected' && amountPaise > 0) {
      toast('Rejected cancellations must have a zero refund amount.', 'error');
      return;
    }
    if ((refundStatus === 'refunded' || refundStatus === 'partially_refunded') && amountPaise <= 0) {
      toast('Enter a positive refund amount before marking refunded or partially refunded.', 'error');
      return;
    }
    if ((refundStatus === 'refunded' || refundStatus === 'partially_refunded') && !refundRef.trim()) {
      toast('Enter a bank/UPI/Razorpay refund reference before marking refunded.', 'error');
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('admin_process_cancellation_refund', {
        p_cancellation_id: active.id,
        p_decision: decision,
        p_refund_status: refundStatus,
        p_refund_amount_paise: amountPaise,
        p_refund_reference: refundRef.trim() || null,
        p_refund_method: 'bank_transfer',
        p_policy_tier_key: 'manual_admin_review',
        p_notes: notes.trim() || null,
      });
      if (error) throw new Error(error.message);
      if (!data?.ok) throw new Error(data?.error || 'Could not process cancellation');

      const bk = bookings.find((b) => b.id === active.booking_id);
      if (bk) {
        const pdf = generateBookingPdfDocument({
          documentKind: 'cancellation_refund',
          bookingCode: bk.booking_code || bk.booking_ref,
          invoiceNumber: data.invoice_number,
          customerName: bk.full_name,
          customerEmail: bk.customer_email,
          contactPhone: bk.phone,
          trekName: bk.trek_name,
          packageVariantLabel: bk.package_variant === 'without_transport'
            ? 'Without Transport'
            : bk.package_variant === 'with_transport'
              ? 'With Transport'
              : (bk.package_label || null),
          departureDate: bk.trek_date,
          travellerCount: bk.party_size,
          totalAmountPaise: bk.total_amount_paise ?? bk.final_amount_paise ?? 0,
          totalPaidPaise: bk.total_paid_paise ?? 0,
          cancellationReason: active.reason,
          cancellationStatus: decision,
          refundStatus,
          refundAmountPaise: amountPaise,
          refundReference: refundRef.trim(),
          business,
        });
        await supabase.functions.invoke('admin-secure-ops', {
          body: {
            action: 'send_booking_email',
            booking_id: bk.id,
            template_key: refundStatus === 'refunded' || refundStatus === 'partially_refunded' ? 'refund_status' : 'cancellation_status',
            cancellation_status: decision,
            refund_status: refundStatus,
            refund_amount_paise: amountPaise,
            refund_reference: refundRef.trim(),
            invoice_number: data.invoice_number,
            idempotency_key: `canc_dec:${active.id}:${decision}:${refundStatus}`,
            attachment: pdf.base64 ? { filename: pdf.fileName, contentBase64: pdf.base64 } : undefined,
          },
        }).catch(() => {});
      }

      toast(`Cancellation ${decision} · Refund ${refundStatus}`);
      setActive(null);
      onUpdated();
    } catch (err) {
      toast(err?.message || 'Action failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <TableCard title="Customer Cancellation Requests & Policy Review">
      {!CANCELLATION_POLICY.approved && (
        <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100">
          <strong>Policy Safeguard:</strong> Percentage cancellation tiers are unapproved (<code>CANCELLATION_POLICY.approved = false</code>). Enter manual verified refund amounts only after business approval.
        </div>
      )}

      {cancellations.length === 0 ? (
        <EmptyState text="No cancellation requests submitted." />
      ) : (
        <div className="space-y-2.5 text-xs">
          {cancellations.map((c) => {
            const bk = bookings.find((b) => b.id === c.booking_id);
            return (
              <div key={c.id} className="rounded-xl border border-cream/15 bg-cream/[0.02] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-semibold">
                    <span className="font-mono text-ember">{bk?.booking_code || bk?.booking_ref || c.booking_id?.slice(0, 8)}</span> · {bk?.full_name || 'Customer'}
                  </div>
                  <div className="text-cream/65 mt-0.5">Reason: {c.reason}</div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill status={c.status} />
                  {canMutate && (
                    <button
                      type="button"
                      onClick={() => setActive(c)}
                      className="px-3 py-1.5 rounded-lg bg-ember text-base font-bold text-[11px]"
                    >
                      Review / Refund
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {active && (
        <form onSubmit={processDecision} className="mt-4 rounded-xl border border-ember/40 bg-base p-4 space-y-3 text-xs">
          <div className="font-bold text-sm">Process Cancellation ({active.reason})</div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <select value={decision} onChange={(e) => setDecision(e.target.value)} className="h-9 px-2 rounded bg-cream/[0.04] border border-cream/15">
              <option value="under_review">Under Review</option>
              <option value="approved">Approve Cancellation</option>
              <option value="rejected">Reject Request</option>
            </select>
            <select value={refundStatus} onChange={(e) => setRefundStatus(e.target.value)} className="h-9 px-2 rounded bg-cream/[0.04] border border-cream/15">
              <option value="requested">Requested</option>
              <option value="under_review">Under Review</option>
              <option value="approved">Approved (Zero / Pending Payout)</option>
              <option value="refund_processing">Refund Processing</option>
              <option value="partially_refunded">Partially Refunded</option>
              <option value="refunded">Fully Refunded</option>
              <option value="rejected">No Refund / Rejected</option>
            </select>
            <input type="number" min={0} step="0.01" placeholder="Refund Amount (INR)" value={refundAmountInr} onChange={(e) => setRefundAmountInr(e.target.value)} className="h-9 px-2.5 rounded bg-cream/[0.04] border border-cream/15" />
            <input placeholder="Bank / Refund Ref" value={refundRef} onChange={(e) => setRefundRef(e.target.value)} className="h-9 px-2.5 rounded bg-cream/[0.04] border border-cream/15" />
          </div>
          <input placeholder="Finance approval notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full h-9 px-2.5 rounded bg-cream/[0.04] border border-cream/15" />
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="px-4 py-2 rounded bg-moss text-base font-bold">
              {busy ? 'Saving…' : 'Save Decision & Statement'}
            </button>
            <button type="button" onClick={() => setActive(null)} className="px-4 py-2 rounded border border-cream/20">Cancel</button>
          </div>
        </form>
      )}
    </TableCard>
  );
}

function KpiCard({ label, value, accent = 'text-cream' }) {
  return (
    <div className="rounded-xl border border-cream/10 bg-cream/[0.03] px-4 py-3">
      <div className="text-[10.5px] uppercase tracking-[0.14em] text-cream/55">{label}</div>
      <div className={`text-lg font-bold mt-1 tabular-nums ${accent}`}>{value}</div>
    </div>
  );
}

function TableCard({ title, children }) {
  return (
    <div className="rounded-2xl border border-cream/15 bg-cream/[0.02] p-4 sm:p-5">
      <h3 className="text-sm font-bold text-cream mb-3.5">{title}</h3>
      {children}
    </div>
  );
}

function EmptyState({ text }) {
  return <p className="text-xs text-cream/55 py-6 text-center">{text}</p>;
}

function StatusPill({ status }) {
  const s = String(status || 'unknown').toLowerCase();
  const cls =
    s === 'confirmed' || s === 'paid' || s === 'completed' || s === 'sent' || s === 'verified' || s === 'refunded'
      ? 'bg-moss/15 text-moss border-moss/35'
      : s === 'cancelled' || s === 'failed' || s === 'rejected'
      ? 'bg-red-500/15 text-red-300 border-red-400/35'
      : 'bg-amber-500/15 text-amber-200 border-amber-400/35';
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full border text-[10.5px] font-semibold capitalize ${cls}`}>
      {s.replace(/_/g, ' ')}
    </span>
  );
}

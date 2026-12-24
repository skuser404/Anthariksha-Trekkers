import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, Calculator, PlusCircle, FileText, Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabase.js';
import { formatPaise, inrToPaise } from '../../lib/pricing.js';
import { TREKS } from '../../data/trekCatalog.js';
import { generateBookingPdfDocument, triggerPdfDownload } from '../../lib/pdfDocument.js';
import { uploadPrivateBookingPdf } from '../../lib/bookingService.js';
import { queueGoogleSheetSyncPrep } from '../../lib/integrations.js';
import { toast } from '../editors/_shared.jsx';
import { CUSTOM_TRIP, catalogueForTickets, ticketTrip, newRequestId, explainTicketError } from '../../lib/ticketPayload.js';

const emptyTicket = {
  enquiry_id: '',
  user_id: '',
  customer_name: '',
  customer_email: '',
  customer_phone: '',
  trek_id: TREKS[0]?.id || '',
  trek_name: TREKS[0]?.name || '',
  trek_date: '',
  return_date: '',
  traveller_count: 1,
  pickup_point: '',
  status: 'confirmed',
  special_requests: '',
  total_amount_inr: TREKS[0]?.priceInr ? String(TREKS[0].priceInr) : '',
  advance_received_inr: '',
  additional_payment_inr: '',
  currency: 'INR',
  payment_method: 'upi',
  payment_reference: '',
  payment_date: new Date().toISOString().slice(0, 10),
  allow_adjustment: false,
  apply_configured_tax: false,
  admin_notes: '',
};

export default function TicketCreationForm({
  preselectedEnquiry = null,
  customers = [],
  treks = [],
  businessConfig = null,
  canMutate = true,
  onCreated,
  onClearEnquiry,
}) {
  // bookings.trek_id references treks(id): offer database trips when they loaded (CD-01).
  const catalogList = useMemo(() => catalogueForTickets(TREKS, treks).list, [treks]);

  const [form, setForm] = useState(emptyTicket);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [lastResult, setLastResult] = useState(null);
  const [sendEmailNow, setSendEmailNow] = useState(true);
  // One request id per ticket, kept across retries so a resend after a lost response returns the
  // same booking instead of creating a second one. Renewed after success or a new enquiry.
  const [requestId, setRequestId] = useState(() => newRequestId());

  // Keep the selected trip in step with the list shown (the default comes from the bundled list).
  useEffect(() => {
    if (!catalogList.length) return;
    setForm((p) => (p.trek_id === CUSTOM_TRIP || catalogList.some((t) => t.id === p.trek_id)
      ? p
      : { ...p, trek_id: catalogList[0].id, trek_name: catalogList[0].name }));
  }, [catalogList]);

  useEffect(() => {
    if (!preselectedEnquiry) return;
    setRequestId(newRequestId());
    const matchedTrek = catalogList.find(
      (t) => t.id === preselectedEnquiry.trek_id || t.name.toLowerCase() === String(preselectedEnquiry.trek_name || '').toLowerCase()
    );
    // An enquiry with no catalogue trip is a custom trip: keep its trip name.
    const customTrip = !matchedTrek && !preselectedEnquiry.trek_id;
    // Prefer the authoritative server quote stored on the enquiry (never overwrite a
    // Without-Transport enquiry quote with the catalogue With-Transport price).
    const quotedTotalInr =
      preselectedEnquiry.quote_final_paise != null && Number(preselectedEnquiry.quote_final_paise) > 0
        ? String((Number(preselectedEnquiry.quote_final_paise) / 100).toFixed(Number(preselectedEnquiry.quote_final_paise) % 100 === 0 ? 0 : 2))
        : '';
    const estTotal = quotedTotalInr || (
      preselectedEnquiry.package_variant !== 'without_transport' && matchedTrek?.priceInr && preselectedEnquiry.traveller_count
        ? String(Number(matchedTrek.priceInr) * Number(preselectedEnquiry.traveller_count))
        : ''
    );

    setForm((prev) => ({
      ...prev,
      enquiry_id: preselectedEnquiry.id,
      user_id: preselectedEnquiry.user_id || '',
      customer_name: preselectedEnquiry.customer_name || '',
      customer_email: preselectedEnquiry.customer_email || '',
      customer_phone: preselectedEnquiry.contact_phone || '',
      trek_id: customTrip ? CUSTOM_TRIP : matchedTrek?.id || preselectedEnquiry.trek_id || '',
      trek_name: customTrip ? preselectedEnquiry.trek_name || '' : matchedTrek?.name || preselectedEnquiry.trek_name || '',
      trek_date: preselectedEnquiry.departure_date ? String(preselectedEnquiry.departure_date).slice(0, 10) : '',
      traveller_count: Number(preselectedEnquiry.traveller_count || 1),
      pickup_point: preselectedEnquiry.pickup_location || '',
      special_requests: preselectedEnquiry.special_requests || '',
      total_amount_inr: estTotal || (preselectedEnquiry.package_variant === 'without_transport' ? '' : prev.total_amount_inr),
      admin_notes: `Converted from Enquiry ${preselectedEnquiry.enquiry_ref}${preselectedEnquiry.package_variant ? ` (${preselectedEnquiry.package_variant === 'without_transport' ? 'Without Transport' : 'With Transport'})` : ''}`,
    }));
    setError('');
  }, [preselectedEnquiry, catalogList]);

  const taxConfigured = Boolean(businessConfig?.tax_enabled && Number(businessConfig?.tax_rate_bps || 0) > 0);
  const totalBasePaise = inrToPaise(Number(form.total_amount_inr || 0));
  // Server `admin_create_ticket` unconditionally applies configured tax when tax_enabled && tax_rate_bps > 0,
  // so preview math and PDF must match the authoritative DB ledger rather than an unchecked toggle.
  const taxRateBps = taxConfigured ? Number(businessConfig.tax_rate_bps || 0) : 0;
  const taxAmountPaise = Math.round((totalBasePaise * taxRateBps) / 10000);
  const advancePaise = inrToPaise(Number(form.advance_received_inr || 0));
  const additionalPaise = inrToPaise(Number(form.additional_payment_inr || 0));
  const totalPaidPaise = advancePaise + additionalPaise;
  const grandTotalPaise = totalBasePaise + taxAmountPaise;
  const outstandingPaise = Math.max(0, grandTotalPaise - totalPaidPaise);

  function selectCustomer(userId) {
    const found = customers.find((c) => c.id === userId);
    if (!found) {
      setForm((p) => ({ ...p, user_id: '' }));
      return;
    }
    setForm((p) => ({
      ...p,
      user_id: found.id,
      customer_name: found.full_name || p.customer_name,
      customer_email: found.email || p.customer_email,
      customer_phone: found.phone || p.customer_phone,
    }));
  }

  function selectTrek(trekId) {
    if (trekId === CUSTOM_TRIP) {
      setForm((p) => ({ ...p, trek_id: CUSTOM_TRIP, trek_name: '' }));
      return;
    }
    const found = catalogList.find((t) => t.id === trekId);
    setForm((p) => ({
      ...p,
      trek_id: trekId,
      trek_name: found?.name || trekId,
      total_amount_inr:
        found?.priceInr && p.traveller_count
          ? String(Number(found.priceInr) * Number(p.traveller_count || 1))
          : p.total_amount_inr,
    }));
  }

  async function handleSubmit(ev) {
    ev.preventDefault();
    if (!canMutate) {
      setError('Read-only administrator roles cannot create booking tickets.');
      return;
    }
    setError('');

    if (form.customer_name.trim().length < 2) return setError('Customer name is required.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.customer_email.trim())) return setError('Valid customer email is required.');
    if (!form.customer_phone.trim()) return setError('Customer contact phone is required.');
    const trip = ticketTrip(form, catalogList);
    if (trip.error) return setError(trip.error);
    if (!form.trek_date) return setError('Departure date is required.');
    if (form.return_date && form.return_date < form.trek_date) return setError('Return date cannot precede departure date.');
    if ([totalBasePaise, advancePaise, additionalPaise].some((n) => !Number.isFinite(n) || n < 0)) {
      return setError('Booking and payment amounts cannot be negative.');
    }
    if (totalBasePaise <= 0) return setError('Total booking amount must be greater than zero.');
    if (totalPaidPaise > grandTotalPaise && !form.allow_adjustment) {
      return setError('Verified payments exceed total amount. Check "Allow authorised adjustment" to record deliberately.');
    }
    if (totalPaidPaise > 0 && !form.payment_reference.trim()) {
      return setError('Payment reference / transaction ID is mandatory whenever a received payment is recorded.');
    }

    setBusy(true);
    try {
      const idempotencyKey = requestId;

      const payload = {
        source_enquiry_id: form.enquiry_id || null,
        user_id: form.user_id || null,
        customer_name: form.customer_name.trim(),
        customer_email: form.customer_email.trim().toLowerCase(),
        contact_phone: form.customer_phone.trim(),
        trek_id: trip.trek_id,
        trek_name: trip.trek_name,
        departure_date: form.trek_date,
        return_date: form.return_date || null,
        party_size: Number(form.traveller_count || 1),
        pickup_location: form.pickup_point.trim() || null,
        trip_status: form.status === 'pending' ? 'contacted' : form.status,
        special_instructions: form.special_requests.trim() || null,
        total_amount_paise: totalBasePaise,
        tax_rate_bps: taxRateBps,
        tax_amount_paise: taxAmountPaise,
        tax_label: taxRateBps > 0 ? businessConfig?.tax_label || 'Tax' : null,
        advance_amount_paise: advancePaise,
        additional_paid_paise: additionalPaise,
        currency: form.currency,
        payment_method: form.payment_method,
        payment_reference: form.payment_reference.trim() || null,
        payment_date: form.payment_date || null,
        allow_overpayment_adjustment: form.allow_adjustment,
        admin_notes: form.admin_notes.trim() || null,
        client_request_id: idempotencyKey,
      };

      const { data, error: rpcErr } = await supabase.rpc('admin_create_ticket', { p_payload: payload });
      if (rpcErr) throw new Error(explainTicketError(rpcErr, { custom: trip.custom }));
      if (!data?.ok) throw new Error(data?.error || 'Could not create ticket.');

      const variantLabel = preselectedEnquiry?.package_variant === 'without_transport'
        ? 'Without Transport'
        : preselectedEnquiry?.package_variant === 'with_transport'
          ? 'With Transport'
          : null;
      const resolvedTaxRateBps = data.tax_rate_bps != null ? Number(data.tax_rate_bps) : taxRateBps;
      const resolvedTaxAmountPaise = data.tax_amount_paise != null ? Number(data.tax_amount_paise) : taxAmountPaise;
      const resolvedTaxLabel = data.tax_label || payload.tax_label;
      // Generate authoritative PDF matching payment state & server-computed tax
      const pdfResult = generateBookingPdfDocument({
        documentKind: data.document_kind,
        bookingCode: data.booking_code,
        invoiceNumber: data.invoice_number,
        customerName: payload.customer_name,
        customerEmail: payload.customer_email,
        contactPhone: payload.contact_phone,
        trekName: payload.trek_name,
        packageVariantLabel: variantLabel,
        departureDate: payload.departure_date,
        returnDate: payload.return_date,
        travellerCount: payload.party_size,
        pickupLocation: payload.pickup_location,
        transportPref: preselectedEnquiry?.transport_pref || (preselectedEnquiry?.package_variant === 'without_transport' ? 'self_arrival' : undefined),
        totalAmountPaise: totalBasePaise,
        taxRateBps: resolvedTaxRateBps,
        taxAmountPaise: resolvedTaxAmountPaise,
        taxLabel: resolvedTaxLabel,
        totalPaidPaise: data.total_paid_paise,
        paymentStatus: data.payment_status,
        currency: payload.currency,
        payments:
          data.total_paid_paise > 0
            ? [
                {
                  payment_date: payload.payment_date,
                  payment_stage: data.payment_status === 'fully_paid' ? 'final' : 'advance',
                  payment_method: payload.payment_method,
                  payment_reference: payload.payment_reference,
                  verification_status: 'verified',
                  amount_paise: data.total_paid_paise,
                },
              ]
            : [],
        business: businessConfig,
      });

      const storagePath = `${payload.user_id || 'manual-customers'}/${data.booking_id}/${data.invoice_number}.pdf`;
      const up = await uploadPrivateBookingPdf({ storagePath, pdfBytes: pdfResult.bytes });
      if (up.ok) {
        const { error: docErr } = await supabase.from('booking_documents').insert({
          booking_id: data.booking_id,
          invoice_id: data.invoice_id,
          user_id: payload.user_id || null,
          document_kind: data.document_kind,
          storage_bucket: 'booking-documents',
          storage_path: storagePath,
          mime_type: 'application/pdf',
          file_size_bytes: pdfResult.bytes.byteLength,
        });
        if (docErr) toast(`Ticket created, but PDF metadata save failed: ${docErr.message}`, 'error');
      }

      if (sendEmailNow) {
        const templateKey =
          data.document_kind === 'final_receipt'
            ? 'payment_final_receipt'
            : data.document_kind === 'advance_receipt'
            ? 'payment_advance_receipt'
            : 'booking_confirmation';
        await supabase.functions.invoke('admin-secure-ops', {
          body: {
            action: 'send_booking_email',
            booking_id: data.booking_id,
            invoice_id: data.invoice_id,
            template_key: templateKey,
            idempotency_key: `ticket_init:${data.booking_id}:${data.invoice_id}`,
            attachment: pdfResult.base64 ? { filename: pdfResult.fileName, contentBase64: pdfResult.base64 } : undefined,
          },
        }).catch((mailErr) => {
          toast(`Ticket created, but confirmation email failed: ${mailErr?.message || 'dispatch error'}`, 'warning');
        });
      }

      await queueGoogleSheetSyncPrep(supabase, {
        bookingId: data.booking_id,
        sheetRowKey: data.booking_code,
        payloadSummary: {
          booking_code: data.booking_code,
          invoice_number: data.invoice_number,
          trek_name: payload.trek_name,
          total_amount_paise: totalBasePaise,
        },
      });

      setLastResult({ ...data, pdfResult });
      toast(`Ticket ${data.booking_code} & Bill ${data.invoice_number} created`);
      setForm(emptyTicket);
      setRequestId(newRequestId());
      onClearEnquiry?.();
      onCreated?.(data);
    } catch (err) {
      setError(err?.message || 'Failed to save booking ticket.');
      toast(err?.message || 'Ticket creation failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {preselectedEnquiry && (
        <div className="rounded-xl border border-ember/40 bg-ember/10 px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <span>
            Converting Enquiry <strong className="font-mono text-ember">{preselectedEnquiry.enquiry_ref}</strong> for{' '}
            <strong>{preselectedEnquiry.customer_name}</strong> ({preselectedEnquiry.trek_name})
            {preselectedEnquiry.package_variant && (
              <>
                {' · '}
                <strong className="px-1.5 py-0.5 rounded bg-cream/15 text-cream text-[10.5px]">
                  {preselectedEnquiry.package_variant === 'without_transport' ? 'Without Transport' : 'With Transport'}
                </strong>
              </>
            )}
            {preselectedEnquiry.quote_final_paise != null && (
              <>
                {' · Quote: '}<strong>{formatPaise(preselectedEnquiry.quote_final_paise)}</strong>
              </>
            )}
            .
          </span>
          <button type="button" onClick={onClearEnquiry} className="underline text-cream/70 hover:text-cream">
            Clear Prefill
          </button>
        </div>
      )}

      {lastResult && (
        <div className="rounded-xl border border-moss/40 bg-moss/15 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-semibold text-moss text-sm">
              <CheckCircle2 size={16} />
              <span>Ticket Issued: {lastResult.booking_code}</span>
            </div>
            <p className="text-cream/80">
              Invoice ID: <strong className="font-mono">{lastResult.invoice_number}</strong> · Payment Status:{' '}
              <strong>{lastResult.payment_status}</strong> · Outstanding: <strong>{formatPaise(lastResult.outstanding_paise)}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => triggerPdfDownload(lastResult.pdfResult)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cream text-base font-semibold hover:bg-cream/90"
          >
            <FileText size={14} /> Download PDF
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-2xl border border-cream/15 bg-cream/[0.03] overflow-hidden">
        {/* Excel-style Grid Sections */}
        <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-cream/10">
          {/* Column 1: Customer Details */}
          <div className="p-4 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-ember">1. Customer Details</div>
            <div>
              <label className="block text-[11px] text-cream/60 mb-1">Registered Customer Lookup (optional)</label>
              <select
                value={form.user_id}
                onChange={(e) => selectCustomer(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15 text-xs text-cream"
              >
                <option value="">-- Enter Manually / External Walk-In --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name || c.email || c.id.slice(0, 8)} ({c.email || c.phone || 'registered'})
                  </option>
                ))}
              </select>
            </div>
            <GridInput label="Customer Name *" value={form.customer_name} onChange={(v) => setForm({ ...form, customer_name: v })} />
            <GridInput label="Customer Email *" type="email" value={form.customer_email} onChange={(v) => setForm({ ...form, customer_email: v })} />
            <GridInput label="Contact Number *" value={form.customer_phone} onChange={(v) => setForm({ ...form, customer_phone: v })} />
            <GridInput label="Customer Account ID (UUID if registered)" value={form.user_id} onChange={(v) => setForm({ ...form, user_id: v })} readOnly={Boolean(preselectedEnquiry?.user_id)} />
          </div>

          {/* Column 2: Trip Details */}
          <div className="p-4 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-ember">2. Trip Details</div>
            <div>
              <label className="block text-[11px] text-cream/60 mb-1">Trek / Package (Live Catalogue) *</label>
              <select
                value={form.trek_id}
                onChange={(e) => selectTrek(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-base border border-cream/15 text-xs text-cream"
              >
                {catalogList.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} {t.priceInr ? `(₹${t.priceInr})` : ''}
                  </option>
                ))}
                <option value={CUSTOM_TRIP}>Custom trip (not in the catalogue)…</option>
              </select>
            </div>
            {form.trek_id === CUSTOM_TRIP && (
              <GridInput
                label="Custom trip name * (3–160 characters)"
                value={form.trek_name}
                onChange={(v) => setForm({ ...form, trek_name: v })}
              />
            )}
            <div className="grid grid-cols-2 gap-2">
              <GridInput label="Departure Date *" type="date" value={form.trek_date} onChange={(v) => setForm({ ...form, trek_date: v })} />
              <GridInput label="Return Date" type="date" value={form.return_date} onChange={(v) => setForm({ ...form, return_date: v })} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <GridInput label="Travellers *" type="number" min={1} max={100} value={form.traveller_count} onChange={(v) => setForm({ ...form, traveller_count: Number(v || 1) })} />
              <div>
                <label className="block text-[11px] text-cream/60 mb-1">Trip Status *</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full h-9 px-2 rounded-lg bg-base border border-cream/15 text-xs text-cream"
                >
                  <option value="confirmed">Confirmed</option>
                  <option value="pending">Awaiting Confirmation</option>
                </select>
              </div>
            </div>
            <GridInput label="Pickup Point" value={form.pickup_point} onChange={(v) => setForm({ ...form, pickup_point: v })} />
            <div>
              <label className="block text-[11px] text-cream/60 mb-1">Special Instructions</label>
              <textarea
                rows={2}
                value={form.special_requests}
                onChange={(e) => setForm({ ...form, special_requests: e.target.value })}
                className="w-full p-2 rounded-lg bg-base border border-cream/15 text-xs text-cream"
              />
            </div>
          </div>

          {/* Column 3: Financial Details */}
          <div className="p-4 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-ember">3. Financial &amp; Payment Verification</div>
            <div className="grid grid-cols-2 gap-2">
              <GridInput label="Total Booking Amount (INR) *" type="number" min={0} step="0.01" value={form.total_amount_inr} onChange={(v) => setForm({ ...form, total_amount_inr: v })} />
              <GridInput label="Currency" value={form.currency} onChange={(v) => setForm({ ...form, currency: v.toUpperCase() })} />
            </div>

            {taxConfigured ? (
              <div className="flex items-center justify-between gap-2 text-xs text-cream/85 bg-cream/[0.04] p-2 rounded-lg border border-cream/10">
                <span>Configured {businessConfig.tax_label} ({(businessConfig.tax_rate_bps / 100).toFixed(2)}%)</span>
                <span className="text-[10.5px] font-semibold text-moss">Applied automatically by ledger</span>
              </div>
            ) : (
              <div className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-400/20 rounded-lg px-2.5 py-1.5">
                Taxes / GST hidden: disabled until business tax settings are confirmed.
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <GridInput label="Advance Received (INR)" type="number" min={0} step="0.01" value={form.advance_received_inr} onChange={(v) => setForm({ ...form, advance_received_inr: v })} />
              <GridInput label="Additional Payment (INR)" type="number" min={0} step="0.01" value={form.additional_payment_inr} onChange={(v) => setForm({ ...form, additional_payment_inr: v })} />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-cream/60 mb-1">Payment Method</label>
                <select
                  value={form.payment_method}
                  onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                  className="w-full h-9 px-2 rounded-lg bg-base border border-cream/15 text-xs text-cream"
                >
                  <option value="upi">Verified UPI</option>
                  <option value="bank_transfer">Bank Transfer (NEFT/IMPS)</option>
                  <option value="card">POS / Card</option>
                  <option value="cash">Cash Receipt</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <GridInput label="Payment Received Date" type="date" value={form.payment_date} onChange={(v) => setForm({ ...form, payment_date: v })} />
            </div>

            <GridInput
              label={`Payment Reference / UTR ${totalPaidPaise > 0 ? '*' : '(required if paid)'}`}
              value={form.payment_reference}
              onChange={(v) => setForm({ ...form, payment_reference: v })}
              placeholder="UTR / Bank / UPI Reference ID"
            />

            <div className="rounded-lg bg-base border border-cream/15 p-2.5 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-semibold text-cream/70">
                <Calculator size={13} className="text-ember" /> Auto-Calculated Ledger
              </div>
              <div className="flex justify-between">
                <span className="text-cream/60">Grand Total:</span>
                <span className="font-mono">{formatPaise(grandTotalPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-cream/60">Verified Received:</span>
                <span className="font-mono text-moss">{formatPaise(totalPaidPaise)}</span>
              </div>
              <div className="flex justify-between border-t border-cream/10 pt-1 font-bold">
                <span>Outstanding Balance:</span>
                <span className="font-mono text-ember">{formatPaise(outstandingPaise)}</span>
              </div>
            </div>

            <label className="flex items-center gap-2 text-[11px] text-cream/75">
              <input
                type="checkbox"
                checked={form.allow_adjustment}
                onChange={(e) => setForm({ ...form, allow_adjustment: e.target.checked })}
              />
              <span>Allow authorised adjustment (if verified payment exceeds booking total)</span>
            </label>

            <GridInput label="Internal Admin Notes" value={form.admin_notes} onChange={(v) => setForm({ ...form, admin_notes: v })} />
          </div>
        </div>

        {error && (
          <div className="mx-4 my-3 rounded-lg border border-red-400/35 bg-red-500/10 px-3 py-2 text-xs text-red-200 flex items-center gap-2">
            <AlertTriangle size={14} /> {error}
          </div>
        )}

        <div className="px-4 py-3 bg-base/60 border-t border-cream/10 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-cream/80">
            <input
              type="checkbox"
              checked={sendEmailNow}
              onChange={(e) => setSendEmailNow(e.target.checked)}
            />
            <span>Generate PDF &amp; dispatch Booking Confirmation / Receipt Email automatically</span>
          </label>

          <button
            type="submit"
            disabled={busy || !canMutate}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-ember text-base font-bold text-xs hover:bg-ember/90 disabled:opacity-50"
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <PlusCircle size={15} />}
            <span>{busy ? 'Issuing Backend Booking & Bill ID…' : 'Issue Official Booking & Bill ID'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

function GridInput({ label, value, onChange, type = 'text', readOnly = false, placeholder = '', min, step }) {
  return (
    <div>
      <label className="block text-[11px] text-cream/60 mb-1">{label}</label>
      <input
        type={type}
        value={value}
        min={min}
        step={step}
        readOnly={readOnly}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full h-9 px-2.5 rounded-lg border border-cream/15 text-xs text-cream outline-none focus:border-ember ${
          readOnly ? 'bg-cream/[0.04] text-cream/60' : 'bg-base'
        }`}
      />
    </div>
  );
}

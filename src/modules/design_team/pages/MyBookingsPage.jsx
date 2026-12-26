import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  CalendarCheck,
  Compass,
  Users,
  MapPin,
  ArrowRight,
  AlertCircle,
  Phone,
  MessageCircle,
  ReceiptText,
  FileDown,
  XCircle,
  CheckCircle2,
} from 'lucide-react';
import { PageHero, Container, EmptyState, ButtonLink, LoadingState, Badge } from '../../../design/primitives.jsx';
import Modal from '../../../design/Modal.jsx';
import DriveImage from '../../../components/DriveImage.jsx';
import MyTrekReviews from '../../../components/reviews/MyTrekReviews.jsx';
import { useSession } from '../../../lib/auth.js';
import { useCatalog, findExperience } from '../../../lib/catalog.js';
import { bucketCustomerRecords, fetchMyBookings } from '../../../lib/customer.js';
import { formatPaise } from '../../../lib/pricing.js';
import { generateBookingPdfDocument, generateCompletionCertificatePdf, triggerPdfDownload } from '../../../lib/pdfDocument.js';
import {
  fetchBusinessBillingConfig,
  getSignedBookingDocumentUrl,
  submitCustomerCancellationRequest,
} from '../../../lib/bookingService.js';
import { buildWhatsAppEnquiryUrl, PAYMENT_GATEWAY_STATUS } from '../../../lib/integrations.js';
import { resolveInvoiceDocumentLabel } from '../../../lib/googleIntegrations.js';
import { CONTACT } from '../header/navConfig.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

const fmtDate = (iso) => {
  if (!iso) return 'Flexible';
  try {
    return new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
};

const fmtCreated = (iso) => {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
};

const STATUS_META = {
  confirmed: { label: 'Confirmed Booking', tone: 'success' },
  completed: { label: 'Completed Trek', tone: 'success' },
  contacted: { label: 'Coordinator Contacted', tone: 'sky' },
  pending: { label: 'Awaiting Confirmation', tone: 'warning' },
  new: { label: 'Pending Review', tone: 'warning' },
  pending_review: { label: 'Pending Admin Review', tone: 'warning' },
  converted_to_booking: { label: 'Converted to Booking', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'error' },
};

const PAYMENT_META = {
  enquiry: { label: 'Unpaid Enquiry', tone: 'neutral' },
  unpaid: { label: 'Unpaid', tone: 'warning' },
  advance_partial: { label: 'Advance Partially Paid', tone: 'sky' },
  advance_partially_paid: { label: 'Advance Partially Paid', tone: 'sky' },
  partially_paid: { label: 'Partially Paid', tone: 'sky' },
  fully_paid: { label: 'Fully Paid', tone: 'success' },
  paid: { label: 'Fully Paid', tone: 'success' },
  refund_pending: { label: 'Refund Pending', tone: 'warning' },
  partially_refunded: { label: 'Partially Refunded', tone: 'sky' },
  fully_refunded: { label: 'Fully Refunded', tone: 'sky' },
  refunded: { label: 'Fully Refunded', tone: 'sky' },
};

export default function MyBookingsPage() {
  usePageTitle('My Bookings');
  const { user } = useSession();
  const { experiences } = useCatalog();
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [error, setError] = useState(null);
  const [business, setBusiness] = useState(null);

  const [state, setState] = useState({
    bookings: [],
    enquiries: [],
    payments: [],
    invoices: [],
    documents: [],
    cancellations: [],
    refunds: [],
    communications: [],
    certificates: [],
  });
  const [selected, setSelected] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelNotes, setCancelNotes] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [res, biz] = await Promise.all([fetchMyBookings(user), fetchBusinessBillingConfig()]);
    setBusiness(biz);
    setState({
      bookings: res.bookings,
      enquiries: res.enquiries,
      payments: res.payments,
      invoices: res.invoices,
      documents: res.documents,
      cancellations: res.cancellations,
      refunds: res.refunds,
      communications: res.communications || [],
      certificates: res.certificates || [],
    });
    setMigrationPending(res.migrationPending);
    setError(res.error);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    load();
    const onCreated = () => load();
    window.addEventListener('anth:booking-created', onCreated);
    return () => window.removeEventListener('anth:booking-created', onCreated);
  }, [load]);

  const buckets = useMemo(
    () => bucketCustomerRecords(state.bookings, state.enquiries),
    [state.bookings, state.enquiries]
  );

  async function downloadBookingPdf(booking, kindOverride = null) {
    const inv = state.invoices.find((i) => i.booking_id === booking.id);
    const doc = state.documents.find((d) => d.booking_id === booking.id);
    if (doc?.storage_path && !kindOverride) {
      const signedUrl = await getSignedBookingDocumentUrl(doc.storage_path, 180);
      if (signedUrl) {
        window.open(signedUrl, '_blank', 'noopener,noreferrer');
        return;
      }
    }
    const bkPayments = state.payments.filter(
      (p) => p.booking_id === booking.id && p.verification_status === 'verified'
    );
    const variantLabel = booking.package_variant === 'without_transport'
      ? 'Without Transport'
      : booking.package_variant === 'with_transport'
        ? 'With Transport'
        : (booking.package_label || null);
    const pdf = generateBookingPdfDocument({
      documentKind: kindOverride || inv?.document_kind || ((booking.payment_status === 'paid' || booking.payment_status === 'fully_paid') ? 'final_receipt' : booking.total_paid_paise > 0 ? 'advance_receipt' : 'booking_confirmation'),
      bookingCode: booking.booking_code || booking.booking_ref || booking.id.slice(0, 8),
      invoiceNumber: inv?.invoice_number || doc?.storage_path?.split('/').pop() || 'DRAFT',
      customerName: booking.full_name,
      customerEmail: booking.customer_email || user?.email || '',
      contactPhone: booking.phone,
      trekName: booking.trek_name || booking.trek_id,
      packageVariantLabel: variantLabel,
      departureDate: booking.trek_date,
      returnDate: booking.return_date,
      travellerCount: booking.party_size || 1,
      pickupLocation: booking.pickup_location,
      totalAmountPaise: booking.total_amount_paise ?? booking.final_amount_paise ?? 0,
      taxRateBps: booking.tax_rate_bps || 0,
      taxAmountPaise: booking.tax_amount_paise || 0,
      totalPaidPaise: booking.total_paid_paise || 0,
      paymentStatus: booking.payment_status || 'unpaid',
      payments: bkPayments,
      business,
    });
    triggerPdfDownload(pdf);
  }

  function downloadEnquiryPdf(enq) {
    const variantLabel = enq.package_variant === 'without_transport'
      ? 'Without Transport'
      : enq.package_variant === 'with_transport'
        ? 'With Transport'
        : (enq.package_label || null);
    const pdf = generateBookingPdfDocument({
      documentKind: 'enquiry_ack',
      enquiryRef: enq.enquiry_ref,
      customerName: enq.customer_name,
      customerEmail: enq.customer_email,
      contactPhone: enq.contact_phone,
      trekName: enq.trek_name,
      packageVariantLabel: variantLabel,
      departureDate: enq.departure_date,
      travellerCount: enq.traveller_count,
      pickupLocation: enq.pickup_location,
      accommodationPref: enq.accommodation_pref,
      transportPref: enq.transport_pref,
      totalAmountPaise: enq.quote_final_paise != null ? Number(enq.quote_final_paise) : 0,
      paymentStatus: 'unpaid',
      business,
    });
    triggerPdfDownload(pdf);
  }

  async function handleCancellationSubmit(ev) {
    ev.preventDefault();
    if (!cancelTarget) return;
    if (cancelReason.trim().length < 5) {
      setCancelError('Please provide a short reason for your cancellation request.');
      return;
    }
    setCancelBusy(true);
    setCancelError('');
    try {
      await submitCustomerCancellationRequest({
        bookingId: cancelTarget.id,
        reason: cancelReason,
        notes: cancelNotes,
      });
      setCancelTarget(null);
      setCancelReason('');
      setCancelNotes('');
      setActionMsg('Cancellation request submitted for coordinator review.');
      await load();
    } catch (err) {
      setCancelError(err?.message || 'Unable to submit cancellation request.');
    } finally {
      setCancelBusy(false);
    }
  }

  const bookingSections = [
    {
      key: 'upcoming',
      title: 'Confirmed & Active Bookings',
      hint: 'Admin-confirmed tickets, verified payment totals, and downloadable PDF invoices.',
      items: buckets.upcoming,
    },
    {
      key: 'pending',
      title: 'Awaiting Confirmation',
      hint: 'Manual tickets awaiting final coordinator confirmation.',
      items: buckets.pending,
    },
    {
      key: 'completed',
      title: 'Completed Treks',
      hint: 'Marked Completed explicitly by an Anthariksha Trekkers coordinator after the trek finishes.',
      items: buckets.completed,
    },
    {
      key: 'cancelled',
      title: 'Cancelled Bookings & Refunds',
      hint: 'Cancelled bookings and verified refund ledger statuses.',
      items: buckets.cancelled,
    },
  ];

  const isCompletelyEmpty = state.bookings.length === 0 && state.enquiries.length === 0;

  return (
    <>
      <PageHero
        eyebrow="Customer Account"
        title="My Bookings & Enquiries"
        subtitle="Track trek enquiries, confirmed Booking IDs, verified payments, private PDF invoices, completed treks, and cancellation requests."
      />

      <section className="py-12 sm:py-16">
        <Container>
          {actionMsg && (
            <div className="mb-6 rounded-card border border-emerald-500/35 bg-emerald-50 px-4 py-3 text-[13px] font-medium text-emerald-950 flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-700 shrink-0" />
              <span>{actionMsg}</span>
            </div>
          )}

          {loading ? (
            <LoadingState label="Loading your enquiries and booking history…" />
          ) : error ? (
            <EmptyState
              icon={AlertCircle}
              title="We couldn't load your bookings right now."
              actions={
                <button type="button" onClick={load} className="btn btn-primary btn-md">
                  Try again
                </button>
              }
            >
              {error.message || 'Please try again shortly.'}
            </EmptyState>
          ) : isCompletelyEmpty ? (
            <EmptyState
              icon={CalendarCheck}
              title="No enquiries or bookings yet."
              actions={
                <ButtonLink to="/experiences" variant="primary">
                  <Compass size={16} aria-hidden /> Explore Treks
                </ButtonLink>
              }
            >
              Select any trek and click Book / Enquire while signed in to submit an enquiry and track confirmed tickets here.
            </EmptyState>
          ) : (
            <div className="space-y-12">
              {!migrationPending && <MyTrekReviews user={user} experiences={experiences} />}

              {/* 1. Customer Booking Enquiries */}
              <div aria-labelledby="sec-enquiries">
                <div className="mb-4">
                  <h2 id="sec-enquiries" className="serif text-[24px] sm:text-[28px] font-medium text-forest-900">
                    Booking Enquiries
                    <span className="ml-2 text-[14px] font-sans font-bold text-mountain-600">
                      ({buckets.enquiries.length})
                    </span>
                  </h2>
                  <p className="text-[13.5px] text-muted">
                    Enquiries are NOT confirmed tickets or paid invoices until approved by our team. ({PAYMENT_GATEWAY_STATUS.statusLabel}.)
                  </p>
                </div>

                {buckets.enquiries.length === 0 ? (
                  <div className="rounded-card border border-dashed border-line bg-white/70 px-5 py-6 text-[13.5px] text-muted">
                    No standalone enquiries.
                  </div>
                ) : (
                  <ul className="grid md:grid-cols-2 gap-5">
                    {buckets.enquiries.map((enq) => {
                      const sm = STATUS_META[enq.status] || { label: enq.status, tone: 'neutral' };
                      const waLink = buildWhatsAppEnquiryUrl(CONTACT.whatsappNumber, {
                        enquiryRef: enq.enquiry_ref,
                        customerName: enq.customer_name,
                        trekName: enq.trek_name,
                        departureDate: enq.departure_date,
                        travellerCount: enq.traveller_count,
                        contactPhone: enq.contact_phone,
                      });
                      return (
                        <li key={enq.id} className="surface-card p-5 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[12px] font-mono font-bold text-mountain-700">{enq.enquiry_ref}</span>
                                {enq.package_variant && (
                                  <Badge tone="neutral">
                                    {enq.package_variant === 'without_transport' ? 'Without Transport' : 'With Transport'}
                                  </Badge>
                                )}
                              </div>
                              <h3 className="serif text-[20px] font-medium text-forest-900">{enq.trek_name}</h3>
                            </div>
                            <Badge tone={sm.tone}>{sm.label}</Badge>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[13px] text-charcoal">
                            <div>Departure: <strong>{fmtDate(enq.departure_date)}</strong></div>
                            <div>Travellers: <strong>{enq.traveller_count}</strong></div>
                            {enq.quote_final_paise != null && (
                              <div className="col-span-2">Server Quote: <strong>{formatPaise(enq.quote_final_paise)}</strong></div>
                            )}
                            <div className="col-span-2 text-muted text-[12px]">Submitted on {fmtCreated(enq.created_at)} · Unpaid Enquiry</div>
                          </div>
                          <div className="pt-2 border-t border-line flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => downloadEnquiryPdf(enq)}
                              className="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
                            >
                              <FileDown size={14} /> Enquiry PDF
                            </button>
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
                            >
                              <MessageCircle size={14} /> Continue on WhatsApp
                            </a>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* 2. Confirmed, Pending, Completed, Cancelled Booking Sections */}
              {bookingSections.map((sec) => (
                <div key={sec.key} aria-labelledby={`sec-${sec.key}`}>
                  <div className="mb-4">
                    <h2 id={`sec-${sec.key}`} className="serif text-[24px] sm:text-[28px] font-medium text-forest-900">
                      {sec.title}
                      <span className="ml-2 text-[14px] font-sans font-bold text-mountain-600">({sec.items.length})</span>
                    </h2>
                    <p className="text-[13.5px] text-muted">{sec.hint}</p>
                  </div>

                  {sec.items.length === 0 ? (
                    <div className="rounded-card border border-dashed border-line bg-white/70 px-5 py-6 text-[13.5px] text-muted">
                      No {sec.title.toLowerCase()}.
                    </div>
                  ) : (
                    <ul className="grid md:grid-cols-2 gap-5">
                      {sec.items.map((b) => {
                        const trek = findExperience(experiences, b.trek_id);
                        const statusMeta = STATUS_META[b.status] || { label: b.status, tone: 'neutral' };
                        const payMeta = PAYMENT_META[b.payment_status] || PAYMENT_META.unpaid;
                        const totalPaise = b.total_amount_paise ?? b.final_amount_paise ?? null;
                        const paidPaise = b.total_paid_paise ?? 0;
                        const outstandingPaise =
                          b.outstanding_paise ??
                          (totalPaise != null ? Math.max(0, Number(totalPaise) + Number(b.tax_amount_paise || 0) - paidPaise) : null);
                        const bookingCancels = state.cancellations.filter((c) => c.booking_id === b.id);
                        const bookingRefunds = state.refunds.filter((r) => r.booking_id === b.id);
                        const hasOpenCancel = bookingCancels.some((c) => c.status === 'requested' || c.status === 'under_review' || c.status === 'approved');
                        const refundByCancelId = new Map();
                        const standaloneRefunds = [];
                        for (const r of bookingRefunds) {
                          if (r.cancellation_id) {
                            const list = refundByCancelId.get(r.cancellation_id) || [];
                            list.push(r);
                            refundByCancelId.set(r.cancellation_id, list);
                          } else {
                            standaloneRefunds.push(r);
                          }
                        }
                        // One certificate per participant (staging step 92): list every issued one.
                        const certRows = b.status === 'completed'
                          ? state.certificates.filter((ct) => ct.booking_id === b.id && ct.status === 'issued')
                          : [];

                        return (
                          <li key={b.id} className="surface-card overflow-hidden flex flex-col">
                            <div className="flex gap-4 p-4 sm:p-5 border-b border-line">
                              <div className="relative h-24 w-28 shrink-0 overflow-hidden rounded-field bg-forest-900">
                                <DriveImage
                                  src={trek?.image || '/images/web/ridge-peak-1600.webp'}
                                  alt={b.trek_name || trek?.title || b.trek_id}
                                  className="h-full w-full object-cover"
                                  sizes="120px"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                                  <Badge tone={payMeta.tone}>{payMeta.label}</Badge>
                                  {b.package_variant && (
                                    <Badge tone="neutral">
                                      {b.package_variant === 'without_transport' ? 'Without Transport' : 'With Transport'}
                                    </Badge>
                                  )}
                                </div>
                                <h3 className="serif mt-1.5 text-[20px] font-medium text-forest-900 truncate">
                                  {b.trek_name || trek?.title || b.trek_id}
                                </h3>
                                <div className="mt-1 text-[12px] font-mono font-semibold text-muted">
                                  Booking ID: {b.booking_code || b.booking_ref || b.id.slice(0, 8).toUpperCase()}
                                </div>
                              </div>
                            </div>

                            <div className="p-4 sm:p-5 flex-1 flex flex-col gap-4 text-[13.5px]">
                              <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                                <div>
                                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">Departure</dt>
                                  <dd className="font-semibold text-forest-900">{fmtDate(b.trek_date)}</dd>
                                </div>
                                <div>
                                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">Travellers</dt>
                                  <dd className="font-semibold text-charcoal inline-flex items-center gap-1">
                                    <Users size={13} aria-hidden /> {b.traveller_count || b.party_size}
                                  </dd>
                                </div>
                              </dl>

                              <div className="rounded-field bg-mist-50 border border-line px-3.5 py-3 space-y-1 text-[13px]">
                                <div className="flex justify-between">
                                  <span className="text-muted">Total Amount</span>
                                  <span className="font-semibold text-charcoal">{totalPaise != null ? formatPaise(totalPaise) : 'Pending quote'}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted">Verified Paid</span>
                                  <span className="font-semibold text-mountain-700">{formatPaise(paidPaise)}</span>
                                </div>
                                <div className="pt-1 border-t border-line flex justify-between font-extrabold text-forest-900">
                                  <span>Outstanding Balance</span>
                                  <span>{outstandingPaise != null ? formatPaise(outstandingPaise) : 'TBD'}</span>
                                </div>
                              </div>

                              {(bookingCancels.length > 0 || standaloneRefunds.length > 0) && (
                                <div className="rounded-field border border-amber-400/35 bg-amber-50 px-3 py-2 text-[12px] text-amber-950 space-y-1">
                                  {bookingCancels.map((c, idx) => {
                                    const linkedRefunds = refundByCancelId.get(c.id) || [];
                                    return (
                                      <div key={c.id || `cancel-${idx}`}>
                                        Cancellation{bookingCancels.length > 1 ? ` #${bookingCancels.length - idx}` : ''}: <strong>{c.status || 'Recorded'}</strong>
                                        {linkedRefunds.map((rf, rIdx) => (
                                          <span key={rf.id || `refund-${rIdx}`}>
                                            {` · Refund: ${rf.refund_status} (${rf.refund_amount_paise != null ? formatPaise(rf.refund_amount_paise) : 'Pending'})`}
                                          </span>
                                        ))}
                                      </div>
                                    );
                                  })}
                                  {standaloneRefunds.map((rf, rIdx) => (
                                    <div key={rf.id || `standalone-refund-${rIdx}`}>
                                      Refund: <strong>{rf.refund_status}</strong> ({rf.refund_amount_paise != null ? formatPaise(rf.refund_amount_paise) : 'Pending'})
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setSelected(b)}
                                    className="btn btn-secondary btn-sm"
                                  >
                                    <ReceiptText size={14} aria-hidden /> Details <ArrowRight size={13} aria-hidden />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => downloadBookingPdf(b)}
                                    className="btn btn-primary btn-sm inline-flex items-center gap-1"
                                  >
                                    <FileDown size={14} aria-hidden /> {resolveInvoiceDocumentLabel({ booking: b, business })}
                                  </button>
                                  {certRows.map((certRow) => (
                                    <span key={certRow.id || certRow.certificate_ref} className="inline-flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => triggerPdfDownload(generateCompletionCertificatePdf({
                                          certificateRef: certRow.certificate_ref,
                                          participantName: certRow.participant_name,
                                          trekName: certRow.trek_name,
                                          batchCode: certRow.batch_code,
                                          trekDate: certRow.trek_date,
                                          issuedAt: certRow.issued_at,
                                          bookingCode: b.booking_code,
                                        }))}
                                        className="btn btn-secondary btn-sm inline-flex items-center gap-1 border-amber-400/50 bg-amber-50 text-amber-950"
                                      >
                                        <Award size={14} aria-hidden /> Certificate PDF{certRows.length > 1 && certRow.participant_name ? ` — ${certRow.participant_name}` : ''}
                                      </button>
                                      <Link
                                        to={`/verify-certificate?ref=${encodeURIComponent(certRow.certificate_ref)}`}
                                        className="text-[12px] font-bold text-mountain-700 hover:underline self-center"
                                      >
                                        Verify ({certRow.certificate_ref})
                                      </Link>
                                    </span>
                                  ))}
                                </div>

                                {(b.status === 'confirmed' || b.status === 'new' || b.status === 'contacted' || b.status === 'pending') && !hasOpenCancel && (
                                  <button
                                    type="button"
                                    onClick={() => { setCancelTarget(b); setCancelError(''); }}
                                    className="text-[12px] font-bold text-error hover:underline inline-flex items-center gap-1"
                                  >
                                    <XCircle size={13} aria-hidden /> Request Cancellation
                                  </button>
                                )}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </Container>
      </section>

      {/* Booking & Payment Ledger Detail Modal */}
      {selected && (
        <Modal onClose={() => setSelected(null)} labelledBy="bd-title" closeLabel="Close booking details">
          <div className="p-6 sm:p-7 space-y-5 bg-white text-charcoal">
            <div>
              <div className="eyebrow-brand">Booking &amp; Payment Statement</div>
              <h2 id="bd-title" className="serif mt-1 text-[24px] font-medium text-forest-900">
                {selected.trek_name || selected.trek_id}
              </h2>
              <p className="mt-1 text-[13px] font-mono font-semibold text-muted">
                Booking ID: {selected.booking_code || selected.booking_ref || selected.id}
              </p>
            </div>

            <div className="rounded-card border border-line bg-mist-50 p-4 grid sm:grid-cols-2 gap-3 text-[13px]">
              <div><span className="text-muted block text-[11px] uppercase">Customer</span><strong>{selected.customer_name || selected.full_name}</strong></div>
              <div><span className="text-muted block text-[11px] uppercase">Phone</span><strong>{selected.customer_phone || selected.phone}</strong></div>
              <div><span className="text-muted block text-[11px] uppercase">Departure / Return</span><strong>{fmtDate(selected.trek_date)}{selected.return_date ? ` → ${fmtDate(selected.return_date)}` : ''}</strong></div>
              <div><span className="text-muted block text-[11px] uppercase">Pickup</span><strong className="inline-flex items-center gap-1"><MapPin size={12} /> {selected.pickup_location || 'To be confirmed'}</strong></div>
              {selected.package_variant && (
                <div><span className="text-muted block text-[11px] uppercase">Package Option</span><strong>{selected.package_variant === 'without_transport' ? 'Without Transport' : 'With Transport'}</strong></div>
              )}
            </div>

            <div className="rounded-card border border-line p-4 space-y-2 text-[13px]">
              <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-mountain-600">Verified Payment History</div>
              {state.payments.filter((p) => p.booking_id === selected.id).length === 0 ? (
                <p className="text-muted">No verified payments recorded yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {state.payments
                    .filter((p) => p.booking_id === selected.id)
                    .map((p) => (
                      <div key={p.id} className="flex justify-between items-center border-b border-line pb-1 last:border-none">
                        <span>{fmtDate(p.payment_date)} · {String(p.payment_method || 'recorded').toUpperCase()} ({p.payment_reference || '—'})</span>
                        <strong className="font-mono text-forest-900">{formatPaise(p.amount_paise)}</strong>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="rounded-card border border-line p-4 space-y-2 text-[13px]">
              <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-mountain-600">Pre-Trek Communication History</div>
              {(state.communications || []).filter((c) => c.booking_id === selected.id).length === 0 ? (
                <p className="text-muted">No pre-trek group updates sent to this booking yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {(state.communications || [])
                    .filter((c) => c.booking_id === selected.id)
                    .map((c) => (
                      <div key={c.id} className="flex justify-between items-center border-b border-line pb-1 last:border-none">
                        <span>Pre-Trek Update ({fmtDate(c.sent_at || c.created_at)})</span>
                        <Badge tone={c.delivery_status === 'sent' || c.delivery_status === 'delivered' ? 'success' : 'neutral'}>
                          {c.delivery_status}
                        </Badge>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
              <button
                type="button"
                onClick={() => downloadBookingPdf(selected)}
                className="btn btn-primary btn-sm inline-flex items-center gap-1.5"
              >
                <FileDown size={14} /> Download PDF Document
              </button>
              <a href={CONTACT.phoneHref} className="btn btn-secondary btn-sm inline-flex items-center gap-1.5">
                <Phone size={14} /> Support
              </a>
            </div>
          </div>
        </Modal>
      )}

      {/* Customer Cancellation Request Modal */}
      {cancelTarget && (
        <Modal onClose={() => setCancelTarget(null)} labelledBy="canc-title" closeLabel="Close cancellation form" size="md">
          <form onSubmit={handleCancellationSubmit} className="p-6 space-y-4 bg-white text-charcoal">
            <div>
              <div className="eyebrow-brand">Cancellation Request</div>
              <h2 id="canc-title" className="serif text-[22px] font-medium text-forest-900 mt-1">
                Request Cancellation for {cancelTarget.booking_code || cancelTarget.trek_name}
              </h2>
              <p className="text-[12.5px] text-muted mt-1">
                Submitting a request notifies our coordinator for manual review and refund processing under published terms.
              </p>
            </div>
            <div>
              <label className="field-label">Reason for Cancellation *</label>
              <input
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Schedule change, medical reason, weather concern…"
                className="w-full h-10 px-3 rounded-field border border-line-field bg-white text-[13.5px]"
              />
            </div>
            <div>
              <label className="field-label">Additional Notes (Optional)</label>
              <textarea
                rows={2}
                value={cancelNotes}
                onChange={(e) => setCancelNotes(e.target.value)}
                className="w-full p-3 rounded-field border border-line-field bg-white text-[13.5px]"
              />
            </div>
            {cancelError && <p className="text-[12.5px] font-semibold text-error">{cancelError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCancelTarget(null)} className="btn btn-secondary btn-sm">Back</button>
              <button type="submit" disabled={cancelBusy} className="btn btn-primary btn-sm">
                {cancelBusy ? 'Submitting…' : 'Submit Cancellation Request'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

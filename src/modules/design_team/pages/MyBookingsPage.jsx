import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck, Compass, Users, MapPin, Tag, ArrowRight,
  AlertCircle, Phone, MessageCircle, ReceiptText
} from 'lucide-react';
import { PageHero, Container, EmptyState, ButtonLink, LoadingState, Badge } from '../../../design/primitives.jsx';
import Modal from '../../../design/Modal.jsx';
import DriveImage from '../../../components/DriveImage.jsx';
import MyTrekReviews from '../../../components/reviews/MyTrekReviews.jsx';
import { useSession } from '../../../lib/auth.js';
import { useCatalog, findExperience } from '../../../lib/catalog.js';
import { fetchMyBookings } from '../../../lib/customer.js';
import { formatPaise, inrToPaise } from '../../../lib/pricing.js';
import { CONTACT } from '../header/navConfig.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

const todayISO = () => new Date().toISOString().slice(0, 10);

const fmtDate = (iso) => {
  if (!iso) return 'Flexible';
  try {
    return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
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
  confirmed: { label: 'Confirmed', tone: 'success' },
  contacted: { label: 'Coordinator Contacted', tone: 'sky' },
  new: { label: 'Pending Review', tone: 'warning' },
  cancelled: { label: 'Cancelled', tone: 'error' }
};

const PAYMENT_META = {
  enquiry: { label: 'WhatsApp Enquiry (Not Paid)', tone: 'neutral' },
  unpaid: { label: 'Unpaid', tone: 'warning' },
  pending: { label: 'Payment Pending', tone: 'warning' },
  paid: { label: 'Paid', tone: 'success' },
  refunded: { label: 'Refunded', tone: 'sky' }
};

function bucketBookings(rows) {
  const today = todayISO();
  const upcoming = [];
  const pending = [];
  const completed = [];
  const cancelled = [];

  for (const row of rows) {
    if (row.status === 'cancelled') {
      cancelled.push(row);
    } else if (row.status === 'confirmed') {
      if (row.trek_date && row.trek_date < today) completed.push(row);
      else upcoming.push(row);
    } else {
      // 'new' | 'contacted'
      pending.push(row);
    }
  }
  return { upcoming, pending, completed, cancelled };
}

export default function MyBookingsPage() {
  usePageTitle('My Bookings');
  const { user } = useSession();
  const { experiences } = useCatalog();
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [error, setError] = useState(null);
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const res = await fetchMyBookings(user);
    setRows(res.bookings);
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

  const sections = useMemo(() => {
    const { upcoming, pending, completed, cancelled } = bucketBookings(rows);
    return [
      { key: 'upcoming', title: 'Upcoming Bookings', hint: 'Confirmed departures scheduled ahead.', items: upcoming },
      { key: 'pending', title: 'Pending Bookings', hint: 'Enquiries sent to our coordinators — confirmed on WhatsApp or review.', items: pending },
      { key: 'completed', title: 'Completed Bookings', hint: 'Past confirmed treks.', items: completed },
      { key: 'cancelled', title: 'Cancelled Bookings', hint: 'Enquiries or reservations marked cancelled.', items: cancelled }
    ];
  }, [rows]);

  return (
    <>
      <PageHero
        eyebrow="Customer Account"
        title="My Bookings"
        intro="Track your trek enquiries, confirmed departures, applied coupon discounts, and booking summaries."
        breadcrumb={[{ label: 'Home', to: '/' }, { label: 'My Bookings' }]}
      >
        <div className="mt-5 flex flex-wrap gap-2.5">
          <ButtonLink to="/experiences" variant="primary" size="sm">
            <Compass size={15} aria-hidden /> Explore Treks
          </ButtonLink>
          <ButtonLink to="/profile" variant="secondary" size="sm">
            My Profile
          </ButtonLink>
        </div>
      </PageHero>

      <section className="bg-mist-50 py-10 lg:py-14 min-h-[45vh]">
        <Container className="max-w-[1120px]">
          {migrationPending && (
            <div className="mb-6 flex items-start gap-2.5 rounded-card border border-sky-500/20 bg-sky-100/70 px-4 py-3 text-[13.5px] text-charcoal">
              <AlertCircle size={16} className="mt-[2px] shrink-0 text-sky-700" aria-hidden />
              <span>
                Per-user booking history requires running the Stage 3 SQL migration (`bookings.user_id` &amp; `bookings_self_select`) on Supabase. Existing enquiry rows remain stored for admins.
              </span>
            </div>
          )}

          {loading ? (
            <LoadingState label="Loading your bookings…" />
          ) : error ? (
            <EmptyState
              icon={AlertCircle}
              title="Could not load bookings"
              actions={<button type="button" onClick={load} className="btn btn-secondary">Retry</button>}
            >
              {error.message || 'Please try again shortly.'}
            </EmptyState>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={CalendarCheck}
              title="You haven't booked any adventures yet."
              actions={
                <ButtonLink to="/experiences" variant="primary">
                  <Compass size={16} aria-hidden /> Explore Treks
                </ButtonLink>
              }
            >
              When you request a trek departure while signed in, your booking reference, departure date, coupon discount, and coordinator status appear here.
            </EmptyState>
          ) : (
            <div className="space-y-10">
              {!migrationPending && <MyTrekReviews user={user} experiences={experiences} />}
              {sections.map((sec) => (
                <div key={sec.key} aria-labelledby={`sec-${sec.key}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                    <div>
                      <h2 id={`sec-${sec.key}`} className="serif text-[24px] sm:text-[28px] font-medium text-forest-900">
                        {sec.title}
                        <span className="ml-2 text-[14px] font-sans font-bold text-mountain-600">({sec.items.length})</span>
                      </h2>
                      <p className="text-[13.5px] text-muted">{sec.hint}</p>
                    </div>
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
                        const payMeta = PAYMENT_META[b.payment_status] || PAYMENT_META.enquiry;
                        const subtotalPaise =
                          b.subtotal_paise != null
                            ? b.subtotal_paise
                            : trek?.price != null
                              ? inrToPaise(trek.offerPrice ?? trek.price) * (b.party_size || 1)
                              : null;
                        const discountPaise = b.discount_paise || 0;
                        const finalPaise =
                          b.final_amount_paise != null
                            ? b.final_amount_paise
                            : subtotalPaise != null
                              ? Math.max(0, subtotalPaise - discountPaise)
                              : null;

                        return (
                          <li key={b.id} className="surface-card overflow-hidden flex flex-col">
                            <div className="flex gap-4 p-4 sm:p-5 border-b border-line">
                              <div className="relative h-24 w-28 shrink-0 overflow-hidden rounded-field bg-forest-900">
                                <DriveImage
                                  src={trek?.image || '/images/ridge-peak.jpg'}
                                  alt={trek?.title || b.trek_id}
                                  className="h-full w-full object-cover"
                                  sizes="120px"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                                  <Badge tone={payMeta.tone}>{payMeta.label}</Badge>
                                </div>
                                <h3 className="serif mt-1.5 text-[20px] font-medium text-forest-900 truncate">
                                  {trek?.title || b.trek_id}
                                </h3>
                                <div className="mt-1 text-[12px] font-mono font-semibold text-muted">
                                  Ref: {b.booking_ref || b.id.slice(0, 8).toUpperCase()}
                                </div>
                              </div>
                            </div>

                            <div className="p-4 sm:p-5 flex-1 flex flex-col gap-4 text-[13.5px]">
                              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                                <div>
                                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">Booked on</dt>
                                  <dd className="font-semibold text-charcoal">{fmtCreated(b.created_at)}</dd>
                                </div>
                                <div>
                                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">Departure</dt>
                                  <dd className="font-semibold text-forest-900">{fmtDate(b.trek_date)}</dd>
                                </div>
                                <div>
                                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">Participants</dt>
                                  <dd className="font-semibold text-charcoal inline-flex items-center gap-1">
                                    <Users size={13} aria-hidden /> {b.party_size}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-muted">Customer</dt>
                                  <dd className="font-semibold text-charcoal truncate">{b.full_name}</dd>
                                </div>
                              </dl>

                              <div className="rounded-field bg-mist-50 border border-line px-3.5 py-3 space-y-1.5 text-[13px]">
                                <div className="flex justify-between">
                                  <span className="text-muted">Original amount</span>
                                  <span className="font-semibold text-charcoal">
                                    {subtotalPaise != null ? formatPaise(subtotalPaise) : 'On request'}
                                  </span>
                                </div>
                                {discountPaise > 0 && (
                                  <div className="flex justify-between text-mountain-700">
                                    <span className="inline-flex items-center gap-1 font-semibold">
                                      <Tag size={12} aria-hidden /> Coupon ({b.coupon_code})
                                    </span>
                                    <span className="font-bold">−{formatPaise(discountPaise)}</span>
                                  </div>
                                )}
                                <div className="pt-1.5 border-t border-line flex justify-between text-[14.5px] font-extrabold text-forest-900">
                                  <span>Final payable</span>
                                  <span>{finalPaise != null ? formatPaise(finalPaise) : 'Shared by coordinator'}</span>
                                </div>
                              </div>

                              <div className="mt-auto flex items-center justify-between pt-1">
                                <button
                                  type="button"
                                  onClick={() => setSelected({ booking: b, trek, subtotalPaise, discountPaise, finalPaise })}
                                  className="btn btn-secondary btn-sm"
                                >
                                  <ReceiptText size={14} aria-hidden /> View Details <ArrowRight size={13} aria-hidden />
                                </button>
                                <a
                                  href={CONTACT.whatsapp}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[12.5px] font-bold text-sky-700 hover:underline inline-flex items-center gap-1"
                                >
                                  <MessageCircle size={13} aria-hidden /> Support
                                </a>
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

      {/* Booking Detail Modal */}
      {selected && (
        <Modal
          onClose={() => setSelected(null)}
          labelledBy="bd-title"
          closeLabel="Close booking details"
        >
          <div className="p-6 sm:p-7 space-y-5">
            <div className="pr-10">
              <div className="eyebrow-brand">Booking Summary</div>
              <h2 id="bd-title" className="serif mt-1 text-[26px] font-medium text-forest-900">
                {selected.trek?.title || selected.booking.trek_id}
              </h2>
              <p className="mt-1 text-[13px] font-mono font-semibold text-muted">
                Reference: {selected.booking.booking_ref || selected.booking.id}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge tone={(STATUS_META[selected.booking.status] || { tone: 'neutral' }).tone}>
                {(STATUS_META[selected.booking.status] || { label: selected.booking.status }).label}
              </Badge>
              <Badge tone={(PAYMENT_META[selected.booking.payment_status] || PAYMENT_META.enquiry).tone}>
                {(PAYMENT_META[selected.booking.payment_status] || PAYMENT_META.enquiry).label}
              </Badge>
            </div>

            <div className="rounded-card border border-line bg-mist-50 p-4 grid sm:grid-cols-2 gap-3.5 text-[13.5px]">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Customer</div>
                <div className="mt-0.5 font-semibold text-charcoal">{selected.booking.full_name}</div>
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Phone</div>
                <div className="mt-0.5 font-semibold text-charcoal">{selected.booking.phone}</div>
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Departure Date</div>
                <div className="mt-0.5 font-semibold text-forest-900">{fmtDate(selected.booking.trek_date)}</div>
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Participants</div>
                <div className="mt-0.5 font-semibold text-charcoal">{selected.booking.party_size}</div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted inline-flex items-center gap-1">
                  <MapPin size={11} aria-hidden /> Pickup Location
                </div>
                <div className="mt-0.5 font-semibold text-charcoal">{selected.booking.pickup_location || 'To be decided'}</div>
              </div>
              {selected.booking.notes && (
                <div className="sm:col-span-2">
                  <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Notes</div>
                  <div className="mt-0.5 text-charcoal whitespace-pre-line">{selected.booking.notes}</div>
                </div>
              )}
            </div>

            <div className="rounded-card border border-line p-4 space-y-2 text-[14px]">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600">Price Breakdown</div>
              {selected.booking.unit_price_paise != null && (
                <div className="flex justify-between text-muted">
                  <span>Price per person × {selected.booking.party_size}</span>
                  <span>{formatPaise(selected.booking.unit_price_paise)} × {selected.booking.party_size}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted">Subtotal</span>
                <span className="font-semibold text-charcoal">
                  {selected.subtotalPaise != null ? formatPaise(selected.subtotalPaise) : 'Shared on WhatsApp'}
                </span>
              </div>
              {selected.discountPaise > 0 && (
                <div className="flex justify-between text-mountain-700 font-semibold">
                  <span>Coupon ({selected.booking.coupon_code})</span>
                  <span>−{formatPaise(selected.discountPaise)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-line flex justify-between text-[16px] font-extrabold text-forest-900">
                <span>Final Payable Amount</span>
                <span>{selected.finalPaise != null ? formatPaise(selected.finalPaise) : 'On request'}</span>
              </div>
            </div>

            <div className="rounded-card bg-surface-green p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]">
              <div className="text-forest-900">
                Need to adjust your pickup, headcount, or departure date? Reach our coordinators directly.
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <a href={CONTACT.whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
                  <MessageCircle size={14} aria-hidden /> WhatsApp
                </a>
                <a href={CONTACT.phoneHref} className="btn btn-secondary btn-sm">
                  <Phone size={14} aria-hidden /> Call
                </a>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

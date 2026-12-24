/**
 * Business Operations Views:
 * - Customers Directory (`profiles`)
 * - Coupons: CouponManagerView (server RPCs from staging step 50)
 * - Read-Only Financial & Coupon Performance Audit (`bookings` + `coupon_redemptions`)
 */
import { useEffect, useMemo, useState } from 'react';
import { Users, Ticket, TrendingUp, ShieldAlert, Search, Mail, MessageCircle, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase.js';
import { formatPaise } from '../../lib/pricing.js';
import { EditorShell, useTable } from '../editors/_shared.jsx';
import CouponManagerView from './CouponManagerView.jsx';
import { ExpenseRegisterPanel, DepartureProfitabilityPanel } from './FinanceOperationsPanels.jsx';

// Older enquiries carry the channel as a text tag in special requests; enquiries from the
// structured booking request (steps 68 + 70) have preferred_contact_channel.
function parseFollowUpChannel(specialRequests) {
  const m = String(specialRequests || '').match(/\[Follow-up channel:\s*([^\]]+)\]/i);
  return m ? m[1] : null;
}

function enquiryChannel(e, structured) {
  const c = structured[e.id];
  if (c === 'whatsapp') return 'WhatsApp';
  if (c === 'email') return 'Email';
  return parseFollowUpChannel(e.special_requests);
}

export default function BusinessFinanceView({ initialTab = 'finance' }) {
  const [tab, setTab] = useState(initialTab);
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState(null);
  const [crmExtras, setCrmExtras] = useState({ enquiries: [], legal: [], marketing: [], emails: [], channels: {} });

  const profiles = useTable('profiles', { order: 'created_at', ascending: false });
  const bookings = useTable('bookings', { order: 'created_at', ascending: false, limit: 200 });
  const redemptions = useTable('coupon_redemptions', { order: 'redeemed_at', ascending: false, limit: 100 });

  useEffect(() => {
    if (tab !== 'customers' || !supabase) return;
    let alive = true;
    Promise.all([
      supabase.from('booking_enquiries').select('id, user_id, enquiry_ref, customer_name, customer_email, contact_phone, trek_name, departure_date, status, special_requests, created_at').order('created_at', { ascending: false }).limit(300).then((r) => r, () => ({ data: [] })),
      supabase.from('user_legal_acceptances').select('id, user_id, document_type, document_version, accepted_at, source').order('accepted_at', { ascending: false }).limit(300).then((r) => r, () => ({ data: [] })),
      supabase.from('user_marketing_preferences').select('user_id, promotional_emails, trekking_offers, travel_updates, unsubscribed, consented_at, source').limit(300).then((r) => r, () => ({ data: [] })),
      // email_events stores user_id and a masked recipient (no recipient_email column).
      supabase.from('email_events').select('id, user_id, recipient_masked, template_key, subject, status, created_at').order('created_at', { ascending: false }).limit(200).then((r) => r, () => ({ data: [] })),
      // Separate query: the column exists only where step 68 is installed; an error here is ignored.
      supabase.from('booking_enquiries').select('id, preferred_contact_channel').order('created_at', { ascending: false }).limit(300).then((r) => r, () => ({ data: [] })),
    ]).then(([enq, leg, mkt, eml, chan]) => {
      if (!alive) return;
      setCrmExtras({
        enquiries: enq?.data || [],
        legal: leg?.data || [],
        marketing: mkt?.data || [],
        emails: eml?.data || [],
        channels: Object.fromEntries((chan?.data || []).map((c) => [c.id, c.preferred_contact_channel])),
      });
    });
    return () => { alive = false; };
  }, [tab]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return profiles.rows;
    return profiles.rows.filter((p) =>
      [p.full_name, p.email, p.phone, p.id].some((v) => String(v || '').toLowerCase().includes(q))
    );
  }, [profiles.rows, customerSearch]);

  const selectedCustomer = useMemo(
    () => profiles.rows.find((p) => p.id === selectedCustomerId) || filteredCustomers[0] || null,
    [profiles.rows, filteredCustomers, selectedCustomerId]
  );

  const selectedDetails = useMemo(() => {
    if (!selectedCustomer) return null;
    const cid = selectedCustomer.id;
    const cEmail = String(selectedCustomer.email || '').toLowerCase();
    const cBookings = bookings.rows.filter((b) => b.user_id === cid || (cEmail && String(b.customer_email || '').toLowerCase() === cEmail));
    const cEnquiries = crmExtras.enquiries.filter((e) => e.user_id === cid || (cEmail && String(e.customer_email || '').toLowerCase() === cEmail));
    const cRedemptions = redemptions.rows.filter((r) => r.user_id === cid);
    const cLegal = crmExtras.legal.filter((l) => l.user_id === cid);
    const cMkt = crmExtras.marketing.find((m) => m.user_id === cid) || null;
    const cEmails = crmExtras.emails.filter((m) => m.user_id === cid);
    const latestChannel = cEnquiries.map((e) => enquiryChannel(e, crmExtras.channels)).find(Boolean) || 'Not specified yet';
    return { cBookings, cEnquiries, cRedemptions, cLegal, cMkt, cEmails, latestChannel };
  }, [selectedCustomer, bookings.rows, crmExtras, redemptions.rows]);

  const totals = useMemo(() => {
    let grossPaise = 0;
    let discountPaise = 0;
    let netPaise = 0;
    let confirmedCount = 0;
    for (const b of bookings.rows) {
      grossPaise += Number(b.subtotal_paise || 0);
      discountPaise += Number(b.discount_paise || 0);
      netPaise += Number(b.final_amount_paise || 0);
      if (b.status === 'confirmed') confirmedCount++;
    }
    return { grossPaise, discountPaise, netPaise, confirmedCount };
  }, [bookings.rows]);

  return (
    <EditorShell
      title="Customers, Coupons & Financial Audit"
      subtitle="Inspect customer accounts, manage coupons (server-validated, with usage history), and review read-only revenue snapshots."
    >
      <div className="flex flex-wrap gap-2 mb-6">
        {[
          ['finance', 'Finance & Revenue Audit'],
          ['expenses', 'Expense Register'],
          ['profitability', 'Departure Profitability'],
          ['coupons', 'Coupons Manager'],
          ['customers', 'Customers Directory']
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-4 py-2 rounded-full text-xs font-medium border ${tab === k ? 'bg-ember text-cream border-ember' : 'border-cream/15 bg-cream/[0.03] text-cream/70'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'finance' && (
        <div className="space-y-5">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ['Total Enquiries / Bookings', bookings.rows.length, TrendingUp],
              ['Confirmed Trips', totals.confirmedCount, Users],
              ['Quoted Booking Value (Not Cash)', formatPaise(totals.grossPaise), Ticket],
              ['Discounts + Net Quoted Snapshot', `${formatPaise(totals.discountPaise)} off -> ${formatPaise(totals.netPaise)}`, ShieldAlert]
            ].map(([label, val, Icon]) => (
              <div key={label} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5">
                <div className="flex justify-between text-xs text-cream/55"><span>{label}</span><Icon size={15} className="text-ember" /></div>
                <div className="serif text-2xl mt-2 text-cream">{val || '₹0'}</div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 text-xs space-y-2">
            <h3 className="text-sm font-semibold text-cream">Coupon Redemption Ledger ({redemptions.rows.length})</h3>
            {redemptions.rows.length === 0 ? (
              <p className="text-cream/55">No coupon redemptions recorded yet.</p>
            ) : (
              redemptions.rows.map((r) => (
                <div key={r.id} className="py-2 border-t border-cream/10 flex justify-between">
                  <span className="font-mono text-cream">{r.coupon_code} · -{formatPaise(r.discount_paise)}</span>
                  <span className="text-cream/55">{new Date(r.redeemed_at).toLocaleDateString('en-IN')} · {r.status}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'expenses' && <ExpenseRegisterPanel />}

      {tab === 'profitability' && <DepartureProfitabilityPanel />}

      {tab === 'coupons' && <CouponManagerView embedded />}

      {tab === 'customers' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-cream">Customers Directory ({filteredCustomers.length})</h3>
            </div>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-cream/40" />
              <input
                type="search"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Search customer name, email or phone…"
                className="w-full h-9 pl-8 pr-3 rounded-lg bg-ink/80 border border-cream/15 text-xs text-cream"
              />
            </div>
            <div className="divide-y divide-cream/10 text-xs max-h-[540px] overflow-y-auto">
              {filteredCustomers.map((p) => {
                const isSel = selectedCustomer?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedCustomerId(p.id)}
                    className={`w-full text-left py-2.5 px-2.5 rounded-lg flex flex-wrap justify-between gap-2 transition-colors ${
                      isSel ? 'bg-ember/20 border border-ember/40' : 'hover:bg-cream/[0.03]'
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-cream">{p.full_name || p.email || p.id.slice(0, 8)}</div>
                      <div className="text-cream/55">{p.email || 'No email'} {p.phone ? `· ${p.phone}` : ''}</div>
                    </div>
                    <span className="uppercase text-[10.5px] text-ember font-semibold">{p.role} · {p.account_status || 'active'}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 text-xs space-y-4">
            {!selectedCustomer || !selectedDetails ? (
              <p className="text-cream/55">Select a customer account to inspect 360 profile, bookings, enquiries, consents &amp; communications.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-cream/10 pb-3">
                  <div>
                    <h4 className="text-base font-bold text-cream">{selectedCustomer.full_name || 'Unnamed Account'}</h4>
                    <div className="text-cream/65 mt-0.5">{selectedCustomer.email || 'No email'} · {selectedCustomer.phone || 'No phone on profile'}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className="px-2.5 py-1 rounded-full border border-cream/15 bg-white/[0.03] text-cream/85 inline-flex items-center gap-1">
                      <MessageCircle size={12} /> Channel: {selectedDetails.latestChannel}
                    </span>
                    <span className="px-2.5 py-1 rounded-full border border-cream/15 bg-white/[0.03] text-ember uppercase font-semibold">
                      {selectedCustomer.account_status || 'active'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-cream/10 bg-white/[0.02] p-3">
                    <div className="text-cream/50 text-[10px] uppercase">Enquiries</div>
                    <div className="serif text-xl text-cream mt-0.5">{selectedDetails.cEnquiries.length}</div>
                  </div>
                  <div className="rounded-xl border border-cream/10 bg-white/[0.02] p-3">
                    <div className="text-cream/50 text-[10px] uppercase">Bookings</div>
                    <div className="serif text-xl text-cream mt-0.5">{selectedDetails.cBookings.length}</div>
                  </div>
                  <div className="rounded-xl border border-cream/10 bg-white/[0.02] p-3">
                    <div className="text-cream/50 text-[10px] uppercase">Coupons Used</div>
                    <div className="serif text-xl text-cream mt-0.5">{selectedDetails.cRedemptions.length}</div>
                  </div>
                  <div className="rounded-xl border border-cream/10 bg-white/[0.02] p-3">
                    <div className="text-cream/50 text-[10px] uppercase">Email Logs</div>
                    <div className="serif text-xl text-cream mt-0.5">{selectedDetails.cEmails.length}</div>
                  </div>
                </div>

                {/* Consent & Marketing History */}
                <div className="rounded-xl border border-cream/10 bg-white/[0.02] p-3.5 space-y-1.5">
                  <div className="font-semibold text-cream flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-moss" /> Legal &amp; Marketing Consent History
                  </div>
                  <div className="text-cream/70">
                    Marketing opt-in: {selectedDetails.cMkt
                      ? (selectedDetails.cMkt.unsubscribed
                        ? 'Unsubscribed'
                        : `Active (${[selectedDetails.cMkt.travel_updates && 'Travel Updates', selectedDetails.cMkt.trekking_offers && 'Trek Offers', selectedDetails.cMkt.promotional_emails && 'Promotions'].filter(Boolean).join(', ') || 'None'})`)
                      : 'No promotional consent recorded'}
                  </div>
                  {selectedDetails.cLegal.length > 0 && (
                    <div className="text-cream/55">
                      Accepted documents: {selectedDetails.cLegal.slice(0, 4).map((l) => `${l.document_type} v${l.document_version}`).join(' · ')}
                    </div>
                  )}
                </div>

                {/* Enquiries & Bookings */}
                <div className="space-y-2">
                  <div className="font-semibold text-cream">Recent Enquiries &amp; Bookings</div>
                  {selectedDetails.cEnquiries.length === 0 && selectedDetails.cBookings.length === 0 ? (
                    <p className="text-cream/50">No bookings or enquiries linked to this account yet.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-44 overflow-y-auto">
                      {selectedDetails.cBookings.map((b) => (
                        <div key={`b-${b.id}`} className="p-2.5 rounded-lg border border-cream/10 flex justify-between gap-2">
                          <span><strong className="font-mono text-ember">{b.booking_code || b.booking_ref || b.id.slice(0, 8)}</strong> · {b.trek_name || b.trek_id} ({b.trek_date})</span>
                          <span className="uppercase text-cream/70">{b.status} · {b.payment_status}</span>
                        </div>
                      ))}
                      {selectedDetails.cEnquiries.map((e) => (
                        <div key={`e-${e.id}`} className="p-2.5 rounded-lg border border-cream/10 flex justify-between gap-2">
                          <span><strong className="font-mono text-cream">{e.enquiry_ref}</strong> · {e.trek_name} ({e.departure_date})</span>
                          <span className="uppercase text-cream/65">{e.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Email History */}
                <div className="space-y-1.5">
                  <div className="font-semibold text-cream flex items-center gap-1.5"><Mail size={13} /> Communication History</div>
                  {selectedDetails.cEmails.length === 0 ? (
                    <p className="text-cream/50">No outbound email logs recorded for this email.</p>
                  ) : (
                    <div className="space-y-1 max-h-32 overflow-y-auto">
                      {selectedDetails.cEmails.slice(0, 8).map((m) => (
                        <div key={m.id} className="flex justify-between gap-2 text-cream/75 border-t border-cream/10 pt-1">
                          <span className="truncate">{m.subject || m.template_key}</span>
                          <span className="shrink-0 uppercase text-[10px]">{m.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </EditorShell>
  );
}

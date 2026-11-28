/**
 * Business Operations Views:
 * - Customers Directory (`profiles`)
 * - Coupons CRUD (`coupons`)
 * - Read-Only Financial & Coupon Performance Audit (`bookings` + `coupon_redemptions`)
 */
import { useMemo, useState } from 'react';
import { Users, Ticket, TrendingUp, Plus, ShieldAlert } from 'lucide-react';
import { formatPaise, inrToPaise } from '../../lib/pricing.js';
import { platformClient } from '../../services/platform/platformClient.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Field, TextInput, Select, Button, toast, useTable } from '../editors/_shared.jsx';

export default function BusinessFinanceView({ initialTab = 'finance' }) {
  const { canMutate, requestStepUp } = useAdminControl();
  const [tab, setTab] = useState(initialTab);
  const [busy, setBusy] = useState(false);

  const profiles = useTable('profiles', { order: 'created_at', ascending: false });
  const bookings = useTable('bookings', { order: 'created_at', ascending: false, limit: 200 });
  const coupons = useTable('coupons', { order: 'created_at', ascending: false });
  const redemptions = useTable('coupon_redemptions', { order: 'redeemed_at', ascending: false, limit: 100 });

  const [couponForm, setCouponForm] = useState({
    code: '',
    title: '',
    discount_type: 'percentage',
    discount_value: '10',
    min_booking_inr: '0',
    usage_limit: '100',
    per_user_limit: '1'
  });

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

  async function createCoupon(e) {
    e.preventDefault();
    if (!canMutate()) return toast('Read-only auditor cannot create coupons.', 'error');
    const cleanCode = couponForm.code.trim().toUpperCase();
    if (cleanCode.length < 3) return toast('Coupon code must be at least 3 characters.', 'error');

    setBusy(true);
    try {
      await requestStepUp('coupon_creation');
      const discountVal =
        couponForm.discount_type === 'percentage'
          ? Math.min(100, Math.max(1, Number(couponForm.discount_value)))
          : inrToPaise(Number(couponForm.discount_value));

      await platformClient.repository.insert('coupons', {
        code: cleanCode,
        title: couponForm.title.trim() || cleanCode,
        discount_type: couponForm.discount_type,
        discount_value: discountVal,
        min_booking_paise: inrToPaise(Number(couponForm.min_booking_inr || 0)) || 0,
        usage_limit: couponForm.usage_limit ? Number(couponForm.usage_limit) : null,
        per_user_limit: couponForm.per_user_limit ? Number(couponForm.per_user_limit) : null,
        is_active: true
      });
      toast(`Coupon ${cleanCode} created cleanly.`);
      setCouponForm({ code: '', title: '', discount_type: 'percentage', discount_value: '10', min_booking_inr: '0', usage_limit: '100', per_user_limit: '1' });
      coupons.reload();
    } catch (err) {
      toast(err?.message || 'Stage 3 SQL migration required for coupons.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function toggleCoupon(c) {
    if (!canMutate()) return;
    try {
      await platformClient.repository.update('coupons', c.id, { is_active: !c.is_active });
      toast(`${c.code} ${!c.is_active ? 'activated' : 'paused'}.`);
      coupons.reload();
    } catch (err) {
      toast(err?.message || 'Update failed', 'error');
    }
  }

  return (
    <EditorShell
      title="Customers, Coupons & Financial Audit"
      subtitle="Inspect customer accounts, configure promotional coupon caps in integer paise, and review read-only revenue snapshots without permitting unauthorized financial edits."
    >
      <div className="flex flex-wrap gap-2 mb-6">
        {[
          ['finance', 'Finance & Revenue Audit'],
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
              ['Quoted Subtotal (INR)', formatPaise(totals.grossPaise), Ticket],
              ['Discounts + Net Snapshot', `${formatPaise(totals.discountPaise)} off -> ${formatPaise(totals.netPaise)}`, ShieldAlert]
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

      {tab === 'coupons' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={createCoupon} className="lg:col-span-5 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-cream flex items-center gap-2"><Plus size={14} /> Create Promotional Coupon (Step-Up)</h3>
            <Field label="Coupon Code (Upper)"><TextInput value={couponForm.code} onChange={(v) => setCouponForm({ ...couponForm, code: v.toUpperCase() })} placeholder="TREK10" /></Field>
            <Field label="Title"><TextInput value={couponForm.title} onChange={(v) => setCouponForm({ ...couponForm, title: v })} placeholder="Welcome 10% Off" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <Select value={couponForm.discount_type} onChange={(v) => setCouponForm({ ...couponForm, discount_type: v })} options={[{ value: 'percentage', label: 'Percentage (%)' }, { value: 'fixed', label: 'Fixed Amount (INR)' }]} />
              </Field>
              <Field label="Value (% or INR)"><TextInput type="number" value={couponForm.discount_value} onChange={(v) => setCouponForm({ ...couponForm, discount_value: v })} /></Field>
              <Field label="Min Booking (INR)"><TextInput type="number" value={couponForm.min_booking_inr} onChange={(v) => setCouponForm({ ...couponForm, min_booking_inr: v })} /></Field>
              <Field label="Usage Limit"><TextInput type="number" value={couponForm.usage_limit} onChange={(v) => setCouponForm({ ...couponForm, usage_limit: v })} /></Field>
            </div>
            <Button type="submit" loading={busy}>Create Coupon</Button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {coupons.rows.length === 0 ? (
              <div className="rounded-2xl border border-cream/10 p-8 text-center text-sm text-cream/60">No coupons configured yet.</div>
            ) : (
              coupons.rows.map((c) => (
                <div key={c.id} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-4 flex flex-wrap justify-between items-center gap-3 text-xs">
                  <div>
                    <div className="font-mono font-bold text-sm text-cream">{c.code} — {c.title}</div>
                    <div className="text-cream/60 mt-0.5">
                      {c.discount_type === 'percentage' ? `${c.discount_value}% off` : formatPaise(c.discount_value)} · Used {c.usage_count}/{c.usage_limit || '∞'}
                    </div>
                  </div>
                  <Button variant="ghost" onClick={() => toggleCoupon(c)}>{c.is_active ? 'Pause' : 'Activate'}</Button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'customers' && (
        <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5">
          <h3 className="text-sm font-semibold text-cream mb-3">Registered Accounts ({profiles.rows.length})</h3>
          <div className="divide-y divide-cream/10 text-xs">
            {profiles.rows.map((p) => (
              <div key={p.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-semibold text-cream">{p.full_name || p.email || p.id}</span>
                  <span className="text-cream/55 ml-2">{p.email}</span>
                </div>
                <span className="uppercase text-ember font-semibold">{p.role} · {p.account_status || 'active'}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </EditorShell>
  );
}

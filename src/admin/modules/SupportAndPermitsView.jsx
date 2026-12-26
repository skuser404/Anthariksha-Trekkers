/**
 * Business Operations Support & Departure Permit Readiness View.
 * Reuses existing DB tables (zero duplicate schemas):
 * - public.trek_permits (Step 55) + public.departure_permit_checks (Step 113)
 * - public.customer_grievances + public.customer_support_notes (Step 74)
 *
 * Security:
 * - Never exposes PAN or identity documents via public URLs (private storage paths only).
 * - Does not send real outbound customer messages.
 */
import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, FileCheck2, MessageSquare, RefreshCw, AlertTriangle, Lock } from 'lucide-react';
import { supabase } from '../../lib/supabase.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Button, toast } from '../editors/_shared.jsx';
import { sanitizeUserErrorMessage } from '../../lib/resilience.js';

const PERMIT_STATUSES = ['not_started', 'applied', 'verified', 'rejected', 'waived'];
const isMissingTableOrRpc = (err) =>
  Boolean(err && (err.code === '42P01' || err.code === '42883' || err.code === 'PGRST202' || err.code === 'PGRST205' || /does not exist|could not find the (table|function)/i.test(err.message || '')));

export default function SupportAndPermitsView() {
  const { canMutate: canMutateFn } = useAdminControl();
  const canOps = canMutateFn('bookings', 'update') || canMutateFn('bookings', 'approve');
  const [tab, setTab] = useState('permits');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [migrationMissing, setMigrationMissing] = useState('');

  const [departures, setDepartures] = useState([]);
  const [permits, setPermits] = useState([]);
  const [checks, setChecks] = useState([]);
  const [grievances, setGrievances] = useState([]);
  const [supportNotes, setSupportNotes] = useState([]);

  const [selectedDepId, setSelectedDepId] = useState('');
  const [selectedPermitId, setSelectedPermitId] = useState('');
  const [permitStatus, setPermitStatus] = useState('verified');
  const [refNo, setRefNo] = useState('');
  const [privateDocRef, setPrivateDocRef] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [permitNotes, setPermitNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError('');
    setMigrationMissing('');
    try {
      const [depRes, permRes, chkRes, grvRes, noteRes] = await Promise.all([
        supabase.from('trek_departures').select('id, trek_id, departure_date, status').order('departure_date', { ascending: false }).limit(100),
        supabase.from('trek_permits').select('id, trek_id, permit_name, issuing_authority, id_required, included_in_package').order('trek_id'),
        supabase.from('departure_permit_checks').select('id, departure_id, permit_id, status, reference_no, private_doc_ref, valid_until, notes, verified_at').order('updated_at', { ascending: false }).limit(200),
        supabase.from('customer_grievances').select('id, grievance_ref, booking_id, category, subject, status, priority, preferred_channel, resolution_due_at, created_at').order('created_at', { ascending: false }).limit(100),
        supabase.from('customer_support_notes').select('id, user_id, booking_id, body, created_at').order('created_at', { ascending: false }).limit(100),
      ]);

      let missingMsg = '';
      if (isMissingTableOrRpc(chkRes.error)) {
        missingMsg = 'Step 113A (departure_permit_checks) is pending on this database.';
      } else if (chkRes.error) {
        setError(sanitizeUserErrorMessage(chkRes.error, 'Could not load permit checks.'));
      }
      if (isMissingTableOrRpc(grvRes.error) && !missingMsg) {
        missingMsg = 'Step 74 (customer_grievances) is pending on this database.';
      }
      if (missingMsg) setMigrationMissing(missingMsg);

      setDepartures(depRes.data || []);
      setPermits(permRes.data || []);
      setChecks(chkRes.data || []);
      setGrievances(grvRes.data || []);
      setSupportNotes(noteRes.data || []);
      if (!selectedDepId && depRes.data?.[0]?.id) setSelectedDepId(depRes.data[0].id);
      if (!selectedPermitId && permRes.data?.[0]?.id) setSelectedPermitId(permRes.data[0].id);
    } catch (err) {
      setError(sanitizeUserErrorMessage(err, 'Operations support data unavailable.'));
    } finally {
      setLoading(false);
    }
  }, [selectedDepId, selectedPermitId]);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function savePermitCheck(e) {
    e.preventDefault();
    if (!canOps || !supabase) return;
    if (/^https?:\/\//i.test(privateDocRef.trim())) {
      toast('Use a private storage reference (e.g. ops-evidence/<plan>/permit.pdf), never a public URL.', 'error');
      return;
    }
    setSaving(true);
    try {
      const { data, error: rpcErr } = await supabase.rpc('admin_update_departure_permit', {
        p_payload: {
          departure_id: selectedDepId,
          permit_id: selectedPermitId,
          status: permitStatus,
          reference_no: refNo.trim() || null,
          private_doc_ref: privateDocRef.trim() || null,
          valid_until: validUntil || null,
          notes: permitNotes.trim() || null,
        },
      });
      if (rpcErr || !data?.ok) throw new Error(rpcErr?.message || 'Permit update failed.');
      toast(`Permit status saved: ${data.status}`);
      setRefNo('');
      setPrivateDocRef('');
      setPermitNotes('');
      await loadData();
    } catch (err) {
      toast(sanitizeUserErrorMessage(err, 'Could not save permit status.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <EditorShell
      title="Permits, Document Protection & Customer Support"
      subtitle="Departure-level permit verification, private document references (zero public PAN/ID URLs), and customer support/grievance tracking."
      action={
        <Button variant="ghost" onClick={loadData} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </Button>
      }
    >
      <div className="mb-5 rounded-xl border border-amber-400/25 bg-amber-400/10 px-4 py-2.5 text-xs text-amber-100 flex items-center gap-2">
        <Lock size={14} className="shrink-0" />
        <span>PAN and identity proofs must remain in private buckets (`ops-evidence` / `booking-documents`) only. No outbound customer emails or WhatsApp messages are sent from this view.</span>
      </div>

      {migrationMissing && (
        <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-100 flex items-center gap-2">
          <AlertTriangle size={14} className="shrink-0" /> {migrationMissing}
        </div>
      )}
      {error && (
        <div className="mb-4 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs text-red-200">{error}</div>
      )}

      <div className="flex flex-wrap gap-2 mb-6">
        {[
          ['permits', `Permit Readiness (${checks.length})`, FileCheck2],
          ['support', `Support & Grievances (${grievances.length})`, MessageSquare],
        ].map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-medium border ${tab === k ? 'bg-ember text-cream border-ember' : 'border-cream/15 bg-cream/[0.03] text-cream/75'}`}
          >
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>

      {tab === 'permits' && (
        <div className="grid lg:grid-cols-12 gap-5">
          <form onSubmit={savePermitCheck} className="lg:col-span-5 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-3 text-xs">
            <h3 className="text-sm font-semibold text-cream flex items-center gap-1.5"><ShieldCheck size={15} className="text-ember" /> Record Permit Verification</h3>
            <label className="block space-y-1">
              <span className="text-cream/60">Departure</span>
              <select value={selectedDepId} onChange={(e) => setSelectedDepId(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream">
                <option value="">Select departure…</option>
                {departures.map((d) => <option key={d.id} value={d.id}>{d.trek_id} · {d.departure_date} ({d.status})</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-cream/60">Permit Rule (from `trek_permits`)</span>
              <select value={selectedPermitId} onChange={(e) => setSelectedPermitId(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream">
                <option value="">Select permit…</option>
                {permits.map((p) => <option key={p.id} value={p.id}>{p.trek_id} · {p.permit_name}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-cream/60">Status</span>
                <select value={permitStatus} onChange={(e) => setPermitStatus(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream">
                  {PERMIT_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-cream/60">Valid Until</span>
                <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="w-full h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream" />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-cream/60">Permit Reference No.</span>
              <input value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="Official permit ref (optional)" className="w-full h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream" />
            </label>
            <label className="block space-y-1">
              <span className="text-cream/60">Private Storage Ref (never public URL)</span>
              <input value={privateDocRef} onChange={(e) => setPrivateDocRef(e.target.value)} placeholder="ops-evidence/plan-id/permit.pdf" className="w-full h-9 px-3 rounded-lg bg-ink border border-cream/20 text-cream" />
            </label>
            <label className="block space-y-1">
              <span className="text-cream/60">Verification Notes</span>
              <textarea value={permitNotes} onChange={(e) => setPermitNotes(e.target.value)} rows={2} className="w-full px-3 py-2 rounded-lg bg-ink border border-cream/20 text-cream" />
            </label>
            <Button type="submit" disabled={!canOps || saving || !selectedDepId || !selectedPermitId}>
              {saving ? 'Saving…' : 'Save Permit Check'}
            </Button>
          </form>

          <div className="lg:col-span-7 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 text-xs space-y-2">
            <h3 className="text-sm font-semibold text-cream">Recorded Permit Checks ({checks.length})</h3>
            {checks.length === 0 ? (
              <p className="text-cream/55">No departure permit checks recorded yet.</p>
            ) : (
              checks.map((c) => (
                <div key={c.id} className="border-t border-cream/10 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-cream font-medium">{c.reference_no || c.permit_id.slice(0, 8)} · <span className="uppercase text-[10px] text-amber-300">{c.status}</span></div>
                    <div className="text-cream/50">Dep: {c.departure_id.slice(0, 8)} · Valid until: {c.valid_until || '—'} · Doc: {c.private_doc_ref ? 'Private ref stored' : 'Missing'}</div>
                  </div>
                  <div className="text-cream/45">{c.verified_at ? new Date(c.verified_at).toLocaleDateString('en-IN') : 'Pending'}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'support' && (
        <div className="grid lg:grid-cols-12 gap-5 text-xs">
          <div className="lg:col-span-8 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-2">
            <h3 className="text-sm font-semibold text-cream">Customer Grievances & Support Queue ({grievances.length})</h3>
            {grievances.length === 0 ? (
              <p className="text-cream/55">No open or historical grievances recorded.</p>
            ) : (
              grievances.map((g) => (
                <div key={g.id} className="border-t border-cream/10 py-2.5 flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="font-medium text-cream">{g.grievance_ref} · {g.subject}</div>
                    <div className="text-cream/55">{g.category} · Priority: {g.priority} · Channel: {g.preferred_channel} · Due: {g.resolution_due_at ? new Date(g.resolution_due_at).toLocaleDateString('en-IN') : '—'}</div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full border border-cream/15 text-cream/80 self-start">{g.status}</span>
                </div>
              ))
            )}
          </div>
          <div className="lg:col-span-4 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-2">
            <h3 className="text-sm font-semibold text-cream">Recent Internal Support Notes ({supportNotes.length})</h3>
            {supportNotes.length === 0 ? (
              <p className="text-cream/55">No support notes logged yet.</p>
            ) : (
              supportNotes.slice(0, 15).map((n) => (
                <div key={n.id} className="border-t border-cream/10 py-2 text-cream/75">
                  <div>{String(n.body || '').slice(0, 180)}</div>
                  <div className="text-[10px] text-cream/40 mt-0.5">{new Date(n.created_at).toLocaleString('en-IN')}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </EditorShell>
  );
}

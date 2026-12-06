import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Compass,
  MapPin,
  Bus,
  IndianRupee,
  Phone,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { supabase, supabaseEnabled } from '../lib/supabase.js';
import { formatPaise, inrToPaise } from '../lib/pricing.js';

export default function TrekLeadPortal() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [authErr, setAuthErr] = useState('');

  const [leadProfile, setLeadProfile] = useState(null);
  const [assignments, setAssignments] = useState([]);
  const [assignmentHistory, setAssignmentHistory] = useState([]);
  const [departures, setDepartures] = useState([]);
  const [pickups, setPickups] = useState([]);
  const [buses, setBuses] = useState([]);
  const [paxRows, setPaxRows] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [collections, setCollections] = useState([]);

  const [activeTab, setActiveTab] = useState('departures');
  const [selectedDepId, setSelectedDepId] = useState('');
  const [selectedPickupId, setSelectedPickupId] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  const [colForm, setColForm] = useState({
    booking_id: '',
    amount_inr: '',
    collection_method: 'cash',
    upi_reference: '',
    lead_remarks: '',
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!supabaseEnabled || !supabase) {
      setAuthReady(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data?.session || null);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => {
      setSession(s || null);
    });
    return () => sub?.subscription?.unsubscribe();
  }, []);

  const loadLeadWorkspace = useCallback(async (userId) => {
    if (!supabaseEnabled || !supabase || !userId) return;
    setErrMsg('');
    const { data: lp } = await supabase
      .from('trek_lead_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    const expired = lp?.access_expires_at && Date.parse(lp.access_expires_at) <= Date.now();
    if (!lp || !lp.is_active || expired) {
      setLeadProfile(lp || null);
      setAssignments([]);
      setDepartures([]);
      return;
    }
    setLeadProfile(lp);

    const [aRes, histAssignRes, dRes, pRes, bRes, paRes, bkRes, cRes] = await Promise.all([
      supabase.from('trek_lead_assignments').select('*').eq('lead_id', lp.id).eq('is_active', true),
      supabase.from('trek_lead_assignments').select('*').eq('lead_id', lp.id).order('created_at', { ascending: false }).limit(50),
      supabase.from('trek_departures').select('*').order('departure_date', { ascending: true }),
      supabase.from('departure_pickup_points').select('*').order('sort_order'),
      supabase.from('bus_assignments').select('*'),
      supabase.from('departure_passenger_assignments').select('*'),
      // Lead selects only non-financial coordination fields + outstanding balance (never full global emails)
      supabase.from('bookings').select('id, booking_code, booking_ref, trek_id, trek_name, trek_date, full_name, phone, party_size, payment_status, outstanding_paise, emergency_contact'),
      supabase.from('collection_reports').select('*').eq('lead_id', lp.id).order('created_at', { ascending: false }),
    ]);

    setAssignments(aRes.data || []);
    setAssignmentHistory(histAssignRes.data || []);
    setDepartures(dRes.data || []);
    if (dRes.data?.[0]) setSelectedDepId((p) => p || dRes.data[0].id);
    setPickups(pRes.data || []);
    setBuses(bRes.data || []);
    setPaxRows(paRes.data || []);
    setBookings(bkRes.data || []);
    setCollections(cRes.data || []);
  }, []);

  useEffect(() => {
    if (session?.user?.id) loadLeadWorkspace(session.user.id);
  }, [session?.user?.id, loadLeadWorkspace]);

  async function handleSignIn(e) {
    e.preventDefault();
    setAuthErr('');
    const { error } = await supabase.auth.signInWithPassword({
      email: loginForm.email.trim(),
      password: loginForm.password,
    });
    if (error) setAuthErr(error.message || 'Sign in failed.');
  }

  const today = new Date().toISOString().slice(0, 10);
  const currentAssign = assignments.find((a) => a.departure_id === selectedDepId) || null;
  const activeDep = departures.find((d) => d.id === selectedDepId) || null;

  const visiblePickups = useMemo(() => {
    const depPickups = pickups.filter((p) => p.departure_id === selectedDepId);
    if (!currentAssign || currentAssign.can_modify_other_pickups || !currentAssign.assigned_pickup_ids?.length) {
      return depPickups;
    }
    return depPickups.filter((p) => currentAssign.assigned_pickup_ids.includes(p.id));
  }, [pickups, selectedDepId, currentAssign]);

  const depPax = useMemo(
    () =>
      paxRows.filter(
        (pa) =>
          pa.departure_id === selectedDepId &&
          (!selectedPickupId || pa.pickup_point_id === selectedPickupId)
      ),
    [paxRows, selectedDepId, selectedPickupId]
  );

  async function updatePickupStatus(assignmentId, newStatus) {
    setErrMsg('');
    setStatusMsg('');
    const { data, error } = await supabase.rpc('lead_update_pickup_status', {
      p_assignment_id: assignmentId,
      p_new_status: newStatus,
      p_notes: `Updated by Trek Lead via Portal`,
    });
    if (error || !data?.ok) {
      setErrMsg(error?.message || data?.error || 'Could not update pickup status.');
      return;
    }
    setStatusMsg(`Updated pickup status to ${newStatus}.`);
    loadLeadWorkspace(session.user.id);
  }

  async function submitCollection(e) {
    e.preventDefault();
    if (!colForm.booking_id || !selectedDepId) return;
    const amountPaise = inrToPaise(Number(colForm.amount_inr || 0));
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
      setErrMsg('Enter a valid positive amount collected.');
      return;
    }
    setSubmitting(true);
    setErrMsg('');
    setStatusMsg('');
    try {
      const idemp = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `col-${Date.now()}`;
      const { data, error } = await supabase.rpc('lead_submit_collection_report', {
        p_booking_id: colForm.booking_id,
        p_departure_id: selectedDepId,
        p_amount_paise: amountPaise,
        p_collection_method: colForm.collection_method,
        p_upi_reference: colForm.upi_reference.trim() || null,
        p_lead_remarks: colForm.lead_remarks.trim() || null,
        p_idempotency_key: idemp,
      });
      if (error || !data?.ok) throw new Error(error?.message || data?.error || 'Failed to submit report.');

      await supabase.functions.invoke('admin-secure-ops', {
        body: { action: 'ops_notify_collection_submitted', report_id: data.report_id },
      }).catch(() => {});

      setColForm({ booking_id: '', amount_inr: '', collection_method: 'cash', upi_reference: '', lead_remarks: '' });
      setStatusMsg(
        `Collection report ${data.cash_receipt_ref || data.report_id.slice(0, 8)} submitted (Awaiting Admin Verification — booking balance updates only after admin approval).`
      );
      await loadLeadWorkspace(session.user.id);
    } catch (err) {
      setErrMsg(err?.message || 'Collection submission rejected.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!authReady) {
    return <div className="min-h-screen bg-slate-950 text-slate-100 grid place-items-center text-sm">Loading Trek Lead Portal…</div>;
  }

  if (!session?.user) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 grid place-items-center p-4">
        <form onSubmit={handleSignIn} className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 space-y-4">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-widest">
            <Compass size={16} /> Anthariksha Trek Lead Portal
          </div>
          <h1 className="text-xl font-bold">Trek Lead Field Sign-In</h1>
          <p className="text-xs text-slate-400">
            Least-privilege portal for assigned departures, pickup coordination, bus rosters, and pending collection reporting.
          </p>
          <input type="email" required value={loginForm.email} onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })} placeholder="lead@antharikshatrekkers.com" className="w-full h-10 px-3 rounded-lg bg-slate-950 border border-slate-700 text-sm" />
          <input type="password" required value={loginForm.password} onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })} placeholder="Password" className="w-full h-10 px-3 rounded-lg bg-slate-950 border border-slate-700 text-sm" />
          {authErr && <p className="text-xs text-red-400">{authErr}</p>}
          <button type="submit" className="w-full h-10 rounded-lg bg-emerald-500 text-slate-950 font-bold text-sm">Sign In to Field Portal</button>
        </form>
      </div>
    );
  }

  const isExpired = leadProfile?.access_expires_at && Date.parse(leadProfile.access_expires_at) <= Date.now();
  if (!leadProfile || !leadProfile.is_active || isExpired) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 grid place-items-center p-4">
        <div className="max-w-md rounded-2xl border border-red-500/30 bg-slate-900 p-6 text-center space-y-3">
          <AlertTriangle size={28} className="text-red-400 mx-auto" />
          <h1 className="text-lg font-bold">Trek Lead Access Unavailable</h1>
          <p className="text-xs text-slate-300">
            {isExpired ? 'Your assigned trek lead access window has expired.' : 'This account does not have an active Trek Lead profile assignment.'}
          </p>
          <button type="button" onClick={() => supabase.auth.signOut()} className="px-4 py-2 rounded-lg border border-slate-700 text-xs">
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">Trek Lead Field Dashboard</div>
          <div className="text-lg font-bold">{leadProfile.lead_name}</div>
        </div>
        <button type="button" onClick={() => supabase.auth.signOut()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs">
          <LogOut size={13} /> Sign Out
        </button>
      </header>

      <main className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6 text-xs">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-slate-400">Assigned Departure: </span>
            <select value={selectedDepId} onChange={(e) => { setSelectedDepId(e.target.value); setSelectedPickupId(''); }} className="ml-2 h-9 px-3 rounded bg-slate-950 border border-slate-700">
              {departures.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.trek_id} — {d.departure_date} {d.departure_date === today ? '(TODAY)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              ['departures', 'Overview', Compass],
              ['pickups', 'Pickup Management', MapPin],
              ['buses', 'Bus Roster', Bus],
              ['collections', 'Collection Report', IndianRupee],
              ['history', 'Assignment History', Clock],
            ].map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 ${
                  activeTab === id ? 'bg-emerald-500 text-slate-950 font-bold' : 'bg-slate-800 text-slate-300'
                }`}
              >
                <Icon size={13} /> {label}
              </button>
            ))}
          </div>
        </div>

        {statusMsg && <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-200 flex items-center gap-2"><CheckCircle2 size={14} /> {statusMsg}</div>}
        {errMsg && <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-red-200 flex items-center gap-2"><AlertTriangle size={14} /> {errMsg}</div>}

        {activeTab === 'departures' && activeDep && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
              <div className="font-bold text-sm">Departure Summary</div>
              <div>Trek: <strong>{activeDep.trek_id}</strong> · Date: <strong>{activeDep.departure_date}</strong></div>
              <div>Reporting Time: <strong>{activeDep.reporting_time || 'Check schedule'}</strong></div>
              <div>Emergency Contact: <strong className="inline-flex items-center gap-1"><Phone size={12} /> {activeDep.emergency_contact || '+91 99027 04361'}</strong></div>
              <div>Assigned Passengers: <strong>{depPax.length}</strong></div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2">
              <div className="font-bold text-sm">Scope &amp; Least-Privilege Guard</div>
              <p className="text-slate-300">
                You only see departures and pickup passengers explicitly assigned to your account. Booking amounts, invoices, refunds, and global customer lists remain restricted to Admin Finance controls.
              </p>
            </div>
          </div>
        )}

        {activeTab === 'pickups' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-sm">Assigned Pickup Roster</div>
              <select value={selectedPickupId} onChange={(e) => setSelectedPickupId(e.target.value)} className="h-9 px-3 rounded bg-slate-950 border border-slate-700">
                <option value="">All Authorized Pickups ({visiblePickups.length})</option>
                {visiblePickups.map((p) => <option key={p.id} value={p.id}>{p.location_name} ({p.reporting_time})</option>)}
              </select>
            </div>
            <div className="space-y-2">
              {depPax.map((pa) => {
                const bk = bookings.find((b) => b.id === pa.booking_id);
                const pk = pickups.find((p) => p.id === pa.pickup_point_id);
                return (
                  <div key={pa.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold">{bk?.full_name || pa.booking_id.slice(0, 8)} · <span className="font-mono text-emerald-400">{bk?.booking_code || bk?.booking_ref}</span></div>
                      <div className="text-slate-400">{bk?.party_size || 1} pax · Phone: {bk?.phone} · Pickup: {pk?.location_name || 'Unassigned'} ({pk?.reporting_time || ''})</div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {['pending', 'arrived', 'completed', 'no_show', 'cancelled'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => updatePickupStatus(pa.id, st)}
                          className={`px-2.5 py-1 rounded text-[11px] capitalize border ${
                            pa.pickup_status === st ? 'bg-emerald-500 text-slate-950 border-emerald-500 font-bold' : 'border-slate-700 text-slate-300'
                          }`}
                        >
                          {st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'buses' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
            <div className="font-bold text-sm">Assigned Bus Allocations</div>
            {buses.filter((b) => b.departure_id === selectedDepId).map((b) => (
              <div key={b.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                <div className="font-bold">{b.bus_name} ({b.vehicle_reg_no || 'Pending'})</div>
                <div className="text-slate-400">Operator: {b.bus_operator || '-'} · Driver: {b.driver_contact || '-'} · Capacity: {b.seating_capacity} seats · Route: {b.pickup_route || '-'}</div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'collections' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={submitCollection} className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
              <div className="font-bold text-sm flex items-center gap-2"><ShieldCheck size={15} className="text-emerald-400" /> Submit Payment Collection Report</div>
              <p className="text-slate-400">
                Submissions enter <strong>Awaiting Admin Verification</strong> and never directly mark bookings Paid.
              </p>
              <select required value={colForm.booking_id} onChange={(e) => setColForm({ ...colForm, booking_id: e.target.value })} className="w-full h-9 px-2.5 rounded bg-slate-950 border border-slate-700">
                <option value="">-- Select Assigned Pending-Balance Booking --</option>
                {depPax.map((pa) => {
                  const bk = bookings.find((b) => b.id === pa.booking_id);
                  if (!bk || Number(bk.outstanding_paise || 0) <= 0) return null;
                  return (
                    <option key={bk.id} value={bk.id}>
                      {bk.booking_code || bk.booking_ref} · {bk.full_name} — Pending: {formatPaise(bk.outstanding_paise)}
                    </option>
                  );
                })}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input required type="number" min={1} step="0.01" placeholder="Collected INR" value={colForm.amount_inr} onChange={(e) => setColForm({ ...colForm, amount_inr: e.target.value })} className="h-9 px-2.5 rounded bg-slate-950 border border-slate-700" />
                <select value={colForm.collection_method} onChange={(e) => setColForm({ ...colForm, collection_method: e.target.value })} className="h-9 px-2 rounded bg-slate-950 border border-slate-700">
                  <option value="cash">Cash</option>
                  <option value="upi">UPI (Transaction Ref Required)</option>
                  <option value="other_authorised">Other Authorised Method</option>
                </select>
              </div>
              <input placeholder={colForm.collection_method === 'upi' ? 'UPI Transaction Reference *' : 'Optional Cash / Reference Note'} value={colForm.upi_reference} onChange={(e) => setColForm({ ...colForm, upi_reference: e.target.value })} className="w-full h-9 px-2.5 rounded bg-slate-950 border border-slate-700" />
              <textarea rows={2} placeholder="Lead remarks" value={colForm.lead_remarks} onChange={(e) => setColForm({ ...colForm, lead_remarks: e.target.value })} className="w-full p-2.5 rounded bg-slate-950 border border-slate-700" />
              <button type="submit" disabled={submitting} className="w-full py-2.5 rounded-lg bg-emerald-500 text-slate-950 font-bold">
                {submitting ? 'Submitting…' : 'Submit Collection Report'}
              </button>
            </form>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2.5">
              <div className="font-bold text-sm flex items-center gap-2"><Clock size={14} /> My Submitted Collection History</div>
              {collections.length === 0 ? (
                <p className="text-slate-400">No collection reports submitted yet.</p>
              ) : (
                collections.map((c) => (
                  <div key={c.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 flex justify-between">
                    <div>
                      <div className="font-bold">{formatPaise(c.amount_paise)} ({c.collection_method.toUpperCase()})</div>
                      <div className="text-slate-400">Ref: {c.upi_reference || c.cash_receipt_ref || '-'}</div>
                    </div>
                    <span className="text-amber-300 font-semibold capitalize">{c.verification_status.replace(/_/g, ' ')}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
            <div className="font-bold text-sm flex items-center gap-2"><Clock size={14} className="text-emerald-400" /> Assigned Departure &amp; Duty History</div>
            {assignmentHistory.length === 0 ? (
              <p className="text-slate-400">No departure assignment records yet.</p>
            ) : (
              <div className="space-y-2">
                {assignmentHistory.map((ah) => {
                  const dep = departures.find((d) => d.id === ah.departure_id);
                  const expired = ah.access_expires_at && Date.parse(ah.access_expires_at) <= Date.now();
                  return (
                    <div key={ah.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold">{dep ? `${dep.trek_id} — ${dep.departure_date}` : `Departure ${String(ah.departure_id).slice(0, 8)}`}</div>
                        <div className="text-slate-400">
                          Role: <span className="uppercase">{ah.role_type}</span>
                          {ah.access_expires_at ? ` · Expiry: ${String(ah.access_expires_at).slice(0, 10)}` : ''}
                        </div>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${ah.is_active && !expired ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
                        {ah.is_active && !expired ? 'ACTIVE' : expired ? 'EXPIRED' : 'ENDED'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

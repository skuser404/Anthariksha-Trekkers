import { useCallback, useEffect, useMemo, useState } from 'react';
import { Users, MapPin, Bus, PlusCircle, ShieldAlert, CheckCircle2, UserX, RefreshCw, FileSpreadsheet } from 'lucide-react';
import TrekLeadParticipantSheetPanel from './TrekLeadParticipantSheetPanel.jsx';
import SupportAndPermitsView from './SupportAndPermitsView.jsx';
import { supabase } from '../../lib/supabase.js';
import { TREKS } from '../../data/trekCatalog.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, LiveBadge, toast } from '../editors/_shared.jsx';

export default function TrekLeadManagementView() {
  const { user, roleKey, canAccess, canMutate: canMutateFn } = useAdminControl();
  const canMutate = canMutateFn('bookings', 'update') || canMutateFn('bookings', 'approve');
  const [tab, setTab] = useState('departures');
  const [treks, setTreks] = useState([]);
  const [departures, setDepartures] = useState([]);
  const [pickups, setPickups] = useState([]);
  const [leads, setLeads] = useState([]);
  const [leadAssignments, setLeadAssignments] = useState([]);
  const [buses, setBuses] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [passengerAssignments, setPassengerAssignments] = useState([]);

  const [selectedDepId, setSelectedDepId] = useState('');
  const [depForm, setDepForm] = useState({ trek_id: TREKS[0]?.id || '', departure_date: new Date().toISOString().slice(0, 10), reporting_time: '05:30 AM', emergency_contact: '+91 91878 76375' });
  const [pickupForm, setPickupForm] = useState({ location_name: '', reporting_time: '05:45 AM', landmark: '' });
  const [leadForm, setLeadForm] = useState({ user_id: '', lead_name: '', lead_email: '', lead_phone: '', access_expires_at: '' });
  const [assignLeadForm, setAssignLeadForm] = useState({ lead_id: '', role_type: 'primary', bus_id: '', assigned_pickup_ids: [], can_modify_other_pickups: false, access_expires_at: '', responsibility_notes: '' });
  const [busForm, setBusForm] = useState({ bus_name: '', vehicle_reg_no: '', bus_operator: '', driver_contact: '', seating_capacity: 20, pickup_route: '', assigned_lead_id: '' });
  const [paxForm, setPaxForm] = useState({ booking_id: '', pickup_point_id: '', bus_id: '', assigned_lead_id: '' });
  const [leadEvents, setLeadEvents] = useState([]);
  const [leadsError, setLeadsError] = useState('');

  const activeLeads = useMemo(() => leads.filter((l) => l.is_active), [leads]);

  async function notifyLeadLifecycle(payload) {
    try {
      const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
        body: { action: 'ops_notify_lead_lifecycle', ...payload },
      });
      if (error || !data?.ok) {
        return { ok: false, error: data?.error || error?.message || 'Notification unavailable' };
      }
      return data;
    } catch {
      return { ok: false, error: 'Notification service temporarily unavailable' };
    }
  }

  const trekOptions = useMemo(() => {
    const map = new Map();
    for (const t of TREKS) map.set(t.id, t.name);
    for (const d of treks || []) map.set(d.id, d.name || d.id);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [treks]);

  const loadAll = useCallback(async () => {
    const [tRes, depRes, pkRes, lRes, laRes, bRes, bkRes, paRes, evRes] = await Promise.all([
      supabase.from('treks').select('id, name').order('name'),
      supabase.from('trek_departures').select('*').order('departure_date', { ascending: false }).limit(100),
      supabase.from('departure_pickup_points').select('*').order('sort_order'),
      supabase.from('trek_lead_profiles').select('*').order('lead_name'),
      supabase.from('trek_lead_assignments').select('*').order('created_at', { ascending: false }),
      supabase.from('bus_assignments').select('*').order('bus_name'),
      supabase.from('bookings').select('id, booking_code, booking_ref, trek_id, trek_name, trek_date, full_name, party_size, status, payment_status').order('created_at', { ascending: false }).limit(300),
      supabase.from('departure_passenger_assignments').select('*'),
      supabase.from('email_events').select('id, event_type, recipient_masked, subject, status, created_at').in('event_type', ['lead_invited', 'lead_departure_assigned', 'lead_assignment_modified', 'lead_assignment_cancelled', 'lead_departure_changed', 'lead_access_revoked']).order('created_at', { ascending: false }).limit(40),
    ]);
    setTreks(tRes.data || []);
    setDepartures(depRes.data || []);
    if (depRes.data?.[0]) setSelectedDepId((p) => p || depRes.data[0].id);
    setPickups(pkRes.data || []);
    setLeads(lRes.data || []);
    setLeadsError(lRes.error ? lRes.error.message || 'Could not load Trek Lead profiles.' : '');
    setLeadAssignments(laRes.data || []);
    setBuses(bRes.data || []);
    setBookings(bkRes.data || []);
    setPassengerAssignments(paRes.data || []);
    setLeadEvents(evRes.data || []);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (!canAccess('bookings')) {
    return (
      <EditorShell title="Trek Lead, Pickup & Bus Management" subtitle="Restricted module.">
        <p className="text-xs text-red-300">Bookings / Operations permission required.</p>
      </EditorShell>
    );
  }

  const activeDep = departures.find((d) => d.id === selectedDepId) || null;
  const depPickups = pickups.filter((p) => p.departure_id === selectedDepId);
  const depBuses = buses.filter((b) => b.departure_id === selectedDepId);
  const depLeads = leadAssignments.filter((la) => la.departure_id === selectedDepId);
  const depPax = passengerAssignments.filter((pa) => pa.departure_id === selectedDepId);

  const busSeatCount = (busId) =>
    passengerAssignments
      .filter((pa) => pa.bus_id === busId && pa.pickup_status !== 'cancelled')
      .reduce((sum, pa) => {
        const bk = bookings.find((b) => b.id === pa.booking_id);
        return sum + Number(bk?.party_size || 1);
      }, 0);

  async function createDeparture(e) {
    e.preventDefault();
    if (!canMutate) return;
    const { data, error } = await supabase
      .from('trek_departures')
      .upsert(
        {
          trek_id: depForm.trek_id,
          departure_date: depForm.departure_date,
          reporting_time: depForm.reporting_time,
          emergency_contact: depForm.emergency_contact,
          created_by: user?.id || null,
        },
        { onConflict: 'trek_id,departure_date' }
      )
      .select('*')
      .single();
    if (error) return toast(error.message, 'error');
    const existed = departures.some((d) => d.trek_id === depForm.trek_id && d.departure_date === depForm.departure_date);
    setSelectedDepId(data.id);
    toast(existed ? 'Departure updated; notifying assigned leads…' : 'Departure configured');
    if (existed) {
      const activeForDep = leadAssignments.filter((la) => la.departure_id === data.id && la.is_active);
      for (const la of activeForDep) {
        notifyLeadLifecycle({ event_type: 'lead_departure_changed', lead_id: la.lead_id, departure_id: data.id });
      }
    }
    loadAll();
  }

  async function addPickupPoint(e) {
    e.preventDefault();
    if (!canMutate || !selectedDepId || !pickupForm.location_name.trim()) return;
    const { error } = await supabase.from('departure_pickup_points').insert({
      departure_id: selectedDepId,
      location_name: pickupForm.location_name.trim(),
      reporting_time: pickupForm.reporting_time.trim() || '05:30 AM',
      landmark: pickupForm.landmark.trim() || null,
      sort_order: depPickups.length,
    });
    if (error) return toast(error.message, 'error');
    setPickupForm({ location_name: '', reporting_time: '05:45 AM', landmark: '' });
    toast('Pickup point added');
    loadAll();
  }

  async function registerLead(e) {
    e.preventDefault();
    if (!canMutate) return;
    // Use server-side short-lived Auth invitation & email dispatch (zero plaintext passwords)
    const uuid = leadForm.user_id.trim();
    const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
      body: {
        action: 'ops_invite_trek_lead',
        user_id: uuid || null,
        lead_name: leadForm.lead_name.trim(),
        lead_email: leadForm.lead_email.trim().toLowerCase(),
        lead_phone: leadForm.lead_phone.trim() || null,
        access_expires_at: leadForm.access_expires_at ? new Date(leadForm.access_expires_at).toISOString() : null,
      },
    });
    if (error || !data?.ok) {
      // Fallback to manual UUID profile upsert if UUID provided & Edge not yet deployed on staging
      if (uuid) {
        const { error: dbErr } = await supabase.from('trek_lead_profiles').upsert(
          {
            user_id: uuid,
            lead_name: leadForm.lead_name.trim(),
            lead_email: leadForm.lead_email.trim().toLowerCase(),
            lead_phone: leadForm.lead_phone.trim() || null,
            access_expires_at: leadForm.access_expires_at ? new Date(leadForm.access_expires_at).toISOString() : null,
            is_active: true,
            created_by: user?.id || null,
          },
          { onConflict: 'user_id' }
        );
        if (dbErr) return toast(dbErr.message, 'error');
        toast('Trek lead profile saved cleanly (configure Edge ops for automated invitation email).');
        setLeadForm({ user_id: '', lead_name: '', lead_email: '', lead_phone: '', access_expires_at: '' });
        loadAll();
        return;
      }
      return toast(data?.error || error?.message || 'Could not invite or save trek lead.', 'error');
    }
    setLeadForm({ user_id: '', lead_name: '', lead_email: '', lead_phone: '', access_expires_at: '' });
    toast(`Trek Lead saved (${data.inviteStatus}; email status: ${data.deliveryStatus}).`);
    loadAll();
  }

  async function toggleLeadRevoke(leadRow) {
    if (!canMutate) return;
    const revoking = Boolean(leadRow.is_active);
    const { error } = await supabase
      .from('trek_lead_profiles')
      .update({ is_active: !revoking })
      .eq('id', leadRow.id);
    if (error) return toast(error.message, 'error');
    if (revoking) {
      await supabase.from('trek_lead_assignments').update({ is_active: false }).eq('lead_id', leadRow.id);
      await notifyLeadLifecycle({ event_type: 'lead_access_revoked', lead_id: leadRow.id });
    }
    toast(revoking ? 'Lead access revoked immediately & notification queued' : 'Lead access re-enabled');
    loadAll();
  }

  async function cancelLeadAssignment(assignmentRow) {
    if (!canMutate || !assignmentRow?.id) return;
    const { data: edgeRes, error: edgeErr } = await supabase.functions.invoke('admin-secure-ops', {
      body: {
        action: 'ops_save_lead_assignment',
        departure_id: assignmentRow.departure_id,
        lead_id: assignmentRow.lead_id,
        cancel: true,
        is_active: false,
      },
    });
    if (!edgeErr && edgeRes?.ok) {
      toast(`Assignment cancelled & lead notified (${edgeRes.deliveryStatus || 'logged'}).`);
      loadAll();
      return;
    }
    const { error } = await supabase
      .from('trek_lead_assignments')
      .update({ is_active: false })
      .eq('id', assignmentRow.id);
    if (error) return toast(error.message, 'error');
    const mailRes = await notifyLeadLifecycle({
      event_type: 'lead_assignment_cancelled',
      lead_id: assignmentRow.lead_id,
      departure_id: assignmentRow.departure_id,
    });
    toast(`Assignment cancelled & lead notified (${mailRes.deliveryStatus || 'logged'}).`);
    loadAll();
  }

  async function assignLeadToDeparture(e) {
    e.preventDefault();
    if (!canMutate || !selectedDepId || !assignLeadForm.lead_id) return;
    const busName = depBuses.find((b) => b.id === assignLeadForm.bus_id)?.bus_name || '';
    const { data: edgeRes, error: edgeErr } = await supabase.functions.invoke('admin-secure-ops', {
      body: {
        action: 'ops_save_lead_assignment',
        departure_id: selectedDepId,
        lead_id: assignLeadForm.lead_id,
        role_type: assignLeadForm.role_type,
        bus_id: assignLeadForm.bus_id || null,
        bus_info: busName || 'All departure buses',
        assigned_pickup_ids: assignLeadForm.assigned_pickup_ids,
        can_modify_other_pickups: assignLeadForm.can_modify_other_pickups,
        responsibility_notes: assignLeadForm.responsibility_notes.trim() || null,
        access_expires_at: assignLeadForm.access_expires_at ? new Date(assignLeadForm.access_expires_at).toISOString() : null,
      },
    });
    if (!edgeErr && edgeRes?.ok) {
      toast(`Trek lead ${edgeRes.eventType === 'lead_assignment_modified' ? 'assignment updated' : 'assigned'} (${edgeRes.deliveryStatus || 'queued'})`);
      loadAll();
      return;
    }
    const wasAlreadyAssigned = leadAssignments.some(
      (la) => la.departure_id === selectedDepId && la.lead_id === assignLeadForm.lead_id && la.is_active
    );
    const { error } = await supabase.from('trek_lead_assignments').upsert(
      {
        departure_id: selectedDepId,
        lead_id: assignLeadForm.lead_id,
        role_type: assignLeadForm.role_type,
        bus_id: assignLeadForm.bus_id || null,
        assigned_pickup_ids: assignLeadForm.assigned_pickup_ids,
        can_modify_other_pickups: assignLeadForm.can_modify_other_pickups,
        responsibility_notes: assignLeadForm.responsibility_notes.trim() || null,
        access_expires_at: assignLeadForm.access_expires_at ? new Date(assignLeadForm.access_expires_at).toISOString() : null,
        is_active: true,
        assigned_by: user?.id || null,
      },
      { onConflict: 'departure_id,lead_id' }
    );
    if (error) return toast(error.message, 'error');
    const mailRes = await notifyLeadLifecycle({
      event_type: wasAlreadyAssigned ? 'lead_assignment_modified' : 'lead_departure_assigned',
      lead_id: assignLeadForm.lead_id,
      departure_id: selectedDepId,
      role_type: assignLeadForm.role_type,
      assigned_pickup_ids: assignLeadForm.assigned_pickup_ids,
      bus_info: busName || 'All departure buses',
      access_expires_at: assignLeadForm.access_expires_at || undefined,
    });
    toast(`Trek lead ${wasAlreadyAssigned ? 'assignment updated' : 'assigned'} (${mailRes.deliveryStatus || 'queued'})`);
    loadAll();
  }

  async function expireAndSyncLeadOutbox() {
    if (!canMutate) return;
    const { data, error } = await supabase.functions.invoke('admin-secure-ops', {
      body: { action: 'ops_expire_lead_assignments' },
    });
    if (error || !data?.ok) {
      return toast(data?.error || error?.message || 'Lead expiry sync requires deployed Edge function.', 'error');
    }
    toast(`Expired access cleaned; outbox processed (${data.processed || 0} notifications).`);
    loadAll();
  }

  async function createBus(e) {
    e.preventDefault();
    if (!canMutate || !selectedDepId) return;
    const cap = Number(busForm.seating_capacity || 0);
    if (cap <= 0) return toast('Seating capacity must be positive', 'error');
    const { error } = await supabase.from('bus_assignments').insert({
      departure_id: selectedDepId,
      bus_name: busForm.bus_name.trim(),
      vehicle_reg_no: busForm.vehicle_reg_no.trim() || null,
      bus_operator: busForm.bus_operator.trim() || null,
      driver_contact: busForm.driver_contact.trim() || null,
      seating_capacity: cap,
      pickup_route: busForm.pickup_route.trim() || null,
      assigned_lead_id: busForm.assigned_lead_id || null,
    });
    if (error) return toast(error.message, 'error');
    setBusForm({ bus_name: '', vehicle_reg_no: '', bus_operator: '', driver_contact: '', seating_capacity: 20, pickup_route: '', assigned_lead_id: '' });
    toast('Bus allocation added');
    loadAll();
  }

  async function assignBookingLogistics(e) {
    e.preventDefault();
    if (!canMutate || !selectedDepId || !paxForm.booking_id) return;
    if (paxForm.bus_id) {
      const busObj = depBuses.find((b) => b.id === paxForm.bus_id);
      const bkObj = bookings.find((b) => b.id === paxForm.booking_id);
      const existingAssign = depPax.find((pa) => pa.booking_id === paxForm.booking_id);
      const rawUsed = busSeatCount(paxForm.bus_id);
      const addPax = Number(bkObj?.party_size || 1);
      const used = existingAssign?.bus_id === paxForm.bus_id ? Math.max(0, rawUsed - addPax) : rawUsed;
      if (busObj && used + addPax > busObj.seating_capacity) {
        return toast(`Capacity blocked: ${used} + ${addPax} exceeds ${busObj.seating_capacity} seats.`, 'error');
      }
    }
    const { error } = await supabase.from('departure_passenger_assignments').upsert(
      {
        departure_id: selectedDepId,
        booking_id: paxForm.booking_id,
        pickup_point_id: paxForm.pickup_point_id || null,
        bus_id: paxForm.bus_id || null,
        assigned_lead_id: paxForm.assigned_lead_id || null,
      },
      { onConflict: 'departure_id,booking_id' }
    );
    if (error) return toast(error.message, 'error');
    toast('Booking assigned to departure pickup & bus');
    setPaxForm({ booking_id: '', pickup_point_id: '', bus_id: '', assigned_lead_id: '' });
    loadAll();
  }

  return (
    <EditorShell
      title="Trek Lead, Pickup Point & Bus Management"
      subtitle="Configure departure pickup locations, isolate Trek Lead roles & expiration, enforce bus seating capacities & link passenger rosters."
      action={
        <div className="flex items-center gap-2">
          <LiveBadge />
          {canMutate && (
            <button type="button" onClick={expireAndSyncLeadOutbox} className="px-3 py-1 rounded-full border border-amber-400/35 text-amber-200 text-xs inline-flex items-center gap-1">
              Sync Expiry &amp; Outbox
            </button>
          )}
          <button type="button" onClick={loadAll} className="px-3 py-1 rounded-full border border-cream/15 text-xs inline-flex items-center gap-1">
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      }
    >
      <div className="space-y-6 text-xs">
        {/* Global Departure Selector */}
        <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-[260px]">
            <label className="font-semibold text-ember shrink-0">Active Departure:</label>
            <select
              value={selectedDepId}
              onChange={(e) => setSelectedDepId(e.target.value)}
              className="flex-1 h-9 px-3 rounded-lg bg-base border border-cream/20"
            >
              <option value="">-- Select or create a departure below --</option>
              {departures.map((d) => {
                const name = trekOptions.find((t) => t.id === d.trek_id)?.name || d.trek_id;
                return (
                  <option key={d.id} value={d.id}>
                    {name} — {d.departure_date} ({d.status})
                  </option>
                );
              })}
            </select>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              ['departures', '1. Departures & Pickups', MapPin],
              ['leads', '2. Trek Leads & Expiry', Users],
              ['buses', '3. Buses & Passenger Allocation', Bus],
              ['plans', '4. Trek Plans, Sheets & Reports', FileSpreadsheet],
              ['permits_support', '5. Permits & Support', ShieldAlert],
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
        </div>

        {/* TAB 1: Departures & Multiple Pickup Points */}
        {tab === 'departures' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={createDeparture} className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-3">
              <div className="font-bold text-sm">Create / Update Trek Departure</div>
              <select value={depForm.trek_id} onChange={(e) => setDepForm({ ...depForm, trek_id: e.target.value })} className="w-full h-9 px-2.5 rounded bg-base border border-cream/15">
                {trekOptions.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2.5">
                <input type="date" required value={depForm.departure_date} onChange={(e) => setDepForm({ ...depForm, departure_date: e.target.value })} className="h-9 px-2.5 rounded bg-base border border-cream/15" />
                <input value={depForm.reporting_time} onChange={(e) => setDepForm({ ...depForm, reporting_time: e.target.value })} placeholder="Reporting time" className="h-9 px-2.5 rounded bg-base border border-cream/15" />
              </div>
              <input value={depForm.emergency_contact} onChange={(e) => setDepForm({ ...depForm, emergency_contact: e.target.value })} placeholder="Emergency coordinator phone" className="w-full h-9 px-2.5 rounded bg-base border border-cream/15" />
              {canMutate && <button type="submit" className="px-4 py-2 rounded-lg bg-ember text-base font-bold">Save Departure</button>}
            </form>

            <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-3">
              <div className="font-bold text-sm">Pickup Points for Active Departure ({depPickups.length})</div>
              {!activeDep ? (
                <p className="text-cream/60">Select or create a departure first.</p>
              ) : (
                <>
                  <form onSubmit={addPickupPoint} className="grid grid-cols-3 gap-2">
                    <input required placeholder="e.g. Silk Board / Custom" value={pickupForm.location_name} onChange={(e) => setPickupForm({ ...pickupForm, location_name: e.target.value })} className="h-9 px-2.5 rounded bg-base border border-cream/15" />
                    <input placeholder="05:45 AM" value={pickupForm.reporting_time} onChange={(e) => setPickupForm({ ...pickupForm, reporting_time: e.target.value })} className="h-9 px-2.5 rounded bg-base border border-cream/15" />
                    <button type="submit" disabled={!canMutate} className="h-9 rounded bg-moss text-base font-bold">+ Add Pickup</button>
                  </form>
                  <div className="space-y-1.5">
                    {depPickups.map((p) => (
                      <div key={p.id} className="flex justify-between items-center rounded bg-base px-3 py-2 border border-cream/10">
                        <span><strong>{p.location_name}</strong> · Reporting {p.reporting_time}</span>
                        <span className="text-[10.5px] font-mono text-cream/55">{p.id.slice(0, 8)}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: Trek Lead Accounts, Access Expiry & Multi-Lead Assignment */}
        {tab === 'leads' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-4">
              <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 p-3 text-amber-100 flex items-start gap-2">
                <ShieldAlert size={14} className="shrink-0 mt-0.5 text-amber-300" />
                <span>
                  Trek Leads use a dedicated least-privilege portal (`/trek-lead`). Registering a lead never grants Control Room admin permissions.
                </span>
              </div>

              <form onSubmit={registerLead} className="space-y-2.5">
                <div className="font-bold text-sm">Invite / Update Trek Lead (No Password Emailed)</div>
                <input placeholder="Optional Existing Auth UUID (leave blank to send short-lived Auth invite by email)" value={leadForm.user_id} onChange={(e) => setLeadForm({ ...leadForm, user_id: e.target.value })} className="w-full h-9 px-2.5 rounded bg-base border border-cream/15 font-mono" />
                <div className="grid grid-cols-2 gap-2">
                  <input required placeholder="Lead Name" value={leadForm.lead_name} onChange={(e) => setLeadForm({ ...leadForm, lead_name: e.target.value })} className="h-9 px-2.5 rounded bg-base border border-cream/15" />
                  <input required type="email" placeholder="Lead Email" value={leadForm.lead_email} onChange={(e) => setLeadForm({ ...leadForm, lead_email: e.target.value })} className="h-9 px-2.5 rounded bg-base border border-cream/15" />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="Phone" value={leadForm.lead_phone} onChange={(e) => setLeadForm({ ...leadForm, lead_phone: e.target.value })} className="h-9 px-2.5 rounded bg-base border border-cream/15" />
                  <input type="date" title="Access Expiry Date" value={leadForm.access_expires_at} onChange={(e) => setLeadForm({ ...leadForm, access_expires_at: e.target.value })} className="h-9 px-2.5 rounded bg-base border border-cream/15" />
                </div>
                {canMutate && <button type="submit" className="px-4 py-2 rounded-lg bg-ember text-base font-bold inline-flex items-center gap-1.5"><PlusCircle size={13} /> Invite &amp; Save Trek Lead</button>}
              </form>

              <div className="space-y-1.5 pt-2 border-t border-cream/10">
                {leadsError && (
                  <div className="rounded-lg border border-red-400/35 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-200">
                    Could not load Trek Lead accounts: {leadsError}
                  </div>
                )}
                {!leadsError && leads.length === 0 && (
                  <div className="rounded-lg border border-cream/15 bg-base/70 px-3 py-2.5 text-[11.5px] text-cream/70">
                    No Trek Lead login accounts registered yet. Add one above so they appear in Bus &amp; Departure dropdowns. (Note: Review QR leader names are display-only labels and do not create portal accounts.)
                  </div>
                )}
                {leads.map((l) => (
                  <div key={l.id} className="flex items-center justify-between rounded bg-base px-3 py-2 border border-cream/10">
                    <div>
                      <strong>{l.lead_name}</strong> ({l.lead_email})
                      <div className="text-[10.5px] text-cream/55">
                        {l.is_active ? 'Active' : 'Revoked'} {l.access_expires_at ? `· Expires ${String(l.access_expires_at).slice(0, 10)}` : ''}
                      </div>
                    </div>
                    {canMutate && (
                      <button type="button" onClick={() => toggleLeadRevoke(l)} className="px-2.5 py-1 rounded border border-red-400/35 text-red-200 text-[11px] inline-flex items-center gap-1">
                        <UserX size={11} /> {l.is_active ? 'Revoke' : 'Restore'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={assignLeadToDeparture} className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-3">
              <div className="font-bold text-sm">Assign Multiple Leads to Departure ({depLeads.length} assigned)</div>
              <select required value={assignLeadForm.lead_id} onChange={(e) => setAssignLeadForm({ ...assignLeadForm, lead_id: e.target.value })} className="w-full h-9 px-2.5 rounded bg-base border border-cream/15">
                <option value="">-- Select Trek Lead --</option>
                {leads.filter((l) => l.is_active).map((l) => (
                  <option key={l.id} value={l.id}>{l.lead_name} ({l.lead_email})</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <select value={assignLeadForm.role_type} onChange={(e) => setAssignLeadForm({ ...assignLeadForm, role_type: e.target.value })} className="h-9 px-2.5 rounded bg-base border border-cream/15">
                  <option value="primary">Primary Lead</option>
                  <option value="assistant">Assistant Lead</option>
                </select>
                <select value={assignLeadForm.bus_id} onChange={(e) => setAssignLeadForm({ ...assignLeadForm, bus_id: e.target.value })} className="h-9 px-2.5 rounded bg-base border border-cream/15">
                  <option value="">Any Bus / Unassigned</option>
                  {depBuses.map((b) => <option key={b.id} value={b.id}>{b.bus_name} ({b.seating_capacity} seats)</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-cream/65 mb-1">Assigned Pickup Points (hold Ctrl/Cmd to restrict lead)</label>
                <div className="flex flex-wrap gap-1.5">
                  {depPickups.map((p) => {
                    const checked = assignLeadForm.assigned_pickup_ids.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setAssignLeadForm((prev) => ({
                            ...prev,
                            assigned_pickup_ids: checked
                              ? prev.assigned_pickup_ids.filter((x) => x !== p.id)
                              : [...prev.assigned_pickup_ids, p.id],
                          }))
                        }
                        className={`px-2.5 py-1 rounded-full border text-[11px] ${checked ? 'bg-moss text-base border-moss font-bold' : 'bg-base border-cream/20'}`}
                      >
                        {p.location_name}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="flex items-center gap-2 text-cream/80">
                <input type="checkbox" checked={assignLeadForm.can_modify_other_pickups} onChange={(e) => setAssignLeadForm({ ...assignLeadForm, can_modify_other_pickups: e.target.checked })} />
                <span>Allow lead to modify other pickup points in emergency</span>
              </label>
              {canMutate && <button type="submit" className="px-4 py-2 rounded-lg bg-moss text-base font-bold inline-flex items-center gap-1.5"><CheckCircle2 size={13} /> Save Assignment</button>}

              <div className="space-y-1.5 pt-2 border-t border-cream/10">
                <div className="font-semibold text-cream/75">Departure Assignment History ({depLeads.length})</div>
                {depLeads.map((la) => {
                  const l = leads.find((x) => x.id === la.lead_id);
                  return (
                    <div key={la.id} className="rounded bg-base px-3 py-2 border border-cream/10 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong>{l?.lead_name || la.lead_id}</strong> · {la.role_type.toUpperCase()} ·{' '}
                        <span className={la.is_active ? 'text-moss' : 'text-red-300'}>{la.is_active ? 'ACTIVE' : 'CANCELLED / REVOKED'}</span>
                        <div className="text-[10.5px] text-cream/55">{la.assigned_pickup_ids?.length || 0} pickup(s){la.access_expires_at ? ` · Expires ${String(la.access_expires_at).slice(0, 10)}` : ''}</div>
                      </div>
                      {canMutate && la.is_active && (
                        <button type="button" onClick={() => cancelLeadAssignment(la)} className="px-2 py-1 rounded border border-red-400/35 text-red-200 text-[10.5px]">
                          Cancel Assignment
                        </button>
                      )}
                    </div>
                  );
                })}
                {leadEvents.length > 0 && (
                  <div className="pt-3 border-t border-cream/10 space-y-1">
                    <div className="font-semibold text-cream/70">Recent Lead Email Notifications</div>
                    {leadEvents.slice(0, 6).map((ev) => (
                      <div key={ev.id} className="text-[10.5px] text-cream/60 flex justify-between gap-2">
                        <span className="truncate">{ev.event_type.replace(/_/g, ' ')} → {ev.recipient_masked}</span>
                        <span className="font-mono text-amber-200">{ev.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </form>
          </div>
        )}

        {/* TAB 3: Bus Allocation, Capacity Guard & Passenger Assignment */}
        {tab === 'buses' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={createBus} className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-3">
              <div className="font-bold text-sm">Configure Bus &amp; Seating Capacity</div>
              <div className="grid grid-cols-2 gap-2">
                <input required placeholder="Bus Name (e.g. Tempo 1)" value={busForm.bus_name} onChange={(e) => setBusForm({ ...busForm, bus_name: e.target.value })} className="h-9 px-2.5 rounded bg-base border border-cream/15" />
                <input placeholder="Vehicle Reg (KA-01-...)" value={busForm.vehicle_reg_no} onChange={(e) => setBusForm({ ...busForm, vehicle_reg_no: e.target.value })} className="h-9 px-2.5 rounded bg-base border border-cream/15" />
                <input placeholder="Bus Operator" value={busForm.bus_operator} onChange={(e) => setBusForm({ ...busForm, bus_operator: e.target.value })} className="h-9 px-2.5 rounded bg-base border border-cream/15" />
                <input placeholder="Driver Contact" value={busForm.driver_contact} onChange={(e) => setBusForm({ ...busForm, driver_contact: e.target.value })} className="h-9 px-2.5 rounded bg-base border border-cream/15" />
                <input required type="number" min={1} max={120} placeholder="Capacity" value={busForm.seating_capacity} onChange={(e) => setBusForm({ ...busForm, seating_capacity: Number(e.target.value) })} className="h-9 px-2.5 rounded bg-base border border-cream/15" />
                <select value={busForm.assigned_lead_id} onChange={(e) => setBusForm({ ...busForm, assigned_lead_id: e.target.value })} className="h-9 px-2 rounded bg-base border border-cream/15">
                  <option value="">{activeLeads.length ? 'Assigned Lead (optional)' : 'No registered leads yet'}</option>
                  {activeLeads.map((l) => <option key={l.id} value={l.id}>{l.lead_name}</option>)}
                </select>
              </div>
              {leadsError && (
                <div className="rounded-lg border border-red-400/35 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-200">
                  Could not load Trek Leads: {leadsError}
                </div>
              )}
              {!leadsError && activeLeads.length === 0 && (
                <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-100 flex flex-wrap items-center justify-between gap-2">
                  <span>No active Trek Lead accounts registered yet. You can save the bus unassigned or invite a lead first.</span>
                  <button type="button" onClick={() => setTab('leads')} className="underline font-semibold text-amber-200 hover:text-white shrink-0">
                    Go to Tab 2: Invite Trek Lead
                  </button>
                </div>
              )}
              <input placeholder="Pickup Route Summary" value={busForm.pickup_route} onChange={(e) => setBusForm({ ...busForm, pickup_route: e.target.value })} className="w-full h-9 px-2.5 rounded bg-base border border-cream/15" />
              {canMutate && <button type="submit" className="px-4 py-2 rounded-lg bg-ember text-base font-bold">Add Bus Allocation</button>}

              <div className="space-y-1.5 pt-2 border-t border-cream/10">
                {depBuses.map((b) => {
                  const used = busSeatCount(b.id);
                  return (
                    <div key={b.id} className="rounded bg-base px-3 py-2 border border-cream/10 flex justify-between">
                      <span><strong>{b.bus_name}</strong> ({b.vehicle_reg_no || 'Reg Pending'})</span>
                      <span className={used >= b.seating_capacity ? 'text-amber-300 font-bold' : 'text-moss font-bold'}>
                        {used} / {b.seating_capacity} seats used
                      </span>
                    </div>
                  );
                })}
              </div>
            </form>

            <form onSubmit={assignBookingLogistics} className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-5 space-y-3">
              <div className="font-bold text-sm">Assign Booking to Pickup, Bus &amp; Lead ({depPax.length} linked)</div>
              <select required value={paxForm.booking_id} onChange={(e) => setPaxForm({ ...paxForm, booking_id: e.target.value })} className="w-full h-9 px-2 rounded bg-base border border-cream/15">
                <option value="">-- Select Confirmed Booking --</option>
                {bookings
                  .filter((b) => b.status !== 'cancelled' && (!activeDep?.trek_id || !b.trek_id || b.trek_id === activeDep.trek_id))
                  .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.booking_code || b.booking_ref || b.id.slice(0, 8)} · {b.full_name} ({b.party_size} pax · {b.trek_name || b.trek_id}{b.trek_date ? ` · ${String(b.trek_date).slice(0, 10)}` : ''})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <select value={paxForm.pickup_point_id} onChange={(e) => setPaxForm({ ...paxForm, pickup_point_id: e.target.value })} className="h-9 px-2 rounded bg-base border border-cream/15">
                  <option value="">Pickup Point</option>
                  {depPickups.map((p) => <option key={p.id} value={p.id}>{p.location_name}</option>)}
                </select>
                <select value={paxForm.bus_id} onChange={(e) => setPaxForm({ ...paxForm, bus_id: e.target.value })} className="h-9 px-2 rounded bg-base border border-cream/15">
                  <option value="">Assign Bus</option>
                  {depBuses.map((b) => <option key={b.id} value={b.id}>{b.bus_name} ({busSeatCount(b.id)}/{b.seating_capacity})</option>)}
                </select>
                <select value={paxForm.assigned_lead_id} onChange={(e) => setPaxForm({ ...paxForm, assigned_lead_id: e.target.value })} className="h-9 px-2 rounded bg-base border border-cream/15">
                  <option value="">{activeLeads.length ? 'Assign Lead' : 'No leads yet'}</option>
                  {activeLeads.map((l) => <option key={l.id} value={l.id}>{l.lead_name}</option>)}
                </select>
              </div>
              {canMutate && <button type="submit" className="px-4 py-2 rounded-lg bg-moss text-base font-bold">Save Passenger Assignment</button>}

              <div className="space-y-1.5 pt-2 border-t border-cream/10 max-h-48 overflow-y-auto">
                {depPax.map((pa) => {
                  const bk = bookings.find((b) => b.id === pa.booking_id);
                  const pk = depPickups.find((p) => p.id === pa.pickup_point_id);
                  const bus = depBuses.find((b) => b.id === pa.bus_id);
                  return (
                    <div key={pa.id} className="rounded bg-base px-3 py-2 border border-cream/10 flex justify-between gap-2">
                      <span><strong>{bk?.full_name || pa.booking_id.slice(0, 8)}</strong> ({bk?.party_size || 1} pax)</span>
                      <span className="text-cream/65">{pk?.location_name || 'No Pickup'} · {bus?.bus_name || 'No Bus'} · <strong>{pa.pickup_status}</strong></span>
                    </div>
                  );
                })}
              </div>
            </form>
          </div>
        )}

        {/* TAB 4: Trek Plans, Participant Sheets & Versioned Reports */}
        {tab === 'plans' && (
          <TrekLeadParticipantSheetPanel
            trekOptions={trekOptions}
            leads={leads}
            departures={departures}
            canMutate={canMutate}
            roleKey={roleKey}
          />
        )}

        {/* TAB 5: Permits, Private Docs & Customer Support */}
        {tab === 'permits_support' && <SupportAndPermitsView />}
      </div>
    </EditorShell>
  );
}

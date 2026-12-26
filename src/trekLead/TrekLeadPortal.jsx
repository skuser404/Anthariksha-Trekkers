import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  UserCheck,
  Compass,
  Clock,
  Users,
  Search,
  ClipboardCheck,
  IndianRupee,
  FileText,
  Camera,
  MapPin,
  Bus,
  Phone,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Upload
} from 'lucide-react';
import { supabase, supabaseEnabled } from '../lib/supabase.js';
import { formatPaise, inrToPaise } from '../lib/pricing.js';
import { validateImageFile } from '../lib/imageValidation.js';
import {
  OPS_PERMISSIONS_MATRIX,
  TREK_LOCATION_OPTIONS,
  PHOTO_EVIDENCE_CATEGORIES,
  calculateAttendanceSummary,
  validateFieldCollectionInput,
  buildReportVersionSnapshot
} from '../lib/trekLeadOperations.js';

const PORTAL_SECTIONS = [
  { id: 'accounts', label: 'Accounts', icon: UserCheck },
  { id: 'plans', label: 'Trek Plans', icon: Compass },
  { id: 'history', label: 'History of Plans', icon: Clock },
  { id: 'guides', label: 'Trek Guides', icon: Users },
  { id: 'participants', label: 'Assigned Participants', icon: Search },
  { id: 'attendance', label: 'Attendance', icon: ClipboardCheck },
  { id: 'collections', label: 'Payment Collection', icon: IndianRupee },
  { id: 'reports', label: 'Trek Reports', icon: FileText },
  { id: 'photos', label: 'Photo Uploads', icon: Camera }
];

const EVIDENCE_MIME_OK = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;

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

  // Step 99 Trek Plan Operations State
  const [plans, setPlans] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [planGuides, setPlanGuides] = useState([]);
  const [planParticipants, setPlanParticipants] = useState([]);
  const [attendanceLogs, setAttendanceLogs] = useState([]);
  const [planCollections, setPlanCollections] = useState([]);
  const [completionReport, setCompletionReport] = useState(null);
  const [reportVersions, setReportVersions] = useState([]);
  const [evidencePhotos, setEvidencePhotos] = useState([]);
  const [signedEvidenceUrls, setSignedEvidenceUrls] = useState({});
  const [tokenVerifyInfo, setTokenVerifyInfo] = useState(null);

  const [activeTab, setActiveTab] = useState('plans');
  const [selectedDepId, setSelectedDepId] = useState('');
  const [selectedPickupId, setSelectedPickupId] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  // Assigned Participants searchable dropdown
  const [participantSearch, setParticipantSearch] = useState('');
  const [selectedParticipantId, setSelectedParticipantId] = useState('');

  // Attendance state
  const [attendanceLocation, setAttendanceLocation] = useState(TREK_LOCATION_OPTIONS[0]);
  const [attendanceNotes, setAttendanceNotes] = useState('');
  const [useManualCounts, setUseManualCounts] = useState(false);
  const [manualCounts, setManualCounts] = useState({ total: 1, present: 0, absent: 0 });
  const [localAttendanceOverrides, setLocalAttendanceOverrides] = useState({});

  // Payment Collection form (separate immutable ledger)
  const [colForm, setColForm] = useState({
    participant_id: '',
    booking_id: '',
    amount_inr: '',
    collection_method: 'cash',
    upi_reference: '',
    location: TREK_LOCATION_OPTIONS[0],
    lead_remarks: ''
  });

  // Versioned Trek Completion Report form
  const [reportForm, setReportForm] = useState({
    summary: '',
    weather_trail_notes: '',
    transport_punctuality: '',
    safety_incidents_notes: '',
    absentee_followup_notes: '',
    recommendations: ''
  });

  // Photo Upload state
  const [photoCategory, setPhotoCategory] = useState(PHOTO_EVIDENCE_CATEGORIES[0].value);
  const [photoLocation, setPhotoLocation] = useState(TREK_LOCATION_OPTIONS[0]);
  const [photoCaption, setPhotoCaption] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!supabaseEnabled || !supabase) {
      setAuthReady(true);
      return;
    }
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setSession(data?.session || null);
      setAuthReady(true);
    }).catch(() => {
      if (!cancelled) setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => {
      if (!cancelled) setSession(s || null);
    });
    return () => {
      cancelled = true;
      sub?.subscription?.unsubscribe();
    };
  }, []);

  const loadPlanDetails = useCallback(async (planId) => {
    if (!supabaseEnabled || !supabase || !planId) return;
    const [gRes, paRes, aRes, cRes, rRes, eRes] = await Promise.all([
      supabase.from('trek_lead_plan_guides').select('*').eq('plan_id', planId).order('display_order'),
      supabase.from('trek_lead_plan_participants').select('*').eq('plan_id', planId).order('participant_name'),
      supabase.from('trek_lead_attendance_logs').select('*').eq('plan_id', planId).order('recorded_at', { ascending: false }).limit(20),
      supabase.from('trek_lead_plan_collections').select('*').eq('plan_id', planId).order('collected_at', { ascending: false }),
      supabase.from('trek_lead_completion_reports').select('*').eq('plan_id', planId).maybeSingle(),
      supabase.from('trek_lead_evidence_photos').select('*').eq('plan_id', planId).order('created_at', { ascending: false }).limit(30)
    ]);

    const paxList = paRes.data || [];
    const detailErr = gRes.error || paRes.error || aRes.error || cRes.error || rRes.error || eRes.error;
    if (detailErr) {
      setErrMsg('Some plan details could not be loaded. Please refresh and try again.');
    }
    setPlanGuides(gRes.data || []);
    setPlanParticipants(paxList);
    setAttendanceLogs(aRes.data || []);
    setPlanCollections(cRes.data || []);
    setCompletionReport(rRes.data || null);
    setEvidencePhotos(eRes.data || []);

    if (paxList.length > 0) {
      setSelectedParticipantId((prev) => prev || paxList[0].id);
      setColForm((c) => (c.participant_id ? c : { ...c, participant_id: paxList[0].id }));
    }

    if (rRes.data?.id) {
      const vRes = await supabase
        .from('trek_lead_report_versions')
        .select('*')
        .eq('report_id', rRes.data.id)
        .order('version_no', { ascending: false });
      setReportVersions(vRes.data || []);
    } else {
      setReportVersions([]);
    }

    const paths = (eRes.data || []).map((x) => x.storage_path).filter(Boolean);
    if (paths.length > 0 && supabase.storage?.from) {
      const { data: signed } = await supabase.storage.from('ops-evidence').createSignedUrls(paths, 600);
      if (Array.isArray(signed)) {
        const map = {};
        for (const row of signed) {
          if (row?.path && row?.signedUrl) map[row.path] = row.signedUrl;
        }
        setSignedEvidenceUrls(map);
      }
    } else {
      setSignedEvidenceUrls({});
    }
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
      setPlans([]);
      return;
    }
    setLeadProfile(lp);

    // Resolve single-use assignment link token safely and scrub URL token
    if (typeof window !== 'undefined' && window.location.search) {
      const sp = new URLSearchParams(window.location.search);
      const rawToken = sp.get('token');
      const requestedPlan = sp.get('plan');
      if (requestedPlan) setSelectedPlanId(requestedPlan);
      if (rawToken) {
        // Scrub token from the URL immediately before RPC call so React StrictMode
        // or concurrent navigations cannot replay the single-use link token.
        sp.delete('token');
        const nextUrl = `${window.location.pathname}${sp.toString() ? `?${sp.toString()}` : ''}${window.location.hash || ''}`;
        window.history.replaceState(null, '', nextUrl);
        let tokData = null;
        try {
          const { data } = await supabase.rpc('resolve_lead_plan_token', { p_token: rawToken });
          tokData = data || null;
        } catch {
          tokData = null;
        }
        if (tokData) {
          setTokenVerifyInfo(tokData);
          if (tokData.valid && tokData.plan_id) setSelectedPlanId(tokData.plan_id);
        }
      }
    }

    const [aRes, histAssignRes, dRes, pRes, bRes, paRes, bkRes, cRes, planRes] = await Promise.all([
      supabase.from('trek_lead_assignments').select('*').eq('lead_id', lp.id).eq('is_active', true),
      supabase.from('trek_lead_assignments').select('*').eq('lead_id', lp.id).order('created_at', { ascending: false }).limit(50),
      supabase.from('trek_departures').select('*').order('departure_date', { ascending: true }),
      supabase.from('departure_pickup_points').select('*').order('sort_order'),
      supabase.from('bus_assignments').select('*'),
      supabase.from('departure_passenger_assignments').select('*'),
      supabase.from('bookings').select('id, booking_code, booking_ref, trek_id, trek_name, trek_date, full_name, phone, party_size, payment_status, outstanding_paise, emergency_contact'),
      supabase.from('collection_reports').select('*').eq('lead_id', lp.id).order('created_at', { ascending: false }),
      supabase.from('trek_lead_plans').select('*').eq('assigned_lead_id', lp.id).order('departure_date', { ascending: false })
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

    const fetchedPlans = planRes.data || [];
    setPlans(fetchedPlans);
    const chosenPlan = selectedPlanId || fetchedPlans[0]?.id || '';
    if (chosenPlan) {
      if (!selectedPlanId) {
        // Setting selectedPlanId triggers the effect below once, avoiding a duplicate initial load.
        setSelectedPlanId(chosenPlan);
      } else {
        await loadPlanDetails(chosenPlan);
      }
    }
  }, [selectedPlanId, loadPlanDetails]);

  useEffect(() => {
    if (session?.user?.id) loadLeadWorkspace(session.user.id);
  }, [session?.user?.id, loadLeadWorkspace]);

  useEffect(() => {
    if (selectedPlanId && leadProfile?.is_active) {
      loadPlanDetails(selectedPlanId);
    }
  }, [selectedPlanId, leadProfile?.is_active, loadPlanDetails]);

  async function handleSignIn(e) {
    e.preventDefault();
    setAuthErr('');
    const now = Date.now();
    let failCount = 0;
    let lockUntil = 0;
    try {
      const raw = JSON.parse(sessionStorage.getItem('anth_lead_login_guard') || '{}');
      failCount = Number(raw.fails || 0);
      lockUntil = Number(raw.lockUntil || 0);
    } catch { /* ignore storage errors */ }
    if (lockUntil > now) {
      setAuthErr(`Too many failed attempts. Wait ${Math.ceil((lockUntil - now) / 1000)}s before retrying.`);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: loginForm.email.trim(),
      password: loginForm.password
    });
    if (error) {
      const nextFails = failCount + 1;
      const nextLock = nextFails >= 5 ? now + 60_000 : 0;
      try {
        sessionStorage.setItem('anth_lead_login_guard', JSON.stringify({ fails: nextLock ? 0 : nextFails, lockUntil: nextLock }));
      } catch { /* ignore */ }
      setAuthErr(nextLock ? 'Too many failed attempts. Please wait 60 seconds before trying again.' : 'Invalid email or password.');
      return;
    }
    try { sessionStorage.removeItem('anth_lead_login_guard'); } catch { /* ignore */ }
  }

  const today = new Date().toISOString().slice(0, 10);
  const activePlan = plans.find((p) => p.id === selectedPlanId) || null;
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

  // Unified searchable participant list (prioritizes Step 99 plan participants; falls back cleanly to assigned departure pax)
  const effectiveParticipants = useMemo(() => {
    if (planParticipants.length > 0) return planParticipants;
    return depPax.map((pa) => {
      const bk = bookings.find((b) => b.id === pa.booking_id);
      const pk = pickups.find((p) => p.id === pa.pickup_point_id);
      return {
        id: pa.booking_id,
        _isLegacyBooking: true,
        booking_id: pa.booking_id,
        booking_ref: bk?.booking_code || bk?.booking_ref || String(pa.booking_id || '').slice(0, 8),
        participant_name: bk?.full_name || 'Assigned Trekker',
        email: '',
        phone: bk?.phone || '',
        pickup_location: pk?.location_name || activeDep?.trek_id || 'Pickup Point',
        emergency_contact: bk?.emergency_contact || '',
        expected_amount_paise: Number(bk?.outstanding_paise || 0),
        paid_before_trek_paise: 0,
        pending_amount_paise: Number(bk?.outstanding_paise || 0),
        attendance_status: pa.pickup_status || 'pending'
      };
    });
  }, [planParticipants, depPax, bookings, pickups, activeDep]);

  const filteredParticipants = useMemo(() => {
    const q = participantSearch.trim().toLowerCase();
    if (!q) return effectiveParticipants;
    return effectiveParticipants.filter((p) =>
      `${p.participant_name || ''} ${p.booking_ref || ''} ${p.email || ''} ${p.phone || ''} ${p.pickup_location || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [effectiveParticipants, participantSearch]);

  const selectedParticipant =
    effectiveParticipants.find((p) => p.id === selectedParticipantId) || filteredParticipants[0] || null;

  const attendanceWithLocal = useMemo(
    () =>
      effectiveParticipants.map((p) => ({
        ...p,
        attendance_status: localAttendanceOverrides[p.id] || p.attendance_status || 'pending'
      })),
    [effectiveParticipants, localAttendanceOverrides]
  );

  const attendancePreview = useMemo(
    () => calculateAttendanceSummary(attendanceWithLocal, useManualCounts ? manualCounts : null),
    [attendanceWithLocal, useManualCounts, manualCounts]
  );

  const totalPlanCollectedPaise = useMemo(
    () => planCollections.reduce((sum, c) => sum + Number(c.amount_paise || 0), 0),
    [planCollections]
  );

  async function updatePickupStatus(assignmentId, newStatus) {
    setErrMsg('');
    setStatusMsg('');
    const { data, error } = await supabase.rpc('lead_update_pickup_status', {
      p_assignment_id: assignmentId,
      p_new_status: newStatus,
      p_notes: 'Updated by Trek Lead via Portal'
    });
    if (error || !data?.ok) {
      setErrMsg(error?.message || data?.error || 'Could not update pickup status.');
      return;
    }
    setStatusMsg(`Updated pickup status to ${newStatus}.`);
    loadLeadWorkspace(session.user.id);
  }

  async function savePlanAttendance(e) {
    e.preventDefault();
    if (!activePlan) {
      setErrMsg('No saved Trek Plan selected yet. Ask Operations to save a Trek Plan under Tab 4.');
      return;
    }
    if (!attendancePreview.ok) {
      setErrMsg(attendancePreview.error);
      return;
    }
    setSubmitting(true);
    setErrMsg('');
    setStatusMsg('');
    try {
      const updates = Object.entries(localAttendanceOverrides)
        .filter(([id]) => planParticipants.some((p) => p.id === id))
        .map(([id, status]) => ({ id, status }));

      const { data, error } = await supabase.rpc('lead_record_plan_attendance', {
        p_plan_id: activePlan.id,
        p_location: attendanceLocation || activePlan.location,
        p_total: attendancePreview.total,
        p_present: attendancePreview.present,
        p_absent: attendancePreview.absent,
        p_absent_names: attendancePreview.absentNames,
        p_participant_updates: updates,
        p_notes: attendanceNotes.trim() || null
      });
      if (error || !data?.ok) throw new Error(error?.message || data?.error || 'Failed to save attendance.');
      setLocalAttendanceOverrides({});
      setStatusMsg(`Attendance recorded cleanly: ${data.attendance_percentage}% present.`);
      await loadPlanDetails(activePlan.id);
    } catch (err) {
      setErrMsg(err?.message || 'Attendance save failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitFieldCollection(e) {
    e.preventDefault();
    setErrMsg('');
    setStatusMsg('');

    const pax = effectiveParticipants.find((p) => p.id === (colForm.participant_id || selectedParticipant?.id));
    const check = validateFieldCollectionInput({
      participant: pax,
      amountInr: colForm.amount_inr,
      method: colForm.collection_method,
      reference: colForm.upi_reference,
      location: colForm.location,
      remarks: colForm.lead_remarks
    });
    if (!check.ok) {
      setErrMsg(check.error);
      return;
    }

    setSubmitting(true);
    try {
      const idemp = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `col-${Date.now()}`;
      if (activePlan && pax && !pax._isLegacyBooking) {
        const { data, error } = await supabase.rpc('lead_submit_plan_collection', {
          p_plan_id: activePlan.id,
          p_participant_id: pax.id,
          p_amount_paise: check.amountPaise,
          p_method: check.method,
          p_location: check.location,
          p_reference: check.reference,
          p_remarks: check.remarks,
          p_idempotency_key: idemp
        });
        if (error || !data?.ok) throw new Error(error?.message || data?.error || 'Field collection rejected.');
        setColForm((prev) => ({ ...prev, amount_inr: '', upi_reference: '', lead_remarks: '' }));
        setStatusMsg(`Offline Field Ledger entry recorded (${check.method.toUpperCase()} — Awaiting Admin Verification). Gateway booking totals were NOT modified.`);
        await loadPlanDetails(activePlan.id);
      } else {
        const bookingId = pax?.booking_id || colForm.booking_id;
        if (!bookingId || !selectedDepId) throw new Error('Select an assigned pending booking.');
        const { data, error } = await supabase.rpc('lead_submit_collection_report', {
          p_booking_id: bookingId,
          p_departure_id: selectedDepId,
          p_amount_paise: check.amountPaise,
          p_collection_method: check.method,
          p_upi_reference: check.reference,
          p_lead_remarks: check.remarks,
          p_idempotency_key: idemp
        });
        if (error || !data?.ok) throw new Error(error?.message || data?.error || 'Failed to submit report.');

        await supabase.functions.invoke('admin-secure-ops', {
          body: { action: 'ops_notify_collection_submitted', report_id: data.report_id }
        }).catch(() => {});

        setColForm((prev) => ({ ...prev, booking_id: '', amount_inr: '', upi_reference: '', lead_remarks: '' }));
        setStatusMsg(`Collection report ${data.cash_receipt_ref || String(data.report_id).slice(0, 8)} submitted (Awaiting Admin Verification).`);
        await loadLeadWorkspace(session.user.id);
      }
    } catch (err) {
      setErrMsg(err?.message || 'Collection submission rejected.');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitVersionedReport(e) {
    e.preventDefault();
    if (!activePlan) {
      setErrMsg('No saved Trek Plan selected.');
      return;
    }
    const built = buildReportVersionSnapshot({
      existingVersions: reportVersions,
      form: {
        ...reportForm,
        attendance_percentage: attendanceLogs[0]?.attendance_percentage ?? attendancePreview.percentage ?? 0,
        total_collected_inr: Math.round(totalPlanCollectedPaise / 100)
      },
      actorEmail: leadProfile?.lead_email || ''
    });
    if (!built.ok) {
      setErrMsg(built.error);
      return;
    }
    setSubmitting(true);
    setErrMsg('');
    setStatusMsg('');
    try {
      const { data, error } = await supabase.rpc('lead_submit_plan_report', {
        p_plan_id: activePlan.id,
        p_form: {
          ...built.snapshot,
          total_collected_paise: totalPlanCollectedPaise
        }
      });
      if (error || !data?.ok) throw new Error(error?.message || data?.error || 'Report submission failed.');
      setStatusMsg(`Trek Completion Report v${data.version_no} submitted for Operations / Admin review.`);
      await loadPlanDetails(activePlan.id);
    } catch (err) {
      setErrMsg(err?.message || 'Could not submit completion report.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePhotoUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrMsg('');
    setStatusMsg('');
    if (!activePlan) {
      setErrMsg('Select a saved Trek Plan before uploading field evidence.');
      return;
    }
    if (!EVIDENCE_MIME_OK.has(file.type)) {
      setErrMsg('Only JPEG, PNG, or WebP evidence images are allowed.');
      return;
    }
    if (file.size > MAX_EVIDENCE_BYTES) {
      setErrMsg('Evidence image exceeds 5 MB limit.');
      return;
    }

    setSubmitting(true);
    try {
      const meta = await validateImageFile(file, { maxBytes: MAX_EVIDENCE_BYTES });
      const ext = meta.mime === 'image/png' ? 'png' : meta.mime === 'image/webp' ? 'webp' : 'jpg';
      const rand = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const storagePath = `plans/${activePlan.id}/${rand}.${ext}`;
      const { error: upErr } = await supabase.storage.from('ops-evidence').upload(storagePath, file, {
        contentType: meta.mime,
        upsert: false
      });
      if (upErr) throw upErr;

      const { error: dbErr } = await supabase.from('trek_lead_evidence_photos').insert({
        plan_id: activePlan.id,
        departure_id: activePlan.departure_id || null,
        lead_id: leadProfile.id,
        storage_bucket: 'ops-evidence',
        storage_path: storagePath,
        category: photoCategory,
        location: photoLocation || activePlan.location,
        caption: photoCaption.trim() || null
      });
      if (dbErr) throw dbErr;

      setPhotoCaption('');
      setStatusMsg('Evidence photo securely uploaded to private ops-evidence bucket.');
      await loadPlanDetails(activePlan.id);
    } catch (err) {
      setErrMsg(err?.message || 'Photo upload failed.');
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
            Least-privilege portal for assigned departures, Trek Plans, participant check-ins, field attendance, collection ledgers, and evidence uploads.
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
          <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
            Anthariksha Trek Lead Operations · 9-Module Workspace
          </div>
          <div className="text-lg font-bold">{leadProfile.lead_name}</div>
        </div>
        <button type="button" onClick={() => supabase.auth.signOut()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-xs">
          <LogOut size={13} /> Sign Out
        </button>
      </header>

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6 text-xs">
        {tokenVerifyInfo && (
          <div className={`rounded-xl border p-3 flex items-center gap-2 ${tokenVerifyInfo.valid ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200' : 'border-amber-500/40 bg-amber-500/10 text-amber-200'}`}>
            <ShieldCheck size={15} />
            {tokenVerifyInfo.valid
              ? `Assignment Link Verified · Expires ${String(tokenVerifyInfo.expires_at).slice(0, 10)}`
              : `Assignment token notice: ${tokenVerifyInfo.reason}`}
          </div>
        )}

        {/* Active Plan / Departure Switcher + 9-Section Navigation */}
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-4">
            {plans.length > 0 && (
              <div className="flex items-center gap-2">
                <label className="text-slate-400 font-semibold">Trek Plan:</label>
                <select value={selectedPlanId} onChange={(e) => setSelectedPlanId(e.target.value)} className="h-9 px-3 rounded bg-slate-950 border border-slate-700">
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>{p.title} ({p.departure_date})</option>
                  ))}
                </select>
              </div>
            )}
            {departures.length > 0 && (
              <div className="flex items-center gap-2">
                <label className="text-slate-400 font-semibold">Departure Roster:</label>
                <select value={selectedDepId} onChange={(e) => { setSelectedDepId(e.target.value); setSelectedPickupId(''); }} className="h-9 px-3 rounded bg-slate-950 border border-slate-700">
                  {departures.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.trek_id} — {d.departure_date} {d.departure_date === today ? '(TODAY)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <nav aria-label="Trek Lead Portal Sections" className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-800">
            {PORTAL_SECTIONS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                data-portal-tab={id}
                className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                  activeTab === id ? 'bg-emerald-500 text-slate-950 font-bold' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Icon size={13} /> {label}
              </button>
            ))}
          </nav>
        </div>

        {statusMsg && <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-200 flex items-center gap-2"><CheckCircle2 size={14} /> {statusMsg}</div>}
        {errMsg && <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-red-200 flex items-center gap-2"><AlertTriangle size={14} /> {errMsg}</div>}

        {/* 1. ACCOUNTS */}
        {activeTab === 'accounts' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-2.5">
              <div className="font-bold text-sm text-emerald-400">1. Accounts &amp; Least-Privilege Credentials</div>
              <div><strong>Name:</strong> {leadProfile.lead_name}</div>
              <div><strong>Email:</strong> {leadProfile.lead_email}</div>
              <div><strong>Phone:</strong> {leadProfile.lead_phone || 'Not recorded'}</div>
              <div><strong>Portal Tier:</strong> <span className="uppercase font-mono text-emerald-300">TREK LEAD (RBAC ISOLATED)</span></div>
              <div><strong>Access Window Expiry:</strong> {leadProfile.access_expires_at ? String(leadProfile.access_expires_at).slice(0, 10) : 'No fixed expiry'}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-2">
              <div className="font-bold text-sm">Authorized Operations Permissions</div>
              <ul className="space-y-1 text-slate-300">
                {Object.entries(OPS_PERMISSIONS_MATRIX.trek_lead).map(([perm, allowed]) => (
                  <li key={perm} className="flex justify-between border-b border-slate-800/80 py-1">
                    <span className="font-mono text-[11px]">{perm}</span>
                    <span className={allowed ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                      {allowed ? 'ALLOWED' : 'ADMIN ONLY'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* 2. TREK PLANS (Includes Assigned Departures, Pickups & Briefings) */}
        {activeTab === 'plans' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-2">
                <div className="font-bold text-sm text-emerald-400">2. Active Assigned Trek Plan</div>
                {activePlan ? (
                  <>
                    <div className="text-base font-bold text-white">{activePlan.title}</div>
                    <div>Code: <span className="font-mono text-emerald-300">{activePlan.plan_code}</span> · Trek: <strong>{activePlan.trek_name}</strong></div>
                    <div>Location: <strong>{activePlan.location}</strong> · Date: <strong>{activePlan.departure_date}</strong></div>
                    <div>Reporting Time: <strong>{activePlan.reporting_time || 'Check notes'}</strong> · Roster: <strong>{effectiveParticipants.length}</strong></div>
                    {activePlan.notes && <div className="p-2.5 rounded bg-slate-950 border border-slate-800 text-slate-300 mt-2">{activePlan.notes}</div>}
                  </>
                ) : activeDep ? (
                  <>
                    <div>Trek: <strong>{activeDep.trek_id}</strong> · Date: <strong>{activeDep.departure_date}</strong></div>
                    <div>Reporting Time: <strong>{activeDep.reporting_time || 'Check schedule'}</strong></div>
                    <div>Emergency Contact: <strong className="inline-flex items-center gap-1"><Phone size={12} /> {activeDep.emergency_contact || '+91 91878 76375'}</strong></div>
                    <div>Assigned Passengers: <strong>{depPax.length}</strong></div>
                  </>
                ) : (
                  <p className="text-slate-400">No Trek Plan assigned to your account yet.</p>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-2">
                <div className="font-bold text-sm">Authorized Pickups &amp; Security Boundary</div>
                <p className="text-slate-400">
                  Booking master totals, customer gateway payments, invoices, and admin approvals stay restricted to Admin Finance controls.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {visiblePickups.map((pk) => (
                    <span key={pk.id} className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1">
                      <MapPin size={11} className="text-emerald-400" /> {pk.location_name} ({pk.reporting_time})
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3. HISTORY OF PLANS */}
        {activeTab === 'history' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-3">
            <div className="font-bold text-sm flex items-center gap-2"><Clock size={14} className="text-emerald-400" /> 3. History of Plans &amp; Assignment History</div>
            {plans.length === 0 && assignmentHistory.length === 0 ? (
              <p className="text-slate-400">No historical plans or assignments recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {plans.map((pl) => (
                  <div key={pl.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 flex flex-wrap justify-between gap-2">
                    <div>
                      <div className="font-bold">{pl.title} <span className="font-mono text-emerald-400">({pl.plan_code})</span></div>
                      <div className="text-slate-400">{pl.location} · {pl.departure_date} · {pl.participant_count} participants</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 uppercase font-bold self-start">{pl.status}</span>
                  </div>
                ))}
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

        {/* 4. TREK GUIDES */}
        {activeTab === 'guides' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-3">
              <div className="font-bold text-sm text-emerald-400">4. Assigned Co-Guides &amp; Support Contacts</div>
              {planGuides.length === 0 ? (
                <p className="text-slate-400">Lead is currently sole assigned guide for this plan.</p>
              ) : (
                planGuides.map((g) => (
                  <div key={g.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <div className="font-bold">{g.guide_name} · <span className="text-emerald-300">{g.role_label}</span></div>
                    <div className="text-slate-400">{g.phone || 'Phone via control desk'} {g.emergency_notes ? `· ${g.emergency_notes}` : ''}</div>
                  </div>
                ))
              )}
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-3">
              <div className="font-bold text-sm flex items-center gap-2"><Bus size={14} /> Departure Bus &amp; Driver Contacts</div>
              {buses.filter((b) => b.departure_id === selectedDepId).length === 0 ? (
                <p className="text-slate-400">No buses linked to this departure yet.</p>
              ) : (
                buses.filter((b) => b.departure_id === selectedDepId).map((b) => (
                  <div key={b.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <div className="font-bold">{b.bus_name} ({b.vehicle_reg_no || 'Pending'})</div>
                    <div className="text-slate-400">Operator: {b.bus_operator || '-'} · Driver: {b.driver_contact || '-'} · Seats: {b.seating_capacity} · Route: {b.pickup_route || '-'}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 5. ASSIGNED PARTICIPANTS (Searchable Dropdown Auto-Fill + Pickup Roster) */}
        {activeTab === 'participants' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4">
              <div className="font-bold text-sm text-emerald-400">5. Assigned Participants (Searchable Auto-Fill Lookup)</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-3 text-slate-400" />
                  <input
                    placeholder="Filter participants by name, booking ref, phone or pickup…"
                    value={participantSearch}
                    onChange={(e) => setParticipantSearch(e.target.value)}
                    className="w-full h-9 pl-8 pr-3 rounded bg-slate-950 border border-slate-700"
                  />
                </div>
                <select
                  aria-label="Select participant from filtered roster"
                  value={selectedParticipant?.id || ''}
                  onChange={(e) => setSelectedParticipantId(e.target.value)}
                  className="h-9 px-3 rounded bg-slate-950 border border-slate-700"
                >
                  {filteredParticipants.length === 0 ? (
                    <option value="">No participants matching filter</option>
                  ) : (
                    filteredParticipants.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.participant_name} {p.booking_ref ? `(${p.booking_ref})` : ''} — {p.pickup_location}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {selectedParticipant && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-emerald-500/30 bg-slate-950 p-4">
                  <div>
                    <div className="text-slate-400 text-[10.5px]">Participant Name</div>
                    <div className="font-bold text-white">{selectedParticipant.participant_name}</div>
                    <div className="text-slate-400 font-mono text-[11px]">{selectedParticipant.booking_ref || 'No Ref'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[10.5px]">Contact &amp; Pickup</div>
                    <div className="font-semibold">{selectedParticipant.phone || selectedParticipant.email || '—'}</div>
                    <div className="text-emerald-300">{selectedParticipant.pickup_location}</div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[10.5px]">Expected / Pre-Paid</div>
                    <div>Total: <strong>{formatPaise(selectedParticipant.expected_amount_paise)}</strong></div>
                    <div>Paid: <strong className="text-emerald-300">{formatPaise(selectedParticipant.paid_before_trek_paise)}</strong></div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[10.5px]">Calculated Pending Balance</div>
                    <div className="text-base font-extrabold text-amber-300">
                      {formatPaise(selectedParticipant.pending_amount_paise)}
                    </div>
                  </div>
                </div>
              )}

              {/* Pickup Roster Quick Toggles */}
              {depPax.length > 0 && (
                <div className="pt-3 border-t border-slate-800 space-y-2">
                  <div className="flex flex-wrap justify-between gap-2 items-center">
                    <span className="font-semibold">Departure Pickup Check-In</span>
                    <select value={selectedPickupId} onChange={(e) => setSelectedPickupId(e.target.value)} className="h-8 px-2.5 rounded bg-slate-950 border border-slate-700">
                      <option value="">All Pickups ({visiblePickups.length})</option>
                      {visiblePickups.map((p) => <option key={p.id} value={p.id}>{p.location_name} ({p.reporting_time})</option>)}
                    </select>
                  </div>
                  {depPax.map((pa) => {
                    const bk = bookings.find((b) => b.id === pa.booking_id);
                    const pk = pickups.find((p) => p.id === pa.pickup_point_id);
                    return (
                      <div key={pa.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="font-bold">{bk?.full_name || pa.booking_id.slice(0, 8)} · <span className="font-mono text-emerald-400">{bk?.booking_code || bk?.booking_ref}</span></div>
                          <div className="text-slate-400">{bk?.party_size || 1} pax · Phone: {bk?.phone} · Pickup: {pk?.location_name || 'Unassigned'}</div>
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
              )}
            </div>
          </div>
        )}

        {/* 6. ATTENDANCE */}
        {activeTab === 'attendance' && (
          <form onSubmit={savePlanAttendance} className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-sm text-emerald-400">6. Attendance Percentage Tracker</div>
              <div className="flex items-center gap-2">
                <label className="text-slate-400">Check-in Location:</label>
                <select value={attendanceLocation} onChange={(e) => setAttendanceLocation(e.target.value)} className="h-8 px-2.5 rounded bg-slate-950 border border-slate-700">
                  {TREK_LOCATION_OPTIONS.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
                </select>
              </div>
            </div>

            {attendancePreview.ok ? (
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded-lg bg-slate-950 p-2.5 border border-slate-800"><div className="text-slate-400">Total</div><div className="font-bold text-base">{attendancePreview.total}</div></div>
                <div className="rounded-lg bg-slate-950 p-2.5 border border-slate-800"><div className="text-slate-400">Present</div><div className="font-bold text-base text-emerald-400">{attendancePreview.present}</div></div>
                <div className="rounded-lg bg-slate-950 p-2.5 border border-slate-800"><div className="text-slate-400">Absent</div><div className="font-bold text-base text-amber-300">{attendancePreview.absent}</div></div>
                <div className="rounded-lg bg-slate-950 p-2.5 border border-slate-800"><div className="text-slate-400">Attendance %</div><div className="font-bold text-base text-white">{attendancePreview.percentage}%</div></div>
              </div>
            ) : (
              <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-red-200 font-semibold">{attendancePreview.error}</div>
            )}

            <label className="flex items-center gap-2 cursor-pointer text-slate-300">
              <input type="checkbox" checked={useManualCounts} onChange={(e) => setUseManualCounts(e.target.checked)} />
              Enter manual batch attendance counts directly (validates against contradictions)
            </label>

            {useManualCounts ? (
              <div className="grid grid-cols-3 gap-2">
                <input type="number" min={1} placeholder="Total" value={manualCounts.total} onChange={(e) => setManualCounts({ ...manualCounts, total: Number(e.target.value) })} className="h-9 px-2.5 rounded bg-slate-950 border border-slate-700" />
                <input type="number" min={0} placeholder="Present" value={manualCounts.present} onChange={(e) => setManualCounts({ ...manualCounts, present: Number(e.target.value) })} className="h-9 px-2.5 rounded bg-slate-950 border border-slate-700" />
                <input type="number" min={0} placeholder="Absent" value={manualCounts.absent} onChange={(e) => setManualCounts({ ...manualCounts, absent: Number(e.target.value) })} className="h-9 px-2.5 rounded bg-slate-950 border border-slate-700" />
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {attendanceWithLocal.map((p) => (
                  <div key={p.id} className="rounded-lg border border-slate-800 bg-slate-950 p-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <strong>{p.participant_name}</strong> <span className="text-slate-400">({p.pickup_location})</span>
                    </div>
                    <div className="flex gap-1.5">
                      {['present', 'absent', 'late', 'no_show'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setLocalAttendanceOverrides((prev) => ({ ...prev, [p.id]: st }))}
                          className={`px-2.5 py-1 rounded border text-[11px] capitalize ${
                            p.attendance_status === st ? 'bg-emerald-500 text-slate-950 border-emerald-500 font-bold' : 'border-slate-700 text-slate-300'
                          }`}
                        >
                          {st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <input placeholder="Optional roll-call remarks" value={attendanceNotes} onChange={(e) => setAttendanceNotes(e.target.value)} className="w-full h-9 px-2.5 rounded bg-slate-950 border border-slate-700" />
            <button type="submit" disabled={submitting || !attendancePreview.ok || !activePlan} className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold disabled:opacity-50">
              {submitting ? 'Saving Attendance…' : 'Record Attendance Snapshot'}
            </button>
          </form>
        )}

        {/* 7. PAYMENT COLLECTION (Separate Immutable Offline Field Ledger) */}
        {activeTab === 'collections' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={submitFieldCollection} className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
              <div className="font-bold text-sm flex items-center gap-2"><ShieldCheck size={15} className="text-emerald-400" /> 7. Field Payment Collection Ledger</div>
              <p className="text-slate-400">
                Records enter a <strong>separate immutable Offline Field Ledger</strong> awaiting Admin Finance verification and never alter customer gateway totals directly.
              </p>
              <select
                required
                value={colForm.participant_id || selectedParticipant?.id || ''}
                onChange={(e) => setColForm({ ...colForm, participant_id: e.target.value })}
                className="w-full h-9 px-2.5 rounded bg-slate-950 border border-slate-700"
              >
                <option value="">-- Select Assigned Participant --</option>
                {effectiveParticipants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.participant_name} ({p.booking_ref || 'Plan Row'}) — Bal: {formatPaise(p.pending_amount_paise)}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input required type="number" min={1} step="0.01" placeholder="Collected INR" value={colForm.amount_inr} onChange={(e) => setColForm({ ...colForm, amount_inr: e.target.value })} className="h-9 px-2.5 rounded bg-slate-950 border border-slate-700" />
                <select value={colForm.collection_method} onChange={(e) => setColForm({ ...colForm, collection_method: e.target.value })} className="h-9 px-2 rounded bg-slate-950 border border-slate-700">
                  <option value="cash">Cash</option>
                  <option value="upi">UPI (Transaction Ref Required)</option>
                  <option value="card">Card / POS Slip</option>
                  <option value="other_authorised">Other Authorised Transfer</option>
                </select>
              </div>
              <select value={colForm.location} onChange={(e) => setColForm({ ...colForm, location: e.target.value })} className="w-full h-9 px-2 rounded bg-slate-950 border border-slate-700">
                {TREK_LOCATION_OPTIONS.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
              </select>
              <input placeholder={colForm.collection_method === 'upi' ? 'UPI Transaction Reference *' : 'Receipt / Transaction Reference'} value={colForm.upi_reference} onChange={(e) => setColForm({ ...colForm, upi_reference: e.target.value })} className="w-full h-9 px-2.5 rounded bg-slate-950 border border-slate-700" />
              <textarea rows={2} placeholder="Lead remarks" value={colForm.lead_remarks} onChange={(e) => setColForm({ ...colForm, lead_remarks: e.target.value })} className="w-full p-2.5 rounded bg-slate-950 border border-slate-700" />
              <button type="submit" disabled={submitting} className="w-full py-2.5 rounded-lg bg-emerald-500 text-slate-950 font-bold">
                {submitting ? 'Submitting…' : 'Record Field Collection'}
              </button>
            </form>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2.5">
              <div className="font-bold text-sm flex items-center gap-2"><Clock size={14} /> Immutable Field Ledger ({planCollections.length + collections.length})</div>
              {planCollections.length === 0 && collections.length === 0 ? (
                <p className="text-slate-400">No field collections submitted yet.</p>
              ) : (
                <>
                  {planCollections.map((c) => (
                    <div key={c.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 flex justify-between">
                      <div>
                        <div className="font-bold">{c.participant_name} · {formatPaise(c.amount_paise)} ({c.collection_method.toUpperCase()})</div>
                        <div className="text-slate-400">{c.location} · Ref: {c.payment_reference || '-'}</div>
                      </div>
                      <span className="text-amber-300 font-semibold capitalize">{c.verification_status.replace(/_/g, ' ')}</span>
                    </div>
                  ))}
                  {collections.map((c) => (
                    <div key={c.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 flex justify-between">
                      <div>
                        <div className="font-bold">{formatPaise(c.amount_paise)} ({c.collection_method.toUpperCase()})</div>
                        <div className="text-slate-400">Ref: {c.upi_reference || c.cash_receipt_ref || '-'}</div>
                      </div>
                      <span className="text-amber-300 font-semibold capitalize">{c.verification_status.replace(/_/g, ' ')}</span>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        )}

        {/* 8. TREK REPORTS (Versioned History + Admin Review Status) */}
        {activeTab === 'reports' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={submitVersionedReport} className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-3">
              <div className="font-bold text-sm text-emerald-400">8. Versioned Trek Completion Report</div>
              {completionReport && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-amber-100">
                  Current Status: <strong className="uppercase">{completionReport.review_status.replace('_', ' ')}</strong> (v{completionReport.current_version})
                  {completionReport.admin_feedback && <div className="mt-1">Admin Feedback: {completionReport.admin_feedback}</div>}
                </div>
              )}
              <textarea required rows={3} placeholder="Overall Trek Completion Summary (min 15 chars) *" value={reportForm.summary} onChange={(e) => setReportForm({ ...reportForm, summary: e.target.value })} className="w-full p-2.5 rounded bg-slate-950 border border-slate-700" />
              <textarea rows={2} placeholder="Weather & Trail Conditions" value={reportForm.weather_trail_notes} onChange={(e) => setReportForm({ ...reportForm, weather_trail_notes: e.target.value })} className="w-full p-2.5 rounded bg-slate-950 border border-slate-700" />
              <input placeholder="Transport & Pickup Punctuality" value={reportForm.transport_punctuality} onChange={(e) => setReportForm({ ...reportForm, transport_punctuality: e.target.value })} className="w-full h-9 px-2.5 rounded bg-slate-950 border border-slate-700" />
              <textarea rows={2} placeholder="Safety / Medical / Absentee Follow-up Notes" value={reportForm.safety_incidents_notes} onChange={(e) => setReportForm({ ...reportForm, safety_incidents_notes: e.target.value })} className="w-full p-2.5 rounded bg-slate-950 border border-slate-700" />
              <button type="submit" disabled={submitting || !activePlan} className="w-full py-2.5 rounded-lg bg-emerald-500 text-slate-950 font-bold disabled:opacity-50">
                {submitting ? 'Submitting Version…' : `Submit Report v${(reportVersions[0]?.version_no || 0) + 1}`}
              </button>
            </form>

            <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-2.5">
              <div className="font-bold text-sm">Version History ({reportVersions.length})</div>
              {reportVersions.length === 0 ? (
                <p className="text-slate-400">No completion report versions submitted yet.</p>
              ) : (
                reportVersions.map((v) => (
                  <div key={v.id} className="rounded-lg border border-slate-800 bg-slate-950 p-3 space-y-1">
                    <div className="font-bold text-emerald-300">Version v{v.version_no} · {String(v.created_at).slice(0, 16).replace('T', ' ')}</div>
                    <p className="text-slate-300">{v.snapshot?.summary}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 9. PHOTO UPLOADS (Private ops-evidence bucket + Signed URLs) */}
        {activeTab === 'photos' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4">
            <div className="font-bold text-sm text-emerald-400">9. Private Ops Evidence Photo Uploads (`ops-evidence`)</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select value={photoCategory} onChange={(e) => setPhotoCategory(e.target.value)} className="h-9 px-2.5 rounded bg-slate-950 border border-slate-700">
                {PHOTO_EVIDENCE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
              <select value={photoLocation} onChange={(e) => setPhotoLocation(e.target.value)} className="h-9 px-2.5 rounded bg-slate-950 border border-slate-700">
                {TREK_LOCATION_OPTIONS.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
              </select>
              <input placeholder="Photo caption" value={photoCaption} onChange={(e) => setPhotoCaption(e.target.value)} className="h-9 px-2.5 rounded bg-slate-950 border border-slate-700" />
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer">
              <Upload size={14} /> Upload JPEG/PNG/WebP (&le; 5 MB)
              <input type="file" accept="image/jpeg,image/png,image/webp" disabled={submitting} onChange={handlePhotoUpload} className="sr-only" />
            </label>

            {evidencePhotos.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                {evidencePhotos.map((ph) => (
                  <div key={ph.id} className="rounded-lg border border-slate-800 bg-slate-950 p-2 space-y-1">
                    {signedEvidenceUrls[ph.storage_path] ? (
                      <img src={signedEvidenceUrls[ph.storage_path]} alt={ph.caption || ph.category} className="w-full h-28 object-cover rounded" />
                    ) : (
                      <div className="h-28 grid place-items-center text-slate-500 bg-slate-900 rounded">Signed Preview</div>
                    )}
                    <div className="font-semibold text-emerald-300 capitalize">{ph.category.replace('_', ' ')}</div>
                    <div className="text-slate-400 truncate">{ph.caption || ph.location}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

/**
 * Completion certificates for every participant of one booking (staging step 92).
 * The server issues a certificate only when the booking is marked completed, the trek date has
 * arrived, the person is on the booking roster and attendance allows it. Issuing asks for a
 * fresh authenticator code and is audited.
 */
import { useEffect, useState } from 'react';
import { Award } from 'lucide-react';
import { supabase, supabaseEnabled } from '../../lib/supabase.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { toast } from './_shared.jsx';

export default function CertificateParticipantsPanel({ bookingId, batchCode = '', onIssued }) {
  const { canMutate: canMutateFn, requestStepUp } = useAdminControl();
  const [data, setData] = useState(null);
  const [state, setState] = useState('loading');
  const [busyKey, setBusyKey] = useState(null);
  const allowed = canMutateFn('bookings', 'approve') || canMutateFn('reviews', 'moderate');

  async function load() {
    if (!supabaseEnabled || !supabase || !bookingId) return setState('error');
    const { data: res, error } = await supabase.rpc('admin_list_certificate_candidates', { p_booking_id: bookingId });
    if (error) {
      setState(error.code === 'PGRST202' || /could not find the function/i.test(error.message || '') ? 'missing' : 'error');
      return;
    }
    setData(res);
    setState('ready');
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [bookingId]);

  async function issue(p) {
    setBusyKey(p.participant_key);
    try {
      await requestStepUp('issue_completion_certificate');
      const { data: res, error } = await supabase.rpc('admin_issue_trek_certificate', {
        p_booking_id: bookingId,
        p_batch_code: String(batchCode || '').trim() || null,
        p_participant_name: p.traveller_id ? null : p.full_name,
        p_traveller_id: p.traveller_id || null
      });
      if (error) throw error;
      toast(res?.already_issued ? `${p.full_name} already has ${res.certificate_ref}.` : `Certificate ${res?.certificate_ref} issued to ${p.full_name}.`);
      await load();
      if (onIssued) await onIssued();
    } catch (err) {
      toast(err?.message || 'Certificate could not be issued.', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  if (state === 'loading') return <p className="text-cream/55">Loading participants…</p>;
  if (state === 'missing') return <p className="text-cream/55">Per-participant certificates need staging step 92.</p>;
  if (state === 'error' || !data) return <p className="text-red-300">Participants could not be loaded.</p>;

  return (
    <div className="space-y-1.5" aria-label="Certificates per participant">
      <p className="text-cream/70">
        One certificate per person (trek departures only). Attendance recorded: {data.present_count ?? 'not recorded'} · party size {data.party_size}
        {data.trek_eligible === false
          ? ' · Not eligible: completion certificates apply only to trek departures (sightseeing & custom non-trek trips excluded)'
          : data.eligible
            ? ''
            : ' · not eligible yet (the booking must be completed and the trek date reached)'}
      </p>
      {(data.participants || []).map((p) => (
        <div key={p.participant_key} className="flex items-center justify-between gap-2 rounded border border-cream/10 px-2 py-1">
          <span className="text-cream">
            {p.full_name}{p.participant_key === 'lead' ? ' (lead booker)' : ''}
            {p.certificate ? <span className="ml-2 text-cream/55">{p.certificate.certificate_ref} · {p.certificate.status}</span> : null}
          </span>
          {allowed && data.eligible && (!p.certificate || p.certificate.status !== 'issued') && (
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => issue(p)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-moss text-base font-bold disabled:opacity-40"
            >
              <Award size={12} aria-hidden /> {busyKey === p.participant_key ? 'Issuing…' : p.certificate ? 'Re-issue' : 'Issue'}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

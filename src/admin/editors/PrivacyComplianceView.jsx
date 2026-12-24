/**
 * Isolated Admin Privacy & Compliance Management section (`src/admin/Dashboard.jsx`).
 * Preserves existing dark stone/cream/ember admin theme and strictly avoids modifying
 * existing price, trek, or booking editors.
 */
import { useState } from 'react';
import {
  ShieldCheck, Mail, Users, Server, FileText, RefreshCw, CheckCircle2, AlertTriangle
} from 'lucide-react';
import { platformClient } from '../../services/platform/platformClient.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import {
  POLICY_VERSIONS,
  RETENTION_RULES,
  SDK_AUDIT_INVENTORY,
  VERIFIED_SUBPROCESSORS
} from '../../config/complianceConfig.js';
import { toast, useTable } from './_shared.jsx';

const TONE = {
  green: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
  red: 'border-red-400/30 bg-red-500/15 text-red-200',
  amber: 'border-amber-400/30 bg-amber-500/15 text-amber-200',
  blue: 'border-sky-400/30 bg-sky-500/15 text-sky-200'
};

function Card({ className = '', children }) {
  return (
    <div className={`rounded-2xl border border-cream/10 bg-cream/[0.03] ${className}`}>
      {children}
    </div>
  );
}

function Pill({ tone = 'blue', children }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold capitalize ${TONE[tone] || TONE.blue}`}>
      {children}
    </span>
  );
}

const TABS = [
  { id: 'requests', label: 'Privacy Requests', icon: ShieldCheck },
  { id: 'marketing', label: 'Consent & Marketing', icon: Mail },
  { id: 'guardian', label: 'Guardian Consents', icon: Users },
  { id: 'audit', label: 'SDK & Subprocessors', icon: Server },
  { id: 'versions', label: 'Legal & Retention', icon: FileText }
];

function StatusBadge({ status }) {
  const s = String(status || '').toLowerCase();
  if (s === 'completed' || s === 'verified') return <Pill tone="green">{status.replace(/_/g, ' ')}</Pill>;
  if (s === 'rejected') return <Pill tone="red">{status.replace(/_/g, ' ')}</Pill>;
  if (s === 'processing' || s === 'under_review' || s === 'pending_verification') {
    return <Pill tone="amber">{status.replace(/_/g, ' ')}</Pill>;
  }
  return <Pill tone="blue">{status.replace(/_/g, ' ')}</Pill>;
}

export default function PrivacyComplianceView() {
  const [tab, setTab] = useState('requests');
  const { canMutate: canMutateFn, roleKey } = useAdminControl();
  const canMutate = () => canMutateFn('security', 'manage') || canMutateFn('bookings', 'update');

  const reqs = useTable('privacy_requests', { order: 'requested_at', ascending: false, limit: 100 });
  const mkt = useTable('user_marketing_preferences', { order: 'updated_at', ascending: false, limit: 100 });
  const cookies = useTable('cookie_consent_logs', { order: 'created_at', ascending: false, limit: 50 });
  const guardian = useTable('guardian_consents', { order: 'created_at', ascending: false, limit: 50 });
  const acceptances = useTable('user_legal_acceptances', { order: 'accepted_at', ascending: false, limit: 100 });

  const [rejectDrafts, setRejectDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);

  const hasMigrationError =
    /does not exist|could not find the table/i.test(String(reqs.error || mkt.error || guardian.error || ''));

  async function updatePrivacyStatus(row, nextStatus) {
    if (!canMutate()) {
      toast(`Role '${roleKey}' is read-only and cannot modify compliance records.`, 'error');
      return;
    }
    const rejectionReason = (rejectDrafts[row.id] ?? row.rejection_reason ?? '').trim();
    if (nextStatus === 'rejected' && !rejectionReason) {
      toast('Enter a rejection reason before marking rejected.', 'error');
      return;
    }
    setSavingId(row.id);
    const patch = {
      status: nextStatus,
      rejection_reason: nextStatus === 'rejected' ? rejectionReason : row.rejection_reason || null,
      resolved_at: nextStatus === 'completed' || nextStatus === 'rejected' ? new Date().toISOString() : null
    };
    try {
      await platformClient.repository.update('privacy_requests', row.id, patch);
      toast(`Request marked ${nextStatus.replace(/_/g, ' ')}`);
      reqs.reload();
    } catch (error) {
      toast(error?.message || 'Failed to update privacy request.', 'error');
    } finally {
      setSavingId(null);
    }
  }

  async function updateGuardianStatus(row, nextStatus) {
    if (!canMutate()) {
      toast(`Role '${roleKey}' is read-only and cannot modify guardian records.`, 'error');
      return;
    }
    setSavingId(row.id);
    try {
      await platformClient.repository.update('guardian_consents', row.id, {
        verification_status: nextStatus,
        verified_at: nextStatus === 'verified' ? new Date().toISOString() : null
      });
      toast(`Guardian record marked ${nextStatus}`);
      guardian.reload();
    } catch (error) {
      toast(error?.message || 'Failed to update guardian consent.', 'error');
    } finally {
      setSavingId(null);
    }
  }

  const refreshAll = () => {
    reqs.reload();
    mkt.reload();
    cookies.reload();
    guardian.reload();
    acceptances.reload();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium border transition-colors ${
                  active
                    ? 'bg-ember/20 border-ember/50 text-cream'
                    : 'bg-white/[0.03] border-white/10 text-stone hover:text-cream hover:bg-white/[0.06]'
                }`}
              >
                <Icon size={14} /> {t.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={refreshAll}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-white/10 text-xs text-stone hover:text-cream"
        >
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {hasMigrationError && (
        <Card className="p-5 border-amber-500/30 bg-amber-500/10">
          <div className="flex items-start gap-3 text-sm text-amber-200">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Stage 4 Compliance Tables Not Migrated Yet</p>
              <p className="text-xs text-amber-200/80 mt-1">
                Apply <code>supabase/migrations/20261126_stage4_privacy_consent_compliance.sql</code> in Supabase to enable
                live privacy request workflows, consent audit logs, and guardian verification tracking.
              </p>
            </div>
          </div>
        </Card>
      )}

      {tab === 'requests' && (
        <div className="space-y-3">
          {reqs.rows.length === 0 ? (
            <Card className="p-8 text-center text-stone text-sm">
              {reqs.loading ? 'Loading privacy requests…' : 'No privacy requests recorded yet.'}
            </Card>
          ) : (
            reqs.rows.map((r) => (
              <Card key={r.id} className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-cream capitalize">{r.request_type.replace(/_/g, ' ')}</div>
                    <div className="text-xs text-stone">
                      User ID: {r.user_id} · Requested {new Date(r.requested_at).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                {r.reason && <p className="text-xs text-sand bg-white/[0.03] border border-white/10 rounded-lg p-3">{r.reason}</p>}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Rejection reason (required if rejecting)"
                    value={rejectDrafts[r.id] ?? r.rejection_reason ?? ''}
                    onChange={(e) => setRejectDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
                    className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/10 text-xs text-cream placeholder:text-stone/60 outline-none focus:border-ember/50"
                  />
                  {['under_review', 'processing', 'completed', 'rejected'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={savingId === r.id || !canMutate()}
                      onClick={() => updatePrivacyStatus(r, st)}
                      className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/[0.04] hover:bg-white/[0.1] text-xs text-cream capitalize"
                    >
                      {st.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'marketing' && (
        <div className="grid md:grid-cols-3 gap-4">
          <Card className="p-5">
            <div className="text-xs text-stone uppercase tracking-wider">Legal Acceptances Logged</div>
            <div className="font-display text-3xl text-cream mt-2">{acceptances.rows.length}</div>
          </Card>
          <Card className="p-5">
            <div className="text-xs text-stone uppercase tracking-wider">Marketing Profiles Tracked</div>
            <div className="font-display text-3xl text-cream mt-2">{mkt.rows.length}</div>
          </Card>
          <Card className="p-5">
            <div className="text-xs text-stone uppercase tracking-wider">Cookie Decisions Logged</div>
            <div className="font-display text-3xl text-cream mt-2">{cookies.rows.length}</div>
          </Card>

          <Card className="p-5 md:col-span-3 space-y-2">
            <h3 className="font-medium text-cream text-sm">Recent Legal Acceptance Events</h3>
            {acceptances.rows.length === 0 ? (
              <p className="text-xs text-stone">No legal acceptance records yet.</p>
            ) : (
              <div className="divide-y divide-white/10 text-xs">
                {acceptances.rows.slice(0, 15).map((a) => (
                  <div key={a.id} className="py-2 flex flex-wrap justify-between gap-2">
                    <span className="text-cream capitalize">{a.document_type} · v{a.document_version}</span>
                    <span className="text-stone">{a.source} · {new Date(a.accepted_at).toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'guardian' && (
        <div className="space-y-3">
          {guardian.rows.length === 0 ? (
            <Card className="p-8 text-center text-stone text-sm">No guardian consent records submitted yet.</Card>
          ) : (
            guardian.rows.map((g) => (
              <Card key={g.id} className="p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-sm font-medium text-cream">
                    {g.guardian_name} ({g.guardian_relationship})
                  </div>
                  <div className="text-xs text-stone">
                    {g.guardian_email} · Minor DOB: {g.minor_dob}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={g.verification_status} />
                  <button
                    type="button"
                    disabled={savingId === g.id || !canMutate()}
                    onClick={() => updateGuardianStatus(g, 'verified')}
                    className="px-3 py-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/15 text-xs text-emerald-200 disabled:opacity-40"
                  >
                    Mark Verified
                  </button>
                  <button
                    type="button"
                    disabled={savingId === g.id || !canMutate()}
                    onClick={() => updateGuardianStatus(g, 'rejected')}
                    className="px-3 py-1.5 rounded-lg border border-red-400/30 bg-red-500/15 text-xs text-red-200 disabled:opacity-40"
                  >
                    Reject
                  </button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="space-y-4">
          <Card className="p-5 space-y-3">
            <h3 className="font-medium text-cream flex items-center gap-2 text-sm">
              <CheckCircle2 size={15} className="text-emerald-400" /> SDK &amp; Tracker Audit Inventory
            </h3>
            <div className="divide-y divide-white/10 text-xs">
              {SDK_AUDIT_INVENTORY.map((s) => (
                <div key={s.name} className="py-2.5 flex flex-wrap justify-between gap-2">
                  <div>
                    <div className="font-medium text-cream">{s.name}</div>
                    <div className="text-stone">{s.purpose} · {s.action}</div>
                  </div>
                  <Pill tone={s.loadsBeforeConsent ? 'blue' : 'green'}>
                    {s.loadsBeforeConsent ? 'Necessary' : 'Consent Gated'}
                  </Pill>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="font-medium text-cream text-sm">Subprocessor Register ({VERIFIED_SUBPROCESSORS.length})</h3>
            <div className="divide-y divide-white/10 text-xs">
              {VERIFIED_SUBPROCESSORS.map((sp) => (
                <div key={sp.name} className="py-2.5 space-y-0.5">
                  <div className="font-medium text-cream">{sp.name} — {sp.service}</div>
                  <div className="text-stone">DPA: {sp.dpaStatus}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'versions' && (
        <div className="space-y-4">
          <Card className="p-5 space-y-3">
            <h3 className="font-medium text-cream text-sm">Published Policy Versions</h3>
            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              {Object.entries(POLICY_VERSIONS).map(([k, v]) => (
                <div key={k} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
                  <div className="text-stone capitalize">{k}</div>
                  <div className="text-cream font-mono mt-0.5">{v}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-2">
            <h3 className="font-medium text-cream text-sm">Retention &amp; Legal Hold Schedule</h3>
            <div className="divide-y divide-white/10 text-xs">
              {RETENTION_RULES.map((r) => (
                <div key={r.recordType} className="py-2.5">
                  <div className="font-medium text-cream">{r.recordType}</div>
                  <div className="text-stone">{r.retentionPeriod} · {r.legalBasis}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

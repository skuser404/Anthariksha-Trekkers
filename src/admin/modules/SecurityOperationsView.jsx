/**
 * Security Operations Centre, RBAC Management, Root Step-Up Controls,
 * Incident Response Workflow (`detect -> classify -> contain -> investigate -> recover -> review`),
 * and IP Protection / Audit Log Inspector.
 */
import { useState } from 'react';
import { ShieldAlert, ShieldCheck, KeyRound, LogOut, Activity, Lock, AlertTriangle } from 'lucide-react';
import { ADMIN_ROLES } from '../../services/platform/contracts.js';
import { platformClient } from '../../services/platform/platformClient.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Field, TextInput, TextArea, Select, Button, toast, useTable } from '../editors/_shared.jsx';

export default function SecurityOperationsView({ initialTab = 'soc' }) {
  const { user, roleKey, isRootPrivileged, privilegedSession, requestStepUp, clearPrivilegedSession, canMutate: canMutateFn } = useAdminControl();
  const canMutate = () => canMutateFn('security', 'manage') || canMutateFn('members', 'suspend');
  const [tab, setTab] = useState(initialTab);
  const [busy, setBusy] = useState(false);

  const audits = useTable('audit_log', { order: 'created_at', ascending: false, limit: 80 });
  const roles = useTable('admin_role_assignments', { order: 'created_at', ascending: false });
  const incidents = useTable('security_incidents', { order: 'created_at', ascending: false });
  const privSessions = useTable('privileged_sessions', { order: 'created_at', ascending: false, limit: 25 });

  const [incForm, setIncForm] = useState({ title: '', severity: 'medium', stage: 'detect', summary: '', affected_resource: '' });

  async function unlockRoot() {
    try {
      await requestStepUp('security_operations');
      toast('Root privileged session unlocked for 15 minutes.');
    } catch {}
  }

  // Signs out YOUR other devices only. Other members' sessions are revoked from
  // Identity & Access → Members / Active Sessions (server-side, audited).
  async function revokeOtherSessions() {
    if (!canMutate()) return toast('Read-only auditor cannot revoke sessions.', 'error');
    if (!window.confirm('Sign out your account on all other browsers and devices? This does not affect other administrators.')) return;
    try {
      await requestStepUp('revoke_sessions');
      await platformClient.auth.revokeOtherSessions();
      toast('Your other sessions were signed out. Use Identity & Access to revoke another member.');
    } catch (err) {
      toast(err?.message || 'Session revocation failed.', 'error');
    }
  }

  async function logIncident(e) {
    e.preventDefault();
    if (!canMutate()) return toast('Read-only auditor cannot log incidents.', 'error');
    if (!incForm.title.trim() || !incForm.summary.trim()) return toast('Title and summary required.', 'error');
    setBusy(true);
    try {
      await platformClient.repository.insert('security_incidents', {
        ...incForm,
        reported_by: user?.id || null
      });
      toast('Security incident logged cleanly.');
      setIncForm({ title: '', severity: 'medium', stage: 'detect', summary: '', affected_resource: '' });
      incidents.reload();
    } catch (err) {
      toast(err?.message || 'Failed to log security incident.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function advanceIncident(inc, nextStage) {
    if (!canMutate()) return toast('Read-only auditor cannot update incidents.', 'error');
    try {
      await platformClient.repository.update('security_incidents', inc.id, {
        stage: nextStage,
        updated_at: new Date().toISOString()
      });
      toast(`Incident moved to stage: ${nextStage}`);
      incidents.reload();
    } catch (err) {
      toast(err?.message || 'Failed to update incident', 'error');
    }
  }

  return (
    <EditorShell
      title="Security Operations & Governance Centre"
      subtitle="Zero Trust RBAC, short-lived MFA step-up sessions, session revocation, incident containment workflow, and immutable audit logs."
      action={
        <div className="flex flex-wrap gap-2">
          {isRootPrivileged ? (
            <Button variant="ghost" onClick={clearPrivilegedSession}><Lock size={14} /> Lock Root Session ({privilegedSession?.aal})</Button>
          ) : (
            <Button variant="primary" onClick={unlockRoot}><KeyRound size={14} /> Step-Up Root Unlock</Button>
          )}
          <Button variant="danger" onClick={revokeOtherSessions}><LogOut size={14} /> Sign Out My Other Devices</Button>
        </div>
      }
    >
      <div className="flex flex-wrap gap-2 mb-6">
        {[
          ['soc', 'Security Posture'],
          ['roles', 'Roles & RBAC (8)'],
          ['incidents', 'Incident Response'],
          ['audit', 'Audit Logs']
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

      {tab === 'soc' && (
        <div className="space-y-5">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ['Current Admin Role', roleKey.replace(/_/g, ' '), ShieldCheck],
              ['Step-Up Session', isRootPrivileged ? `Active (${privilegedSession?.aal})` : 'Locked (Required for Root)', KeyRound],
              ['Production Sourcemaps', 'Disabled (vite.config.js)', Lock],
              ['Leaked Password Check', 'Enable in Supabase Auth UI', AlertTriangle]
            ].map(([label, val, Icon]) => (
              <div key={label} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5">
                <div className="flex items-center justify-between text-xs text-cream/55">
                  <span>{label}</span>
                  <Icon size={15} className="text-ember" />
                </div>
                <div className="mt-2 font-semibold text-sm text-cream capitalize">{val}</div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-cream flex items-center gap-2"><Activity size={15} className="text-ember" /> Recent Privileged Step-Up Sessions</h3>
            {privSessions.rows.length === 0 ? (
              <p className="text-xs text-cream/55">No privileged sessions logged yet.</p>
            ) : (
              <div className="divide-y divide-cream/10 text-xs">
                {privSessions.rows.slice(0, 10).map((s) => (
                  <div key={s.id} className="py-2 flex flex-wrap justify-between gap-2">
                    <span className="text-cream">{s.operation_scope} · AAL: <strong className="text-ember">{s.aal_level}</strong></span>
                    <span className="text-cream/55">Expires {new Date(s.expires_at).toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'roles' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-2">
              <h3 className="text-sm font-semibold text-cream">Role changes moved to Identity &amp; Access</h3>
              <p className="text-xs text-cream/60 leading-relaxed">
                Admins are now added by invitation and their roles and permissions changed from
                <strong className="text-cream"> Identity &amp; Access → Members &amp; Invitations</strong>. Every change goes through an audited server
                function with step-up verification; direct writes to role assignments are blocked in the database.
              </p>
            </div>
          </div>
          <div className="lg:col-span-7 space-y-3">
            <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-2.5">
              <h3 className="text-sm font-semibold text-cream">Enterprise RBAC Role Definitions</h3>
              {ADMIN_ROLES.map((r) => (
                <div key={r.key} className="rounded-xl border border-cream/10 bg-base/40 p-3 text-xs">
                  <div className="flex justify-between font-semibold text-cream">
                    <span>{r.label}</span>
                    <span className="text-ember">{r.tier}</span>
                  </div>
                  <p className="text-cream/60 mt-1">{r.description}</p>
                </div>
              ))}
            </div>
            {roles.rows.length > 0 && (
              <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-2 text-xs">
                <div className="font-semibold text-cream">Active Role Assignments ({roles.rows.length})</div>
                {roles.rows.map((a) => (
                  <div key={a.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2 border-t border-cream/10">
                    <span className="font-mono text-cream/80">{a.user_id}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-ember font-semibold">{a.role_key}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] ${a.is_active ? 'bg-moss/20 text-moss' : 'bg-red-500/20 text-red-200'}`}>
                        {a.is_active ? 'Active' : 'Deactivated'}
                      </span>
                      <span className="text-[10px] text-cream/55">
                        {a.require_mfa !== false ? 'MFA Required' : 'MFA Optional'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'incidents' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <form onSubmit={logIncident} className="lg:col-span-5 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-cream flex items-center gap-2"><ShieldAlert size={15} className="text-ember" /> Log Security Incident</h3>
            <Field label="Title"><TextInput value={incForm.title} onChange={(v) => setIncForm({ ...incForm, title: v })} /></Field>
            <Field label="Severity">
              <Select value={incForm.severity} onChange={(v) => setIncForm({ ...incForm, severity: v })} options={['low', 'medium', 'high', 'critical'].map((v) => ({ value: v, label: v.toUpperCase() }))} />
            </Field>
            <Field label="Affected Resource"><TextInput value={incForm.affected_resource} onChange={(v) => setIncForm({ ...incForm, affected_resource: v })} /></Field>
            <Field label="Summary"><TextArea rows={3} value={incForm.summary} onChange={(v) => setIncForm({ ...incForm, summary: v })} /></Field>
            <Button type="submit" loading={busy}>Create Incident Ticket</Button>
          </form>
          <div className="lg:col-span-7 space-y-3">
            {incidents.rows.map((inc) => (
              <div key={inc.id} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-cream text-sm">{inc.title}</span>
                  <span className="rounded-full border border-ember/40 bg-ember/15 px-2.5 py-0.5 text-ember uppercase">{inc.severity} · {inc.stage}</span>
                </div>
                <p className="text-xs text-cream/70">{inc.summary}</p>
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {['detect', 'classify', 'contain', 'investigate', 'recover', 'review', 'closed'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => advanceIncident(inc, st)}
                      className={`px-2.5 py-1 rounded text-[10px] uppercase border ${inc.stage === st ? 'bg-ember border-ember text-cream' : 'border-cream/15 text-cream/65'}`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-2">
          <h3 className="text-sm font-semibold text-cream">Immutable Audit Stream</h3>
          {audits.rows.length === 0 ? (
            <p className="text-xs text-cream/55">No audit entries recorded yet.</p>
          ) : (
            <div className="divide-y divide-cream/10 text-xs">
              {audits.rows.map((a) => (
                <div key={a.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="text-ember font-semibold">{a.action}</span> · <span className="text-cream">{a.entity}</span> ({a.entity_id || '—'})
                  </div>
                  <div className="text-cream/50">{new Date(a.created_at).toLocaleString('en-IN')}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </EditorShell>
  );
}

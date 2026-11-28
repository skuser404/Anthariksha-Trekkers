import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, RefreshCw } from 'lucide-react';
import { Button, EditorShell, Field, TextInput, toast } from '../editors/_shared.jsx';
import { useAdminControl } from '../adminSessionContext.jsx';
import { useAuthProviders } from '../../lib/auth.js';
import { ALL_ROLES, PERMISSIONS, ROLE_LABELS, ROLE_TEMPLATES } from '../iamPolicy.js';
import { getAuthTriggerStatus, getIamOverview, getSecuritySettings, listRoleTemplates, updateSecuritySettings } from '../../lib/adminIam.js';
import MembersPanel from './MembersPanel.jsx';
import MfaPanel from './MfaPanel.jsx';
import { AuditPanel, ConsentPanel, SecurityEventsPanel, SessionsPanel } from './ActivityPanels.jsx';
import { LoadBlock, ReasonDialog, Section, Stat, fmtDateTime, useAsyncData, withStepUp } from './IamShared.jsx';

/* ── Overview ────────────────────────────────────────────────────────────── */
function OverviewPanel({ go }) {
  const { roleKey, isPrimary, permissions } = useAdminControl();
  const ov = useAsyncData(() => getIamOverview(), []);
  const trig = useAsyncData(() => getAuthTriggerStatus().catch(() => null), []);
  const d = ov.data;
  const pwTrigger = trig.data?.password_trigger;
  return (
    <div className="space-y-8">
      <LoadBlock loading={ov.loading} error={ov.error} onRetry={ov.reload}>
        {d ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Administrators" value={d.total_members} hint={`${d.active_members} active`} />
            <Stat label="Suspended" value={d.suspended_members} tone={d.suspended_members ? 'warn' : 'default'} />
            <Stat label="MFA enrolled" value={`${d.mfa_enrolled_members}/${d.total_members}`} tone={d.mfa_enrolled_members < d.total_members ? 'warn' : 'default'} />
            <Stat label="Pending invitations" value={d.pending_invitations} />
            <Stat label="Active admin sessions" value={d.active_sessions} />
            <Stat label="Security events (24 h)" value={d.security_events_24h} tone={d.security_events_24h > 50 ? 'warn' : 'default'} />
            <Stat label="Your recovery codes" value={d.recovery_codes_remaining} tone={d.recovery_codes_remaining ? 'default' : 'bad'} hint={d.recovery_codes_remaining ? 'unused' : 'Generate them under MFA'} />
            <Stat label="Your role" value={<span className="text-lg">{ROLE_LABELS[roleKey] || roleKey}</span>} hint={isPrimary ? 'Primary super administrator' : `${permissions.length} permissions`} />
          </div>
        ) : (
          <p className="text-sm text-cream/55">Overview requires members.view or security.view.</p>
        )}
      </LoadBlock>
      {pwTrigger && pwTrigger.installed === false && (
        <div role="alert" className="rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-xs text-red-100">
          Required control missing: the password-change trigger on <code>auth.users</code> is not installed.
          {trig.data?.onboarding_fallback_allowed
            ? ' The owner has accepted the documented fallback, so invited admins can finish onboarding with an existing password.'
            : ' Invited administrators cannot complete onboarding until the project owner resolves this (staging guide, step 16 gate).'}
        </div>
      )}
      {d && d.recovery_codes_remaining === 0 && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-3">
          You have no recovery codes. If you lose your authenticator you will need an assisted reset.
          <Button variant="ghost" onClick={() => go('mfa')}>Set up recovery</Button>
        </div>
      )}
      <Section title="How access is enforced">
        <ul className="text-xs text-cream/65 space-y-1.5 list-disc pl-5 max-w-3xl">
          <li>Every admin read and write is checked in the database (RLS + <code>has_admin_permission</code>), deny by default.</li>
          <li>Admin access requires password (or Google) <em>and</em> an authenticator code (AAL2). Google sign-in never skips MFA.</li>
          <li>Sessions are registered server-side and expire after inactivity and at a maximum length, regardless of the browser.</li>
          <li>Sensitive changes need a fresh authenticator verification (step-up) and a reason, and are written to the append-only audit log.</li>
          <li>The primary super administrator cannot be demoted, suspended or removed through the dashboard.</li>
        </ul>
      </Section>
    </div>
  );
}

/* ── Roles & permissions matrix ──────────────────────────────────────────── */
function RolesPanel() {
  const tpl = useAsyncData(() => listRoleTemplates(), []);
  const [showLegacy, setShowLegacy] = useState(false);
  const server = useMemo(() => {
    const map = {};
    for (const r of tpl.data || []) (map[r.role_key] ||= new Set()).add(r.permission_key);
    return map;
  }, [tpl.data]);
  const roles = ALL_ROLES.filter((r) => showLegacy || ['super_admin', 'admin', 'editor', 'viewer'].includes(r));
  const has = (role, key) => role === 'super_admin' || (tpl.data ? server[role]?.has(key) : (ROLE_TEMPLATES[role] || []).includes(key));
  const drift = tpl.data && ALL_ROLES.some((r) => r !== 'super_admin'
    && ((ROLE_TEMPLATES[r] || []).length !== (server[r]?.size || 0) || (ROLE_TEMPLATES[r] || []).some((k) => !server[r]?.has(k))));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-cream/60 max-w-2xl">
          Role templates as stored in the database. Per-member grants and denies are edited from Members &amp; Invitations. Super-only
          permissions (invite, suspend, manage roles, manage security) can only be granted by a super administrator.
        </p>
        <label className="flex items-center gap-2 text-xs text-cream/60">
          <input type="checkbox" checked={showLegacy} onChange={(e) => setShowLegacy(e.target.checked)} /> Show legacy roles
        </label>
      </div>
      {drift && <p role="alert" className="text-xs text-amber-100">The database templates differ from this dashboard build. The database is authoritative.</p>}
      <LoadBlock loading={tpl.loading} error={tpl.error} onRetry={tpl.reload}>
        <div className="overflow-x-auto rounded-2xl border border-cream/10">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-[10px] uppercase tracking-[0.1em] text-cream/45">
                <th className="py-2 px-3 text-left font-medium sticky left-0 bg-base">Permission</th>
                {roles.map((r) => <th key={r} className="py-2 px-2 font-medium whitespace-nowrap">{ROLE_LABELS[r]}</th>)}
              </tr>
            </thead>
            <tbody>
              {PERMISSIONS.map((p) => (
                <tr key={p.key} className="border-t border-cream/10">
                  <td className="py-1.5 px-3 sticky left-0 bg-base">
                    <span className="font-mono text-cream/85">{p.key}</span>
                    {p.superOnly && <span className="ml-1 text-amber-200" title="Super-only grant">★</span>}
                  </td>
                  {roles.map((r) => (
                    <td key={r} className="py-1.5 px-2 text-center">
                      {has(r, p.key)
                        ? <CheckCircle2 size={14} className="inline text-emerald-300" aria-label="allowed" />
                        : <Circle size={14} className="inline text-cream/15" aria-label="not allowed" />}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </LoadBlock>
    </div>
  );
}

/* ── Login & OAuth configuration (read-only status + checklist) ─────────── */
function Check({ ok, children }) {
  return (
    <li className="flex gap-2">
      {ok === true ? <CheckCircle2 size={14} className="mt-0.5 text-emerald-300 shrink-0" aria-hidden /> : <Circle size={14} className="mt-0.5 text-cream/35 shrink-0" aria-hidden />}
      <span>{children}</span>
    </li>
  );
}

function LoginPanel() {
  const { googleEnabled, emailEnabled, loading } = useAuthProviders();
  const trig = useAsyncData(() => getAuthTriggerStatus(), []);
  const projectUrl = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const TRIGGERS = [
    ['password_trigger', 'Password change (auth.users)', 'Forced password setup for invited admins; revokes admin sessions on password change.'],
    ['mfa_factor_trigger', 'MFA factor changes (auth.mfa_factors)', 'Audit of authenticator enrol / remove; revokes step-up on removal.'],
    ['identity_trigger', 'Identity linking (auth.identities)', 'Audit when a Google identity links to an account.']
  ];
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Email + password" value={loading ? '…' : emailEnabled ? 'On' : 'Off'} />
        <Stat label="Google sign-in" value={loading ? '…' : googleEnabled ? 'On' : 'Off'} hint="Still requires the authenticator" />
        <Stat label="MFA for admins" value="Required" hint="Enforced in the database (AAL2)" />
      </div>
      <Section title="Server-side Auth triggers">
        <LoadBlock loading={trig.loading} error={trig.error} onRetry={trig.reload} empty={!trig.data} emptyText="Requires security.view.">
          <ul className="divide-y divide-cream/10 rounded-2xl border border-cream/10 text-xs">
            {TRIGGERS.map(([key, label, purpose]) => {
              const t = trig.data?.[key];
              const ok = t?.installed === true;
              return (
                <li key={key} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="text-cream">{label} <span className="ml-1 text-cream/45">{t?.required ? 'required' : 'optional'}</span></div>
                    <div className="text-cream/50 mt-0.5">{purpose}</div>
                  </div>
                  <span className={ok ? 'text-emerald-300' : t?.required ? 'text-red-300' : 'text-amber-200'}>
                    {ok ? 'Installed' : t?.required ? 'MISSING' : 'Not installed (audit only)'}
                  </span>
                </li>
              );
            })}
          </ul>
        </LoadBlock>
      </Section>
      <Section title="Values to configure (public, safe to copy)">
        <dl className="grid gap-3 text-xs md:grid-cols-2">
          <div className="rounded-xl border border-cream/10 p-3">
            <dt className="text-cream/50">Google OAuth authorised redirect URI</dt>
            <dd className="mt-1 font-mono break-all text-cream">{projectUrl ? `${projectUrl}/auth/v1/callback` : 'VITE_SUPABASE_URL not set'}</dd>
          </div>
          <div className="rounded-xl border border-cream/10 p-3">
            <dt className="text-cream/50">Supabase Auth redirect URLs to allow</dt>
            <dd className="mt-1 font-mono break-all text-cream">{origin}/control-room<br />{origin}/control-room/setup<br />{origin}/login</dd>
          </div>
        </dl>
      </Section>
      <Section title="Configuration checklist (Supabase Dashboard → Authentication)">
        <ul className="text-xs text-cream/70 space-y-2 max-w-3xl">
          <Check ok={emailEnabled}>Email provider enabled; “Confirm email” on.</Check>
          <Check>Custom SMTP configured (the built-in sender is limited to a few emails per hour and is not for production).</Check>
          <Check>Minimum password length 12 with lowercase, uppercase, digits and symbols; leaked-password protection on (plan permitting).</Check>
          <Check>Site URL and the redirect URLs above added; no wildcard redirect domains.</Check>
          <Check ok={googleEnabled}>Google provider: client ID and secret entered in the Dashboard only (never in this repository or in VITE_ variables).</Check>
          <Check>MFA: TOTP enabled (verify-only rate limits left at default or lower).</Check>
          <Check>Rate limits reviewed: sign-in, token refresh, email sending, OTP verification.</Check>
          <Check>Edge Function secrets <code>ADMIN_SITE_URL</code> and <code>ALLOWED_ORIGINS</code> set for admin-secure-ops.</Check>
        </ul>
        <p className="text-[11px] text-cream/40">This page never reads or displays secrets. Status above comes from the public Auth settings endpoint.</p>
      </Section>
    </div>
  );
}

/* ── Security policies ───────────────────────────────────────────────────── */
const POLICY_FIELDS = [
  { key: 'idle_timeout_minutes', label: 'Idle timeout (minutes)', min: 5, max: 240 },
  { key: 'max_session_hours', label: 'Maximum session length (hours)', min: 1, max: 24 },
  { key: 'invitation_expiry_hours', label: 'Invitation expiry (hours)', min: 1, max: 168 },
  { key: 'step_up_minutes', label: 'Step-up validity (minutes)', min: 5, max: 60 },
  { key: 'heartbeat_seconds', label: 'Session heartbeat (seconds)', min: 30, max: 600 }
];

function PoliciesPanel() {
  const ctx = useAdminControl();
  const settings = useAsyncData(() => getSecuritySettings(), []);
  const [form, setForm] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const editable = ctx.roleKey === 'super_admin' && ctx.can('security.manage');

  useEffect(() => { if (settings.data) setForm({ ...settings.data }); }, [settings.data]);

  const errors = form ? POLICY_FIELDS.filter((f) => {
    const v = Number(form[f.key]);
    return !Number.isInteger(v) || v < f.min || v > f.max;
  }).map((f) => f.key) : [];
  const dirty = form && settings.data && POLICY_FIELDS.some((f) => Number(form[f.key]) !== Number(settings.data[f.key]));

  async function save(reason) {
    setBusy(true);
    const ok = await withStepUp(ctx.requestStepUp, 'security_policies', async () => {
      await updateSecuritySettings(form, reason);
      toast('Security policies updated. New limits apply on the next heartbeat.');
    }, toast);
    setBusy(false);
    if (ok) {
      setConfirming(false);
      settings.reload();
    }
  }

  return (
    <div className="space-y-6">
      <LoadBlock loading={settings.loading} error={settings.error} onRetry={settings.reload} empty={!settings.data} emptyText="Security settings are not installed (migration 15).">
        {form && (
          <>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {POLICY_FIELDS.map((f) => (
                <Field key={f.key} label={f.label} hint={`${f.min}–${f.max}`}>
                  <TextInput
                    type="number"
                    min={f.min}
                    max={f.max}
                    value={form[f.key]}
                    disabled={!editable}
                    onChange={(v) => setForm((s) => ({ ...s, [f.key]: v }))}
                    aria-invalid={errors.includes(f.key)}
                  />
                </Field>
              ))}
            </div>
            <div className="text-xs text-cream/60 space-y-1">
              <p>Session registry enforcement: <strong className={form.session_registry_enforced ? 'text-emerald-300' : 'text-amber-200'}>{form.session_registry_enforced ? 'ON' : 'OFF'}</strong>
                {' '}— an emergency kill switch changed only through reviewed SQL (see the staging execution guide), never from the dashboard.</p>
              <p>Last changed {fmtDateTime(settings.data.updated_at)}.</p>
            </div>
            {editable ? (
              <div className="flex gap-2">
                <Button onClick={() => setConfirming(true)} disabled={!dirty || errors.length > 0}>Save policies</Button>
                <Button variant="ghost" onClick={() => setForm({ ...settings.data })} disabled={!dirty}><RefreshCw size={13} aria-hidden /> Reset</Button>
              </div>
            ) : (
              <p className="text-[11px] text-cream/45">Only a super administrator with security.manage can change these values.</p>
            )}
          </>
        )}
      </LoadBlock>
      {confirming && (
        <ReasonDialog
          title="Update security policies"
          description="Shorter limits may sign out administrators on their next heartbeat."
          confirmLabel="Save"
          busy={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={save}
        />
      )}
    </div>
  );
}

/* ── Shell ───────────────────────────────────────────────────────────────── */
const TABS = [
  { id: 'overview', label: 'Admin Overview', any: ['members.view', 'security.view'], Comp: OverviewPanel },
  { id: 'members', label: 'Members & Invitations', any: ['members.view'], Comp: MembersPanel },
  { id: 'roles', label: 'Roles & Permissions', any: ['members.view'], Comp: RolesPanel },
  { id: 'mfa', label: 'MFA & Authentication', any: [], Comp: MfaPanel },
  { id: 'sessions', label: 'Active Sessions', any: ['security.view'], Comp: SessionsPanel },
  { id: 'events', label: 'Security Events', any: ['security.view'], Comp: SecurityEventsPanel },
  { id: 'audit', label: 'Audit Logs', any: ['audit.view'], Comp: AuditPanel },
  { id: 'consent', label: 'Cookie Consent', any: ['security.view'], Comp: ConsentPanel },
  { id: 'login', label: 'Login & OAuth', any: ['security.view'], Comp: LoginPanel },
  { id: 'policies', label: 'Security Policies', any: ['security.view'], Comp: PoliciesPanel }
];

export default function IamCenter() {
  const { can } = useAdminControl();
  const tabs = TABS.filter((t) => t.any.length === 0 || t.any.some((p) => can(p)));
  const [active, setActive] = useState(tabs[0]?.id || 'mfa');
  const current = tabs.find((t) => t.id === active) || tabs[0];
  const Comp = current?.Comp;

  return (
    <EditorShell title="Identity & Access" subtitle="Members, invitations, roles, MFA, sessions and the audit trail. Every change is verified and recorded server-side.">
      <div role="tablist" aria-label="Identity and access sections" className="flex flex-wrap gap-1.5 mb-8">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={t.id === current?.id}
            onClick={() => setActive(t.id)}
            className={`px-3 py-1.5 rounded-full text-xs transition-colors border ${t.id === current?.id ? 'bg-cream text-ink border-cream' : 'border-cream/15 text-cream/70 hover:border-cream/40'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">{Comp ? <Comp key={current.id} go={setActive} /> : null}</div>
    </EditorShell>
  );
}

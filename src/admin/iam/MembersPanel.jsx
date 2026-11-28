import { useMemo, useState } from 'react';
import { MailPlus, RefreshCw } from 'lucide-react';
import { Button, Field, Select, TextInput, toast } from '../editors/_shared.jsx';
import { useAdminControl } from '../adminSessionContext.jsx';
import {
  ALL_ROLES, PERMISSIONS, ROLE_LABELS, SUPER_ONLY_PERMISSIONS,
  effectivePermissions, invitableRoles, invitationStatus, roleChangeDenial
} from '../iamPolicy.js';
import {
  inviteMember, listInvitations, listMembers, reactivateMember, removeMember, resendInvitation,
  resetMemberMfa, revokeInvitation, revokeMemberSessions, setMemberPermission, setMemberRole, suspendMember
} from '../../lib/adminIam.js';
import { LoadBlock, ReasonDialog, Section, fmtDateTime, useAsyncData, withStepUp } from './IamShared.jsx';

const STEP_UP_SCOPE = 'iam_members';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function memberStatus(m) {
  if (m.onboarding_status === 'invited') return { label: 'Invited', tone: 'text-sky-200 border-sky-400/30' };
  if (m.account_status === 'suspended') return { label: 'Suspended', tone: 'text-red-200 border-red-400/30' };
  if (!m.is_active) return { label: 'Inactive', tone: 'text-amber-200 border-amber-400/30' };
  return { label: 'Active', tone: 'text-emerald-200 border-emerald-400/30' };
}

function Pill({ children, className = '' }) {
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] ${className}`}>{children}</span>;
}

/* ── Invite form ─────────────────────────────────────────────────────────── */
function InviteForm({ roleKey, requestStepUp, onDone }) {
  const roles = invitableRoles(roleKey);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState(roles.includes('editor') ? 'editor' : roles[0]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const valid = EMAIL_RE.test(email.trim()) && roles.includes(role);

  async function submit(e) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    const ok = await withStepUp(requestStepUp, STEP_UP_SCOPE, async () => {
      const res = await inviteMember(email.trim().toLowerCase(), role, note.trim() || null);
      toast(res?.delivery === 'password_setup'
        ? 'Invitation recorded. The existing account received a secure set-password link.'
        : 'Invitation sent. The link expires automatically and works once.');
    }, toast);
    setBusy(false);
    if (ok) {
      setEmail('');
      setNote('');
      onDone();
    }
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-4 grid gap-3 md:grid-cols-[2fr_1fr_2fr_auto] md:items-end">
      <Field label="Email">
        <TextInput type="email" value={email} onChange={setEmail} autoComplete="off" placeholder="name@example.com" required />
      </Field>
      <Field label="Role">
        <Select value={role} onChange={setRole} options={roles.map((r) => ({ value: r, label: ROLE_LABELS[r] }))} />
      </Field>
      <Field label="Note (optional, shown to admins only)">
        <TextInput value={note} onChange={(v) => setNote(v.slice(0, 300))} />
      </Field>
      <Button type="submit" disabled={!valid || busy} loading={busy}>
        <MailPlus size={14} aria-hidden /> Invite
      </Button>
    </form>
  );
}

/* ── Permission overrides editor ─────────────────────────────────────────── */
function OverridesDialog({ member, callerRole, requestStepUp, onClose, onChanged }) {
  const [pending, setPending] = useState(null); // { key, effect }
  const [expires, setExpires] = useState('');
  const [busy, setBusy] = useState(false);
  const overrides = member.overrides || [];
  const effective = new Set(effectivePermissions(member.role_key, overrides));
  const byKey = Object.fromEntries(overrides.map((o) => [o.permission, o]));

  async function apply(reason) {
    setBusy(true);
    const ok = await withStepUp(requestStepUp, STEP_UP_SCOPE, async () => {
      const exp = pending.effect === 'grant' && expires ? new Date(expires).toISOString() : null;
      await setMemberPermission(member.user_id, pending.key, pending.effect, exp, reason);
      toast(`Permission ${pending.key} ${pending.effect === 'clear' ? 'reset to role template' : pending.effect + 'ed'}.`);
    }, toast);
    setBusy(false);
    if (ok) {
      setPending(null);
      onChanged();
    }
  }

  return (
    <div className="fixed inset-0 z-[210] bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="iam-ovr-title">
      <div className="w-full max-w-2xl rounded-2xl border border-cream/20 bg-base p-6 text-cream shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 id="iam-ovr-title" className="serif text-2xl">Permissions</h2>
            <p className="text-xs text-cream/60 mt-1">{member.email} · {ROLE_LABELS[member.role_key] || member.role_key}. Overrides add to or remove from the role template. Denies win.</p>
          </div>
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </div>
        <Field label="Expiry for new grants (optional)" className="mb-4">
          <TextInput type="datetime-local" value={expires} onChange={setExpires} />
        </Field>
        <div className="divide-y divide-cream/10 rounded-xl border border-cream/10">
          {PERMISSIONS.map((p) => {
            const o = byKey[p.key];
            const superOnly = SUPER_ONLY_PERMISSIONS.has(p.key);
            const grantBlocked = superOnly && callerRole !== 'super_admin';
            return (
              <div key={p.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                <div className="min-w-[12rem]">
                  <span className="font-mono text-cream/85">{p.key}</span>
                  <span className="ml-2 text-cream/45">{p.label}</span>
                  {superOnly && <Pill className="ml-2 border-amber-400/30 text-amber-200">super only</Pill>}
                </div>
                <div className="flex items-center gap-2">
                  <span className={effective.has(p.key) ? 'text-emerald-300' : 'text-cream/35'}>{effective.has(p.key) ? 'allowed' : 'denied'}</span>
                  {o && <Pill className={o.effect === 'deny' ? 'border-red-400/30 text-red-200' : 'border-emerald-400/30 text-emerald-200'}>{o.effect}{o.expires_at ? ` until ${fmtDateTime(o.expires_at)}` : ''}</Pill>}
                  <button type="button" disabled={grantBlocked} onClick={() => setPending({ key: p.key, effect: 'grant' })} className="px-2 py-1 rounded border border-cream/15 hover:border-cream/50 disabled:opacity-30">Grant</button>
                  <button type="button" onClick={() => setPending({ key: p.key, effect: 'deny' })} className="px-2 py-1 rounded border border-cream/15 hover:border-cream/50">Deny</button>
                  {o && <button type="button" onClick={() => setPending({ key: p.key, effect: 'clear' })} className="px-2 py-1 rounded border border-cream/15 hover:border-cream/50">Reset</button>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {pending && (
        <ReasonDialog
          title={`${pending.effect === 'clear' ? 'Reset' : pending.effect === 'grant' ? 'Grant' : 'Deny'} ${pending.key}`}
          description="Requires a fresh authenticator verification. The change takes effect on the member's next request."
          busy={busy}
          onCancel={() => setPending(null)}
          onConfirm={apply}
        />
      )}
    </div>
  );
}

/* ── Member actions ──────────────────────────────────────────────────────── */
const ACTIONS = {
  suspend: { title: 'Suspend member', perm: 'members.suspend', destructive: true, label: 'Suspend',
    desc: 'Blocks sign-in (Auth ban), revokes their admin sessions and privileged sessions. Reversible.',
    run: (m, r) => suspendMember(m.user_id, r), done: 'Member suspended.' },
  reactivate: { title: 'Reactivate member', perm: 'members.suspend', label: 'Reactivate',
    desc: 'Lifts the sign-in block. They must sign in again with password and authenticator.',
    run: (m, r) => reactivateMember(m.user_id, r), done: 'Member reactivated.' },
  revoke: { title: 'Sign out everywhere', perm: 'members.suspend', destructive: true, label: 'Revoke sessions',
    desc: 'Ends their admin sessions immediately. Note: Supabase refresh tokens are only fully invalidated by suspension or a password change.',
    run: (m, r) => revokeMemberSessions(m.user_id, r), done: 'Admin sessions revoked.' },
  mfa: { title: 'Reset authenticator', perm: 'security.manage', destructive: true, label: 'Reset MFA',
    desc: 'Assisted recovery: removes all their MFA factors and revokes sessions. They must enroll a new authenticator at next sign-in. Verify their identity out-of-band first.',
    run: (m, r) => resetMemberMfa(m.user_id, r), done: 'Authenticator reset. The member must re-enroll.' },
  remove: { title: 'Remove administrator', perm: 'members.manage_roles', destructive: true, label: 'Remove',
    desc: 'Removes admin access entirely (the customer account remains). Sessions and overrides are revoked.',
    run: (m, r) => removeMember(m.user_id, r), done: 'Administrator removed.' }
};

function MemberRow({ m, ctx, onAction, onRole, onOverrides }) {
  const st = memberStatus(m);
  const self = m.user_id === ctx.user?.id;
  const roleOptions = ALL_ROLES.filter((r) => r === m.role_key || !roleChangeDenial({
    callerId: ctx.user?.id, callerRole: ctx.roleKey, callerIsPrimary: ctx.isPrimary,
    callerPermissions: ctx.permissions, target: m, newRole: r
  }));
  const canChangeRole = roleOptions.length > 1;
  const protectedTarget = self || m.is_primary || (m.role_key === 'super_admin' && !ctx.isPrimary)
    || (ctx.roleKey !== 'super_admin' && !['editor', 'viewer'].includes(m.role_key));
  const allowed = (k) => !protectedTarget && (ctx.can(ACTIONS[k].perm) || (k === 'revoke' && ctx.can('security.manage')));
  const suspended = m.account_status === 'suspended';

  return (
    <tr className="border-t border-cream/10 align-top">
      <td className="py-3 pr-3">
        <div className="text-sm text-cream">{m.full_name || m.username || m.email}</div>
        <div className="text-[11px] text-cream/50">{m.email}{m.username ? ` · @${m.username}` : ''}</div>
        <div className="mt-1 flex flex-wrap gap-1">
          <Pill className={st.tone}>{st.label}</Pill>
          {m.is_primary && <Pill className="border-ember/40 text-ember">Primary</Pill>}
          {self && <Pill className="border-cream/20 text-cream/60">You</Pill>}
          <Pill className={m.mfa_enrolled ? 'border-emerald-400/30 text-emerald-200' : 'border-red-400/30 text-red-200'}>{m.mfa_enrolled ? 'MFA' : 'No MFA'}</Pill>
          {(m.overrides || []).length > 0 && <Pill className="border-cream/20 text-cream/60">{m.overrides.length} override{m.overrides.length === 1 ? '' : 's'}</Pill>}
        </div>
      </td>
      <td className="py-3 pr-3 text-xs">
        {canChangeRole && !protectedTarget ? (
          <select
            aria-label={`Role for ${m.email}`}
            value={m.role_key}
            onChange={(e) => onRole(m, e.target.value)}
            className="rounded-lg bg-cream/[0.05] border border-cream/15 px-2 py-1.5 text-xs text-cream"
          >
            {roleOptions.map((r) => <option key={r} value={r} className="bg-base">{ROLE_LABELS[r] || r}</option>)}
          </select>
        ) : (
          <span className="text-cream/80">{ROLE_LABELS[m.role_key] || m.role_key}</span>
        )}
      </td>
      <td className="py-3 pr-3 text-[11px] text-cream/55">
        <div>Last sign-in: {fmtDateTime(m.last_sign_in_at)}</div>
        <div>Active sessions: {m.active_sessions ?? 0}</div>
      </td>
      <td className="py-3 text-right">
        <div className="flex flex-wrap justify-end gap-1.5">
          {ctx.can('members.manage_roles') && !protectedTarget && m.role_key !== 'super_admin' && (
            <Button variant="ghost" onClick={() => onOverrides(m)}>Permissions</Button>
          )}
          {!suspended && allowed('revoke') && <Button variant="ghost" onClick={() => onAction('revoke', m)}>Revoke sessions</Button>}
          {allowed('mfa') && m.mfa_enrolled && <Button variant="ghost" onClick={() => onAction('mfa', m)}>Reset MFA</Button>}
          {!suspended && allowed('suspend') && <Button variant="danger" onClick={() => onAction('suspend', m)}>Suspend</Button>}
          {suspended && allowed('reactivate') && <Button variant="ghost" onClick={() => onAction('reactivate', m)}>Reactivate</Button>}
          {allowed('remove') && <Button variant="danger" onClick={() => onAction('remove', m)}>Remove</Button>}
        </div>
      </td>
    </tr>
  );
}

export default function MembersPanel() {
  const ctx = useAdminControl();
  const members = useAsyncData(() => listMembers(), []);
  const invites = useAsyncData(() => (ctx.can('members.view') ? listInvitations() : Promise.resolve([])), []);
  const [dialog, setDialog] = useState(null); // { kind, member, newRole?, invitation? }
  const [overridesFor, setOverridesFor] = useState(null);
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => (Array.isArray(members.data) ? members.data : []), [members.data]);

  function reloadAll() {
    members.reload();
    invites.reload();
  }

  async function confirm(reason) {
    const { kind, member, newRole, invitation } = dialog;
    setBusy(true);
    const ok = await withStepUp(ctx.requestStepUp, STEP_UP_SCOPE, async () => {
      if (kind === 'role') {
        await setMemberRole(member.user_id, newRole, reason);
        toast(`Role changed to ${ROLE_LABELS[newRole]}. It applies on their next request; their step-up sessions were revoked.`);
      } else if (kind === 'revoke_invite') {
        await revokeInvitation(invitation.id, reason);
        toast('Invitation revoked. The link no longer works.');
      } else {
        await ACTIONS[kind].run(member, reason);
        toast(ACTIONS[kind].done);
      }
    }, toast);
    setBusy(false);
    if (ok) {
      setDialog(null);
      reloadAll();
    }
  }

  async function resend(inv) {
    const ok = await withStepUp(ctx.requestStepUp, STEP_UP_SCOPE, async () => {
      await resendInvitation(inv.id);
      toast('Invitation re-sent with a fresh expiry. Older links stop working.');
    }, toast);
    if (ok) invites.reload();
  }

  const dlg = dialog && (dialog.kind === 'role'
    ? { title: `Change role to ${ROLE_LABELS[dialog.newRole]}`, desc: `${dialog.member.email} gets the new role on their next request (permissions are checked server-side on every call); open step-up sessions are revoked.`, label: 'Change role', destructive: false }
    : dialog.kind === 'revoke_invite'
      ? { title: 'Revoke invitation', desc: `The link sent to ${dialog.invitation.email} stops working immediately.`, label: 'Revoke', destructive: true }
      : { title: ACTIONS[dialog.kind].title, desc: `${dialog.member.email}: ${ACTIONS[dialog.kind].desc}`, label: ACTIONS[dialog.kind].label, destructive: ACTIONS[dialog.kind].destructive });

  const inviteRows = Array.isArray(invites.data) ? invites.data : [];

  return (
    <div className="space-y-8">
      {ctx.can('members.invite') && (
        <Section title="Invite an administrator">
          <InviteForm roleKey={ctx.roleKey} requestStepUp={ctx.requestStepUp} onDone={reloadAll} />
          <p className="text-[11px] text-cream/45">
            Invitations are bound to the email, expire automatically and work once. New admins must set a strong password and enroll an authenticator before any access.
            {ctx.roleKey !== 'super_admin' && ' You can invite Editors and Viewers only.'}
          </p>
        </Section>
      )}

      <Section title={`Members (${rows.length})`} action={<Button variant="ghost" onClick={reloadAll}><RefreshCw size={13} aria-hidden /> Refresh</Button>}>
        <LoadBlock loading={members.loading} error={members.error} onRetry={members.reload} empty={!rows.length} emptyText="No administrators found.">
          <div className="overflow-x-auto rounded-2xl border border-cream/10 px-4">
            <table className="w-full text-left">
              <thead>
                <tr className="text-[10px] uppercase tracking-[0.14em] text-cream/45">
                  <th className="py-2 pr-3 font-medium">Member</th>
                  <th className="py-2 pr-3 font-medium">Role</th>
                  <th className="py-2 pr-3 font-medium">Activity</th>
                  <th className="py-2 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <MemberRow
                    key={m.user_id}
                    m={m}
                    ctx={ctx}
                    onAction={(kind, member) => setDialog({ kind, member })}
                    onRole={(member, newRole) => newRole !== member.role_key && setDialog({ kind: 'role', member, newRole })}
                    onOverrides={setOverridesFor}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </LoadBlock>
      </Section>

      <Section title="Invitations">
        <LoadBlock loading={invites.loading} error={invites.error} onRetry={invites.reload} empty={!inviteRows.length} emptyText="No invitations yet.">
          <div className="overflow-x-auto rounded-2xl border border-cream/10 px-4">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[10px] uppercase tracking-[0.14em] text-cream/45">
                  <th className="py-2 pr-3 font-medium">Email</th>
                  <th className="py-2 pr-3 font-medium">Role</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Expires</th>
                  <th className="py-2 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {inviteRows.map((inv) => {
                  const s = invitationStatus({ status: inv.status, expiresAt: inv.expires_at });
                  const open = inv.status === 'pending';
                  return (
                    <tr key={inv.id} className="border-t border-cream/10">
                      <td className="py-2 pr-3 text-cream/85">{inv.email}</td>
                      <td className="py-2 pr-3">{ROLE_LABELS[inv.invited_role] || inv.invited_role}</td>
                      <td className="py-2 pr-3">{s === 'valid' ? 'Pending' : s.replace('_', ' ')}{inv.send_count > 1 ? ` · sent ${inv.send_count}×` : ''}</td>
                      <td className="py-2 pr-3 text-cream/55">{fmtDateTime(inv.expires_at)}</td>
                      <td className="py-2 text-right">
                        {open && ctx.can('members.invite') && (
                          <div className="flex justify-end gap-1.5">
                            <Button variant="ghost" onClick={() => resend(inv)}>Resend</Button>
                            <Button variant="danger" onClick={() => setDialog({ kind: 'revoke_invite', invitation: inv })}>Revoke</Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </LoadBlock>
      </Section>

      {dialog && (
        <ReasonDialog
          title={dlg.title}
          description={`${dlg.desc} A fresh authenticator verification is required.`}
          confirmLabel={dlg.label}
          destructive={dlg.destructive}
          busy={busy}
          onCancel={() => setDialog(null)}
          onConfirm={confirm}
        />
      )}
      {overridesFor && (
        <OverridesDialog
          member={rows.find((r) => r.user_id === overridesFor.user_id) || overridesFor}
          callerRole={ctx.roleKey}
          requestStepUp={ctx.requestStepUp}
          onClose={() => setOverridesFor(null)}
          onChanged={members.reload}
        />
      )}
    </div>
  );
}

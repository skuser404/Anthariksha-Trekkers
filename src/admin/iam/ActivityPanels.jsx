import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { Button, Field, Select, TextInput, toast } from '../editors/_shared.jsx';
import { useAdminControl } from '../adminSessionContext.jsx';
import { sessionStatus } from '../iamPolicy.js';
import {
  SECURITY_ACTION_PREFIXES, getAuthAuditEvents, getConsentStats, getSecuritySettings, listAdminSessions,
  listAuditLog, listMembers, revokeMemberSessions, updateConsentPolicy
} from '../../lib/adminIam.js';
import { LoadBlock, ReasonDialog, Section, Stat, fmtDateTime, useAsyncData, withStepUp } from './IamShared.jsx';

const STATUS_LABEL = {
  active: 'Active',
  expired_idle: 'Idle-expired',
  expired_max_lifetime: 'Max-length expired',
  revoked: 'Revoked'
};

function useMemberNames(enabled) {
  const res = useAsyncData(() => (enabled ? listMembers().catch(() => []) : Promise.resolve([])), [enabled]);
  return useMemo(() => {
    const map = {};
    for (const m of Array.isArray(res.data) ? res.data : []) map[m.user_id] = m.email || m.username || m.user_id;
    return map;
  }, [res.data]);
}

const shortId = (id) => (id ? `${String(id).slice(0, 8)}…` : '—');

function MetaCell({ meta }) {
  if (!meta || typeof meta !== 'object' || !Object.keys(meta).length) return <span className="text-cream/30">—</span>;
  const text = JSON.stringify(meta);
  return <span title={text} className="font-mono text-[10px] text-cream/50 break-all">{text.length > 140 ? `${text.slice(0, 140)}…` : text}</span>;
}

/* ── Active sessions ─────────────────────────────────────────────────────── */
export function SessionsPanel() {
  const ctx = useAdminControl();
  const names = useMemberNames(ctx.can('members.view'));
  const data = useAsyncData(async () => {
    const [sessions, settings] = await Promise.all([listAdminSessions(), getSecuritySettings()]);
    return { sessions, settings };
  }, []);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showEnded, setShowEnded] = useState(false);
  const settings = data.data?.settings;

  const rows = useMemo(() => {
    const now = Date.now();
    return (data.data?.sessions || []).map((s) => ({
      ...s,
      status: settings ? sessionStatus({
        createdAt: s.created_at, lastSeenAt: s.last_seen_at, revokedAt: s.revoked_at,
        idleMinutes: settings.idle_timeout_minutes, maxHours: settings.max_session_hours, now
      }) : 'active'
    }));
  }, [data.data, settings]);
  const visible = showEnded ? rows : rows.filter((r) => r.status === 'active');
  const canRevoke = ctx.can('members.suspend') || ctx.can('security.manage');

  async function revoke(reason) {
    setBusy(true);
    const ok = await withStepUp(ctx.requestStepUp, 'iam_members', async () => {
      await revokeMemberSessions(target.user_id, reason);
      toast('Admin sessions revoked.');
    }, toast);
    setBusy(false);
    if (ok) {
      setTarget(null);
      data.reload();
    }
  }

  return (
    <div className="space-y-6">
      {settings && (
        <p className="text-xs text-cream/60">
          Server policy: sessions end after <strong className="text-cream">{settings.idle_timeout_minutes} min</strong> of inactivity and at most{' '}
          <strong className="text-cream">{settings.max_session_hours} h</strong> after sign-in.
          {settings.session_registry_enforced === false && <span className="text-amber-200"> Registry enforcement is currently OFF (kill switch).</span>}
        </p>
      )}
      <Section
        title={`Admin sessions (${visible.length})`}
        action={(
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-xs text-cream/60">
              <input type="checkbox" checked={showEnded} onChange={(e) => setShowEnded(e.target.checked)} /> Show ended
            </label>
            <Button variant="ghost" onClick={data.reload}><RefreshCw size={13} aria-hidden /> Refresh</Button>
          </div>
        )}
      >
        <LoadBlock loading={data.loading} error={data.error} onRetry={data.reload} empty={!visible.length} emptyText="No sessions to show.">
          <div className="overflow-x-auto rounded-2xl border border-cream/10 px-4">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[10px] uppercase tracking-[0.14em] text-cream/45">
                  <th className="py-2 pr-3 font-medium">Member</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Started</th>
                  <th className="py-2 pr-3 font-medium">Last activity</th>
                  <th className="py-2 pr-3 font-medium">Device</th>
                  <th className="py-2 font-medium text-right" />
                </tr>
              </thead>
              <tbody>
                {visible.map((s) => {
                  const self = s.user_id === ctx.user?.id;
                  return (
                    <tr key={`${s.user_id}:${s.auth_session_id}`} className="border-t border-cream/10">
                      <td className="py-2 pr-3 text-cream/85">{names[s.user_id] || shortId(s.user_id)}{self && <span className="ml-1 text-cream/45">(you)</span>}</td>
                      <td className="py-2 pr-3">{STATUS_LABEL[s.status]}{s.revoked_reason ? ` · ${s.revoked_reason}` : ''} · {String(s.aal).toUpperCase()}</td>
                      <td className="py-2 pr-3 text-cream/55">{fmtDateTime(s.created_at)}</td>
                      <td className="py-2 pr-3 text-cream/55">{fmtDateTime(s.last_seen_at)}</td>
                      <td className="py-2 pr-3 text-cream/45 max-w-[16rem] truncate" title={s.user_agent || ''}>{s.user_agent || '—'}</td>
                      <td className="py-2 text-right">
                        {s.status === 'active' && !self && canRevoke && (
                          <Button variant="danger" onClick={() => setTarget(s)}>Revoke</Button>
                        )}
                        {s.status === 'active' && self && (
                          <Button variant="ghost" onClick={() => ctx.signOut('You signed out.')}>Sign out</Button>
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
      {target && (
        <ReasonDialog
          title="Revoke admin sessions"
          description={`Ends every admin session of ${names[target.user_id] || 'this member'}. The server refuses this for the primary super administrator and for roles you cannot manage.`}
          confirmLabel="Revoke"
          destructive
          busy={busy}
          onCancel={() => setTarget(null)}
          onConfirm={revoke}
        />
      )}
    </div>
  );
}

/* ── Security events ─────────────────────────────────────────────────────── */
function isSecurityEvent(row) {
  return row.result && row.result !== 'success'
    ? true
    : SECURITY_ACTION_PREFIXES.some((p) => String(row.action || '').startsWith(p));
}

export function SecurityEventsPanel() {
  const ctx = useAdminControl();
  const names = useMemberNames(ctx.can('members.view'));
  const app = useAsyncData(async () => {
    const { rows } = await listAuditLog({ pageSize: 200 });
    return rows.filter(isSecurityEvent);
  }, []);
  const auth = useAsyncData(() => getAuthAuditEvents(50), []);
  const appRows = app.data || [];
  const authInfo = auth.data;

  return (
    <div className="space-y-8">
      <Section title="Application security events (latest 200 audit entries, filtered)" action={<Button variant="ghost" onClick={app.reload}><RefreshCw size={13} aria-hidden /> Refresh</Button>}>
        <LoadBlock loading={app.loading} error={app.error} onRetry={app.reload} empty={!appRows.length} emptyText="No recent security events.">
          <div className="overflow-x-auto rounded-2xl border border-cream/10 px-4">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[10px] uppercase tracking-[0.14em] text-cream/45">
                  <th className="py-2 pr-3 font-medium">When</th>
                  <th className="py-2 pr-3 font-medium">Event</th>
                  <th className="py-2 pr-3 font-medium">Result</th>
                  <th className="py-2 pr-3 font-medium">Actor</th>
                  <th className="py-2 font-medium">Details</th>
                </tr>
              </thead>
              <tbody>
                {appRows.map((r) => (
                  <tr key={r.id} className="border-t border-cream/10 align-top">
                    <td className="py-2 pr-3 text-cream/55 whitespace-nowrap">{fmtDateTime(r.created_at)}</td>
                    <td className="py-2 pr-3 font-mono text-cream/85">{r.action}</td>
                    <td className={`py-2 pr-3 ${r.result && r.result !== 'success' ? 'text-red-200' : 'text-cream/60'}`}>{r.result || '—'}</td>
                    <td className="py-2 pr-3 text-cream/70">{names[r.actor] || shortId(r.actor)}</td>
                    <td className="py-2"><MetaCell meta={r.meta} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </LoadBlock>
      </Section>

      <Section title="Supabase Auth events (sign-ins, failures, MFA)" action={<Button variant="ghost" onClick={auth.reload}><RefreshCw size={13} aria-hidden /> Refresh</Button>}>
        <LoadBlock loading={auth.loading} error={auth.error} onRetry={auth.reload}>
          {authInfo?.available === false ? (
            <p className="text-xs text-amber-100 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4">
              Auth audit entries are not readable from this database role. Use Supabase Dashboard → Authentication → Logs for sign-in failures.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-cream/10 px-4">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[10px] uppercase tracking-[0.14em] text-cream/45">
                    <th className="py-2 pr-3 font-medium">When</th>
                    <th className="py-2 pr-3 font-medium">Action</th>
                    <th className="py-2 pr-3 font-medium">Account</th>
                    <th className="py-2 font-medium">IP</th>
                  </tr>
                </thead>
                <tbody>
                  {(authInfo?.events || []).map((e, i) => (
                    <tr key={`${e.created_at}-${i}`} className="border-t border-cream/10">
                      <td className="py-2 pr-3 text-cream/55 whitespace-nowrap">{fmtDateTime(e.created_at)}</td>
                      <td className="py-2 pr-3 font-mono text-cream/85">{e.action}</td>
                      <td className="py-2 pr-3 text-cream/70">{e.actor_email || shortId(e.actor_id)}</td>
                      <td className="py-2 text-cream/50">{e.ip_address || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </LoadBlock>
      </Section>
    </div>
  );
}

/* ── Audit logs ──────────────────────────────────────────────────────────── */
export function AuditPanel() {
  const ctx = useAdminControl();
  const names = useMemberNames(ctx.can('members.view'));
  const [filters, setFilters] = useState({ action: '', result: '', actor: '' });
  const [applied, setApplied] = useState(filters);
  const [page, setPage] = useState(0);
  const data = useAsyncData(() => listAuditLog({ ...applied, page, pageSize: 50 }), [applied, page]);
  const rows = data.data?.rows || [];

  function apply(e) {
    e.preventDefault();
    setPage(0);
    setApplied({ ...filters });
  }

  return (
    <div className="space-y-6">
      <form onSubmit={apply} className="grid gap-3 md:grid-cols-[2fr_1fr_2fr_auto] md:items-end">
        <Field label="Action contains"><TextInput value={filters.action} onChange={(v) => setFilters((f) => ({ ...f, action: v.slice(0, 80) }))} /></Field>
        <Field label="Result">
          <Select value={filters.result} onChange={(v) => setFilters((f) => ({ ...f, result: v }))} options={[
            { value: '', label: 'Any' }, { value: 'success', label: 'Success' }, { value: 'denied', label: 'Denied' }, { value: 'failure', label: 'Failure' }
          ]} />
        </Field>
        <Field label="Actor user ID (UUID)"><TextInput value={filters.actor} onChange={(v) => setFilters((f) => ({ ...f, actor: v.trim() }))} /></Field>
        <Button type="submit">Apply</Button>
      </form>
      <LoadBlock loading={data.loading} error={data.error} onRetry={data.reload} empty={!rows.length} emptyText="No audit entries match.">
        <div className="overflow-x-auto rounded-2xl border border-cream/10 px-4">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[10px] uppercase tracking-[0.14em] text-cream/45">
                <th className="py-2 pr-3 font-medium">When</th>
                <th className="py-2 pr-3 font-medium">Action</th>
                <th className="py-2 pr-3 font-medium">Entity</th>
                <th className="py-2 pr-3 font-medium">Result</th>
                <th className="py-2 pr-3 font-medium">Actor</th>
                <th className="py-2 font-medium">Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-cream/10 align-top">
                  <td className="py-2 pr-3 text-cream/55 whitespace-nowrap">{fmtDateTime(r.created_at)}</td>
                  <td className="py-2 pr-3 font-mono text-cream/85">{r.action}</td>
                  <td className="py-2 pr-3 text-cream/60">{r.entity}{r.entity_id ? ` · ${shortId(r.entity_id)}` : ''}</td>
                  <td className={`py-2 pr-3 ${r.result && r.result !== 'success' ? 'text-red-200' : 'text-cream/60'}`}>{r.result || '—'}</td>
                  <td className="py-2 pr-3 text-cream/70">{names[r.actor] || shortId(r.actor)}</td>
                  <td className="py-2"><MetaCell meta={r.meta} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </LoadBlock>
      <div className="flex items-center justify-end gap-2 text-xs text-cream/60">
        <Button variant="ghost" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0 || data.loading}><ChevronLeft size={13} aria-hidden /> Newer</Button>
        <span>Page {page + 1}</span>
        <Button variant="ghost" onClick={() => setPage((p) => p + 1)} disabled={!data.data?.hasMore || data.loading}>Older <ChevronRight size={13} aria-hidden /></Button>
      </div>
      <p className="text-[11px] text-cream/40">The audit log is append-only: no administrator can edit or delete entries from the dashboard or the API.</p>
    </div>
  );
}

/* ── Cookie consent configuration ────────────────────────────────────────── */
export function ConsentPanel() {
  const ctx = useAdminControl();
  const [days, setDays] = useState('30');
  const stats = useAsyncData(() => getConsentStats(Number(days)), [days]);
  const [version, setVersion] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const s = stats.data;
  const pct = (n) => (s?.total ? `${Math.round((n / s.total) * 100)}%` : '—');
  const versionValid = /^[0-9A-Za-z._-]{3,64}$/.test(version) && version !== s?.current_version;

  async function bump(reason) {
    setBusy(true);
    const ok = await withStepUp(ctx.requestStepUp, 'consent_policy', async () => {
      await updateConsentPolicy(version, reason);
      toast('Cookie policy version updated. Visitors with an older choice will be asked again.');
    }, toast);
    setBusy(false);
    if (ok) {
      setConfirming(false);
      setVersion('');
      stats.reload();
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-xs text-cream/60 max-w-2xl">
          Choices are stored per visitor as versioned, append-only records (no IP address, no direct identifiers). Necessary cookies are always on;
          optional categories are off until the visitor accepts. Visitors can withdraw at any time from the footer link.
        </p>
        <Field label="Window" className="w-36">
          <Select value={days} onChange={setDays} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '365', label: '365 days' }]} />
        </Field>
      </div>
      <LoadBlock loading={stats.loading} error={stats.error} onRetry={stats.reload}>
        {s && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Decisions" value={s.total} hint={`Last ${s.days} days`} />
            <Stat label="Accepted all" value={s.accept_all} hint={pct(s.accept_all)} />
            <Stat label="Rejected optional" value={s.reject_optional} hint={pct(s.reject_optional)} />
            <Stat label="Customised / withdrawn" value={`${s.custom} / ${s.withdraw}`} />
            <Stat label="Functional on" value={s.functional_on} hint={pct(s.functional_on)} />
            <Stat label="Analytics on" value={s.analytics_on} hint={pct(s.analytics_on)} />
            <Stat label="Marketing on" value={s.marketing_on} hint={pct(s.marketing_on)} />
            <Stat label="Policy version" value={<span className="text-lg font-mono">{s.current_version}</span>} />
          </div>
        )}
      </LoadBlock>
      {ctx.can('security.manage') && (
        <Section title="Publish a new cookie policy version">
          <p className="text-xs text-cream/60 max-w-2xl">Change the version after editing the cookie policy text or adding a cookie category. Every visitor is asked to choose again.</p>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="New version (e.g. 2026-12-01.v2)" className="w-full sm:w-72">
              <TextInput value={version} onChange={(v) => setVersion(v.trim().slice(0, 64))} />
            </Field>
            <Button onClick={() => setConfirming(true)} disabled={!versionValid}>Publish version</Button>
          </div>
        </Section>
      )}
      {confirming && (
        <ReasonDialog
          title={`Publish cookie policy ${version}`}
          description="All visitors will see the consent banner again on their next visit."
          confirmLabel="Publish"
          busy={busy}
          onCancel={() => setConfirming(false)}
          onConfirm={bump}
        />
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Copy, Download, KeyRound, Plus, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase.js';
import { Button, Field, TextInput, toast } from '../editors/_shared.jsx';
import { useAdminControl } from '../adminSessionContext.jsx';
import { generateRecoveryCodes, getIamOverview } from '../../lib/adminIam.js';
import { LoadBlock, Section, Stat, fmtDateTime, useAsyncData, withStepUp } from './IamShared.jsx';

function qrSource(raw) {
  const s = String(raw || '');
  if (/^data:image\/svg\+xml[;,]/i.test(s)) return s;
  if (s.trim().startsWith('<svg')) return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;
  return null;
}

/** Adds a second (backup) TOTP factor while the session is already AAL2. */
function AddFactor({ onDone, onCancel }) {
  const [enroll, setEnroll] = useState(null); // { id, qr, secret }
  const [code, setCode] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: `Backup ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`
      });
      if (cancelled) return;
      setBusy(false);
      if (error) {
        setErr(error.message);
        return;
      }
      setEnroll({ id: data.id, qr: qrSource(data?.totp?.qr_code), secret: String(data?.totp?.secret || '') });
    })();
    return () => { cancelled = true; };
  }, []);

  async function cancel() {
    // Do not leave an unverified factor behind.
    if (enroll?.id) await supabase.auth.mfa.unenroll({ factorId: enroll.id }).catch(() => {});
    setEnroll(null);
    onCancel();
  }

  async function verify(e) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setErr('Enter the 6-digit code.');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const { data: ch, error: cErr } = await supabase.auth.mfa.challenge({ factorId: enroll.id });
      if (cErr) throw cErr;
      const { error: vErr } = await supabase.auth.mfa.verify({ factorId: enroll.id, challengeId: ch.id, code });
      if (vErr) throw vErr;
      setEnroll(null);
      toast('Backup authenticator added.');
      onDone();
    } catch (error) {
      setErr(error?.message || 'That code was not accepted.');
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={verify} className="rounded-2xl border border-cream/15 bg-cream/[0.03] p-4 space-y-3">
      {busy && !enroll && <p className="text-xs text-cream/55">Preparing a new authenticator…</p>}
      {enroll && (
        <div className="flex flex-wrap gap-4 items-start">
          {enroll.qr && <img src={enroll.qr} alt="QR code for the backup authenticator" className="h-40 w-40 rounded-lg bg-white p-2" />}
          <div className="text-xs text-cream/65 space-y-2 max-w-sm">
            <p>Scan with a second authenticator app or device (keep it somewhere separate), then enter its current code.</p>
            <details>
              <summary className="cursor-pointer text-cream/80">Can't scan? Show setup key</summary>
              <code className="mt-2 block break-all font-mono text-cream">{enroll.secret}</code>
            </details>
          </div>
        </div>
      )}
      {enroll && (
        <Field label="6-digit code">
          <TextInput inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} />
        </Field>
      )}
      {err && <p role="alert" className="text-xs text-ember">{err}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={!enroll || busy || code.length !== 6} loading={busy && Boolean(enroll)}>Verify & add</Button>
        <Button type="button" variant="ghost" onClick={cancel} disabled={busy && Boolean(enroll)}>Cancel</Button>
      </div>
    </form>
  );
}

/**
 * mandatory: first-sign-in mode — the panel cannot be closed until codes were
 * generated and the admin confirms they saved them (then onSaved runs).
 */
export function RecoveryCodes({ remaining, onGenerated, mandatory = false, onSaved }) {
  const { requestStepUp } = useAdminControl();
  const [codes, setCodes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  // Codes exist only in memory while this panel is open.
  useEffect(() => () => setCodes(null), []);

  async function generate() {
    setBusy(true);
    await withStepUp(requestStepUp, 'mfa_recovery_codes', async () => {
      const res = await generateRecoveryCodes();
      setCodes(Array.isArray(res?.codes) ? res.codes : []);
      setConfirmed(false);
      onGenerated?.();
    }, toast);
    setBusy(false);
  }

  function copy() {
    navigator.clipboard?.writeText(codes.join('\n')).then(() => toast('Copied. Store them in a password manager.'), () => toast('Copy failed.', 'error'));
  }

  function download() {
    const blob = new Blob([`Anthariksha admin recovery codes (each works once)\nGenerated ${new Date().toISOString()}\n\n${codes.join('\n')}\n`], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'anthariksha-admin-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Section title="Recovery codes">
      <p className="text-xs text-cream/60 max-w-2xl">
        Ten one-time codes for when your authenticator is lost. Using one removes your current authenticator and forces a new
        enrollment. Only a hash is stored; the codes are shown once. Generating a new set invalidates the old one.
      </p>
      {!(mandatory && codes) && (
        <div className="flex flex-wrap items-center gap-3">
          <span className={`text-sm ${remaining > 0 ? 'text-cream/80' : 'text-amber-200'}`}>{remaining ?? '—'} unused code{remaining === 1 ? '' : 's'}</span>
          <Button onClick={generate} loading={busy} disabled={busy}><KeyRound size={14} aria-hidden /> {remaining > 0 ? 'Regenerate codes' : 'Generate codes'}</Button>
        </div>
      )}
      {codes && (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 space-y-3">
          <p className="text-xs text-amber-100">Save these now — in a password manager or printed and locked away. They will not be shown again.</p>
          <ul className="grid grid-cols-2 gap-2 font-mono text-sm tracking-[0.15em] text-cream">
            {codes.map((c) => <li key={c}>{c}</li>)}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={copy}><Copy size={13} aria-hidden /> Copy</Button>
            <Button variant="ghost" onClick={download}><Download size={13} aria-hidden /> Download .txt</Button>
            {!mandatory && <Button variant="ghost" onClick={() => setCodes(null)}>I saved them</Button>}
          </div>
          {mandatory && (
            <div className="space-y-3 pt-1">
              <label className="flex items-start gap-2 text-xs text-cream/80">
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5" />
                I have stored these codes somewhere safe and understand they will not be shown again.
              </label>
              <Button onClick={() => { setCodes(null); onSaved?.(); }} disabled={!confirmed}>Continue to the Control Room</Button>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}

export default function MfaPanel() {
  const { requestStepUp } = useAdminControl();
  const factors = useAsyncData(async () => {
    const [{ data: f, error }, { data: aal }] = await Promise.all([
      supabase.auth.mfa.listFactors(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    ]);
    if (error) throw error;
    return { totp: (f?.totp || []).filter((x) => x.status === 'verified'), aal };
  }, []);
  const overview = useAsyncData(() => getIamOverview().catch(() => null), []);
  const [adding, setAdding] = useState(false);
  const totp = factors.data?.totp || [];

  async function remove(factor) {
    if (totp.length <= 1) {
      toast('You cannot remove your only authenticator. Add a backup first.', 'error');
      return;
    }
    const ok = await withStepUp(requestStepUp, 'mfa_factor_remove', async () => {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id });
      if (error) throw error;
      // Refresh tokens so the session reflects the remaining factor set.
      await supabase.auth.refreshSession().catch(() => {});
      toast('Authenticator removed.');
    }, toast);
    if (ok) factors.reload();
  }

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Current assurance" value={(factors.data?.aal?.currentLevel || '—').toUpperCase()} hint="AAL2 = password + authenticator" tone={factors.data?.aal?.currentLevel === 'aal2' ? 'default' : 'bad'} />
        <Stat label="Authenticators" value={totp.length} hint={totp.length < 2 ? 'Add a backup device' : 'Backup in place'} tone={totp.length < 2 ? 'warn' : 'default'} />
        <Stat label="Admins with MFA" value={overview.data ? `${overview.data.mfa_enrolled_members}/${overview.data.total_members}` : '—'} hint="All admins must enroll" />
      </div>

      <Section title="Your authenticators" action={!adding && <Button variant="ghost" onClick={() => setAdding(true)}><Plus size={13} aria-hidden /> Add backup</Button>}>
        {adding && <AddFactor onDone={() => { setAdding(false); factors.reload(); }} onCancel={() => setAdding(false)} />}
        <LoadBlock loading={factors.loading} error={factors.error} onRetry={factors.reload} empty={!totp.length} emptyText="No verified authenticator.">
          <ul className="divide-y divide-cream/10 rounded-2xl border border-cream/10">
            {totp.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-3">
                  <ShieldCheck size={16} className="text-emerald-300" aria-hidden />
                  <div>
                    <div className="text-sm text-cream">{f.friendly_name || 'Authenticator app'}</div>
                    <div className="text-[11px] text-cream/50">Added {fmtDateTime(f.created_at)}</div>
                  </div>
                </div>
                <Button variant="danger" onClick={() => remove(f)} disabled={totp.length <= 1}>Remove</Button>
              </li>
            ))}
          </ul>
        </LoadBlock>
      </Section>

      <RecoveryCodes remaining={overview.data?.recovery_codes_remaining} onGenerated={overview.reload} />

      <Section title="Assisted reset">
        <p className="text-xs text-cream/60 max-w-2xl">
          If an administrator loses both their authenticator and recovery codes, a super administrator can reset their MFA from
          Members &amp; Invitations after verifying their identity out-of-band. Every reset is audited and the member is notified by email.
        </p>
      </Section>
    </div>
  );
}

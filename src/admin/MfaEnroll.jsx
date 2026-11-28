import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, KeyRound, Eye, EyeOff, Loader2, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase.js';

/**
 * Mandatory TOTP enrollment for administrators whose role requires MFA.
 *
 * - Removes only this user's UNVERIFIED TOTP factors (abandoned attempts) so a
 *   fresh enrollment can start; verified factors are never touched.
 * - The QR code is rendered only from Supabase's data:image/svg+xml payload
 *   inside an <img> (no markup injection).
 * - The setup secret is hidden until explicitly revealed, described honestly
 *   (it is NOT a recovery/backup code), never logged, and wiped on unmount.
 * - Enrollment completes only after a TOTP challenge is verified server-side;
 *   that verification also upgrades this session to AAL2.
 */
export default function MfaEnroll({ userEmail, onSuccess, onCancel }) {
  const [factorId, setFactorId] = useState(null);
  const [qrSrc, setQrSrc] = useState(null);
  const [secret, setSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [code, setCode] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [enrolling, setEnrolling] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setEnrolling(true);
      setErr(null);
      setFactorId(null);
      setQrSrc(null);
      setSecret('');
      setShowSecret(false);

      const { data: existing, error: listErr } = await supabase.auth.mfa.listFactors();
      if (cancelled) return;
      if (listErr) {
        setErr(`Could not read your existing factors: ${listErr.message}`);
        setEnrolling(false);
        return;
      }
      const stale = (existing?.all || []).filter((f) => f.factor_type === 'totp' && f.status !== 'verified');
      for (const f of stale) {
        const { error: unErr } = await supabase.auth.mfa.unenroll({ factorId: f.id });
        if (cancelled) return;
        if (unErr) {
          setErr(`Could not clear an unfinished authenticator setup: ${unErr.message}`);
          setEnrolling(false);
          return;
        }
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: `Anthariksha Admin ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`
      });
      if (cancelled) return;
      if (error) {
        setErr(error.message);
        setEnrolling(false);
        return;
      }

      const raw = String(data?.totp?.qr_code || '');
      if (/^data:image\/svg\+xml[;,]/i.test(raw)) {
        setQrSrc(raw);
      } else if (raw.trim().startsWith('<svg')) {
        setQrSrc(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(raw)}`);
      } else {
        setQrSrc(null);
      }
      setFactorId(data.id);
      setSecret(String(data?.totp?.secret || ''));
      setEnrolling(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // Wipe the secret from memory when leaving this screen.
  useEffect(() => () => setSecret(''), []);

  async function verify(e) {
    e?.preventDefault();
    if (!factorId || busy) return;
    const clean = code.replace(/\s/g, '');
    if (!/^\d{6}$/.test(clean)) {
      setErr('Enter the 6-digit code shown in your authenticator app.');
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      const { data: challenge, error: cErr } = await supabase.auth.mfa.challenge({ factorId });
      if (cErr) throw cErr;
      const { error: vErr } = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.id, code: clean });
      if (vErr) throw vErr;
      if (!mounted.current) return;
      setSecret('');
      await onSuccess?.();
    } catch (error) {
      if (!mounted.current) return;
      const msg = String(error?.message || '');
      if (/expired/i.test(msg)) setErr('That code expired. Wait for the next code and try again.');
      else if (/invalid|incorrect|verification failed/i.test(msg)) setErr('That code was not accepted. Check your device clock and enter the current code.');
      else setErr(msg || 'Verification failed. Try again.');
      setCode('');
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-base text-cream grid place-items-center px-5 py-10">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.7, 0, 0.2, 1] }}
        className="w-full max-w-xl"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="h-11 w-11 rounded-full bg-ember/15 text-ember grid place-items-center">
            <ShieldCheck size={20} strokeWidth={1.6} aria-hidden />
          </div>
          <div>
            <div className="eyebrow text-ember">Two-factor setup required</div>
            <h1 className="serif text-3xl mt-1">Secure your admin account</h1>
          </div>
        </div>

        <p className="text-cream/65 text-sm leading-relaxed mb-8">
          Your administrator role requires an authenticator app. Scan the QR code with Google Authenticator, Microsoft
          Authenticator, 1Password or any TOTP app, then enter the 6-digit code it shows.
        </p>

        {enrolling && (
          <div className="flex items-center gap-2 text-cream/55 text-sm" role="status">
            <Loader2 size={16} className="animate-spin" aria-hidden /> Preparing a new authenticator key…
          </div>
        )}

        {!enrolling && factorId && (
          <div className="grid grid-cols-1 sm:grid-cols-[200px,1fr] gap-6 items-start">
            <div className="rounded-2xl bg-cream p-4 grid place-items-center">
              {qrSrc ? (
                <img src={qrSrc} alt="QR code to add Anthariksha Admin to your authenticator app" className="w-44 h-44" />
              ) : (
                <div className="w-44 h-44 grid place-items-center text-center text-xs text-ink/60">QR code unavailable — use the setup key.</div>
              )}
            </div>
            <div className="text-sm text-cream/70 space-y-4">
              <div>
                <div className="eyebrow text-cream/50 mb-1">Account</div>
                <div className="text-cream break-all">{userEmail}</div>
              </div>
              <div>
                <div className="eyebrow text-cream/50 mb-1">Can't scan? Manual setup key</div>
                <button
                  type="button"
                  onClick={() => setShowSecret((v) => !v)}
                  aria-expanded={showSecret}
                  className="inline-flex items-center gap-1.5 text-xs text-cream/80 hover:text-ember"
                >
                  {showSecret ? <EyeOff size={13} aria-hidden /> : <Eye size={13} aria-hidden />}
                  {showSecret ? 'Hide setup key' : 'Show setup key'}
                </button>
                {showSecret && (
                  <code className="mt-2 block text-[11px] text-cream/90 bg-cream/5 px-2 py-1.5 rounded font-mono break-all select-all">
                    {secret}
                  </code>
                )}
                <p className="text-[11px] text-cream/45 mt-2 leading-relaxed">
                  This key is only for typing into your authenticator app instead of scanning. It is <strong>not</strong> a
                  recovery code — anyone who sees it can generate your codes, so don't screenshot, email or store it.
                  If you lose your device, a super administrator must reset your factor.
                </p>
              </div>
            </div>
          </div>
        )}

        {!enrolling && factorId && (
          <form onSubmit={verify} className="mt-10" noValidate>
            <label className="block" htmlFor="mfa-enroll-code">
              <span className="eyebrow text-cream/60 mb-2 block">6-digit code from your authenticator</span>
            </label>
            <div className="flex items-center gap-3">
              <KeyRound size={16} className="text-ember" aria-hidden />
              <input
                id="mfa-enroll-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                autoComplete="one-time-code"
                autoFocus
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="• • • • • •"
                aria-invalid={Boolean(err)}
                aria-describedby={err ? 'mfa-enroll-error' : undefined}
                className="flex-1 bg-transparent border-b border-cream/20 focus:border-ember outline-none py-2 text-2xl tracking-[0.4em] text-cream font-mono"
              />
            </div>

            {err && <div id="mfa-enroll-error" role="alert" className="mt-5 text-sm text-ember">{err}</div>}

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={busy || code.length !== 6}
                className="flex-1 min-w-[200px] px-6 py-3 rounded-full bg-cream text-ink font-medium disabled:opacity-40 hover:bg-ember hover:text-cream transition-colors"
              >
                {busy ? 'Verifying…' : 'Verify & enable two-factor'}
              </button>
              {onCancel && (
                <button type="button" onClick={onCancel} className="text-sm text-cream/55 hover:text-cream transition-colors px-4">
                  Sign out
                </button>
              )}
            </div>
          </form>
        )}

        {!enrolling && !factorId && (
          <div className="mt-6 space-y-4">
            {err && <div role="alert" className="text-sm text-ember">{err}</div>}
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setAttempt((n) => n + 1)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-cream text-ink text-sm font-medium hover:bg-ember hover:text-cream"
              >
                <RefreshCw size={14} aria-hidden /> Try again
              </button>
              {onCancel && (
                <button type="button" onClick={onCancel} className="text-sm text-cream/55 hover:text-cream px-4">Sign out</button>
              )}
            </div>
          </div>
        )}

        <p className="mt-10 text-xs text-cream/40">
          After setup, every admin sign-in requires your password and a code from your authenticator app.
        </p>
      </motion.div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, KeyRound, Lock } from 'lucide-react';
import { supabase } from '../lib/supabase.js';

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 10 * 60_000;
const STORAGE_PREFIX = 'anth-mfa-lockout:';

/*
 * Lockout layers (none of them is the only control):
 *   1. Supabase Auth rate-limits MFA verification server-side.
 *   2. After MAX_ATTEMPTS wrong codes this screen SIGNS THE SESSION OUT, so
 *      further guesses require the password again.
 *   3. A 10-minute cooldown is persisted in localStorage per user+factor and
 *      hydrated on mount, so reloading or opening a new tab does not reset it.
 */
function storageKey(userId, factorId) {
  return `${STORAGE_PREFIX}${userId || 'anon'}:${factorId || 'none'}`;
}

function readLockout(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '{}');
    return {
      attempts: Number.isFinite(parsed.attempts) ? parsed.attempts : 0,
      lockedUntil: Number.isFinite(parsed.lockedUntil) ? parsed.lockedUntil : 0
    };
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

function writeLockout(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    /* storage unavailable: server-side limits + sign-out still apply */
  }
}

/**
 * Lost authenticator: a one-time recovery code (generated earlier, stored only
 * as a hash) removes the old factor server-side; re-enrollment is then forced.
 */
function RecoveryCodePanel({ onSubmit }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setErr(null);
    setBusy(true);
    try {
      await onSubmit(code.trim());
    } catch (error) {
      setErr(error?.message || 'That recovery code could not be used.');
    } finally {
      setBusy(false);
      setCode('');
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-6 text-xs text-cream/55 underline-offset-2 hover:underline hover:text-cream">
        Lost your authenticator? Use a recovery code
      </button>
    );
  }
  return (
    <form onSubmit={submit} className="mt-6 rounded-2xl border border-cream/15 bg-cream/[0.03] p-4 space-y-3" noValidate>
      <label htmlFor="recovery-code" className="block text-xs uppercase tracking-[0.14em] text-cream/60">Recovery code</label>
      <input
        id="recovery-code"
        type="text"
        autoComplete="off"
        spellCheck={false}
        maxLength={20}
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        placeholder="XXXXX-XXXXX"
        className="w-full rounded-lg border border-cream/20 bg-cream/[0.05] px-3 py-2 text-sm font-mono tracking-[0.2em] text-cream outline-none focus:border-ember"
      />
      <p className="text-[11px] text-cream/45">
        Using a code removes your current authenticator. You will set up a new one immediately, and the account owner is notified.
      </p>
      {err && <p role="alert" className="text-xs text-ember">{err}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || code.replace(/[^A-Z0-9]/g, '').length !== 10} className="px-4 py-2 rounded-full bg-cream text-ink text-xs font-semibold disabled:opacity-40">
          {busy ? 'Checking…' : 'Use recovery code'}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="px-3 py-2 text-xs text-cream/60">Cancel</button>
      </div>
    </form>
  );
}

export default function MfaChallenge({ factor, userId, onSuccess, onCancel, onUseRecoveryCode }) {
  const key = useMemo(() => storageKey(userId, factor?.id), [userId, factor?.id]);
  const [lock, setLock] = useState(() => readLockout(key));
  const [now, setNow] = useState(() => Date.now());
  const [code, setCode] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // Re-hydrate if the user/factor changes, and keep a 1s clock for countdowns.
  useEffect(() => { setLock(readLockout(key)); }, [key]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Stay in sync with other tabs.
  useEffect(() => {
    const onStorage = (e) => { if (e.key === key) setLock(readLockout(key)); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);

  const locked = lock.lockedUntil > now;
  const remainingMs = Math.max(0, lock.lockedUntil - now);
  const remainingLabel = `${Math.floor(remainingMs / 60000)}:${String(Math.floor((remainingMs % 60000) / 1000)).padStart(2, '0')}`;
  const attemptsLeft = Math.max(0, MAX_ATTEMPTS - lock.attempts);
  const secondsLeft = 30 - (Math.floor(now / 1000) % 30);

  // When a lockout expires, reset the attempt counter.
  useEffect(() => {
    if (lock.lockedUntil && lock.lockedUntil <= now) {
      const cleared = { attempts: 0, lockedUntil: 0 };
      writeLockout(key, cleared);
      setLock(cleared);
    }
  }, [lock.lockedUntil, now, key]);

  const recordFailure = useCallback(async () => {
    const current = readLockout(key);
    const attempts = current.attempts + 1;
    if (attempts >= MAX_ATTEMPTS) {
      const next = { attempts, lockedUntil: Date.now() + LOCKOUT_MS };
      writeLockout(key, next);
      setLock(next);
      setErr('Too many incorrect codes. For your security you have been signed out. Try again in 10 minutes.');
      // Real control: drop the session so further guesses need the password again.
      setTimeout(() => { supabase.auth.signOut({ scope: 'local' }).catch(() => {}); }, 2500);
      return;
    }
    const next = { attempts, lockedUntil: 0 };
    writeLockout(key, next);
    setLock(next);
    setErr(`Incorrect code. ${MAX_ATTEMPTS - attempts} attempt${MAX_ATTEMPTS - attempts === 1 ? '' : 's'} left.`);
  }, [key]);

  async function verify(e) {
    e?.preventDefault();
    if (busy) return;
    const fresh = readLockout(key);
    if (fresh.lockedUntil > Date.now()) {
      setLock(fresh);
      return;
    }
    const clean = code.replace(/\s/g, '');
    if (!/^\d{6}$/.test(clean)) {
      setErr('Enter the 6-digit code from your authenticator app.');
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      const { data: challenge, error: cErr } = await supabase.auth.mfa.challenge({ factorId: factor.id });
      if (cErr) {
        // Challenge creation failing is not a wrong guess: do not count it.
        setErr(/rate|too many/i.test(cErr.message || '')
          ? 'Too many verification attempts from this network. Wait a few minutes and try again.'
          : `Could not start verification: ${cErr.message}`);
        return;
      }
      const { error: vErr } = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: challenge.id, code: clean });
      if (vErr) {
        const msg = String(vErr.message || '');
        if (/expired/i.test(msg)) {
          setErr('That challenge expired. Enter the current code and try again.');
        } else if (/rate|too many/i.test(msg)) {
          setErr('Too many verification attempts. Wait a few minutes and try again.');
        } else {
          await recordFailure();
        }
        setCode('');
        return;
      }
      writeLockout(key, { attempts: 0, lockedUntil: 0 });
      await onSuccess?.();
    } catch (error) {
      if (mounted.current) setErr(error?.message || 'Verification failed. Check your connection and try again.');
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-base text-cream grid place-items-center px-5">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.7, 0, 0.2, 1] }}
        className="w-full max-w-md"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="h-11 w-11 rounded-full bg-ember/15 text-ember grid place-items-center">
            {locked ? <Lock size={20} strokeWidth={1.6} aria-hidden /> : <ShieldCheck size={20} strokeWidth={1.6} aria-hidden />}
          </div>
          <div>
            <div className="eyebrow text-ember">Two-factor required</div>
            <h1 className="serif text-2xl mt-1">{locked ? 'Verification locked' : 'Enter your authenticator code'}</h1>
          </div>
        </div>

        {locked ? (
          <div role="alert" className="rounded-2xl border border-ember/30 bg-ember/10 p-5 text-sm text-cream/85">
            Too many incorrect codes. Try again in <span className="font-mono font-semibold">{remainingLabel}</span>.
            {err && <div className="mt-2 text-xs text-cream/70">{err}</div>}
          </div>
        ) : (
          <>
            <p className="text-cream/60 text-sm leading-relaxed mb-8">
              Open your authenticator app and enter the 6-digit code shown for Anthariksha Admin.
            </p>
            <form onSubmit={verify} noValidate>
              <label htmlFor="mfa-code" className="sr-only">6-digit authenticator code</label>
              <div className="flex items-center gap-3">
                <KeyRound size={16} className="text-ember flex-shrink-0" aria-hidden />
                <input
                  id="mfa-code"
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
                  aria-describedby="mfa-help"
                  className="flex-1 bg-transparent border-b border-cream/20 focus:border-ember outline-none py-2 text-3xl tracking-[0.4em] text-cream font-mono text-center"
                />
              </div>

              <div id="mfa-help" className="mt-4 flex items-center justify-between text-[11px] text-cream/45">
                <span>{attemptsLeft < MAX_ATTEMPTS ? `${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} left` : 'Codes refresh every 30 s'}</span>
                <span className="font-mono">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-ember mr-1.5 animate-pulse" aria-hidden />
                  {secondsLeft}s
                </span>
              </div>

              {err && <div role="alert" className="mt-6 text-sm text-ember">{err}</div>}

              <div className="mt-8 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={busy || code.length !== 6}
                  className="flex-1 px-6 py-3 rounded-full bg-cream text-ink font-medium disabled:opacity-40 hover:bg-ember hover:text-cream transition-colors"
                >
                  {busy ? 'Verifying…' : 'Continue'}
                </button>
                {onCancel && (
                  <button type="button" onClick={onCancel} className="text-sm text-cream/55 hover:text-cream transition-colors px-4">
                    Sign out
                  </button>
                )}
              </div>
            </form>
          </>
        )}

        {locked && onCancel && (
          <button type="button" onClick={onCancel} className="mt-6 text-sm text-cream/55 hover:text-cream">Sign out</button>
        )}

        {onUseRecoveryCode && <RecoveryCodePanel onSubmit={onUseRecoveryCode} />}

        <p className="mt-10 text-xs text-cream/40">
          {MAX_ATTEMPTS} incorrect codes sign you out and lock verification for 10 minutes. Sessions also end after 30
          minutes of inactivity.
        </p>
      </motion.div>
    </div>
  );
}

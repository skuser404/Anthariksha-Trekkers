import { useEffect, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { ToastHost } from '../editors/_shared.jsx';
import { useAdminControl } from '../adminSessionContext.jsx';
import { getMyRecoveryCodeStatus } from '../../lib/adminIam.js';
import { RecoveryCodes } from './MfaPanel.jsx';

/**
 * Mandatory first-sign-in step (onboarding step 3 of 3): an administrator with
 * no unused recovery codes must generate a set, see it once and confirm it was
 * stored before the Control Room opens. Generation itself is enforced server-side
 * (active admin + AAL2 + registered admin session + step-up), so this screen
 * grants nothing; it only makes sure nobody skips saving the codes.
 *
 * If the status cannot be read (older database), the dashboard opens and the
 * codes stay available under Identity & Access → MFA.
 */
export default function RecoveryCodesGate({ children }) {
  const { signOut, user } = useAdminControl();
  const [state, setState] = useState('checking'); // checking | required | clear

  useEffect(() => {
    let cancelled = false;
    // Never wait forever: if the status call hangs, open the dashboard (every
    // admin query is still checked by the database) and keep the codes under MFA.
    Promise.race([
      getMyRecoveryCodeStatus(),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))
    ])
      .then((s) => { if (!cancelled) setState(s && Number(s.remaining) === 0 ? 'required' : 'clear'); })
      .catch(() => { if (!cancelled) setState('clear'); });
    return () => { cancelled = true; };
  }, []);

  if (state === 'clear') return children;

  if (state === 'checking') {
    return (
      <div className="min-h-screen grid place-items-center bg-base text-cream" role="status">
        <span className="inline-flex items-center gap-2 text-sm text-cream/70"><Loader2 size={16} className="animate-spin" aria-hidden /> Preparing your Control Room…</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-base text-cream grid place-items-center px-5 py-10">
      <ToastHost />
      <div className="w-full max-w-xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-full bg-ember/15 text-ember grid place-items-center">
            <ShieldCheck size={20} strokeWidth={1.6} aria-hidden />
          </div>
          <div>
            <div className="eyebrow text-ember">Administrator setup · final step</div>
            <h1 className="serif text-3xl mt-1">Save your recovery codes</h1>
          </div>
        </div>
        <p className="text-sm text-cream/65 leading-relaxed">
          Signed in as <span className="text-cream break-all">{user?.email}</span>. If you lose your authenticator, one of these
          one-time codes lets you back in (you will then set up a new authenticator). You will be asked for a current
          authenticator code before they are created.
        </p>
        <RecoveryCodes remaining={0} mandatory onSaved={() => setState('clear')} />
        <button type="button" onClick={() => signOut()} className="text-sm text-cream/55 hover:text-cream">Sign out</button>
      </div>
    </div>
  );
}

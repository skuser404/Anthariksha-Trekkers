import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MailMinus, CheckCircle2, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { PageHero, Container, ButtonLink } from '../../../design/primitives.jsx';
import { FormField, FormInput, FormSelect } from '../../../design/forms.jsx';
import { submitUnsubscribeByEmail } from '../../../lib/privacy.js';
import { sanitizeUserErrorMessage } from '../../../lib/resilience.js';
import { useSession } from '../../../lib/auth.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

export default function UnsubscribePage() {
  usePageTitle('Unsubscribe');
  const { user } = useSession();
  const [email, setEmail] = useState(user?.email || '');
  const [emailTouched, setEmailTouched] = useState(false);

  useEffect(() => {
    if (!emailTouched && !email && user?.email) {
      setEmail(user.email);
    }
  }, [user?.email, emailTouched, email]);
  const [reason, setReason] = useState('no_longer_interested');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [note, setNote] = useState(null);
  const [error, setError] = useState(null);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    setNote(null);
    setBusy(true);
    try {
      const res = await submitUnsubscribeByEmail(email, reason);
      if (res.migrationPending) {
        setDone(true);
        setNote(
          'Suppression endpoint requires the Stage 4 compliance database migration before server persistence is live. Reach us directly on +91 91878 76375 if you still receive departure emails.'
        );
      } else {
        setDone(true);
      }
    } catch (err) {
      setError(sanitizeUserErrorMessage(err, 'Could not record unsubscribe request.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHero
        eyebrow="Email Preferences"
        title="Unsubscribe from marketing"
        intro="Opt out of promotional trek newsletters and seasonal offer emails. Essential transactional messages for active bookings continue when needed."
        image="/images/web/hero-sunrise-1600.webp"
      />
      <section className="bg-mist-50 py-10 sm:py-14 min-h-[45vh]">
        <Container className="max-w-xl">
          <div className="surface-card p-6 sm:p-8">
            {done ? (
              <div role="status" className="space-y-4">
                <div className="flex items-start gap-3 rounded-xl bg-mountain-100 p-4 text-[14px] text-forest-900">
                  <CheckCircle2 size={20} className="shrink-0 text-mountain-600 mt-0.5" aria-hidden />
                  <div>
                    <p className="font-bold">Marketing opt-out recorded for {email.trim().toLowerCase()}</p>
                    <p className="mt-1 text-[13.5px] leading-relaxed">
                      {note || 'Your email has been added to our marketing suppression list and promotional channels have been turned off.'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <ButtonLink to="/" variant="dark">Back to home</ButtonLink>
                  {user && <ButtonLink to="/account/privacy" variant="secondary">Manage Privacy Settings</ButtonLink>}
                </div>
              </div>
            ) : (
              <form onSubmit={onSubmit} noValidate className="space-y-4">
                <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.14em] text-mountain-600">
                  <MailMinus size={14} aria-hidden /> Suppression Request
                </div>
                <FormField id="unsub-email" label="Email address" required>
                  <FormInput
                    id="unsub-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => {
                      setEmailTouched(true);
                      setEmail(e.target.value);
                    }}
                  />
                </FormField>
                <FormField id="unsub-reason" label="Optional reason">
                  <FormSelect id="unsub-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
                    <option value="no_longer_interested">No longer looking for trek updates</option>
                    <option value="too_frequent">Too many emails</option>
                    <option value="did_not_subscribe">I do not recall subscribing</option>
                    <option value="other">Other preference</option>
                  </FormSelect>
                </FormField>

                {error && (
                  <p role="alert" className="flex items-start gap-2 rounded-xl bg-error-50 px-3.5 py-2.5 text-[13px] font-semibold text-error">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden /> {error}
                  </p>
                )}

                <button type="submit" disabled={busy} className="btn btn-primary w-full">
                  {busy && <Loader2 size={15} className="animate-spin" aria-hidden />}
                  Unsubscribe This Email
                </button>

                <p className="text-[12.5px] leading-relaxed text-muted flex items-start gap-2 pt-1">
                  <ShieldCheck size={14} className="shrink-0 mt-0.5 text-mountain-600" aria-hidden />
                  <span>
                    A minimal suppression record is retained strictly so we never re-subscribe this address by mistake.{' '}
                    <Link to="/privacy-policy" className="text-sky-700 font-semibold hover:underline">Privacy Policy</Link>
                  </span>
                </p>
              </form>
            )}
          </div>
        </Container>
      </section>
    </>
  );
}

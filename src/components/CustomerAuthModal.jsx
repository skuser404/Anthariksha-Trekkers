/**
 * Booking sign-in modal. BookingModal opens it (via openCustomerAuthModal) when a
 * signed-out customer clicks Book / Enquire, after saving the selected trek with
 * savePendingBookingTrek().
 *
 * The form itself is the shared CustomerAuthPanel (the same one /login uses).
 * Resuming the enquiry is left to BookingModal: as soon as a real session exists it
 * reads the saved trek and opens the enquiry form ("Signed in successfully as …").
 * That works the same after e-mail sign-in, after registration with an immediate
 * session, and after Google (the customer returns to /login?next=<this page>, which
 * finishes sign-in and brings them back here). No enquiry is created by this modal.
 */
import { useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import Modal from '../design/Modal.jsx';
import CustomerAuthPanel from './auth/CustomerAuthPanel.jsx';
import { savePendingBookingTrek, clearPendingBookingTrek } from '../lib/bookingService.js';
import { safeInternalPath } from '../lib/safeRedirect.js';

const EVENT_AUTH = 'anth:open-customer-auth';

export function openCustomerAuthModal(options = {}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(EVENT_AUTH, { detail: options }));
}

export default function CustomerAuthModal() {
  const [open, setOpen] = useState(false);
  const [pendingTrek, setPendingTrek] = useState(null);
  const [intent, setIntent] = useState('booking');
  const [returnPath, setReturnPath] = useState('/');
  const [mode, setMode] = useState('signin');

  useEffect(() => {
    function onOpen(e) {
      const detail = e.detail || {};
      const trek = detail.trek || null;
      if (trek) savePendingBookingTrek(trek);
      setPendingTrek(trek);
      setIntent(detail.intent === 'review' ? 'review' : trek ? 'booking' : 'account');
      setReturnPath(safeInternalPath(`${window.location.pathname}${window.location.search}`, '/'));
      setMode('signin');
      setOpen(true);
    }
    window.addEventListener(EVENT_AUTH, onOpen);
    return () => window.removeEventListener(EVENT_AUTH, onOpen);
  }, []);

  // Dismissed by the customer: forget the half-started enquiry.
  function dismiss() {
    clearPendingBookingTrek();
    setOpen(false);
  }

  // Signed in: keep the saved trek so BookingModal can resume the enquiry.
  function handleAuthenticated() {
    setOpen(false);
  }

  const title = mode === 'signup'
    ? 'Create your account to continue'
    : mode === 'forgot'
      ? 'Reset your password'
      : intent === 'review'
        ? 'Sign in to submit your review'
        : 'Sign in to continue your enquiry';

  return (
    <AnimatePresence>
      {open && (
        <Modal onClose={dismiss} labelledBy="cam-title" describedBy="cam-desc" size="md" preset="sheet" closeLabel="Close sign-in">
          <div className="glass-surface bg-white/95 text-charcoal">
            <header className="px-5 sm:px-7 pt-7 sm:pt-6 pb-4 border-b border-line pr-16">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600">
                Anthariksha Trekkers · {mode === 'signup' ? 'Create Account' : mode === 'forgot' ? 'Reset Password' : 'Sign In'}
              </div>
              <h2 id="cam-title" className="text-[20px] font-extrabold text-forest-900 mt-1">{title}</h2>
              {pendingTrek && (
                <p className="text-[13px] text-muted mt-1">
                  Selected trek: <strong className="text-forest-900">{pendingTrek.name || pendingTrek.title}</strong>
                </p>
              )}
            </header>

            <div className="p-5 sm:px-7 sm:py-6 space-y-5">
              <p id="cam-desc" className="glass-card rounded-card border border-mountain-600/25 bg-surface-green/60 px-4 py-3 text-[12.5px] text-forest-900 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-mountain-700 shrink-0 mt-0.5" aria-hidden />
                <span>
                  {intent === 'review' ? (
                    <>Sign in or create an account so your verified review and certificate name stay protected inside your customer profile.</>
                  ) : (
                    <>
                      Sign in once so your enquiry, Booking ID, payments and invoices stay together in <strong>My Bookings</strong>.
                      Your selected trek is kept while you sign in.
                    </>
                  )}
                </span>
              </p>
              <CustomerAuthPanel
                context="modal"
                intent={intent}
                returnPath={returnPath}
                onModeChange={setMode}
                onAuthenticated={handleAuthenticated}
                continueLabel={intent === 'review' ? 'Sign in & continue to review' : 'Sign in & continue'}
              />
            </div>
          </div>
        </Modal>
      )}
    </AnimatePresence>
  );
}

import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Award,
  Bus,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  Home as HomeIcon,
  Info,
  Loader2,
  Lock,
  MessageSquare,
  Mountain,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  Utensils,
  X
} from 'lucide-react';
import BrandLogo from '../design_team/header/BrandLogo.jsx';
import CustomerAuthPanel from '../../components/auth/CustomerAuthPanel.jsx';
import { Container } from '../../design/primitives.jsx';
import { usePageTitle } from '../../app/usePageTitle.js';
import { useSession, displayName } from '../../lib/auth.js';
import { useCatalog, findExperience } from '../../lib/catalog.js';
import { fetchCustomerProfile } from '../../lib/customer.js';
import {
  RATING_CATEGORIES,
  REVIEW_CONSENT_VERSION,
  isValidEmailFormat,
  normalizeCertificateName,
  normalizeStarOrNull,
  validateDetailedReviewPayload
} from '../../lib/reviewCompliance.js';
import {
  fetchMyReviewEligibility,
  fetchPublicTrekLeaders,
  resolveReviewQrToken,
  submitDetailedReview,
  uploadReviewPhoto
} from '../../lib/reviews.js';

const CATEGORY_ICONS = {
  overall: Mountain,
  bus: Bus,
  homestay: HomeIcon,
  jeep: Truck,
  trek_leader: Compass,
  food: Utensils
};

const STAR_LABELS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

function NavyStarSelector({ value, onChange, allowNA = false, naActive = false, onSelectNA, disabled = false, label }) {
  const groupId = useId();
  const [hover, setHover] = useState(0);
  const activeStars = hover || (naActive ? 0 : Number(value) || 0);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div
        role="radiogroup"
        aria-label={label}
        className="inline-flex items-center gap-1 rounded-xl border border-[#D4A843]/30 bg-[#08152B] px-3 py-2"
        onMouseLeave={() => setHover(0)}
      >
        {[1, 2, 3, 4, 5].map((n) => {
          const checked = !naActive && Number(value) === n;
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={`${n} star${n === 1 ? '' : 's'} — ${STAR_LABELS[n - 1]}`}
              disabled={disabled}
              onMouseEnter={() => !disabled && setHover(n)}
              onClick={() => onChange(n)}
              className="rounded-lg p-1 transition-transform hover:scale-110 outline-none focus-visible:ring-2 focus-visible:ring-[#F0C75E] disabled:opacity-50"
            >
              <Star
                size={24}
                className={activeStars >= n ? 'text-[#F0C75E]' : 'text-white/25'}
                fill="currentColor"
                strokeWidth={0}
                aria-hidden
              />
            </button>
          );
        })}
        <span id={`${groupId}-txt`} className="ml-2 min-w-[5.25rem] text-xs font-semibold text-[#F6E6B8]" aria-live="polite">
          {naActive ? 'Not Applicable' : activeStars ? `${activeStars}/5 · ${STAR_LABELS[activeStars - 1]}` : 'Select rating'}
        </span>
      </div>

      {allowNA && (
        <button
          type="button"
          aria-pressed={naActive}
          disabled={disabled}
          onClick={() => onSelectNA?.()}
          className={`rounded-full border px-3.5 py-2 text-xs font-semibold transition outline-none focus-visible:ring-2 focus-visible:ring-[#F0C75E] ${
            naActive
              ? 'border-[#F0C75E] bg-[#F0C75E]/20 text-[#F6E6B8]'
              : 'border-white/20 bg-white/5 text-white/75 hover:border-white/40 hover:text-white'
          }`}
        >
          Not Applicable
        </button>
      )}
    </div>
  );
}

function SubratingGrid({ items, values, onChange, disabled }) {
  if (!items?.length) return null;
  return (
    <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
      {items.map((sub) => {
        const cur = Number(values?.[sub.key]) || 0;
        return (
          <div key={sub.key} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
            <span className="text-xs text-white/85">{sub.label}</span>
            <div className="flex items-center gap-0.5" role="group" aria-label={sub.label}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange({ ...values, [sub.key]: cur === n ? null : n })}
                  aria-label={`${sub.label}: ${n} star${n === 1 ? '' : 's'}`}
                  aria-pressed={cur === n}
                  className="p-0.5 rounded outline-none focus-visible:ring-2 focus-visible:ring-[#F0C75E]"
                >
                  <Star size={14} className={cur >= n ? 'text-[#F0C75E]' : 'text-white/20'} fill="currentColor" strokeWidth={0} aria-hidden />
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function ReviewPage() {
  usePageTitle('Share Your Trek Experience — Traveller Review', {
    description: 'Verified traveller feedback, service ratings, trek leader review and certificate delivery request for Anthariksha Trekkers.'
  });

  const [params] = useSearchParams();
  const { user, ready } = useSession();
  const { experiences } = useCatalog();

  const [qrTokenParam] = useState(() => params.get('leader') || params.get('qr') || '');
  const bookingParam = params.get('booking') || '';
  const trekParam = params.get('trek') || '';
  const campaignParam = params.get('campaign') || '';

  // Scrub one-time/sensitive QR tokens from the address bar so they never leak via browser history or Referer headers
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const u = new URL(window.location.href);
    if (u.searchParams.has('leader') || u.searchParams.has('qr')) {
      u.searchParams.delete('leader');
      u.searchParams.delete('qr');
      window.history.replaceState({}, document.title, `${u.pathname}${u.search}${u.hash}`);
    }
  }, []);

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [profile, setProfile] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [leaders, setLeaders] = useState([]);
  const [qrContext, setQrContext] = useState({ valid: false, locked: false });

  // Form state
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [selectedLeaderId, setSelectedLeaderId] = useState('');
  const [overallRating, setOverallRating] = useState(0);
  const [overallBody, setOverallBody] = useState('');

  const [serviceState, setServiceState] = useState({
    bus: { used: true, rating: 0, subratings: {}, feedback: '' },
    homestay: { used: true, rating: 0, subratings: {}, feedback: '' },
    jeep: { used: true, rating: 0, subratings: {}, feedback: '' },
    trek_leader: { used: true, rating: 0, subratings: {}, feedback: '' },
    food: { used: true, rating: 0, subratings: {}, feedback: '' }
  });

  const [generalSuggestion, setGeneralSuggestion] = useState('');
  const [publicNameConsent, setPublicNameConsent] = useState(false); // Unchecked by default
  const [photoPermission, setPhotoPermission] = useState(false); // Separate unchecked permission
  const [photoFiles, setPhotoFiles] = useState([]);
  const [certificateName, setCertificateName] = useState('');
  const [certificateEmail, setCertificateEmail] = useState('');
  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `rev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [submittedResult, setSubmittedResult] = useState(null);

  const loadContext = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [leaderRows, qrRes] = await Promise.all([
        fetchPublicTrekLeaders(),
        qrTokenParam ? resolveReviewQrToken(qrTokenParam) : Promise.resolve({ valid: false })
      ]);
      setLeaders(leaderRows);
      setQrContext(qrRes || { valid: false });
      if (qrRes?.valid && qrRes.leader_id) {
        setSelectedLeaderId(qrRes.leader_id);
      }

      if (user?.id) {
        const [elig, prof] = await Promise.all([
          fetchMyReviewEligibility(),
          fetchCustomerProfile(user.id).catch(() => null)
        ]);
        const list = Array.isArray(elig) ? elig : [];
        setBookings(list);
        setProfile(prof);
        setCertificateEmail((prev) => prev || prof?.email || user.email || '');
        setCertificateName((prev) => prev || prof?.full_name || '');

        // Auto-select matching eligible booking if not already chosen
        const unreviewed = list.filter((b) => !b.review_id);
        const preferred =
          unreviewed.find((b) => b.booking_id === bookingParam) ||
          unreviewed.find((b) => b.trek_id === trekParam) ||
          unreviewed[0] ||
          list[0];
        if (preferred) {
          setSelectedBookingId(preferred.booking_id);
          if (!qrRes?.locked && preferred.assigned_leader_id) {
            setSelectedLeaderId((cur) => cur || preferred.assigned_leader_id);
          }
          if (!preferred.homestay_id && !preferred.homestay_name) {
            setServiceState((s) => ({ ...s, homestay: { ...s.homestay, used: false, rating: null } }));
          }
        }
      }
    } catch (e) {
      setLoadError(e?.message || 'Could not load your booking verification details.');
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.email, qrTokenParam, bookingParam, trekParam]);

  useEffect(() => {
    if (ready) loadContext();
  }, [ready, loadContext]);

  const activeBooking = useMemo(
    () => bookings.find((b) => b.booking_id === selectedBookingId) || null,
    [bookings, selectedBookingId]
  );

  const cooldownUntil = bookings.find((b) => b.cooldown_until)?.cooldown_until || null;
  const activeLeader = useMemo(() => {
    if (qrContext?.valid && qrContext.leader_id) {
      return { id: qrContext.leader_id, display_name: qrContext.leader_name, locked: true };
    }
    const found = leaders.find((l) => l.id === selectedLeaderId);
    return found ? { ...found, locked: false } : null;
  }, [qrContext, leaders, selectedLeaderId]);

  const hasVerifiedHomestay = Boolean(activeBooking?.homestay_id || activeBooking?.homestay_name);
  const progressPct = submittedResult ? 100 : step === 1 ? 33 : step === 2 ? 67 : 100;

  function setCat(key, patch) {
    setServiceState((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  }

  function handleBookingSelect(id) {
    setSelectedBookingId(id);
    const chosen = bookings.find((b) => b.booking_id === id);
    if (chosen && !qrContext?.locked && chosen.assigned_leader_id) {
      setSelectedLeaderId(chosen.assigned_leader_id);
    }
    const hasStay = Boolean(chosen?.homestay_id || chosen?.homestay_name);
    setServiceState((prev) => ({
      ...prev,
      homestay: hasStay ? prev.homestay : { used: false, rating: null, subratings: {}, feedback: '' }
    }));
  }

  function handlePhotoPick(ev) {
    const picked = Array.from(ev.target.files || []).slice(0, 4 - photoFiles.length);
    if (!picked.length) return;
    setPhotoFiles((prev) => [...prev, ...picked].slice(0, 4));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting || submittedResult) return;
    setSubmitError(null);

    const payload = {
      booking_id: selectedBookingId,
      rating: overallRating,
      body: overallBody,
      permission_granted: true,
      public_name_consent: publicNameConsent,
      consent_version: REVIEW_CONSENT_VERSION,
      display_name: profile?.full_name || displayName(user),
      idempotency_key: idempotencyKey,
      qr_token: qrContext?.valid ? qrTokenParam : null,
      campaign_slug: qrContext?.campaign_slug || campaignParam || null,
      trek_leader_id: activeLeader?.id || null,
      bus_used: serviceState.bus.used,
      bus_rating: serviceState.bus.used ? normalizeStarOrNull(serviceState.bus.rating) : null,
      bus_subratings: serviceState.bus.used ? serviceState.bus.subratings : {},
      bus_feedback: serviceState.bus.used ? serviceState.bus.feedback : '',
      homestay_used: hasVerifiedHomestay ? serviceState.homestay.used : false,
      homestay_rating: hasVerifiedHomestay && serviceState.homestay.used ? normalizeStarOrNull(serviceState.homestay.rating) : null,
      homestay_subratings: hasVerifiedHomestay && serviceState.homestay.used ? serviceState.homestay.subratings : {},
      homestay_feedback: hasVerifiedHomestay && serviceState.homestay.used ? serviceState.homestay.feedback : '',
      jeep_used: serviceState.jeep.used,
      jeep_rating: serviceState.jeep.used ? normalizeStarOrNull(serviceState.jeep.rating) : null,
      jeep_subratings: serviceState.jeep.used ? serviceState.jeep.subratings : {},
      jeep_feedback: serviceState.jeep.used ? serviceState.jeep.feedback : '',
      trek_leader_rating: serviceState.trek_leader.used ? normalizeStarOrNull(serviceState.trek_leader.rating) : null,
      trek_leader_subratings: serviceState.trek_leader.used ? serviceState.trek_leader.subratings : {},
      trek_leader_feedback: serviceState.trek_leader.used ? serviceState.trek_leader.feedback : '',
      food_used: serviceState.food.used,
      food_rating: serviceState.food.used ? normalizeStarOrNull(serviceState.food.rating) : null,
      food_subratings: serviceState.food.used ? serviceState.food.subratings : {},
      food_feedback: serviceState.food.used ? serviceState.food.feedback : '',
      general_suggestion: generalSuggestion,
      certificate_full_name: normalizeCertificateName(certificateName) || null,
      certificate_email: certificateEmail.trim() || null,
      photo_paths: [],
      photo_permission_granted: photoFiles.length > 0 && photoPermission
    };

    const validationProblem = validateDetailedReviewPayload(payload);
    if (validationProblem) {
      setSubmitError(validationProblem);
      return;
    }

    setSubmitting(true);
    try {
      const uploadedPaths = [];
      for (const file of photoFiles) {
        const p = await uploadReviewPhoto({ userId: user.id, file });
        uploadedPaths.push(p);
      }
      payload.photo_paths = uploadedPaths;

      const res = await submitDetailedReview(payload);
      setSubmittedResult(res);
    } catch (err) {
      setSubmitError(err?.message || 'Submission failed. Please retry safely — your request uses an idempotency key to prevent duplicates.');
    } finally {
      setSubmitting(false);
    }
  }

  const trekDetails = activeBooking ? findExperience(experiences, activeBooking.trek_id) : null;

  return (
    <div className="min-h-screen bg-[#071326] pt-header pb-20 text-[#F5EFE0]">
      <Container className="max-w-4xl py-8 sm:py-12">
        {/* Brand Header */}
        <header className="rounded-3xl border border-[#D4A843]/35 bg-gradient-to-br from-[#0B1D39] via-[#08152B] to-[#050E1E] p-6 sm:p-8 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <BrandLogo tone="light" />
              <span className="hidden sm:inline-block h-8 w-px bg-[#D4A843]/30" aria-hidden />
              <p className="serif italic text-sm sm:text-base text-[#F0C75E]">
                Born to Trek, Built to Explore
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4A843]/40 bg-[#D4A843]/15 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#F6E6B8]">
              <ShieldCheck size={13} aria-hidden /> Booking-Verified Review
            </span>
          </div>

          <h1 className="serif mt-5 text-3xl sm:text-4xl font-medium tracking-tight text-white">
            Share Your Trek Experience
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-white/75 leading-relaxed">
            Your feedback improves trail safety, transport quality, homestays, food and trek leadership. Reviews enter moderation first and go public only after admin approval and your explicit display consent.
          </p>

          {/* Progress Indicator */}
          <div className="mt-6" aria-label="Review submission progress">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.14em] text-[#F0C75E]">
              <span>{submittedResult ? 'Submitted' : `Step ${step} of 3`}</span>
              <span>{progressPct}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D4A843] to-[#F4D57A] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            {!submittedResult && (
              <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                {[
                  [1, '1. Booking & Leader'],
                  [2, '2. Service Ratings'],
                  [3, '3. Consent & Certificate']
                ].map(([num, label]) => (
                  <button
                    key={num}
                    type="button"
                    disabled={!user || !activeBooking || activeBooking.review_id}
                    onClick={() => setStep(num)}
                    className={`rounded-lg px-2 py-1.5 text-left font-semibold transition ${
                      step === num
                        ? 'bg-[#D4A843]/25 text-[#F6E6B8] border border-[#D4A843]/50'
                        : 'text-white/60 hover:text-white/90'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </header>

        {/* QR Context Notice */}
        {qrTokenParam && (
          <div
            role="status"
            className={`mt-5 flex items-start gap-3 rounded-2xl border p-4 text-sm ${
              qrContext?.valid
                ? 'border-[#D4A843]/40 bg-[#0D2140] text-[#F6E6B8]'
                : 'border-red-400/35 bg-red-500/10 text-red-200'
            }`}
          >
            {qrContext?.valid ? <Lock size={17} className="mt-0.5 shrink-0 text-[#F0C75E]" aria-hidden /> : <AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden />}
            <div>
              {qrContext?.valid ? (
                <>
                  <strong>Verified QR Session:</strong>{' '}
                  {qrContext.locked
                    ? `Trek Leader "${qrContext.leader_name}" is linked and locked to this ID-card QR.`
                    : `Campaign "${qrContext.campaign_slug || 'General'}" pre-selected.`}
                </>
              ) : (
                'This QR link is invalid or has been revoked. You can still submit a normal verified review if you hold a completed booking.'
              )}
            </div>
          </div>
        )}

        {/* Content Body */}
        {!ready || loading ? (
          <div className="mt-8 flex items-center justify-center gap-2 rounded-3xl border border-white/10 bg-[#0B1D39]/80 p-12 text-white/80" role="status">
            <Loader2 size={18} className="animate-spin text-[#F0C75E]" aria-hidden /> Checking your verified trek account…
          </div>
        ) : loadError ? (
          <div role="alert" className="mt-8 rounded-3xl border border-red-400/35 bg-red-500/10 p-6 text-sm text-red-100 flex flex-wrap items-center justify-between gap-3">
            <span>{loadError}</span>
            <button type="button" onClick={loadContext} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-xs font-bold hover:bg-white/20">
              <RefreshCw size={14} aria-hidden /> Retry
            </button>
          </div>
        ) : !user ? (
          <section className="mt-8 rounded-3xl border border-[#D4A843]/30 bg-white text-charcoal p-6 sm:p-8 shadow-xl">
            <div className="mb-4">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-mountain-600">Step 1 · Verify Account</p>
              <h2 className="serif text-2xl font-medium text-forest-900 mt-1">Sign in to load your completed booking</h2>
              <p className="text-sm text-muted mt-1">
                In line with verified-review standards, only travellers with a confirmed completed booking on Anthariksha Trekkers may submit a review.
              </p>
            </div>
            <CustomerAuthPanel context="page" returnPath="/review" onAuthenticated={loadContext} />
          </section>
        ) : submittedResult ? (
          <section className="mt-8 rounded-3xl border border-emerald-400/35 bg-[#0B1D39] p-8 text-center shadow-2xl" role="status">
            <CheckCircle2 size={42} className="mx-auto text-[#F0C75E]" aria-hidden />
            <h2 className="serif mt-4 text-3xl font-medium text-white">Thank you for sharing your journey</h2>
            <p className="mt-2 mx-auto max-w-lg text-sm text-white/80 leading-relaxed">
              Your feedback is now in our moderation queue (<strong>status: pending</strong>). If approved and consented, it will appear in our public reviews section automatically. A 24-hour account cooldown is active for new submissions.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to="/my-bookings" className="rounded-full bg-[#D4A843] px-6 py-2.5 text-sm font-bold text-[#071326] hover:bg-[#F0C75E] transition">
                View in My Bookings
              </Link>
              <Link to="/" className="rounded-full border border-white/25 px-6 py-2.5 text-sm font-semibold text-white hover:bg-white/10 transition">
                Back to Homepage
              </Link>
            </div>
          </section>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
            {/* 24-Hour Cooldown Banner */}
            {cooldownUntil && (
              <div role="status" className="flex items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/15 p-4 text-sm text-amber-100">
                <Clock size={18} className="mt-0.5 shrink-0 text-[#F0C75E]" aria-hidden />
                <div>
                  <strong>24-hour account cooldown active:</strong> This account has already submitted a review within the last 24 hours.
                  You can submit another review after{' '}
                  <strong>{new Date(cooldownUntil).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</strong>.
                  <div className="mt-1 text-xs text-amber-100/80">
                    Note: Rejected reviews retain this cooldown unless an administrator explicitly deletes the review entry.
                  </div>
                </div>
              </div>
            )}

            {/* Zero Eligible Completed Bookings */}
            {bookings.length === 0 ? (
              <div className="rounded-3xl border border-white/15 bg-[#0B1D39] p-8 text-center">
                <Info size={28} className="mx-auto text-[#F0C75E]" aria-hidden />
                <h2 className="serif mt-3 text-2xl text-white">No completed verified bookings found yet</h2>
                <p className="mt-2 mx-auto max-w-md text-sm text-white/75">
                  Reviews open automatically once your confirmed booking&apos;s trek date has passed. Check your bookings or explore upcoming treks below.
                </p>
                <div className="mt-5 flex justify-center gap-3">
                  <Link to="/my-bookings" className="rounded-full bg-[#D4A843] px-5 py-2 text-xs font-bold text-[#071326]">Go to My Bookings</Link>
                  <Link to="/experiences" className="rounded-full border border-white/20 px-5 py-2 text-xs font-semibold text-white">Browse Treks</Link>
                </div>
              </div>
            ) : (
              <>
                {/* STEP 1: Booking Verification, Trek Selection & Trek Leader */}
                <section aria-labelledby="step1-heading" className={`rounded-3xl border border-[#D4A843]/30 bg-[#0B1D39]/90 p-6 sm:p-8 ${step !== 1 ? 'hidden md:block' : ''}`}>
                  <h2 id="step1-heading" className="serif text-2xl text-white">1. Traveller Verification &amp; Trek Context</h2>

                  <div className="mt-4 grid gap-4 sm:grid-cols-3 rounded-2xl border border-white/10 bg-[#08152B] p-4 text-xs">
                    <div>
                      <div className="text-white/55 uppercase tracking-wider">Verified Account</div>
                      <div className="mt-1 font-semibold text-white">{profile?.full_name || displayName(user)}</div>
                    </div>
                    <div>
                      <div className="text-white/55 uppercase tracking-wider">Registered Contact</div>
                      <div className="mt-1 font-semibold text-white">{profile?.phone || user.email || 'Authenticated account'}</div>
                    </div>
                    <div>
                      <div className="text-white/55 uppercase tracking-wider">Booking Ref</div>
                      <div className="mt-1 font-mono font-semibold text-[#F0C75E]">{activeBooking?.booking_ref || 'Select booking below'}</div>
                    </div>
                  </div>

                  <div className="mt-5 grid gap-5 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#F0C75E]">
                        Completed Trek Booking *
                      </span>
                      <select
                        value={selectedBookingId}
                        onChange={(e) => handleBookingSelect(e.target.value)}
                        className="mt-2 h-11 w-full rounded-xl border border-[#D4A843]/35 bg-[#08152B] px-3.5 text-sm text-white outline-none focus:border-[#F0C75E]"
                      >
                        {bookings.map((b) => (
                          <option key={b.booking_id} value={b.booking_id}>
                            {b.trek_name || b.trek_id} · {b.trek_date} ({b.booking_ref}){b.review_id ? ' — Already reviewed' : ''}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div>
                      <label htmlFor="review-leader-select" className="text-xs font-bold uppercase tracking-[0.12em] text-[#F0C75E] flex items-center gap-1.5">
                        Trek Leader / Guide {qrContext?.locked && <Lock size={12} aria-hidden />}
                      </label>
                      {qrContext?.locked ? (
                        <div
                          id="review-leader-select"
                          aria-readonly="true"
                          className="mt-2 flex h-11 w-full items-center justify-between rounded-xl border border-[#D4A843]/50 bg-[#08152B] px-3.5 text-sm font-semibold text-[#F6E6B8]"
                        >
                          <span>{qrContext.leader_name}</span>
                          <span className="text-[10px] uppercase tracking-wider text-[#F0C75E]">QR Verified · Locked</span>
                        </div>
                      ) : (
                        <select
                          id="review-leader-select"
                          value={selectedLeaderId}
                          onChange={(e) => setSelectedLeaderId(e.target.value)}
                          className="mt-2 h-11 w-full rounded-xl border border-[#D4A843]/35 bg-[#08152B] px-3.5 text-sm text-white outline-none focus:border-[#F0C75E]"
                        >
                          <option value="">Select Trek Leader (optional)</option>
                          {leaders.map((l) => (
                            <option key={l.id} value={l.id}>{l.display_name}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  {activeBooking && (
                    <div className="mt-4 flex flex-wrap gap-3 text-xs text-white/80">
                      <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1">
                        Batch: <strong className="text-white">{activeBooking.batch_label || activeBooking.trek_date}</strong>
                      </span>
                      {trekDetails?.region && (
                        <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1">{trekDetails.region}</span>
                      )}
                      {activeBooking.homestay_name && (
                        <span className="rounded-full border border-[#D4A843]/35 bg-[#D4A843]/10 px-3 py-1 text-[#F6E6B8]">
                          Verified Homestay: {activeBooking.homestay_name}
                        </span>
                      )}
                      {activeBooking.review_id && (
                        <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-amber-200">
                          Already reviewed — manage in My Bookings
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-6 flex justify-end md:hidden">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="rounded-full bg-[#D4A843] px-6 py-2.5 text-xs font-bold text-[#071326]"
                    >
                      Continue to Service Ratings →
                    </button>
                  </div>
                </section>

                {/* STEP 2: 6 Categories + Comments + Photos */}
                <section aria-labelledby="step2-heading" className={`space-y-5 rounded-3xl border border-[#D4A843]/30 bg-[#0B1D39]/90 p-6 sm:p-8 ${step !== 2 ? 'hidden md:block' : ''}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="step2-heading" className="serif text-2xl text-white">2. Experience &amp; Provider Ratings</h2>
                    <span className="text-xs text-white/60">Mark unused services &ldquo;Not Applicable&rdquo;; all comments are optional.</span>
                  </div>

                  {RATING_CATEGORIES.map((cat) => {
                    const Icon = CATEGORY_ICONS[cat.key] || Mountain;
                    const isOverall = cat.key === 'overall';
                    const isHomestay = cat.key === 'homestay';
                    const isLeader = cat.key === 'trek_leader';
                    const catState = isOverall ? { used: true, rating: overallRating, feedback: overallBody } : serviceState[cat.key];
                    const naActive = !isOverall && ((isHomestay && !hasVerifiedHomestay) || !catState.used);

                    return (
                      <div key={cat.key} className="rounded-2xl border border-white/10 bg-[#08152B]/80 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                          <h3 className="flex items-center gap-2 text-base font-semibold text-white">
                            <Icon size={17} className="text-[#F0C75E]" aria-hidden />
                            <span>{cat.label}</span>
                            {cat.required && <span className="text-xs text-[#F0C75E]">* Required</span>}
                          </h3>
                          {isHomestay && (
                            <span className="text-xs text-[#F6E6B8]">
                              {hasVerifiedHomestay ? `Homestay: ${activeBooking.homestay_name}` : 'No verified homestay linked to this booking'}
                            </span>
                          )}
                          {cat.key === 'bus' && activeBooking?.bus_provider && (
                            <span className="text-xs text-white/70">Provider: {activeBooking.bus_provider}</span>
                          )}
                          {cat.key === 'jeep' && activeBooking?.jeep_provider && (
                            <span className="text-xs text-white/70">Provider: {activeBooking.jeep_provider}</span>
                          )}
                          {isLeader && (
                            <span className="text-xs text-[#F6E6B8]">
                              {activeLeader ? `Leader: ${activeLeader.display_name}` : 'Select leader above or mark Not Applicable'}
                            </span>
                          )}
                        </div>

                        {isHomestay && !hasVerifiedHomestay ? (
                          <p className="text-xs text-white/60">Marked Not Applicable automatically (only verified booking homestays can be rated).</p>
                        ) : (
                          <>
                            <NavyStarSelector
                              label={cat.label}
                              value={catState.rating}
                              allowNA={cat.allowNA}
                              naActive={naActive}
                              disabled={Boolean(cooldownUntil) || submitting}
                              onChange={(n) => {
                                if (isOverall) setOverallRating(n);
                                else setCat(cat.key, { used: true, rating: n });
                              }}
                              onSelectNA={() => setCat(cat.key, { used: false, rating: null, subratings: {}, feedback: '' })}
                            />

                            {!naActive && cat.subratings.length > 0 && (
                              <SubratingGrid
                                items={cat.subratings}
                                values={catState.subratings}
                                disabled={Boolean(cooldownUntil) || submitting}
                                onChange={(subratings) => setCat(cat.key, { subratings })}
                              />
                            )}

                            {!naActive && (
                              <div className="mt-4">
                                <label htmlFor={`fb-${cat.key}`} className="block text-xs font-medium text-white/75">
                                  {cat.commentLabel}
                                </label>
                                <textarea
                                  id={`fb-${cat.key}`}
                                  rows={isOverall ? 3 : 2}
                                  maxLength={isOverall ? 1200 : 500}
                                  disabled={Boolean(cooldownUntil) || submitting}
                                  value={isOverall ? overallBody : catState.feedback}
                                  onChange={(e) => (isOverall ? setOverallBody(e.target.value) : setCat(cat.key, { feedback: e.target.value }))}
                                  placeholder="Optional plain-text notes…"
                                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#061022] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 outline-none focus:border-[#F0C75E]"
                                />
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}

                  {/* Optional General Suggestion & Photo Upload */}
                  <div className="rounded-2xl border border-white/10 bg-[#08152B]/80 p-5 space-y-4">
                    <div>
                      <label htmlFor="rev-general-suggestion" className="flex items-center gap-2 text-sm font-semibold text-white">
                        <MessageSquare size={15} className="text-[#F0C75E]" aria-hidden /> Any general suggestion for Anthariksha Trekkers? (optional)
                      </label>
                      <textarea
                        id="rev-general-suggestion"
                        rows={2}
                        maxLength={600}
                        value={generalSuggestion}
                        disabled={Boolean(cooldownUntil) || submitting}
                        onChange={(e) => setGeneralSuggestion(e.target.value)}
                        className="mt-2 w-full rounded-xl border border-white/15 bg-[#061022] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 outline-none focus:border-[#F0C75E]"
                        placeholder="Ideas to improve safety, briefing, pickups or camp logistics…"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="rev-photos" className="flex items-center gap-2 text-sm font-semibold text-white">
                          <Camera size={15} className="text-[#F0C75E]" aria-hidden /> Trek Photographs (optional · up to 4 JPG/PNG/WebP, max 5 MB each)
                        </label>
                      </div>
                      <input
                        id="rev-photos"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        disabled={photoFiles.length >= 4 || Boolean(cooldownUntil) || submitting}
                        onChange={handlePhotoPick}
                        className="mt-2 block w-full text-xs text-white/75 file:mr-3 file:rounded-full file:border-0 file:bg-[#D4A843]/20 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-[#F6E6B8] hover:file:bg-[#D4A843]/30"
                      />
                      {photoFiles.length > 0 && (
                        <ul className="mt-3 flex flex-wrap gap-2">
                          {photoFiles.map((f, idx) => (
                            <li key={`${f.name}-${idx}`} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs">
                              <span className="truncate max-w-[160px]">{f.name}</span>
                              <button
                                type="button"
                                aria-label={`Remove ${f.name}`}
                                onClick={() => setPhotoFiles((prev) => prev.filter((_, i) => i !== idx))}
                                className="text-white/60 hover:text-white"
                              >
                                <X size={13} />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex justify-between md:hidden">
                    <button type="button" onClick={() => setStep(1)} className="rounded-full border border-white/25 px-5 py-2 text-xs font-semibold">← Back</button>
                    <button type="button" onClick={() => setStep(3)} className="rounded-full bg-[#D4A843] px-6 py-2 text-xs font-bold text-[#071326]">Next: Consent &amp; Certificate →</button>
                  </div>
                </section>

                {/* STEP 3: Consents & Certificate Delivery Details */}
                <section aria-labelledby="step3-heading" className={`space-y-5 rounded-3xl border border-[#D4A843]/30 bg-[#0B1D39]/90 p-6 sm:p-8 ${step !== 3 ? 'hidden md:block' : ''}`}>
                  <h2 id="step3-heading" className="serif text-2xl text-white">3. Display Consent &amp; Certificate Request</h2>

                  {/* Public Name Display Consent (unchecked by default) */}
                  <div className="rounded-2xl border border-[#D4A843]/30 bg-[#08152B] p-4">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publicNameConsent}
                        onChange={(e) => setPublicNameConsent(e.target.checked)}
                        disabled={Boolean(cooldownUntil) || submitting}
                        className="mt-1 h-4 w-4 rounded border-[#D4A843] accent-[#D4A843]"
                      />
                      <span className="text-sm text-white leading-relaxed">
                        <strong>May Anthariksha Trekkers display your name alongside your review on its public website?</strong>
                        <span className="block mt-1 text-xs text-white/70">
                          Leave unchecked to display publicly as <strong>Anonymous</strong>. Your private account identity, phone number and email are never published either way.
                        </span>
                      </span>
                    </label>
                  </div>

                  {/* Separate Photo Permission */}
                  {photoFiles.length > 0 && (
                    <div className="rounded-2xl border border-[#D4A843]/30 bg-[#08152B] p-4">
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={photoPermission}
                          onChange={(e) => setPhotoPermission(e.target.checked)}
                          disabled={Boolean(cooldownUntil) || submitting}
                          className="mt-1 h-4 w-4 rounded border-[#D4A843] accent-[#D4A843]"
                        />
                        <span className="text-sm text-white leading-relaxed">
                          <strong>Allow Anthariksha Trekkers to publish your uploaded photographs alongside your approved review?</strong>
                          <span className="block mt-1 text-xs text-white/70">
                            Separate from review text permission. Photos require both your consent and moderator approval before public visibility.
                          </span>
                        </span>
                      </label>
                    </div>
                  )}

                  {/* Certificate Section */}
                  <div className="rounded-2xl border border-white/15 bg-[#08152B] p-5 space-y-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#F0C75E]">
                      <Award size={17} aria-hidden />
                      <span>Enter your full name exactly as you would like it printed on your certificate.</span>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="cert-full-name" className="block text-xs font-medium text-white/75">
                          Certificate Full Name (optional)
                        </label>
                        <input
                          id="cert-full-name"
                          type="text"
                          maxLength={120}
                          value={certificateName}
                          onChange={(e) => setCertificateName(e.target.value)}
                          disabled={Boolean(cooldownUntil) || submitting}
                          placeholder="Exact name for certificate printing"
                          className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#061022] px-3.5 text-sm text-white outline-none focus:border-[#F0C75E]"
                        />
                      </div>
                      <div>
                        <label htmlFor="cert-email" className="block text-xs font-medium text-white/75">
                          Email Address for Certificate Delivery {certificateName.trim() ? '*' : '(optional)'}
                        </label>
                        <input
                          id="cert-email"
                          type="email"
                          maxLength={254}
                          value={certificateEmail}
                          onChange={(e) => setCertificateEmail(e.target.value)}
                          disabled={Boolean(cooldownUntil) || submitting}
                          placeholder="you@example.com"
                          className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#061022] px-3.5 text-sm text-white outline-none focus:border-[#F0C75E]"
                        />
                        {certificateEmail.trim() && !isValidEmailFormat(certificateEmail) && (
                          <p className="mt-1 text-xs text-red-300">Enter a valid email address.</p>
                        )}
                      </div>
                    </div>
                    <p className="text-[11.5px] text-white/65 leading-relaxed">
                      Certificate details are stored privately for administrator export and certificate preparation only — never displayed publicly and independent of your public-name consent.
                    </p>
                  </div>

                  {/* DPDP Notice */}
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[11.5px] text-white/70 leading-relaxed">
                    <strong>Privacy &amp; Purpose Notice:</strong> Collected feedback, ratings and optional certificate contact details are used solely for verified trek quality review, moderation, public showcase (subject to approval and consent) and certificate preparation under our{' '}
                    <Link to="/privacy-policy" className="text-[#F0C75E] underline">Privacy Policy</Link> &amp;{' '}
                    <Link to="/data-protection" className="text-[#F0C75E] underline">Data Protection</Link> guidelines. You may delete or withdraw consent for your review anytime in{' '}
                    <Link to="/my-bookings" className="text-[#F0C75E] underline">My Bookings</Link>.
                  </div>

                  {submitError && (
                    <div role="alert" className="rounded-xl border border-red-400/40 bg-red-500/15 px-4 py-3 text-sm text-red-100 flex items-center gap-2">
                      <AlertCircle size={16} aria-hidden /> {submitError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button type="button" onClick={() => setStep(2)} className="md:hidden rounded-full border border-white/25 px-5 py-2.5 text-xs font-semibold">
                      ← Back
                    </button>
                    <button
                      type="submit"
                      disabled={submitting || Boolean(cooldownUntil) || Boolean(activeBooking?.review_id)}
                      className="ml-auto inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#D4A843] to-[#F0C75E] px-7 py-3 text-sm font-bold text-[#071326] shadow-lg transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {submitting ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Sparkles size={16} aria-hidden />}
                      <span>{submitting ? 'Submitting Review…' : 'Submit Verified Review'}</span>
                    </button>
                  </div>
                </section>
              </>
            )}
          </form>
        )}
      </Container>
    </div>
  );
}

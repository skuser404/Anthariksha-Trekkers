import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  Award,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Info,
  Loader2,
  Lock,
  Mountain,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  User,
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
  REVIEW_CONSENT_VERSION,
  REVIEW_PRIVACY_NOTICE,
  isValidEmailFormat,
  normalizeCertificateName,
  normalizeStarOrNull,
  validateOpenReviewPayload
} from '../../lib/reviewCompliance.js';
import {
  DEFAULT_TREK_LEADERS,
  fetchMyReviewEligibility,
  fetchPublicTrekLeaders,
  fetchReviewSubmissionPolicy,
  resolveReviewQrToken,
  submitOpenReview,
  uploadReviewPhoto
} from '../../lib/reviews.js';

const REVIEW_DRAFT_STORAGE_KEY = 'anth.review_draft.v1';

const FALLBACK_TREKS = [
  { id: 'kudremukh', name: 'Kudremukh Peak Trek' },
  { id: 'kyatanamakki', name: 'Kyatanamakki Hill Trek' },
  { id: 'gokarna-beach-trek', name: 'Gokarna Beach Trek' }
];

const RATING_SENTIMENTS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Outstanding'];
const OVERALL_SENTIMENTS = [
  '',
  'Needs major improvement',
  'Below expectations',
  'Good experience',
  'Great — really enjoyed it',
  'Outstanding — unforgettable!'
];

const CELEBRATION_PARTICLES = [
  { x: -118, y: -74, size: 7, delay: 0.08, color: '#F6E6B8' },
  { x: 112, y: -82, size: 8, delay: 0.1, color: '#34D399' },
  { x: -136, y: 12, size: 6, delay: 0.14, color: '#D4A843' },
  { x: 138, y: 18, size: 6, delay: 0.12, color: '#F0C75E' },
  { x: -82, y: -114, size: 5, delay: 0.16, color: '#6EE7B7' },
  { x: 84, y: -112, size: 5, delay: 0.18, color: '#F6E6B8' },
  { x: -94, y: 84, size: 6, delay: 0.15, color: '#F0C75E' },
  { x: 96, y: 80, size: 7, delay: 0.13, color: '#34D399' },
  { x: -34, y: -128, size: 6, delay: 0.2, color: '#D4A843' },
  { x: 38, y: -126, size: 5, delay: 0.22, color: '#A7F3D0' }
];

const INPUT_CLASS =
  'mt-1.5 h-12 w-full rounded-xl border border-white/15 bg-[#061124]/90 px-4 text-[14.5px] text-white placeholder:text-white/35 outline-none transition-colors duration-200 hover:border-white/25 focus:border-[#F0C75E] focus:bg-[#07152D] focus:ring-2 focus:ring-[#F0C75E]/25 disabled:opacity-55';

const SELECT_CLASS = `${INPUT_CLASS} [color-scheme:dark] cursor-pointer`;

const TEXTAREA_CLASS =
  'mt-1.5 w-full rounded-xl border border-white/15 bg-[#061124]/90 px-4 py-3 text-[14.5px] leading-relaxed text-white placeholder:text-white/35 outline-none transition-colors duration-200 hover:border-white/25 focus:border-[#F0C75E] focus:bg-[#07152D] focus:ring-2 focus:ring-[#F0C75E]/25 disabled:opacity-55 resize-y';

function readSavedDraft() {
  try {
    const raw = window.sessionStorage.getItem(REVIEW_DRAFT_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveDraft(draft) {
  try {
    window.sessionStorage.setItem(REVIEW_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore restricted private-browsing storage errors.
  }
}

function clearSavedDraft() {
  try {
    window.sessionStorage.removeItem(REVIEW_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup errors.
  }
}

function formatPublicReviewRef(rawId) {
  const s = String(rawId || '').trim();
  if (!s) return '000000';
  // Deterministic 6-digit reference number — hides the internal database UUID from public view.
  let hash = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return String(100000 + ((hash >>> 0) % 900000));
}

function formatReadableDate(isoDate) {
  if (!isoDate) return '';
  try {
    const d = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(d.getTime())) return isoDate;
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return isoDate;
  }
}

const StarRatingInput = memo(function StarRatingInput({
  label,
  value,
  onChange,
  required = false,
  allowNA = false,
  disabled = false,
  hint = '',
  hero = false
}) {
  const [hover, setHover] = useState(0);
  const current = value === null ? 0 : Number(value || 0);
  const active = hover || current;
  const labelMap = hero ? OVERALL_SENTIMENTS : RATING_SENTIMENTS;

  return (
    <div
      className={`rounded-2xl border transition-colors duration-200 ${
        hero
          ? 'border-[#D4A843]/40 bg-gradient-to-br from-[#0F2445] via-[#0B1C37] to-[#08152B] p-5 sm:p-6 shadow-[0_14px_38px_rgba(0,0,0,0.28)]'
          : current > 0
            ? 'border-[#D4A843]/30 bg-[#081830] p-4'
            : 'border-white/10 bg-[#07152B]/85 p-4 hover:border-white/20'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={hero ? 'text-sm font-semibold text-white' : 'text-[13px] font-semibold text-[#F5EFE0]'}>
          {label}
          {required && <span className="text-[#F0C75E] ml-1">*</span>}
        </span>
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
            active > 0
              ? 'bg-[#D4A843]/15 text-[#F6E6B8] border border-[#D4A843]/35'
              : value === null && allowNA
                ? 'bg-white/10 text-white/75 border border-white/15'
                : 'text-white/50'
          }`}
        >
          {value === null && allowNA
            ? 'Not Applicable'
            : active > 0
              ? `${active}/5 · ${labelMap[active]}`
              : allowNA
                ? '1–5 or N/A'
                : 'Select 1–5 stars'}
        </span>
      </div>
      {hint && <p className="mt-1 text-[11.5px] text-white/55">{hint}</p>}

      <div
        className={`mt-3 flex flex-wrap items-center ${hero ? 'gap-2.5' : 'gap-1.5'}`}
        role="group"
        aria-label={label}
        onMouseLeave={() => setHover(0)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = active >= star;
          return (
            <button
              key={star}
              type="button"
              disabled={disabled}
              aria-label={`${label}: ${star} star${star === 1 ? '' : 's'}`}
              aria-pressed={current === star}
              onMouseEnter={() => setHover(star)}
              onClick={() => onChange(star)}
              className={`${
                hero ? 'h-12 w-12 rounded-xl' : 'h-10 w-10 rounded-xl'
              } flex items-center justify-center border transition-all duration-150 active:scale-95 ${
                filled
                  ? 'border-[#F0C75E] bg-gradient-to-b from-[#F0C75E]/25 to-[#C8963E]/15 text-[#F6D377] shadow-[0_4px_16px_rgba(240,199,94,0.22)]'
                  : 'border-white/15 bg-white/[0.03] text-white/35 hover:border-[#F0C75E]/50 hover:text-white/80'
              } disabled:opacity-50`}
            >
              <Star size={hero ? 22 : 17} fill={filled ? 'currentColor' : 'none'} aria-hidden />
            </button>
          );
        })}

        {allowNA && (
          <button
            type="button"
            disabled={disabled}
            aria-pressed={value === null}
            onClick={() => onChange(null)}
            className={`ml-auto h-9 px-3 rounded-xl border text-[11.5px] font-medium transition-colors duration-150 ${
              value === null
                ? 'border-[#D4A843]/55 bg-[#D4A843]/20 text-[#F6E6B8]'
                : 'border-white/15 bg-white/[0.03] text-white/60 hover:border-white/30 hover:text-white'
            } disabled:opacity-50`}
          >
            N/A
          </button>
        )}
      </div>
    </div>
  );
});

function SectionCardHeader({ step, icon: Icon, title, subtitle, done }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-white/10">
      <div className="flex items-start gap-3.5">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
            done
              ? 'border-emerald-400/45 bg-emerald-400/15 text-emerald-300'
              : 'border-[#D4A843]/35 bg-[#D4A843]/15 text-[#F6E6B8]'
          }`}
        >
          {done ? <Check size={18} aria-hidden /> : <Icon size={18} aria-hidden />}
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#F0C75E]">
            Section {step} of 3
          </p>
          <h2 className="serif mt-0.5 text-xl sm:text-2xl font-medium text-white">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-white/60">{subtitle}</p>}
        </div>
      </div>
      {done && (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
          <CheckCircle2 size={12} aria-hidden /> Ready
        </span>
      )}
    </div>
  );
}

function ThankYouExperience({
  submittedResult,
  trekTitle,
  participationDate,
  overallRating,
  hasCertificate,
  user,
  onReset
}) {
  const prefersReduced = useReducedMotion();
  const [stage, setStage] = useState(prefersReduced ? 'message' : 'celebrate');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  }, [prefersReduced]);

  useEffect(() => {
    if (prefersReduced) {
      setStage('message');
      return undefined;
    }
    const timer = window.setTimeout(() => setStage('message'), 1550);
    return () => window.clearTimeout(timer);
  }, [prefersReduced]);

  const refNumber = formatPublicReviewRef(submittedResult?.review_id);

  return (
    <div className="min-h-[420px] flex items-center justify-center">
      <AnimatePresence mode="wait">
        {stage === 'celebrate' ? (
          <motion.div
            key="celebrate"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.04, y: -12 }}
            transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full rounded-3xl border border-[#D4A843]/35 bg-gradient-to-b from-[#0E2344]/95 to-[#08162C]/95 p-12 sm:p-16 text-center shadow-[0_28px_80px_rgba(2,8,20,0.65)] overflow-hidden"
            aria-live="polite"
          >
            {/* Ambient radial glow */}
            <motion.div
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1.45, opacity: 0.42 }}
              transition={{ duration: 1.2, ease: 'easeOut' }}
              style={{
                background: 'radial-gradient(circle, rgba(52,211,153,0.45) 0%, rgba(212,168,67,0.24) 45%, transparent 72%)'
              }}
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-72 w-72 rounded-full blur-2xl"
              aria-hidden
            />

            {/* Floating celebratory shimmer particles */}
            <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
              {CELEBRATION_PARTICLES.map((p, i) => (
                <motion.span
                  key={i}
                  initial={{ x: 0, y: 0, scale: 0, opacity: 0 }}
                  animate={{ x: p.x, y: p.y, scale: [0, 1.2, 0.7], opacity: [0, 1, 0] }}
                  transition={{ duration: 1.25, delay: p.delay, ease: [0.22, 1, 0.36, 1] }}
                  style={{ width: p.size, height: p.size, backgroundColor: p.color }}
                  className="pointer-events-none absolute rounded-full"
                  aria-hidden
                />
              ))}

              {/* Expanding pulse rings */}
              <motion.span
                initial={{ scale: 0.65, opacity: 0.7 }}
                animate={{ scale: 1.85, opacity: 0 }}
                transition={{ duration: 1.15, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#F0C75E]/60"
                aria-hidden
              />
              <motion.span
                initial={{ scale: 0.7, opacity: 0.6 }}
                animate={{ scale: 1.55, opacity: 0 }}
                transition={{ duration: 1.05, delay: 0.16, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-0 rounded-full border border-emerald-400/60"
                aria-hidden
              />

              {/* Animated SVG check crest */}
              <motion.div
                initial={{ scale: 0.5, rotate: -10 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                className="relative flex h-24 w-24 items-center justify-center rounded-full border border-[#F0C75E]/50 bg-gradient-to-br from-emerald-400/25 via-[#0E2A4A] to-[#D4A843]/25 shadow-[0_12px_40px_rgba(52,211,153,0.28)]"
              >
                <svg viewBox="0 0 52 52" className="h-12 w-12" fill="none" aria-hidden>
                  <motion.path
                    d="M13 27.5L22 36.5L39.5 17"
                    stroke="#6EE7B7"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.55, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  />
                </svg>
              </motion.div>
            </div>

            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.36, duration: 0.42 }}
              className="serif mt-6 text-3xl sm:text-4xl font-medium tracking-tight text-white"
            >
              Thank you!
            </motion.p>
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.52, duration: 0.4 }}
              className="mt-2 text-sm text-[#F6E6B8]"
            >
              Saving your trek story securely…
            </motion.p>
          </motion.div>
        ) : (
          <motion.div
            key="message"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            className="w-full rounded-3xl border border-emerald-400/30 bg-gradient-to-b from-[#0E2444]/95 to-[#08162C]/95 p-7 sm:p-11 text-center shadow-[0_28px_80px_rgba(2,8,20,0.65)] backdrop-blur-md"
            role="status"
            aria-live="polite"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-400/40 bg-emerald-400/15 text-emerald-300 shadow-[0_8px_28px_rgba(52,211,153,0.2)]">
              <CheckCircle2 size={34} aria-hidden />
            </div>

            <p className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-[#D4A843]/35 bg-[#D4A843]/15 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[#F6E6B8]">
              <Sparkles size={12} aria-hidden /> Submission Received
            </p>

            <h2 className="serif mt-4 text-3xl sm:text-4xl font-medium text-white tracking-tight">
              Thank you for sharing your trek experience
            </h2>

            <p className="mt-3 mx-auto max-w-xl text-sm sm:text-[15px] text-white/80 leading-relaxed">
              Your review (<span className="font-mono font-semibold text-[#F6E6B8]">#{refNumber}</span>) is stored securely with status{' '}
              <strong className="text-white">Pending Review</strong>.
              {hasCertificate
                ? ' Our team will verify participation and inspect your certificate display name spelling before sending it to your email.'
                : ' Our moderation team will inspect your feedback before publishing it on the website.'}
            </p>

            {/* Clean Submission Summary Strip */}
            <div className="mt-7 mx-auto max-w-2xl grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
              <div className="rounded-2xl border border-white/10 bg-[#061124]/80 p-3.5">
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-white/50">Reference</p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#F6E6B8]">#{refNumber}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#061124]/80 p-3.5">
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-white/50">Status</p>
                <p className="mt-1 text-sm font-semibold text-emerald-300">Pending Review</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#061124]/80 p-3.5">
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-white/50">Rating</p>
                <p className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-[#F6D377]">
                  <Star size={14} fill="currentColor" aria-hidden /> {overallRating}/5
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-[#061124]/80 p-3.5">
                <p className="text-[10.5px] uppercase tracking-[0.14em] text-white/50">Trek</p>
                <p className="mt-1 text-xs font-semibold text-white truncate" title={trekTitle || 'Submitted trek'}>
                  {trekTitle || 'Submitted trek'}
                </p>
                {participationDate && (
                  <p className="text-[10.5px] text-white/50 mt-0.5">{formatReadableDate(participationDate)}</p>
                )}
              </div>
            </div>

            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onReset}
                className="rounded-full bg-gradient-to-r from-[#C8963E] via-[#E1B95C] to-[#F0C75E] px-6 py-2.5 text-sm font-semibold text-[#071326] shadow-lg transition hover:brightness-105 active:scale-[0.98]"
              >
                Submit another review
              </button>
              {user && (
                <Link
                  to="/my-bookings"
                  className="rounded-full border border-[#D4A843]/40 bg-[#D4A843]/10 px-6 py-2.5 text-sm font-medium text-[#F6E6B8] transition hover:bg-[#D4A843]/20"
                >
                  View my bookings &amp; reviews
                </Link>
              )}
              <Link
                to="/"
                className="rounded-full border border-white/20 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
              >
                Back to homepage
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function ReviewPage() {
  usePageTitle('Share Your Trek Experience — Traveller Review');
  const { user, ready } = useSession();
  const { experiences } = useCatalog();
  const [searchParams] = useSearchParams();
  const prefersReduced = useReducedMotion();

  const qrTokenParam = searchParams.get('qr') || searchParams.get('leader') || '';
  const trekParam = searchParams.get('trek') || '';
  const campaignParam = searchParams.get('campaign') || '';
  const bookingParam = searchParams.get('booking') || '';

  // Scrub raw QR tokens from URL bar on arrival so browser history/referrers never expose secrets.
  useEffect(() => {
    const u = new URL(window.location.href);
    if (u.searchParams.has('leader') || u.searchParams.has('qr')) {
      u.searchParams.delete('leader');
      u.searchParams.delete('qr');
      window.history.replaceState({}, document.title, `${u.pathname}${u.search}${u.hash}`);
    }
  }, []);

  const initialDraft = useMemo(() => readSavedDraft() || {}, []);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [policy, setPolicy] = useState({ require_customer_login_for_reviews: false, server_configured: false });
  const [showOptionalSignIn, setShowOptionalSignIn] = useState(false);

  const [bookings, setBookings] = useState([]);
  const [leaders, setLeaders] = useState(() =>
    DEFAULT_TREK_LEADERS.map((entry, idx) =>
      typeof entry === 'string'
        ? { id: `leader-${entry.toLowerCase().replace(/\s+/g, '-')}`, display_name: entry, display_order: (idx + 1) * 10 }
        : entry
    )
  );
  const [qrContext, setQrContext] = useState({ valid: false, locked: false });

  // Section 1 — Identity & Trek Context (Fields 1–6)
  const [customerName, setCustomerName] = useState(() => initialDraft.customerName || '');
  const [email, setEmail] = useState(() => initialDraft.email || '');
  const [selectedBookingId, setSelectedBookingId] = useState(() => initialDraft.selectedBookingId || '');
  const [trekId, setTrekId] = useState(() => initialDraft.trekId || trekParam || '');
  const [customTrekName, setCustomTrekName] = useState(() => initialDraft.customTrekName || '');
  const [participationDate, setParticipationDate] = useState(() => initialDraft.participationDate || '');
  const [selectedLeaderId, setSelectedLeaderId] = useState(() => initialDraft.selectedLeaderId || '');

  // Section 2 — Ratings & Detailed Experience (Fields 7–15)
  const [overallRating, setOverallRating] = useState(() => initialDraft.overallRating || 0);
  const [trekExperienceRating, setTrekExperienceRating] = useState(() => initialDraft.trekExperienceRating ?? undefined);
  const [trekLeaderRating, setTrekLeaderRating] = useState(() => initialDraft.trekLeaderRating ?? undefined);
  const [transportationRating, setTransportationRating] = useState(() => initialDraft.transportationRating ?? undefined);
  const [coordinationRating, setCoordinationRating] = useState(() => initialDraft.coordinationRating ?? undefined);
  const [safetyRating, setSafetyRating] = useState(() => initialDraft.safetyRating ?? undefined);
  const [enjoyedMost, setEnjoyedMost] = useState(() => initialDraft.enjoyedMost || '');
  const [couldImprove, setCouldImprove] = useState(() => initialDraft.couldImprove || '');
  const [overallBody, setOverallBody] = useState(() => initialDraft.overallBody || '');

  // Optional extended provider feedback & photos
  const [showServiceExtras, setShowServiceExtras] = useState(false);
  const [busRating, setBusRating] = useState(null);
  const [homestayRating, setHomestayRating] = useState(null);
  const [jeepRating, setJeepRating] = useState(null);
  const [foodRating, setFoodRating] = useState(null);
  const [photoPermission, setPhotoPermission] = useState(false);
  const [photoFiles, setPhotoFiles] = useState([]);

  // Section 3 — Certificate & Privacy Consents (Field 16 + Notices)
  const [certificateName, setCertificateName] = useState(() => initialDraft.certificateName || '');
  const [certificateEmail, setCertificateEmail] = useState(() => initialDraft.certificateEmail || '');
  const [permissionGranted, setPermissionGranted] = useState(() => Boolean(initialDraft.permissionGranted));
  const [publicNameConsent, setPublicNameConsent] = useState(() => Boolean(initialDraft.publicNameConsent));
  const [marketingConsent, setMarketingConsent] = useState(() => Boolean(initialDraft.marketingConsent));
  const [websiteUrl, setWebsiteUrl] = useState(''); // Honeypot

  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `rev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [submittedResult, setSubmittedResult] = useState(null);

  const draftTimerRef = useRef(null);

  const trekOptions = useMemo(() => {
    const map = new Map();
    for (const item of [...FALLBACK_TREKS, ...(Array.isArray(experiences) ? experiences : [])]) {
      const id = String(item?.id || item?.slug || '').trim();
      const name = String(item?.name || item?.title || '').trim();
      if (!id || !name) continue;
      if (!map.has(id)) map.set(id, { id, name });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [experiences]);

  const resolvedTrekObj = useMemo(() => {
    if (!trekId || trekId === '__other__') return null;
    return trekOptions.find((t) => t.id === trekId) || findExperience(experiences, trekId) || null;
  }, [trekId, trekOptions, experiences]);

  // Debounced draft persistence prevents synchronous sessionStorage stalls while typing.
  useEffect(() => {
    if (submittedResult) return undefined;
    if (draftTimerRef.current) window.clearTimeout(draftTimerRef.current);
    draftTimerRef.current = window.setTimeout(() => {
      saveDraft({
        customerName,
        email,
        selectedBookingId,
        trekId,
        customTrekName,
        participationDate,
        selectedLeaderId,
        overallRating,
        trekExperienceRating,
        trekLeaderRating,
        transportationRating,
        coordinationRating,
        safetyRating,
        enjoyedMost,
        couldImprove,
        overallBody,
        certificateName,
        certificateEmail,
        permissionGranted,
        publicNameConsent,
        marketingConsent
      });
    }, 300);
    return () => {
      if (draftTimerRef.current) window.clearTimeout(draftTimerRef.current);
    };
  }, [
    submittedResult, customerName, email, selectedBookingId, trekId, customTrekName,
    participationDate, selectedLeaderId, overallRating, trekExperienceRating, trekLeaderRating,
    transportationRating, coordinationRating, safetyRating, enjoyedMost, couldImprove,
    overallBody, certificateName, certificateEmail, permissionGranted, publicNameConsent, marketingConsent
  ]);

  const loadContext = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [policyRes, leaderRows, qrRes] = await Promise.all([
        fetchReviewSubmissionPolicy(),
        fetchPublicTrekLeaders(),
        qrTokenParam ? resolveReviewQrToken(qrTokenParam) : Promise.resolve({ valid: false })
      ]);
      setPolicy(policyRes || { require_customer_login_for_reviews: false, server_configured: false });
      if (Array.isArray(leaderRows) && leaderRows.length) {
        setLeaders(leaderRows);
      }
      setQrContext(qrRes || { valid: false });
      if (qrRes?.valid && qrRes.leader_id) {
        setSelectedLeaderId(qrRes.leader_id);
      }

      if (trekParam) {
        const matched = findExperience(experiences, trekParam);
        if (matched?.id) {
          setTrekId((prev) => prev || matched.id);
        }
      }

      if (user) {
        const [elig, prof] = await Promise.all([
          fetchMyReviewEligibility().catch(() => ({ eligible: [] })),
          fetchCustomerProfile(user.id).catch(() => null)
        ]);
        const list = Array.isArray(elig?.eligible) ? elig.eligible : [];
        setBookings(list);
        const fallbackName = prof?.full_name || displayName(user) || '';
        const fallbackEmail = prof?.email || user.email || '';
        setCustomerName((prev) => prev || fallbackName);
        setEmail((prev) => prev || fallbackEmail);
        setCertificateEmail((prev) => prev || fallbackEmail);

        if (bookingParam) {
          const matchedBooking = list.find((b) => b.booking_id === bookingParam);
          if (matchedBooking) {
            setSelectedBookingId(matchedBooking.booking_id);
            if (matchedBooking.trek_id) setTrekId(matchedBooking.trek_id);
            if (matchedBooking.trek_date) setParticipationDate(String(matchedBooking.trek_date).slice(0, 10));
          }
        }
      } else {
        setBookings([]);
      }
    } catch (err) {
      setLoadError(err?.message || 'Could not load review details. You can still submit your feedback below.');
    } finally {
      setLoading(false);
    }
  }, [user, qrTokenParam, bookingParam, trekParam, experiences]);

  useEffect(() => {
    if (ready) loadContext();
  }, [ready, loadContext]);

  const activeLeader = useMemo(() => {
    if (qrContext?.valid && qrContext.leader_id) {
      return { id: qrContext.leader_id, display_name: qrContext.leader_name, locked: true };
    }
    const found = leaders.find((l) => l.id === selectedLeaderId);
    return found ? { ...found, locked: false } : null;
  }, [qrContext, leaders, selectedLeaderId]);

  const handleOptionalBookingChange = useCallback(
    (id) => {
      setSelectedBookingId(id);
      const chosen = bookings.find((b) => b.booking_id === id);
      if (!chosen) return;
      if (chosen.trek_id) setTrekId(chosen.trek_id);
      if (chosen.trek_date) setParticipationDate(String(chosen.trek_date).slice(0, 10));
    },
    [bookings]
  );

  const handlePhotoPick = useCallback(
    (ev) => {
      const picked = Array.from(ev.target.files || []).slice(0, 4 - photoFiles.length);
      if (!picked.length) return;
      setPhotoFiles((prev) => [...prev, ...picked].slice(0, 4));
    },
    [photoFiles.length]
  );

  const section1Done = useMemo(() => {
    const hasTrek = trekId === '__other__' ? customTrekName.trim().length >= 2 : Boolean(trekId);
    const emailOk = user ? true : isValidEmailFormat(email.trim());
    return customerName.trim().length >= 2 && emailOk && hasTrek && Boolean(participationDate);
  }, [customerName, email, user, trekId, customTrekName, participationDate]);

  const section2Done = overallRating >= 1;

  const section3Done = useMemo(
    () => !certificateName.trim() || isValidEmailFormat(certificateEmail.trim() || email.trim()),
    [certificateName, certificateEmail, email]
  );

  const completedSectionCount = (section1Done ? 1 : 0) + (section2Done ? 1 : 0) + (section3Done ? 1 : 0);
  const progressPct = submittedResult ? 100 : Math.max(12, Math.round((completedSectionCount / 3) * 100));

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting || submittedResult) return;
    setSubmitError(null);

    const effectiveTrekId = trekId === '__other__' ? 'custom-trek' : trekId;
    const effectiveTrekName = trekId === '__other__'
      ? customTrekName.trim()
      : (resolvedTrekObj?.name || resolvedTrekObj?.title || trekId);

    const certNameTrimmed = normalizeCertificateName(certificateName);
    const effectiveCertEmail = (certificateEmail || email).trim().toLowerCase();

    const payload = {
      idempotency_key: idempotencyKey,
      is_guest: !user,
      customer_name: customerName.trim(),
      display_name: customerName.trim(),
      email: email.trim().toLowerCase(),
      booking_id: user && selectedBookingId ? selectedBookingId : null,
      trek_id: effectiveTrekId || null,
      trek_name: effectiveTrekName || null,
      participation_date: participationDate,
      trek_leader_id: activeLeader?.id || null,
      qr_token: qrContext?.valid ? qrTokenParam : null,
      campaign_slug: qrContext?.campaign_slug || campaignParam || null,
      rating: overallRating,
      trek_experience_rating: normalizeStarOrNull(trekExperienceRating),
      trek_leader_rating: normalizeStarOrNull(trekLeaderRating),
      transportation_rating: normalizeStarOrNull(transportationRating),
      coordination_rating: normalizeStarOrNull(coordinationRating),
      safety_rating: normalizeStarOrNull(safetyRating),
      enjoyed_most: enjoyedMost.trim(),
      could_improve: couldImprove.trim(),
      body: overallBody.trim(),
      overall_review: overallBody.trim(),
      bus_rating: normalizeStarOrNull(busRating),
      homestay_rating: normalizeStarOrNull(homestayRating),
      jeep_rating: normalizeStarOrNull(jeepRating),
      food_rating: normalizeStarOrNull(foodRating),
      certificate_full_name: certNameTrimmed || null,
      certificate_email: certNameTrimmed ? effectiveCertEmail : (email.trim().toLowerCase() || null),
      permission_granted: Boolean(permissionGranted),
      public_name_consent: Boolean(publicNameConsent),
      marketing_consent: Boolean(marketingConsent),
      consent_version: REVIEW_CONSENT_VERSION,
      photo_paths: [],
      photo_permission_granted: Boolean(user && photoFiles.length > 0 && photoPermission),
      website_url: websiteUrl
    };

    const problem = validateOpenReviewPayload(payload);
    if (problem) {
      setSubmitError(problem);
      return;
    }

    setSubmitting(true);
    try {
      if (user && photoFiles.length > 0) {
        const uploaded = [];
        for (const f of photoFiles) {
          const path = await uploadReviewPhoto({ userId: user.id, file: f });
          uploaded.push(path);
        }
        payload.photo_paths = uploaded;
      }

      const res = await submitOpenReview(payload);
      if (draftTimerRef.current) window.clearTimeout(draftTimerRef.current);
      clearSavedDraft();
      setSubmittedResult(res);
    } catch (err) {
      const msg = String(err?.message || '');
      if (/CUSTOMER_LOGIN_REQUIRED/i.test(msg)) {
        setPolicy((p) => ({ ...p, require_customer_login_for_reviews: true }));
        setSubmitError('An administrator recently enabled sign-in for reviews. Please sign in below — your draft inputs remain saved.');
      } else {
        setSubmitError(msg || 'Your review could not be submitted. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  function resetForAnother() {
    clearSavedDraft();
    setSubmittedResult(null);
    setOverallRating(0);
    setTrekExperienceRating(undefined);
    setTrekLeaderRating(undefined);
    setTransportationRating(undefined);
    setCoordinationRating(undefined);
    setSafetyRating(undefined);
    setEnjoyedMost('');
    setCouldImprove('');
    setOverallBody('');
    setCertificateName('');
    setPermissionGranted(false);
    setPublicNameConsent(false);
    setMarketingConsent(false);
    setPhotoFiles([]);
    setPhotoPermission(false);
    setSubmitError(null);
  }

  const loginGateRequired = Boolean(policy?.require_customer_login_for_reviews && !user);
  const selectedTrekTitle = useMemo(
    () =>
      trekId === '__other__'
        ? customTrekName.trim() || 'Custom Trek'
        : resolvedTrekObj?.name || resolvedTrekObj?.title || '',
    [trekId, customTrekName, resolvedTrekObj]
  );
  const maxDate = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const stepItems = [
    { num: 1, label: 'Traveller & Trek', done: section1Done },
    { num: 2, label: 'Ratings & Story', done: section2Done },
    { num: 3, label: 'Certificate & Privacy', done: section3Done && section2Done && section1Done }
  ];

  return (
    <div className="min-h-screen bg-[#050E1E] pt-header pb-24 text-[#F5EFE0]">
      {/* Atmospheric Photography Hero Header */}
      <div className="relative overflow-hidden border-b border-[#D4A843]/20 bg-[#071326]">
        <img
          src="/images/web/mist-ridge-1600.webp"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-25"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#050E1E]/85 via-[#07162B]/90 to-[#050E1E]"
          aria-hidden
        />

        <Container className="relative py-8 sm:py-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <BrandLogo tone="light" />
              <span className="hidden sm:inline-block h-7 w-px bg-[#D4A843]/35" aria-hidden />
              <p
                className="font-serif italic text-sm sm:text-base font-medium tracking-wide"
                style={{ color: '#F6E6B8' }}
              >
                Born to Trek, Built to Explore
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <Link
                to="/experiences"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.04] px-3.5 py-2 text-[#F5EFE0] transition hover:bg-white/10"
              >
                <Compass size={13} aria-hidden /> Explore Treks
              </Link>
              {user && (
                <Link
                  to="/my-bookings"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D4A843]/40 bg-[#D4A843]/10 px-3.5 py-2 text-[#F6E6B8] transition hover:bg-[#D4A843]/20"
                >
                  My Bookings
                </Link>
              )}
            </div>
          </div>

          <div className="mt-7 max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4A843]/35 bg-[#D4A843]/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#F6E6B8] backdrop-blur-sm">
              <Mountain size={12} aria-hidden /> Official Traveller Feedback &amp; Certificate Portal
            </span>
            <h1 className="serif mt-3.5 text-3xl sm:text-[42px] sm:leading-[1.12] font-medium tracking-tight text-white">
              Share your Anthariksha Trekkers experience
            </h1>
            <p className="mt-2.5 text-sm sm:text-[15px] text-white/75 leading-relaxed max-w-2xl">
              Every review is inspected by our moderation team before publication. Your contact details stay
              strictly private, and certificate display names are verified before issuance.
            </p>
          </div>

          {/* 3-Step Visual Progress Tracker */}
          <div className="mt-7 max-w-3xl space-y-3">
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {stepItems.map((s) => (
                <div
                  key={s.num}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[11.5px] sm:text-xs font-medium transition-colors ${
                    submittedResult || s.done
                      ? 'border-emerald-400/35 bg-emerald-400/10 text-emerald-200'
                      : 'border-white/12 bg-white/[0.03] text-white/70'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold ${
                      submittedResult || s.done
                        ? 'bg-emerald-400/25 text-emerald-200'
                        : 'bg-[#D4A843]/20 text-[#F6E6B8]'
                    }`}
                  >
                    {submittedResult || s.done ? <Check size={11} aria-hidden /> : s.num}
                  </span>
                  <span className="truncate">{s.label}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 rounded-full bg-white/10 overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-[#C8963E] via-[#E6C265] to-[#F6E6B8]"
                  initial={false}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: prefersReduced ? 0 : 0.45, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
              <span className="text-[11.5px] font-semibold text-[#F6E6B8] shrink-0 tabular-nums">
                {progressPct}% ready
              </span>
            </div>
          </div>
        </Container>
      </div>

      <Container className="mt-8 max-w-4xl">
        {qrTokenParam && qrContext?.valid && (
          <div className="mb-6 rounded-2xl border border-[#D4A843]/40 bg-[#0B1E3B]/90 p-4 flex flex-wrap items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center gap-3">
              <ShieldCheck size={20} className="text-[#F0C75E] shrink-0" aria-hidden />
              <div>
                <p className="text-sm font-semibold text-white">
                  Verified Trek Leader QR: {qrContext.leader_name || 'Campaign Link'}
                </p>
                <p className="text-xs text-white/75">
                  Token validated and locked server-side{qrContext.leader_name ? ` to ${qrContext.leader_name}` : ''}.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#D4A843]/40 bg-[#D4A843]/15 px-3 py-1 text-[11px] font-medium text-[#F6E6B8]">
              <Lock size={11} aria-hidden /> Verified QR Context
            </span>
          </div>
        )}

        {qrTokenParam && !loading && !qrContext?.valid && (
          <div className="mb-6 rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 flex items-start gap-3 text-sm text-amber-100">
            <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden />
            <div>
              This QR code could not be verified or has been revoked. You may still complete the review and select a trek lead manually.
            </div>
          </div>
        )}

        {loadError && (
          <div className="mb-6 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-xs text-amber-100">
            {loadError}
          </div>
        )}

        {loading && !ready ? (
          <div className="rounded-3xl border border-white/10 bg-[#0A1A33]/90 p-12 text-center shadow-2xl">
            <Loader2 size={28} className="mx-auto animate-spin text-[#F0C75E]" />
            <p className="mt-3 text-sm text-white/75">Preparing the review portal...</p>
          </div>
        ) : loginGateRequired ? (
          <section className="rounded-3xl border border-white/10 bg-cream p-6 sm:p-8 text-forest-900 shadow-2xl space-y-5">
            <div className="rounded-2xl border border-amber-600/25 bg-amber-50 p-4 text-sm text-forest-900">
              <p className="font-semibold flex items-center gap-2">
                <Lock size={15} aria-hidden /> Customer Sign-In Required by Administrator
              </p>
              <p className="mt-1 text-xs text-forest-800/80">
                Sign in or create a free customer account to submit your trek review. Any review draft you started in this browser tab is preserved automatically.
              </p>
            </div>
            <CustomerAuthPanel intent="review" returnPath="/review" onAuthenticated={loadContext} />
          </section>
        ) : submittedResult ? (
          <ThankYouExperience
            submittedResult={submittedResult}
            trekTitle={selectedTrekTitle}
            participationDate={participationDate}
            overallRating={overallRating}
            hasCertificate={Boolean(certificateName.trim())}
            user={user}
            onReset={resetForAnother}
          />
        ) : (
          <div className="space-y-6">
            {!user && (
              <div className="rounded-2xl border border-white/12 bg-[#0A1A33]/85 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs text-white/80">
                  <Info size={16} className="text-[#F0C75E] shrink-0 mt-0.5" aria-hidden />
                  <span>
                    Direct review submission is open — no prior website login or booking lookup required. Want to link your account for faster verification?
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOptionalSignIn((s) => !s)}
                  className="rounded-full border border-[#D4A843]/40 bg-[#D4A843]/15 px-3.5 py-1.5 text-xs font-semibold text-[#F6E6B8] transition hover:bg-[#D4A843]/25"
                >
                  {showOptionalSignIn ? 'Hide sign-in' : 'Optional sign-in'}
                </button>
              </div>
            )}

            <AnimatePresence>
              {!user && showOptionalSignIn && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="rounded-3xl border border-white/15 bg-cream p-6 text-forest-900 shadow-xl">
                    <CustomerAuthPanel intent="review" returnPath="/review" onAuthenticated={() => { setShowOptionalSignIn(false); loadContext(); }} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit} className="space-y-6" noValidate>
              {/* Hidden spam honeypot */}
              <div className="sr-only" aria-hidden="true">
                <label htmlFor="review-website-url">Leave blank</label>
                <input
                  id="review-website-url"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                />
              </div>

              {/* SECTION 1 — Identity & Trek Context */}
              <fieldset className="rounded-3xl border border-[#F0C75E]/15 bg-[#0A1A33]/90 p-5 sm:p-8 shadow-[0_20px_56px_rgba(2,8,20,0.45)] backdrop-blur-md space-y-6">
                <legend className="sr-only">Section 1 of 3 · Traveller Identity &amp; Trek Context</legend>
                <SectionCardHeader
                  step={1}
                  icon={User}
                  title="Traveller Identity & Trek Details"
                  subtitle="Tell us who trekked and which batch you joined."
                  done={section1Done}
                />

                <div className="grid gap-4 sm:gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="review-customer-name" className="block text-xs font-semibold text-[#F5EFE0]">
                      Full Name <span className="text-[#F0C75E]">*</span>
                    </label>
                    <input
                      id="review-customer-name"
                      type="text"
                      required
                      autoComplete="name"
                      maxLength={120}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      disabled={submitting}
                      placeholder="Your full name"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div>
                    <label htmlFor="review-email" className="block text-xs font-semibold text-[#F5EFE0]">
                      Email Address{' '}
                      {!user || certificateName.trim() ? (
                        <span className="text-[#F0C75E]">*</span>
                      ) : (
                        <span className="font-normal text-white/50">(optional unless requesting certificate)</span>
                      )}
                    </label>
                    <input
                      id="review-email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (!certificateEmail) setCertificateEmail('');
                      }}
                      disabled={submitting}
                      placeholder="you@example.com"
                      className={INPUT_CLASS}
                    />
                    <p className="mt-1.5 text-[11px] text-white/50">Kept strictly private — never displayed publicly.</p>
                  </div>

                  <div>
                    <label htmlFor="review-trek" className="block text-xs font-semibold text-[#F5EFE0]">
                      Trek / Destination <span className="text-[#F0C75E]">*</span>
                    </label>
                    <select
                      id="review-trek"
                      value={trekId}
                      onChange={(e) => setTrekId(e.target.value)}
                      disabled={submitting}
                      className={SELECT_CLASS}
                    >
                      <option value="">Select trek or destination...</option>
                      {trekOptions.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                      <option value="__other__">Other trek / custom group trip</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="review-participation-date" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5EFE0]">
                      <Calendar size={12} className="text-[#F0C75E]" aria-hidden /> Trek Participation Date <span className="text-[#F0C75E]">*</span>
                    </label>
                    <input
                      id="review-participation-date"
                      type="date"
                      required
                      max={maxDate}
                      value={participationDate}
                      onChange={(e) => setParticipationDate(e.target.value)}
                      disabled={submitting}
                      className={SELECT_CLASS}
                    />
                  </div>
                </div>

                {trekId === '__other__' && (
                  <div>
                    <label htmlFor="review-custom-trek" className="block text-xs font-semibold text-[#F5EFE0]">
                      Specify Trek or Trip Name <span className="text-[#F0C75E]">*</span>
                    </label>
                    <input
                      id="review-custom-trek"
                      type="text"
                      maxLength={140}
                      value={customTrekName}
                      onChange={(e) => setCustomTrekName(e.target.value)}
                      disabled={submitting}
                      placeholder="e.g. Kudremukh Weekend Batch"
                      className={INPUT_CLASS}
                    />
                  </div>
                )}

                <div className="grid gap-4 sm:gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="review-leader" className="block text-xs font-semibold text-[#F5EFE0]">
                      Trek Lead <span className="font-normal text-white/50">(optional)</span>
                    </label>
                    {activeLeader?.locked ? (
                      <div className="mt-1.5 h-12 rounded-xl border border-[#D4A843]/40 bg-[#08152B] px-4 flex items-center justify-between text-sm text-white">
                        <span>{activeLeader.display_name}</span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#F0C75E]">
                          <Lock size={11} aria-hidden /> QR Locked
                        </span>
                      </div>
                    ) : (
                      <select
                        id="review-leader"
                        value={selectedLeaderId}
                        onChange={(e) => setSelectedLeaderId(e.target.value)}
                        disabled={submitting}
                        className={SELECT_CLASS}
                      >
                        <option value="">Select trek lead (or skip)</option>
                        {leaders.map((l) => (
                          <option key={l.id} value={l.id}>{l.display_name}</option>
                        ))}
                      </select>
                    )}
                  </div>

                  {user && bookings.length > 0 && (
                    <div>
                      <label htmlFor="review-booking" className="block text-xs font-semibold text-[#F5EFE0]">
                        Link Completed Booking <span className="font-normal text-white/50">(adds verified badge)</span>
                      </label>
                      <select
                        id="review-booking"
                        value={selectedBookingId}
                        onChange={(e) => handleOptionalBookingChange(e.target.value)}
                        disabled={submitting}
                        className={SELECT_CLASS}
                      >
                        <option value="">None (direct participation review)</option>
                        {bookings.map((b) => (
                          <option key={b.booking_id} value={b.booking_id}>
                            {b.booking_ref} · {b.trek_name || b.trek_id} ({b.trek_date})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </fieldset>

              {/* SECTION 2 — Ratings & Experience Feedback */}
              <fieldset className="rounded-3xl border border-[#F0C75E]/15 bg-[#0A1A33]/90 p-5 sm:p-8 shadow-[0_20px_56px_rgba(2,8,20,0.45)] backdrop-blur-md space-y-6">
                <legend className="sr-only">Section 2 of 3 · Ratings &amp; Trek Feedback</legend>
                <SectionCardHeader
                  step={2}
                  icon={Sparkles}
                  title={selectedTrekTitle ? `Ratings & Story · ${selectedTrekTitle}` : 'Ratings & Trek Story'}
                  subtitle="Rate your overall journey and share highlights for fellow trekkers."
                  done={section2Done}
                />

                {/* Hero Overall Rating Spotlight */}
                <StarRatingInput
                  hero
                  label="Overall Experience Rating"
                  required
                  value={overallRating}
                  onChange={setOverallRating}
                  disabled={submitting}
                  hint="Tap a star to rate your trek from 1 (Needs improvement) to 5 (Unforgettable)."
                />

                {/* Secondary Ratings Grid */}
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <StarRatingInput
                    label="Trek Experience"
                    allowNA
                    value={trekExperienceRating}
                    onChange={setTrekExperienceRating}
                    disabled={submitting}
                  />
                  <StarRatingInput
                    label="Trek Lead"
                    allowNA
                    value={trekLeaderRating}
                    onChange={setTrekLeaderRating}
                    disabled={submitting}
                    hint={activeLeader ? `Leader: ${activeLeader.display_name}` : ''}
                  />
                  <StarRatingInput
                    label="Transportation"
                    allowNA
                    value={transportationRating}
                    onChange={setTransportationRating}
                    disabled={submitting}
                  />
                  <StarRatingInput
                    label="Coordination & Briefing"
                    allowNA
                    value={coordinationRating}
                    onChange={setCoordinationRating}
                    disabled={submitting}
                  />
                  <StarRatingInput
                    label="Safety Standards"
                    allowNA
                    value={safetyRating}
                    onChange={setSafetyRating}
                    disabled={submitting}
                  />
                </div>

                {/* Written Story Fields with Live Counters */}
                <div className="grid gap-4 sm:gap-5 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="review-enjoyed-most" className="text-xs font-semibold text-[#F5EFE0]">
                        What did you enjoy most? <span className="font-normal text-white/50">(optional)</span>
                      </label>
                      <span className="text-[11px] tabular-nums text-white/40">{enjoyedMost.length}/600</span>
                    </div>
                    <textarea
                      id="review-enjoyed-most"
                      rows={3}
                      maxLength={600}
                      value={enjoyedMost}
                      onChange={(e) => setEnjoyedMost(e.target.value)}
                      disabled={submitting}
                      placeholder="Sunrise view, trail pace, campfire hospitality, leader support..."
                      className={TEXTAREA_CLASS}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="review-could-improve" className="text-xs font-semibold text-[#F5EFE0]">
                        What could be improved? <span className="font-normal text-white/50">(optional)</span>
                      </label>
                      <span className="text-[11px] tabular-nums text-white/40">{couldImprove.length}/600</span>
                    </div>
                    <textarea
                      id="review-could-improve"
                      rows={3}
                      maxLength={600}
                      value={couldImprove}
                      onChange={(e) => setCouldImprove(e.target.value)}
                      disabled={submitting}
                      placeholder="Pickup timing, gear notes, food variety..."
                      className={TEXTAREA_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="review-overall-body" className="text-xs font-semibold text-[#F5EFE0]">
                      Detailed Review &amp; Story <span className="font-normal text-white/50">(optional)</span>
                    </label>
                    <span className="text-[11px] tabular-nums text-white/40">{overallBody.length}/1200</span>
                  </div>
                  <textarea
                    id="review-overall-body"
                    rows={4}
                    maxLength={1200}
                    value={overallBody}
                    onChange={(e) => setOverallBody(e.target.value)}
                    disabled={submitting}
                    placeholder="Share helpful details for fellow trekkers considering this route..."
                    className={TEXTAREA_CLASS}
                  />
                </div>

                {/* Collapsible Extended Service Breakdown & Signed-In Photos */}
                <div className="rounded-2xl border border-white/10 bg-[#07152B]/85 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowServiceExtras((s) => !s)}
                    className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-semibold text-[#F6E6B8] transition hover:bg-white/[0.04]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Compass size={14} aria-hidden /> Optional Service Breakdown (Bus, Homestay, Jeep, Food &amp; Photos)
                    </span>
                    {showServiceExtras ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                  <AnimatePresence initial={false}>
                    {showServiceExtras && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: prefersReduced ? 0 : 0.24 }}
                        className="overflow-hidden border-t border-white/10"
                      >
                        <div className="p-4 sm:p-5 space-y-4">
                          <div className="grid gap-3 sm:grid-cols-2">
                            <StarRatingInput label="Bus / Tempo Traveller" allowNA value={busRating} onChange={setBusRating} disabled={submitting} />
                            <StarRatingInput label="Homestay Stay" allowNA value={homestayRating} onChange={setHomestayRating} disabled={submitting} />
                            <StarRatingInput label="Jeep / Local Transfer" allowNA value={jeepRating} onChange={setJeepRating} disabled={submitting} />
                            <StarRatingInput label="Meals & Food" allowNA value={foodRating} onChange={setFoodRating} disabled={submitting} />
                          </div>
                          {user && (
                            <div className="rounded-xl border border-white/10 bg-[#061124]/60 p-4 space-y-3">
                              <label htmlFor="review-photos" className="text-xs font-semibold text-[#F5EFE0] flex items-center gap-2">
                                <Camera size={14} className="text-[#F0C75E]" aria-hidden /> Upload Trek Photos (Up to 4 JPG/PNG/WebP images, optional)
                              </label>
                              <input
                                id="review-photos"
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                multiple
                                disabled={photoFiles.length >= 4 || submitting}
                                onChange={handlePhotoPick}
                                className="block w-full text-xs text-white/75 file:mr-3 file:rounded-full file:border-0 file:bg-[#D4A843]/20 file:px-4 file:py-1.5 file:text-xs file:font-semibold file:text-[#F6E6B8] hover:file:bg-[#D4A843]/30"
                              />
                              {photoFiles.length > 0 && (
                                <>
                                  <ul className="flex flex-wrap gap-2">
                                    {photoFiles.map((f, idx) => (
                                      <li key={`${f.name}-${idx}`} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs">
                                        <span className="truncate max-w-[160px]">{f.name}</span>
                                        <button
                                          type="button"
                                          onClick={() => setPhotoFiles((prev) => prev.filter((_, i) => i !== idx))}
                                          aria-label={`Remove ${f.name}`}
                                          className="text-white/60 hover:text-white"
                                        >
                                          <X size={13} />
                                        </button>
                                      </li>
                                    ))}
                                  </ul>
                                  <label className="flex items-start gap-2.5 text-xs text-white/80 cursor-pointer pt-1">
                                    <input
                                      type="checkbox"
                                      checked={photoPermission}
                                      onChange={(e) => setPhotoPermission(e.target.checked)}
                                      className="mt-0.5 h-4 w-4 accent-[#D4A843]"
                                    />
                                    <span>Allow Anthariksha Trekkers to display my uploaded photos on the website (subject to photo moderation).</span>
                                  </label>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </fieldset>

              {/* SECTION 3 — Certificate & Privacy Consents */}
              <fieldset className="rounded-3xl border border-[#F0C75E]/15 bg-[#0A1A33]/90 p-5 sm:p-8 shadow-[0_20px_56px_rgba(2,8,20,0.45)] backdrop-blur-md space-y-6">
                <legend className="sr-only">Section 3 of 3 · Participation Certificate &amp; Privacy</legend>
                <SectionCardHeader
                  step={3}
                  icon={Award}
                  title="Participation Certificate & Privacy"
                  subtitle="Optional certificate details and explicit privacy controls."
                  done={section3Done && section1Done && section2Done}
                />

                <div className="rounded-2xl border border-[#D4A843]/25 bg-[#07152B]/85 p-4 sm:p-5 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#F6E6B8]">
                    <Award size={15} aria-hidden /> Participation Certificate Request (Optional)
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="cert-full-name" className="block text-xs font-semibold text-[#F5EFE0]">
                        Certificate Display Name
                      </label>
                      <input
                        id="cert-full-name"
                        type="text"
                        maxLength={120}
                        value={certificateName}
                        onChange={(e) => setCertificateName(e.target.value)}
                        disabled={submitting}
                        placeholder="Exact spelling for certificate"
                        className={INPUT_CLASS}
                      />
                      <p className="mt-1.5 text-[11px] text-white/55">
                        Separate from review display name. Administrators verify eligibility and spell-check before issuing.
                      </p>
                    </div>
                    <div>
                      <label htmlFor="cert-email" className="block text-xs font-semibold text-[#F5EFE0]">
                        Certificate Delivery Email {certificateName.trim() ? <span className="text-[#F0C75E]">*</span> : <span className="font-normal text-white/50">(defaults to Email)</span>}
                      </label>
                      <input
                        id="cert-email"
                        type="email"
                        maxLength={254}
                        value={certificateEmail}
                        onChange={(e) => setCertificateEmail(e.target.value)}
                        disabled={submitting}
                        placeholder={email || 'you@example.com'}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                </div>

                {/* Public display & anonymity controls */}
                <div className="space-y-3 rounded-2xl border border-white/10 bg-[#07152B]/85 p-4 sm:p-5 text-xs sm:text-[13px] text-white/85">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={permissionGranted}
                      onChange={(e) => setPermissionGranted(e.target.checked)}
                      disabled={submitting}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#D4A843]"
                    />
                    <span>
                      I grant Anthariksha Trekkers permission to showcase this feedback on the website once reviewed and approved by a moderator.
                    </span>
                  </label>
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={publicNameConsent}
                      onChange={(e) => setPublicNameConsent(e.target.checked)}
                      disabled={submitting}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#D4A843]"
                    />
                    <span>
                      Display my name publicly if published (leave unchecked to display as <strong className="text-white">Anonymous</strong>).
                    </span>
                  </label>
                </div>

                {/* Verbatim DPDP / Privacy Notice + Separate Optional Marketing Consent */}
                <div className="rounded-2xl border border-[#D4A843]/30 bg-[#08172F] p-4 sm:p-5 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F6E6B8] flex items-center gap-1.5">
                    <ShieldCheck size={14} aria-hidden /> Privacy &amp; Data Protection Notice
                  </p>
                  <p className="text-xs text-white/85 leading-relaxed" data-testid="review-privacy-notice">
                    {REVIEW_PRIVACY_NOTICE}
                  </p>
                  <div className="text-[11px] text-white/65">
                    Read our full{' '}
                    <Link to="/privacy-policy" className="text-[#F0C75E] underline hover:text-[#F6E6B8]">Privacy Policy</Link> &amp;{' '}
                    <Link to="/data-protection" className="text-[#F0C75E] underline hover:text-[#F6E6B8]">Data Protection Policy</Link>.
                  </div>
                  <div className="border-t border-white/10 pt-3">
                    <label className="flex items-start gap-3 cursor-pointer text-xs text-white/85">
                      <input
                        type="checkbox"
                        checked={marketingConsent}
                        onChange={(e) => setMarketingConsent(e.target.checked)}
                        disabled={submitting}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[#D4A843]"
                        data-testid="marketing-consent-checkbox"
                      />
                      <span>
                        <strong className="text-white">Optional:</strong> Keep me informed about upcoming Anthariksha Trekkers routes and seasonal updates (completely separate from submitting your review or receiving a certificate).
                      </span>
                    </label>
                  </div>
                </div>

                {submitError && (
                  <div className="rounded-xl border border-red-400/40 bg-red-500/15 px-4 py-3 text-xs text-red-100 flex items-start gap-2.5" role="alert">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/10">
                  <p className="text-[11.5px] text-white/55 flex items-center gap-1.5">
                    <ShieldCheck size={13} className="text-[#F0C75E]" aria-hidden />
                    Protected against duplicate submissions · Stored in moderation queue until reviewed.
                  </p>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#C8963E] via-[#E1B95C] to-[#F0C75E] px-8 py-3.5 text-sm font-semibold text-[#071326] shadow-[0_10px_28px_rgba(212,168,67,0.3)] transition-all duration-150 hover:brightness-105 hover:shadow-[0_14px_34px_rgba(212,168,67,0.4)] active:scale-[0.98] disabled:opacity-60"
                  >
                    {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} aria-hidden />}
                    {submitting ? 'Submitting Review...' : 'Submit Trek Review'}
                  </button>
                </div>
              </fieldset>
            </form>
          </div>
        )}
      </Container>
    </div>
  );
}

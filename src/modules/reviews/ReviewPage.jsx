import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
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
  MAX_REVIEW_PHOTOS,
  fetchMyReviewEligibility,
  fetchPublicTrekLeaders,
  fetchReviewSubmissionPolicy,
  resolveReviewQrToken,
  submitOpenReview,
  uploadReviewPhoto,
  validateReviewPhotoCount
} from '../../lib/reviews.js';
import { validateImageFile } from '../../lib/imageValidation.js';
import { logError } from '../../lib/logger.js';
import { makeCorrelationId, sanitizeUserErrorMessage } from '../../lib/resilience.js';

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

const CARD_CLASS =
  'rounded-3xl border border-[#E7E1D5] bg-white p-6 sm:p-9 shadow-[0_1px_2px_rgba(20,37,30,0.04),0_14px_36px_-22px_rgba(20,37,30,0.14)] scroll-mt-header-gap';

const LABEL_CLASS = 'block text-[13px] font-semibold text-[#1E2622]';

const INPUT_CLASS =
  'mt-1.5 h-12 w-full rounded-xl border border-[#D4CEC2] bg-white px-4 text-[14.5px] text-[#18201D] placeholder:text-[#818A84] outline-none transition-colors duration-200 hover:border-[#A89F8D] focus:border-[#9A7228] focus:ring-4 focus:ring-[#C59B43]/15 disabled:bg-[#F7F5F0] disabled:text-[#66736A] disabled:cursor-not-allowed';

const SELECT_CLASS =
  `${INPUT_CLASS} appearance-none pr-10 bg-no-repeat [color-scheme:light] cursor-pointer`;

const SELECT_STYLE = {
  backgroundImage:
    'url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'16\' height=\'16\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%2356625A\' stroke-width=\'2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'><path d=\'m6 9 6 6 6-6\'/></svg>")',
  backgroundPosition: 'right 0.9rem center'
};

const DATE_CLASS = `${INPUT_CLASS} [color-scheme:light] cursor-pointer`;

const TEXTAREA_CLASS =
  'mt-1.5 w-full rounded-xl border border-[#D4CEC2] bg-white px-4 py-3 text-[14.5px] leading-relaxed text-[#18201D] placeholder:text-[#818A84] outline-none transition-colors duration-200 hover:border-[#A89F8D] focus:border-[#9A7228] focus:ring-4 focus:ring-[#C59B43]/15 disabled:bg-[#F7F5F0] disabled:text-[#66736A] resize-y';

const CHECKBOX_CLASS =
  'mt-0.5 h-4 w-4 shrink-0 rounded border-[#C6BFB0] accent-[#14251E] cursor-pointer';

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
          ? 'border-[#DFC996] bg-[#FCF9F2] p-5 sm:p-6'
          : current > 0
            ? 'border-[#DFCFA8] bg-[#FEFCF8] p-4'
            : 'border-[#EAE4D8] bg-[#FDFCFA] p-4 hover:border-[#D5CCBC]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={hero ? 'text-[14.5px] font-semibold text-forest-900' : 'text-[13px] font-semibold text-[#1E2622]'}>
          {label}
          {required && <span className="text-[#9A7228] ml-1">*</span>}
        </span>
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
            active > 0
              ? 'bg-[#F6E6B8]/55 text-[#6D4E15] border border-[#D4B46A]/55'
              : value === null && allowNA
                ? 'bg-[#EFECE5] text-[#4B5650] border border-[#DDD7CB]'
                : 'text-[#66736A]'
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
      {hint && <p className="mt-1 text-[12px] text-[#5E6963]">{hint}</p>}

      <div
        className={`mt-3.5 flex flex-wrap items-center ${hero ? 'gap-2.5' : 'gap-1.5'}`}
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
              } flex items-center justify-center border transition-all duration-150 outline-none focus-visible:ring-4 focus-visible:ring-[#C59B43]/25 active:scale-95 ${
                filled
                  ? 'border-[#C89F46] bg-[#FBF2DA] text-[#B08328]'
                  : 'border-[#DCD5C8] bg-white text-[#B2ABA0] hover:border-[#C59B43] hover:text-[#9A7228]'
              } disabled:opacity-50`}
            >
              <Star size={hero ? 21 : 17} fill={filled ? 'currentColor' : 'none'} strokeWidth={1.85} aria-hidden />
            </button>
          );
        })}

        {allowNA && (
          <button
            type="button"
            disabled={disabled}
            aria-pressed={value === null}
            onClick={() => onChange(null)}
            className={`ml-auto h-9 px-3 rounded-xl border text-[11.5px] font-semibold transition-colors duration-150 outline-none focus-visible:ring-4 focus-visible:ring-[#C59B43]/20 ${
              value === null
                ? 'border-[#C59B43]/70 bg-[#F6E6B8]/50 text-[#6D4E15]'
                : 'border-[#DCD5C8] bg-white text-[#5E6963] hover:border-[#A89F8D] hover:text-[#18201D]'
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
    <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-[#EFEAE0]">
      <div className="flex items-start gap-3.5">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${
            done
              ? 'border-[#B9DBC7] bg-[#ECF6F0] text-[#226B46]'
              : 'border-[#E2D2AC] bg-[#FAF4E4] text-[#8E671F]'
          }`}
        >
          {done ? <Check size={18} strokeWidth={2.2} aria-hidden /> : <Icon size={18} strokeWidth={1.8} aria-hidden />}
        </div>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#8E671F]">
            Section {step} of 3
          </p>
          <h2 className="serif mt-0.5 text-[22px] sm:text-[26px] leading-tight font-medium text-forest-900">
            {title}
          </h2>
          {subtitle && <p className="mt-1 text-[13.5px] text-[#5E6963]">{subtitle}</p>}
        </div>
      </div>
      {done && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B9DBC7] bg-[#ECF6F0] px-3 py-1 text-[11.5px] font-semibold text-[#226B46]">
          <CheckCircle2 size={13} aria-hidden /> Complete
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
    const timer = window.setTimeout(() => setStage('message'), 1450);
    return () => window.clearTimeout(timer);
  }, [prefersReduced]);

  const refNumber = formatPublicReviewRef(submittedResult?.review_id);

  return (
    <div className="min-h-[420px] flex items-center justify-center py-4">
      <AnimatePresence mode="wait">
        {stage === 'celebrate' ? (
          <motion.div
            key="celebrate"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="w-full rounded-3xl border border-[#E7E1D5] bg-white p-12 sm:p-16 text-center shadow-[0_1px_2px_rgba(20,37,30,0.04),0_20px_50px_-24px_rgba(20,37,30,0.16)]"
            aria-live="polite"
          >
            <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
              <motion.span
                initial={{ scale: 0.78, opacity: 0.7 }}
                animate={{ scale: 1.35, opacity: 0 }}
                transition={{ duration: 1.1, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-0 rounded-full border border-[#C59B43]/70"
                aria-hidden
              />
              <motion.div
                initial={{ scale: 0.65 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                className="relative flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#DFC996] bg-[#FCF9F2]"
              >
                <svg viewBox="0 0 52 52" className="h-10 w-10" fill="none" aria-hidden>
                  <motion.path
                    d="M14 27L22.5 35.5L38.5 18"
                    stroke="#287A50"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.55, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  />
                </svg>
              </motion.div>
            </div>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.32, duration: 0.38 }}
              className="serif mt-6 text-3xl sm:text-4xl font-medium tracking-tight text-forest-900"
            >
              Thank you
            </motion.p>
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45, duration: 0.35 }}
              className="mt-2 text-sm text-[#8E671F] font-medium"
            >
              Recording your trek story securely…
            </motion.p>
          </motion.div>
        ) : (
          <motion.div
            key="message"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="w-full rounded-3xl border border-[#E7E1D5] bg-white p-8 sm:p-12 text-center shadow-[0_1px_2px_rgba(20,37,30,0.04),0_20px_50px_-24px_rgba(20,37,30,0.16)]"
            role="status"
            aria-live="polite"
          >
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#B9DBC7] bg-[#ECF6F0] text-[#226B46]">
              <CheckCircle2 size={32} strokeWidth={1.9} aria-hidden />
            </div>

            <p className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-[#D4B46A]/55 bg-[#F6E6B8]/45 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-[#6D4E15]">
              <Check size={12} strokeWidth={2.4} aria-hidden /> Submission Received
            </p>

            <h2 className="serif mt-4 text-3xl sm:text-4xl font-medium text-forest-900 tracking-tight">
              Thank you for sharing your trek experience
            </h2>

            <p className="mt-3 mx-auto max-w-xl text-[14.5px] sm:text-[15.5px] text-[#4B5650] leading-relaxed">
              Your review (<span className="font-mono font-semibold text-forest-900">#{refNumber}</span>) is stored securely with status{' '}
              <strong className="text-forest-900">Pending Review</strong>.
              {hasCertificate
                ? ' Our team will verify participation and inspect your certificate display name spelling before sending it to your email.'
                : ' Our moderation team will inspect your feedback before publishing it on the website.'}
            </p>

            <div className="mt-8 mx-auto max-w-2xl grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
              <div className="rounded-2xl border border-[#E7E1D5] bg-[#FAF8F4] p-4">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#66736A]">Reference</p>
                <p className="mt-1 font-mono text-sm font-bold text-forest-900">#{refNumber}</p>
              </div>
              <div className="rounded-2xl border border-[#E7E1D5] bg-[#FAF8F4] p-4">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#66736A]">Status</p>
                <p className="mt-1 text-sm font-semibold text-[#226B46]">Pending Review</p>
              </div>
              <div className="rounded-2xl border border-[#E7E1D5] bg-[#FAF8F4] p-4">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#66736A]">Rating</p>
                <p className="mt-1 inline-flex items-center gap-1 text-sm font-bold text-[#8E671F]">
                  <Star size={14} fill="currentColor" aria-hidden /> {overallRating}/5
                </p>
              </div>
              <div className="rounded-2xl border border-[#E7E1D5] bg-[#FAF8F4] p-4">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#66736A]">Trek</p>
                <p className="mt-1 text-[13px] font-semibold text-forest-900 truncate" title={trekTitle || 'Submitted trek'}>
                  {trekTitle || 'Submitted trek'}
                </p>
                {participationDate && (
                  <p className="text-[11px] text-[#66736A] mt-0.5">{formatReadableDate(participationDate)}</p>
                )}
              </div>
            </div>

            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={onReset}
                className="btn btn-primary px-6"
              >
                Submit another review
              </button>
              {user && (
                <Link
                  to="/my-bookings"
                  className="btn border border-[#D4B46A]/60 bg-[#FAF4E4] text-forest-900 hover:bg-[#F4EBCE] px-6"
                >
                  View my bookings &amp; reviews
                </Link>
              )}
              <Link
                to="/"
                className="btn btn-secondary px-6"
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
  const [policy, setPolicy] = useState({
    require_customer_login_for_reviews: false,
    server_configured: false,
    unavailable_reason: null
  });
  const [policyChecked, setPolicyChecked] = useState(false);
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
  const [photoError, setPhotoError] = useState(null);
  const [photoChecking, setPhotoChecking] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const photoPreviewUrls = useMemo(
    () => photoFiles.map((f) => (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(f) : '')),
    [photoFiles]
  );
  useEffect(() => () => {
    photoPreviewUrls.forEach((u) => {
      if (u && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        try { URL.revokeObjectURL(u); } catch {}
      }
    });
  }, [photoPreviewUrls]);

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
  const [activeSection, setActiveSection] = useState(1);

  const draftTimerRef = useRef(null);
  const sectionRefs = {
    1: useRef(null),
    2: useRef(null),
    3: useRef(null)
  };

  const scrollToSection = useCallback(
    (num) => {
      setActiveSection(num);
      const node = sectionRefs[num]?.current;
      if (node) {
        node.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' });
      }
    },
    [prefersReduced]
  );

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
      setPolicy(policyRes || { require_customer_login_for_reviews: false, server_configured: false, unavailable_reason: 'unreachable' });
      setPolicyChecked(true);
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
          fetchMyReviewEligibility().catch(() => []),
          fetchCustomerProfile(user.id).catch(() => null)
        ]);
        const list = Array.isArray(elig) ? elig : (Array.isArray(elig?.eligible) ? elig.eligible : []);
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
    async (ev) => {
      const rawFiles = Array.from(ev.target.files || []);
      ev.target.value = '';
      if (!rawFiles.length) return;
      setPhotoError(null);

      if (photoFiles.length + rawFiles.length > MAX_REVIEW_PHOTOS) {
        const remaining = Math.max(0, MAX_REVIEW_PHOTOS - photoFiles.length);
        setPhotoError(
          remaining === 0
            ? `Maximum ${MAX_REVIEW_PHOTOS} photos are allowed per review. Remove a photo before adding another.`
            : `Maximum ${MAX_REVIEW_PHOTOS} photos are allowed per review. You can add up to ${remaining} more photo${remaining === 1 ? '' : 's'} (you selected ${rawFiles.length}).`
        );
        return;
      }

      setPhotoChecking(true);
      const accepted = [];
      const rejected = [];
      try {
        for (const f of rawFiles) {
          try {
            await validateImageFile(f);
            accepted.push(f);
          } catch (err) {
            rejected.push(`${f.name}: ${err?.message || 'Unsupported image file.'}`);
          }
        }
      } finally {
        setPhotoChecking(false);
      }

      if (rejected.length > 0) {
        setPhotoError(rejected.join(' '));
      }
      if (accepted.length > 0) {
        setPhotoFiles((prev) => {
          const next = [...prev, ...accepted];
          if (next.length > MAX_REVIEW_PHOTOS) {
            setPhotoError(`Maximum ${MAX_REVIEW_PHOTOS} photos are allowed per review.`);
            return prev;
          }
          return next;
        });
      }
    },
    [photoFiles.length]
  );

  const removePhotoAt = useCallback((idx) => {
    setPhotoFiles((prev) => prev.filter((_, i) => i !== idx));
    setPhotoError(null);
  }, []);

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
  const progressPct = submittedResult ? 100 : Math.max(8, Math.round((completedSectionCount / 3) * 100));

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting || submittedResult) return;
    if (!policyChecked || !policy?.server_configured) {
      setSubmitError(
        policy?.unavailable_reason === 'offline'
          ? 'Review submission is unavailable while the site is running without a database connection.'
          : policy?.unavailable_reason === 'migration_pending'
            ? 'Reviews are not available yet on this environment (database migration pending).'
            : (policy?.error || 'Could not verify review service availability. Please try again in a moment.')
      );
      return;
    }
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

    const countProblem = validateReviewPhotoCount(photoFiles.length);
    if (countProblem) {
      setPhotoError(countProblem);
      setSubmitError(countProblem);
      return;
    }

    setSubmitting(true);
    setUploadStatus('');
    try {
      if (user && photoFiles.length > 0) {
        const uploaded = [];
        for (let i = 0; i < photoFiles.length; i += 1) {
          const f = photoFiles[i];
          setUploadStatus(`Uploading photo ${i + 1} of ${photoFiles.length}…`);
          try {
            const path = await uploadReviewPhoto({ userId: user.id, file: f });
            uploaded.push(path);
          } catch (uploadErr) {
            const corrId = makeCorrelationId('revup');
            logError('ReviewPage', 'photo_upload_failed', uploadErr, { photoIndex: i + 1 }, corrId);
            throw new Error(`Could not upload "${f.name}" (photo ${i + 1} of ${photoFiles.length}): ${sanitizeUserErrorMessage(uploadErr, 'Upload failed. Please retry.', corrId)}`);
          }
        }
        payload.photo_paths = uploaded;
        setUploadStatus('Saving your review…');
      }

      const res = await submitOpenReview(payload);
      if (draftTimerRef.current) window.clearTimeout(draftTimerRef.current);
      clearSavedDraft();
      setUploadStatus('');
      setSubmittedResult(res);
    } catch (err) {
      const msg = String(err?.message || '');
      if (/CUSTOMER_LOGIN_REQUIRED/i.test(msg)) {
        setPolicy((p) => ({ ...p, require_customer_login_for_reviews: true }));
        setSubmitError('An administrator recently enabled sign-in for reviews. Please sign in below — your draft inputs remain saved.');
      } else {
        const corrId = makeCorrelationId('revsub');
        logError('ReviewPage', 'review_submit_failed', err, { hasPhotos: photoFiles.length > 0 }, corrId);
        setSubmitError(sanitizeUserErrorMessage(err, 'Your review could not be submitted. Please try again.', corrId));
      }
    } finally {
      setUploadStatus('');
      setSubmitting(false);
    }
  }

  function resetForAnother() {
    clearSavedDraft();
    setSubmittedResult(null);
    setActiveSection(1);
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
    setPhotoError(null);
    setUploadStatus('');
    setPhotoPermission(false);
    setSubmitError(null);
  }

  const backendReady = policyChecked && Boolean(policy?.server_configured);
  const backendUnavailable = policyChecked && !policy?.server_configured;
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
    <div className="min-h-screen bg-[#FAF8F4] pt-header pb-24 text-[#18201D]">
      {/* Editorial White Header Band — matches homepage typography & calm premium hierarchy */}
      <header className="border-b border-[#E8E2D6] bg-white">
        <Container className="py-8 sm:py-11">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <BrandLogo tone="dark" />
              <span className="hidden sm:inline-block h-6 w-px bg-[#E3DCCE]" aria-hidden />
              <p className="font-serif italic text-[14px] sm:text-[15px] font-medium text-[#8E671F]">
                Born to Trek, Built to Explore
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to="/experiences"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D4CEC2] bg-white px-4 py-2 text-[12.5px] font-semibold text-forest-900 transition-colors hover:border-forest-900 hover:bg-[#FAF8F4]"
              >
                <Compass size={13} aria-hidden /> Explore Treks
              </Link>
              {user && (
                <Link
                  to="/my-bookings"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D4B46A]/60 bg-[#FAF4E4] px-4 py-2 text-[12.5px] font-semibold text-[#6D4E15] transition-colors hover:bg-[#F3E9CB]"
                >
                  My Bookings
                </Link>
              )}
            </div>
          </div>

          <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4B46A]/55 bg-[#F6E6B8]/40 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#6D4E15]">
                <Mountain size={12} aria-hidden /> Official Traveller Feedback &amp; Certificate Portal
              </span>
              <h1 className="serif mt-4 text-[32px] sm:text-[42px] lg:text-[46px] leading-[1.08] font-medium tracking-[-0.02em] text-forest-900">
                Share your Anthariksha Trekkers experience
              </h1>
              <p className="mt-3 text-[15px] sm:text-[16px] text-[#56625A] leading-relaxed max-w-2xl">
                Every review is inspected by our moderation team before publication. Your contact details stay
                strictly private, and certificate display names are verified before issuance.
              </p>

              {/* Clickable 3-Step Visual Progress Tracker */}
              <div className="mt-7 max-w-2xl space-y-3" aria-label="Review progress">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {stepItems.map((s) => {
                    const complete = Boolean(submittedResult || s.done);
                    const isActive = activeSection === s.num && !submittedResult;
                    return (
                      <button
                        key={s.num}
                        type="button"
                        onClick={() => !submittedResult && scrollToSection(s.num)}
                        disabled={Boolean(submittedResult)}
                        className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-[12.5px] font-semibold transition-colors outline-none focus-visible:ring-4 focus-visible:ring-[#C59B43]/25 ${
                          complete
                            ? 'border-[#B9DBC7] bg-[#ECF6F0] text-[#226B46]'
                            : isActive
                              ? 'border-[#C59B43] bg-[#FCF9F2] text-forest-900'
                              : 'border-[#E6DFD2] bg-white text-[#56625A] hover:border-[#C59B43]/60'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                            complete
                              ? 'bg-[#287A50] text-white'
                              : isActive
                                ? 'bg-[#C59B43] text-white'
                                : 'bg-[#EFEBE2] text-[#5E6963]'
                          }`}
                        >
                          {complete ? <Check size={11} strokeWidth={2.5} aria-hidden /> : s.num}
                        </span>
                        <span className="truncate">{s.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3 pt-0.5">
                  <div className="h-1.5 flex-1 rounded-full bg-[#ECE6D9] overflow-hidden">
                    <motion.div
                      className="h-full rounded-full bg-[#B88E38]"
                      initial={false}
                      animate={{ width: `${progressPct}%` }}
                      transition={{ duration: prefersReduced ? 0 : 0.4, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </div>
                  <span className="text-[12px] font-semibold text-[#7A591B] shrink-0 tabular-nums">
                    {progressPct}% ready
                  </span>
                </div>
              </div>
            </div>

            <div className="hidden lg:block lg:col-span-5">
              <div className="relative aspect-[16/10] overflow-hidden rounded-2xl border border-[#E7E1D5] bg-[#EFECE5] shadow-[0_18px_40px_-24px_rgba(20,37,30,0.22)]">
                <img
                  src="/images/web/mist-ridge-1600.webp"
                  alt="Misty Western Ghats mountain ridge at morning light"
                  className="h-full w-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </Container>
      </header>

      <Container className="mt-8 sm:mt-10 max-w-4xl">
        {qrTokenParam && qrContext?.valid && (
          <div className="mb-6 rounded-2xl border border-[#DFC996] bg-[#FCF9F2] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ShieldCheck size={20} className="text-[#8E671F] shrink-0" aria-hidden />
              <div>
                <p className="text-sm font-semibold text-forest-900">
                  Verified Trek Leader QR: {qrContext.leader_name || 'Campaign Link'}
                </p>
                <p className="text-xs text-[#5E6963]">
                  Token validated and locked server-side{qrContext.leader_name ? ` to ${qrContext.leader_name}` : ''}.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#D4B46A]/60 bg-[#F6E6B8]/50 px-3 py-1 text-[11px] font-semibold text-[#6D4E15]">
              <Lock size={11} aria-hidden /> Verified QR Context
            </span>
          </div>
        )}

        {qrTokenParam && !loading && !qrContext?.valid && (
          <div className="mb-6 rounded-2xl border border-[#E6D09B] bg-[#FDF8EC] p-4 flex items-start gap-3 text-[13.5px] text-[#6B4E12]">
            <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden />
            <div>
              This QR code could not be verified or has been revoked. You may still complete the review and select a trek lead manually.
            </div>
          </div>
        )}

        {loadError && (
          <div className="mb-6 rounded-2xl border border-[#E6D09B] bg-[#FDF8EC] p-4 text-[13px] text-[#6B4E12]">
            {loadError}
          </div>
        )}

        {loading && !ready ? (
          <div className="rounded-3xl border border-[#E7E1D5] bg-white p-14 text-center shadow-[0_1px_2px_rgba(20,37,30,0.04)]">
            <Loader2 size={26} className="mx-auto animate-spin text-[#8E671F]" />
            <p className="mt-3 text-sm text-[#5E6963]">Preparing the review portal...</p>
          </div>
        ) : loginGateRequired ? (
          <section className="rounded-3xl border border-[#E7E1D5] bg-white p-6 sm:p-9 text-forest-900 shadow-[0_1px_2px_rgba(20,37,30,0.04),0_16px_40px_-24px_rgba(20,37,30,0.14)] space-y-5">
            <div className="rounded-2xl border border-[#E6D09B] bg-[#FDF8EC] p-4 text-sm text-forest-900">
              <p className="font-semibold flex items-center gap-2">
                <Lock size={15} className="text-[#8E671F]" aria-hidden /> Customer Sign-In Required by Administrator
              </p>
              <p className="mt-1 text-[13px] text-[#56625A]">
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
              <div className="rounded-2xl border border-[#E7E1D5] bg-white px-5 py-4 flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(20,37,30,0.03)]">
                <div className="flex items-start gap-2.5 text-[13px] text-[#4B5650]">
                  <Info size={16} className="text-[#8E671F] shrink-0 mt-0.5" aria-hidden />
                  <span>
                    Direct review submission is open — no prior website login or booking lookup required. Want to link your account for faster verification?
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOptionalSignIn((s) => !s)}
                  className="rounded-full border border-[#D4B46A]/65 bg-[#FAF4E4] px-4 py-1.5 text-[12px] font-semibold text-[#6D4E15] transition-colors hover:bg-[#F3E9CB]"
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
                  <div className="rounded-3xl border border-[#E7E1D5] bg-white p-6 sm:p-8 text-forest-900 shadow-[0_14px_36px_-22px_rgba(20,37,30,0.14)]">
                    <CustomerAuthPanel
                      intent="review"
                      returnPath="/review"
                      onAuthenticated={() => {
                        setShowOptionalSignIn(false);
                        loadContext();
                      }}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit} className="space-y-7" noValidate>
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
              <fieldset
                ref={sectionRefs[1]}
                onFocusCapture={() => setActiveSection(1)}
                className={`${CARD_CLASS} space-y-6`}
              >
                <legend className="sr-only">Section 1 of 3 · Traveller Identity &amp; Trek Context</legend>
                <SectionCardHeader
                  step={1}
                  icon={User}
                  title="Traveller Identity & Trek Details"
                  subtitle="Tell us who trekked and which batch you joined."
                  done={section1Done}
                />

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="review-customer-name" className={LABEL_CLASS}>
                      Full Name <span className="text-[#9A7228]">*</span>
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
                    <label htmlFor="review-email" className={LABEL_CLASS}>
                      Email Address{' '}
                      {!user || certificateName.trim() ? (
                        <span className="text-[#9A7228]">*</span>
                      ) : (
                        <span className="font-normal text-[#66736A]">(optional unless requesting certificate)</span>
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
                    <p className="mt-1.5 text-[11.5px] text-[#66736A]">Kept strictly private — never displayed publicly.</p>
                  </div>

                  <div>
                    <label htmlFor="review-trek" className={LABEL_CLASS}>
                      Trek / Destination <span className="text-[#9A7228]">*</span>
                    </label>
                    <select
                      id="review-trek"
                      value={trekId}
                      onChange={(e) => setTrekId(e.target.value)}
                      disabled={submitting}
                      className={SELECT_CLASS}
                      style={SELECT_STYLE}
                    >
                      <option value="">Select trek or destination...</option>
                      {trekOptions.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                      <option value="__other__">Other trek / custom group trip</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="review-participation-date" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1E2622]">
                      <Calendar size={13} className="text-[#8E671F]" aria-hidden /> Trek Participation Date <span className="text-[#9A7228]">*</span>
                    </label>
                    <input
                      id="review-participation-date"
                      type="date"
                      required
                      max={maxDate}
                      value={participationDate}
                      onChange={(e) => setParticipationDate(e.target.value)}
                      disabled={submitting}
                      className={DATE_CLASS}
                    />
                  </div>
                </div>

                {trekId === '__other__' && (
                  <div>
                    <label htmlFor="review-custom-trek" className={LABEL_CLASS}>
                      Specify Trek or Trip Name <span className="text-[#9A7228]">*</span>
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

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="review-leader" className={LABEL_CLASS}>
                      Trek Lead <span className="font-normal text-[#66736A]">(optional)</span>
                    </label>
                    {activeLeader?.locked ? (
                      <div className="mt-1.5 h-12 rounded-xl border border-[#DFC996] bg-[#FCF9F2] px-4 flex items-center justify-between text-[14.5px] font-medium text-forest-900">
                        <span>{activeLeader.display_name}</span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8E671F]">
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
                        style={SELECT_STYLE}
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
                      <label htmlFor="review-booking" className={LABEL_CLASS}>
                        Link Completed Booking <span className="font-normal text-[#66736A]">(adds verified badge)</span>
                      </label>
                      <select
                        id="review-booking"
                        value={selectedBookingId}
                        onChange={(e) => handleOptionalBookingChange(e.target.value)}
                        disabled={submitting}
                        className={SELECT_CLASS}
                        style={SELECT_STYLE}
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

                <div className="flex justify-end pt-2 border-t border-[#EFEAE0]">
                  <button
                    type="button"
                    onClick={() => scrollToSection(2)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D4CEC2] bg-white px-5 py-2 text-[13px] font-semibold text-forest-900 transition-colors hover:border-forest-900 hover:bg-[#FAF8F4]"
                  >
                    Continue to Ratings &amp; Story <ArrowRight size={14} aria-hidden />
                  </button>
                </div>
              </fieldset>

              {/* SECTION 2 — Ratings & Experience Feedback */}
              <fieldset
                ref={sectionRefs[2]}
                onFocusCapture={() => setActiveSection(2)}
                className={`${CARD_CLASS} space-y-6`}
              >
                <legend className="sr-only">Section 2 of 3 · Ratings &amp; Trek Feedback</legend>
                <SectionCardHeader
                  step={2}
                  icon={Star}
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
                <div className="grid gap-4 sm:grid-cols-2">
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
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="review-enjoyed-most" className={LABEL_CLASS}>
                        What did you enjoy most? <span className="font-normal text-[#66736A]">(optional)</span>
                      </label>
                      <span className="text-[11px] tabular-nums text-[#66736A]">{enjoyedMost.length}/600</span>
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
                      <label htmlFor="review-could-improve" className={LABEL_CLASS}>
                        What could be improved? <span className="font-normal text-[#66736A]">(optional)</span>
                      </label>
                      <span className="text-[11px] tabular-nums text-[#66736A]">{couldImprove.length}/600</span>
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
                    <label htmlFor="review-overall-body" className={LABEL_CLASS}>
                      Detailed Review &amp; Story <span className="font-normal text-[#66736A]">(optional)</span>
                    </label>
                    <span className="text-[11px] tabular-nums text-[#66736A]">{overallBody.length}/1200</span>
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

                {/* Always-visible Optional Trek Photos (0 to 5 images) */}
                <div className="rounded-2xl border border-[#E7E1D5] bg-[#FAF8F4] p-5 space-y-3" data-testid="review-photos-section">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="review-photos" className="text-[13px] font-semibold text-[#1E2622] flex items-center gap-2">
                      <Camera size={15} className="text-[#8E671F]" aria-hidden /> Optional Trek Photos (0–{MAX_REVIEW_PHOTOS} images)
                    </label>
                    <span className="text-[11.5px] font-semibold text-[#6D4E15]" data-testid="review-photo-count">
                      {photoFiles.length} / {MAX_REVIEW_PHOTOS} selected
                    </span>
                  </div>
                  <p className="text-[12px] text-[#5E6963]">
                    Attach up to {MAX_REVIEW_PHOTOS} JPG, PNG, or WebP photos (max 5 MB each). Photos remain private until reviewed and approved by a moderator.
                  </p>
                  {user ? (
                    <>
                      <input
                        id="review-photos"
                        data-testid="review-photos-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                        multiple
                        disabled={submitting || photoChecking}
                        onChange={handlePhotoPick}
                        className="block w-full text-xs text-[#56625A] file:mr-3 file:rounded-full file:border file:border-[#D4B46A]/60 file:bg-[#FAF4E4] file:px-4 file:py-1.5 file:text-xs file:font-semibold file:text-[#6D4E15] hover:file:bg-[#F3E9CB]"
                      />
                      {photoChecking && (
                        <p role="status" className="text-xs text-[#5E6963] flex items-center gap-1.5">
                          <Loader2 size={13} className="animate-spin" aria-hidden /> Checking image format, dimensions, and size…
                        </p>
                      )}
                      {photoError && (
                        <p role="alert" data-testid="review-photo-error" className="rounded-lg border border-[#E8C4C4] bg-[#FCF2F2] px-3 py-2 text-xs font-medium text-[#8E2F2F]">
                          {photoError}
                        </p>
                      )}
                      {uploadStatus && (
                        <p role="status" data-testid="review-upload-progress" className="text-xs font-semibold text-[#6D4E15] flex items-center gap-1.5">
                          <Loader2 size={13} className="animate-spin" aria-hidden /> {uploadStatus}
                        </p>
                      )}
                      {photoFiles.length > 0 && (
                        <>
                          <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3" data-testid="review-photo-previews">
                            {photoFiles.map((f, idx) => (
                              <li key={`${f.name}-${f.size}-${idx}`} className="relative rounded-xl overflow-hidden border border-[#DDD7CB] bg-white">
                                <div className="aspect-[4/3] bg-[#EFEAE0]">
                                  {photoPreviewUrls[idx] ? (
                                    <img src={photoPreviewUrls[idx]} alt={`Preview of ${f.name}`} className="h-full w-full object-cover" />
                                  ) : (
                                    <span className="h-full w-full grid place-items-center text-[10px] text-[#66736A]">Preview</span>
                                  )}
                                </div>
                                <div className="px-2 py-1 text-[10.5px] text-forest-900 truncate">{f.name}</div>
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={() => removePhotoAt(idx)}
                                  aria-label={`Remove ${f.name}`}
                                  className="absolute top-1.5 right-1.5 h-6 w-6 grid place-items-center rounded-full bg-black/65 text-white hover:bg-black/85 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                                >
                                  <X size={12} aria-hidden />
                                </button>
                              </li>
                            ))}
                          </ul>
                          <label className="flex items-start gap-2.5 text-xs text-[#4B5650] cursor-pointer pt-1">
                            <input
                              type="checkbox"
                              checked={photoPermission}
                              onChange={(e) => setPhotoPermission(e.target.checked)}
                              disabled={submitting}
                              className={CHECKBOX_CLASS}
                            />
                            <span>Allow Anthariksha Trekkers to display my uploaded photos on the website (subject to photo moderation).</span>
                          </label>
                        </>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-[#4B5650] rounded-xl border border-dashed border-[#D4CEC2] bg-white px-3.5 py-2.5">
                      Want to attach trek photos?{' '}
                      <Link to={`/login?next=${encodeURIComponent('/review')}`} className="font-semibold text-[#8E671F] underline underline-offset-2 hover:text-forest-900">
                        Sign in to upload photos
                      </Link>{' '}
                      (private photo storage verifies uploader identity). Written reviews and star ratings work without signing in.
                    </p>
                  )}
                </div>

                {/* Collapsible Extended Service Breakdown */}
                <div className="rounded-2xl border border-[#E7E1D5] bg-[#FAF8F4] overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={showServiceExtras}
                    onClick={() => setShowServiceExtras((s) => !s)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left text-[13px] font-semibold text-forest-900 transition-colors hover:bg-[#F3EFE6]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Compass size={15} className="text-[#8E671F] shrink-0" aria-hidden />
                      Optional Service Breakdown (Bus, Homestay, Jeep &amp; Food)
                    </span>
                    {showServiceExtras ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                  <AnimatePresence initial={false}>
                    {showServiceExtras && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: prefersReduced ? 0 : 0.24 }}
                        className="overflow-hidden border-t border-[#E7E1D5] bg-white"
                      >
                        <div className="p-5 space-y-4">
                          <div className="grid gap-3.5 sm:grid-cols-2">
                            <StarRatingInput label="Bus / Tempo Traveller" allowNA value={busRating} onChange={setBusRating} disabled={submitting} />
                            <StarRatingInput label="Homestay Stay" allowNA value={homestayRating} onChange={setHomestayRating} disabled={submitting} />
                            <StarRatingInput label="Jeep / Local Transfer" allowNA value={jeepRating} onChange={setJeepRating} disabled={submitting} />
                            <StarRatingInput label="Meals & Food" allowNA value={foodRating} onChange={setFoodRating} disabled={submitting} />
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EFEAE0]">
                  <button
                    type="button"
                    onClick={() => scrollToSection(1)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D4CEC2] bg-white px-4 py-2 text-[13px] font-semibold text-[#4B5650] transition-colors hover:border-forest-900 hover:text-forest-900"
                  >
                    <ArrowLeft size={14} aria-hidden /> Back
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection(3)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D4CEC2] bg-white px-5 py-2 text-[13px] font-semibold text-forest-900 transition-colors hover:border-forest-900 hover:bg-[#FAF8F4]"
                  >
                    Continue to Certificate &amp; Privacy <ArrowRight size={14} aria-hidden />
                  </button>
                </div>
              </fieldset>

              {/* SECTION 3 — Certificate & Privacy Consents */}
              <fieldset
                ref={sectionRefs[3]}
                onFocusCapture={() => setActiveSection(3)}
                className={`${CARD_CLASS} space-y-6`}
              >
                <legend className="sr-only">Section 3 of 3 · Participation Certificate &amp; Privacy</legend>
                <SectionCardHeader
                  step={3}
                  icon={Award}
                  title="Participation Certificate & Privacy"
                  subtitle="Optional certificate details and explicit privacy controls."
                  done={section3Done && section1Done && section2Done}
                />

                <div className="rounded-2xl border border-[#E4D7BA] bg-[#FCF9F2] p-5 sm:p-6 space-y-4">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[#6D4E15]">
                    <Award size={16} aria-hidden /> Participation Certificate Request (Optional)
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="cert-full-name" className={LABEL_CLASS}>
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
                      <p className="mt-1.5 text-[11.5px] text-[#5E6963]">
                        Separate from review display name. Administrators verify eligibility and spell-check before issuing.
                      </p>
                    </div>
                    <div>
                      <label htmlFor="cert-email" className={LABEL_CLASS}>
                        Certificate Delivery Email{' '}
                        {certificateName.trim() ? (
                          <span className="text-[#9A7228]">*</span>
                        ) : (
                          <span className="font-normal text-[#66736A]">(defaults to Email)</span>
                        )}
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
                <div className="space-y-3.5 rounded-2xl border border-[#E7E1D5] bg-[#FAF8F4] p-5 sm:p-6 text-[13.5px] text-[#2F3934]">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={permissionGranted}
                      onChange={(e) => setPermissionGranted(e.target.checked)}
                      disabled={submitting}
                      className={CHECKBOX_CLASS}
                      data-testid="review-publication-consent-checkbox"
                    />
                    <span className="space-y-1">
                      <span className="block">
                        Allow Anthariksha Trekkers to publish this review on the <strong className="text-forest-900">homepage and the selected trek&apos;s page</strong> once reviewed and approved by a moderator.
                      </span>
                      <span
                        data-testid="review-publication-consent-status"
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          permissionGranted
                            ? 'bg-[#ECF6F0] text-[#226B46] border border-[#B9DBC7]'
                            : 'bg-[#FDF6E7] text-[#7A5613] border border-[#E6D09B]'
                        }`}
                      >
                        {permissionGranted
                          ? 'Eligible to appear publicly after admin approval'
                          : user
                            ? 'Private only — will NOT appear publicly even after approval (you can change this later in My Bookings)'
                            : 'Private only — will NOT appear publicly even after approval (guest choice cannot be toggled later without an account)'}
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={publicNameConsent}
                      onChange={(e) => setPublicNameConsent(e.target.checked)}
                      disabled={submitting}
                      className={CHECKBOX_CLASS}
                    />
                    <span>
                      Display my name publicly if published (leave unchecked to display as <strong className="text-forest-900">Anonymous</strong>).
                    </span>
                  </label>
                </div>

                {/* Verbatim DPDP / Privacy Notice + Separate Optional Marketing Consent */}
                <div className="rounded-2xl border border-[#E4D7BA] bg-white p-5 sm:p-6 space-y-3.5">
                  <p className="text-[11.5px] font-bold uppercase tracking-[0.16em] text-[#6D4E15] flex items-center gap-1.5">
                    <ShieldCheck size={15} aria-hidden /> Privacy &amp; Data Protection Notice
                  </p>
                  <p className="text-[13px] text-[#4B5650] leading-relaxed" data-testid="review-privacy-notice">
                    {REVIEW_PRIVACY_NOTICE}
                  </p>
                  <div className="text-[12px] text-[#5E6963]">
                    Read our full{' '}
                    <Link to="/privacy-policy" className="font-semibold text-[#8E671F] underline underline-offset-2 hover:text-forest-900">
                      Privacy Policy
                    </Link>{' '}
                    &amp;{' '}
                    <Link to="/data-protection" className="font-semibold text-[#8E671F] underline underline-offset-2 hover:text-forest-900">
                      Data Protection Policy
                    </Link>
                    .
                  </div>
                  <div className="border-t border-[#EFEAE0] pt-3.5">
                    <label className="flex items-start gap-3 cursor-pointer text-[13px] text-[#2F3934]">
                      <input
                        type="checkbox"
                        checked={marketingConsent}
                        onChange={(e) => setMarketingConsent(e.target.checked)}
                        disabled={submitting}
                        className={CHECKBOX_CLASS}
                        data-testid="marketing-consent-checkbox"
                      />
                      <span>
                        <strong className="text-forest-900">Optional:</strong> Keep me informed about upcoming Anthariksha Trekkers routes and seasonal updates (completely separate from submitting your review or receiving a certificate).
                      </span>
                    </label>
                  </div>
                </div>

                {backendUnavailable && (
                  <div
                    className="rounded-xl border border-[#E6D09B] bg-[#FDF8EC] px-4 py-3.5 text-[13px] font-medium text-[#6B4E12] flex items-start gap-2.5"
                    role="status"
                    data-testid="review-backend-unavailable"
                  >
                    <AlertCircle size={17} className="shrink-0 mt-0.5" aria-hidden />
                    <span>
                      {policy?.unavailable_reason === 'offline'
                        ? 'Reviews are unavailable while this environment is running without a database connection.'
                        : policy?.unavailable_reason === 'migration_pending'
                          ? 'Reviews are not available yet on this environment (database migration pending).'
                          : 'Review submission could not verify backend availability right now. Please refresh and try again.'}
                    </span>
                  </div>
                )}

                {submitError && (
                  <div className="rounded-xl border border-[#E8C4C4] bg-[#FCF2F2] px-4 py-3.5 text-[13px] font-medium text-[#8E2F2F] flex items-start gap-2.5" role="alert">
                    <AlertCircle size={17} className="shrink-0 mt-0.5" aria-hidden />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#EFEAE0]">
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => scrollToSection(2)}
                      className="inline-flex items-center gap-1.5 self-start text-[12.5px] font-semibold text-[#5E6963] hover:text-forest-900"
                    >
                      <ArrowLeft size={13} aria-hidden /> Back to Ratings &amp; Story
                    </button>
                    <p className="text-[12px] text-[#5E6963] flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-[#8E671F] shrink-0" aria-hidden />
                      Protected against duplicate submissions · Stored in moderation queue until reviewed.
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || !backendReady}
                    className="btn btn-primary h-12 px-8 text-[14.5px] font-semibold shadow-[0_10px_24px_-12px_rgba(20,37,30,0.45)] focus-visible:ring-4 focus-visible:ring-[#C59B43]/30"
                  >
                    {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} aria-hidden />}
                    {submitting ? (uploadStatus || 'Submitting Review...') : !policyChecked ? 'Checking Availability...' : 'Submit Trek Review'}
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

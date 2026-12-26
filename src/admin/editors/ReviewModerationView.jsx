import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BadgeCheck,
  Bus,
  Camera,
  CarFront,
  Compass,
  Eye,
  EyeOff,
  FileSearch,
  Home,
  MessageSquare,
  Plus,
  QrCode,
  ShieldAlert,
  Star,
  Utensils
} from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import {
  DEFAULT_TREK_LEADERS,
  DELETE_REVIEW_REASONS,
  MODERATION_DECISIONS,
  NOT_PUBLIC_REASONS,
  adminAddEditorialTestimonial,
  adminDeleteReview,
  adminSetReviewLoginRequirement,
  adminUpdateReviewCertificateDetails,
  adminVerifyReviewStatus,
  attachAdminReviewPhotoUrls,
  describeModerationResult,
  fetchAdminReviewOverview,
  fetchDeletedReviewsAudit,
  fetchPublicTrekLeaders,
  fetchReviewSubmissionPolicy,
  moderateReview,
  moderateReviewPhotos,
  setReviewTrek,
  validateReviewInput
} from '../../lib/reviews.js';
import {
  REVIEW_STATUS_LABELS,
  buildFullReviewsWorkbook,
  computeCategoryAverage,
  describeReviewVerificationTiers
} from '../../lib/reviewCompliance.js';
import { triggerXlsxDownload } from '../../lib/xlsxExport.js';
import AdminDialog from './AdminDialog.jsx';
import ImageLightbox from '../../components/ImageLightbox.jsx';
import ReviewQrAndExportPanel from './ReviewQrAndExportPanel.jsx';
import {
  useTable,
  EditorShell,
  LiveBadge,
  Field,
  TextInput,
  TextArea,
  Select,
  Button,
  EmptyState,
  toast
} from './_shared.jsx';

const PAGE = 25;
const MODERATOR_ROLES = ['super_admin', 'content_admin'];

const CATEGORY_TABS = [
  { id: 'all', label: 'All Reviews', icon: MessageSquare },
  { id: 'overall', label: 'Overall Trek', icon: Star },
  { id: 'homestay', label: 'Homestay', icon: Home },
  { id: 'bus', label: 'Bus / Tempo', icon: Bus },
  { id: 'jeep', label: 'Jeep / Local', icon: CarFront },
  { id: 'trek_leader', label: 'Trek Leaders', icon: Compass },
  { id: 'food', label: 'Food', icon: Utensils },
  { id: 'deleted_audit', label: 'Deleted (Audit)', icon: ShieldAlert },
  { id: 'qr_export', label: 'Leader QR & Certificates', icon: QrCode }
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'needs_clarification', label: 'Needs clarification' },
  { value: 'changes_requested', label: 'Changes requested (legacy)' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'archived', label: 'Archived' },
  { value: 'deleted', label: 'Deleted (soft-deleted)' }
];

const SOURCE_OPTIONS = [
  { value: 'all', label: 'All sources' },
  { value: 'customer', label: 'Customer (authenticated)' },
  { value: 'guest', label: 'Customer / Guest (open link)' },
  { value: 'editorial', label: 'Editorial / legacy' }
];

const RATING_OPTIONS = [
  { value: 'all', label: 'All ratings' },
  { value: '5', label: '5 stars' },
  { value: '4', label: '4 stars' },
  { value: '3', label: '3 stars' },
  { value: '2', label: '2 stars' },
  { value: '1', label: '1 star' }
];

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'highest', label: 'Highest rating' },
  { value: 'lowest', label: 'Lowest rating' }
];

const STATUS_STYLE = {
  pending: 'bg-amber-500/15 text-amber-200 border-amber-400/30',
  needs_clarification: 'bg-sky-500/15 text-sky-200 border-sky-400/30',
  changes_requested: 'bg-sky-500/15 text-sky-200 border-sky-400/30',
  approved: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30',
  rejected: 'bg-red-500/15 text-red-200 border-red-400/30',
  archived: 'bg-slate-500/15 text-slate-300 border-slate-400/30',
  deleted: 'bg-rose-950/60 text-rose-200 border-rose-500/40'
};

function availableDecisions(r) {
  const isCustomer = r.source === 'customer';
  const isTraveller = isCustomer || r.source === 'guest';
  const list = [];
  if (r.moderation_status !== 'approved') list.push('approve');
  // Editorial testimonial with written permission on file: record it and approve in one step.
  if (!isTraveller && !r.permission_granted && r.moderation_status !== 'approved') list.push('approve_with_offline_permission');
  if (r.moderation_status === 'approved' && r.permission_granted && !r.is_published) list.push('publish');
  if (r.is_published) list.push('unpublish');
  if (isTraveller && r.moderation_status !== 'rejected' && r.moderation_status !== 'needs_clarification') list.push('needs_clarification');
  if (r.moderation_status !== 'rejected') list.push('reject');
  if (r.moderation_status !== 'archived') list.push('archive');
  if (r.permission_granted) list.push('revoke_permission');
  if (!isTraveller && !r.permission_granted) list.push('record_offline_permission');
  return list;
}

function fmtAvg(v) {
  return v !== null && v !== undefined && Number.isFinite(Number(v)) ? `${Number(v).toFixed(2)} / 5` : '—';
}

function scoreLabel(v) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? `${n}/5` : 'N/A';
}

/**
 * Review moderation & provider analytics. All decisions run through
 * moderate_trek_review(), admin_moderate_review_photos(), and
 * admin_delete_trek_review(), which enforce role + MFA and write audit_log.
 */
export default function ReviewModerationView({ embedded = false }) {
  const { roleKey, can } = useAdminControl();
  // Legacy roles keep access; permission tiers (e.g. "admin") get it through reviews.moderate.
  const canModerate = MODERATOR_ROLES.includes(roleKey) || Boolean(can?.('reviews.moderate'));
  const canPublish = MODERATOR_ROLES.includes(roleKey) || Boolean(can?.('reviews.publish'));
  const { rows, loading, error, reload } = useTable('testimonials', { order: 'created_at', ascending: false });
  const treks = useTable('treks', { select: 'id, name', order: 'name' });
  const homestays = useTable('homestays', { select: 'id, name', order: 'name' });

  const [leaders, setLeaders] = useState(DEFAULT_TREK_LEADERS);
  const [serverOverview, setServerOverview] = useState(null);
  const [deletedAudit, setDeletedAudit] = useState([]);
  const [deletedAuditLoading, setDeletedAuditLoading] = useState(false);
  const [deletedAuditError, setDeletedAuditError] = useState('');

  const [activeTab, setActiveTab] = useState('all');
  const [status, setStatus] = useState('pending');
  const [source, setSource] = useState('all');
  const [ratingFilter, setRatingFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('newest');
  const [trekId, setTrekId] = useState('all');
  const [homestayFilter, setHomestayFilter] = useState('all');
  const [leaderFilter, setLeaderFilter] = useState('all');
  const [busFilter, setBusFilter] = useState('all');
  const [jeepFilter, setJeepFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);

  const [busyId, setBusyId] = useState(null);
  const [reasonDialog, setReasonDialog] = useState(null); // { review, decision | 'delete' }
  const [adding, setAdding] = useState(null);
  const [trekDialog, setTrekDialog] = useState(null);
  const [detailDialog, setDetailDialog] = useState(null);
  const [detailPhotos, setDetailPhotos] = useState([]);
  const [detailPhotosLoading, setDetailPhotosLoading] = useState(false);
  const [detailPhotoViewer, setDetailPhotoViewer] = useState(null);
  const [reviewPolicy, setReviewPolicy] = useState({ require_customer_login_for_reviews: false, server_configured: false, updated_at: null });
  const [policyBusy, setPolicyBusy] = useState(false);
  const [verifyDraft, setVerifyDraft] = useState({ identity_verified: false, participation_verified: false, internal_moderation_notes: '' });
  const [certDraft, setCertDraft] = useState({ certificate_full_name: '', certificate_approval_status: 'pending', reason: '' });
  const [detailSaveBusy, setDetailSaveBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchReviewSubmissionPolicy().then((p) => {
      if (alive && p) setReviewPolicy(p);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!detailDialog) return;
    setVerifyDraft({
      identity_verified: Boolean(detailDialog.identity_verified),
      participation_verified: Boolean(detailDialog.participation_verified || detailDialog.is_verified),
      internal_moderation_notes: detailDialog.internal_moderation_notes || ''
    });
    setCertDraft({
      certificate_full_name: detailDialog.certificate_full_name || '',
      certificate_approval_status: detailDialog.certificate_approval_status || 'pending',
      reason: ''
    });
  }, [detailDialog]);

  useEffect(() => {
    fetchPublicTrekLeaders().then((list) => {
      if (Array.isArray(list) && list.length) setLeaders(list);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    fetchAdminReviewOverview().then((ov) => {
      if (alive && ov && typeof ov === 'object') setServerOverview(ov);
    }).catch(() => {});
    return () => { alive = false; };
  }, [rows]);

  useEffect(() => {
    if (!detailDialog) {
      setDetailPhotos([]);
      setDetailPhotosLoading(false);
      setDetailPhotoViewer(null);
      return;
    }
    let alive = true;
    const hasPaths = Array.isArray(detailDialog.photo_paths) && detailDialog.photo_paths.length > 0;
    setDetailPhotosLoading(hasPaths);
    attachAdminReviewPhotoUrls([detailDialog]).then(([enriched]) => {
      if (alive) setDetailPhotos(Array.isArray(enriched?.signed_photos) ? enriched.signed_photos : []);
    }).catch(() => {
      if (alive) setDetailPhotos([]);
    }).finally(() => {
      if (alive) setDetailPhotosLoading(false);
    });
    return () => { alive = false; };
  }, [detailDialog]);

  const trekName = useMemo(() => Object.fromEntries((treks.rows || []).map((t) => [t.id, t.name])), [treks.rows]);

  // Distinct provider options pulled cleanly from real tables + existing review records (never fabricated)
  const homestayOptions = useMemo(() => {
    const map = new Map();
    for (const h of homestays.rows || []) {
      if (h?.name) map.set(h.name.toLowerCase(), h.name);
    }
    for (const r of rows) {
      if (r.homestay_name) map.set(r.homestay_name.toLowerCase(), r.homestay_name);
    }
    return [
      { value: 'all', label: 'All homestays' },
      ...Array.from(map.values()).sort().map((n) => ({ value: n, label: n }))
    ];
  }, [homestays.rows, rows]);

  const busOptions = useMemo(() => {
    const set = new Set(rows.map((r) => r.bus_provider_name || r.bus_provider).filter(Boolean));
    return [{ value: 'all', label: 'All bus / tempo providers' }, ...Array.from(set).sort().map((n) => ({ value: n, label: n }))];
  }, [rows]);

  const jeepOptions = useMemo(() => {
    const set = new Set(rows.map((r) => r.jeep_provider_name || r.jeep_provider).filter(Boolean));
    return [{ value: 'all', label: 'All jeep / local providers' }, ...Array.from(set).sort().map((n) => ({ value: n, label: n }))];
  }, [rows]);

  const leaderOptions = useMemo(() => {
    const map = new Map();
    for (const l of leaders) {
      if (l?.display_name) map.set(l.display_name.toLowerCase(), l.display_name);
    }
    for (const r of rows) {
      if (r.trek_leader_name) map.set(r.trek_leader_name.toLowerCase(), r.trek_leader_name);
    }
    return [
      { value: 'all', label: 'All trek leaders' },
      ...Array.from(map.values()).map((n) => ({ value: n, label: n }))
    ];
  }, [leaders, rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (activeTab === 'homestay' && !(r.homestay_rating || r.homestay_name || r.homestay_feedback)) return false;
      if (activeTab === 'bus' && !(r.bus_rating || r.bus_provider_name || r.bus_provider || r.bus_feedback)) return false;
      if (activeTab === 'jeep' && !(r.jeep_rating || r.jeep_provider_name || r.jeep_provider || r.jeep_feedback)) return false;
      if (activeTab === 'trek_leader' && !(r.trek_leader_rating || r.trek_leader_name || r.trek_leader_id || r.trek_leader_feedback)) return false;
      if (activeTab === 'food' && !(r.food_rating || r.food_feedback)) return false;

      if (status === 'all') {
        if (r.moderation_status === 'deleted') return false;
      } else if (r.moderation_status !== status) {
        return false;
      }
      if (source === 'customer' && r.source !== 'customer') return false;
      if (source === 'guest' && r.source !== 'guest') return false;
      if (source === 'editorial' && (r.source === 'customer' || r.source === 'guest')) return false;
      if (ratingFilter !== 'all' && Number(r.rating) !== Number(ratingFilter)) return false;
      if (trekId !== 'all' && r.trek_id !== trekId) return false;

      if (activeTab === 'homestay' && homestayFilter !== 'all' && String(r.homestay_name || '').toLowerCase() !== homestayFilter.toLowerCase()) return false;
      if (activeTab === 'trek_leader' && leaderFilter !== 'all' && String(r.trek_leader_name || '').toLowerCase() !== leaderFilter.toLowerCase()) return false;
      if (activeTab === 'bus' && busFilter !== 'all' && String(r.bus_provider_name || r.bus_provider || '').toLowerCase() !== busFilter.toLowerCase()) return false;
      if (activeTab === 'jeep' && jeepFilter !== 'all' && String(r.jeep_provider_name || r.jeep_provider || '').toLowerCase() !== jeepFilter.toLowerCase()) return false;

      const dStr = String(r.review_date || r.submitted_at || r.created_at || '').slice(0, 10);
      if (dateFrom && dStr && dStr < dateFrom) return false;
      if (dateTo && dStr && dStr > dateTo) return false;

      if (q) {
        const mappedTrek = r.trek_id ? (trekName[r.trek_id] || '') : '';
        const hay = `${r.reviewer_name} ${r.private_traveller_name || ''} ${r.submitter_email || ''} ${r.body || ''} ${r.overall_review || ''} ${r.enjoyed_most || ''} ${r.could_improve || ''} ${r.trek_id || ''} ${r.trek_name || ''} ${mappedTrek} ${r.batch_label || ''} ${r.homestay_name || ''} ${r.trek_leader_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      if (sortOrder === 'highest') return (Number(b.rating) || 0) - (Number(a.rating) || 0);
      if (sortOrder === 'lowest') return (Number(a.rating) || 0) - (Number(b.rating) || 0);
      const ta = new Date(a.submitted_at || a.created_at || a.review_date || 0).getTime() || 0;
      const tb = new Date(b.submitted_at || b.created_at || b.review_date || 0).getTime() || 0;
      return sortOrder === 'oldest' ? ta - tb : tb - ta;
    });
  }, [rows, activeTab, status, source, ratingFilter, sortOrder, trekId, homestayFilter, leaderFilter, busFilter, jeepFilter, dateFrom, dateTo, query, trekName]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE));
  const visible = filtered.slice(page * PAGE, page * PAGE + PAGE);

  const counts = useMemo(() => rows.reduce((acc, r) => {
    acc[r.moderation_status] = (acc[r.moderation_status] || 0) + 1;
    return acc;
  }, {}), [rows]);

  // Overview metrics (prefers server aggregate RPC when available, falls back to local computation)
  const overview = useMemo(() => {
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const local = {
      total_reviews: rows.length,
      pending_reviews: counts.pending || 0,
      approved_reviews: counts.approved || 0,
      rejected_reviews: counts.rejected || 0,
      deleted_reviews: 0,
      overall_avg: computeCategoryAverage(rows, 'rating').average,
      homestay_avg: computeCategoryAverage(rows, 'homestay_rating').average,
      bus_avg: computeCategoryAverage(rows, 'bus_rating').average,
      jeep_avg: computeCategoryAverage(rows, 'jeep_rating').average,
      leader_avg: computeCategoryAverage(rows, 'trek_leader_rating').average,
      food_avg: computeCategoryAverage(rows, 'food_rating').average,
      new_last_24h: rows.filter((r) => new Date(r.submitted_at || r.created_at || 0).getTime() >= dayAgo).length,
      awaiting_photo_approval: rows.filter((r) => Array.isArray(r.photo_paths) && r.photo_paths.length > 0 && r.photo_moderation_status === 'pending').length
    };
    return serverOverview ? { ...local, ...serverOverview } : local;
  }, [rows, counts, serverOverview]);

  // Active tab filtered category average (updates dynamically as homestay/leader/bus/jeep filter changes)
  const activeTabMetric = useMemo(() => {
    const fieldMap = {
      overall: 'rating',
      homestay: 'homestay_rating',
      bus: 'bus_rating',
      jeep: 'jeep_rating',
      trek_leader: 'trek_leader_rating',
      food: 'food_rating'
    };
    const field = fieldMap[activeTab];
    if (!field) return null;
    return computeCategoryAverage(filtered, field);
  }, [activeTab, filtered]);

  async function loadDeletedAudit() {
    setDeletedAuditLoading(true);
    setDeletedAuditError('');
    try {
      const items = await fetchDeletedReviewsAudit();
      setDeletedAudit(Array.isArray(items) ? items : []);
    } catch (err) {
      setDeletedAudit([]);
      setDeletedAuditError(err?.message || 'Could not load deleted review audit history.');
    } finally {
      setDeletedAuditLoading(false);
    }
  }

  useEffect(() => {
    if (activeTab === 'deleted_audit') loadDeletedAudit();
  }, [activeTab]);

  async function refreshAll() {
    reload();
    fetchAdminReviewOverview().then((ov) => {
      if (ov && typeof ov === 'object') setServerOverview(ov);
    }).catch(() => {});
    if (activeTab === 'deleted_audit') loadDeletedAudit();
  }

  async function runDecision(review, decision, reason) {
    setBusyId(review.id);
    try {
      const res = await moderateReview(review.id, decision, reason);
      const { kind, message } = describeModerationResult(res, MODERATION_DECISIONS[decision].label);
      toast(message, kind);
      setReasonDialog(null);
      refreshAll();
    } catch (err) {
      const msg = String(err?.message || '');
      toast(/Unknown moderation decision/i.test(msg)
        ? 'This action needs database step 45/96 installed on this environment.'
        : msg || 'Moderation failed', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function runPhotoDecision(review, photoStatus) {
    setBusyId(review.id);
    try {
      await moderateReviewPhotos(review.id, photoStatus, `Photo ${photoStatus} via admin panel`);
      toast(`Review photos marked ${photoStatus}.`);
      setDetailDialog((prev) => (prev && prev.id === review.id ? { ...prev, photo_moderation_status: photoStatus } : prev));
      refreshAll();
    } catch (err) {
      toast(err?.message || 'Photo moderation failed.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function runSetTrek(review, nextTrekId, reason) {
    setBusyId(review.id);
    try {
      const res = await setReviewTrek(review.id, nextTrekId, reason);
      toast(res.unchanged ? 'Trek unchanged.' : `Trek updated to ${res.trek_name || 'no specific trek'} and logged.`);
      setTrekDialog(null);
      refreshAll();
    } catch (err) {
      toast(err?.message || 'Could not change the trek', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function runDelete(review, reason) {
    setBusyId(review.id);
    try {
      const res = await adminDeleteReview(review.id, reason);
      toast(
        res?.soft_deleted
          ? 'Review removed from public view, soft-deleted with audit history, and 24-hour cooldown cleared.'
          : res?.cooldown_cleared
            ? 'Review deleted, audit logged, and 24-hour account cooldown cleared.'
            : 'Review deleted and audit logged.'
      );
      setReasonDialog(null);
      if (detailDialog?.id === review.id) setDetailDialog(null);
      refreshAll();
    } catch (err) {
      toast(err?.message || 'Delete failed', 'error');
      if (err?.code === 'REVIEW_NOT_FOUND') {
        setReasonDialog(null);
        if (detailDialog?.id === review.id) setDetailDialog(null);
        refreshAll();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleLoginRequirement() {
    if (!canModerate) return;
    setPolicyBusy(true);
    try {
      const next = !reviewPolicy.require_customer_login_for_reviews;
      await adminSetReviewLoginRequirement(
        next,
        next
          ? 'Admin enabled customer sign-in requirement for reviews'
          : 'Admin opened reviews for direct customer submission without mandatory sign-in'
      );
      setReviewPolicy((p) => ({ ...p, require_customer_login_for_reviews: next, server_configured: true, updated_at: new Date().toISOString() }));
      toast(next ? 'Reviews now require customer sign-in before submitting.' : 'Reviews are now open for direct submission on /review.');
    } catch (err) {
      toast(err?.message || 'Could not update review login policy.', 'error');
    } finally {
      setPolicyBusy(false);
    }
  }

  function handleExportFullXlsx() {
    const targetRows = filtered.length ? filtered : (rows || []);
    if (!targetRows.length) return toast('No reviews match the current filters to export.', 'warning');
    const wb = buildFullReviewsWorkbook(targetRows, { trekNames: trekName, includeEmail: true });
    triggerXlsxDownload(wb, `anthariksha-reviews-${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast(`Exported ${targetRows.length} review record${targetRows.length === 1 ? '' : 's'} as Excel (.xlsx).`);
  }

  async function saveDetailVerification() {
    if (!detailDialog || !canModerate) return;
    setDetailSaveBusy(true);
    try {
      await adminVerifyReviewStatus({
        reviewId: detailDialog.id,
        identityVerified: verifyDraft.identity_verified,
        participationVerified: verifyDraft.participation_verified,
        internalNotes: verifyDraft.internal_moderation_notes
      });
      toast('Verification status & internal notes saved.');
      setDetailDialog((d) => (d ? { ...d, ...verifyDraft, is_verified: verifyDraft.participation_verified } : null));
      refreshAll();
    } catch (err) {
      toast(err?.message || 'Could not update verification tier.', 'error');
    } finally {
      setDetailSaveBusy(false);
    }
  }

  async function saveDetailCertificate() {
    if (!detailDialog || !canModerate) return;
    setDetailSaveBusy(true);
    try {
      const res = await adminUpdateReviewCertificateDetails({
        reviewId: detailDialog.id,
        certificateName: certDraft.certificate_full_name,
        approvalStatus: certDraft.certificate_approval_status,
        reason: certDraft.reason || 'Admin reviewed certificate eligibility and spelling'
      });
      toast('Certificate display name & approval status audited and saved.');
      setDetailDialog((d) => (d ? {
        ...d,
        certificate_full_name: res.certificate_full_name ?? certDraft.certificate_full_name,
        certificate_approval_status: res.certificate_approval_status ?? certDraft.certificate_approval_status
      } : null));
      setCertDraft((c) => ({ ...c, reason: '' }));
      refreshAll();
    } catch (err) {
      toast(err?.message || 'Could not update certificate details.', 'error');
    } finally {
      setDetailSaveBusy(false);
    }
  }

  function onDecision(review, decision) {
    if (decision === 'delete' || MODERATION_DECISIONS[decision].needsReason) {
      setReasonDialog({ review, decision });
      return;
    }
    runDecision(review, decision, null);
  }

  const body = (
    <>
      {!canModerate && (
        <div className="mb-5 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-100 flex gap-2">
          <ShieldAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
          Your role ({roleKey.replace(/_/g, ' ')}) can view reviews but only authorized moderators can approve, delete, or issue QR tokens.
        </div>
      )}

      {/* Server-Enforced Review Access Policy & Structured .XLSX Export */}
      <div className="mb-5 rounded-2xl border border-cream/15 bg-cream/[0.03] p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] uppercase tracking-[0.14em] text-[#E6C265] font-semibold">
            Review Submission Access Policy (Server-Enforced)
          </div>
          <p className="text-xs text-cream/75 mt-1 max-w-2xl">
            {reviewPolicy.require_customer_login_for_reviews
              ? 'Customer Login Required (ON): /review requires sign-in or registration before submission while preserving draft input.'
              : 'Open Direct Submission (OFF): Customers can submit /review directly without forced sign-in or mandatory website booking check.'}
            {!reviewPolicy.server_configured && ' (Default open mode — execute Step 98 SQL to persist server toggle.)'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {canModerate && (
            <Button
              variant={reviewPolicy.require_customer_login_for_reviews ? 'primary' : 'ghost'}
              onClick={handleToggleLoginRequirement}
              loading={policyBusy}
              disabled={policyBusy}
              data-testid="toggle-review-login-policy"
            >
              {reviewPolicy.require_customer_login_for_reviews
                ? 'Require customer login for reviews: ON'
                : 'Require customer login for reviews: OFF'}
            </Button>
          )}
          <Button variant="ghost" onClick={handleExportFullXlsx} data-testid="export-reviews-xlsx">
            Export All Reviews (.XLSX)
          </Button>
        </div>
      </div>

      {/* A. Overview Dashboard */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mb-5">
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-[0.14em] text-cream/50">Total / New 24h</div>
          <div className="mt-0.5 text-lg font-bold text-cream">{overview.total_reviews} <span className="text-xs font-normal text-amber-300">(+{overview.new_last_24h || 0})</span></div>
        </div>
        <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-[0.14em] text-amber-200/80">Pending Queue</div>
          <div className="mt-0.5 text-lg font-bold text-amber-100">{overview.pending_reviews}</div>
        </div>
        <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-[0.14em] text-emerald-200/80">Approved / Rejected</div>
          <div className="mt-0.5 text-lg font-bold text-emerald-100">{overview.approved_reviews} <span className="text-xs font-normal text-red-200">/ {overview.rejected_reviews}</span></div>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-[0.14em] text-cream/50">Deleted (Audit)</div>
          <div className="mt-0.5 text-lg font-bold text-cream/85">{overview.deleted_reviews ?? 0}</div>
        </div>
        <div className="rounded-xl border border-cream/10 bg-cream/[0.03] px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-[0.14em] text-cream/50">Overall Avg</div>
          <div className="mt-0.5 text-lg font-bold text-amber-300">{fmtAvg(overview.overall_avg)}</div>
        </div>
        <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-2.5">
          <div className="text-[10px] uppercase tracking-[0.14em] text-sky-200/80">Photos Pending</div>
          <div className="mt-0.5 text-lg font-bold text-sky-100">{overview.awaiting_photo_approval ?? 0}</div>
        </div>
      </div>

      {/* Category averages strip */}
      <div className="flex flex-wrap items-center gap-2 mb-5 text-[11px] text-cream/75">
        <span className="text-[10px] font-bold uppercase tracking-wider text-cream/50 mr-1">Internal Queue Averages (All Statuses):</span>
        <span className="rounded-full border border-cream/15 bg-cream/[0.03] px-3 py-1">Homestay avg: <strong className="text-cream">{fmtAvg(overview.homestay_avg)}</strong></span>
        <span className="rounded-full border border-cream/15 bg-cream/[0.03] px-3 py-1">Bus avg: <strong className="text-cream">{fmtAvg(overview.bus_avg)}</strong></span>
        <span className="rounded-full border border-cream/15 bg-cream/[0.03] px-3 py-1">Jeep avg: <strong className="text-cream">{fmtAvg(overview.jeep_avg)}</strong></span>
        <span className="rounded-full border border-cream/15 bg-cream/[0.03] px-3 py-1">Trek Leader avg: <strong className="text-cream">{fmtAvg(overview.leader_avg)}</strong></span>
        <span className="rounded-full border border-cream/15 bg-cream/[0.03] px-3 py-1">Food avg: <strong className="text-cream">{fmtAvg(overview.food_avg)}</strong></span>
      </div>

      {/* B. Separate Category Tabs */}
      <div role="tablist" aria-label="Review category sections" className="flex flex-wrap gap-2 mb-6 border-b border-cream/10 pb-3">
        {CATEGORY_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => { setActiveTab(tab.id); setPage(0); }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition border ${
                active
                  ? 'bg-[#D4A843] text-[#091529] border-[#D4A843]'
                  : 'border-cream/15 bg-cream/[0.03] text-cream/75 hover:border-cream/40 hover:text-cream'
              }`}
            >
              <Icon size={13} aria-hidden /> {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'qr_export' ? (
        <ReviewQrAndExportPanel treks={treks.rows || []} canModerate={canModerate} />
      ) : activeTab === 'deleted_audit' ? (
        <div className="space-y-3" data-testid="deleted-reviews-audit-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-cream">Deleted Reviews &amp; Audit History</h3>
              <p className="text-xs text-cream/55">Tracks review ID, moderator actor, deletion reason, comment, and timestamp. Deleted reviews are never visible publicly.</p>
            </div>
            <Button variant="ghost" onClick={loadDeletedAudit} loading={deletedAuditLoading}>Refresh History</Button>
          </div>
          {deletedAuditLoading ? (
            <div className="text-xs text-cream/50" role="status">Loading deletion history…</div>
          ) : deletedAuditError ? (
            <div role="alert" className="rounded-xl border border-red-400/35 bg-red-500/10 p-4 text-xs text-red-200 flex flex-wrap items-center justify-between gap-2">
              <span>{deletedAuditError}</span>
              <Button variant="ghost" onClick={loadDeletedAudit}>Retry</Button>
            </div>
          ) : deletedAudit.length === 0 ? (
            <EmptyState>No deleted reviews recorded yet.</EmptyState>
          ) : (
            <ul className="space-y-2.5">
              {deletedAudit.map((entry, idx) => (
                <li key={`${entry.review_id}-${idx}`} className="rounded-xl border border-rose-500/25 bg-rose-950/20 p-4 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-rose-100 font-semibold">{entry.review_id}</span>
                    <span className="text-cream/55">{entry.deleted_at ? new Date(entry.deleted_at).toLocaleString('en-IN') : '—'}</span>
                  </div>
                  <div className="text-cream/85">
                    <strong>Reason:</strong> {entry.deletion_reason || '—'}
                    {entry.deletion_comment ? <span className="text-cream/65"> — {entry.deletion_comment}</span> : null}
                  </div>
                  <div className="text-cream/50 flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>Trek: {entry.trek_id ? (trekName[entry.trek_id] || entry.trek_id) : '—'}</span>
                    <span>Source: {entry.source || '—'}</span>
                    <span>Admin ID: <span className="font-mono">{entry.deleted_by || '—'}</span></span>
                    <span>Mode: {entry.mode === 'soft_deleted' ? 'Soft-deleted (retained for audit)' : 'Hard-deleted (audit log entry)'}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <>
          {/* Quick queue status counters */}
          <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Quick status filters">
            {[
              { id: 'pending', label: 'Pending', count: overview.pending_reviews ?? 0 },
              { id: 'approved', label: 'Approved', count: overview.approved_reviews ?? 0 },
              { id: 'rejected', label: 'Rejected', count: overview.rejected_reviews ?? 0 },
              { id: 'all', label: 'All active', count: overview.total_reviews ?? rows.filter((x) => x.moderation_status !== 'deleted').length }
            ].map((pill) => {
              const activePill = status === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={activePill}
                  onClick={() => { setStatus(pill.id); setPage(0); }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    activePill
                      ? 'border-cream bg-cream text-base'
                      : 'border-cream/15 bg-cream/[0.03] text-cream/80 hover:border-cream/40'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${activePill ? 'bg-base/15 text-base' : 'bg-cream/10 text-cream'}`}>{pill.count}</span>
                </button>
              );
            })}
          </div>

          {/* C. Dynamic Filtering per Category */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 mb-4">
            <Select value={status} onChange={(v) => { setStatus(v); setPage(0); }} options={STATUS_OPTIONS} aria-label="Filter by status" />
            <Select value={source} onChange={(v) => { setSource(v); setPage(0); }} options={SOURCE_OPTIONS} aria-label="Filter by source" />
            <Select value={ratingFilter} onChange={(v) => { setRatingFilter(v); setPage(0); }} options={RATING_OPTIONS} aria-label="Filter by rating" />
            <Select
              value={trekId}
              onChange={(v) => { setTrekId(v); setPage(0); }}
              options={[{ value: 'all', label: 'All treks' }, ...(treks.rows || []).map((t) => ({ value: t.id, label: t.name }))]}
              aria-label="Filter by trek"
            />
            <Select value={sortOrder} onChange={(v) => { setSortOrder(v); setPage(0); }} options={SORT_OPTIONS} aria-label="Sort reviews" />
            <TextInput value={query} onChange={(v) => { setQuery(v); setPage(0); }} placeholder="Search name, trek, batch…" aria-label="Search reviews" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-5">
            {activeTab === 'homestay' && (
              <Select value={homestayFilter} onChange={(v) => { setHomestayFilter(v); setPage(0); }} options={homestayOptions} aria-label="Filter by homestay" />
            )}
            {activeTab === 'trek_leader' && (
              <Select value={leaderFilter} onChange={(v) => { setLeaderFilter(v); setPage(0); }} options={leaderOptions} aria-label="Filter by trek leader" />
            )}
            {activeTab === 'bus' && (
              <Select value={busFilter} onChange={(v) => { setBusFilter(v); setPage(0); }} options={busOptions} aria-label="Filter by bus provider" />
            )}
            {activeTab === 'jeep' && (
              <Select value={jeepFilter} onChange={(v) => { setJeepFilter(v); setPage(0); }} options={jeepOptions} aria-label="Filter by jeep provider" />
            )}
            <TextInput type="date" value={dateFrom} onChange={(v) => { setDateFrom(v); setPage(0); }} aria-label="Filter from date" />
            <TextInput type="date" value={dateTo} onChange={(v) => { setDateTo(v); setPage(0); }} aria-label="Filter to date" />
          </div>

          {activeTabMetric && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4A843]/30 bg-[#091529]/60 px-4 py-2.5 text-xs">
              <span className="font-semibold text-cream">
                Filtered {CATEGORY_TABS.find((t) => t.id === activeTab)?.label} Summary
                {activeTab === 'homestay' && homestayFilter !== 'all' ? ` · ${homestayFilter}` : ''}
                {activeTab === 'trek_leader' && leaderFilter !== 'all' ? ` · ${leaderFilter}` : ''}
              </span>
              <span className="text-[#E6C265] font-bold">
                Average: {fmtAvg(activeTabMetric.average)} ({activeTabMetric.count} non-N/A rating{activeTabMetric.count === 1 ? '' : 's'})
              </span>
            </div>
          )}

          {loading ? (
            <div className="text-cream/50 text-sm" role="status">Loading reviews…</div>
          ) : error ? (
            <div role="alert" className="rounded-2xl border border-red-400/30 bg-red-500/10 p-5 text-sm text-red-200">
              {error}
              <div className="mt-3"><Button variant="ghost" onClick={refreshAll}>Retry</Button></div>
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState>No reviews match these filters.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {visible.map((r) => {
                const decisions = availableDecisions(r);
                const busy = busyId === r.id;
                const displayText = r.overall_review || r.body || '';
                const categorySnippet =
                  activeTab === 'homestay' ? r.homestay_feedback :
                    activeTab === 'bus' ? r.bus_feedback :
                      activeTab === 'jeep' ? r.jeep_feedback :
                        activeTab === 'trek_leader' ? r.trek_leader_feedback :
                          activeTab === 'food' ? r.food_feedback : '';

                return (
                  <li key={r.id} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-semibold text-cream">
                            {r.private_traveller_name ? `${r.private_traveller_name} ` : ''}
                            <span className="text-xs font-normal text-cream/60">
                              (Public: {r.public_name_consent ? r.reviewer_name : 'Anonymous'})
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-0.5 text-amber-300" aria-label={`${r.rating} out of 5`}>
                            {[1, 2, 3, 4, 5].map((i) => (
                              <Star key={i} size={12} fill={i <= r.rating ? 'currentColor' : 'none'} strokeWidth={1.5} aria-hidden />
                            ))}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full border text-[10px] uppercase tracking-[0.12em] ${STATUS_STYLE[r.moderation_status] || 'border-cream/20 text-cream/60'}`}>
                            {REVIEW_STATUS_LABELS[r.moderation_status] || String(r.moderation_status).replace(/_/g, ' ')}
                          </span>
                          {describeReviewVerificationTiers(r).map((tier) => (
                            <span
                              key={tier}
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                                tier === 'Participation-verified'
                                  ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
                                  : tier === 'Identity-verified'
                                    ? 'border-sky-400/30 bg-sky-500/15 text-sky-200'
                                    : tier === 'Admin-approved'
                                      ? 'border-[#D4A843]/40 bg-[#D4A843]/15 text-[#F0C75E]'
                                      : 'border-cream/15 bg-cream/5 text-cream/70'
                              }`}
                            >
                              {tier === 'Participation-verified' && <BadgeCheck size={10} aria-hidden />}
                              {tier}
                            </span>
                          ))}
                          {r.certificate_email && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#E6C265]">
                              <Award size={12} aria-hidden /> Cert requested
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-cream/55 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span>
                            Trek: <span className="text-cream/80">{r.trek_id ? (trekName[r.trek_id] || r.trek_id) : 'No specific trek'}</span>
                            {r.source === 'customer' && r.trek_id ? ' (from booking)' : ''}
                          </span>
                          {r.batch_label && <span>· Batch: <span className="text-cream/80">{r.batch_label}</span></span>}
                          {r.trek_leader_name && <span>· Leader: <span className="text-cream/80">{r.trek_leader_name}</span></span>}
                          {r.homestay_name && <span>· Homestay: <span className="text-cream/80">{r.homestay_name}</span></span>}
                          <span>· {r.review_date || r.submitted_at || r.created_at ? new Date(r.review_date || r.submitted_at || r.created_at).toLocaleDateString('en-IN') : ''}</span>
                          {canModerate && r.source !== 'customer' && (
                            <button type="button" className="underline underline-offset-2 hover:text-cream" onClick={() => setTrekDialog(r)} disabled={busy}>
                              Change trek
                            </button>
                          )}
                        </div>

                        {/* Service score pills */}
                        <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
                          <span className="rounded-md bg-cream/5 px-2 py-0.5 text-cream/75">Overall: {scoreLabel(r.rating)}</span>
                          <span className="rounded-md bg-cream/5 px-2 py-0.5 text-cream/75">Homestay: {scoreLabel(r.homestay_rating)}</span>
                          <span className="rounded-md bg-cream/5 px-2 py-0.5 text-cream/75">Bus: {scoreLabel(r.bus_rating)}</span>
                          <span className="rounded-md bg-cream/5 px-2 py-0.5 text-cream/75">Jeep: {scoreLabel(r.jeep_rating)}</span>
                          <span className="rounded-md bg-cream/5 px-2 py-0.5 text-cream/75">Leader: {scoreLabel(r.trek_leader_rating)}</span>
                          <span className="rounded-md bg-cream/5 px-2 py-0.5 text-cream/75">Food: {scoreLabel(r.food_rating)}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 text-[11px]">
                        <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border ${r.permission_granted ? 'border-emerald-400/30 text-emerald-200' : 'border-cream/15 text-cream/55'}`}>
                          {r.permission_granted ? 'Public consent: Yes' : 'Public consent: No'}
                        </span>
                        <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border ${r.public_name_consent ? 'border-emerald-400/30 text-emerald-200' : 'border-cream/15 text-cream/55'}`}>
                          {r.public_name_consent ? 'Show name' : 'Anonymous'}
                        </span>
                        {Array.isArray(r.photo_paths) && r.photo_paths.length > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full border border-sky-400/30 text-sky-200">
                            <Camera size={11} aria-hidden /> {r.photo_paths.length} photo(s) ({r.photo_moderation_status || 'pending'})
                          </span>
                        )}
                        <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border font-semibold ${
                          r.is_published && r.moderation_status === 'approved' && r.permission_granted
                            ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                            : r.moderation_status === 'approved' && !r.permission_granted
                              ? 'border-amber-400/40 bg-amber-500/15 text-amber-100'
                              : 'border-cream/15 text-cream/55'
                        }`}>
                          {r.is_published && r.moderation_status === 'approved' && r.permission_granted ? <Eye size={11} aria-hidden /> : <EyeOff size={11} aria-hidden />}
                          {r.is_published && r.moderation_status === 'approved' && r.permission_granted
                            ? 'Live Public'
                            : r.moderation_status === 'approved' && !r.permission_granted
                              ? 'Approved · Hidden (No Consent)'
                              : 'Not public'}
                        </span>
                      </div>
                    </div>

                    {categorySnippet ? (
                      <p className="mt-3 text-sm text-cream/85 leading-relaxed">
                        <span className="text-xs uppercase tracking-wider text-amber-300 mr-1.5">Category note:</span>
                        "{categorySnippet}"
                      </p>
                    ) : displayText ? (
                      <p className="mt-3 text-sm text-cream/80 leading-relaxed">"{displayText}"</p>
                    ) : (
                      <p className="mt-3 text-xs italic text-cream/45">No written overall comment provided (ratings-only submission).</p>
                    )}

                    {r.moderation_reason && (
                      <p className="mt-2 text-xs text-cream/50">Last note: {r.moderation_reason}</p>
                    )}

                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button variant="ghost" onClick={() => setDetailDialog(r)}>
                        <FileSearch size={13} aria-hidden /> Full details
                      </Button>
                      {canModerate || canPublish ? decisions.filter((d) => (d === 'publish' || d === 'unpublish' ? canPublish : canModerate)).map((d) => {
                        const isEditorialNoConsent = r.source !== 'customer' && r.source !== 'guest' && !r.permission_granted;
                        const variant =
                          d === 'reject' || d === 'revoke_permission'
                            ? 'danger'
                            : (d === 'approve_with_offline_permission' && isEditorialNoConsent) || d === 'publish'
                              ? 'primary'
                              : 'ghost';
                        return (
                          <Button
                            key={d}
                            variant={variant}
                            onClick={() => onDecision(r, d)}
                            loading={busy && !reasonDialog}
                            disabled={busy}
                            title={d === 'approve' && r.moderation_status === 'rejected' ? 'Reconsider and approve this rejected review' : undefined}
                          >
                            {d === 'approve' && r.moderation_status === 'rejected' ? 'Reconsider & Approve' : MODERATION_DECISIONS[d].label}
                          </Button>
                        );
                      }) : null}
                      {canModerate && (
                        <Button variant="danger" onClick={() => onDecision(r, 'delete')} disabled={busy}>Delete</Button>
                      )}
                    </div>

                    {r.moderation_status === 'pending' && !r.permission_granted && (
                      <p className="mt-2 text-[11px] text-amber-200/85">
                        {r.source === 'customer'
                          ? 'Heads-up: this reviewer has not allowed public display yet. Clicking Approve records approval while keeping the review private until the reviewer enables publishing in My Bookings.'
                          : r.source === 'guest'
                            ? 'Heads-up: guest submitted without publication consent. Clicking Approve keeps this review private permanently (guest reviews cannot receive offline admin permission).'
                            : 'Heads-up: no written permission recorded yet. Use “Approve & record written permission” to approve and publish in one audited step.'}
                      </p>
                    )}

                    {r.moderation_status === 'approved' && !r.is_published && (
                      <p className="mt-2 text-[11px] text-amber-200/80">
                        Approved but not public:{' '}
                        {!r.permission_granted
                          ? (r.source === 'customer'
                              ? NOT_PUBLIC_REASONS.reviewer_permission_missing
                              : r.source === 'guest'
                                ? 'the reviewer did not grant publication consent when submitting (guest reviews cannot receive offline admin permission)'
                                : `${NOT_PUBLIC_REASONS.written_permission_not_recorded}; use “Record written permission”`)
                          : !canPublish
                            ? NOT_PUBLIC_REASONS.publish_permission_missing
                            : NOT_PUBLIC_REASONS.unpublished}
                        .
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {pageCount > 1 && (
            <div className="mt-6 flex items-center justify-between text-xs text-cream/60">
              <Button variant="ghost" onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}>← Previous</Button>
              <span>Page {page + 1} of {pageCount} · {filtered.length} reviews</span>
              <Button variant="ghost" onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))} disabled={page >= pageCount - 1}>Next →</Button>
            </div>
          )}
        </>
      )}

      {/* Full Review Inspection & Photo Moderation Dialog */}
      {detailDialog && (
        <AdminDialog
          title={`Review Inspection · ${detailDialog.private_traveller_name || detailDialog.reviewer_name}`}
          onCancel={() => setDetailDialog(null)}
          maxWidthClass="max-w-2xl"
        >
          <div className="space-y-4 text-xs text-cream/80 min-w-0 break-words">
            <div className="grid sm:grid-cols-2 gap-3 rounded-xl border border-cream/10 bg-cream/[0.03] p-3">
              <div className="min-w-0 break-words"><strong>Private Traveller:</strong> {detailDialog.private_traveller_name || '—'}</div>
              <div className="min-w-0 break-words"><strong>Public Display Name:</strong> {detailDialog.public_name_consent ? detailDialog.reviewer_name : 'Anonymous (consent not checked)'}</div>
              <div className="min-w-0 break-words"><strong>Verification Tiers:</strong> {describeReviewVerificationTiers(detailDialog).join(' · ')}</div>
              <div className="min-w-0 break-all"><strong>Submitter Email:</strong> {detailDialog.submitter_email || detailDialog.certificate_email || '—'}</div>
              <div className="min-w-0 break-words"><strong>Trek / Participation Date:</strong> {detailDialog.trek_name || (detailDialog.trek_id ? (trekName[detailDialog.trek_id] || detailDialog.trek_id) : '—')} {detailDialog.participation_date || detailDialog.batch_label ? `(${detailDialog.participation_date || detailDialog.batch_label})` : ''}</div>
              <div className="min-w-0 break-words"><strong>Trek Leader:</strong> {detailDialog.trek_leader_name || '—'} ({scoreLabel(detailDialog.trek_leader_rating)})</div>
              <div><strong>Trek Exp / Transport:</strong> {scoreLabel(detailDialog.trek_experience_rating ?? detailDialog.rating)} · Transport {scoreLabel(detailDialog.transportation_rating ?? detailDialog.bus_rating)}</div>
              <div><strong>Coord / Safety:</strong> Coord {scoreLabel(detailDialog.coordination_rating)} · Safety {scoreLabel(detailDialog.safety_rating)}</div>
              <div><strong>Marketing Opt-In:</strong> {detailDialog.marketing_consent ? 'Yes (separate opt-in)' : 'No (default)'}</div>
              <div><strong>Consent Version / At:</strong> {detailDialog.consent_version || 'legacy'} · {detailDialog.consent_recorded_at ? new Date(detailDialog.consent_recorded_at).toLocaleString('en-IN') : '—'}</div>
            </div>

            {(detailDialog.enjoyed_most || detailDialog.could_improve) && (
              <div className="rounded-xl border border-cream/10 bg-cream/[0.02] p-3 space-y-1.5">
                {detailDialog.enjoyed_most && <div><strong>Enjoyed Most:</strong> {detailDialog.enjoyed_most}</div>}
                {detailDialog.could_improve && <div><strong>Could Improve:</strong> {detailDialog.could_improve}</div>}
              </div>
            )}

            <div className="space-y-2">
              <div className="font-bold uppercase tracking-wider text-cream/60">Written Feedback</div>
              <p><strong>Overall:</strong> {detailDialog.overall_review || detailDialog.body || '—'}</p>
              {detailDialog.homestay_feedback && <p><strong>Homestay:</strong> {detailDialog.homestay_feedback}</p>}
              {detailDialog.bus_feedback && <p><strong>Bus / Tempo:</strong> {detailDialog.bus_feedback}</p>}
              {detailDialog.jeep_feedback && <p><strong>Jeep / Local:</strong> {detailDialog.jeep_feedback}</p>}
              {detailDialog.trek_leader_feedback && <p><strong>Trek Leader:</strong> {detailDialog.trek_leader_feedback}</p>}
              {detailDialog.food_feedback && <p><strong>Food:</strong> {detailDialog.food_feedback}</p>}
              {detailDialog.general_suggestion && <p><strong>General Suggestion:</strong> {detailDialog.general_suggestion}</p>}
            </div>

            {(detailDialog.bus_subratings || detailDialog.homestay_subratings || detailDialog.jeep_subratings || detailDialog.trek_leader_subratings || detailDialog.food_subratings) && (
              <div>
                <div className="font-bold uppercase tracking-wider text-cream/60 mb-1">Sub-Ratings Breakdown</div>
                <pre className="rounded-xl bg-black/40 p-3 text-[11px] overflow-x-auto">
                  {JSON.stringify({
                    ...(Object.keys(detailDialog.homestay_subratings || {}).length ? { homestay: detailDialog.homestay_subratings } : {}),
                    ...(Object.keys(detailDialog.bus_subratings || {}).length ? { bus: detailDialog.bus_subratings } : {}),
                    ...(Object.keys(detailDialog.jeep_subratings || {}).length ? { jeep: detailDialog.jeep_subratings } : {}),
                    ...(Object.keys(detailDialog.trek_leader_subratings || {}).length ? { trek_leader: detailDialog.trek_leader_subratings } : {}),
                    ...(Object.keys(detailDialog.food_subratings || {}).length ? { food: detailDialog.food_subratings } : {})
                  }, null, 2)}
                </pre>
              </div>
            )}

            {Array.isArray(detailDialog.photo_paths) && detailDialog.photo_paths.length > 0 && (
              <div className="space-y-2 border-t border-cream/10 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>Uploaded Photos ({detailDialog.photo_paths.length})</strong> · Photo publish permission: {detailDialog.photo_permission_granted ? 'Granted' : 'NOT granted'} · Status: {detailDialog.photo_moderation_status || 'pending'}
                  </span>
                  {canModerate && (
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => runPhotoDecision(detailDialog, 'approved')} loading={busyId === detailDialog.id}>Approve Photos</Button>
                      <Button variant="danger" onClick={() => runPhotoDecision(detailDialog, 'rejected')} loading={busyId === detailDialog.id}>Reject Photos</Button>
                    </div>
                  )}
                </div>
                {detailPhotosLoading ? (
                  <div className="text-cream/55 py-2" role="status">Loading signed photo previews…</div>
                ) : detailPhotos.length === 0 ? (
                  <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 p-2.5 text-amber-100">
                    Photo preview links could not be signed (check private `review-photos` bucket policies).
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {detailPhotos.map((p, idx) => (
                      <button
                        key={p.path}
                        type="button"
                        onClick={() => setDetailPhotoViewer(idx)}
                        aria-label={`View review photo ${idx + 1} full screen`}
                        className="block rounded-lg overflow-hidden border border-cream/15 aspect-[4/3] bg-black/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-ember"
                      >
                        <img src={p.url} alt={`Submitted review attachment ${idx + 1}`} className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {canModerate && (
              <div className="rounded-xl border border-[#D4A843]/25 bg-[#D4A843]/[0.05] p-3 space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E6C265]">
                  Verification Tiers &amp; Internal Notes
                </div>
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={verifyDraft.identity_verified}
                      onChange={(e) => setVerifyDraft((d) => ({ ...d, identity_verified: e.target.checked }))}
                    />
                    <span>Identity-verified</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={verifyDraft.participation_verified}
                      onChange={(e) => setVerifyDraft((d) => ({ ...d, participation_verified: e.target.checked }))}
                    />
                    <span>Participation-verified</span>
                  </label>
                </div>
                <Field label="Internal Moderation Notes (never public)">
                  <TextArea
                    rows={2}
                    value={verifyDraft.internal_moderation_notes}
                    onChange={(v) => setVerifyDraft((d) => ({ ...d, internal_moderation_notes: v }))}
                    placeholder="Record verification check details or follow-up notes..."
                  />
                </Field>
                <div className="flex justify-end">
                  <Button variant="ghost" onClick={saveDetailVerification} loading={detailSaveBusy} disabled={detailSaveBusy}>
                    Save Verification &amp; Notes
                  </Button>
                </div>
              </div>
            )}

            {canModerate && (
              <div className="rounded-xl border border-emerald-400/20 bg-emerald-500/[0.04] p-3 space-y-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-200">
                  Certificate Display Name &amp; Approval (Audited)
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <Field label="Certificate Display Name (spell-check / edit)">
                    <TextInput
                      value={certDraft.certificate_full_name}
                      onChange={(v) => setCertDraft((c) => ({ ...c, certificate_full_name: v }))}
                      placeholder="Full name printed on certificate"
                    />
                  </Field>
                  <Field label="Certificate Eligibility Status">
                    <Select
                      value={certDraft.certificate_approval_status}
                      onChange={(v) => setCertDraft((c) => ({ ...c, certificate_approval_status: v }))}
                      options={[
                        { value: 'pending', label: 'Pending Review' },
                        { value: 'approved', label: 'Approved for Certificate' },
                        { value: 'rejected', label: 'Not Eligible / Rejected' }
                      ]}
                    />
                  </Field>
                </div>
                <Field label="Audit Reason (required when editing spelling)">
                  <TextInput
                    value={certDraft.reason}
                    onChange={(v) => setCertDraft((c) => ({ ...c, reason: v }))}
                    placeholder="e.g. Verified participant attendance; corrected surname spelling"
                  />
                </Field>
                <div className="flex justify-end">
                  <Button onClick={saveDetailCertificate} loading={detailSaveBusy} disabled={detailSaveBusy}>
                    Save Certificate Decision
                  </Button>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button variant="ghost" onClick={() => setDetailDialog(null)}>Close</Button>
            </div>
          </div>
        </AdminDialog>
      )}

      {detailPhotoViewer != null && detailPhotos[detailPhotoViewer] && (
        <ImageLightbox
          items={detailPhotos.map((p, idx) => ({
            src: p.url,
            alt: `Submitted review photo ${idx + 1}`,
            caption: `Review photo ${idx + 1} of ${detailPhotos.length}`,
            meta: detailDialog?.trek_name || (detailDialog?.trek_id ? (trekName[detailDialog.trek_id] || detailDialog.trek_id) : '')
          }))}
          index={detailPhotoViewer}
          onIndex={setDetailPhotoViewer}
          onClose={() => setDetailPhotoViewer(null)}
          labelId="admin-review-photo-lightbox"
        />
      )}

      {reasonDialog && (
        <ReasonDialog
          title={reasonDialog.decision === 'delete' ? 'Delete review (audited)' : MODERATION_DECISIONS[reasonDialog.decision].label}
          isDelete={reasonDialog.decision === 'delete'}
          destructive={['delete', 'reject', 'revoke_permission'].includes(reasonDialog.decision)}
          description={
            reasonDialog.decision === 'delete'
              ? 'Removes this review from public view, stores the deletion reason and moderator ID in the audit trail, and clears the traveller account’s 24-hour cooldown. Review ID: ' + reasonDialog.review.id
              : ['record_offline_permission', 'approve_with_offline_permission'].includes(reasonDialog.decision)
                ? 'Confirm you hold the reviewer’s written permission to publish, and say where it is recorded (e.g. "Email from reviewer, 2 Dec 2026").'
                : 'Your reason is stored with the review and in the audit log. Rejected reviews preserve the 24-hour cooldown unless explicitly deleted.'
          }
          busy={busyId === reasonDialog.review.id}
          onCancel={() => setReasonDialog(null)}
          onConfirm={(reason) => (reasonDialog.decision === 'delete'
            ? runDelete(reasonDialog.review, reason)
            : runDecision(reasonDialog.review, reasonDialog.decision, reason))}
        />
      )}

      {trekDialog && (
        <TrekDialog
          review={trekDialog}
          treks={treks.rows || []}
          busy={busyId === trekDialog.id}
          onCancel={() => setTrekDialog(null)}
          onConfirm={(nextTrekId, reason) => runSetTrek(trekDialog, nextTrekId, reason)}
        />
      )}

      {adding && (
        <AddEditorialDialog
          treks={treks.rows || []}
          onCancel={() => setAdding(null)}
          onSaved={() => { setAdding(null); refreshAll(); }}
        />
      )}
    </>
  );

  if (embedded) return body;
  return (
    <EditorShell
      title="Reviews, Ratings & QR Management"
      subtitle="Moderate booking-verified reviews across Overall, Homestay, Bus, Jeep, Trek Leader & Food categories, issue signed Trek Leader QR codes, and export certificate data."
      action={
        <div className="flex items-center gap-3">
          <LiveBadge />
          {canModerate && <Button onClick={() => setAdding(true)}><Plus size={14} aria-hidden /> Editorial testimonial</Button>}
        </div>
      }
    >
      {body}
    </EditorShell>
  );
}

function ReasonDialog({ title, description, destructive, isDelete = false, busy, onCancel, onConfirm }) {
  const [selectedCategory, setSelectedCategory] = useState(DELETE_REVIEW_REASONS[0]);
  const [reason, setReason] = useState('');
  const composed = isDelete
    ? (reason.trim() ? `${selectedCategory}: ${reason.trim()}` : selectedCategory)
    : reason.trim();
  const needsDetail = isDelete && selectedCategory === 'Other';
  const valid = (!needsDetail || reason.trim().length >= 5) && composed.length >= 5 && composed.length <= 500;
  return (
    <AdminDialog title={title} onCancel={onCancel} dismissible={!busy} maxWidthClass="max-w-md">
      <p className="text-xs text-cream/65 leading-relaxed">{description}</p>
      {isDelete && (
        <Field label="Deletion reason">
          <Select
            aria-label="Deletion reason"
            value={selectedCategory}
            onChange={setSelectedCategory}
            options={DELETE_REVIEW_REASONS.map((r) => ({ value: r, label: r }))}
          />
        </Field>
      )}
      <Field label={isDelete ? (needsDetail ? 'Explanation (required, 5–450 chars)' : 'Additional comment (optional)') : 'Reason (5–500 characters)'}>
        <TextArea
          rows={3}
          value={reason}
          onChange={setReason}
          maxLength={isDelete ? 450 : 500}
          placeholder={isDelete ? 'Optional note recorded with audit log…' : undefined}
          autoFocus={!isDelete}
        />
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button variant={destructive ? 'danger' : 'primary'} onClick={() => onConfirm(composed)} loading={busy} disabled={!valid || busy}>
          Confirm
        </Button>
      </div>
    </AdminDialog>
  );
}

function TrekDialog({ review, treks, busy, onCancel, onConfirm }) {
  const [trek, setTrek] = useState(review.trek_id || '');
  const [reason, setReason] = useState('');
  const valid = reason.trim().length >= 5 && reason.trim().length <= 500;
  return (
    <AdminDialog title="Change trek" onCancel={onCancel} dismissible={!busy} maxWidthClass="max-w-md">
      <p className="text-xs text-cream/65 leading-relaxed">
        For editorial testimonials only. The change, your reason and the previous trek are recorded in the audit log. If the testimonial is public it
        moves to the new trek's page straight away.
      </p>
      <Field label="Trek">
        <Select
          value={trek}
          onChange={setTrek}
          options={[{ value: '', label: 'No specific trek' }, ...treks.map((t) => ({ value: t.id, label: t.name }))]}
        />
      </Field>
      <Field label="Reason (5–500 characters)">
        <TextArea rows={2} value={reason} onChange={setReason} maxLength={500} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button onClick={() => onConfirm(trek, reason.trim())} loading={busy} disabled={!valid || busy}>Save trek</Button>
      </div>
    </AdminDialog>
  );
}

function AddEditorialDialog({ treks, onCancel, onSaved }) {
  const [draft, setDraft] = useState({ reviewer_name: '', trek_id: '', rating: 5, body: '', review_date: '' });
  const [busy, setBusy] = useState(false);

  async function save() {
    const problem = validateReviewInput({ rating: Number(draft.rating), body: draft.body, requireBody: true });
    if (problem) return toast(problem, 'error');
    if (draft.reviewer_name.trim().length < 2) return toast('Reviewer name is required.', 'error');
    setBusy(true);
    try {
      await adminAddEditorialTestimonial({
        reviewerName: draft.reviewer_name,
        trekId: draft.trek_id || null,
        rating: Number(draft.rating),
        body: draft.body,
        reviewDate: draft.review_date || null
      });
      toast('Editorial testimonial added as pending and private. Use “Approve & record written permission” to publish it.');
      onSaved();
    } catch (err) {
      toast(err?.message || 'Could not add testimonial', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminDialog title="Add editorial testimonial" onCancel={onCancel} dismissible={!busy}>
      <p className="text-xs text-cream/60">
        For feedback received outside the website (e.g. WhatsApp, email). It starts pending and private, and can be published only
        after you record the person's written permission.
      </p>
      <Field label="Reviewer name"><TextInput value={draft.reviewer_name} onChange={(v) => setDraft({ ...draft, reviewer_name: v })} maxLength={60} /></Field>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Trek">
          <Select
            value={draft.trek_id}
            onChange={(v) => setDraft({ ...draft, trek_id: v })}
            options={[{ value: '', label: 'No specific trek' }, ...treks.map((t) => ({ value: t.id, label: t.name }))]}
          />
        </Field>
        <Field label="Rating">
          <Select
            value={String(draft.rating)}
            onChange={(v) => setDraft({ ...draft, rating: Number(v) })}
            options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n === 1 ? '' : 's'}` }))}
          />
        </Field>
      </div>
      <Field label="Review date (optional)"><TextInput type="date" value={draft.review_date} onChange={(v) => setDraft({ ...draft, review_date: v })} /></Field>
      <Field label="Review text (10–1200 characters)"><TextArea rows={4} value={draft.body} onChange={(v) => setDraft({ ...draft, body: v.slice(0, 1200) })} /></Field>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button onClick={save} loading={busy}>Add as pending</Button>
      </div>
    </AdminDialog>
  );
}

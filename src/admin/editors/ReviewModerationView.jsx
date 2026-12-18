import { useMemo, useState } from 'react';
import { BadgeCheck, Eye, EyeOff, Plus, ShieldAlert, Star } from 'lucide-react';
import { platformClient } from '../../services/platform/platformClient.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { MODERATION_DECISIONS, NOT_PUBLIC_REASONS, adminDeleteReview, describeModerationResult, moderateReview, setReviewTrek, validateReviewInput } from '../../lib/reviews.js';
import AdminDialog from './AdminDialog.jsx';
import { useTable, EditorShell, LiveBadge, Field, TextInput, TextArea, Select, Button, EmptyState, toast } from './_shared.jsx';

const PAGE = 25;
const MODERATOR_ROLES = ['super_admin', 'content_admin'];

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'changes_requested', label: 'Changes requested' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' }
];
const SOURCE_OPTIONS = [
  { value: 'all', label: 'All sources' },
  { value: 'customer', label: 'Customer (booking-verified)' },
  { value: 'editorial', label: 'Editorial / legacy' }
];
const STATUS_STYLE = {
  pending: 'bg-amber-500/15 text-amber-200 border-amber-400/30',
  changes_requested: 'bg-sky-500/15 text-sky-200 border-sky-400/30',
  approved: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30',
  rejected: 'bg-red-500/15 text-red-200 border-red-400/30'
};

function availableDecisions(r) {
  const isCustomer = r.source === 'customer';
  const list = [];
  if (r.moderation_status !== 'approved') list.push('approve');
  // Editorial testimonial with written permission on file: record it and approve in one step.
  if (!isCustomer && !r.permission_granted && r.moderation_status !== 'approved') list.push('approve_with_offline_permission');
  if (r.moderation_status === 'approved' && r.permission_granted && !r.is_published) list.push('publish');
  if (r.is_published) list.push('unpublish');
  if (isCustomer && r.moderation_status !== 'rejected' && r.moderation_status !== 'changes_requested') list.push('request_changes');
  if (r.moderation_status !== 'rejected') list.push('reject');
  if (r.permission_granted) list.push('revoke_permission');
  if (!isCustomer && !r.permission_granted) list.push('record_offline_permission');
  return list;
}

/**
 * Review moderation. All decisions run through moderate_trek_review() /
 * admin_delete_trek_review(), which enforce role + MFA and write audit_log
 * (decision, reason, moderator, reviewer). Table writes from this screen are
 * limited to creating editorial testimonials, which start pending and private.
 */
export default function ReviewModerationView({ embedded = false }) {
  const { roleKey, can } = useAdminControl();
  // Legacy roles keep access; permission tiers (e.g. "admin") get it through reviews.moderate.
  const canModerate = MODERATOR_ROLES.includes(roleKey) || Boolean(can?.('reviews.moderate'));
  const { rows, loading, error, reload } = useTable('testimonials', { order: 'created_at', ascending: false });
  const treks = useTable('treks', { select: 'id, name', order: 'name' });

  const [status, setStatus] = useState('pending');
  const [source, setSource] = useState('all');
  const [trekId, setTrekId] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const [reasonDialog, setReasonDialog] = useState(null); // { review, decision | 'delete' }
  const [adding, setAdding] = useState(null);
  const [trekDialog, setTrekDialog] = useState(null); // review whose trek is being corrected

  const trekName = useMemo(() => Object.fromEntries((treks.rows || []).map((t) => [t.id, t.name])), [treks.rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (status !== 'all' && r.moderation_status !== status) return false;
      if (source === 'customer' && r.source !== 'customer') return false;
      if (source === 'editorial' && r.source === 'customer') return false;
      if (trekId !== 'all' && r.trek_id !== trekId) return false;
      if (q && !`${r.reviewer_name} ${r.body} ${r.trek_id}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rows, status, source, trekId, query]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE));
  const visible = filtered.slice(page * PAGE, page * PAGE + PAGE);
  const counts = useMemo(() => rows.reduce((acc, r) => {
    acc[r.moderation_status] = (acc[r.moderation_status] || 0) + 1;
    return acc;
  }, {}), [rows]);

  async function runDecision(review, decision, reason) {
    setBusyId(review.id);
    try {
      const res = await moderateReview(review.id, decision, reason);
      const { kind, message } = describeModerationResult(res, MODERATION_DECISIONS[decision].label);
      toast(message, kind);
      setReasonDialog(null);
      reload();
    } catch (err) {
      const msg = String(err?.message || '');
      toast(/Unknown moderation decision/i.test(msg)
        ? 'This action needs database step 45, which is not installed on this environment yet.'
        : msg || 'Moderation failed', 'error');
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
      reload();
    } catch (err) {
      toast(err?.message || 'Could not change the trek', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function runDelete(review, reason) {
    setBusyId(review.id);
    try {
      await adminDeleteReview(review.id, reason);
      toast('Review deleted and logged.');
      setReasonDialog(null);
      reload();
    } catch (err) {
      toast(err?.message || 'Delete failed', 'error');
    } finally {
      setBusyId(null);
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
          Your role ({roleKey.replace(/_/g, ' ')}) can view reviews but only super admins and content admins can moderate them.
        </div>
      )}

      <div className="flex flex-wrap gap-2 mb-4 text-[11px] uppercase tracking-[0.14em] text-cream/55">
        {STATUS_OPTIONS.slice(1).map((s) => (
          <span key={s.value} className={`px-2.5 py-1 rounded-full border ${STATUS_STYLE[s.value]}`}>{s.label}: {counts[s.value] || 0}</span>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <Select value={status} onChange={(v) => { setStatus(v); setPage(0); }} options={STATUS_OPTIONS} aria-label="Filter by status" />
        <Select value={source} onChange={(v) => { setSource(v); setPage(0); }} options={SOURCE_OPTIONS} aria-label="Filter by source" />
        <Select
          value={trekId}
          onChange={(v) => { setTrekId(v); setPage(0); }}
          options={[{ value: 'all', label: 'All treks' }, ...(treks.rows || []).map((t) => ({ value: t.id, label: t.name }))]}
          aria-label="Filter by trek"
        />
        <TextInput value={query} onChange={(v) => { setQuery(v); setPage(0); }} placeholder="Search name or text…" aria-label="Search reviews" />
      </div>

      {loading ? (
        <div className="text-cream/50 text-sm" role="status">Loading reviews…</div>
      ) : error ? (
        <div role="alert" className="rounded-2xl border border-red-400/30 bg-red-500/10 p-5 text-sm text-red-200">
          {error}
          <div className="mt-3"><Button variant="ghost" onClick={reload}>Retry</Button></div>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState>No reviews match these filters.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {visible.map((r) => {
            const decisions = availableDecisions(r);
            const busy = busyId === r.id;
            return (
              <li key={r.id} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-cream">{r.reviewer_name}</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-300" aria-label={`${r.rating} out of 5`}>
                        {[1, 2, 3, 4, 5].map((i) => (
                          <Star key={i} size={12} fill={i <= r.rating ? 'currentColor' : 'none'} strokeWidth={1.5} aria-hidden />
                        ))}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] uppercase tracking-[0.12em] ${STATUS_STYLE[r.moderation_status] || 'border-cream/20 text-cream/60'}`}>
                        {String(r.moderation_status).replace(/_/g, ' ')}
                      </span>
                      {r.source === 'customer' && r.is_verified && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300"><BadgeCheck size={12} aria-hidden /> Booking-verified</span>
                      )}
                      {r.source !== 'customer' && <span className="text-[11px] text-cream/50">Editorial</span>}
                    </div>
                    <div className="text-xs text-cream/50 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>
                        Trek: <span className="text-cream/75">{r.trek_id ? (trekName[r.trek_id] || `${r.trek_id} (not in trek list)`) : 'No specific trek'}</span>
                        {r.source === 'customer' && r.trek_id ? ' (from booking)' : ''}
                      </span>
                      <span>· {r.submitted_at || r.created_at ? new Date(r.submitted_at || r.created_at).toLocaleDateString('en-IN') : ''}</span>
                      {canModerate && r.source !== 'customer' && (
                        <button type="button" className="underline underline-offset-2 hover:text-cream" onClick={() => setTrekDialog(r)} disabled={busy}>
                          Change trek
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border ${r.permission_granted ? 'border-emerald-400/30 text-emerald-200' : 'border-cream/15 text-cream/55'}`}>
                      {r.permission_granted ? 'Permission granted' : 'No publication permission'}
                      {r.permission_source === 'offline_recorded' ? ' (offline)' : ''}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border ${r.is_published ? 'border-ember/40 text-ember' : 'border-cream/15 text-cream/55'}`}>
                      {r.is_published ? <Eye size={11} aria-hidden /> : <EyeOff size={11} aria-hidden />}
                      {r.is_published ? 'Public' : 'Not public'}
                    </span>
                  </div>
                </div>

                <p className="mt-3 text-sm text-cream/80 leading-relaxed">"{r.body}"</p>
                {r.moderation_reason && (
                  <p className="mt-2 text-xs text-cream/50">Last note: {r.moderation_reason}</p>
                )}

                {canModerate && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {decisions.map((d) => (
                      <Button
                        key={d}
                        variant={d === 'reject' || d === 'revoke_permission' ? 'danger' : 'ghost'}
                        onClick={() => onDecision(r, d)}
                        loading={busy && !reasonDialog}
                        disabled={busy}
                      >
                        {MODERATION_DECISIONS[d].label}
                      </Button>
                    ))}
                    <Button variant="danger" onClick={() => onDecision(r, 'delete')} disabled={busy}>Delete</Button>
                  </div>
                )}
                {r.moderation_status === 'approved' && !r.is_published && (
                  <p className="mt-2 text-[11px] text-amber-200/80">
                    Approved but not public:{' '}
                    {!r.permission_granted
                      ? (r.source === 'customer' ? NOT_PUBLIC_REASONS.reviewer_permission_missing : `${NOT_PUBLIC_REASONS.written_permission_not_recorded}; use “Record written permission”`)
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

      {reasonDialog && (
        <ReasonDialog
          title={reasonDialog.decision === 'delete' ? 'Delete review permanently' : MODERATION_DECISIONS[reasonDialog.decision].label}
          destructive={['delete', 'reject', 'revoke_permission'].includes(reasonDialog.decision)}
          description={
            reasonDialog.decision === 'delete'
              ? 'This permanently deletes the review. The deletion, your reason and the reviewer are recorded in the audit log.'
              : ['record_offline_permission', 'approve_with_offline_permission'].includes(reasonDialog.decision)
                ? 'Confirm you hold the reviewer’s written permission to publish, and say where it is recorded (e.g. "Email from reviewer, 2 Dec 2026").'
                : 'Your reason is stored with the review and in the audit log. For change requests, the reviewer sees it in My Bookings.'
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
          onSaved={() => { setAdding(null); reload(); }}
        />
      )}
    </>
  );

  if (embedded) return body;
  return (
    <EditorShell
      title="Reviews & Ratings"
      subtitle="Moderate booking-verified reviews. A review is public only when approved AND the reviewer (or recorded written consent) allows publication. Every decision is audit-logged."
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

function ReasonDialog({ title, description, destructive, busy, onCancel, onConfirm }) {
  const [reason, setReason] = useState('');
  const valid = reason.trim().length >= 5 && reason.trim().length <= 500;
  return (
    <AdminDialog title={title} onCancel={onCancel} dismissible={!busy} maxWidthClass="max-w-md">
      <p className="text-xs text-cream/65 leading-relaxed">{description}</p>
      <Field label="Reason (5–500 characters)">
        <TextArea rows={3} value={reason} onChange={setReason} maxLength={500} autoFocus />
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button variant={destructive ? 'danger' : 'primary'} onClick={() => onConfirm(reason.trim())} loading={busy} disabled={!valid || busy}>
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
    const problem = validateReviewInput({ rating: Number(draft.rating), body: draft.body });
    if (problem) return toast(problem, 'error');
    if (draft.reviewer_name.trim().length < 2) return toast('Reviewer name is required.', 'error');
    setBusy(true);
    try {
      await platformClient.repository.insert('testimonials', {
        reviewer_name: draft.reviewer_name.trim().slice(0, 60),
        trek_id: draft.trek_id || null,
        rating: Number(draft.rating),
        body: draft.body.trim(),
        review_date: draft.review_date || null,
        source: 'direct',
        is_published: false,
        moderation_status: 'pending',
        permission_granted: false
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
      <Field label="Review text (10–600 characters)"><TextArea rows={4} value={draft.body} onChange={(v) => setDraft({ ...draft, body: v.slice(0, 600) })} /></Field>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button onClick={save} loading={busy}>Add as pending</Button>
      </div>
    </AdminDialog>
  );
}

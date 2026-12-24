/**
 * Revision History & Dual-Approval Publishing Workflow (`content_revisions`, `publish_requests`).
 * Compares previous vs proposed payloads, highlights risk/affected pages, enforces backend
 * dual-approver checks for high-risk edits, and provides 1-click snapshot rollback.
 */
import { useState } from 'react';
import { GitPullRequest, RotateCcw, CheckCircle2, XCircle, History } from 'lucide-react';
import { platformClient } from '../../services/platform/platformClient.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Button, toast, useTable } from '../editors/_shared.jsx';

export default function RevisionsAndApprovalsView() {
  const { user, canMutate: canMutateFn, requestStepUp } = useAdminControl();
  const canMutate = () => canMutateFn('cms', 'publish') || canMutateFn('treks', 'publish');
  const [tab, setTab] = useState('approvals');
  const [reasonDrafts, setReasonDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);

  const approvals = useTable('publish_requests', { order: 'created_at', ascending: false, limit: 100 });
  const revisions = useTable('content_revisions', { order: 'created_at', ascending: false, limit: 100 });

  async function decide(reqRow, decision) {
    if (!canMutate()) return toast('Read-only auditor cannot approve.', 'error');
    const reason = (reasonDrafts[reqRow.id] || '').trim();
    if (decision === 'rejected' && !reason) return toast('Enter a rejection reason.', 'error');

    setBusyId(reqRow.id);
    try {
      if (reqRow.risk_level === 'high' && decision === 'published') {
        await requestStepUp('high_risk_publish');
      }
      await platformClient.repository.rpc('approve_publish_request', {
        p_request_id: reqRow.id,
        p_decision: decision,
        p_reason: reason || null
      });
      toast(`Request marked ${decision}`);
      approvals.reload();
      revisions.reload();
    } catch (err) {
      toast(err?.message || 'Approval blocked by backend policy or pending SQL migration.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function rollbackRevision(rev) {
    if (!canMutate()) return toast('Read-only auditor cannot restore revisions.', 'error');
    if (!window.confirm(`Restore historical snapshot v${rev.version_number} for ${rev.entity_type}/${rev.entity_id}?`)) return;
    setBusyId(rev.id);
    try {
      await requestStepUp('revision_rollback');
      const res = await platformClient.repository.rpc('restore_content_revision', {
        p_revision_id: rev.id
      });
      toast(`Restored v${rev.version_number} onto live ${res?.entity_type || rev.entity_type}/${res?.entity_id || rev.entity_id} (new v${res?.version || ''}).`);
      revisions.reload();
      approvals.reload();
    } catch (err) {
      toast(err?.message || 'Transactional revision restore failed (verify Stage 6 SQL & entity support).', 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <EditorShell
      title="Revisions & Publishing Approvals"
      subtitle="Verify visual/pricing/SEO diffs before publication. High-risk actions enforce backend dual approval (`approver <> submitter`)."
    >
      <div className="flex gap-2 mb-6">
        <button type="button" onClick={() => setTab('approvals')} className={`px-4 py-2 rounded-full text-xs font-medium border ${tab === 'approvals' ? 'bg-ember text-cream border-ember' : 'border-cream/15 bg-cream/[0.03] text-cream/70'}`}>
          <GitPullRequest size={13} className="inline mr-1.5" /> Approval Queue ({approvals.rows.length})
        </button>
        <button type="button" onClick={() => setTab('revisions')} className={`px-4 py-2 rounded-full text-xs font-medium border ${tab === 'revisions' ? 'bg-ember text-cream border-ember' : 'border-cream/15 bg-cream/[0.03] text-cream/70'}`}>
          <History size={13} className="inline mr-1.5" /> Server Revision History ({revisions.rows.length})
        </button>
      </div>

      {tab === 'approvals' && (
        <div className="space-y-4">
          {approvals.rows.length === 0 ? (
            <div className="rounded-2xl border border-cream/10 p-8 text-center text-sm text-cream/60">No publish requests queued yet.</div>
          ) : (
            approvals.rows.map((r) => (
              <div key={r.id} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-cream">{r.title}</div>
                    <div className="text-xs text-cream/55">
                      Submitted by {r.submitted_email || r.submitted_by} · Risk: <span className="uppercase text-ember">{r.risk_level}</span> · Routes: {(r.affected_routes || []).join(', ') || '—'}
                    </div>
                  </div>
                  <span className="rounded-full border border-cream/20 px-3 py-1 text-[11px] uppercase">{r.status.replace(/_/g, ' ')}</span>
                </div>
                {r.seo_impact && <div className="text-xs text-cream/75">SEO / Impact Note: {r.seo_impact}</div>}
                {r.status === 'pending_approval' && (
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <input
                      type="text"
                      placeholder="Rejection reason (required if rejecting)"
                      value={reasonDrafts[r.id] || ''}
                      onChange={(e) => setReasonDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
                      className="flex-1 min-w-[200px] rounded-lg border border-cream/15 bg-base/60 px-3 py-1.5 text-xs text-cream"
                    />
                    <Button variant="primary" loading={busyId === r.id} onClick={() => decide(r, 'published')}><CheckCircle2 size={13} /> Approve &amp; Publish</Button>
                    <Button variant="danger" loading={busyId === r.id} onClick={() => decide(r, 'rejected')}><XCircle size={13} /> Reject</Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'revisions' && (
        <div className="space-y-3">
          {revisions.rows.length === 0 ? (
            <div className="rounded-2xl border border-cream/10 p-8 text-center text-sm text-cream/60">No server revisions logged yet.</div>
          ) : (
            revisions.rows.map((rev) => (
              <div key={rev.id} className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-cream">{rev.entity_type} · {rev.entity_id} (v{rev.version_number})</div>
                    <div className="text-xs text-cream/55">{rev.change_summary} · Editor: {rev.editor_email || 'Admin'} · {new Date(rev.created_at).toLocaleString('en-IN')}</div>
                  </div>
                  <Button variant="ghost" loading={busyId === rev.id} onClick={() => rollbackRevision(rev)}><RotateCcw size={13} /> Restore Snapshot</Button>
                </div>
                <div className="grid md:grid-cols-2 gap-3 text-[11px] font-mono">
                  <pre className="rounded-lg bg-black/40 p-3 overflow-x-auto max-h-40 text-cream/60">{JSON.stringify(rev.previous_payload || {}, null, 2)}</pre>
                  <pre className="rounded-lg bg-black/40 p-3 overflow-x-auto max-h-40 text-emerald-200/85">{JSON.stringify(rev.payload || {}, null, 2)}</pre>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </EditorShell>
  );
}

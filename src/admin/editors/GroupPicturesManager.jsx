import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload, RefreshCw, Maximize2, ShieldCheck, Lock, Users } from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import {
  CONSENT_LABELS,
  GROUP_MIN_DIMENSION,
  createTrekBatch,
  deleteGroupPicture,
  listAdminGroupPictures,
  replaceGroupPicture,
  resolveGroupPictureBatchLabel,
  updateGroupPicture,
  uploadGroupPicture,
  validateGroupPictureFile
} from '../../lib/groupPictures.js';
import ImageLightbox from '../../components/ImageLightbox.jsx';
import AdminDialog from './AdminDialog.jsx';
import { useTable, EditorShell, Field, TextInput, TextArea, Select, Button, EmptyState, Toggle, toast } from './_shared.jsx';

const MANAGER_ROLES = ['super_admin', 'admin', 'content_admin'];
const STATUS_FILTERS = [
  { value: 'all', label: 'All pictures' },
  { value: 'pending', label: 'Awaiting review' },
  { value: 'needs_consent', label: 'Approved · consent missing' },
  { value: 'ready', label: 'Ready to publish' },
  { value: 'published', label: 'Published' },
  { value: 'rejected', label: 'Rejected' }
];

function matchesStatus(p, f) {
  if (f === 'all') return true;
  if (f === 'pending') return p.moderation_status === 'pending';
  if (f === 'rejected') return p.moderation_status === 'rejected';
  if (f === 'published') return p.publication_status === 'published';
  if (f === 'needs_consent') return p.moderation_status === 'approved' && p.consent_status !== 'all_participants_consented';
  if (f === 'ready') return p.moderation_status === 'approved' && p.consent_status === 'all_participants_consented' && p.publication_status !== 'published';
  return true;
}

function fmtBytes(n) {
  return n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;
}

/** Validated local preview for a chosen file; revokes its object URL. */
function useFilePreview() {
  const [file, setFile] = useState(null);
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState(null);
  const [url, setUrl] = useState(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const choose = useCallback(async (f) => {
    setError(null);
    setMeta(null);
    setFile(null);
    setUrl((old) => { if (old) URL.revokeObjectURL(old); return null; });
    if (!f) return;
    setChecking(true);
    try {
      const m = await validateGroupPictureFile(f);
      setFile(f);
      setMeta(m);
      setUrl(URL.createObjectURL(f));
    } catch (e) {
      setError(e?.message || 'This file cannot be used.');
    } finally {
      setChecking(false);
    }
  }, []);

  const clear = useCallback(() => choose(null), [choose]);
  return { file, meta, error, url, checking, choose, clear };
}

export default function GroupPicturesManager() {
  const { roleKey } = useAdminControl();
  const canManage = MANAGER_ROLES.includes(roleKey);
  const treks = useTable('treks', { select: 'id, name', order: 'name' });
  const batches = useTable('batches', { select: 'id, trek_id, batch_code, start_date, end_date, date_label', order: 'start_date', ascending: false });

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [trekFilter, setTrekFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');
  const [busyId, setBusyId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [replacing, setReplacing] = useState(null);
  const [confirm, setConfirm] = useState(null); // { kind, row }
  const [viewer, setViewer] = useState(null);

  const trekName = useMemo(() => Object.fromEntries((treks.rows || []).map((t) => [t.id, t.name])), [treks.rows]);
  const batchById = useMemo(() => Object.fromEntries((batches.rows || []).map((b) => [b.id, b])), [batches.rows]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await listAdminGroupPictures());
    } catch (e) {
      setError(e?.message || 'Could not load group pictures.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows
      .filter((p) => {
        if (trekFilter !== 'all' && p.trek_id !== trekFilter) return false;
        if (!matchesStatus(p, statusFilter)) return false;
        if (q) {
          const batchLabel = resolveGroupPictureBatchLabel(p, batchById) || '';
          const hay = `${batchLabel} ${trekName[p.trek_id] || ''} ${p.trek_id || ''} ${p.caption || ''} ${p.description || ''} ${p.trek_date || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ta = new Date(a.trek_date || a.created_at || 0).getTime() || 0;
        const tb = new Date(b.trek_date || b.created_at || 0).getTime() || 0;
        return sortOrder === 'oldest' ? ta - tb : tb - ta;
      });
  }, [rows, trekFilter, statusFilter, searchQuery, sortOrder, batchById, trekName]);

  async function act(row, patch, successMsg) {
    if (patch?.publication_status === 'published') {
      const batchLabel = resolveGroupPictureBatchLabel(row, batchById);
      if (!batchLabel) {
        toast('A batch number is mandatory before publishing a group photo. Click Edit and link a Batch first.', 'error');
        return;
      }
    }
    setBusyId(row.id);
    try {
      await updateGroupPicture(row.id, patch);
      toast(successMsg);
      setConfirm(null);
      await load();
    } catch (e) {
      toast(e?.message || 'Update failed', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function doDelete(row) {
    setBusyId(row.id);
    try {
      const { warning } = await deleteGroupPicture(row);
      toast(warning || 'Picture and its private file were deleted.', warning ? 'error' : 'success');
      setConfirm(null);
      await load();
    } catch (e) {
      toast(e?.message || 'Delete failed', 'error');
    } finally {
      setBusyId(null);
    }
  }

  const viewerItems = filtered.map((p) => ({
    src: p.signedUrl,
    caption: p.caption || trekName[p.trek_id] || 'Group picture',
    description: p.description,
    meta: `${trekName[p.trek_id] || p.trek_id}${p.trek_date ? ` · ${p.trek_date}` : ''} · ${p.width}×${p.height}`
  }));

  return (
    <EditorShell
      title="Group Pictures"
      subtitle="Private trek group photos. A picture becomes public only after it is approved AND you record that every identifiable participant consented, then publish it. Visitors get expiring signed links — never a permanent public URL."
      action={<Button variant="ghost" onClick={load}><RefreshCw size={14} aria-hidden /> Refresh</Button>}
    >
      {!canManage && (
        <div className="mb-5 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          Your role ({roleKey.replace(/_/g, ' ')}) is read-only here. Super admins and content admins manage group pictures.
        </div>
      )}

      {canManage && (
        <>
          <BatchCreatePanel treks={treks.rows || []} onCreated={batches.reload} />
          <UploadPanel
            treks={treks.rows || []}
            batches={batches.rows || []}
            onUploaded={load}
          />
        </>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <TextInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search batch #, trek or caption…"
          aria-label="Search group pictures by batch number, trek or caption"
        />
        <Select
          value={trekFilter}
          onChange={setTrekFilter}
          options={[{ value: 'all', label: 'All treks' }, ...(treks.rows || []).map((t) => ({ value: t.id, label: t.name }))]}
          aria-label="Filter by trek"
        />
        <Select value={statusFilter} onChange={setStatusFilter} options={STATUS_FILTERS} aria-label="Filter by status" />
        <Select
          value={sortOrder}
          onChange={setSortOrder}
          options={[
            { value: 'newest', label: 'Newest first' },
            { value: 'oldest', label: 'Oldest first' }
          ]}
          aria-label="Sort group pictures"
        />
      </div>

      {loading ? (
        <div className="text-cream/50 text-sm" role="status">Loading group pictures…</div>
      ) : error ? (
        <div role="alert" className="rounded-2xl border border-red-400/30 bg-red-500/10 p-5 text-sm text-red-200">
          {error}
          <div className="mt-3"><Button variant="ghost" onClick={load}>Retry</Button></div>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState>{rows.length === 0 ? 'No group pictures uploaded yet.' : 'No pictures match these filters.'}</EmptyState>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((p, i) => {
            const busy = busyId === p.id;
            const consented = p.consent_status === 'all_participants_consented';
            const approved = p.moderation_status === 'approved';
            const published = p.publication_status === 'published';
            const batchLabel = resolveGroupPictureBatchLabel(p, batchById);
            const publishMissing = !approved ? 'Approve first' : !consented ? 'Record consent first' : !batchLabel ? 'Link a batch number first (mandatory for published photos)' : null;
            return (
              <article key={p.id} className="rounded-2xl overflow-hidden border border-cream/10 bg-cream/[0.03] flex flex-col">
                <button
                  type="button"
                  onClick={() => setViewer(i)}
                  className="relative aspect-[4/3] bg-black/40 group outline-none focus-visible:ring-2 focus-visible:ring-ember"
                  aria-label="View full screen"
                >
                  {p.signedUrl ? (
                    <img src={p.signedUrl} alt={p.caption || 'Group picture'} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <span className="absolute inset-0 grid place-items-center text-xs text-cream/50">Preview unavailable</span>
                  )}
                  <span className="absolute top-2 right-2 h-7 w-7 grid place-items-center rounded-full bg-black/50 text-cream opacity-0 group-hover:opacity-100" aria-hidden><Maximize2 size={13} /></span>
                  <span className="absolute top-2 left-2 flex flex-col gap-1 items-start">
                    {batchLabel && <Pill tone="live">Batch {batchLabel}</Pill>}
                    <Pill tone={approved ? 'ok' : p.moderation_status === 'rejected' ? 'bad' : 'warn'}>{p.moderation_status}</Pill>
                    <Pill tone={consented ? 'ok' : p.consent_status === 'withdrawn' ? 'bad' : 'warn'}>{CONSENT_LABELS[p.consent_status]}</Pill>
                    <Pill tone={published ? 'live' : 'muted'}>{published ? 'Public' : 'Private'}</Pill>
                    {p.share_with_participants && <Pill tone="muted">Shared with participants</Pill>}
                    {p.is_featured && <Pill tone="live">Featured</Pill>}
                  </span>
                </button>

                <div className="p-4 flex-1 flex flex-col gap-2 text-xs">
                  <div className="text-sm font-medium text-cream truncate">{p.caption || <span className="text-cream/40">No caption</span>}</div>
                  <div className="text-cream/50">
                    {trekName[p.trek_id] || p.trek_id}
                    {batchLabel ? ` · Batch ${batchLabel}` : ' · No batch number linked'}
                    {p.trek_date ? ` · ${p.trek_date}` : ''} · {p.width}×{p.height} · {fmtBytes(p.file_size_bytes)}
                  </div>
                  {!batchLabel && (
                    <div className="text-amber-200/90">Batch number required before publishing (Edit → Batch).</div>
                  )}
                  {p.moderation_reason && <div className="text-cream/45">Note: {p.moderation_reason}</div>}
                  {p.consent_notes && <div className="text-cream/45">Consent: {p.consent_notes}</div>}

                  {canManage && (
                    <div className="mt-auto pt-3 flex flex-wrap gap-2">
                      {!approved && (
                        <Button variant="ghost" disabled={busy} onClick={() => act(p, { moderation_status: 'approved', moderation_reason: null }, 'Approved (still private until consent + publish)')}>Approve</Button>
                      )}
                      {p.moderation_status !== 'rejected' && (
                        <Button variant="danger" disabled={busy} onClick={() => setConfirm({ kind: 'reject', row: p })}>Reject</Button>
                      )}
                      {!consented ? (
                        <Button variant="ghost" disabled={busy} onClick={() => setConfirm({ kind: 'consent', row: p })}><ShieldCheck size={13} aria-hidden /> Record consent</Button>
                      ) : (
                        <Button variant="danger" disabled={busy} onClick={() => setConfirm({ kind: 'withdraw', row: p })}>Consent withdrawn</Button>
                      )}
                      {published ? (
                        <Button variant="ghost" disabled={busy} onClick={() => act(p, { publication_status: 'private' }, 'Unpublished — now private')}><Lock size={13} aria-hidden /> Unpublish</Button>
                      ) : (
                        <Button
                          disabled={busy || Boolean(publishMissing)}
                          title={publishMissing || undefined}
                          onClick={() => act(p, { publication_status: 'published' }, 'Published')}
                        >
                          Publish
                        </Button>
                      )}
                      <Button variant="ghost" disabled={busy} onClick={() => setEditing(p)}>Edit</Button>
                      <Button variant="ghost" disabled={busy} onClick={() => setReplacing(p)}>Replace</Button>
                      <Button variant="danger" disabled={busy} onClick={() => setConfirm({ kind: 'delete', row: p })}>Delete</Button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editing && (
        <EditDialog
          row={editing}
          batches={(batches.rows || []).filter((b) => b.trek_id === editing.trek_id)}
          onCancel={() => setEditing(null)}
          onSave={async (patch) => {
            setBusyId(editing.id);
            try {
              await updateGroupPicture(editing.id, patch);
              toast('Picture details saved');
              setEditing(null);
              await load();
            } catch (e) {
              toast(e?.message || 'Save failed', 'error');
            } finally {
              setBusyId(null);
            }
          }}
          busy={busyId === editing.id}
        />
      )}

      {replacing && (
        <ReplaceDialog
          row={replacing}
          onCancel={() => setReplacing(null)}
          onDone={async () => { setReplacing(null); await load(); }}
        />
      )}

      {confirm && (
        <ConfirmDialog
          kind={confirm.kind}
          busy={busyId === confirm.row.id}
          onCancel={() => setConfirm(null)}
          onConfirm={(text) => {
            const r = confirm.row;
            if (confirm.kind === 'delete') return doDelete(r);
            if (confirm.kind === 'reject') return act(r, { moderation_status: 'rejected', moderation_reason: text }, 'Rejected — picture stays private');
            if (confirm.kind === 'consent') return act(r, { consent_status: 'all_participants_consented', consent_notes: text }, 'Participant consent recorded');
            if (confirm.kind === 'withdraw') return act(r, { consent_status: 'withdrawn', consent_notes: text }, 'Consent marked withdrawn — picture is private');
            return undefined;
          }}
        />
      )}

      {viewer != null && viewerItems[viewer] && (
        <ImageLightbox items={viewerItems} index={viewer} onIndex={setViewer} onClose={() => setViewer(null)} labelId="admin-gp-viewer" />
      )}
    </EditorShell>
  );
}

function Pill({ tone, children }) {
  const cls = {
    ok: 'bg-emerald-500/25 text-emerald-100',
    warn: 'bg-amber-500/25 text-amber-100',
    bad: 'bg-red-500/30 text-red-100',
    live: 'bg-ember/80 text-cream',
    muted: 'bg-black/55 text-cream/85'
  }[tone];
  return <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase tracking-[0.1em] backdrop-blur ${cls}`}>{children}</span>;
}

function BatchCreatePanel({ treks, onCreated }) {
  const [trekId, setTrekId] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [busy, setBusy] = useState(false);

  async function submitBatch() {
    setBusy(true);
    try {
      await createTrekBatch({ trekId, batchCode, startDate, endDate: endDate || startDate });
      toast(`Batch ${batchCode.trim().toUpperCase()} created.`);
      setBatchCode('');
      setStartDate('');
      setEndDate('');
      onCreated?.();
    } catch (err) {
      toast(err?.message || 'Could not create batch.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-5 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5">
      <h3 className="text-sm font-semibold text-cream flex items-center gap-2 mb-3">
        <Users size={14} aria-hidden /> Create Trek Batch (e.g. AT-KUD-001, AT-KYA-001)
      </h3>
      <div className="grid gap-3 sm:grid-cols-4 items-end">
        <Field label="Trek *">
          <Select
            value={trekId}
            onChange={setTrekId}
            options={[{ value: '', label: 'Select trek…' }, ...treks.map((t) => ({ value: t.id, label: t.name }))]}
          />
        </Field>
        <Field label="Batch Number *">
          <TextInput value={batchCode} onChange={(v) => setBatchCode(v.toUpperCase())} placeholder="AT-KUD-001" />
        </Field>
        <Field label="Start Date *">
          <TextInput type="date" value={startDate} onChange={setStartDate} />
        </Field>
        <div className="flex gap-2">
          <Button type="button" onClick={submitBatch} loading={busy} disabled={busy || !trekId || !batchCode.trim() || !startDate}>
            Create Batch
          </Button>
        </div>
      </div>
    </div>
  );
}

function UploadPanel({ treks, batches, onUploaded }) {
  const preview = useFilePreview();
  const inputRef = useRef(null);
  const [trekId, setTrekId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [trekDate, setTrekDate] = useState('');
  const [caption, setCaption] = useState('');
  const [description, setDescription] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [multiFiles, setMultiFiles] = useState([]);
  const [busy, setBusy] = useState(false);

  const trekBatches = batches.filter((b) => b.trek_id === trekId);

  function handleFilePick(fileList) {
    const files = Array.from(fileList || []);
    setMultiFiles(files);
    preview.choose(files[0] || null);
  }

  async function upload() {
    if (!trekId) return toast('Choose the trek first.', 'error');
    const filesToUpload = multiFiles.length > 0 ? multiFiles : (preview.file ? [preview.file] : []);
    if (filesToUpload.length === 0) return toast('Choose at least one valid image first.', 'error');
    setBusy(true);
    let okCount = 0;
    try {
      for (const file of filesToUpload) {
        await uploadGroupPicture({
          file,
          trekId,
          batchId: batchId || null,
          trekDate: trekDate || null,
          caption,
          description,
          isFeatured
        });
        okCount += 1;
      }
      toast(`Uploaded ${okCount} photo(s) privately. Approve & record participant consent before publishing.`);
      preview.clear();
      setMultiFiles([]);
      if (inputRef.current) inputRef.current.value = '';
      setCaption('');
      setDescription('');
      setIsFeatured(false);
      onUploaded();
    } catch (e) {
      toast(e?.message || `Upload stopped after ${okCount} file(s)`, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-8 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5">
      <h3 className="text-sm font-semibold text-cream flex items-center gap-2 mb-4"><Upload size={14} aria-hidden /> Upload group pictures (single or batch multi-upload)</h3>
      <div className="grid gap-5 lg:grid-cols-[1fr,260px]">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Trek *">
            <Select
              value={trekId}
              onChange={(v) => { setTrekId(v); setBatchId(''); }}
              options={[{ value: '', label: 'Select trek…' }, ...treks.map((t) => ({ value: t.id, label: t.name }))]}
            />
          </Field>
          <Field label="Batch (optional)" hint={trekId && trekBatches.length === 0 ? 'Create a batch above or upload by trek date.' : undefined}>
            <Select
              value={batchId}
              onChange={(v) => {
                setBatchId(v);
                const b = trekBatches.find((x) => x.id === v);
                if (b?.start_date && !trekDate) setTrekDate(b.start_date);
              }}
              options={[{ value: '', label: 'No batch' }, ...trekBatches.map((b) => ({ value: b.id, label: b.batch_code || b.date_label || b.start_date }))]}
              disabled={!trekId}
            />
          </Field>
          <Field label="Trek date (links participants)">
            <TextInput type="date" value={trekDate} onChange={setTrekDate} />
          </Field>
          <Field label="Caption (≤160)">
            <TextInput value={caption} onChange={(v) => setCaption(v.slice(0, 160))} placeholder="Summit team · Kudremukh" />
          </Field>
          <Field label="Description (≤1000)" className="sm:col-span-2">
            <TextArea rows={2} value={description} onChange={(v) => setDescription(v.slice(0, 1000))} />
          </Field>
          <div className="sm:col-span-2">
            <Toggle checked={isFeatured} onChange={setIsFeatured} label="Mark as Featured on About Page (requires approval + consent + publish)" />
          </div>
          <Field label={`Images (Multiple supported · JPEG/PNG/WebP · ≤5 MB · ≥${GROUP_MIN_DIMENSION}px)`} className="sm:col-span-2">
            <input
              ref={inputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              onChange={(e) => handleFilePick(e.target.files)}
              className="block w-full text-xs text-cream/70 file:mr-3 file:rounded-full file:border-0 file:bg-ember file:px-4 file:py-2 file:text-cream"
            />
            {multiFiles.length > 1 && (
              <p className="mt-1 text-[11px] text-moss">{multiFiles.length} image files queued for batch upload.</p>
            )}
          </Field>
        </div>
        <div>
          <div className="aspect-[4/3] rounded-xl bg-black/40 overflow-hidden grid place-items-center text-xs text-cream/50">
            {preview.checking ? 'Checking file…' : preview.url ? (
              <img src={preview.url} alt="Selected upload preview" className="h-full w-full object-cover" />
            ) : 'Preview appears here'}
          </div>
          {preview.meta && (
            <div className="mt-2 text-[11px] text-cream/60">
              {preview.meta.ext.toUpperCase()} · {preview.meta.width}×{preview.meta.height} · {fmtBytes(preview.meta.size)} · contents verified
            </div>
          )}
          {preview.error && <div role="alert" className="mt-2 text-[11.5px] text-ember">{preview.error}</div>}
          <Button onClick={upload} loading={busy} disabled={busy || (!preview.file && multiFiles.length === 0) || !trekId}>
            {multiFiles.length > 1 ? `Upload ${multiFiles.length} privately` : 'Upload privately'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function EditDialog({ row, batches, busy, onCancel, onSave }) {
  const [draft, setDraft] = useState({
    caption: row.caption || '',
    description: row.description || '',
    trek_date: row.trek_date || '',
    batch_id: row.batch_id || '',
    display_order: row.display_order ?? 100,
    share_with_participants: Boolean(row.share_with_participants),
    is_featured: Boolean(row.is_featured)
  });
  return (
    <Dialog title="Edit picture details" onCancel={onCancel}>
      <Field label="Caption (≤160)"><TextInput value={draft.caption} onChange={(v) => setDraft({ ...draft, caption: v.slice(0, 160) })} /></Field>
      <Field label="Description (≤1000)"><TextArea rows={3} value={draft.description} onChange={(v) => setDraft({ ...draft, description: v.slice(0, 1000) })} /></Field>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Trek date"><TextInput type="date" value={draft.trek_date} onChange={(v) => setDraft({ ...draft, trek_date: v })} /></Field>
        <Field label="Batch">
          <Select
            value={draft.batch_id}
            onChange={(v) => setDraft({ ...draft, batch_id: v })}
            options={[{ value: '', label: 'No batch' }, ...batches.map((b) => ({ value: b.id, label: b.batch_code || b.date_label || b.start_date }))]}
          />
        </Field>
        <Field label="Display order"><TextInput type="number" value={draft.display_order} onChange={(v) => setDraft({ ...draft, display_order: v })} /></Field>
      </div>
      <Toggle
        checked={draft.is_featured}
        onChange={(v) => setDraft({ ...draft, is_featured: v })}
        label="Featured photo (prioritized on About Page once published)"
      />
      <Toggle
        checked={draft.share_with_participants}
        onChange={(v) => setDraft({ ...draft, share_with_participants: v })}
        label="Let signed-in participants of this trek date view it once approved (before public release)"
      />
      <p className="text-[11px] text-cream/50 flex gap-1.5"><Users size={12} className="mt-0.5 shrink-0" aria-hidden /> Participants are matched by a confirmed booking on the same trek and trek date.</p>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button
          loading={busy}
          disabled={busy}
          onClick={() => onSave({
            caption: draft.caption.trim() || null,
            description: draft.description.trim() || null,
            trek_date: draft.trek_date || null,
            batch_id: draft.batch_id || null,
            display_order: Number(draft.display_order) || 100,
            share_with_participants: draft.share_with_participants,
            is_featured: draft.is_featured
          })}
        >
          Save
        </Button>
      </div>
    </Dialog>
  );
}

function ReplaceDialog({ row, onCancel, onDone }) {
  const preview = useFilePreview();
  const [busy, setBusy] = useState(false);
  async function run() {
    if (!preview.file) return;
    setBusy(true);
    try {
      const { warning } = await replaceGroupPicture(row, preview.file);
      toast(warning || 'Image replaced. It is private and back in review.', warning ? 'error' : 'success');
      onDone();
    } catch (e) {
      toast(e?.message || 'Replace failed', 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title="Replace image" onCancel={busy ? () => {} : onCancel}>
      <p className="text-xs text-cream/60">
        The new image goes back to review and becomes private. Consent records are kept — confirm they still cover everyone in the new image.
      </p>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        onChange={(e) => preview.choose(e.target.files?.[0] || null)}
        className="block w-full text-xs text-cream/70 file:mr-3 file:rounded-full file:border-0 file:bg-ember file:px-4 file:py-2 file:text-cream"
      />
      <div className="aspect-[4/3] rounded-xl bg-black/40 overflow-hidden grid place-items-center text-xs text-cream/50">
        {preview.checking ? 'Checking file…' : preview.url ? <img src={preview.url} alt="New image preview" className="h-full w-full object-cover" /> : 'Preview appears here'}
      </div>
      {preview.error && <div role="alert" className="text-[11.5px] text-ember">{preview.error}</div>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button onClick={run} loading={busy} disabled={busy || !preview.file}>Replace image</Button>
      </div>
    </Dialog>
  );
}

const CONFIRM_COPY = {
  delete: { title: 'Delete this picture?', body: 'The record and its private file are permanently deleted.', label: null, cta: 'Delete permanently', danger: true },
  reject: { title: 'Reject picture', body: 'The picture stays private. Your reason is stored and audit-logged.', label: 'Reason (5–500 characters)', cta: 'Reject', danger: true },
  consent: { title: 'Record participant consent', body: 'Confirm that every identifiable person in this picture agreed to its publication, and note how it was obtained.', label: 'How consent was obtained (e.g. "WhatsApp group poll, 4 Dec 2026")', cta: 'Record consent', danger: false },
  withdraw: { title: 'Mark consent withdrawn', body: 'The picture becomes private immediately and cannot be published until consent is recorded again.', label: 'Who withdrew consent and when', cta: 'Mark withdrawn', danger: true }
};

function ConfirmDialog({ kind, busy, onCancel, onConfirm }) {
  const copy = CONFIRM_COPY[kind];
  const [text, setText] = useState('');
  const needsText = Boolean(copy.label);
  const valid = !needsText || (text.trim().length >= 5 && text.trim().length <= 500);
  return (
    <Dialog title={copy.title} onCancel={busy ? () => {} : onCancel}>
      <p className="text-xs text-cream/65 leading-relaxed">{copy.body}</p>
      {needsText && (
        <Field label={copy.label}><TextArea rows={3} value={text} onChange={(v) => setText(v.slice(0, 500))} autoFocus /></Field>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button variant={copy.danger ? 'danger' : 'primary'} onClick={() => onConfirm(text.trim())} loading={busy} disabled={busy || !valid}>{copy.cta}</Button>
      </div>
    </Dialog>
  );
}

function Dialog({ title, onCancel, children }) {
  return (
    <AdminDialog title={title} onCancel={onCancel}>
      {children}
    </AdminDialog>
  );
}

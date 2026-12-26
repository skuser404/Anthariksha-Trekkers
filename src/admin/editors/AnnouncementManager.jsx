import { useState } from 'react';
import { Eye, Sparkles, CalendarClock } from 'lucide-react';
import { useAdminControl } from '../adminSessionContext.jsx';
import { platformClient } from '../../services/platform/platformClient.js';
import { refreshSiteAnnouncements } from '../../hooks/useSiteAnnouncements.js';
import {
  ANNOUNCEMENT_TYPES,
  DISPLAY_LOCATIONS,
  getAnnouncementScheduleState,
  validateAnnouncementDraft
} from '../../lib/announcements.js';
import AdminDialog from './AdminDialog.jsx';
import {
  useTable,
  EditorShell,
  LiveBadge,
  Field,
  TextInput,
  TextArea,
  Select,
  Toggle,
  Button,
  EmptyState,
  toast
} from './_shared.jsx';

const TONES = [
  { value: 'info',    label: 'Info (neutral)' },
  { value: 'ember',   label: 'Ember (highlight)' },
  { value: 'success', label: 'Success (green / festive)' },
  { value: 'warning', label: 'Warning (amber / advisory)' }
];

const DISPLAY_MODES = [
  { value: 'banner', label: 'Banner — top of page' },
  { value: 'popup',  label: 'Popup — homepage visit modal' },
  { value: 'both',   label: 'Both — banner + homepage popup' }
];

const EMPTY = {
  title: '',
  body: '',
  link_url: '',
  link_label: '',
  tone: 'ember',
  announcement_type: 'general',
  display_location: 'homepage',
  homepage_only: true,
  show_popup: false,
  show_right_alert: true,
  dismiss_hours: 24,
  is_active: true,
  starts_at: '',
  ends_at: '',
  display_order: 100,
  display_as: 'banner'
};

const toDatetimeLocal = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const TYPE_LABELS = Object.fromEntries(ANNOUNCEMENT_TYPES.map((t) => [t.value, t.label]));

const STATE_BADGES = {
  live:      'bg-emerald-500/15 text-emerald-200 border-emerald-400/30',
  scheduled: 'bg-sky-500/15 text-sky-200 border-sky-400/30',
  expired:   'bg-amber-500/15 text-amber-200 border-amber-400/30',
  hidden:    'bg-cream/5 text-cream/45 border-cream/15'
};

export default function AnnouncementManager() {
  const { canMutate } = useAdminControl();
  const canCreate = canMutate('cms', 'create');
  const canEdit = canMutate('cms', 'edit');
  const canPublish = canMutate('cms', 'publish');
  const { rows, loading, reload } = useTable('announcements', { order: 'display_order' });
  const [draft, setDraft] = useState(null);
  const [previewing, setPreviewing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [saving, setSaving] = useState(false);

  async function saveWithFallback(id, fullPayload, corePayload) {
    try {
      if (id) await platformClient.repository.update('announcements', id, fullPayload);
      else await platformClient.repository.insert('announcements', fullPayload);
      return { usedFallback: false };
    } catch (err) {
      const msg = String(err?.message || '');
      if (!/column|PGRST204|42703/i.test(msg)) throw err;
      if (id) await platformClient.repository.update('announcements', id, corePayload);
      else await platformClient.repository.insert('announcements', corePayload);
      return { usedFallback: true };
    }
  }

  async function save() {
    if (draft?.id ? !canEdit : !canCreate) {
      return toast(`Permission denied: cms.${draft?.id ? 'edit' : 'create'} is required.`, 'error');
    }
    const validationErr = validateAnnouncementDraft(draft);
    if (validationErr) return toast(validationErr, 'error');

    setSaving(true);
    const corePayload = {
      title: draft.title.trim(),
      body: draft.body?.trim() || null,
      link_url: draft.link_url?.trim() || null,
      link_label: draft.link_label?.trim() || null,
      tone: draft.tone,
      display_as: draft.display_as || (draft.show_popup ? 'both' : 'banner'),
      is_active: !!draft.is_active,
      display_order: Number(draft.display_order) || 100,
      starts_at: draft.starts_at ? new Date(draft.starts_at).toISOString() : null,
      ends_at: draft.ends_at ? new Date(draft.ends_at).toISOString() : null
    };
    const fullPayload = {
      ...corePayload,
      announcement_type: draft.announcement_type || 'general',
      display_location: draft.homepage_only ? 'homepage' : (draft.display_location || 'all_public'),
      homepage_only: Boolean(draft.homepage_only),
      show_popup: Boolean(draft.show_popup),
      show_right_alert: draft.show_right_alert !== false,
      dismiss_hours: Math.min(720, Math.max(1, Number(draft.dismiss_hours) || 24))
    };

    try {
      const { usedFallback } = await saveWithFallback(draft.id, fullPayload, corePayload);
      toast(
        usedFallback
          ? `${draft.id ? 'Updated' : 'Published'} core fields · run Step 115 SQL to persist extended alert settings.`
          : `${draft.id ? 'Updated' : 'Published'} · ${corePayload.title}`
      );
      setDraft(null);
      reload?.();
      refreshSiteAnnouncements();
    } catch (e) {
      toast(e?.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(row) {
    if (!canPublish) {
      return toast('Permission denied: cms.publish is required to publish or unpublish announcements.', 'error');
    }
    try {
      await platformClient.repository.update('announcements', row.id, { is_active: !row.is_active });
      toast(row.is_active ? 'Announcement unpublished.' : 'Announcement published.');
      reload?.();
      refreshSiteAnnouncements();
    } catch (e) {
      toast(e?.message || 'Could not update visibility', 'error');
    }
  }

  async function executeDelete(row) {
    if (!canPublish) {
      return toast('Permission denied: cms.publish is required to delete announcements.', 'error');
    }
    setSaving(true);
    try {
      await platformClient.repository.remove('announcements', row.id);
      toast('Announcement removed.');
      setConfirmDelete(null);
      reload?.();
      refreshSiteAnnouncements();
    } catch (e) {
      toast(e?.message || 'Delete failed', 'error');
    } finally {
      setSaving(false);
    }
  }

  function openEdit(a) {
    const showPopup = a.show_popup !== undefined ? Boolean(a.show_popup) : (a.display_as === 'popup' || a.display_as === 'both');
    setDraft({
      ...EMPTY,
      ...a,
      homepage_only: a.homepage_only !== undefined ? Boolean(a.homepage_only) : true,
      show_popup: showPopup,
      show_right_alert: a.show_right_alert !== undefined ? Boolean(a.show_right_alert) : true,
      starts_at: toDatetimeLocal(a.starts_at),
      ends_at: toDatetimeLocal(a.ends_at)
    });
  }

  return (
    <EditorShell
      title="Announcements & Alerts"
      subtitle="Manage temporary seasonal greetings (e.g. Christmas), homepage-only popups, right-side alerts, and itinerary advisories. Expired announcements auto-hide."
      previewHref="/"
      action={
        <div className="flex items-center gap-3">
          <LiveBadge />
          <Button onClick={() => setDraft({ ...EMPTY })} disabled={!canCreate}>+ New Announcement</Button>
        </div>
      }
    >
      {!canCreate && !canEdit && !canPublish && (
        <div className="mb-4 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-100">
          Read-only access: creating, editing, publishing, or deleting announcements requires CMS permissions.
        </div>
      )}
      {loading && <div className="text-cream/40 text-sm">Loading…</div>}
      {!loading && rows.length === 0 && (
        <EmptyState>No announcements configured yet. Temporary Christmas window &amp; Itinerary Advisory defaults remain safely separated.</EmptyState>
      )}

      <div className="space-y-3">
        {rows.map((a) => {
          const schedState = getAnnouncementScheduleState(a);
          const typeLabel = TYPE_LABELS[a.announcement_type] || 'Announcement';
          return (
            <div key={a.id} className={`rounded-2xl border p-5 ${
              a.tone === 'ember' ? 'border-ember/40 bg-ember/[0.05]' :
              a.tone === 'success' ? 'border-moss/40 bg-moss/[0.05]' :
              a.tone === 'warning' ? 'border-amber-500/40 bg-amber-500/[0.05]' :
              'border-cream/15 bg-cream/[0.03]'
            } ${schedState === 'hidden' || schedState === 'expired' ? 'opacity-65' : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="eyebrow text-cream/65">{typeLabel}</span>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] uppercase tracking-widest ${STATE_BADGES[schedState]}`}>
                      {schedState}
                    </span>
                    {a.homepage_only !== false && (
                      <span className="px-2 py-0.5 rounded-full border border-cream/15 text-[10px] uppercase tracking-wider text-cream/65">
                        Homepage only
                      </span>
                    )}
                    {(a.show_popup || a.display_as === 'popup' || a.display_as === 'both') && (
                      <span className="px-2 py-0.5 rounded-full border border-[#D4A843]/40 text-[10px] uppercase tracking-wider text-[#F0C75E]">
                        Popup
                      </span>
                    )}
                    {a.show_right_alert !== false && (
                      <span className="px-2 py-0.5 rounded-full border border-sky-400/35 text-[10px] uppercase tracking-wider text-sky-200">
                        Right Alert
                      </span>
                    )}
                  </div>
                  <div className="serif text-xl">{a.title}</div>
                  {a.body && <p className="mt-1.5 text-sm text-cream/70">{a.body}</p>}
                  {(a.starts_at || a.ends_at) && (
                    <div className="mt-3 text-[11px] text-cream/50">
                      {a.starts_at && <>From {new Date(a.starts_at).toLocaleString('en-IN')}</>}
                      {a.starts_at && a.ends_at && ' · '}
                      {a.ends_at && <>Expires {new Date(a.ends_at).toLocaleString('en-IN')}</>}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs flex-shrink-0">
                  <Button variant="ghost" onClick={() => setPreviewing(a)}><Eye size={13} aria-hidden /> Preview</Button>
                  <Button variant="ghost" onClick={() => togglePublish(a)} disabled={!canPublish}>{a.is_active ? 'Unpublish' : 'Publish'}</Button>
                  <Button variant="ghost" onClick={() => openEdit(a)} disabled={!canEdit}>Edit</Button>
                  <Button variant="danger" onClick={() => setConfirmDelete(a)} disabled={!canPublish}>Delete</Button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {draft && (
        <AdminDialog title={draft.id ? 'Edit announcement' : 'New announcement'} onCancel={() => { if (!saving) setDraft(null); }} dismissible={!saving} maxWidthClass="max-w-2xl">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Title *" className="sm:col-span-2">
              <TextInput value={draft.title} onChange={(v) => setDraft({ ...draft, title: v })} placeholder="Merry Christmas! / Important Itinerary Notice" />
            </Field>
            <Field label="Message" className="sm:col-span-2">
              <TextArea rows={3} value={draft.body || ''} onChange={(v) => setDraft({ ...draft, body: v })} placeholder="Clear, concise announcement message." />
            </Field>
            <Field label="Announcement type">
              <Select value={draft.announcement_type || 'general'} onChange={(v) => setDraft({ ...draft, announcement_type: v })} options={ANNOUNCEMENT_TYPES} />
            </Field>
            <Field label="Display location">
              <Select
                value={draft.homepage_only ? 'homepage' : (draft.display_location || 'all_public')}
                onChange={(v) => setDraft({ ...draft, display_location: v, homepage_only: v === 'homepage' })}
                options={DISPLAY_LOCATIONS}
              />
            </Field>
            <Field label="Tone">
              <Select value={draft.tone} onChange={(v) => setDraft({ ...draft, tone: v })} options={TONES} />
            </Field>
            <Field label="Top bar / base display mode">
              <Select
                value={draft.display_as || 'banner'}
                onChange={(v) => setDraft({ ...draft, display_as: v, show_popup: v === 'popup' || v === 'both' ? true : draft.show_popup })}
                options={DISPLAY_MODES}
              />
            </Field>
            <Field label="Link label (optional)">
              <TextInput value={draft.link_label || ''} onChange={(v) => setDraft({ ...draft, link_label: v })} placeholder="View Seasonal Treks" />
            </Field>
            <Field label="Link URL (optional)">
              <TextInput value={draft.link_url || ''} onChange={(v) => setDraft({ ...draft, link_url: v })} placeholder="/offers" />
            </Field>
            <Field label="Start date">
              <TextInput type="datetime-local" value={draft.starts_at || ''} onChange={(v) => setDraft({ ...draft, starts_at: v })} />
            </Field>
            <Field label="Expiry date">
              <TextInput type="datetime-local" value={draft.ends_at || ''} onChange={(v) => setDraft({ ...draft, ends_at: v })} />
            </Field>
            <Field label="Dismiss duration (hours)">
              <TextInput type="number" value={draft.dismiss_hours ?? 24} onChange={(v) => setDraft({ ...draft, dismiss_hours: v })} />
            </Field>
            <Field label="Display order">
              <TextInput type="number" value={draft.display_order ?? 100} onChange={(v) => setDraft({ ...draft, display_order: v })} />
            </Field>
            <div className="sm:col-span-2 grid sm:grid-cols-2 gap-3 pt-1">
              <Toggle checked={Boolean(draft.show_popup)} onChange={(v) => setDraft({ ...draft, show_popup: v })} label="Show as popup (suppressed on /review)" />
              <Toggle checked={draft.show_right_alert !== false} onChange={(v) => setDraft({ ...draft, show_right_alert: v })} label="Show in right-side alert drawer" />
              <Toggle checked={Boolean(draft.homepage_only)} onChange={(v) => setDraft({ ...draft, homepage_only: v, display_location: v ? 'homepage' : 'all_public' })} label="Homepage only" />
              <Toggle checked={Boolean(draft.is_active)} onChange={(v) => setDraft({ ...draft, is_active: v })} label={draft.is_active ? 'Published' : 'Unpublished (hidden)'} />
            </div>
          </div>
          <div className="mt-6 flex flex-wrap justify-between gap-3">
            <Button variant="ghost" onClick={() => setPreviewing(draft)} disabled={saving}><Eye size={14} aria-hidden /> Preview</Button>
            <div className="flex gap-2.5">
              <Button variant="ghost" onClick={() => setDraft(null)} disabled={saving}>Cancel</Button>
              <Button onClick={save} loading={saving}>{draft.id ? 'Save' : 'Publish'}</Button>
            </div>
          </div>
        </AdminDialog>
      )}

      {previewing && (
        <AdminDialog title="Announcement Preview" onCancel={() => setPreviewing(null)} maxWidthClass="max-w-md">
          <div className={`rounded-2xl border p-5 ${
            previewing.announcement_type === 'festival'
              ? 'border-[#C59B43]/50 bg-[#0E241C] text-white'
              : previewing.announcement_type === 'itinerary_advisory'
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : 'border-line bg-white text-charcoal'
          }`}>
            <div className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.16em] opacity-80">
              {previewing.announcement_type === 'festival' ? <Sparkles size={13} aria-hidden /> : <CalendarClock size={13} aria-hidden />}
              {TYPE_LABELS[previewing.announcement_type] || 'Announcement'}
            </div>
            <h3 className="serif mt-2 text-2xl">{previewing.title || 'Untitled announcement'}</h3>
            {previewing.body && <p className="mt-1.5 text-sm opacity-85 leading-relaxed">{previewing.body}</p>}
            {previewing.link_label && (
              <span className="mt-4 inline-flex items-center rounded-full bg-[#F0C75E] px-4 py-1.5 text-xs font-bold text-[#0E241C]">
                {previewing.link_label} →
              </span>
            )}
          </div>
          <div className="flex justify-end">
            <Button variant="ghost" onClick={() => setPreviewing(null)}>Close preview</Button>
          </div>
        </AdminDialog>
      )}

      {confirmDelete && (
        <AdminDialog title="Delete announcement?" onCancel={() => { if (!saving) setConfirmDelete(null); }} dismissible={!saving} maxWidthClass="max-w-md">
          <p className="text-xs text-cream/75">
            Permanently remove <strong>{confirmDelete.title}</strong>? Customers will no longer see it.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDelete(null)} disabled={saving}>Cancel</Button>
            <Button variant="danger" loading={saving} onClick={() => executeDelete(confirmDelete)}>Delete</Button>
          </div>
        </AdminDialog>
      )}
    </EditorShell>
  );
}

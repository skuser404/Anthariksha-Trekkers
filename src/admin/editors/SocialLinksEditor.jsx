/**
 * Social Media Links editor (source of truth: public.social_links).
 * Changes are staged locally — add, edit, show/hide, reorder, delete — with a
 * live preview of the public footer list. Nothing reaches the public site until
 * "Publish changes", which writes only the rows that changed and then reloads
 * from the database, so what you see is what was saved.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUp, ArrowDown, AlertTriangle, Upload, RotateCcw } from 'lucide-react';
import { platformClient } from '../../services/platform/platformClient.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, LiveBadge, Field, TextInput, Select, Toggle, Button, EmptyState, toast } from './_shared.jsx';
import {
  SOCIAL_PLATFORMS,
  SOCIAL_ICON_KEYS,
  diffSocialLinks,
  platformMeta,
  publicSocialLinks,
  renumber,
  validateSocialLink
} from '../../lib/socialLinks.js';
import { socialIcon } from '../../lib/socialIcons.js';
import { announceSocialLinksChanged } from '../../lib/useSocialLinks.js';

const PLATFORM_OPTIONS = SOCIAL_PLATFORMS.map((p) => ({ value: p.value, label: p.label }));
const ICON_OPTIONS = [{ value: '', label: 'Automatic (platform icon)' }, ...SOCIAL_ICON_KEYS.map((k) => ({ value: k, label: k[0].toUpperCase() + k.slice(1) }))];
const URL_HINT = {
  phone: 'tel:+919876543210',
  email: 'mailto:hello@example.com',
  whatsapp: 'https://wa.me/919876543210',
  linkedin: 'https://www.linkedin.com/company/your-company/'
};

let tempSeq = 0;
const keyOf = (l) => l.id || l.tempId;

export default function SocialLinksEditor() {
  const { canMutate: canMutateFn } = useAdminControl();
  const canMutate = () => canMutateFn('cms', 'edit') || canMutateFn('cms', 'publish');
  const [original, setOriginal] = useState([]);
  const [working, setWorking] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [iconSupported, setIconSupported] = useState(false);
  const [draft, setDraft] = useState(null);
  const [draftErrors, setDraftErrors] = useState([]);
  const [publishing, setPublishing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const probe = await platformClient.repository.list('social_links', { select: 'id, icon_key', limit: 1 });
    const hasIcon = !probe.error;
    setIconSupported(hasIcon);
    const { data, error } = await platformClient.repository.list('social_links', {
      select: hasIcon ? 'id, platform, label, url, handle, icon_key, is_active, display_order, updated_at' : 'id, platform, label, url, handle, is_active, display_order, updated_at',
      orderBy: 'display_order',
      limit: 200
    });
    if (error) setLoadError(error.message || 'Could not load social links.');
    const rows = (data || []).map((r) => ({ ...r, icon_key: r.icon_key ?? null, handle: r.handle ?? null }));
    setOriginal(rows);
    setWorking(rows);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const changes = useMemo(() => diffSocialLinks(original, working), [original, working]);
  const changeCount = changes.inserts.length + changes.updates.length + changes.deletes.length;
  const preview = useMemo(() => publicSocialLinks(working), [working]);
  const invalid = useMemo(() => working.map((w) => ({ key: keyOf(w), v: validateSocialLink(w) })).filter((x) => !x.v.ok), [working]);

  useEffect(() => {
    if (!changeCount) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changeCount]);

  function openNew() {
    setDraftErrors([]);
    setDraft({ tempId: `new-${++tempSeq}`, platform: 'instagram', label: 'Instagram', url: '', handle: '', icon_key: null, is_active: true, display_order: (working.length + 1) * 10 });
  }

  function applyDraft() {
    const v = validateSocialLink(draft);
    if (!v.ok) { setDraftErrors(v.errors); return; }
    const item = { ...draft, ...v.value, icon_key: iconSupported ? v.value.icon_key : null };
    setWorking((list) => (list.some((l) => keyOf(l) === keyOf(draft)) ? list.map((l) => (keyOf(l) === keyOf(draft) ? item : l)) : [...list, item]));
    if (v.warnings.length) toast(v.warnings[0], 'error');
    setDraft(null);
  }

  function move(index, dir) {
    setWorking((list) => {
      const to = index + dir;
      if (to < 0 || to >= list.length) return list;
      const next = [...list];
      [next[index], next[to]] = [next[to], next[index]];
      return renumber(next);
    });
  }

  async function publish() {
    if (!canMutate()) return toast('Your role cannot change social links.', 'error');
    if (invalid.length) return toast(`Fix ${invalid.length} link${invalid.length > 1 ? 's' : ''} before publishing: ${invalid[0].v.errors[0]}`, 'error');
    if (!changeCount) return toast('Nothing to publish.');
    setPublishing(true);
    let done = 0;
    try {
      for (const id of changes.deletes) {
        await platformClient.repository.remove('social_links', id);
        done += 1;
      }
      for (const { id, patch } of changes.updates) {
        const body = { ...patch };
        if (!iconSupported) delete body.icon_key;
        if (Object.keys(body).length) await platformClient.repository.update('social_links', id, { ...body, updated_at: new Date().toISOString() });
        done += 1;
      }
      for (const row of changes.inserts) {
        const body = { ...row };
        if (!iconSupported) delete body.icon_key;
        await platformClient.repository.insert('social_links', body);
        done += 1;
      }
      announceSocialLinksChanged();
      toast(`Published ${done} change${done === 1 ? '' : 's'} — live on the public site now.`);
    } catch (e) {
      toast(`${done ? `${done} change(s) were saved, then ` : ''}${e?.message || 'Publishing failed.'}`, 'error');
    } finally {
      setPublishing(false);
      await load();
    }
  }

  function discard() {
    if (!changeCount || window.confirm('Discard all unpublished changes?')) setWorking(original);
  }

  return (
    <EditorShell
      title="Social Media Links"
      subtitle="One list for the footer and the mobile menu. Stage your changes, check the preview, then publish."
      previewHref="/#contact"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <LiveBadge />
          <Button variant="ghost" onClick={openNew}>+ Add link</Button>
          <Button variant="ghost" onClick={discard} disabled={!changeCount || publishing}><RotateCcw size={14} /> Discard</Button>
          <Button onClick={publish} loading={publishing} disabled={!changeCount || loading}><Upload size={14} /> Publish changes{changeCount ? ` (${changeCount})` : ''}</Button>
        </div>
      }
    >
      {loadError && (
        <div className="mb-4 rounded-lg border border-red-400/40 bg-red-500/15 p-3 text-xs text-red-200 flex gap-2">
          <AlertTriangle size={15} className="shrink-0" /> {loadError}
        </div>
      )}
      {!iconSupported && !loading && (
        <p className="mb-4 text-xs text-cream/55">Custom icons need database step 20; each link uses its platform icon until then.</p>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-3">
          {loading && <div className="text-cream/40 text-sm">Loading…</div>}
          {!loading && working.length === 0 && <EmptyState>No links. Click <strong>+ Add link</strong>.</EmptyState>}
          {working.map((l, i) => {
            const Icon = socialIcon(l.icon_key || platformMeta(l.platform).icon);
            const v = validateSocialLink(l);
            const isNew = !l.id;
            const changed = !isNew && changes.updates.some((u) => u.id === l.id);
            return (
              <div key={keyOf(l)} className={`rounded-2xl p-4 bg-cream/[0.03] border ${v.ok ? 'border-cream/10' : 'border-red-400/50'} ${!l.is_active ? 'opacity-60' : ''}`} data-testid="social-row">
                <div className="flex items-start gap-3">
                  <div className="h-10 w-10 rounded-full bg-cream/10 grid place-items-center text-cream/85 shrink-0"><Icon size={17} strokeWidth={1.6} /></div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-cream">{l.label || platformMeta(l.platform).label}</span>
                      <span className="text-[10px] uppercase tracking-widest text-cream/45">{platformMeta(l.platform).label}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase tracking-widest ${l.is_active ? 'bg-moss/15 text-moss' : 'bg-cream/5 text-cream/45'}`}>{l.is_active ? 'Shown' : 'Hidden'}</span>
                      {isNew && <span className="px-2 py-0.5 rounded-full text-[10px] uppercase tracking-widest bg-ember/20 text-ember">New</span>}
                      {changed && <span className="px-2 py-0.5 rounded-full text-[10px] uppercase tracking-widest bg-amber-400/15 text-amber-200">Edited</span>}
                    </div>
                    {l.handle && <div className="mt-0.5 text-xs text-cream/55 truncate">{l.handle}</div>}
                    <div className="mt-0.5 text-xs text-cream/70 break-all">{l.url}</div>
                    {!v.ok && <div className="mt-1 text-xs text-red-300">{v.errors[0]}</div>}
                    {v.ok && v.warnings[0] && <div className="mt-1 text-xs text-amber-200">{v.warnings[0]}</div>}
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                      <button type="button" onClick={() => { setDraftErrors([]); setDraft({ ...l }); }} className="link-underline">Edit</button>
                      <button type="button" onClick={() => setWorking((list) => list.map((x) => (keyOf(x) === keyOf(l) ? { ...x, is_active: !x.is_active } : x)))} className="link-underline text-cream/70">{l.is_active ? 'Hide' : 'Show'}</button>
                      <button type="button" onClick={() => setWorking((list) => list.filter((x) => keyOf(x) !== keyOf(l)))} className="link-underline text-ember">Delete</button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="h-8 w-8 grid place-items-center rounded-full text-cream/55 hover:bg-cream/[0.06] disabled:opacity-25" aria-label={`Move ${l.label || l.platform} up`}><ArrowUp size={14} /></button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === working.length - 1} className="h-8 w-8 grid place-items-center rounded-full text-cream/55 hover:bg-cream/[0.06] disabled:opacity-25" aria-label={`Move ${l.label || l.platform} down`}><ArrowDown size={14} /></button>
                  </div>
                </div>
              </div>
            );
          })}
          {changes.deletes.length > 0 && <p className="text-xs text-cream/55">{changes.deletes.length} link(s) will be deleted when you publish.</p>}
        </div>

        <div className="lg:col-span-4 lg:sticky lg:top-4">
          <div className="text-[11px] uppercase tracking-[0.16em] text-cream/55 mb-2">Preview · public footer “Get in touch”</div>
          <div className="rounded-2xl bg-forest-900 text-sand-100 p-5" data-testid="social-preview">
            {preview.length === 0 ? (
              <p className="text-[13px] text-white/70">No links will be shown.</p>
            ) : (
              <ul className="space-y-2.5">
                {preview.map((l) => {
                  const Icon = socialIcon(l.icon);
                  return (
                    <li key={l.platform + l.url} className="inline-flex w-full items-center gap-2.5 text-[14px] text-white/90">
                      <Icon size={16} className="text-mountain-100 shrink-0" aria-hidden /> <span className="truncate">{l.handle || l.label}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <p className="mt-2 text-[11px] text-cream/45">{changeCount ? `${changeCount} unpublished change(s).` : 'Matches what is live.'}</p>
        </div>
      </div>

      {draft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-base/80 backdrop-blur-md p-4 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="social-draft-title">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-base border border-cream/15 p-6 lg:p-8 shadow-2xl">
            <h3 id="social-draft-title" className="serif text-2xl mb-6">{original.some((o) => o.id === draft.id) ? 'Edit link' : 'Add link'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <Field label="Platform">
                <Select
                  value={draft.platform}
                  onChange={(v) => setDraft((d) => ({ ...d, platform: v, label: !d.label || d.label === platformMeta(d.platform).label ? platformMeta(v).label : d.label }))}
                  options={PLATFORM_OPTIONS}
                />
              </Field>
              <Field label="Icon">
                {iconSupported ? (
                  <Select value={draft.icon_key || ''} onChange={(v) => setDraft((d) => ({ ...d, icon_key: v || null }))} options={ICON_OPTIONS} />
                ) : (
                  <div className="text-xs text-cream/50 pt-3">Platform icon</div>
                )}
              </Field>
              <Field label="Display name" className="sm:col-span-2">
                <TextInput value={draft.label} onChange={(v) => setDraft((d) => ({ ...d, label: v }))} maxLength={60} placeholder="Instagram" />
              </Field>
              <Field label="Handle (shown in the footer)" className="sm:col-span-2" hint="Optional. When empty, the display name is shown.">
                <TextInput value={draft.handle || ''} onChange={(v) => setDraft((d) => ({ ...d, handle: v }))} maxLength={80} placeholder="@anthariksha_trekkers" />
              </Field>
              <Field label="URL" className="sm:col-span-2" hint="https:// links only (tel: for phone, mailto: for email). javascript:, data: and http: are rejected.">
                <TextInput value={draft.url} onChange={(v) => setDraft((d) => ({ ...d, url: v.trim() }))} maxLength={500} placeholder={URL_HINT[draft.platform] || 'https://www.instagram.com/anthariksha_trekkers/'} inputMode="url" />
              </Field>
              <Field label="Visible">
                <Toggle checked={draft.is_active} onChange={(v) => setDraft((d) => ({ ...d, is_active: v }))} label={draft.is_active ? 'Shown on site' : 'Hidden'} />
              </Field>
            </div>
            {draftErrors.length > 0 && (
              <ul className="mt-5 rounded-lg border border-red-400/40 bg-red-500/15 p-3 text-xs text-red-200 space-y-1" role="alert">
                {draftErrors.map((e) => <li key={e}>{e}</li>)}
              </ul>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
              <Button onClick={applyDraft}>Apply to preview</Button>
            </div>
          </div>
        </div>
      )}
    </EditorShell>
  );
}

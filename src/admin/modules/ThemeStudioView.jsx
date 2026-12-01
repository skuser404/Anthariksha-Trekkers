/**
 * Theme Studio — global seasonal / festival themes for the whole public site.
 *
 *  Save Draft            → public.site_theme_drafts (admin-only). The public site is untouched.
 *  Live Session Preview  → this browser only (localStorage, 2 h), opens the public site
 *                          in a new tab with an "Exit preview" bar. Nothing is published.
 *  Schedule              → step-up + admin_schedule_site_theme(): goes live at Schedule Start,
 *                          ends at Expiration End (RLS exposes it only inside that window).
 *  Activate Live         → step-up + admin_activate_site_theme(): replaces the live theme now
 *                          (optional Expiration End). Non-super-admins use dual approval.
 *  Rollback Default      → step-up + admin_rollback_site_theme(): back to Anthariksha
 *                          Forest Standard; running schedules end, future ones stay.
 * All CSS is allow-list sanitised (themeCore.sanitizeThemeCss) and re-checked by the
 * database. Uploads: .json tokens, .css (sanitised) or WebP/PNG/JPEG hero image.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Palette, Eye, Play, RotateCcw, Monitor, Tablet, Smartphone, Upload, AlertTriangle, CalendarClock, Save, X, Info } from 'lucide-react';
import {
  THEME_PRESETS,
  DEFAULT_THEME,
  PREVIEW_TTL_MS,
  TOKEN_KEYS,
  buildThemePayload,
  isSafeThemeImageUrl,
  parseThemeJson,
  resolveEffectiveTheme,
  sanitizeThemeCss,
  themeCssVariables,
  validateScheduleWindow,
  validateThemeUploadFile
} from '../../lib/themeCore.js';
import { storeThemePreview } from '../../lib/theme.js';
import { platformClient } from '../../services/platform/platformClient.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Field, TextInput, TextArea, Button, toast } from '../editors/_shared.jsx';

const HEX_RE = /^#[0-9a-f]{6}$/i;
const STEP20_HINT = 'Database step 20 is not installed on this project yet (Theme Studio drafts / scheduling RPCs).';
const isMissingStep20 = (e) => /site_theme_drafts|admin_(activate|schedule|rollback|cancel)_site_theme|PGRST20[25]|42P01|42883|schema cache|does not exist/i.test(String(e?.message || e?.code || e || ''));

function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}
const fromLocalInput = (v) => (v ? new Date(v).toISOString() : null);
const fmt = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');

function formFrom(source, preset) {
  const p = source || preset || DEFAULT_THEME;
  return {
    slug: preset?.slug || p.slug,
    name: p.name ?? preset?.name ?? '',
    occasion: p.occasion ?? preset?.occasion ?? 'custom',
    description: p.description ?? preset?.description ?? '',
    tokens: { ...(preset?.tokens || DEFAULT_THEME.tokens), ...(p.tokens || {}) },
    bannerMessage: p.banner_message ?? p.bannerMessage ?? '',
    heroImage: p.hero_image_override ?? p.heroImage ?? null,
    css: p.sanitized_css ?? p.sanitizedCss ?? ''
  };
}

export default function ThemeStudioView() {
  const { user, roleKey, canMutate, requestStepUp } = useAdminControl();
  const isSuper = roleKey === 'super_admin';
  const [rows, setRows] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [step20, setStep20] = useState(true);
  const [selectedSlug, setSelectedSlug] = useState(DEFAULT_THEME.slug);
  const [form, setForm] = useState(() => formFrom(null, DEFAULT_THEME));
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [device, setDevice] = useState('desktop');
  const [busy, setBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  const load = useCallback(async () => {
    const [themes, draftRes] = await Promise.all([
      platformClient.repository.list('site_themes', { select: '*', orderBy: 'updated_at', ascending: false, limit: 100 }),
      platformClient.repository.list('site_theme_drafts', { select: 'slug, payload, updated_at', limit: 100 })
    ]);
    if (themes.error) toast(themes.error.message || 'Could not load themes.', 'error');
    setRows(themes.data || []);
    setStep20(!draftRes.error);
    setDrafts(Object.fromEntries((draftRes.data || []).map((d) => [d.slug, d])));
    return { rows: themes.data || [], drafts: Object.fromEntries((draftRes.data || []).map((d) => [d.slug, d])) };
  }, []);

  useEffect(() => { load(); }, [load]);

  const rowFor = (slug) => rows.find((r) => r.slug === slug) || null;
  const live = useMemo(() => resolveEffectiveTheme(rows, Date.now()).row, [rows]);
  const schedules = useMemo(() => rows.filter((r) => r.status === 'scheduled').sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)), [rows]);

  function loadPreset(preset, source = { rows, drafts }) {
    const draft = source.drafts[preset.slug]?.payload;
    const row = source.rows.find((r) => r.slug === preset.slug) || null;
    setSelectedSlug(preset.slug);
    setForm(formFrom(draft || row, preset));
    setStartsAt(row?.status === 'scheduled' ? toLocalInput(row.starts_at) : '');
    setEndsAt(row?.status === 'scheduled' || (row?.is_active && row?.ends_at) ? toLocalInput(row.ends_at) : '');
  }

  const cssCheck = useMemo(() => sanitizeThemeCss(form.css), [form.css]);
  const palette = useMemo(() => themeCssVariables({ tokens: form.tokens }), [form.tokens]);
  const built = useMemo(() => buildThemePayload(form, form.css), [form]);

  function requirePayload() {
    if (!built.ok) {
      toast(built.errors[0], 'error');
      return null;
    }
    return built.payload;
  }

  function previewLive() {
    const payload = requirePayload();
    if (!payload) return;
    const ok = storeThemePreview({ slug: form.slug, ...payload }, PREVIEW_TTL_MS);
    if (!ok) return toast('This browser blocks local storage, so the preview cannot be shown.', 'error');
    setPreviewing(true);
    window.open('/', '_blank');
    toast(`Previewing "${payload.name}" on the public site in this browser only. Nothing was published.`);
  }

  function endPreview() {
    storeThemePreview(null);
    setPreviewing(false);
    toast('Preview ended.');
  }

  async function saveDraft({ quiet = false } = {}) {
    if (!canMutate()) { toast('Your role cannot modify themes.', 'error'); return false; }
    const payload = requirePayload();
    if (!payload) return false;
    try {
      await platformClient.repository.upsert('site_theme_drafts', { slug: form.slug, payload }, { onConflict: 'slug' });
      if (!quiet) toast(`Draft saved for "${payload.name}". The public site is unchanged.`);
      const fresh = await load();
      setDrafts(fresh.drafts);
      return true;
    } catch (e) {
      toast(isMissingStep20(e) ? STEP20_HINT : e?.message || 'Draft could not be saved.', 'error');
      return false;
    }
  }

  async function stepUp(scope) {
    try {
      await requestStepUp(scope);
      return true;
    } catch (e) {
      toast(e?.message || 'Step-up verification was cancelled.', 'error');
      return false;
    }
  }

  async function runRpc(fn, params) {
    try {
      return { data: await platformClient.repository.rpc(fn, params) };
    } catch (e) {
      toast(isMissingStep20(e) ? STEP20_HINT : e?.message || 'The database rejected the request.', 'error');
      return { error: e };
    }
  }

  async function onSaveDraft() {
    setBusy(true);
    try { await saveDraft(); } finally { setBusy(false); }
  }

  async function onSchedule() {
    if (!isSuper) return toast('Only a super administrator can schedule themes. Save a draft and ask for approval.', 'error');
    const errs = validateScheduleWindow({ slug: form.slug, startsAt: fromLocalInput(startsAt), endsAt: fromLocalInput(endsAt), scheduled: rows });
    if (errs.length) return toast(errs[0], 'error');
    setBusy(true);
    try {
      if (!(await saveDraft({ quiet: true }))) return;
      if (!(await stepUp('theme_schedule'))) return;
      const res = await runRpc('admin_schedule_site_theme', { p_slug: form.slug, p_starts_at: fromLocalInput(startsAt), p_ends_at: fromLocalInput(endsAt) });
      if (!res.error) toast(`"${form.name}" scheduled: ${fmt(fromLocalInput(startsAt))} → ${fmt(fromLocalInput(endsAt))}.`);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function onActivate() {
    if (!canMutate()) return toast('Your role cannot modify themes.', 'error');
    const payload = requirePayload();
    if (!payload) return;
    const ends = fromLocalInput(endsAt);
    if (ends && Date.parse(ends) <= Date.now()) return toast('Expiration End is in the past.', 'error');

    if (!isSuper) {
      // Unchanged Stage 6 rule: other roles cannot go live directly — queue for dual approval.
      setBusy(true);
      try {
        const rev = await platformClient.repository.insert('content_revisions', {
          entity_type: 'site_theme', entity_id: form.slug, status: 'pending_approval', payload,
          change_summary: `Proposed theme activation: ${payload.name}`, risk_level: 'high',
          editor_id: user?.id || null, editor_email: user?.email || null
        });
        await platformClient.repository.insert('publish_requests', {
          revision_id: rev?.id || null, entity_type: 'site_theme', entity_id: form.slug,
          title: `Activate Theme "${payload.name}"`, affected_routes: ['/*'], risk_level: 'high',
          requires_dual_approval: true, status: 'pending_approval',
          submitted_by: user?.id || null, submitted_email: user?.email || null
        });
        toast(`"${payload.name}" queued for dual approval in Revisions & Approvals.`);
      } catch (e) {
        toast(e?.message || 'Could not queue the approval request.', 'error');
      } finally {
        setBusy(false);
      }
      return;
    }

    const note = startsAt ? '\n\nSchedule Start is ignored — use "Schedule" to start later.' : '';
    if (!window.confirm(`Make "${payload.name}" the live theme for the whole public site now?${ends ? `\nIt expires ${fmt(ends)}.` : ''}${note}`)) return;
    setBusy(true);
    try {
      if (!(await saveDraft({ quiet: true }))) return;
      if (!(await stepUp('theme_activation'))) return;
      const res = await runRpc('admin_activate_site_theme', { p_slug: form.slug, p_ends_at: ends });
      if (!res.error) {
        toast(`"${payload.name}" is live on the public site.`);
        platformClient.repository.insert('content_revisions', {
          entity_type: 'site_theme', entity_id: form.slug, status: 'published', payload,
          change_summary: `Activated theme ${payload.name}`, risk_level: 'high',
          editor_id: user?.id || null, editor_email: user?.email || null
        }).catch(() => { /* history entry is best-effort; the audit log already has it */ });
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function onRollback() {
    if (!isSuper) return toast('Only a super administrator can roll back the live theme.', 'error');
    if (!window.confirm('Restore Anthariksha Forest Standard on the whole public site now?\nA schedule that is running now ends; future schedules are kept.')) return;
    setBusy(true);
    try {
      if (!(await stepUp('theme_rollback'))) return;
      const res = await runRpc('admin_rollback_site_theme', {});
      if (!res.error) {
        storeThemePreview(null);
        setPreviewing(false);
        toast('Rolled back to Anthariksha Forest Standard.');
      }
      const fresh = await load();
      loadPreset(DEFAULT_THEME, fresh);
    } finally {
      setBusy(false);
    }
  }

  async function onCancelSchedule(row) {
    if (!isSuper) return toast('Only a super administrator can cancel schedules.', 'error');
    if (!window.confirm(`Cancel the schedule for "${row.name}" (${fmt(row.starts_at)} → ${fmt(row.ends_at)})?`)) return;
    setBusy(true);
    try {
      if (!(await stepUp('theme_schedule'))) return;
      const res = await runRpc('admin_cancel_site_theme_schedule', { p_slug: row.slug });
      if (!res.error) toast('Schedule cancelled.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function onUploadAsset(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const check = validateThemeUploadFile(file);
    if (!check.ok) return toast(check.error, 'error');
    if (check.kind === 'json') {
      const parsed = parseThemeJson(await file.text());
      if (!parsed.ok) return toast(`Theme JSON rejected: ${parsed.error}`, 'error');
      const d = parsed.data;
      setForm((f) => ({
        ...f,
        tokens: d.tokens ? { ...f.tokens, ...d.tokens } : f.tokens,
        name: d.name ?? f.name,
        bannerMessage: d.bannerMessage ?? f.bannerMessage,
        description: d.description ?? f.description,
        css: d.css ?? f.css
      }));
      return toast('Theme JSON validated and loaded into the editor (not saved yet).');
    }
    if (check.kind === 'css') {
      const c = sanitizeThemeCss(await file.text());
      if (!c.valid) return toast(`CSS upload blocked: ${c.warnings[0]}`, 'error');
      setForm((f) => ({ ...f, css: c.css }));
      return toast('CSS validated and sanitised (not saved yet).');
    }
    if (!canMutate()) return toast('Your role cannot upload theme assets.', 'error');
    try {
      const res = await platformClient.storage.uploadImage('hero-images', 'themes', file);
      if (!isSafeThemeImageUrl(res?.publicUrl)) return toast('Upload finished but returned an unexpected address.', 'error');
      setForm((f) => ({ ...f, heroImage: res.publicUrl }));
      toast('Hero image uploaded (verified image file). Save a draft to keep it.');
    } catch (err) {
      toast(err?.message || 'Upload failed', 'error');
    }
  }

  const setToken = (tok, value) => setForm((f) => ({ ...f, tokens: { ...f.tokens, [tok]: value } }));
  const v = palette.vars;
  const rgb = (name) => `rgb(${v[name]})`;
  const previewFrameW = device === 'mobile' ? 'max-w-[360px]' : device === 'tablet' ? 'max-w-[700px]' : 'max-w-full';
  const selectedRow = rowFor(selectedSlug);
  const statusOf = (slug) => {
    const r = rowFor(slug);
    if (live?.slug === slug) return { label: 'Live now', cls: 'bg-moss/25 text-emerald-200' };
    if (r?.status === 'scheduled') return { label: `Scheduled ${new Date(r.starts_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`, cls: 'bg-sky-400/15 text-sky-200' };
    if (drafts[slug]) return { label: 'Draft saved', cls: 'bg-amber-400/15 text-amber-200' };
    return null;
  };

  return (
    <EditorShell
      title="Theme Studio"
      subtitle="Change the look of the entire public website for festivals, seasons and campaigns. Colours become design tokens used by every page; business data is never touched."
      action={
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={onRollback} disabled={busy}><RotateCcw size={14} /> Rollback Default</Button>
          <Button variant="ghost" onClick={previewLive} disabled={busy}><Eye size={14} /> Live Session Preview</Button>
          <Button variant="ghost" onClick={onSaveDraft} loading={busy}><Save size={14} /> Save Draft</Button>
          <Button variant="ghost" onClick={onSchedule} disabled={busy}><CalendarClock size={14} /> Schedule</Button>
          <Button variant="primary" onClick={onActivate} disabled={busy}><Play size={14} /> Activate Live (Step-Up)</Button>
        </div>
      }
    >
      <div className="mb-6 rounded-xl border border-cream/10 bg-cream/[0.03] p-4 text-sm flex flex-wrap items-center gap-x-6 gap-y-2" role="status" data-testid="theme-live-status">
        <span><span className="text-cream/55">Live on the public site:</span> <strong className="text-cream">{live ? live.name : `${DEFAULT_THEME.name} (default)`}</strong>{live?.ends_at ? <span className="text-cream/55"> · until {fmt(live.ends_at)}</span> : null}</span>
        {previewing && (
          <span className="inline-flex items-center gap-2 text-amber-200">Preview active in this browser <button type="button" onClick={endPreview} className="link-underline inline-flex items-center gap-1"><X size={12} /> End preview</button></span>
        )}
        {!step20 && <span className="text-amber-200 inline-flex items-center gap-1.5"><AlertTriangle size={14} /> {STEP20_HINT}</span>}
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3 mb-8">
        {THEME_PRESETS.map((p) => {
          const on = selectedSlug === p.slug;
          const st = statusOf(p.slug);
          return (
            <button
              key={p.slug}
              type="button"
              onClick={() => loadPreset(p)}
              aria-pressed={on}
              className={`rounded-xl border p-3.5 text-left transition-all ${on ? 'border-ember bg-ember/15' : 'border-cream/10 bg-cream/[0.03] hover:border-cream/30'}`}
            >
              <div className="flex gap-1.5 mb-2">
                {TOKEN_KEYS.map((k) => (
                  <span key={k} className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ backgroundColor: p.tokens[k] }} />
                ))}
              </div>
              <div className="text-xs font-semibold text-cream">{p.name}</div>
              <div className="text-[11px] text-cream/55 mt-0.5 capitalize">{p.occasion.replace(/_/g, ' ')}</div>
              {st && <div className={`mt-2 inline-block px-2 py-0.5 rounded-full text-[10px] ${st.cls}`}>{st.label}</div>}
            </button>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-cream flex items-center gap-2"><Palette size={15} className="text-ember" /> Customize Tokens &amp; Schedule</h3>
          <Field label="Theme Title"><TextInput value={form.name} maxLength={80} onChange={(val) => setForm((f) => ({ ...f, name: val }))} /></Field>
          <Field label="Occasion Banner Message" hint="Plain text, up to 160 characters. Shown as a dismissible banner on every page.">
            <TextInput value={form.bannerMessage} maxLength={160} onChange={(val) => setForm((f) => ({ ...f, bannerMessage: val }))} placeholder="Optional festive or monsoon announcement" />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            {TOKEN_KEYS.map((tok) => (
              <div key={tok} className="rounded-lg border border-cream/15 bg-base/40 px-3 py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="capitalize text-cream/80">{tok}</span>
                  <input
                    type="color"
                    aria-label={`${tok} colour picker`}
                    value={HEX_RE.test(form.tokens[tok] || '') ? form.tokens[tok] : '#14251E'}
                    onChange={(e) => setToken(tok, e.target.value.toUpperCase())}
                    className="h-6 w-8 bg-transparent border-0 cursor-pointer"
                  />
                </div>
                <input
                  type="text"
                  aria-label={`${tok} hex value`}
                  value={form.tokens[tok] || ''}
                  maxLength={7}
                  onChange={(e) => setToken(tok, e.target.value.trim())}
                  className={`mt-1.5 w-full bg-transparent border-b ${HEX_RE.test(form.tokens[tok] || '') ? 'border-cream/15' : 'border-red-400'} text-cream/80 font-mono text-[11px] focus:outline-none`}
                />
              </div>
            ))}
          </div>
          {palette.adjustments.length > 0 && (
            <div className="rounded-lg border border-sky-400/30 bg-sky-500/10 p-3 text-[11.5px] text-sky-100 flex gap-2">
              <Info size={14} className="shrink-0 mt-0.5" />
              <span>Accessibility: {palette.adjustments.join(' ')}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Schedule Start"><TextInput type="datetime-local" value={startsAt} onChange={setStartsAt} /></Field>
            <Field label="Expiration End"><TextInput type="datetime-local" value={endsAt} onChange={setEndsAt} /></Field>
          </div>
          <p className="text-[11px] text-cream/45 -mt-2">Times use this browser&apos;s time zone. Schedule needs both dates; Activate Live uses only Expiration End (optional). When a theme expires the site returns to the next running schedule or Forest Standard.</p>

          <Field label="Sanitized Optional CSS Overrides" hint="Allowed: colours, borders, radii, shadows, letter-spacing, font-weight/style, text-transform. Blocked: <script>, javascript:, expression(), @import, url(), @rules, layout and visibility properties, consent/legal/sign-in selectors.">
            <TextArea rows={3} value={form.css} onChange={(val) => setForm((f) => ({ ...f, css: val }))} placeholder=":root { --anth-radius: 18px; } .btn-primary { border-radius: 12px; }" />
          </Field>
          {!cssCheck.valid && (
            <div className="rounded-lg border border-red-400/40 bg-red-500/15 p-3 text-xs text-red-200 flex gap-2" role="alert">
              <AlertTriangle size={15} className="shrink-0" /> {cssCheck.warnings.join(' · ')}
            </div>
          )}
          {!built.ok && cssCheck.valid && (
            <div className="rounded-lg border border-red-400/40 bg-red-500/15 p-3 text-xs text-red-200" role="alert">{built.errors[0]}</div>
          )}

          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-cream/20 text-xs text-cream hover:border-ember cursor-pointer">
            <Upload size={13} /> Upload Validated Theme Asset (.json / .css / image)
            <input
              type="file"
              accept=".json,.css,.jpg,.jpeg,.png,.webp,application/json,text/css,image/jpeg,image/png,image/webp"
              onChange={onUploadAsset}
              className="hidden"
            />
          </label>
          {form.heroImage && (
            <div className="flex items-center gap-3 text-xs text-cream/70">
              <img src={form.heroImage} alt="" className="h-12 w-20 object-cover rounded border border-cream/15" />
              <span className="flex-1">Homepage hero image for this theme</span>
              <button type="button" className="link-underline text-ember" onClick={() => setForm((f) => ({ ...f, heroImage: null }))}>Remove</button>
            </div>
          )}
          {selectedRow && (
            <p className="text-[11px] text-cream/45">Database status: {selectedRow.status}{selectedRow.is_active ? ' · active' : ''}{selectedRow.updated_at ? ` · updated ${fmt(selectedRow.updated_at)}` : ''}</p>
          )}
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs uppercase tracking-[0.16em] text-cream/60">Theme Sandbox Preview</span>
              <div className="flex gap-1.5">
                {[['desktop', Monitor], ['tablet', Tablet], ['mobile', Smartphone]].map(([k, Icon]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setDevice(k)}
                    aria-pressed={device === k}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border ${device === k ? 'bg-ember/20 border-ember text-cream' : 'border-cream/15 text-cream/65'}`}
                  >
                    <Icon size={13} /> {k}
                  </button>
                ))}
              </div>
            </div>

            <div className={`mx-auto transition-all duration-300 ${previewFrameW} rounded-2xl overflow-hidden border border-cream/15`} style={{ backgroundColor: v['--anth-mist-50'], color: '#18201D' }} data-testid="theme-sandbox">
              {form.bannerMessage && (
                <div className="px-4 py-2 text-center text-xs font-semibold text-white" style={{ backgroundColor: v['--anth-mountain-600'] }}>{form.bannerMessage}</div>
              )}
              <div className="flex items-center justify-between px-5 py-3 bg-white border-b border-black/5">
                <span className="serif text-base" style={{ color: v['--anth-forest-900'] }}>Anthariksha Trekkers</span>
                <span className="text-[11px] font-semibold" style={{ color: v['--anth-mountain-600'] }}>Explore · Offers · Contact</span>
              </div>
              <div className="p-6 text-white" style={{ backgroundColor: rgb('--anth-c-forest-950'), backgroundImage: form.heroImage ? `linear-gradient(rgba(0,0,0,.35),rgba(0,0,0,.35)), url("${encodeURI(form.heroImage)}")` : undefined, backgroundSize: 'cover', backgroundPosition: 'center' }}>
                <div className="text-[11px] uppercase tracking-[0.16em] opacity-80">Theme Preview · {form.name}</div>
                <div className="serif text-3xl mt-2">Born to Trek. Built to Explore.</div>
                <button type="button" className="mt-4 px-5 py-2 rounded-full text-xs font-bold text-white" style={{ backgroundColor: v['--anth-forest-900'] }}>Explore Treks</button>
              </div>
              <div className="p-6 grid sm:grid-cols-2 gap-3" style={{ backgroundColor: v['--anth-sand-100'] }}>
                <div className="rounded-xl bg-white p-4 shadow-sm border border-black/10">
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em]" style={{ color: v['--anth-mountain-600'] }}>Chikkamagaluru</div>
                  <div className="font-bold text-sm mt-1" style={{ color: v['--anth-forest-900'] }}>Kudremukh Trek</div>
                  <span className="mt-2 inline-block rounded-full px-2.5 py-1 text-[10px] font-semibold" style={{ backgroundColor: rgb('--anth-c-mountain-100'), color: v['--anth-mountain-600'] }}>Moderate</span>
                </div>
                <div className="rounded-xl p-4 border border-black/10" style={{ backgroundColor: rgb('--anth-c-surface-green') }}>
                  <div className="text-sm font-semibold" style={{ color: v['--anth-forest-900'] }}>Do&apos;s &amp; Don&apos;ts</div>
                  <div className="text-xs mt-1 opacity-75">Cards, chips and panels follow the theme.</div>
                </div>
              </div>
              <div className="px-6 py-4 text-xs" style={{ backgroundColor: v['--anth-forest-900'], color: v['--anth-sand-100'] }}>Footer · Privacy Policy · Terms &amp; Conditions</div>
            </div>
          </div>

          <div className="rounded-2xl border border-cream/10 bg-cream/[0.03] p-5">
            <h3 className="text-sm font-semibold text-cream flex items-center gap-2 mb-3"><CalendarClock size={15} className="text-ember" /> Scheduled themes</h3>
            {schedules.length === 0 ? (
              <p className="text-xs text-cream/55">No themes scheduled.</p>
            ) : (
              <ul className="space-y-2">
                {schedules.map((r) => {
                  const running = Date.parse(r.starts_at) <= Date.now() && Date.now() < Date.parse(r.ends_at);
                  return (
                    <li key={r.slug} className="flex flex-wrap items-center justify-between gap-2 text-xs rounded-lg border border-cream/10 px-3 py-2">
                      <span className="text-cream"><strong>{r.name}</strong> <span className="text-cream/60">{fmt(r.starts_at)} → {fmt(r.ends_at)}</span>{running && <span className="ml-2 text-emerald-200">running</span>}</span>
                      <button type="button" className="link-underline text-ember" onClick={() => onCancelSchedule(r)} disabled={busy}>Cancel schedule</button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </EditorShell>
  );
}

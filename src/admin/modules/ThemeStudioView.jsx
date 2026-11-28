/**
 * Theme Studio — Seasonal & Festival Theme Management (`site_themes`).
 * Enforces CSS/upload sanitization (`sanitizeThemeCss`, `validateThemeUploadFile`),
 * scheduling (`starts_at` / `ends_at`), live public preview across Desktop/Tablet/Mobile,
 * activation, and instant rollback to Forest Standard.
 */
import { useEffect, useState } from 'react';
import { Palette, Eye, Play, RotateCcw, Monitor, Tablet, Smartphone, Upload, AlertTriangle } from 'lucide-react';
import { THEME_PRESETS, sanitizeThemeCss, useSiteTheme, validateThemeUploadFile } from '../../lib/theme.js';
import { platformClient } from '../../services/platform/platformClient.js';
import { useAdminControl } from '../adminSessionContext.jsx';
import { EditorShell, Field, TextInput, TextArea, Button, toast, useTable } from '../editors/_shared.jsx';

export default function ThemeStudioView() {
  const { user, roleKey, canMutate, requestStepUp } = useAdminControl();
  const { setPreviewTheme } = useSiteTheme();
  const { rows: remoteThemes, reload } = useTable('site_themes', { order: 'created_at', ascending: false });

  const [selected, setSelected] = useState(THEME_PRESETS[0]);
  const [customCss, setCustomCss] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [device, setDevice] = useState('desktop');
  const [cssError, setCssError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const check = sanitizeThemeCss(customCss);
    setCssError(check.valid ? null : check.warnings.join('; '));
  }, [customCss]);

  function loadPreset(preset) {
    setSelected({ ...preset, tokens: { ...preset.tokens } });
    setCustomCss(preset.sanitized_css || '');
    setStartsAt(preset.starts_at ? preset.starts_at.slice(0, 16) : '');
    setEndsAt(preset.ends_at ? preset.ends_at.slice(0, 16) : '');
  }

  function previewLive() {
    const cssCheck = sanitizeThemeCss(customCss);
    if (!cssCheck.valid) return toast(cssCheck.warnings[0], 'error');
    setPreviewTheme({ ...selected, sanitizedCss: cssCheck.css });
    toast(`Live previewing "${selected.name}" on your browser session.`);
  }

  async function onUploadAsset(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateThemeUploadFile(file);
    if (!check.ok) {
      e.target.value = '';
      return toast(check.error, 'error');
    }
    if (file.name.endsWith('.json')) {
      const txt = await file.text();
      try {
        const parsed = JSON.parse(txt);
        if (parsed.tokens) setSelected((s) => ({ ...s, tokens: { ...s.tokens, ...parsed.tokens } }));
        toast('Theme JSON configuration validated & loaded into editor.');
      } catch {
        toast('Invalid JSON theme file.', 'error');
      }
    } else if (file.name.endsWith('.css')) {
      const txt = await file.text();
      const cssCheck = sanitizeThemeCss(txt);
      if (!cssCheck.valid) return toast(`CSS Upload Blocked: ${cssCheck.warnings[0]}`, 'error');
      setCustomCss(cssCheck.css);
      toast('CSS validated safely (zero scripts/imports).');
    } else {
      try {
        const res = await platformClient.storage.uploadImage('hero-images', 'themes', file);
        setSelected((s) => ({ ...s, hero_image_override: res.publicUrl }));
        toast('Theme asset uploaded securely to controlled storage.');
      } catch (err) {
        toast(err?.message || 'Upload failed', 'error');
      }
    }
    e.target.value = '';
  }

  async function persistTheme(activateNow = false) {
    if (!canMutate()) return toast('Read-only auditor cannot modify themes.', 'error');
    const cssCheck = sanitizeThemeCss(customCss);
    if (!cssCheck.valid) return toast(cssCheck.warnings[0], 'error');

    setBusy(true);
    try {
      const themePayload = {
        slug: selected.slug,
        name: selected.name,
        occasion: selected.occasion,
        description: selected.description || '',
        tokens: selected.tokens,
        sanitized_css: cssCheck.css,
        banner_message: selected.bannerMessage || selected.banner_message || '',
        starts_at: startsAt ? new Date(startsAt).toISOString() : null,
        ends_at: endsAt ? new Date(endsAt).toISOString() : null
      };

      // Content admins cannot bypass dual approval by mutating site_themes directly via REST
      if (activateNow && roleKey !== 'super_admin') {
        const rev = await platformClient.repository.insert('content_revisions', {
          entity_type: 'site_theme',
          entity_id: selected.slug,
          status: 'pending_approval',
          payload: themePayload,
          change_summary: `Proposed theme activation: ${selected.name}`,
          risk_level: 'high',
          editor_id: user?.id || null,
          editor_email: user?.email || null
        });
        await platformClient.repository.insert('publish_requests', {
          revision_id: rev?.id || null,
          entity_type: 'site_theme',
          entity_id: selected.slug,
          title: `Activate Theme "${selected.name}"`,
          affected_routes: ['/*'],
          risk_level: 'high',
          requires_dual_approval: true,
          status: 'pending_approval',
          submitted_by: user?.id || null,
          submitted_email: user?.email || null
        });
        toast(`"${selected.name}" queued for dual approval in Revisions & Approvals.`);
        return;
      }

      if (activateNow && roleKey === 'super_admin') {
        await requestStepUp('theme_activation');
        for (const t of remoteThemes) {
          if (t.is_active) await platformClient.repository.update('site_themes', t.id, { is_active: false, status: 'archived' });
        }
        await platformClient.repository.upsert('site_themes', {
          ...themePayload,
          status: 'active',
          is_active: true,
          created_by: user?.id || null,
          updated_at: new Date().toISOString()
        }, { onConflict: 'slug' });
      }

      await platformClient.repository.insert('content_revisions', {
        entity_type: 'site_theme',
        entity_id: selected.slug,
        status: activateNow ? 'published' : 'draft',
        payload: themePayload,
        change_summary: activateNow ? `Activated theme ${selected.name}` : `Saved theme draft ${selected.name}`,
        risk_level: activateNow ? 'high' : 'low',
        editor_id: user?.id || null,
        editor_email: user?.email || null
      });
      toast(activateNow ? `"${selected.name}" activated cleanly.` : 'Theme draft saved to revision log.');
      reload();
    } catch (err) {
      toast(err?.message || 'Stage 6 SQL migration required for remote theme persistence.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const previewFrameW = device === 'mobile' ? 'max-w-[360px]' : device === 'tablet' ? 'max-w-[700px]' : 'max-w-full';

  return (
    <EditorShell
      title="Theme Studio"
      subtitle="Festival, seasonal & campaign themes (Diwali, Christmas, New Year, Monsoon, etc.) using sanitized CSS tokens — zero executable JS uploads allowed."
      action={
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => { setPreviewTheme(null); loadPreset(THEME_PRESETS[0]); toast('Reset preview to Forest Standard.'); }}>
            <RotateCcw size={14} /> Rollback Default
          </Button>
          <Button variant="ghost" onClick={previewLive}><Eye size={14} /> Live Session Preview</Button>
          <Button variant="ghost" onClick={() => persistTheme(false)} loading={busy}>Save Draft / Schedule</Button>
          <Button variant="primary" onClick={() => persistTheme(true)} loading={busy}><Play size={14} /> Activate Live (Step-Up)</Button>
        </div>
      }
    >
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-8">
        {THEME_PRESETS.map((p) => {
          const on = selected.slug === p.slug;
          return (
            <button
              key={p.slug}
              type="button"
              onClick={() => loadPreset(p)}
              className={`rounded-xl border p-3.5 text-left transition-all ${on ? 'border-ember bg-ember/15' : 'border-cream/10 bg-cream/[0.03] hover:border-cream/30'}`}
            >
              <div className="flex gap-1.5 mb-2">
                {Object.values(p.tokens).map((hex, idx) => (
                  <span key={idx} className="h-3.5 w-3.5 rounded-full border border-white/20" style={{ backgroundColor: hex }} />
                ))}
              </div>
              <div className="text-xs font-semibold text-cream">{p.name}</div>
              <div className="text-[11px] text-cream/55 mt-0.5 capitalize">{p.occasion.replace(/_/g, ' ')}</div>
            </button>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-cream flex items-center gap-2"><Palette size={15} className="text-ember" /> Customize Tokens &amp; Schedule</h3>
          <Field label="Theme Title"><TextInput value={selected.name} onChange={(v) => setSelected({ ...selected, name: v })} /></Field>
          <Field label="Occasion Banner Message"><TextInput value={selected.bannerMessage || ''} onChange={(v) => setSelected({ ...selected, bannerMessage: v })} placeholder="Optional festive or monsoon announcement" /></Field>

          <div className="grid grid-cols-2 gap-3">
            {['primary', 'accent', 'surface', 'sand'].map((tok) => (
              <label key={tok} className="flex items-center justify-between rounded-lg border border-cream/15 bg-base/40 px-3 py-2 text-xs">
                <span className="capitalize text-cream/80">{tok}</span>
                <input
                  type="color"
                  value={selected.tokens?.[tok] || '#14251E'}
                  onChange={(e) => setSelected({ ...selected, tokens: { ...selected.tokens, [tok]: e.target.value } })}
                  className="h-6 w-8 bg-transparent border-0 cursor-pointer"
                />
              </label>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Schedule Start"><TextInput type="datetime-local" value={startsAt} onChange={setStartsAt} /></Field>
            <Field label="Expiration End"><TextInput type="datetime-local" value={endsAt} onChange={setEndsAt} /></Field>
          </div>

          <Field label="Sanitized Optional CSS Overrides" hint="Blocks <script>, javascript:, expression(), @import">
            <TextArea rows={3} value={customCss} onChange={setCustomCss} placeholder=":root { --anth-radius: 18px; }" />
          </Field>
          {cssError && (
            <div className="rounded-lg border border-red-400/40 bg-red-500/15 p-3 text-xs text-red-200 flex gap-2">
              <AlertTriangle size={15} className="shrink-0" /> {cssError}
            </div>
          )}

          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-cream/20 text-xs text-cream hover:border-ember cursor-pointer">
            <Upload size={13} /> Upload Validated Theme Asset (.json / .css / image)
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.json,.css,image/jpeg,image/png,image/webp,application/json,text/css"
              onChange={onUploadAsset}
              className="hidden"
            />
          </label>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-cream/10 bg-cream/[0.03] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs uppercase tracking-[0.16em] text-cream/60">Theme Sandbox Preview</span>
            <div className="flex gap-1.5">
              {[['desktop', Monitor], ['tablet', Tablet], ['mobile', Smartphone]].map(([k, Icon]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setDevice(k)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border ${device === k ? 'bg-ember/20 border-ember text-cream' : 'border-cream/15 text-cream/65'}`}
                >
                  <Icon size={13} /> {k}
                </button>
              ))}
            </div>
          </div>

          <div
            className={`mx-auto transition-all duration-300 ${previewFrameW} rounded-2xl overflow-hidden border border-cream/15`}
            style={{ backgroundColor: selected.tokens?.surface || '#F6F7F4', color: selected.tokens?.primary || '#14251E' }}
          >
            {selected.bannerMessage && (
              <div className="px-4 py-2 text-center text-xs font-semibold text-white" style={{ backgroundColor: selected.tokens?.accent || '#2E6B4F' }}>
                {selected.bannerMessage}
              </div>
            )}
            <div className="p-6 text-white" style={{ backgroundColor: selected.tokens?.primary || '#14251E' }}>
              <div className="text-[11px] uppercase tracking-[0.16em] opacity-80">Theme Preview · {selected.name}</div>
              <div className="serif text-3xl mt-2">Born to Trek. Built to Explore.</div>
              <button
                type="button"
                className="mt-4 px-5 py-2 rounded-full text-xs font-bold text-white"
                style={{ backgroundColor: selected.tokens?.accent || '#2E6B4F' }}
              >
                Explore Treks
              </button>
            </div>
            <div className="p-6" style={{ backgroundColor: selected.tokens?.sand || '#F3EEE4' }}>
              <div className="rounded-xl bg-white p-4 shadow-sm border border-black/10">
                <div className="font-bold text-sm">Kudremukh Trek</div>
                <div className="text-xs opacity-70 mt-1">Chikkamagaluru · 2 Days · ₹4,499</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </EditorShell>
  );
}

import { useEffect, useState } from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { platformClient } from '../../services/platform/platformClient.js';
import { LEGAL_DOCUMENTS, POLICY_VERSIONS } from '../../config/complianceConfig.js';
import { useTable, EditorShell, LiveBadge, Field, TextInput, TextArea, Toggle, Button, toast } from './_shared.jsx';

const KINDS = [
  { value: 'terms',              label: 'Terms & Conditions',          publicPath: '/terms-and-conditions',        source: 'versioned' },
  { value: 'privacy',            label: 'Privacy Policy',              publicPath: '/privacy-policy',              source: 'versioned' },
  { value: 'cancellation',       label: 'Cancellation Policy',         publicPath: '/cancellation-refund-policy',  source: 'versioned' },
  { value: 'refund',             label: 'Refund Policy',               publicPath: '/cancellation-refund-policy',  source: 'versioned' },
  { value: 'safety',             label: 'Safety Guidelines',           publicPath: null,                           source: 'cms' },
  { value: 'booking_conditions', label: 'Booking Conditions',          publicPath: '/booking-policy',              source: 'versioned' }
];

export default function TermsEditor() {
  const { rows, loading } = useTable('terms_documents', { order: 'kind', ascending: true });
  const [selectedKind, setSelectedKind] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);

  // Load draft when kind picked
  useEffect(() => {
    if (!selectedKind) return;
    const existing = rows.find((r) => r.kind === selectedKind);
    if (existing) {
      setDraft({ ...existing });
    } else {
      const tpl = KINDS.find((k) => k.value === selectedKind);
      setDraft({
        kind: selectedKind,
        title: tpl?.label || selectedKind,
        body: '# ' + (tpl?.label || selectedKind) + '\n\nWrite your policy here. Markdown supported.',
        is_published: true
      });
    }
  }, [selectedKind, rows]);

  async function save() {
    if (!draft) return;
    setSaving(true);
    const payload = {
      kind: draft.kind,
      title: draft.title,
      body: draft.body,
      is_published: !!draft.is_published,
      updated_at: new Date().toISOString()
    };
    try {
      if (draft.id) await platformClient.repository.update('terms_documents', draft.id, payload);
      else await platformClient.repository.upsert('terms_documents', payload, { onConflict: 'kind' });
      toast(`${payload.title} ${draft.is_published ? 'published' : 'saved as draft'}`);
      setSelectedKind(null);
      setDraft(null);
    } catch (error) {
      toast(error?.message || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  }

  if (!selectedKind) {
    return (
      <EditorShell
        title="Legal & Policy Documents"
        subtitle="Audit live public legal pages, manage CMS policy rows (Safety Guidelines popup), and verify versioned customer acceptances."
        action={<LiveBadge />}
      >
        <div className="mb-5 rounded-xl border border-ember/30 bg-ember/10 px-4 py-3.5 text-sm text-cream/85 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-cream">
            <ShieldCheck size={16} className="text-ember shrink-0" aria-hidden />
            Policy Versioning &amp; Admin Connection Status
          </div>
          <p className="text-xs leading-relaxed text-cream/75">
            The public Privacy Policy, Terms &amp; Conditions, Cancellation &amp; Refund Policy, Booking Policy, Cookie Policy, Data Protection and Subprocessor pages are versioned in <code>src/modules/legal</code> &amp; <code>src/config/complianceConfig.js</code> so customer acceptances recorded in <strong>Privacy &amp; Compliance</strong> match the exact published legal version (<strong>v{POLICY_VERSIONS.terms}</strong>). <strong>Safety Guidelines</strong> saved here in Supabase <code>terms_documents</code> updates the footer Safety Guidelines modal live.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
          {KINDS.map((k) => {
            const existing = rows.find((r) => r.kind === k.value);
            return (
              <div
                key={k.value}
                className="flex flex-col justify-between rounded-2xl p-5 bg-cream/[0.03] border border-cream/10 hover:border-ember/40 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="eyebrow text-ember">{k.value}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                      k.source === 'cms' ? 'bg-emerald-500/20 text-emerald-200' : 'bg-sky-500/20 text-sky-200'
                    }`}>
                      {k.source === 'cms' ? 'Live CMS Modal' : 'Versioned Page'}
                    </span>
                  </div>
                  <div className="serif text-xl mt-2 text-cream">{k.label}</div>
                  <div className="mt-2.5 text-xs text-cream/55">
                    {existing
                      ? `CMS row updated ${new Date(existing.updated_at).toLocaleDateString()} · ${existing.is_published ? 'Published' : 'Draft'}`
                      : 'Not yet initialized in terms_documents'}
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-cream/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedKind(k.value)}
                    className="font-semibold text-ember hover:underline"
                  >
                    Open CMS editor →
                  </button>
                  {k.publicPath && (
                    <a
                      href={k.publicPath}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cream/75 hover:text-cream hover:underline"
                    >
                      View public page <ExternalLink size={12} aria-hidden />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-2xl border border-cream/10 bg-cream/[0.02] p-4">
          <div className="text-xs font-bold uppercase tracking-[0.14em] text-cream/65 mb-2.5">
            All Public Legal Hub Routes (Connected to Compliance &amp; Footer)
          </div>
          <div className="flex flex-wrap gap-2">
            {LEGAL_DOCUMENTS.map((doc) => (
              <a
                key={doc.key}
                href={doc.path}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-cream/15 bg-cream/[0.04] px-3 py-1.5 text-xs text-cream/85 hover:border-ember/40 hover:text-cream"
              >
                {doc.title} <span className="text-[10px] text-cream/50">v{doc.version}</span>
                <ExternalLink size={11} aria-hidden />
              </a>
            ))}
          </div>
        </div>
        {loading && <div className="mt-6 text-cream/40 text-sm">Loading…</div>}
      </EditorShell>
    );
  }

  return (
    <EditorShell
      title={draft?.title || 'Editor'}
      subtitle="Markdown supported · # for headings, - for bullets, **bold**, *italic*."
      action={
        <div className="flex items-center gap-3">
          <LiveBadge />
          <Button variant="ghost" onClick={() => { setSelectedKind(null); setDraft(null); }}>← Back</Button>
          <Button onClick={save} loading={saving}>Save</Button>
        </div>
      }
    >
      {draft && (
        <div className="space-y-5">
          <Field label="Document title">
            <TextInput value={draft.title} onChange={(v) => setDraft({ ...draft, title: v })} />
          </Field>
          <Field label="Body — markdown">
            <TextArea rows={22} value={draft.body} onChange={(v) => setDraft({ ...draft, body: v })} />
          </Field>
          <Toggle
            checked={draft.is_published}
            onChange={(v) => setDraft({ ...draft, is_published: v })}
            label={draft.is_published ? 'Published — visible to the public' : 'Draft — hidden'}
          />
        </div>
      )}
    </EditorShell>
  );
}

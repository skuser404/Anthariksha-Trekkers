import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle, Utensils, ShieldAlert } from 'lucide-react';
import { supabase, supabaseEnabled } from '../lib/supabase.js';
import { effectiveGuidelines } from '../lib/trekGuidelinesCore.js';

export const DEFAULTS = {
  intro_note: 'Empty lunch boxes are mandatory for trekking. Only Tupperware or steel lunch boxes are allowed — disposable or recyclable food containers are strictly NOT allowed.',
  dos: [
    'Wear proper trekking shoes with strong grip',
    'Keep your raincoat or poncho ready at all times',
    'Follow trek lead and guide instructions carefully',
    'Maintain team spirit and support fellow trekkers',
    'Respect nature — take memories and leave only footprints',
    'Carry enough water and personal essentials',
    'Keep your belongings safe and packed properly'
  ],
  donts: [
    'Do not litter trails, campsites, or homestays',
    'Avoid plastic bottles, disposable cups, and plastic waste',
    'Do not leave the trekking group without informing the guide',
    'No loud music during trek or campsite experience',
    'Alcohol, smoking, and prohibited substances are strictly banned',
    'Do not damage plants, rocks, or natural surroundings'
  ]
};

let guidelineSeq = 0;

/** General guidelines (singleton row id 1), shared by every trek without its own set. */
export function useGeneralGuidelines() {
  const [general, setGeneral] = useState(null);
  useEffect(() => {
    if (!supabaseEnabled || !supabase) return undefined;
    let cancelled = false;
    let channel = null;
    async function load() {
      const { data: row, error } = await supabase
        .from('trek_guidelines')
        .select('intro_note, dos, donts')
        .eq('id', 1)
        .maybeSingle();
      if (cancelled || error || !row) return;
      setGeneral({
        intro_note: row.intro_note || DEFAULTS.intro_note,
        dos: Array.isArray(row.dos) && row.dos.length ? row.dos : DEFAULTS.dos,
        donts: Array.isArray(row.donts) && row.donts.length ? row.donts : DEFAULTS.donts
      });
    }
    load();
    try {
      channel = supabase
        .channel(`realtime:trek_guidelines:${++guidelineSeq}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'trek_guidelines' }, load)
        .subscribe();
    } catch {
      /* non-fatal */
    }
    return () => {
      cancelled = true;
      if (channel) {
        try { supabase.removeChannel(channel); } catch { /* ignore */ }
      }
    };
  }, []);
  return general;
}

/** The trek's own PUBLISHED Do's & Don'ts (staging step 20), or null. Drafts are never readable publicly. */
export function usePublishedTrekGuidelines(trekId) {
  const [state, setState] = useState({ trekId: null, set: null });
  useEffect(() => {
    if (!trekId || !supabaseEnabled || !supabase) return undefined;
    let cancelled = false;
    supabase
      .from('trek_guideline_sets')
      .select('trek_id, intro_note, dos, donts, updated_at')
      .eq('trek_id', trekId)
      .eq('state', 'published')
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        // Missing table (step 20 not installed) or no row: fall back to the general guidelines.
        setState({ trekId, set: !error && data && data.trek_id === trekId ? data : null });
      });
    return () => { cancelled = true; };
  }, [trekId]);
  return state.trekId === trekId ? state.set : null;
}

/** Guidelines to show for a trek (its own published set, else the general list). */
export function useTrekGuidelines(trekId) {
  const general = useGeneralGuidelines();
  const published = usePublishedTrekGuidelines(trekId);
  return effectiveGuidelines({ published, general, fallback: DEFAULTS });
}

/**
 * Public Do's & Don'ts. With `trekId` it shows that trek's own published
 * guidelines when they exist; otherwise the general guidelines.
 * `preview` (admin only) renders the given set without loading anything.
 */
export default function TrekGuidelines({ trekId = null, trekName = '', preview = null }) {
  const live = useTrekGuidelines(preview ? null : trekId);
  const data = preview ? { ...preview, scope: preview.scope || 'trek' } : live;
  const trekSpecific = data.scope === 'trek' && (trekName || preview);

  return (
    <section className="mt-12 pt-10 border-t border-line" data-testid="trek-guidelines" data-scope={data.scope}>
      <span className="eyebrow text-muted flex items-center gap-2">
        <ShieldAlert size={12} /> {trekSpecific && trekName ? `Guidelines for ${trekName}` : 'Important Trek Guidelines'}
      </span>

      {data.intro_note && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.6 }}
          className="mt-5 rounded-card border border-mountain-600/30 bg-surface-green px-5 py-4 flex items-start gap-4 shadow-[0_0_30px_rgba(210,119,46,0.08)]"
        >
          <div className="h-10 w-10 rounded-full bg-surface-green text-mountain-600 grid place-items-center flex-shrink-0">
            <Utensils size={16} strokeWidth={1.8} />
          </div>
          <p className="text-[14px] text-charcoal leading-relaxed">{data.intro_note}</p>
        </motion.div>
      )}

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-5">
        {data.dos?.length > 0 && (
          <GuidelineCard
            kind="do"
            title="Do's"
            items={data.dos}
          />
        )}
        {data.donts?.length > 0 && (
          <GuidelineCard
            kind="dont"
            title="Don'ts"
            items={data.donts}
          />
        )}
      </div>
    </section>
  );
}

/** Compact, collapsible Do's & Don'ts for the booking form (same source as the trek page). */
export function TrekGuidelinesSummary({ trekId, trekName }) {
  const data = useTrekGuidelines(trekId);
  const count = (data.dos?.length || 0) + (data.donts?.length || 0);
  if (!count) return null;
  return (
    <details className="rounded-card border border-line bg-white p-4 text-[13.5px] group" data-testid="booking-guidelines" data-scope={data.scope}>
      <summary className="cursor-pointer list-none flex items-center justify-between gap-3 font-semibold text-forest-900 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded">
        <span className="flex items-center gap-2">
          <ShieldAlert size={14} aria-hidden className="text-mountain-600" />
          {data.scope === 'trek' ? `Do's & Don'ts for ${trekName}` : "Trek Do's & Don'ts"}
        </span>
        <span className="text-[12px] font-medium text-muted group-open:hidden">Show</span>
        <span className="text-[12px] font-medium text-muted hidden group-open:inline">Hide</span>
      </summary>
      {data.intro_note && <p className="mt-3 text-charcoal leading-relaxed">{data.intro_note}</p>}
      {data.dos?.length > 0 && (
        <>
          <div className="mt-3 text-[11px] font-bold uppercase tracking-[0.14em] text-success">Do's</div>
          <ul className="mt-1.5 space-y-1 list-disc pl-5 text-charcoal">{data.dos.map((it, i) => <li key={`d${i}`}>{it}</li>)}</ul>
        </>
      )}
      {data.donts?.length > 0 && (
        <>
          <div className="mt-3 text-[11px] font-bold uppercase tracking-[0.14em] text-error">Don'ts</div>
          <ul className="mt-1.5 space-y-1 list-disc pl-5 text-charcoal">{data.donts.map((it, i) => <li key={`n${i}`}>{it}</li>)}</ul>
        </>
      )}
    </details>
  );
}

function GuidelineCard({ kind, title, items }) {
  const isDo = kind === 'do';
  const Icon = isDo ? CheckCircle2 : XCircle;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.7, ease: [0.7, 0, 0.2, 1] }}
      className={`rounded-card border px-5 py-5 ${
        isDo
          ? 'border-success/30 bg-success-50'
          : 'border-error/30 bg-error-50'
      }`}
    >
      <div className="flex items-center gap-2.5 mb-4">
        <Icon
          size={18}
          strokeWidth={2}
          className={isDo ? 'text-success' : 'text-error'}
        />
        <span className={`eyebrow ${isDo ? 'text-success' : 'text-error'}`}>{title}</span>
      </div>
      <ul className="space-y-2.5">
        {items.map((it, i) => (
          <motion.li
            key={it + i}
            initial={{ opacity: 0, x: isDo ? -8 : 8 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.05 + i * 0.04, duration: 0.4 }}
            className="flex gap-3 text-[14px] text-charcoal leading-relaxed"
          >
            <span className={`mt-2 h-1.5 w-1.5 rounded-full flex-shrink-0 ${
              isDo ? 'bg-success' : 'bg-error'
            }`} />
            <span>{it}</span>
          </motion.li>
        ))}
      </ul>
    </motion.div>
  );
}

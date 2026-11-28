import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle, Utensils, ShieldAlert } from 'lucide-react';
import { supabase, supabaseEnabled } from '../lib/supabase.js';

const DEFAULTS = {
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

export default function TrekGuidelines() {
  const [data, setData] = useState(DEFAULTS);

  useEffect(() => {
    if (!supabaseEnabled || !supabase) return;
    let cancelled = false;
    let channel = null;

    async function load() {
      const { data: row, error } = await supabase
        .from('trek_guidelines')
        .select('intro_note, dos, donts')
        .eq('id', 1)
        .maybeSingle();
      if (cancelled || error || !row) return;
      setData({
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

  return (
    <section className="mt-12 pt-10 border-t border-line">
      <span className="eyebrow text-muted flex items-center gap-2">
        <ShieldAlert size={12} /> Important Trek Guidelines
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
        <GuidelineCard
          kind="do"
          title="Do's"
          items={data.dos}
        />
        <GuidelineCard
          kind="dont"
          title="Don'ts"
          items={data.donts}
        />
      </div>
    </section>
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

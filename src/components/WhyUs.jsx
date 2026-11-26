import { motion } from 'framer-motion';
import { Users, Mountain, UtensilsCrossed } from 'lucide-react';

const items = [
  { icon: Users, title: 'Batch Groups', body: '30-40 trekkers per batch. Big enough for energy. Small enough to stay together on the trail.' },
  { icon: Mountain, title: 'Real Western Ghats Routes', body: 'Hand-scouted trails, no tourist circuits. Forest, fog, ridge, summit.' },
  { icon: UtensilsCrossed, title: 'Veg + Non-Veg Meals & Stay', body: 'Homestay rooms, hot meals, chai at the right altitude. Always.' }
];

const ease = [0.7, 0, 0.2, 1];

export default function WhyUs() {
  return (
    <section id="experience" className="bg-mist-50 text-charcoal py-section-sm lg:py-section border-t border-line">
      <div className="mx-auto w-full max-w-container px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, ease }}
          className="max-w-3xl"
        >
          <span className="eyebrow-brand">Why Anthariksha</span>
          <h2 className="serif mt-3 text-[32px] sm:text-h2 lg:text-[2.75rem] font-medium text-forest-900">
            Built different. <em className="italic text-mountain-600">On purpose.</em>
          </h2>
        </motion.div>

        <div className="mt-10 lg:mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-5">
          {items.map((it, i) => {
            const Icon = it.icon;
            return (
              <motion.div
                key={it.title}
                initial={{ opacity: 0, y: 40 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-80px' }}
                transition={{ duration: 0.8, ease, delay: i * 0.1 }}
                className="surface-card p-6"
              >
                <span className="h-11 w-11 grid place-items-center rounded-field bg-surface-green text-mountain-600"><Icon size={22} strokeWidth={1.6} aria-hidden /></span>
                <h3 className="serif mt-5 text-[22px] font-medium text-forest-900">{it.title}</h3>
                <p className="mt-2 text-small text-muted">{it.body}</p>
                <div className="mt-6 text-eyebrow font-bold text-muted" aria-hidden>0{i + 1}</div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

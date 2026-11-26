import { useEffect, useRef, useState } from 'react';
import { TREKS } from '../data/trekCatalog.js';
import { EXPLORE_PLACES } from '../lib/explorePlaces.js';

const STATS = [
  { suffix: '', display: TREKS.length, label: 'Listed Trail Routes' },
  { suffix: '', display: EXPLORE_PLACES.length, label: 'Nearby Heritage Stops' },
  { suffix: '', display: 2, label: 'Days Typical Weekend' },
  { suffix: '', display: 2024, label: 'Founded in Bangalore' }
];

function Counter({ display, suffix, label, started }) {
  const [n, setN] = useState(0);

  useEffect(() => {
    if (!started) return;
    let raf;
    const t0 = performance.now();
    const dur = 1100;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setN(Math.round(display * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [started, display]);

  return (
    <div className="text-center">
      <div className="serif text-4xl sm:text-5xl lg:text-6xl font-medium text-forest-900 tracking-tight">
        {n}{suffix}
      </div>
      <div className="mt-2 text-eyebrow font-bold uppercase text-muted">{label}</div>
    </div>
  );
}

export default function StatsCounters() {
  const ref = useRef(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setStarted(true); obs.disconnect(); } },
      { threshold: 0.3 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <section ref={ref} className="bg-white py-14 lg:py-20 border-y border-line">
      <div className="mx-auto w-full max-w-container px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-10">
          {STATS.map((s) => (
            <Counter key={s.label} display={s.display} suffix={s.suffix} label={s.label} started={started} />
          ))}
        </div>
        <div className="mt-10 text-center text-eyebrow font-bold uppercase text-mountain-600">— Western Ghats &amp; Beyond —</div>
      </div>
    </section>
  );
}

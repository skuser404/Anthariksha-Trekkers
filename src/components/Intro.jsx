import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { TREKS } from '../data/trekCatalog.js';
import { useCms, useSiteSettings } from '../lib/cms.js';
import { useCatalog } from '../lib/catalog.js';
import { resolveCompanyStats } from '../lib/companyStats.js';

const ease = [0.7, 0, 0.2, 1];

export default function Intro() {
  const settings = useSiteSettings();
  const { sectionsByKey } = useCms();
  const { experiences } = useCatalog();
  const routeCount = experiences?.length || TREKS.length;
  const foundedStat = useMemo(() => {
    const row = resolveCompanyStats(sectionsByKey).find((s) => s.key === 'founded_year');
    const yr = Number(row?.value);
    return Number.isFinite(yr) && yr > 1900 ? yr : 2024;
  }, [sectionsByKey]);
  return (
    <section className="bg-white text-charcoal py-section-sm lg:py-section">
      <div className="max-w-[1400px] mx-auto px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-100px' }}
          transition={{ duration: 1, ease }}
          className="lg:col-span-8"
        >
          <span className="eyebrow-brand">About the Studio</span>
          <h2 className="serif mt-8 text-xl md:text-2xl lg:text-[1.55rem] xl:text-[1.7rem] leading-[1.35] tracking-tight font-light text-charcoal max-w-xl">
            We don't sell trips. We design weekends in the wild — for people who chase fog,
            ridgelines, and the kind of sunrise you <em className="italic text-mountain-600">remember</em>, not the one you post.
          </h2>

          <motion.figure
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 1.1, ease, delay: 0.3 }}
            className="mt-12 lg:mt-16 image-hover relative overflow-hidden rounded-card aspect-[16/10] max-w-2xl"
          >
            <img
              src="/images/web/ridge-peak-1600.webp"
              alt="Kudremukh ridgeline rising above the clouds"
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-forest-950/45 via-transparent to-transparent" />
            <figcaption className="absolute bottom-4 left-5 eyebrow text-white/90">
              Kudremukh ridge · Nov 2025
            </figcaption>
          </motion.figure>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-100px' }}
          transition={{ duration: 1, ease, delay: 0.2 }}
          className="lg:col-span-4 lg:pt-32"
        >
          <div className="h-px w-12 bg-forest-900 mb-6" />
          <p className="text-base lg:text-[17px] leading-relaxed text-charcoal">
            {settings.about_story}
          </p>
          <div className="mt-10 grid grid-cols-2 gap-6">
            <Counter to={routeCount} label="Listed Routes" />
            <Counter to={foundedStat} label="Founded" />
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function Counter({ to, suffix = '', label }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-80px' });
  const [n, setN] = useState(0);

  useEffect(() => {
    if (!inView) return;
    const duration = 1200;
    const start = performance.now();
    let raf;
    const tick = (now) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setN(Math.floor(to * eased));
      if (t < 1) raf = requestAnimationFrame(tick);
      else setN(to);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, to]);

  return (
    <div ref={ref}>
      <div className="serif text-4xl text-mountain-600">
        {n}{suffix}
      </div>
      <div className="mt-2 eyebrow text-muted">{label}</div>
    </div>
  );
}

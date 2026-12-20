import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCms } from '../lib/cms.js';
import { useCatalog } from '../lib/catalog.js';
import { computeCatalogueBreakdown, resolveCompanyStats } from '../lib/companyStats.js';

function AnimatedStatValue({ raw, started }) {
  const str = String(raw || '').trim();
  const match = str.match(/^(\d+)(.*)$/);
  const target = match ? Number(match[1]) : null;
  const suffix = match ? match[2] : '';
  const [n, setN] = useState(0);

  useEffect(() => {
    if (!started || target == null) return undefined;
    let raf;
    const t0 = performance.now();
    const dur = 1100;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setN(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [started, target]);

  if (target == null) return <>{str}</>;
  return <>{started ? `${n}${suffix}` : `0${suffix}`}</>;
}

export default function StatsCounters() {
  const ref = useRef(null);
  const [started, setStarted] = useState(false);
  const { sectionsByKey } = useCms();
  const { experiences } = useCatalog();

  const milestones = useMemo(() => resolveCompanyStats(sectionsByKey), [sectionsByKey]);
  const breakdown = useMemo(() => computeCatalogueBreakdown(experiences), [experiences]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setStarted(true);
          obs.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <section ref={ref} aria-label="Company milestones and catalogue breakdown" className="bg-white py-14 lg:py-20 border-y border-line">
      <div className="mx-auto w-full max-w-container px-4 sm:px-6 lg:px-8 space-y-10">
        {milestones.length > 0 && (
          <div>
            <div className="text-center mb-6">
              <span className="eyebrow-brand">Company Milestones (CMS-Configured)</span>
            </div>
            <div className={`grid grid-cols-2 ${milestones.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-8`}>
              {milestones.map((s) => (
                <div key={s.key} className="text-center">
                  <div className="serif text-4xl sm:text-5xl lg:text-6xl font-medium text-forest-900 tracking-tight">
                    <AnimatedStatValue raw={s.value} started={started} />
                  </div>
                  <div className="mt-2 text-eyebrow font-bold uppercase text-muted">{s.label}</div>
                  {s.detail && <div className="mt-1 text-[11.5px] text-muted">{s.detail}</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-line bg-mist-50/75 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <div className="text-eyebrow font-bold uppercase text-mountain-600">Live Catalogue Footprint</div>
              <p className="text-[13px] text-muted mt-0.5">
                Unique published routes &amp; directory destinations currently indexed — custom group itineraries are also planned on request.
              </p>
            </div>
            <Link to="/experiences" className="text-[12.5px] font-bold text-sky-700 hover:underline">
              Browse all {breakdown.totalRoutes} routes →
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Total Listed Routes', value: breakdown.totalRoutes, to: '/experiences' },
              { label: 'Trekking Routes', value: breakdown.trekking, to: '/search?cat=trekking&country=in' },
              { label: 'Sightseeing & Heritage', value: breakdown.sightseeing, to: '/search?cat=sightseeing&country=in' },
              { label: 'Beach & Coastal', value: breakdown.beach, to: '/search?cat=activities&activity=beach' },
              { label: 'International Places', value: breakdown.international, to: '/destinations?view=international' },
              { label: 'Trailhead & Heritage Stops', value: breakdown.heritageStops, to: '/explore#explore-around' }
            ].map((item) => (
              <Link
                key={item.label}
                to={item.to}
                className="rounded-xl border border-line bg-white px-3.5 py-3 text-center transition hover:border-forest-700/40"
              >
                <div className="serif text-2xl font-medium text-forest-900">{item.value}</div>
                <div className="mt-1 text-[11px] font-semibold text-muted leading-tight">{item.label}</div>
              </Link>
            ))}
          </div>
        </div>

        <div className="text-center text-eyebrow font-bold uppercase text-mountain-600">— Western Ghats &amp; Beyond —</div>
      </div>
    </section>
  );
}

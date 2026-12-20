import { useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { performCloseExperience, useModalAwareSearchParams } from '../../../app/experienceNav.js';
import { AnimatePresence } from 'framer-motion';
import { SearchX } from 'lucide-react';
import { PageHero, Container, EmptyState, ButtonLink, CardSkeleton } from '../../../design/primitives.jsx';
import ExperienceCard from '../cards/ExperienceCard.jsx';
import { TrekModal } from '../../../components/FeaturedTreks.jsx';
import { useCatalog, findExperience } from '../../../lib/catalog.js';
import { DIFFICULTY_OPTIONS } from '../search/categoryConfig.js';
import { PRIORITY_IDS } from '../home/HomepageSections.jsx';
import { usePageTitle } from '../../../app/usePageTitle.js';
import { trekMeta } from '../../../config/seoMeta.js';

const FILTERS = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'trekking', label: 'Trekking', test: (x) => x.categories.includes('trekking') },
  { key: 'weekend', label: 'Weekend', test: (x) => x.isWeekend },
  { key: 'activities', label: 'Activities', test: (x) => x.categories.includes('activities') },
  { key: 'sightseeing', label: 'Sightseeing', test: (x) => x.categories.includes('sightseeing') },
  { key: 'homestay', label: 'With homestay', test: (x) => /homestay/.test(x.text) },
  { key: 'offers', label: 'On offer', test: (x) => x.offerPrice != null }
];

const rank = (x) => { const i = PRIORITY_IDS.indexOf(x.slug); return i === -1 ? 99 : i; };

/**
 * /experiences            — full catalogue with filters
 * /experiences/:slug      — same page with the existing trek detail modal
 *                           (components/FeaturedTreks.jsx → TrekModal) open,
 *                           so every listing now has a shareable URL.
 */
export default function ExperiencesPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useModalAwareSearchParams();
  const { experiences, loading } = useCatalog();
  const closingRef = useRef(false);

  useEffect(() => {
    closingRef.current = false;
  }, [slug, location.key]);
  const filterKey = params.get('offers') ? 'offers' : params.get('filter') || 'all';
  const difficulty = params.get('difficulty') || '';
  const active = FILTERS.find((f) => f.key === filterKey) || FILTERS[0];

  const list = useMemo(
    () => experiences.filter(active.test).filter((x) => !difficulty || x.difficulty === difficulty).sort((a, b) => rank(a) - rank(b)),
    [experiences, active, difficulty]
  );

  const detail = slug ? findExperience(experiences, slug) : null;
  const meta = detail ? trekMeta({ ...detail.raw, region: detail.location }) : null;
  usePageTitle(
    meta ? meta.title : 'Experiences',
    meta ? { description: meta.description, image: detail.image } : null
  );

  function closeDetail() {
    if (closingRef.current) return;
    closingRef.current = true;
    performCloseExperience({
      backgroundLocation: location.state?.backgroundLocation,
      navigate,
      search: params.toString()
    });
  }

  function setFilter(key) {
    const next = new URLSearchParams(params);
    next.delete('offers');
    if (key === 'all') next.delete('filter'); else next.set('filter', key);
    setParams(next, { replace: true });
  }

  function setDifficulty(v) {
    const next = new URLSearchParams(params);
    if (v) next.set('difficulty', v); else next.delete('difficulty');
    setParams(next, { replace: true });
  }

  return (
    <>
      <PageHero
        eyebrow={detail?.location || 'Experiences'}
        title={detail ? detail.title : 'Every trail we run, in one place'}
        intro={detail ? detail.tagline : 'Filter by style or difficulty, save favourites to your wishlist, and open any listing for the full itinerary.'}
        image={detail?.image || '/images/web/ridge-peak-1600.webp'}
        imageAlt={detail ? detail.title : ''}
      />

      <section className="bg-mist-50 py-10 lg:py-14" aria-label="Experience listings">
        <Container>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-7">
            <div role="group" aria-label="Filter experiences" className="-mx-4 px-4 flex gap-2 overflow-x-auto scrollbar-none">
              {FILTERS.map((f) => {
                const count = experiences.filter(f.test).length;
                if (f.key === 'offers' && !count) return null;
                const on = f.key === active.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFilter(f.key)}
                    className={`shrink-0 h-10 px-4 rounded-full text-[13.5px] font-bold border transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                      on ? 'bg-forest-900 text-white border-forest-900' : 'bg-white text-charcoal border-line hover:border-line-field'
                    }`}
                  >
                    {f.label} <span className={`ml-1 text-[11.5px] ${on ? 'text-sand-100/70' : 'text-muted'}`}>{count}</span>
                  </button>
                );
              })}
            </div>
            <label className="flex items-center gap-2 text-[13.5px] text-muted shrink-0">
              Difficulty
              <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="h-10 rounded-full border border-line bg-white px-3 text-[13.5px] font-semibold text-charcoal outline-none focus:ring-2 focus:ring-sky-500">
                <option value="">Any</option>
                {DIFFICULTY_OPTIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </label>
          </div>

          {loading && !experiences.length ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">{[0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)}</div>
          ) : list.length ? (
            <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {list.map((x, i) => <li key={x.slug}><ExperienceCard exp={x} index={i} /></li>)}
            </ul>
          ) : (
            <EmptyState icon={SearchX} title="Nothing matches these filters" actions={<button type="button" onClick={() => setParams({}, { replace: true })} className="h-11 px-5 rounded-full bg-forest-900 text-white text-[14px] font-bold">Clear filters</button>}>
              Try another difficulty or style.
            </EmptyState>
          )}

          {slug && !loading && !detail && (
            <div className="mt-8">
              <EmptyState icon={SearchX} title="That experience isn't listed" actions={<ButtonLink to="/experiences" variant="dark">See all experiences</ButtonLink>}>
                The link may be old, or the trip may have been retired.
              </EmptyState>
            </div>
          )}
        </Container>
      </section>

      <AnimatePresence>
        {detail && <TrekModal key={detail.slug} trek={{ ...detail.raw, price: detail.price, offerPrice: detail.offerPrice }} onClose={closeDetail} />}
      </AnimatePresence>
    </>
  );
}

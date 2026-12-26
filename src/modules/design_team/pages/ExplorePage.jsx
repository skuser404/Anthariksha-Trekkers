import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { PageHero, Container, SectionHeader, Reveal } from '../../../design/primitives.jsx';
import { FoliageSway } from '../../../design/motion.jsx';
import { CATEGORIES, PREMIUM_ACTIVITY_CARDS } from '../search/categoryConfig.js';
import ActivityCard from '../cards/ActivityCard.jsx';
import { DifficultyBadge } from '../cards/ExperienceCard.jsx';
import ExploreAround from '../../../components/ExploreAround.jsx';
import TrekGuidelines from '../../../components/TrekGuidelines.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

const DIFFICULTY_GUIDE = [
  { level: 'EASY', text: 'Short distances on clear paths with gentle gradients. Suited to first-timers with basic fitness.' },
  { level: 'EASY_MODERATE', text: 'Some steeper stretches or a longer day. Comfortable for active beginners.' },
  { level: 'MODERATE', text: 'Full-day effort with sustained climbs, uneven ground or stream crossings. Regular walking or exercise helps.' },
  { level: 'DIFFICULT', text: 'Long, steep or exposed sections, often across two days. Prior trekking experience recommended.' }
];

const PACKING = [
  'Trekking shoes with good grip (broken in)',
  'Raincoat or poncho',
  '2–3 litres of water',
  'Reusable steel or Tupperware lunch box',
  'Quick-dry clothes and a warm layer',
  'Torch or headlamp with spare batteries',
  'Personal medicines and a small first-aid pouch',
  'Government photo ID',
  'Cap, sunscreen and insect repellent',
  'A small backpack (20–30 L) with a rain cover'
];

export default function ExplorePage() {
  const { experiences } = useCatalog();
  usePageTitle('Explore');
  return (
    <>
      <PageHero
        eyebrow="Explore"
        title="Six ways into the wild"
        intro="Choose how you want to travel — then let the search panel do the rest."
        image="/images/web/forest-stream-1600.webp"
      />

      <section className="relative overflow-hidden bg-mist-50 py-14 lg:py-20" aria-labelledby="explore-cats">
        <FoliageSway side="right" tone="light" />
        <Container className="relative z-10">
          <h2 id="explore-cats" className="sr-only">Adventure categories</h2>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CATEGORIES.map((c, i) => {
              const Icon = c.icon;
              const n = experiences.filter((x) => x.categories.includes(c.key)).length;
              return (
                <Reveal as="li" key={c.key} delay={i * 0.05}>
                  <Link to={`/?tab=${c.key}#search`} className="group flex h-full items-start gap-4 rounded-card border border-line bg-white p-5 shadow-card hover:shadow-lift hover:-translate-y-1 transition-[transform,box-shadow] duration-base outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30">
                    <span className="h-12 w-12 shrink-0 grid place-items-center rounded-field bg-surface-green text-mountain-600 group-hover:bg-forest-900 group-hover:text-white transition-colors duration-base"><Icon size={22} aria-hidden /></span>
                    <span className="flex-1">
                      <span className="block text-[12px] font-bold tracking-[0.14em] text-mountain-600">{c.label}</span>
                      <span className="block mt-1 text-[16px] font-bold text-forest-900">{c.blurb}</span>
                      <span className="block mt-1 text-[13px] text-muted">{n ? `${n} listed experience${n > 1 ? 's' : ''}` : 'Planned on request'}</span>
                    </span>
                    <ArrowRight size={18} className="mt-1 text-line-field group-hover:text-forest-900 transition-colors" aria-hidden />
                  </Link>
                </Reveal>
              );
            })}
          </ul>

          <div className="mt-14 pt-10 border-t border-line">
            <SectionHeader
              eyebrow="By activity style"
              title="Trekking, camping, photography & group outings"
              intro="Pick an experience format to explore matching trails or send a custom request."
            />
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
              {PREMIUM_ACTIVITY_CARDS.map((card, i) => {
                const count = card.countFrom ? card.countFrom(experiences) : null;
                const label =
                  count != null
                    ? count > 0
                      ? `${count} experience${count > 1 ? 's' : ''}`
                      : 'On request'
                    : card.fallbackLabel;
                return <ActivityCard key={card.key} item={card} countLabel={label} index={i} />;
              })}
            </ul>
          </div>
        </Container>
      </section>

      <ExploreAround />

      <section className="bg-white py-16 lg:py-24">
        <Container>
          <div id="difficulty" className="scroll-mt-header-gap">
            <SectionHeader eyebrow="Guide" title="Difficulty levels explained" intro="How we use these labels. Each trek page lists its own distance and duration; your trek lead will brief you on conditions before you start." />
            <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {DIFFICULTY_GUIDE.map((d) => (
                <li key={d.level} className="rounded-card border border-line p-5">
                  <DifficultyBadge level={d.level} />
                  <p className="mt-3 text-[14.5px] leading-relaxed text-muted">{d.text}</p>
                </li>
              ))}
            </ul>
          </div>

          <div id="packing" className="scroll-mt-header-gap mt-20">
            <SectionHeader eyebrow="Guide" title="Weekend trek packing list" intro="The essentials for a one- or two-day Western Ghats trek. Your trip page may add trek-specific items." />
            <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-3 max-w-4xl">
              {PACKING.map((p) => (
                <li key={p} className="flex items-start gap-3 text-[15px] text-charcoal">
                  <span className="mt-0.5 h-6 w-6 shrink-0 grid place-items-center rounded-full bg-mountain-100 text-mountain-600"><Check size={14} aria-hidden /></span>
                  {p}
                </li>
              ))}
            </ul>
          </div>

          <div id="guidelines" className="scroll-mt-header-gap mt-20 text-charcoal">
            <SectionHeader eyebrow="Guide" title="Trail rules & etiquette" intro="Our standing guidelines for every departure." />
            <TrekGuidelines />
          </div>
        </Container>
      </section>
    </>
  );
}

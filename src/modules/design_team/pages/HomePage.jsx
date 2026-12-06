import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import ExperienceHero from '../../themes/ThemeHeroLayouts.jsx';
import ExperienceCampaignBand from '../../themes/ExperienceCampaignBand.jsx';
import { FestivalCategoryCards, FestivalStateBand } from '../../themes/FestivalHomeSections.jsx';
import {
  TrendingDestinations, PopularTreks, WeekendGetaways, AdventureActivities, SightseeingDestinations,
  FeaturedHomestays, InternationalAdventures, SpecialOffers, CustomerReviews, TravelGuides, HomepageFaqs, Newsletter
} from '../home/HomepageSections.jsx';
import DestinationExplorerCards from '../home/DestinationExplorerCards.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import { useCms } from '../../../lib/cms.js';
import { useSiteTheme } from '../../../lib/theme.js';
import { CATEGORY_KEYS } from '../search/categoryConfig.js';
import { EXPLORER_SECTION_KEY, placeExplorerSection } from '../../../lib/themeCatalog.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

const DEFAULT_HOME_KEYS = [
  'hero', 'destination_explorer', 'trending', 'popular', 'weekend', 'activities', 'sightseeing',
  'homestays', 'international', 'offers', 'reviews', 'guides', 'faqs', 'newsletter'
];

// Orders saved before the destination explorer cards existed get them above
// Trending destinations (see placeExplorerSection), not appended at the end.
function withExplorerSection(ordered) {
  if (ordered.some((s) => s.key === EXPLORER_SECTION_KEY)) return ordered;
  const at = placeExplorerSection(ordered.map((s) => s.key)).indexOf(EXPLORER_SECTION_KEY);
  const out = [...ordered];
  out.splice(at, 0, { key: EXPLORER_SECTION_KEY, visible: true });
  return out;
}

export default function HomePage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab = CATEGORY_KEYS.includes(raw) ? raw : 'trekking';
  const { experiences, loading } = useCatalog();
  const { visualPagesByKey } = useCms();
  const { currentTheme } = useSiteTheme();

  const homeConfig = visualPagesByKey?.home || null;
  usePageTitle(homeConfig?.seo_title || null);

  // Keep the selected category in the URL (shareable, back-button friendly)
  const onCategoryChange = (k) => setParams(k === 'trekking' ? {} : { tab: k }, { replace: true });

  const renderedOrder = useMemo(() => {
    const exp = currentTheme?.experience;
    const isFestivalOverride = Boolean(currentTheme?.slug && currentTheme.slug !== 'forest-standard' && Array.isArray(exp?.sectionOrder));
    const hiddenByTheme = new Set(isFestivalOverride ? (exp.hiddenSections || []) : []);

    if (isFestivalOverride) {
      const seen = new Set();
      const ordered = [];
      for (const k of exp.sectionOrder) {
        if (!k || seen.has(k)) continue;
        seen.add(k);
        ordered.push({ key: k, visible: !hiddenByTheme.has(k) });
      }
      const placed = withExplorerSection(ordered);
      for (const k of DEFAULT_HOME_KEYS) {
        if (!placed.some((s) => s.key === k)) placed.push({ key: k, visible: !hiddenByTheme.has(k) });
      }
      return placed;
    }

    const cmsSections = Array.isArray(homeConfig?.sections) ? homeConfig.sections : null;
    if (!cmsSections || !cmsSections.length) {
      return DEFAULT_HOME_KEYS.map((k) => ({ key: k, visible: true }));
    }
    const seen = new Set();
    const ordered = [];
    for (const sec of cmsSections) {
      if (!sec?.key || seen.has(sec.key)) continue;
      seen.add(sec.key);
      ordered.push({ key: sec.key, visible: sec.visible !== false, layout: sec.layout });
    }
    const placed = withExplorerSection(ordered);
    for (const k of DEFAULT_HOME_KEYS) {
      if (!placed.some((s) => s.key === k)) placed.push({ key: k, visible: true });
    }
    return placed;
  }, [homeConfig, currentTheme]);

  const sectionsMap = {
    hero: <ExperienceHero key="hero" category={tab} onCategoryChange={onCategoryChange} />,
    festival_campaign: <ExperienceCampaignBand key="festival_campaign" id="festival-campaign" />,
    destination_explorer: <DestinationExplorerCards key="destination_explorer" />,
    // Festival-only sections (render nothing unless a festival design is live)
    category_cards: <FestivalCategoryCards key="category_cards" />,
    state_band: <FestivalStateBand key="state_band" />,
    trending: <TrendingDestinations key="trending" experiences={experiences} />,
    popular: <PopularTreks key="popular" experiences={experiences} loading={loading} />,
    weekend: <WeekendGetaways key="weekend" experiences={experiences} loading={loading} />,
    activities: <AdventureActivities key="activities" experiences={experiences} />,
    sightseeing: <SightseeingDestinations key="sightseeing" />,
    homestays: <FeaturedHomestays key="homestays" experiences={experiences} />,
    international: <InternationalAdventures key="international" />,
    offers: <SpecialOffers key="offers" experiences={experiences} />,
    reviews: <CustomerReviews key="reviews" />,
    guides: <TravelGuides key="guides" />,
    faqs: <HomepageFaqs key="faqs" />,
    newsletter: <Newsletter key="newsletter" />
  };

  return (
    <>
      {renderedOrder
        .filter((s) => s.visible && sectionsMap[s.key])
        .map((s) => sectionsMap[s.key])}
    </>
  );
}

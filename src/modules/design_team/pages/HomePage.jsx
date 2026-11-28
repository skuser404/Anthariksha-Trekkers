import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import HomeHero from '../home/HomeHero.jsx';
import {
  TrendingDestinations, PopularTreks, WeekendGetaways, AdventureActivities, SightseeingDestinations,
  FeaturedHomestays, InternationalAdventures, SpecialOffers, CustomerReviews, TravelGuides, Newsletter
} from '../home/HomepageSections.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import { useCms } from '../../../lib/cms.js';
import { CATEGORY_KEYS } from '../search/categoryConfig.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

const DEFAULT_HOME_KEYS = [
  'hero', 'trending', 'popular', 'weekend', 'activities', 'sightseeing',
  'homestays', 'international', 'offers', 'reviews', 'guides', 'newsletter'
];

export default function HomePage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab = CATEGORY_KEYS.includes(raw) ? raw : 'trekking';
  const { experiences, loading } = useCatalog();
  const { visualPagesByKey } = useCms();

  const homeConfig = visualPagesByKey?.home || null;
  usePageTitle(homeConfig?.seo_title || null);

  // Keep the selected category in the URL (shareable, back-button friendly)
  const onCategoryChange = (k) => setParams(k === 'trekking' ? {} : { tab: k }, { replace: true });

  const renderedOrder = useMemo(() => {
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
    for (const k of DEFAULT_HOME_KEYS) {
      if (!seen.has(k)) ordered.push({ key: k, visible: true });
    }
    return ordered;
  }, [homeConfig]);

  const sectionsMap = {
    hero: <HomeHero key="hero" category={tab} onCategoryChange={onCategoryChange} />,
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

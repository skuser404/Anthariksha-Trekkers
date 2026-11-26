import { useSearchParams } from 'react-router-dom';
import HomeHero from '../home/HomeHero.jsx';
import {
  TrendingDestinations, PopularTreks, WeekendGetaways, AdventureActivities, SightseeingDestinations,
  FeaturedHomestays, InternationalAdventures, SpecialOffers, CustomerReviews, TravelGuides, Newsletter
} from '../home/HomepageSections.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import { CATEGORY_KEYS } from '../search/categoryConfig.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

export default function HomePage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab = CATEGORY_KEYS.includes(raw) ? raw : 'trekking';
  const { experiences, loading } = useCatalog();
  usePageTitle(null);

  // Keep the selected category in the URL (shareable, back-button friendly)
  const onCategoryChange = (k) => setParams(k === 'trekking' ? {} : { tab: k }, { replace: true });

  return (
    <>
      <HomeHero category={tab} onCategoryChange={onCategoryChange} />
      <TrendingDestinations experiences={experiences} />
      <PopularTreks experiences={experiences} loading={loading} />
      <WeekendGetaways experiences={experiences} loading={loading} />
      <AdventureActivities experiences={experiences} />
      <SightseeingDestinations />
      <FeaturedHomestays experiences={experiences} />
      <InternationalAdventures />
      <SpecialOffers experiences={experiences} />
      <CustomerReviews />
      <TravelGuides />
      <Newsletter />
    </>
  );
}

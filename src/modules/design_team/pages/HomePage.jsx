import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import ExperienceHero from '../../themes/ThemeHeroLayouts.jsx';
import ExperienceCampaignBand from '../../themes/ExperienceCampaignBand.jsx';
import { FestivalCategoryCards, FestivalStateBand } from '../../themes/FestivalHomeSections.jsx';
import MobileHomeDiscovery from '../home/MobileHomeDiscovery.jsx';
import TrendingSeasonalTreks from '../home/TrendingSeasonalTreks.jsx';
import NewYear2027CampaignSection from '../home/NewYear2027CampaignSection.jsx';
import GokarnaNewYearCampaignBanner from '../home/GokarnaNewYearCampaignBanner.jsx';
import {
  TrendingDestinations, PopularTreks, WeekendGetaways, AdventureActivities, SightseeingDestinations,
  FeaturedHomestays, InternationalAdventures, SpecialOffers, CustomerReviews, TravelGuides, HomepageFaqs, Newsletter
} from '../home/HomepageSections.jsx';
import DestinationExplorerCards from '../home/DestinationExplorerCards.jsx';
import RecentGroupPhotos from '../../../components/RecentGroupPhotos.jsx';
import ChristmasHomepageAccent from '../../../components/ChristmasHomepageAccent.jsx';
import FestivalGreetingRotator from '../../../components/FestivalGreetingRotator.jsx';
import { useRegionalFestival } from '../../../hooks/useRegionalFestival.js';
import { Container } from '../../../design/primitives.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import { useCms } from '../../../lib/cms.js';
import { useSiteTheme } from '../../../lib/theme.js';
import { CATEGORY_KEYS } from '../search/categoryConfig.js';
import { EXPLORER_SECTION_KEY, placeExplorerSection } from '../../../lib/themeCatalog.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

const DEFAULT_HOME_KEYS = [
  'hero', 'gokarna_ny27', 'destination_explorer', 'trending', 'ny27_treks', 'trending_seasonal', 'popular', 'weekend', 'activities', 'sightseeing',
  'homestays', 'international', 'offers', 'group_photos', 'reviews', 'guides', 'faqs', 'newsletter'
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

function withSeasonalSpotlightSections(ordered, hiddenSet = new Set()) {
  const out = [...ordered];
  const insertBeforeKey = (key, targetKey) => {
    if (out.some((s) => s.key === key)) return;
    const idx = out.findIndex((s) => s.key === targetKey);
    const entry = { key, visible: !hiddenSet.has(key) };
    if (idx >= 0) out.splice(idx, 0, entry);
    else out.push(entry);
  };
  const anchor = out.some((s) => s.key === 'popular') ? 'popular' : out.some((s) => s.key === 'trending') ? 'trending' : null;
  // Keep Gokarna strictly in the upper homepage band (above destination_explorer)
  // even if a CMS/theme order lists gokarna_ny27 lower down.
  const existingGokIdx = out.findIndex((s) => s.key === 'gokarna_ny27');
  const existingGok = existingGokIdx >= 0 ? out.splice(existingGokIdx, 1)[0] : { key: 'gokarna_ny27', visible: !hiddenSet.has('gokarna_ny27') };
  const gokTarget = out.some((s) => s.key === 'destination_explorer') ? 'destination_explorer' : anchor || 'newsletter';
  const gokAt = out.findIndex((s) => s.key === gokTarget);
  if (gokAt >= 0) out.splice(gokAt, 0, existingGok);
  else out.push(existingGok);
  if (anchor) {
    insertBeforeKey('ny27_treks', anchor);
    insertBeforeKey('trending_seasonal', anchor);
  } else {
    insertBeforeKey('ny27_treks', 'newsletter');
    insertBeforeKey('trending_seasonal', 'newsletter');
  }
  insertBeforeKey('group_photos', out.some((s) => s.key === 'reviews') ? 'reviews' : 'newsletter');
  return out;
}

export default function HomePage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab = CATEGORY_KEYS.includes(raw) ? raw : 'trekking';
  const { experiences, loading } = useCatalog();
  const { visualPagesByKey } = useCms();
  const { currentTheme } = useSiteTheme();
  const regional = useRegionalFestival();
  const usesSceneHero = Boolean(
    currentTheme?.slug &&
    currentTheme.slug !== 'forest-standard' &&
    currentTheme?.experience?.festivalDesign &&
    currentTheme?.experience?.heroScene &&
    currentTheme.experience.heroScene !== 'off'
  );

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
      const result = withSeasonalSpotlightSections(placed, hiddenByTheme);
      for (const k of DEFAULT_HOME_KEYS) {
        if (!result.some((s) => s.key === k)) result.push({ key: k, visible: !hiddenByTheme.has(k) });
      }
      return result;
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
    const result = withSeasonalSpotlightSections(placed);
    for (const k of DEFAULT_HOME_KEYS) {
      if (!result.some((s) => s.key === k)) result.push({ key: k, visible: true });
    }
    return result;
  }, [homeConfig, currentTheme]);

  const gokarnaNyExperience = useMemo(
    () => experiences.find((x) => x.slug === 'gokarna-beachside-new-year-2027' || x.id === 'gokarna-beachside-new-year-2027') || null,
    [experiences]
  );

  const gokarnaNyVisible = renderedOrder.some((s) => s.key === 'gokarna_ny27' && s.visible);

  const sectionsMap = {
    hero: (
      <div key="hero">
        <ExperienceHero category={tab} onCategoryChange={onCategoryChange} />
        {!usesSceneHero && regional.hasActiveFestival && regional.greetings.length > 0 && (
          <div className="bg-forest-950 border-b border-white/10">
            <Container className="py-2.5">
              <FestivalGreetingRotator
                greetings={regional.greetings}
                region={regional.region}
                onRegionChange={regional.setRegion}
                variant="bar"
                showRegionSwitcher
                className="border-0 bg-transparent"
              />
            </Container>
          </div>
        )}
        <MobileHomeDiscovery />
        <ChristmasHomepageAccent />
      </div>
    ),
    festival_campaign: <ExperienceCampaignBand key="festival_campaign" id="festival-campaign" />,
    ny27_treks: <NewYear2027CampaignSection key="ny27_treks" experiences={experiences} />,
    gokarna_ny27: <GokarnaNewYearCampaignBanner key="gokarna_ny27" experience={gokarnaNyExperience} homepageOnly />,
    destination_explorer: <DestinationExplorerCards key="destination_explorer" />,
    // Festival-only sections (render nothing unless a festival design is live)
    category_cards: <FestivalCategoryCards key="category_cards" />,
    state_band: <FestivalStateBand key="state_band" />,
    trending_seasonal: (
      <TrendingSeasonalTreks
        key="trending_seasonal"
        experiences={experiences}
        loading={loading}
        excludeGokarnaCampaign={gokarnaNyVisible}
      />
    ),
    trending: <TrendingDestinations key="trending" experiences={experiences} />,
    popular: <PopularTreks key="popular" experiences={experiences} loading={loading} />,
    weekend: <WeekendGetaways key="weekend" experiences={experiences} loading={loading} excludeGokarna={gokarnaNyVisible} />,
    activities: <AdventureActivities key="activities" experiences={experiences} />,
    sightseeing: <SightseeingDestinations key="sightseeing" />,
    homestays: <FeaturedHomestays key="homestays" experiences={experiences} />,
    international: <InternationalAdventures key="international" />,
    offers: <SpecialOffers key="offers" experiences={experiences} />,
    group_photos: <RecentGroupPhotos key="group_photos" />,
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

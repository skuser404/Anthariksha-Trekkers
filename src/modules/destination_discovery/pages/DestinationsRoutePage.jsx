import { useParams } from 'react-router-dom';
import { useModalAwareSearchParams } from '../../../app/experienceNav.js';
import DestinationDiscoveryPage from './DestinationDiscoveryPage.jsx';
import DestinationDetailPage from './DestinationDetailPage.jsx';
import DestinationExplorerPage from './DestinationExplorerPage.jsx';
import { EXPLORER_VIEWS } from '../data/explorerData.js';

// Filter parameters of the full destination directory (DestinationDiscoveryPage).
const DIRECTORY_PARAMS = ['q', 'category', 'country', 'region', 'district', 'city', 'destination'];

/**
 * Sector 02 route entry point.
 *   /destinations/:placeId  and  /destinations?place=<id>   → destination detail
 *   /destinations?view=india | international | popular       → destination explorer
 *   /destinations?view=all, or any directory filter
 *     (?q=&category=&country=&region=…)                       → full directory (unchanged)
 *   /destinations                                             → explorer, India view
 */
export default function DestinationsRoutePage() {
  const { placeId } = useParams();
  const [searchParams] = useModalAwareSearchParams();
  const activePlace = placeId || searchParams.get('place') || '';

  if (activePlace) {
    return <DestinationDetailPage placeId={activePlace} />;
  }

  const view = searchParams.get('view');
  if (EXPLORER_VIEWS.includes(view)) return <DestinationExplorerPage view={view} />;
  if (view === 'all' || DIRECTORY_PARAMS.some((k) => searchParams.get(k))) return <DestinationDiscoveryPage />;
  return <DestinationExplorerPage view="india" />;
}

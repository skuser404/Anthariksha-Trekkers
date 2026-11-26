import { useParams, useSearchParams } from 'react-router-dom';
import DestinationDiscoveryPage from './DestinationDiscoveryPage.jsx';
import DestinationDetailPage from './DestinationDetailPage.jsx';

/**
 * Sector 02 route entry point.
 * Supports both clean detail URLs (`/destinations/:placeId`) and Sector 01's
 * existing query links (`/destinations?place=<id>`), while `/destinations`
 * (with optional filter params `?q=&category=&country=&region=...`) renders
 * the discovery landing page.
 */
export default function DestinationsRoutePage() {
  const { placeId } = useParams();
  const [searchParams] = useSearchParams();
  const activePlace = placeId || searchParams.get('place') || '';

  if (activePlace) {
    return <DestinationDetailPage placeId={activePlace} />;
  }
  return <DestinationDiscoveryPage />;
}

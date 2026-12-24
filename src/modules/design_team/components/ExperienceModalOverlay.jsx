import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { TrekModal } from '../../../components/FeaturedTreks.jsx';
import Modal from '../../../design/Modal.jsx';
import { useCatalog, findExperience } from '../../../lib/catalog.js';
import { performCloseExperience } from '../../../app/experienceNav.js';
import { useTrekPageSeo } from '../../../app/useTrekPageSeo.js';

/**
 * URL-driven TrekModal overlay rendered over the preserved background route in
 * PublicLayout whenever the user opens `/experiences/:slug` from inside the app.
 */
export default function ExperienceModalOverlay({ slug, backgroundLocation }) {
  const { experiences, loading, isLive } = useCatalog();
  const navigate = useNavigate();
  const location = useLocation();
  const detail = slug ? findExperience(experiences, slug) : null;
  useTrekPageSeo(slug, Boolean(detail), isLive);
  const closingRef = useRef(false);

  useEffect(() => {
    closingRef.current = false;
  }, [slug, location.key]);

  function handleClose() {
    if (closingRef.current) return;
    closingRef.current = true;
    performCloseExperience({
      backgroundLocation: backgroundLocation || location.state?.backgroundLocation,
      navigate,
      search: backgroundLocation?.search || ''
    });
  }

  return (
    <AnimatePresence>
      {detail && (
        <TrekModal
          key={detail.slug}
          trek={{ ...detail.raw, price: detail.price, offerPrice: detail.offerPrice }}
          onClose={handleClose}
        />
      )}
      {!loading && slug && !detail && (
        <Modal onClose={handleClose} labelledBy="exp-missing-title" size="sm" closeLabel="Close">
          <div className="p-6 text-center space-y-3">
            <h2 id="exp-missing-title" className="serif text-2xl font-medium text-forest-900">
              Trip details unavailable
            </h2>
            <p className="text-sm text-muted">
              This experience could not be found in the published catalogue right now.
            </p>
            <button type="button" onClick={handleClose} className="btn btn-primary btn-sm">
              Close
            </button>
          </div>
        </Modal>
      )}
    </AnimatePresence>
  );
}

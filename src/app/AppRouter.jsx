import { Component, lazy, Suspense, useRef } from 'react';
import { BrowserRouter, Routes, Route, Outlet, Navigate, useLocation, useOutlet } from 'react-router-dom';
import { isBackgroundModalActive, isSameBaseLocation } from './experienceNav.js';
import { MotionConfig, motion } from 'framer-motion';
import { Loader2, AlertTriangle, Phone, MessageCircle, RefreshCw } from 'lucide-react';

import AnnouncementBanner from '../components/AnnouncementBanner.jsx';
import ContactUsFloat from '../components/ContactUsFloat.jsx';
import BookingModal from '../components/BookingModal.jsx';
import CampaignPopup from '../components/CampaignPopup.jsx';
import CustomerAuthModal from '../components/CustomerAuthModal.jsx';
import { ThemeAtmosphereOverlay } from '../modules/themes/ThemeDecorations.jsx';
import { useSiteTheme } from '../lib/theme.js';
import CookieConsent from '../components/CookieConsent.jsx';
import MainHeader from '../modules/design_team/header/MainHeader.jsx';
import MainFooter from '../modules/design_team/footer/MainFooter.jsx';
import MobileBottomNav from '../modules/design_team/navigation/MobileBottomNav.jsx';
import { CONTACT } from '../modules/design_team/header/navConfig.js';
import { ThemeProvider } from '../lib/theme.js';
import { CmsProvider } from '../lib/cms.js';
import { CatalogProvider } from '../lib/catalog.js';
import { useSession } from '../lib/auth.js';
import ScrollManager from './ScrollManager.jsx';
import SeoManager from './SeoManager.jsx';
import AuthReturnForwarder from './AuthReturnForwarder.jsx';
import HomePage from '../modules/design_team/pages/HomePage.jsx';

// Inner pages are code-split; the homepage ships in the main bundle.
const SearchPage = lazy(() => import('../modules/design_team/pages/SearchPage.jsx'));
const ExperiencesPage = lazy(() => import('../modules/design_team/pages/ExperiencesPage.jsx'));
const DestinationsPage = lazy(() => import('../modules/destination_discovery/pages/DestinationsRoutePage.jsx'));
const ExplorePage = lazy(() => import('../modules/design_team/pages/ExplorePage.jsx'));
const OffersPage = lazy(() => import('../modules/design_team/pages/OffersPage.jsx'));
const GokarnaNewYearPage = lazy(() => import('../modules/design_team/pages/GokarnaNewYearPage.jsx'));
const CertificateVerifyPage = lazy(() => import('../modules/design_team/pages/CertificateVerifyPage.jsx'));
const AboutPage = lazy(() => import('../modules/design_team/pages/InfoPages.jsx').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import('../modules/design_team/pages/InfoPages.jsx').then((m) => ({ default: m.ContactPage })));
const WishlistPage = lazy(() => import('../modules/design_team/pages/AccountPages.jsx').then((m) => ({ default: m.WishlistPage })));
const ReviewPage = lazy(() => import('../modules/reviews/ReviewPage.jsx'));
const LoginPage = lazy(() => import('../modules/design_team/pages/AccountPages.jsx').then((m) => ({ default: m.LoginPage })));
const NotFoundPage = lazy(() => import('../modules/design_team/pages/AccountPages.jsx').then((m) => ({ default: m.NotFoundPage })));
const ProfilePage = lazy(() => import('../modules/design_team/pages/ProfilePage.jsx'));
const MyBookingsPage = lazy(() => import('../modules/design_team/pages/MyBookingsPage.jsx'));
const PrivacyDashboardPage = lazy(() => import('../modules/design_team/pages/PrivacyDashboardPage.jsx'));
const UnsubscribePage = lazy(() => import('../modules/design_team/pages/UnsubscribePage.jsx'));
const FaqPage = lazy(() => import('../modules/design_team/pages/PublicCmsPages.jsx').then((m) => ({ default: m.FaqPage })));
const GalleryPage = lazy(() => import('../modules/design_team/pages/PublicCmsPages.jsx').then((m) => ({ default: m.GalleryPage })));
const PricingPage = lazy(() => import('../modules/design_team/pages/PublicCmsPages.jsx').then((m) => ({ default: m.PricingPage })));
const PackagesPage = lazy(() => import('../modules/design_team/pages/PublicCmsPages.jsx').then((m) => ({ default: m.PackagesPage })));
const HomestaysPage = lazy(() => import('../modules/design_team/pages/HomestaysPage.jsx'));
const PrivacyPolicyPage = lazy(() => import('../modules/legal/LegalPages.jsx').then((m) => ({ default: m.PrivacyPolicyPage })));
const TermsConditionsPage = lazy(() => import('../modules/legal/LegalPages.jsx').then((m) => ({ default: m.TermsConditionsPage })));
const RefundPolicyPage = lazy(() => import('../modules/legal/LegalPages.jsx').then((m) => ({ default: m.RefundPolicyPage })));
const BookingPolicyPage = lazy(() => import('../modules/legal/LegalPages.jsx').then((m) => ({ default: m.BookingPolicyPage })));
const CookiePolicyPage = lazy(() => import('../modules/legal/LegalPages.jsx').then((m) => ({ default: m.CookiePolicyPage })));
const DataProtectionPage = lazy(() => import('../modules/legal/LegalPages.jsx').then((m) => ({ default: m.DataProtectionPage })));
const SubprocessorsPage = lazy(() => import('../modules/legal/LegalPages.jsx').then((m) => ({ default: m.SubprocessorsPage })));
const StateLandingPage = lazy(() => import('../modules/state_tourism/pages/StateLandingPage.jsx'));
const StateDestinationDetailPage = lazy(() => import('../modules/state_tourism/pages/StateDestinationDetailPage.jsx'));
const StateItinerariesPage = lazy(() => import('../modules/state_tourism/pages/StateItinerariesPage.jsx'));
const StateItineraryDetailPage = lazy(() => import('../modules/state_tourism/pages/StateItineraryDetailPage.jsx'));
const ExperienceModalOverlay = lazy(() => import('../modules/design_team/components/ExperienceModalOverlay.jsx'));

function ProtectedCustomerRoute({ children }) {
  const { user, ready } = useSession();
  const location = useLocation();
  if (!ready) return <PageFallback />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

class PublicErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('[public-error-boundary]', error, info?.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <section role="alert" className="min-h-[70vh] bg-mist-50 pt-[120px] pb-20 px-4 flex items-center justify-center">
          <div className="max-w-lg w-full surface-card p-8 text-center">
            <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-error-50 text-error">
              <AlertTriangle size={22} aria-hidden />
            </div>
            <h1 className="serif text-h3 font-medium text-forest-900">Something went wrong loading this page</h1>
            <p className="mt-2 text-small text-muted">
              Please refresh the page, or reach our trek coordinators directly by phone or WhatsApp.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2.5">
              <button type="button" onClick={() => window.location.reload()} className="btn btn-primary">
                <RefreshCw size={15} aria-hidden /> Reload page
              </button>
              <a href={CONTACT.whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-soft">
                <MessageCircle size={15} aria-hidden /> WhatsApp us
              </a>
              <a href={CONTACT.phoneHref} className="btn btn-secondary">
                <Phone size={15} aria-hidden /> {CONTACT.phoneDisplay}
              </a>
            </div>
          </div>
        </section>
      );
    }
    return this.props.children;
  }
}

function PageFallback() {
  // Full screen height keeps the footer out of view until the page arrives, so it does not jump.
  return (
    <div className="min-h-screen bg-mist-50 pt-[120px] flex items-start justify-center text-muted" role="status">
      <span className="inline-flex items-center gap-2 text-small"><Loader2 size={18} className="animate-spin text-mountain-600" aria-hidden /> Loading…</span>
    </div>
  );
}

function PublicLayout() {
  const location = useLocation();
  const outlet = useOutlet();
  const bgOutletRef = useRef(null);
  const modalMountedRef = useRef(false);
  const { currentTheme } = useSiteTheme();

  const bgLocation = isBackgroundModalActive(location) ? location.state.backgroundLocation : null;
  const modalSlug = bgLocation
    ? location.pathname.replace(/^\/experiences\/([^/]+)\/?$/, '$1')
    : null;
  const activeBg = bgLocation && bgOutletRef.current && isSameBaseLocation(bgOutletRef.current.location, bgLocation)
    ? bgOutletRef.current
    : null;
  if (activeBg && modalSlug) modalMountedRef.current = true;

  if (!bgLocation) {
    bgOutletRef.current = {
      location: { pathname: location.pathname, search: location.search, hash: location.hash },
      outlet
    };
  }

  const displayLocation = activeBg ? activeBg.location : location;
  const rawPath = displayLocation.pathname || '/';
  const routeBoundaryKey = rawPath.startsWith('/experiences/')
    ? '/experiences'
    : rawPath.startsWith('/destinations/')
      ? '/destinations'
      : rawPath;
  const motionKey = rawPath.split('/')[1] || 'home';
  const isReviewRoute = rawPath === '/review' || rawPath.startsWith('/review/');

  return (
    <div className="relative min-h-screen bg-mist-50 text-charcoal [color-scheme:light]">
      {!isReviewRoute && (
        <ThemeAtmosphereOverlay effect={currentTheme?.experience?.animationEffect} themeSlug={currentTheme?.slug} />
      )}
      <AnnouncementBanner />
      <MainHeader />
      <main id="main" tabIndex={-1} className="outline-none">
        <PublicErrorBoundary key={routeBoundaryKey}>
          <Suspense fallback={<PageFallback />}>
            {/* Subtle page transition keyed by path (query and modal overlay changes keep background mounted) */}
            <motion.div key={motionKey} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
              {activeBg ? activeBg.outlet : outlet}
            </motion.div>
          </Suspense>
        </PublicErrorBoundary>
      </main>
      <MainFooter />
      <MobileBottomNav />
      <ContactUsFloat />
      <BookingModal />
      <CampaignPopup />
      <CustomerAuthModal />
      <CookieConsent />
      {modalMountedRef.current && (
        <Suspense fallback={null}>
          <ExperienceModalOverlay
            slug={activeBg ? modalSlug : null}
            backgroundLocation={activeBg ? bgLocation : null}
          />
        </Suspense>
      )}
    </div>
  );
}

export default function AppRouter() {
  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      {/* Respects the OS "reduce motion" setting for every framer animation */}
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <CmsProvider>
            <CatalogProvider>
            <AuthReturnForwarder />
            <ScrollManager />
            <SeoManager />
            <Routes>
              <Route element={<PublicLayout />}>
                <Route index element={<HomePage />} />
                <Route path="search" element={<SearchPage />} />
                <Route path="experiences" element={<ExperiencesPage />} />
                <Route path="experiences/:slug" element={<ExperiencesPage />} />
                <Route path="destinations" element={<DestinationsPage />} />
                <Route path="destinations/:placeId" element={<DestinationsPage />} />
                <Route path="tamil-nadu" element={<StateLandingPage stateCode="TN" />} />
                <Route path="tamil-nadu/destinations/:slug" element={<StateDestinationDetailPage stateCode="TN" />} />
                <Route path="tamil-nadu/itineraries" element={<StateItinerariesPage stateCode="TN" />} />
                <Route path="tamil-nadu/itineraries/:slug" element={<StateItineraryDetailPage stateCode="TN" />} />
                <Route path="kerala" element={<StateLandingPage stateCode="KL" />} />
                <Route path="kerala/destinations/:slug" element={<StateDestinationDetailPage stateCode="KL" />} />
                <Route path="kerala/itineraries" element={<StateItinerariesPage stateCode="KL" />} />
                <Route path="kerala/itineraries/:slug" element={<StateItineraryDetailPage stateCode="KL" />} />
                <Route path="maharashtra" element={<StateLandingPage stateCode="MH" />} />
                <Route path="maharashtra/destinations/:slug" element={<StateDestinationDetailPage stateCode="MH" />} />
                <Route path="maharashtra/itineraries" element={<StateItinerariesPage stateCode="MH" />} />
                <Route path="maharashtra/itineraries/:slug" element={<StateItineraryDetailPage stateCode="MH" />} />
                <Route path="andhra-pradesh" element={<StateLandingPage stateCode="AP" />} />
                <Route path="andhra-pradesh/destinations/:slug" element={<StateDestinationDetailPage stateCode="AP" />} />
                <Route path="andhra-pradesh/itineraries" element={<StateItinerariesPage stateCode="AP" />} />
                <Route path="andhra-pradesh/itineraries/:slug" element={<StateItineraryDetailPage stateCode="AP" />} />
                <Route path="packages" element={<PackagesPage />} />
                <Route path="homestays" element={<HomestaysPage />} />
                <Route path="pricing" element={<PricingPage />} />
                <Route path="gallery" element={<GalleryPage />} />
                <Route path="faq" element={<FaqPage />} />
                <Route path="explore" element={<ExplorePage />} />
                <Route path="offers" element={<OffersPage />} />
                <Route path="new-year-gokarna-2027" element={<GokarnaNewYearPage />} />
                <Route path="verify-certificate" element={<CertificateVerifyPage />} />
                <Route path="campaigns/gokarna-new-year-2027" element={<Navigate to="/new-year-gokarna-2027" replace />} />
                <Route path="about" element={<AboutPage />} />
                <Route path="contact" element={<ContactPage />} />
                <Route path="wishlist" element={<WishlistPage />} />
                <Route path="profile" element={<ProtectedCustomerRoute><ProfilePage /></ProtectedCustomerRoute>} />
                <Route path="my-bookings" element={<ProtectedCustomerRoute><MyBookingsPage /></ProtectedCustomerRoute>} />
                <Route path="account/privacy" element={<ProtectedCustomerRoute><PrivacyDashboardPage /></ProtectedCustomerRoute>} />
                <Route path="privacy-policy" element={<PrivacyPolicyPage />} />
                <Route path="terms-and-conditions" element={<TermsConditionsPage />} />
                <Route path="cancellation-refund-policy" element={<RefundPolicyPage />} />
                <Route path="booking-policy" element={<BookingPolicyPage />} />
                <Route path="refund-policy" element={<Navigate to="/cancellation-refund-policy" replace />} />
                <Route path="cookie-policy" element={<CookiePolicyPage />} />
                <Route path="data-protection" element={<DataProtectionPage />} />
                <Route path="subprocessors" element={<SubprocessorsPage />} />
                <Route path="unsubscribe" element={<UnsubscribePage />} />
                <Route path="review" element={<ReviewPage />} />
                <Route path="login" element={<LoginPage initialMode="signin" />} />
                <Route path="register" element={<LoginPage initialMode="signup" />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </CatalogProvider>
          </CmsProvider>
        </ThemeProvider>
      </MotionConfig>
    </BrowserRouter>
  );
}

import { Component, lazy, Suspense, useEffect, useState } from 'react';
import Lenis from '@studio-freight/lenis';

import AppRouter from './app/AppRouter.jsx';
import { applyRouteSeo } from './lib/seo.js';
import { logError } from './lib/logger.js';

// The admin panel is unchanged and still selected by pathname. It is now
// code-split so public visitors no longer download every admin screen.
const AdminRouter = lazy(() => import('./admin/AdminRouter.jsx'));
const TrekLeadPortal = lazy(() => import('./trekLead/TrekLeadPortal.jsx'));

const ADMIN_PATHS = ['/antariksha-control-panel', '/control-room'];
const LEAD_PATHS = ['/trek-lead', '/lead-portal'];

// If the admin code cannot be downloaded (dev server restarted, deploy replaced
// the files, network drop), show a message and a reload button instead of an
// empty page. Inline styles: the stylesheet may have failed to load too.
class AdminLoadBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error) {
    logError('portal-loader', 'chunk_load_failed', error, { label: this.props.label || 'Control Room' });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    const title = this.props.label || 'The Control Room';
    return (
      <div role="alert" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0e120f', color: '#f3efe6', fontFamily: 'system-ui, sans-serif', padding: 24, textAlign: 'center' }}>
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: 22, margin: '0 0 8px' }}>{title} could not load</h1>
          <p style={{ opacity: 0.7, fontSize: 14, margin: '0 0 20px' }}>
            The page files did not download. Check that the site (or your local dev server) is running, then reload.
          </p>
          <button type="button" onClick={() => window.location.reload()} style={{ padding: '10px 20px', borderRadius: 999, border: 0, background: '#f3efe6', color: '#0e120f', fontSize: 14, cursor: 'pointer' }}>
            Reload
          </button>
        </div>
      </div>
    );
  }
}

function AdminLoading({ label = 'Loading the Control Room…' }) {
  return (
    <div role="status" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0e120f', color: 'rgba(243,239,230,0.7)', fontFamily: 'system-ui, sans-serif', fontSize: 14 }}>
      {label}
    </div>
  );
}

function matchesPathPrefix(pathname, prefixes) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function useIsAdminRoute() {
  const matches = () =>
    typeof window !== 'undefined' &&
    matchesPathPrefix(window.location.pathname, ADMIN_PATHS);
  const [isAdmin, setIsAdmin] = useState(matches);
  useEffect(() => {
    const onPop = () => setIsAdmin(matches());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  return isAdmin;
}

function useIsLeadRoute() {
  const matches = () =>
    typeof window !== 'undefined' &&
    matchesPathPrefix(window.location.pathname, LEAD_PATHS);
  const [isLead, setIsLead] = useState(matches);
  useEffect(() => {
    const onPop = () => setIsLead(matches());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  return isLead;
}

export default function App() {
  const isAdmin = useIsAdminRoute();
  const isLead = useIsLeadRoute();

  // Public site uses the light theme (index.css → body.public-site); the admin
  // keeps its own dark theme. The custom cursor (components/Cursor.jsx) is no
  // longer mounted: it hid the OS cursor, which breaks pointer-size and
  // high-contrast accessibility settings.
  useEffect(() => {
    document.body.classList.toggle('public-site', !isAdmin && !isLead);
    return () => document.body.classList.remove('public-site');
  }, [isAdmin, isLead]);

  // The admin and lead portals render outside AppRouter's SeoManager: mark them noindex.
  useEffect(() => {
    if (isAdmin || isLead) applyRouteSeo(document, window.location.pathname);
  }, [isAdmin, isLead]);

  useEffect(() => {
    if (isAdmin || isLead) return;
    // Smooth scrolling is a progressive enhancement: skip it for users who
    // ask the OS to reduce motion.
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const lenis = new Lenis({
      duration: 1.2,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      smoothTouch: false
    });
    window.__lenis = lenis;

    let frame;
    function raf(time) {
      lenis.raf(time);
      frame = requestAnimationFrame(raf);
    }
    frame = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(frame);
      lenis.destroy();
      delete window.__lenis;
    };
  }, [isAdmin, isLead]);

  if (isAdmin) {
    return (
      <AdminLoadBoundary>
        <Suspense fallback={<AdminLoading />}>
          <AdminRouter />
        </Suspense>
      </AdminLoadBoundary>
    );
  }

  if (isLead) {
    return (
      <AdminLoadBoundary label="The Trek Lead Portal">
        <Suspense fallback={<AdminLoading label="Loading the Trek Lead Portal…" />}>
          <TrekLeadPortal />
        </Suspense>
      </AdminLoadBoundary>
    );
  }

  return <AppRouter />;
}

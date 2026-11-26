import { lazy, Suspense, useEffect, useState } from 'react';
import Lenis from '@studio-freight/lenis';

import AppRouter from './app/AppRouter.jsx';

// The admin panel is unchanged and still selected by pathname. It is now
// code-split so public visitors no longer download every admin screen.
const AdminRouter = lazy(() => import('./admin/AdminRouter.jsx'));

const ADMIN_PATHS = ['/antariksha-control-panel', '/control-room'];

function useIsAdminRoute() {
  const matches = () =>
    typeof window !== 'undefined' &&
    ADMIN_PATHS.some((p) => window.location.pathname.startsWith(p));
  const [isAdmin, setIsAdmin] = useState(matches);
  useEffect(() => {
    const onPop = () => setIsAdmin(matches());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  return isAdmin;
}

export default function App() {
  const isAdmin = useIsAdminRoute();

  // Public site uses the light theme (index.css → body.public-site); the admin
  // keeps its own dark theme. The custom cursor (components/Cursor.jsx) is no
  // longer mounted: it hid the OS cursor, which breaks pointer-size and
  // high-contrast accessibility settings.
  useEffect(() => {
    document.body.classList.toggle('public-site', !isAdmin);
    return () => document.body.classList.remove('public-site');
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) return;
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
  }, [isAdmin]);

  if (isAdmin) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-base" />}>
        <AdminRouter />
      </Suspense>
    );
  }

  return <AppRouter />;
}

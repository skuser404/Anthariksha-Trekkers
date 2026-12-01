import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X, Heart, LogIn, Phone, MessageCircle, Instagram, UserRound, CalendarCheck } from 'lucide-react';
import BrandLogo from './BrandLogo.jsx';
import ProfileMenu from './ProfileMenu.jsx';
import { NAV_LINKS, CONTACT } from './navConfig.js';
import { useWishlist } from '../../../lib/wishlist.js';
import { useSession, signOut, displayName } from '../../../lib/auth.js';
import { useSocialLinks } from '../../../lib/useSocialLinks.js';
import { findSocialLink } from '../../../lib/socialLinks.js';

/**
 * Site header — one solid white surface on every route (72px).
 * A soft shadow appears once the page scrolls. Full navigation from 1024px,
 * an accessible drawer below that. `--ann-h` offsets it under the
 * announcement banner when one is showing.
 */
export default function MainHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const { pathname } = useLocation();
  const { count } = useWishlist();
  const { user } = useSession();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => { setDrawer(false); }, [pathname]);
  const closeDrawer = useCallback(() => setDrawer(false), []);

  return (
    <>
      <header
        style={{ top: 'var(--ann-h, 0px)' }}
        className={`fixed inset-x-0 z-50 bg-white border-b transition-[box-shadow,border-color,top] duration-base ${
          scrolled ? 'border-line shadow-[0_8px_24px_-18px_rgba(20,37,30,0.45)]' : 'border-line/80'
        }`}
      >
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-forest-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white">
          Skip to content
        </a>
        <div className="mx-auto max-w-container px-4 sm:px-6 lg:px-8 h-header flex items-center gap-3">
          <BrandLogo />

          <nav aria-label="Primary" className="hidden lg:flex items-center gap-0.5 xl:gap-1 mx-auto">
            {NAV_LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  `relative px-2.5 xl:px-3.5 py-2 rounded-full text-[14px] font-semibold outline-none transition-colors duration-fast focus-visible:ring-4 focus-visible:ring-sky-500/30 ${
                    isActive ? 'text-forest-900' : 'text-muted-strong hover:text-forest-900 hover:bg-surface-green'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {l.label}
                    {isActive && (
                      <motion.span layoutId="nav-active" className="absolute left-3 right-3 -bottom-[3px] h-[2px] rounded-full bg-mountain-600" aria-hidden />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto lg:ml-0 flex items-center gap-1.5 sm:gap-2">
            <Link
              to="/wishlist"
              aria-label={`Wishlist${count ? `, ${count} saved` : ''}`}
              className="relative h-10 w-10 grid place-items-center rounded-full text-forest-900 hover:bg-surface-green outline-none transition-colors focus-visible:ring-4 focus-visible:ring-sky-500/30"
            >
              <Heart size={19} aria-hidden />
              {count > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-mountain-600 text-white text-[10px] font-bold grid place-items-center">
                  {count}
                </span>
              )}
            </Link>

            {user ? (
              <div className="hidden sm:block"><ProfileMenu user={user} /></div>
            ) : (
              <Link to="/login" state={{ from: pathname }} className="hidden sm:inline-flex btn btn-primary h-10 px-4 text-[13.5px]">
                <LogIn size={16} aria-hidden /> Login / Register
              </Link>
            )}

            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Open menu"
              aria-expanded={drawer}
              aria-controls="mobile-nav"
              className="lg:hidden h-10 w-10 grid place-items-center rounded-full text-forest-900 bg-surface-green hover:bg-mountain-100 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
            >
              <Menu size={21} aria-hidden />
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>{drawer && <MobileNavDrawer onClose={closeDrawer} user={user} count={count} />}</AnimatePresence>
    </>
  );
}

function MobileNavDrawer({ onClose, user, count }) {
  // Instagram tile follows the admin Social Media editor (hidden when disabled there).
  const instagramHref = findSocialLink(useSocialLinks(), 'instagram')?.url || null;
  const closeRef = useRef(null);
  const panelRef = useRef(null);
  const { pathname } = useLocation();

  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    window.__lenis?.stop();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && panelRef.current) {
        // Keep focus inside the drawer
        const f = panelRef.current.querySelectorAll('a[href], button:not([disabled])');
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      window.__lenis?.start();
      if (opener && typeof opener.focus === 'function') opener.focus();
    };
  }, [onClose]);

  const tile = 'flex flex-col items-center gap-1 py-2.5 rounded-field bg-surface-green text-forest-900 text-[12px] font-semibold hover:bg-mountain-100';

  return (
    <motion.div className="fixed inset-0 z-[70] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button type="button" aria-label="Close menu" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-forest-950/50" />
      <motion.div
        ref={panelRef}
        id="mobile-nav"
        role="dialog"
        aria-modal="true"
        aria-label="Site menu"
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'tween', duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
        className="absolute right-0 top-0 h-full w-[88vw] max-w-[380px] bg-white text-charcoal flex flex-col shadow-modal"
        data-lenis-prevent
      >
        <div className="flex items-center justify-between px-5 h-header border-b border-line">
          <BrandLogo size="sm" onClick={onClose} />
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close menu" className="h-10 w-10 grid place-items-center rounded-full bg-surface-green text-forest-900 hover:bg-mountain-100 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30">
            <X size={20} aria-hidden />
          </button>
        </div>

        <nav aria-label="Mobile" className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-1">
            {NAV_LINKS.map((l, i) => {
              const Icon = l.icon;
              const active = l.end ? pathname === l.to : pathname.startsWith(l.to);
              return (
                <motion.li key={l.to} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i + 0.06 }}>
                  <Link
                    to={l.to}
                    onClick={onClose}
                    aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-3 px-3 py-3.5 rounded-field text-[16px] font-semibold outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30 ${
                      active ? 'bg-surface-green text-forest-900' : 'text-charcoal hover:bg-mist-50'
                    }`}
                  >
                    <Icon size={19} className={active ? 'text-mountain-600' : 'text-muted'} aria-hidden /> {l.label}
                  </Link>
                </motion.li>
              );
            })}
            <li>
              <Link to="/wishlist" onClick={onClose} className="flex items-center gap-3 px-3 py-3.5 rounded-field text-[16px] font-semibold text-charcoal hover:bg-mist-50 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30">
                <Heart size={19} className="text-muted" aria-hidden /> Wishlist
                {count > 0 && <span className="ml-auto text-[12px] font-bold text-mountain-600">{count} saved</span>}
              </Link>
            </li>
          </ul>
        </nav>

        <div className="border-t border-line p-4 space-y-3">
          {user ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[12px] text-muted">Signed in</div>
                  <div className="text-[14px] font-semibold truncate text-forest-900">{displayName(user)}</div>
                </div>
                <button type="button" onClick={async () => { await signOut(); onClose(); }} className="btn btn-secondary btn-sm text-error">
                  Sign out
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link to="/profile" onClick={onClose} className="flex items-center justify-center gap-1.5 h-10 rounded-field border border-line bg-mist-50 text-[13px] font-semibold text-forest-900 hover:bg-surface-green">
                  <UserRound size={15} aria-hidden /> My Profile
                </Link>
                <Link to="/my-bookings" onClick={onClose} className="flex items-center justify-center gap-1.5 h-10 rounded-field border border-line bg-mist-50 text-[13px] font-semibold text-forest-900 hover:bg-surface-green">
                  <CalendarCheck size={15} aria-hidden /> My Bookings
                </Link>
              </div>
            </div>
          ) : (
            <Link to="/login" onClick={onClose} className="btn btn-primary btn-lg w-full">
              <LogIn size={17} aria-hidden /> Login / Register
            </Link>
          )}
          <div className="grid grid-cols-3 gap-2">
            <a href={CONTACT.phoneHref} className={tile}><Phone size={17} aria-hidden /> Call</a>
            <a href={CONTACT.whatsapp} target="_blank" rel="noopener noreferrer" className={tile}><MessageCircle size={17} aria-hidden /> WhatsApp</a>
            {instagramHref && <a href={instagramHref} target="_blank" rel="noopener noreferrer" className={tile}><Instagram size={17} aria-hidden /> Instagram</a>}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, X, Heart, LogIn, Phone, MessageCircle, Instagram, Linkedin, UserRound, CalendarCheck, Mail, ArrowRight, ChevronDown, Search as SearchIcon } from 'lucide-react';
import BrandLogo from './BrandLogo.jsx';
import ProfileMenu from './ProfileMenu.jsx';
import { PRIMARY_NAV, BOOK_A_TREK, CONTACT } from './navConfig.js';
import { useSiteTheme } from '../../../lib/theme.js';
import { ThemeHeaderStrip } from '../../themes/ThemeIllustrations.jsx';
import { useWishlist } from '../../../lib/wishlist.js';
import { useSession, signOut, displayName } from '../../../lib/auth.js';
import { useSocialLinks } from '../../../lib/useSocialLinks.js';
import { findSocialLink } from '../../../lib/socialLinks.js';
import { socialIcon } from '../../../lib/socialIcons.js';
import { useContactChannels } from '../../../lib/cms.js';
import { festivalDesignById } from '../../../lib/festivalDesigns.js';
import { acquireScrollLock, registerOverlayLayer, restoreFocusSafely } from '../../../design/scrollLock.js';

// Routes that belong to a dropdown parent for the "current section" highlight.
const SECTION_PATHS = {
  destinations: ['/destinations', '/tamil-nadu', '/kerala', '/maharashtra', '/andhra-pradesh'],
  experiences: ['/experiences', '/search']
};

function inSection(item, pathname) {
  const paths = SECTION_PATHS[item.key] || [item.to];
  return paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** A sub-item is current when its path and query match the page (the hash is ignored). */
function isCurrentLink(to, pathname, search) {
  const [path, rest = ''] = to.split('?');
  const query = rest.split('#')[0];
  if (path !== pathname) return false;
  const want = new URLSearchParams(query);
  const have = new URLSearchParams(search);
  if (!query) return [...have.keys()].length === 0;
  return [...want.entries()].every(([k, v]) => have.get(k) === v);
}

/**
 * Site header — one solid surface on every route (72px).
 * A soft shadow appears once the page scrolls. Full navigation from 1280px
 * (Home · Explore · Destinations ▾ · Experiences ▾ · Offers · About Us · Contact,
 * then Wishlist, Login / Register and Book a Trek); an accessible drawer below
 * that. `--ann-h` offsets it under the announcement banner when one is showing.
 * Individual states are not in the navigation: the Destinations menu opens the
 * destination explorer, which lists the states with trips or guides and every country.
 *
 * While a festival design is live (Theme Studio) the same header turns festive:
 * a contact bar (CMS phone / WhatsApp / e-mail + social links, from 768px),
 * the festival header colour with white navigation, the festival CTA colour on
 * "Book a Trek" and the festival garland hanging underneath (hidden once the
 * page scrolls). `--anth-header-extra` (index.css) adds the contact bar to the
 * page offset.
 */
export default function MainHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [openMenu, setOpenMenu] = useState(null);
  const { pathname, search } = useLocation();
  const { count } = useWishlist();
  const { user } = useSession();
  const socialLinks = useSocialLinks();
  const linkedinHref = findSocialLink(socialLinks, 'linkedin')?.url || null;
  const { currentTheme } = useSiteTheme();
  const headerVariant = currentTheme?.experience?.headerVariant || 'standard';
  const exp = currentTheme?.experience || {};
  const design = currentTheme?.slug && currentTheme.slug !== 'forest-standard' ? festivalDesignById(exp.festivalDesign) : null;
  const festive = Boolean(design);
  const palette = exp.palette || design?.palette || null;
  const navRef = useRef(null);
  const headerRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setDrawer(false);
    setOpenMenu(null);
  }, [pathname, search]);

  // An open dropdown closes on an outside click or tap.
  useEffect(() => {
    if (!openMenu) return undefined;
    const onPointer = (e) => {
      if (navRef.current && !navRef.current.contains(e.target)) setOpenMenu(null);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [openMenu]);

  const closeDrawer = useCallback(() => setDrawer(false), []);
  const iconBtn = `relative h-8 w-8 min-[360px]:h-9 min-[360px]:w-9 sm:h-10 sm:w-10 grid place-items-center rounded-full outline-none transition-colors focus-visible:ring-4 focus-visible:ring-sky-500/30 ${
    festive ? 'text-white hover:bg-white/10' : 'text-forest-900 hover:bg-surface-green'
  }`;

  // Publish actual rendered header height before paint so pt-header & sticky sub-navs sit at 0px overlap across themes & zoom levels.
  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el || typeof window === 'undefined') return undefined;
    const sync = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) document.documentElement.style.setProperty('--anth-header-h', `${h}px`);
    };
    sync();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    if (ro) ro.observe(el);
    window.addEventListener('resize', sync);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', sync);
    };
  }, [festive]);

  return (
    <>
      <header
        ref={headerRef}
        style={{
          top: 'var(--ann-h, 0px)',
          ...(festive ? { backgroundColor: 'var(--anth-fest-header, #0B1A33)' } : {})
        }}
        data-header-variant={headerVariant}
        data-festive={festive ? 'true' : undefined}
        className={`fixed inset-x-0 z-50 border-b transition-[box-shadow,border-color] duration-base ${
          festive
            ? `fx-header glass-header-festive text-white border-white/10 ${scrolled ? 'shadow-[0_10px_28px_-16px_rgba(0,0,0,0.55)]' : ''}`
            : `glass-header ${scrolled ? 'border-line shadow-[0_8px_24px_-18px_rgba(20,37,30,0.45)]' : 'border-line/80'}`
        }`}
      >
        <ThemeHeaderStrip variant={headerVariant} />
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-forest-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white">
          Skip to content
        </a>
        {festive && <FestiveContactBar />}
        <div className="mx-auto max-w-container px-2 min-[360px]:px-3 sm:px-6 lg:px-8 h-header-row flex items-center gap-1 min-[360px]:gap-2 sm:gap-3">
          <BrandLogo tone={festive ? 'light' : 'dark'} />

          <nav
            ref={navRef}
            aria-label="Primary"
            className="hidden xl:flex items-center gap-0.5 min-w-0 flex-1 justify-center px-1"
          >
            {PRIMARY_NAV.map((item) =>
              item.items ? (
                <NavDropdown
                  key={item.key}
                  item={item}
                  festive={festive}
                  open={openMenu === item.key}
                  setOpenMenu={setOpenMenu}
                  active={inSection(item, pathname)}
                  pathname={pathname}
                  search={search}
                />
              ) : (
                <NavLink
                  key={item.key}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => navItemClass(festive, isActive)}
                >
                  {({ isActive }) => (
                    <>
                      {item.label}
                      {isActive && <ActiveUnderline festive={festive} />}
                    </>
                  )}
                </NavLink>
              )
            )}
          </nav>

          <div className="ml-auto xl:ml-0 flex items-center gap-0.5 sm:gap-1.5 shrink-0">
            {linkedinHref && (
              <a
                href={linkedinHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Anthariksha Trekkers on LinkedIn"
                title="LinkedIn"
                className={`hidden sm:grid ${iconBtn}`}
                data-testid="header-linkedin-link"
              >
                <Linkedin size={17} aria-hidden />
              </a>
            )}
            <Link to="/search" aria-label="Search treks and destinations" className={iconBtn}>
              <SearchIcon size={18} aria-hidden />
            </Link>
            <Link
              to="/wishlist"
              aria-label={`Wishlist${count ? `, ${count} saved` : ''}`}
              className={`${iconBtn} min-[1400px]:w-auto min-[1400px]:px-3 min-[1400px]:gap-1.5 min-[1400px]:flex min-[1400px]:items-center text-[13px] font-semibold`}
            >
              <Heart size={19} aria-hidden />
              <span className="hidden min-[1400px]:inline" aria-hidden="true">Wishlist</span>
              {count > 0 && (
                <span className={`absolute top-0.5 right-0.5 min-[1400px]:static min-w-[17px] h-[17px] px-1 rounded-full text-white text-[10px] font-bold grid place-items-center ${festive ? 'fx-badge' : 'bg-mountain-600'}`}>
                  {count}
                </span>
              )}
            </Link>

            {user ? (
              <>
                <Link
                  to="/profile"
                  aria-label={`Account: ${displayName(user)}`}
                  className={`sm:hidden ${iconBtn}`}
                >
                  <UserRound size={18} aria-hidden />
                </Link>
                <div className="hidden sm:block"><ProfileMenu user={user} onDark={festive} /></div>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  state={{ from: pathname }}
                  aria-label="Login or register"
                  className={`sm:hidden ${iconBtn}`}
                >
                  <LogIn size={18} aria-hidden />
                </Link>
                <Link
                  to="/login"
                  state={{ from: pathname }}
                  className={`hidden sm:inline-flex btn h-10 px-3.5 text-[13px] whitespace-nowrap shrink-0 ${festive ? 'border border-white/40 text-white hover:bg-white/10' : 'btn-secondary'}`}
                >
                  <LogIn size={15} aria-hidden /> Login / Register
                </Link>
              </>
            )}

            <Link
              to={BOOK_A_TREK.to}
              data-book-a-trek
              className={`hidden md:inline-flex btn h-10 px-4 text-[13px] font-bold whitespace-nowrap shrink-0 shadow-sm ${festive ? 'fx-header-cta' : 'btn-primary'}`}
            >
              {BOOK_A_TREK.label} <ArrowRight size={14} aria-hidden />
            </Link>

            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Open menu"
              aria-expanded={drawer}
              aria-controls="mobile-nav"
              className={`xl:hidden h-8 w-8 min-[360px]:h-9 min-[360px]:w-9 sm:h-10 sm:w-10 grid place-items-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30 ${
                festive ? 'bg-white/10 text-white hover:bg-white/20' : 'text-forest-900 bg-surface-green hover:bg-mountain-100'
              }`}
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

function navItemClass(festive, active) {
  return `relative inline-flex items-center gap-1 px-2.5 2xl:px-3 py-2 rounded-full text-[13px] font-semibold whitespace-nowrap shrink-0 outline-none transition-colors duration-fast focus-visible:ring-4 focus-visible:ring-sky-500/30 ${
    festive
      ? (active ? 'text-white bg-white/10' : 'text-white/85 hover:text-white hover:bg-white/10')
      : (active ? 'text-forest-900 bg-surface-green/70' : 'text-muted-strong hover:text-forest-900 hover:bg-surface-green')
  }`;
}

function ActiveUnderline({ festive }) {
  return <motion.span layoutId="nav-active" className={`absolute left-3 right-3 -bottom-[3px] h-[2px] rounded-full ${festive ? 'fx-nav-underline' : 'bg-mountain-600'}`} aria-hidden />;
}

/**
 * Disclosure dropdown (WAI-ARIA disclosure navigation): a button toggles a panel of
 * plain links. Opens on hover for mouse users, on click / Enter / Space / ArrowDown
 * for everyone; Escape closes it and returns focus to the button, and moving focus
 * out of it closes it.
 */
function NavDropdown({ item, festive, open, setOpenMenu, active, pathname, search }) {
  const buttonRef = useRef(null);
  const panelRef = useRef(null);
  const openedByHover = useRef(false);
  const panelId = `nav-panel-${item.key}`;

  function focusFirstLink() {
    requestAnimationFrame(() => panelRef.current?.querySelector('a')?.focus());
  }

  return (
    <div
      className="relative"
      data-nav-dropdown={item.key}
      onMouseEnter={() => { if (!open) { openedByHover.current = true; setOpenMenu(item.key); } }}
      onMouseLeave={() => { openedByHover.current = false; setOpenMenu((cur) => (cur === item.key ? null : cur)); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpenMenu((cur) => (cur === item.key ? null : cur)); }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpenMenu(null);
          buttonRef.current?.focus();
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          if (open && !openedByHover.current) setOpenMenu(null);
          else setOpenMenu(item.key);
          openedByHover.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpenMenu(item.key);
            focusFirstLink();
          }
        }}
        className={navItemClass(festive, active)}
      >
        {item.label}
        <ChevronDown size={13} className={`transition-transform duration-150 ${open ? 'rotate-180' : ''}`} aria-hidden />
        {active && <ActiveUnderline festive={festive} />}
      </button>
      {open && (
        <div id={panelId} ref={panelRef} className="absolute left-1/2 top-full z-50 w-[min(340px,calc(100vw-2rem))] -translate-x-1/2 pt-2">
          <div className="rounded-2xl border border-line bg-white p-2 text-charcoal shadow-modal">
            <ul className="space-y-0.5">
              {item.items.map((sub) => {
                const Icon = sub.icon;
                const current = isCurrentLink(sub.to, pathname, search);
                return (
                  <li key={sub.key}>
                    <Link
                      to={sub.to}
                      aria-current={current ? 'page' : undefined}
                      onClick={() => setOpenMenu(null)}
                      className={`group flex items-start gap-3 rounded-xl px-3 py-2.5 outline-none transition-colors hover:bg-surface-green focus-visible:bg-surface-green focus-visible:ring-2 focus-visible:ring-sky-500/40 ${current ? 'bg-surface-green/70' : ''}`}
                    >
                      {Icon && (
                        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-mountain-100 text-mountain-600" aria-hidden="true">
                          <Icon size={17} />
                        </span>
                      )}
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-semibold text-forest-900">{sub.label}</span>
                        {sub.description && <span className="block text-[12px] leading-snug text-muted">{sub.description}</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Link
              to={item.to}
              onClick={() => setOpenMenu(null)}
              className="mt-1 flex items-center justify-between rounded-xl border-t border-line px-3 pt-2.5 pb-2 text-[12.5px] font-bold text-sky-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-sky-500/40"
            >
              {item.key === 'destinations' ? 'Open the destination explorer' : `All ${item.label.toLowerCase()}`}
              <ArrowRight size={13} aria-hidden />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

const EMAIL_SHAPE = /^[^\s@<>"'()]+@[^\s@<>"'()]+\.[^\s@<>"'()]{2,}$/;

/** Festival contact bar: CMS phone / WhatsApp / e-mail (only when set) + social links. */
function FestiveContactBar() {
  const channels = useContactChannels();
  const links = useSocialLinks();
  const email = channels.email && EMAIL_SHAPE.test(channels.email) ? channels.email : null;
  const item = 'inline-flex items-center gap-1.5 rounded-full px-1.5 py-0.5 text-white/90 hover:text-white outline-none focus-visible:ring-2 focus-visible:ring-white/60';
  return (
    <div className="fx-contact-bar hidden md:block text-[12.5px] font-semibold">
      <div className="mx-auto max-w-container px-4 sm:px-6 lg:px-8 h-9 flex items-center gap-4">
        {channels.phoneHref && <a href={channels.phoneHref} className={item}><Phone size={13} aria-hidden /> {channels.phoneDisplay}</a>}
        {channels.whatsappHref && <a href={channels.whatsappHref} target="_blank" rel="noopener noreferrer" className={item}><MessageCircle size={13} aria-hidden /> WhatsApp</a>}
        {email && <a href={`mailto:${email}`} className={`${item} hidden lg:inline-flex`}><Mail size={13} aria-hidden /> {email}</a>}
        {links.length > 0 && (
          <ul className="ml-auto flex items-center gap-0.5" aria-label="Social media">
            {links.map((l) => {
              const Icon = socialIcon(l.icon);
              return (
                <li key={l.url}>
                  <a
                    href={l.url}
                    target={l.external ? '_blank' : undefined}
                    rel={l.external ? 'noopener noreferrer' : undefined}
                    aria-label={l.label}
                    title={l.label}
                    className="grid h-7 w-7 place-items-center rounded-full text-white/85 hover:text-white hover:bg-white/10 outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                  >
                    <Icon size={14} aria-hidden />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function MobileNavDrawer({ onClose, user, count }) {
  // Social tiles follow the admin Social Media editor (hidden when disabled there).
  const socialLinks = useSocialLinks();
  const instagramHref = findSocialLink(useSocialLinks(), 'instagram')?.url || null;
  const linkedinHref = findSocialLink(socialLinks, 'linkedin')?.url || null;
  const closeRef = useRef(null);
  const panelRef = useRef(null);
  const { pathname, search } = useLocation();
  const [expanded, setExpanded] = useState(() => {
    const current = PRIMARY_NAV.find((i) => i.items && inSection(i, pathname));
    return current ? current.key : null;
  });

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus();
    const releaseScroll = acquireScrollLock();
    const unregisterLayer = registerOverlayLayer({
      panelRef,
      dismissible: true,
      trapTab: true,
      onEscape: () => onCloseRef.current?.()
    });
    return () => {
      unregisterLayer();
      releaseScroll();
      restoreFocusSafely(opener, panelRef.current);
    };
  }, []);

  const tile = 'flex flex-col items-center gap-1 py-2.5 rounded-field bg-surface-green text-forest-900 text-[12px] font-semibold hover:bg-mountain-100';
  const row = (active) => `flex items-center gap-3 px-3 py-3.5 rounded-field text-[16px] font-semibold outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30 ${
    active ? 'bg-surface-green text-forest-900' : 'text-charcoal hover:bg-mist-50'
  }`;

  return (
    <motion.div className="fixed inset-0 z-[70] xl:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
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
        <div className="flex items-center justify-between px-5 h-header-row border-b border-line">
          <BrandLogo size="sm" onClick={onClose} />
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close menu" className="h-10 w-10 grid place-items-center rounded-full bg-surface-green text-forest-900 hover:bg-mountain-100 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30">
            <X size={20} aria-hidden />
          </button>
        </div>

        <nav aria-label="Mobile" className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="space-y-1">
            {PRIMARY_NAV.map((item, i) => {
              const Icon = item.icon;
              const active = item.items ? inSection(item, pathname) : (item.end ? pathname === item.to : pathname.startsWith(item.to));
              if (!item.items) {
                return (
                  <motion.li key={item.key} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i + 0.06 }}>
                    <Link to={item.to} onClick={onClose} aria-current={active ? 'page' : undefined} className={row(active)}>
                      <Icon size={19} className={active ? 'text-mountain-600' : 'text-muted'} aria-hidden /> {item.label}
                    </Link>
                  </motion.li>
                );
              }
              const isOpen = expanded === item.key;
              const groupId = `mobile-group-${item.key}`;
              return (
                <motion.li key={item.key} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i + 0.06 }}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={groupId}
                    onClick={() => setExpanded(isOpen ? null : item.key)}
                    className={`w-full ${row(active)}`}
                  >
                    <Icon size={19} className={active ? 'text-mountain-600' : 'text-muted'} aria-hidden /> {item.label}
                    <ChevronDown size={18} className={`ml-auto text-muted transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} aria-hidden />
                  </button>
                  {isOpen && (
                    <ul id={groupId} className="mt-1 mb-2 ml-6 space-y-0.5 border-l border-line pl-3">
                      {item.items.map((sub) => {
                        const current = isCurrentLink(sub.to, pathname, search);
                        return (
                          <li key={sub.key}>
                            <Link
                              to={sub.to}
                              onClick={onClose}
                              aria-current={current ? 'page' : undefined}
                              className={`block rounded-field px-3 py-2.5 text-[15px] font-semibold outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30 ${current ? 'bg-surface-green text-forest-900' : 'text-charcoal hover:bg-mist-50'}`}
                            >
                              {sub.label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </motion.li>
              );
            })}
            <li>
              <Link to="/wishlist" onClick={onClose} aria-current={pathname === '/wishlist' ? 'page' : undefined} className={row(pathname === '/wishlist')}>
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
            <Link to="/login" onClick={onClose} className="btn btn-secondary w-full h-11">
              <LogIn size={17} aria-hidden /> Login / Register
            </Link>
          )}
          <Link to={BOOK_A_TREK.to} onClick={onClose} className="btn btn-primary btn-lg w-full">
            {BOOK_A_TREK.label} <ArrowRight size={16} aria-hidden />
          </Link>
          <div className={`grid ${instagramHref && linkedinHref ? 'grid-cols-4' : 'grid-cols-3'} gap-2`}>
            <a href={CONTACT.phoneHref} className={tile}><Phone size={17} aria-hidden /> Call</a>
            <a href={CONTACT.whatsapp} target="_blank" rel="noopener noreferrer" className={tile}><MessageCircle size={17} aria-hidden /> WhatsApp</a>
            {instagramHref && <a href={instagramHref} target="_blank" rel="noopener noreferrer" className={tile}><Instagram size={17} aria-hidden /> Instagram</a>}
            {linkedinHref && <a href={linkedinHref} target="_blank" rel="noopener noreferrer" className={tile}><Linkedin size={17} aria-hidden /> LinkedIn</a>}
          </div>
          {(() => {
            const extraLinks = socialLinks.filter((l) => !['phone', 'whatsapp', 'instagram', 'linkedin'].includes(l.platform));
            if (!extraLinks.length) return null;
            return (
              <div className="flex flex-wrap gap-2 pt-1" aria-label="More social channels" data-testid="mobile-extra-social-links">
                {extraLinks.map((l) => {
                  const Icon = socialIcon(l.icon);
                  return (
                    <a
                      key={l.platform + l.url}
                      href={l.url}
                      target={l.external ? '_blank' : undefined}
                      rel={l.external ? 'noopener noreferrer' : undefined}
                      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-mist-50 px-3 py-1.5 text-[12px] font-semibold text-forest-900 hover:bg-surface-green"
                    >
                      <Icon size={13} aria-hidden /> {l.handle || l.label}
                    </a>
                  );
                })}
              </div>
            );
          })()}
        </div>
      </motion.div>
    </motion.div>
  );
}

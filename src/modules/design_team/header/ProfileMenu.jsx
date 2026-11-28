import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Heart, LogOut, User, ChevronDown, Search, UserRound, CalendarCheck, ShieldCheck } from 'lucide-react';
import { signOut, displayName, shortName, avatarUrlOf } from '../../../lib/auth.js';
import { EASE_EDITORIAL } from '../../../design/motion.jsx';

/**
 * Signed-in customer account dropdown (WAI-ARIA menu button pattern).
 * Displays Google avatar when supplied or clean forest/cream initials, plus
 * My Profile, My Bookings, Wishlist, Browse Experiences, and Sign Out.
 */
export default function ProfileMenu({ user, profile = null, onDark = false }) {
  const [open, setOpen] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);
  const wrap = useRef(null);
  const menuRef = useRef(null);
  const triggerRef = useRef(null);
  const firstItem = useRef(null);
  const navigate = useNavigate();

  const full = displayName(user, profile);
  const short = shortName(user, profile);
  const avatar = !imgBroken ? avatarUrlOf(user, profile) : null;
  const initials = full.split(/\s+/).filter(Boolean).map((s) => s[0]).join('').slice(0, 2).toUpperCase();

  useEffect(() => { setImgBroken(false); }, [user?.id, profile?.avatar_url]);

  useEffect(() => {
    if (!open) return;
    firstItem.current?.focus();
    const onDown = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (!menuRef.current) return;
      const items = [...menuRef.current.querySelectorAll('[role="menuitem"]')];
      if (!items.length) return;
      const idx = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(idx + 1) % items.length]?.focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[(idx - 1 + items.length) % items.length]?.focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0]?.focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1]?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function doSignOut() {
    setOpen(false);
    await signOut();
    navigate('/');
  }

  const item =
    'flex items-center gap-2.5 w-full px-3 py-2.5 rounded-field text-[13.5px] font-medium text-charcoal hover:bg-surface-green hover:text-forest-900 outline-none focus-visible:bg-surface-green transition-colors';

  const AvatarBubble = ({ sizeClass = 'h-8 w-8 text-[12px]' }) => (
    <span className={`${sizeClass} shrink-0 overflow-hidden rounded-full grid place-items-center bg-forest-900 text-sand-100 font-bold ring-1 ring-forest-900/10`}>
      {avatar ? (
        <img
          src={avatar}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgBroken(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        initials || <User size={15} aria-hidden />
      )}
    </span>
  );

  return (
    <div ref={wrap} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${full}`}
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-2 h-10 pl-1 pr-2.5 rounded-full border outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30 transition-colors ${
          onDark
            ? 'border-white/25 text-white hover:bg-white/10'
            : 'border-line bg-white text-forest-900 hover:bg-surface-green'
        }`}
      >
        <AvatarBubble />
        <span className="hidden sm:block text-[13.5px] font-semibold max-w-[110px] truncate">{short}</span>
        <ChevronDown
          size={15}
          className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={menuRef}
            role="menu"
            aria-label="Account menu"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
            className="absolute right-0 top-[calc(100%+10px)] w-72 overflow-hidden rounded-card border border-line bg-white shadow-lift z-50"
          >
            {/* Forest-green & cream profile header */}
            <div className="flex items-center gap-3 bg-forest-900 px-4 py-3.5 text-sand-100">
              <AvatarBubble sizeClass="h-10 w-10 text-[13px] ring-2 ring-sand-100/30" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14.5px] font-bold text-white">{full}</div>
                <div className="truncate text-[12px] text-sand-100/80">{user.email}</div>
              </div>
            </div>

            <div className="p-2 space-y-0.5 bg-[#FAF8F4]">
              <Link ref={firstItem} role="menuitem" to="/profile" onClick={() => setOpen(false)} className={item}>
                <UserRound size={16} className="text-mountain-600" aria-hidden /> My Profile
              </Link>
              <Link role="menuitem" to="/my-bookings" onClick={() => setOpen(false)} className={item}>
                <CalendarCheck size={16} className="text-mountain-600" aria-hidden /> My Bookings
              </Link>
              <Link role="menuitem" to="/wishlist" onClick={() => setOpen(false)} className={item}>
                <Heart size={16} className="text-mountain-600" aria-hidden /> Wishlist
              </Link>
              <Link role="menuitem" to="/account/privacy" onClick={() => setOpen(false)} className={item}>
                <ShieldCheck size={16} className="text-mountain-600" aria-hidden /> Privacy &amp; Data
              </Link>
              <Link role="menuitem" to="/experiences" onClick={() => setOpen(false)} className={item}>
                <Search size={16} className="text-mountain-600" aria-hidden /> Browse Experiences
              </Link>
              <div className="my-1 border-t border-line" />
              <button role="menuitem" type="button" onClick={doSignOut} className={`${item} text-error hover:bg-error-50`}>
                <LogOut size={16} aria-hidden /> Sign Out
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

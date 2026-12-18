import { Link, useLocation } from 'react-router-dom';
import { Home, Compass, CalendarPlus, CalendarCheck, UserRound } from 'lucide-react';
import { useSession } from '../../../lib/auth.js';

/**
 * Fixed Liquid Glass Mobile Bottom Navigation (< 768px).
 * Safe-area aware for Android Chrome and iOS Safari; never hides desktop nav.
 */
export default function MobileBottomNav() {
  const { pathname } = useLocation();
  const { user } = useSession();

  const items = [
    { key: 'home', label: 'Home', to: '/', icon: Home, match: (p) => p === '/' },
    { key: 'explore', label: 'Explore', to: '/explore', icon: Compass, match: (p) => p.startsWith('/explore') || p.startsWith('/experiences') || p.startsWith('/destinations') },
    { key: 'plan', label: 'Plan', to: '/contact#plan', icon: CalendarPlus, central: true, match: (p) => p.startsWith('/contact') || p.startsWith('/search') },
    { key: 'bookings', label: 'Bookings', to: '/my-bookings', icon: CalendarCheck, match: (p) => p.startsWith('/my-bookings') },
    {
      key: 'account',
      label: user ? 'Account' : 'Login',
      to: user ? '/profile' : '/login',
      icon: UserRound,
      match: (p) => p.startsWith('/profile') || p.startsWith('/login') || p.startsWith('/register') || p.startsWith('/account')
    }
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      data-testid="mobile-bottom-nav"
      className="glass-bottom-nav safe-bottom md:hidden fixed inset-x-0 bottom-0 z-40"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 items-end px-1.5 pt-1.5 pb-2">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.match(pathname);
          if (item.central) {
            return (
              <li key={item.key} className="flex justify-center">
                <Link
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[48px] flex-col items-center justify-end gap-1 rounded-2xl px-3 py-1.5 transition-transform active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                    active ? 'text-forest-900' : 'text-forest-900'
                  }`}
                >
                  <span className="grid h-9 w-9 -mt-4 place-items-center rounded-full bg-forest-900 text-white shadow-[0_8px_20px_-6px_rgba(12,24,19,0.55)] ring-4 ring-white/90">
                    <Icon size={18} aria-hidden />
                  </span>
                  <span className="text-[10.5px] font-extrabold leading-none tracking-tight text-forest-900">
                    {item.label}
                  </span>
                </Link>
              </li>
            );
          }

          return (
            <li key={item.key}>
              <Link
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-end gap-1 rounded-xl px-1 py-1.5 text-[10.5px] font-semibold leading-none transition-colors active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                  active ? 'bg-forest-900/10 text-forest-900 font-bold' : 'text-muted-strong hover:text-forest-900'
                }`}
              >
                <Icon size={19} strokeWidth={active ? 2.3 : 1.8} aria-hidden />
                <span className="truncate max-w-full">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

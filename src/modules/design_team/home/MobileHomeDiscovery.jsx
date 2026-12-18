import { Link } from 'react-router-dom';
import {
  Mountain, Home, Package, CalendarDays, Users, Compass, Waves, Bus, MapPin,
  Flame, TrendingUp, Map as MapIcon, Tag, BookOpen, ShieldCheck, Headphones, Sparkles
} from 'lucide-react';
import { Container } from '../../../design/primitives.jsx';
import { useSiteTheme } from '../../../lib/theme.js';

const PRIMARY_MOBILE_CATEGORIES = [
  { label: 'Treks', to: '/experiences?filter=trekking', icon: Mountain, bg: '#E6F2EB', fg: '#1F5137' },
  { label: 'Homestays', to: '/homestays', icon: Home, bg: '#FEF3C7', fg: '#9A5B13' },
  { label: 'Holiday Packages', to: '/packages', icon: Package, bg: '#E0F2FE', fg: '#0369A1' },
  { label: 'Weekend Getaways', to: '/search?cat=explore&experience=weekend', icon: CalendarDays, bg: '#EDE9FE', fg: '#5B21B6' },
  { label: 'Group Trips', to: '/search?cat=activities&activity=camping', icon: Users, bg: '#FEE2E2', fg: '#B91C1C' },
  { label: 'Custom Trips', to: '/contact#plan', icon: Compass, bg: '#DCFCE7', fg: '#15803D' },
  { label: 'Adventure Activities', to: '/search?cat=activities', icon: Waves, bg: '#CCFBF1', fg: '#0F766E' },
  { label: 'Trek Transport', to: '/explore#pickups', icon: Bus, bg: '#FFEDD5', fg: '#C2410C' },
  { label: 'Local Experiences', to: '/explore#explore-around', icon: MapPin, bg: '#FCE7F3', fg: '#9D174D' }
];

const SECONDARY_MOBILE_SERVICES = [
  { label: 'Upcoming Treks', to: '/experiences', icon: Sparkles },
  { label: 'Popular Treks', to: '/search?cat=trekking&country=in', icon: Flame },
  { label: 'Karnataka Treks', to: '/destinations?place=in-ka', icon: MapIcon },
  { label: 'Kerala Treks', to: '/kerala', icon: TrendingUp },
  { label: 'Maharashtra', to: '/maharashtra', icon: Mountain },
  { label: 'Tamil Nadu', to: '/tamil-nadu', icon: MapPin },
  { label: 'Himalayan', to: '/destinations?place=in-uk', icon: Compass },
  { label: 'Homestays & Stays', to: '/homestays', icon: Home },
  { label: 'Festival Trips', to: '/offers', icon: Tag },
  { label: 'Pricing & Tariffs', to: '/pricing', icon: BookOpen },
  { label: 'Guidelines', to: '/explore#guidelines', icon: ShieldCheck },
  { label: 'Support & Help', to: '/contact', icon: Headphones }
];

/**
 * Dedicated Mobile-First Homepage Service & Discovery Architecture (< 768px).
 * Eliminates horizontal mobile sliders and presents all Anthariksha Trekkers
 * travel services in fixed 3-column Liquid Glass grids with equal tap cards.
 */
export default function MobileHomeDiscovery() {
  const { currentTheme } = useSiteTheme();
  const isFestival = Boolean(currentTheme?.slug && currentTheme.slug !== 'forest-standard');

  return (
    <section
      aria-label="Mobile quick travel services"
      className="md:hidden bg-mist-50 pt-5 pb-2"
      data-testid="mobile-home-discovery"
    >
      <Container className="space-y-6">
        {/* Primary 3-column category grid (9 services, 3x3 fixed layout) */}
        <div>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-mountain-600">Anthariksha Services</p>
              <h2 className="serif text-[21px] font-medium leading-tight text-forest-900">Plan every trail &amp; stay</h2>
            </div>
            <Link to="/experiences" className="text-[12px] font-bold text-sky-700 hover:underline shrink-0">
              View all →
            </Link>
          </div>

          <ul className="grid grid-cols-3 gap-2.5">
            {PRIMARY_MOBILE_CATEGORIES.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.label}>
                  <Link
                    to={item.to}
                    className={`glass-card group flex h-full min-h-[96px] flex-col items-center justify-center gap-2 rounded-2xl px-2 py-3 text-center transition-transform duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                      isFestival ? 'border-line' : ''
                    }`}
                  >
                    <span
                      className="grid h-10 w-10 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-105"
                      style={{ backgroundColor: item.bg, color: item.fg }}
                      aria-hidden="true"
                    >
                      <Icon size={20} strokeWidth={2} />
                    </span>
                    <span className="text-[11.5px] font-bold leading-tight text-forest-900 line-clamp-2">
                      {item.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Secondary 3-column service & region discovery grid (12 items, 3x4 fixed layout) */}
        <div className="glass-surface rounded-2xl p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="text-[12px] font-bold uppercase tracking-[0.14em] text-forest-900">
              Quick Discovery &amp; States
            </h3>
            <Link to="/destinations" className="text-[11.5px] font-bold text-sky-700 hover:underline">
              Explore map →
            </Link>
          </div>
          <ul className="grid grid-cols-3 gap-2">
            {SECONDARY_MOBILE_SERVICES.map((svc) => {
              const Icon = svc.icon;
              return (
                <li key={svc.label}>
                  <Link
                    to={svc.to}
                    className="flex h-full min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl border border-line/70 bg-white/80 px-1.5 py-2.5 text-center transition-colors hover:bg-surface-green active:scale-[0.98]"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-surface-green text-mountain-600" aria-hidden="true">
                      <Icon size={15} />
                    </span>
                    <span className="text-[11px] font-semibold leading-tight text-charcoal line-clamp-2">
                      {svc.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </Container>
    </section>
  );
}

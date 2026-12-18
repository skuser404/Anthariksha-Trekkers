import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Mountain, Home, Package, CalendarDays, Users, Compass, Waves, Bus, MapPin,
  Flame, Globe2, Tag, BookOpen, ShieldCheck, Headphones, Sparkles, ChevronDown, Landmark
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

// Secondary 3x3 shortcut set (collapsed on load to keep the mobile dashboard viewport-tight).
// No individual Indian state names are placed here; regional browsing goes through Indian States or International.
const SECONDARY_MOBILE_SERVICES = [
  { label: 'Indian States', to: '/destinations?view=india#states-and-uts', icon: Landmark },
  { label: 'International', to: '/destinations?view=international', icon: Globe2 },
  { label: 'Upcoming Treks', to: '/experiences', icon: Sparkles },
  { label: 'Popular Treks', to: '/search?cat=trekking&country=in', icon: Flame },
  { label: 'Homestays & Stays', to: '/homestays', icon: Home },
  { label: 'Festival Trips', to: '/offers', icon: Tag },
  { label: 'Pricing & Tariffs', to: '/pricing', icon: BookOpen },
  { label: 'Guidelines', to: '/explore#guidelines', icon: ShieldCheck },
  { label: 'Support & Help', to: '/contact', icon: Headphones }
];

/**
 * Dedicated Mobile-First Homepage Trekking & Activities Dashboard (< 768px).
 * Structured as an equal-proportion 3 × 3 dashboard grid that fits cleanly in
 * the mobile viewport with zero nested or horizontal scroll containers.
 */
export default function MobileHomeDiscovery() {
  const { currentTheme } = useSiteTheme();
  const isFestival = Boolean(currentTheme?.slug && currentTheme.slug !== 'forest-standard');
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <section
      aria-label="Mobile trekking and activities dashboard"
      className="md:hidden bg-mist-50 pt-4 pb-2"
      data-testid="mobile-home-discovery"
    >
      <Container className="space-y-3">
        <div className="glass-surface rounded-2xl border border-line/80 p-3 shadow-card">
          <div className="mb-2.5 flex items-baseline justify-between gap-2 px-0.5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-mountain-600">
                Anthariksha Dashboard
              </p>
              <h2 className="serif text-[19px] font-medium leading-tight text-forest-900">
                Trekking &amp; Activities
              </h2>
            </div>
            <Link to="/experiences" className="text-[11.5px] font-bold text-sky-700 hover:underline shrink-0">
              View all →
            </Link>
          </div>

          {/* Structured 3 × 3 Grid (3 columns × 3 rows, uniform card dimensions) */}
          <ul className="grid grid-cols-3 gap-2">
            {PRIMARY_MOBILE_CATEGORIES.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.label} className="min-w-0">
                  <Link
                    to={item.to}
                    className={`glass-card group flex h-[84px] w-full flex-col items-center justify-center gap-1.5 rounded-xl px-1.5 py-2 text-center transition-transform duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                      isFestival ? 'border-line' : ''
                    }`}
                  >
                    <span
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-transform duration-200 group-hover:scale-105"
                      style={{ backgroundColor: item.bg, color: item.fg }}
                      aria-hidden="true"
                    >
                      <Icon size={17} strokeWidth={2} />
                    </span>
                    <span className="text-[11px] font-bold leading-[1.15] text-forest-900 line-clamp-2 max-w-full">
                      {item.label}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* Compact regional bar + expandable 3x3 secondary links */}
          <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-line/70 pt-2.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <Link
                to="/destinations?view=india#states-and-uts"
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[11px] font-bold text-forest-900 hover:bg-surface-green whitespace-nowrap"
              >
                <Landmark size={12} className="text-mountain-600" aria-hidden /> Indian States
              </Link>
              <Link
                to="/destinations?view=international"
                className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-[11px] font-bold text-forest-900 hover:bg-surface-green whitespace-nowrap"
              >
                <Globe2 size={12} className="text-mountain-600" aria-hidden /> International
              </Link>
            </div>
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-controls="mobile-more-services"
              onClick={() => setMoreOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-green/80 px-2.5 py-1.5 text-[11px] font-bold text-forest-900 hover:bg-surface-green shrink-0"
            >
              More
              <ChevronDown size={13} className={`transition-transform duration-200 ${moreOpen ? 'rotate-180' : ''}`} aria-hidden />
            </button>
          </div>

          {moreOpen && (
            <ul id="mobile-more-services" className="mt-2.5 grid grid-cols-3 gap-2">
              {SECONDARY_MOBILE_SERVICES.map((svc) => {
                const Icon = svc.icon;
                return (
                  <li key={svc.label} className="min-w-0">
                    <Link
                      to={svc.to}
                      className="flex h-[72px] w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-line/70 bg-white/90 px-1.5 py-2 text-center transition-colors hover:bg-surface-green active:scale-[0.98]"
                    >
                      <span className="grid h-7 w-7 place-items-center rounded-lg bg-surface-green text-mountain-600" aria-hidden="true">
                        <Icon size={14} />
                      </span>
                      <span className="text-[10.5px] font-semibold leading-tight text-charcoal line-clamp-2">
                        {svc.label}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Container>
    </section>
  );
}

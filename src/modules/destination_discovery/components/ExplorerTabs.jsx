import { Link } from 'react-router-dom';
import { Map as MapIcon, Globe2, Star, LayoutGrid } from 'lucide-react';

export const EXPLORER_TABS = [
  { key: 'india', label: 'India', to: '/destinations?view=india', icon: MapIcon },
  { key: 'international', label: 'International', to: '/destinations?view=international', icon: Globe2 },
  { key: 'popular', label: 'Popular', to: '/destinations?view=popular', icon: Star },
  { key: 'all', label: 'All places', to: '/destinations?view=all', icon: LayoutGrid }
];

/**
 * View switcher for the destination explorer. Each view is its own URL
 * (shareable, back-button friendly), so this is navigation with
 * aria-current rather than an ARIA tab widget.
 */
export default function ExplorerTabs({ active, className = '' }) {
  return (
    <nav aria-label="Destination explorer views" className={className}>
      <ul className="flex gap-1.5 overflow-x-auto rounded-full border border-line bg-white p-1.5 shadow-card scrollbar-none sm:inline-flex">
        {EXPLORER_TABS.map(({ key, label, to, icon: Icon }) => {
          const current = key === active;
          return (
            <li key={key} className="shrink-0">
              <Link
                to={to}
                aria-current={current ? 'page' : undefined}
                data-explorer-tab={key}
                className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13.5px] font-bold transition-colors duration-fast outline-none focus-visible:ring-4 focus-visible:ring-sky-500/35 ${
                  current ? 'bg-forest-900 text-white' : 'text-forest-900 hover:bg-surface-green'
                }`}
              >
                <Icon size={15} aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

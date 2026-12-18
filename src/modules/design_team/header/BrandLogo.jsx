import { Link } from 'react-router-dom';
import { LOGO_SRC } from '../../../lib/media.js';

/**
 * Anthariksha Trekkers lockup: round mark + Fraunces wordmark.
 * tone="dark" (default) for white surfaces · tone="light" for the forest footer.
 */
export default function BrandLogo({ tone = 'dark', onClick, size = 'md' }) {
  const onDark = tone === 'light';
  return (
    <Link
      to="/"
      onClick={onClick}
      className="group flex items-center gap-2.5 shrink-0 rounded-full outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
      aria-label="Anthariksha Trekkers — home"
    >
      <img
        src={LOGO_SRC}
        alt=""
        width="44"
        height="44"
        decoding="sync"
        loading="eager"
        className={`${size === 'sm' ? 'h-9 w-9' : 'h-10 w-10 lg:h-11 lg:w-11'} rounded-full object-cover ring-1 ${onDark ? 'bg-forest-950/60 ring-white/25' : 'bg-surface-green ring-forest-900/10'} transition-transform duration-slow group-hover:rotate-[6deg]`}
      />
      <span className="leading-none">
        <span className={`serif block text-[17px] lg:text-[19px] font-semibold tracking-tight ${onDark ? 'text-white' : 'text-forest-900'}`}>
          Anthariksha
        </span>
        <span className={`block text-[9.5px] lg:text-[10px] font-bold tracking-[0.34em] mt-1 ${onDark ? 'text-sand-100' : 'text-mountain-600'}`}>
          TREKKERS
        </span>
      </span>
    </Link>
  );
}

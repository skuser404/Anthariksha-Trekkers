import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { CATEGORIES } from './categoryConfig.js';

/**
 * The six-category selector (WAI-ARIA tabs with roving tabindex).
 * ←/→ move between tabs, Home/End jump, Enter/Space or focus activates.
 * Scrolls horizontally on narrow screens and keeps the active tab in view.
 */
export default function AdventureCategoryTabs({ active, onChange, idPrefix, tone = 'light' }) {
  const refs = useRef({});
  const scroller = useRef(null);

  useEffect(() => {
    const el = refs.current[active];
    const box = scroller.current;
    if (!el || !box || box.scrollWidth <= box.clientWidth) return;
    const left = el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2;
    box.scrollTo({ left, behavior: 'smooth' });
  }, [active]);

  function onKeyDown(e) {
    const i = CATEGORIES.findIndex((c) => c.key === active);
    let next = null;
    if (e.key === 'ArrowRight') next = (i + 1) % CATEGORIES.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + CATEGORIES.length) % CATEGORIES.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = CATEGORIES.length - 1;
    if (next == null) return;
    e.preventDefault();
    const key = CATEGORIES[next].key;
    onChange(key);
    refs.current[key]?.focus();
  }

  const dark = tone === 'dark';

  return (
    <div className="relative">
      <div
        ref={scroller}
        role="tablist"
        aria-label="Adventure categories"
        onKeyDown={onKeyDown}
        className="grid grid-cols-3 md:flex gap-1.5 md:gap-1 lg:gap-2 px-2 sm:px-3 lg:px-4 md:justify-center pb-2 md:pb-0"
      >
        {CATEGORIES.map((c) => {
          const selected = c.key === active;
          const Icon = c.icon;
          return (
            <button
              key={c.key}
              ref={(el) => { refs.current[c.key] = el; }}
              id={`${idPrefix}-tab-${c.key}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`${idPrefix}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(c.key)}
              className={`group relative flex flex-col items-center justify-center gap-1.5 min-w-0 md:min-w-[84px] lg:min-w-[104px] px-1.5 md:px-2 lg:px-3 pt-2.5 pb-3 md:pt-3 md:pb-3.5 rounded-field outline-none transition-colors duration-fast focus-visible:ring-4 focus-visible:ring-sky-500/30 ${
                selected ? (dark ? 'bg-white/10 md:bg-transparent' : 'bg-surface-green/75 md:bg-transparent') : ''
              } ${dark ? 'hover:bg-white/5' : 'hover:bg-mist-50'}`}
            >
              <span
                className={`h-10 w-10 md:h-11 md:w-11 grid place-items-center rounded-full transition-colors duration-base ${
                  selected
                    ? 'bg-forest-900 text-white shadow-[0_8px_18px_-8px_rgba(20,37,30,0.55)]'
                    : dark
                      ? 'bg-white/10 text-sand-100 group-hover:bg-white/15'
                      : 'bg-surface-green text-mountain-600 group-hover:bg-mountain-100'
                }`}
              >
                <Icon size={19} strokeWidth={1.9} aria-hidden />
              </span>
              <span
                className={`max-w-full truncate text-[10px] sm:text-[11px] lg:text-[12px] font-bold tracking-[0.02em] sm:tracking-[0.08em] lg:tracking-[0.12em] whitespace-nowrap transition-colors ${
                  selected ? (dark ? 'text-white' : 'text-forest-900') : dark ? 'text-sand-100/75' : 'text-muted group-hover:text-forest-900'
                }`}
              >
                {c.label}
              </span>
              {selected && (
                <motion.span
                  layoutId={`${idPrefix}-tab-underline`}
                  className="hidden md:block absolute left-4 right-4 bottom-0 h-[3px] rounded-full bg-mountain-600"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  aria-hidden
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Globe2, Pause, Play } from 'lucide-react';
import { FESTIVAL_REGIONS } from '../lib/regionalFestivals.js';

const TYPE_MS = 58;
const ERASE_MS = 28;
const HOLD_MS = 1900;
const GAP_MS = 320;

const QUICK_REGIONS = [
  ...FESTIVAL_REGIONS.filter((r) => r.id === 'ALL_INDIA'),
  ...FESTIVAL_REGIONS.filter((r) => ['KA', 'TN', 'KL', 'AP_TS', 'MH'].includes(r.id))
];

/**
 * Smooth, zero-CLS festival greeting typewriter & erase rotator.
 *
 * Guarantees:
 *  - Zero layout shift: reserves space with an invisible CSS Grid stack of the
 *    longest greeting phrase so height stays constant across characters & loops.
 *  - Screen-reader calm: animated span uses `aria-live="off"`; active greetings
 *    are summarised once in `.sr-only`.
 *  - Reduced motion: displays static greeting with Prev/Next manual controls.
 *  - Never displays all festival greetings simultaneously.
 *  - Never blocks navigation, booking, or page interaction.
 */
export default function FestivalGreetingRotator({
  greetings = [],
  region = 'KA',
  onRegionChange = null,
  variant = 'hero', // 'hero' | 'bar' | 'preview'
  showRegionSwitcher = false,
  className = ''
}) {
  const prefersReduced = useReducedMotion();
  const items = useMemo(() => (Array.isArray(greetings) ? greetings.filter((g) => g?.text) : []), [greetings]);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState('typing'); // 'typing' | 'hold' | 'erasing' | 'gap'
  const [charCount, setCharCount] = useState(0);
  const [paused, setPaused] = useState(false);

  // Reset cleanly when greeting list changes (e.g., visitor switches region or date preview).
  const listKey = useMemo(() => items.map((g) => g.text).join('|'), [items]);
  useEffect(() => {
    setIndex(0);
    setCharCount(prefersReduced ? (items[0]?.text?.length || 0) : 0);
    setPhase(prefersReduced ? 'hold' : 'typing');
  }, [listKey, prefersReduced]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = items[index % Math.max(1, items.length)] || null;
  const fullText = active?.text || '';

  useEffect(() => {
    if (!fullText || prefersReduced || paused || items.length === 0) return undefined;
    let delay = TYPE_MS;
    if (phase === 'typing') {
      if (charCount >= fullText.length) {
        setPhase('hold');
        return undefined;
      }
      delay = TYPE_MS;
    } else if (phase === 'hold') {
      if (items.length === 1) return undefined;
      delay = HOLD_MS;
    } else if (phase === 'erasing') {
      if (charCount <= 0) {
        setPhase('gap');
        return undefined;
      }
      delay = ERASE_MS;
    } else {
      delay = GAP_MS;
    }

    const timer = window.setTimeout(() => {
      if (phase === 'typing') setCharCount((c) => c + 1);
      else if (phase === 'hold') setPhase('erasing');
      else if (phase === 'erasing') setCharCount((c) => Math.max(0, c - 1));
      else {
        setIndex((i) => (i + 1) % items.length);
        setPhase('typing');
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [fullText, phase, charCount, paused, prefersReduced, items.length]);

  const longest = useMemo(
    () => items.reduce((a, b) => (b.text.length > a.length ? b.text : a), ''),
    [items]
  );

  if (!active) return null;

  const shownText = prefersReduced ? fullText : fullText.slice(0, charCount);
  const stepManual = (delta) => {
    const nextIdx = (index + delta + items.length) % items.length;
    setIndex(nextIdx);
    setCharCount(prefersReduced ? items[nextIdx].text.length : 0);
    setPhase(prefersReduced ? 'hold' : 'typing');
  };

  const isHero = variant === 'hero';
  const isPreview = variant === 'preview';

  return (
    <div
      data-testid="festival-greeting-rotator"
      data-variant={variant}
      data-region={region}
      className={`fx-greeting-rotator ${isHero ? 'mt-4' : isPreview ? 'rounded-xl border border-amber-200/30 bg-[#0E241C] px-4 py-3 text-white' : 'border-b border-line bg-forest-950 text-white'} ${className}`}
    >
      {/* Accessible static announcement summarizing active festivals without character spam */}
      <span className="sr-only">
        Active festival greetings: {items.map((g) => `${g.text} (${g.regionLabel})`).join(', ')}
      </span>

      <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${isHero ? 'justify-center sm:justify-start' : 'justify-between'}`}>
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          {active.regionLabel && (
            <span
              data-testid="festival-greeting-region"
              className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#F6D782] shrink-0"
            >
              <Globe2 size={11} aria-hidden="true" />
              {active.regionLabel}
            </span>
          )}

          {/* Grid stack guarantees zero CLS across every greeting length & language script */}
          <div className="inline-grid grid-cols-1 items-center min-w-0 text-left">
            <span
              aria-hidden="true"
              className="invisible col-start-1 row-start-1 whitespace-normal sm:whitespace-nowrap text-[14.5px] sm:text-[16px] font-semibold tracking-[-0.01em] leading-snug pr-3"
            >
              {longest}
            </span>
            <span
              aria-live="off"
              lang={active.lang || 'en'}
              data-testid="festival-greeting-text"
              className="col-start-1 row-start-1 text-[14.5px] sm:text-[16px] font-semibold tracking-[-0.01em] leading-snug text-white inline-flex items-center"
            >
              <span>{shownText}</span>
              <span
                aria-hidden="true"
                className={`fx-typewriter-cursor ml-0.5 inline-block h-[1.1em] w-[2px] rounded-full bg-[#F6D782] ${prefersReduced || paused ? 'opacity-50' : ''}`}
              />
            </span>
          </div>
        </div>

        {/* Calm controls: Pause/Play & optional Prev/Next when > 1 greeting */}
        <div className="flex items-center gap-1 shrink-0">
          {items.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => stepManual(-1)}
                aria-label="Previous festival greeting"
                className="h-7 w-7 rounded-full border border-white/20 bg-white/10 grid place-items-center text-white/85 hover:bg-white/20 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F6D782]"
              >
                <ChevronLeft size={13} aria-hidden="true" />
              </button>
              {!prefersReduced && (
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-pressed={paused}
                  aria-label={paused ? 'Resume greeting animation' : 'Pause greeting animation'}
                  className="h-7 w-7 rounded-full border border-white/20 bg-white/10 grid place-items-center text-white/85 hover:bg-white/20 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F6D782]"
                >
                  {paused ? <Play size={11} aria-hidden="true" /> : <Pause size={11} aria-hidden="true" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => stepManual(1)}
                aria-label="Next festival greeting"
                className="h-7 w-7 rounded-full border border-white/20 bg-white/10 grid place-items-center text-white/85 hover:bg-white/20 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F6D782]"
              >
                <ChevronRight size={13} aria-hidden="true" />
              </button>
            </>
          )}

          {showRegionSwitcher && typeof onRegionChange === 'function' && (
            <label className="ml-1 inline-flex items-center gap-1">
              <span className="sr-only">Choose regional festival context</span>
              <select
                value={region}
                onChange={(e) => onRegionChange(e.target.value)}
                data-testid="festival-region-select"
                aria-label="Regional festival context"
                className="h-7 rounded-full border border-white/25 bg-black/35 backdrop-blur-sm px-2.5 text-[11px] font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F6D782]"
              >
                {QUICK_REGIONS.map((r) => (
                  <option key={r.id} value={r.id} className="bg-[#0E241C] text-white">
                    {r.shortLabel}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
    </div>
  );
}

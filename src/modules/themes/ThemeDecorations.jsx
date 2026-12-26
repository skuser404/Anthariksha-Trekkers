import React, { useEffect, useMemo, useState } from 'react';
import { computeCountdownParts } from '../../lib/themeCore.js';
import {
  getSeasonalAnimationConfig,
  isLowPowerClient,
  resolveSeasonalAnimation,
  subscribeSeasonalAnimationConfig
} from '../../config/seasonalAnimationConfig.js';

const SNOW_FLAKES = [
  { left: '4%', delay: '0s', dur: '10.5s', size: 3, blur: 0, opacity: 0.72, alt: false },
  { left: '9%', delay: '2.1s', dur: '8.2s', size: 5, blur: 0.3, opacity: 0.88, alt: true },
  { left: '15%', delay: '0.8s', dur: '12.4s', size: 2.5, blur: 0.6, opacity: 0.55, alt: false },
  { left: '21%', delay: '3.4s', dur: '9.1s', size: 4.5, blur: 0, opacity: 0.82, alt: true },
  { left: '27%', delay: '1.3s', dur: '7.8s', size: 6, blur: 0.5, opacity: 0.9, alt: false },
  { left: '33%', delay: '4.2s', dur: '11.2s', size: 3, blur: 0.4, opacity: 0.65, alt: true },
  { left: '39%', delay: '0.5s', dur: '9.6s', size: 4, blur: 0, opacity: 0.78, alt: false },
  { left: '45%', delay: '2.9s', dur: '13.1s', size: 2.5, blur: 0.8, opacity: 0.5, alt: true },
  { left: '51%', delay: '1.7s', dur: '8.4s', size: 5.5, blur: 0.3, opacity: 0.86, alt: false },
  { left: '57%', delay: '3.8s', dur: '10.8s', size: 3.5, blur: 0, opacity: 0.75, alt: true },
  { left: '63%', delay: '0.3s', dur: '7.9s', size: 6, blur: 0.4, opacity: 0.88, alt: false },
  { left: '69%', delay: '2.4s', dur: '12.0s', size: 3, blur: 0.6, opacity: 0.58, alt: true },
  { left: '75%', delay: '4.6s', dur: '9.3s', size: 4.5, blur: 0, opacity: 0.8, alt: false },
  { left: '81%', delay: '1.1s', dur: '8.7s', size: 5, blur: 0.3, opacity: 0.84, alt: true },
  { left: '87%', delay: '3.1s', dur: '11.6s', size: 2.5, blur: 0.7, opacity: 0.52, alt: false },
  { left: '92%', delay: '0.9s', dur: '9.9s', size: 4, blur: 0, opacity: 0.76, alt: true },
  { left: '96%', delay: '2.6s', dur: '8.5s', size: 5, blur: 0.4, opacity: 0.82, alt: false }
];

const PARTICLES = [
  { left: '6%', delay: '0s', dur: '7.5s', size: 6 },
  { left: '14%', delay: '1.6s', dur: '8.2s', size: 4 },
  { left: '23%', delay: '0.7s', dur: '6.9s', size: 7 },
  { left: '34%', delay: '2.4s', dur: '9.0s', size: 5 },
  { left: '46%', delay: '0.4s', dur: '7.8s', size: 6 },
  { left: '57%', delay: '1.9s', dur: '8.4s', size: 4 },
  { left: '68%', delay: '0.9s', dur: '6.8s', size: 7 },
  { left: '79%', delay: '2.8s', dur: '8.7s', size: 5 },
  { left: '89%', delay: '1.2s', dur: '7.3s', size: 6 },
  { left: '95%', delay: '0.2s', dur: '9.4s', size: 4 }
];

const KITES = [
  { left: '12%', delay: '0s', dur: '15s', body: '#F97316', accent: '#FACC15', scale: 0.9 },
  { left: '28%', delay: '3.2s', dur: '18s', body: '#10B981', accent: '#FDE047', scale: 0.78 },
  { left: '66%', delay: '1.4s', dur: '16.5s', body: '#E11D48', accent: '#FDBA74', scale: 0.85 },
  { left: '84%', delay: '4.5s', dur: '19s', body: '#0EA5E9', accent: '#FEF08A', scale: 0.75 }
];

const CELEBRATION_CONFETTI = [
  { left: '10%', delay: '0.3s', dur: '6.8s', color: '#F5C542' },
  { left: '24%', delay: '1.9s', dur: '7.4s', color: '#FDE68A' },
  { left: '42%', delay: '0.9s', dur: '6.5s', color: '#FFFFFF' },
  { left: '62%', delay: '2.7s', dur: '7.1s', color: '#F5C542' },
  { left: '78%', delay: '1.2s', dur: '6.9s', color: '#FCA5A5' },
  { left: '91%', delay: '2.2s', dur: '7.6s', color: '#FDE68A' }
];

/**
 * Accessible GPU-light seasonal atmosphere overlays driven centrally by
 * `src/config/seasonalAnimationConfig.js` (snowfall, monsoon rain, diya/gold
 * sparkles, New Year celebration particles, Pongal/Sankranti drifting kites,
 * holi colour confetti, and seasonal leaves).
 * Automatically inert when OS/browser has `prefers-reduced-motion: reduce`,
 * pauses when background tab is hidden, and caps particle counts on low-power devices.
 */
export function ThemeAtmosphereOverlay({ effect = 'none', themeSlug = '' }) {
  const [pageHidden, setPageHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden'
  );
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
  const [centralConfig, setCentralConfig] = useState(() => getSeasonalAnimationConfig());
  const lowPower = useMemo(() => isLowPowerClient(), []);

  useEffect(() => subscribeSeasonalAnimationConfig(setCentralConfig), []);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVis = () => setPageHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(Boolean(e.matches));
    setReducedMotion(Boolean(mq.matches));
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const active = useMemo(
    () => resolveSeasonalAnimation({ effect, themeSlug, config: centralConfig, lowPower, reducedMotion, pageHidden }),
    [effect, themeSlug, centralConfig, lowPower, reducedMotion, pageHidden]
  );

  if (!active) return null;

  const layers = active.layers || [];
  const cap = active.particleCap || 14;
  const hasSnow = layers.includes('snow');
  const hasRain = layers.includes('rain');
  const hasSparkles = layers.includes('gold_sparkles') || layers.includes('fireworks') || layers.includes('tricolour_sparkles');
  const hasConfetti = layers.includes('celebration_confetti');
  const hasKites = layers.includes('kites');
  const hasHoli = layers.includes('colour_confetti');
  const hasLeaves = layers.includes('leaves');

  const holiPalette = ['#E84B8A', '#F5A623', '#29B886', '#46A6E8'];
  const tricolourPalette = ['#FF9933', '#FFFFFF', '#138808'];
  const isTricolour = layers.includes('tricolour_sparkles');

  return (
    <div
      data-testid="seasonal-atmosphere-overlay"
      data-preset={active.id}
      data-paused={active.paused ? 'true' : 'false'}
      className={`anth-fx-layer ${active.paused ? 'anth-fx-paused' : ''} pointer-events-none fixed inset-x-0 top-[72px] bottom-0 z-[25] overflow-hidden`}
      aria-hidden="true"
    >
      {hasSnow &&
        SNOW_FLAKES.slice(0, cap).map((p, idx) => (
          <span
            key={`snow-${idx}`}
            className={`${p.alt ? 'anth-fx-snow-alt' : 'anth-fx-snow'} absolute rounded-full bg-white`}
            style={{
              left: p.left,
              width: `${p.size}px`,
              height: `${p.size}px`,
              opacity: p.opacity,
              filter: p.blur ? `blur(${p.blur}px)` : undefined,
              boxShadow: '0 0 8px rgba(255, 255, 255, 0.55)',
              animationDelay: p.delay,
              animationDuration: effect === 'snowfall_heavy' ? `${Math.max(5.5, parseFloat(p.dur) - 2.2)}s` : p.dur
            }}
          />
        ))}

      {hasRain &&
        PARTICLES.slice(0, Math.min(10, cap)).map((p, idx) => (
          <span
            key={`rain-${idx}`}
            className="anth-fx-rain absolute w-[1.5px] h-7 rounded-full bg-gradient-to-b from-transparent via-sky-200/45 to-sky-100/75"
            style={{
              left: p.left,
              animationDelay: p.delay,
              animationDuration: `${Math.max(1.2, parseFloat(p.dur) / 4.2)}s`
            }}
          />
        ))}

      {hasSparkles &&
        PARTICLES.slice(0, Math.min(8, cap)).map((p, idx) => (
          <span
            key={`spark-${idx}`}
            className="anth-fx-sparkle absolute rounded-full"
            style={{
              left: p.left,
              top: `${14 + ((idx * 17) % 62)}%`,
              width: `${p.size + 1}px`,
              height: `${p.size + 1}px`,
              backgroundColor: isTricolour
                ? tricolourPalette[idx % tricolourPalette.length]
                : idx % 2 === 0 ? '#FFD166' : '#FFF1B8',
              boxShadow: '0 0 10px rgba(255, 199, 92, 0.75)',
              animationDelay: p.delay
            }}
          />
        ))}

      {hasConfetti &&
        CELEBRATION_CONFETTI.slice(0, Math.min(6, cap)).map((c, idx) => (
          <span
            key={`ny-conf-${idx}`}
            className="anth-fx-confetti absolute"
            style={{
              left: c.left,
              width: '5px',
              height: '9px',
              borderRadius: '1.5px',
              backgroundColor: c.color,
              animationDelay: c.delay,
              animationDuration: c.dur
            }}
          />
        ))}

      {hasKites &&
        KITES.slice(0, lowPower ? 2 : KITES.length).map((k, idx) => (
          <div
            key={`kite-${idx}`}
            className="anth-fx-kite absolute"
            style={{
              left: k.left,
              top: `${10 + idx * 11}%`,
              animationDelay: k.delay,
              animationDuration: k.dur
            }}
          >
            <svg
              width={28 * k.scale}
              height={36 * k.scale}
              viewBox="0 0 28 36"
              fill="none"
              style={{ opacity: 0.72 }}
            >
              <polygon points="14,2 25,13 14,24 3,13" fill={k.body} />
              <polygon points="14,2 25,13 14,13" fill={k.accent} opacity="0.7" />
              <path d="M14 24 Q10 29 15 34" stroke={k.accent} strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </div>
        ))}

      {hasLeaves &&
        KITES.slice(0, Math.min(4, cap)).map((leaf, idx) => (
          <span
            key={`leaf-${idx}`}
            className="anth-fx-snow absolute rounded-[0_75%_0_75%]"
            style={{
              left: leaf.left,
              width: '8px',
              height: '8px',
              backgroundColor: idx % 2 === 0 ? '#5F8D4E' : '#C98A3A',
              opacity: 0.55,
              animationDelay: leaf.delay,
              animationDuration: `${11 + idx}s`
            }}
          />
        ))}

      {hasHoli &&
        PARTICLES.slice(0, Math.min(10, cap)).map((p, idx) => (
          <span
            key={`holi-${idx}`}
            className="anth-fx-snow absolute rounded-full opacity-55"
            style={{
              left: p.left,
              width: `${p.size + 2}px`,
              height: `${p.size + 2}px`,
              backgroundColor: holiPalette[idx % holiPalette.length],
              animationDelay: p.delay,
              animationDuration: p.dur
            }}
          />
        ))}
    </div>
  );
}

export function CountdownWidget({ targetIso, label = 'Countdown (IST)' }) {
  const targetMs = targetIso ? Date.parse(targetIso) : NaN;
  const [now, setNow] = useState(() => Date.now());
  const isExpired = Number.isFinite(targetMs) && targetMs <= now;

  useEffect(() => {
    if (typeof window === 'undefined' || isExpired) return undefined;
    let id = null;
    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const start = () => {
      stop();
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setNow(Date.now());
      id = window.setInterval(() => {
        setNow(Date.now());
      }, 1000);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') stop();
      else start();
    };
    start();
    document?.addEventListener?.('visibilitychange', onVisibility);
    return () => {
      stop();
      document?.removeEventListener?.('visibilitychange', onVisibility);
    };
  }, [targetIso, isExpired]);

  // Never silently wrap around to next year once an explicit target passes.
  if (isExpired) return null;
  const parts = computeCountdownParts(targetIso, now);

  return (
    <div
      data-testid="theme-countdown-widget"
      className="inline-flex flex-col items-center gap-2 rounded-2xl border border-white/25 bg-black/35 backdrop-blur-md px-5 py-3.5 text-white shadow-lift"
    >
      <div className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-amber-200">
        {label} · {parts.targetYear}
      </div>
      <div className="flex items-center gap-3 sm:gap-4 tabular-nums">
        {[
          ['Days', parts.days],
          ['Hrs', parts.hours],
          ['Min', parts.minutes],
          ['Sec', parts.seconds]
        ].map(([unit, val]) => (
          <div key={unit} className="text-center min-w-[44px]">
            <div className="serif text-[26px] sm:text-[32px] font-semibold leading-none">{val}</div>
            <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-white/75">{unit}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

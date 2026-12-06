import React, { useEffect, useState } from 'react';
import { computeCountdownParts } from '../../lib/themeCore.js';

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

/**
 * Accessible GPU-light seasonal atmosphere overlays (snowfall, rain shimmer,
 * diya amber sparkles, firework stars, holi colour confetti).
 * Automatically inert when OS/browser has `prefers-reduced-motion: reduce`.
 */
export function ThemeAtmosphereOverlay({ effect = 'none' }) {
  if (!effect || effect === 'none') return null;

  const isSnow = effect === 'snowfall' || effect === 'snowfall_heavy' || effect === 'snow_and_sparkles';
  const isRain = effect === 'monsoon_rain';
  const isDiyasOrGold = effect === 'diyas' || effect === 'gold_shimmer' || effect === 'fireworks';
  const isHoli = effect === 'colour_confetti';

  if (!isSnow && !isRain && !isDiyasOrGold && !isHoli) return null;

  const holiPalette = ['#E84B8A', '#F5A623', '#29B886', '#46A6E8'];

  return (
    <div
      className="anth-fx-layer pointer-events-none fixed inset-0 z-[25] overflow-hidden"
      aria-hidden="true"
    >
      {isSnow &&
        PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className="anth-fx-snow absolute rounded-full bg-white/80 shadow-[0_0_6px_rgba(255,255,255,0.65)]"
            style={{
              left: p.left,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDelay: p.delay,
              animationDuration: effect === 'snowfall_heavy' ? `${Math.max(4.5, parseFloat(p.dur) - 2)}s` : p.dur
            }}
          />
        ))}

      {isRain &&
        PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className="anth-fx-rain absolute w-[1.5px] h-7 rounded-full bg-gradient-to-b from-transparent via-sky-200/45 to-sky-100/75"
            style={{
              left: p.left,
              animationDelay: p.delay,
              animationDuration: `${Math.max(1.2, parseFloat(p.dur) / 4.2)}s`
            }}
          />
        ))}

      {isDiyasOrGold &&
        PARTICLES.slice(0, 8).map((p, idx) => (
          <span
            key={idx}
            className="anth-fx-sparkle absolute rounded-full"
            style={{
              left: p.left,
              top: `${14 + ((idx * 17) % 62)}%`,
              width: `${p.size + 1}px`,
              height: `${p.size + 1}px`,
              backgroundColor: idx % 2 === 0 ? '#FFD166' : '#FFF1B8',
              boxShadow: '0 0 10px rgba(255, 199, 92, 0.75)',
              animationDelay: p.delay
            }}
          />
        ))}

      {isHoli &&
        PARTICLES.map((p, idx) => (
          <span
            key={idx}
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
  const [parts, setParts] = useState(() => computeCountdownParts(targetIso));

  useEffect(() => {
    const id = window.setInterval(() => {
      setParts(computeCountdownParts(targetIso));
    }, 1000);
    return () => window.clearInterval(id);
  }, [targetIso]);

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

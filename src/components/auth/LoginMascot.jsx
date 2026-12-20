import { useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Lock } from 'lucide-react';
import { MASCOT_WELCOME_MESSAGE, resolveMascotState } from './mascotState.js';

export { MASCOT_WELCOME_MESSAGE, resolveMascotState };

const TICK_ANGLES = Array.from({ length: 24 }, (_, idx) => idx * 15);

/**
 * Trail Tracker — Precision Expedition Field Compass & Privacy Shutter.
 * Replaces the previous illustrated character with a minimal outdoor navigation
 * instrument inspired by topographic brass compasses.
 *
 * Security contract: accepts ONLY non-sensitive UI state flags (mode, focusedField,
 * busy, done, emailLength). Never receives, inspects, or logs password values.
 */
export default function LoginMascot({
  mode = 'signin',
  focusedField = 'none',
  busy = null,
  done = false,
  emailLength = 0
}) {
  const prefersReduced = useReducedMotion();
  const [tabHidden, setTabHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden'
  );

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVisibility = () => setTabHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const state = useMemo(
    () => resolveMascotState({ mode, focusedField, busy, done, emailLength }),
    [mode, focusedField, busy, done, emailLength]
  );

  const animateMotion = !prefersReduced && !tabHidden;
  const isShielded = state.eyesClosed;
  const isSuccess = state.pose === 'success';
  const isActive = state.pose === 'email' || state.pose === 'submitting';

  // Bearing angle derived strictly from non-sensitive focus state & email length (0..28 chars).
  const bearingDeg = useMemo(() => {
    if (isSuccess) return 0;
    if (isShielded) return 0;
    if (state.pose === 'submitting') return 18;
    if (state.pose === 'email') return Math.round((state.gazeX / 3.6) * 48);
    if (state.pose === 'signup') return -12;
    if (state.pose === 'forgot') return 0;
    return -8;
  }, [isShielded, isSuccess, state.gazeX, state.pose]);

  const readoutText = isShielded
    ? 'SHIELDED'
    : isSuccess
      ? 'LOCKED · N'
      : `HDG ${String(((bearingDeg % 360) + 360) % 360).padStart(3, '0')}°`;

  const badgeTone = isShielded
    ? 'border-emerald-700/25 bg-emerald-50 text-emerald-900'
    : isSuccess
      ? 'border-emerald-600/35 bg-emerald-50 text-emerald-950'
      : isActive
        ? 'border-[#B89246]/40 bg-[#FBF6EA] text-[#5C4415]'
        : 'border-forest-900/15 bg-white text-forest-900';

  const transitionStyle = animateMotion
    ? 'transform 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease-out'
    : 'none';

  return (
    <div
      data-testid="login-mascot"
      data-mascot-pose={state.pose}
      data-eyes-closed={isShielded ? 'true' : 'false'}
      className="flex items-center gap-3.5 rounded-2xl border border-[#D9D5CB] bg-[#F7F5F0] px-3.5 py-2.5"
    >
      {/* Precision Topographic Compass Dial */}
      <div
        className={`relative h-[54px] w-[54px] shrink-0 rounded-full bg-[#0F1F1A] border ${
          isSuccess ? 'border-emerald-400/70' : isShielded ? 'border-emerald-500/50' : 'border-[#314A3F]'
        } flex items-center justify-center overflow-hidden shadow-inner`}
      >
        <svg
          viewBox="0 0 64 64"
          className="h-[54px] w-[54px] select-none"
          role="img"
          aria-label={`Field compass trail tracker in ${state.pose} state`}
        >
          {/* Outer machined bezel ring & subtle contour arc */}
          <circle cx="32" cy="32" r="28" fill="none" stroke="#284237" strokeWidth="1" />
          <circle cx="32" cy="32" r="21" fill="none" stroke="#21382F" strokeWidth="0.75" strokeDasharray="2 3" />

          {/* Engraved azimuth degree ticks */}
          {TICK_ANGLES.map((deg) => {
            const isCardinal = deg % 90 === 0;
            const isMajor = deg % 45 === 0;
            return (
              <line
                key={deg}
                x1="32"
                y1={isCardinal ? '5.5' : isMajor ? '6.5' : '7.5'}
                x2="32"
                y2={isCardinal ? '10.5' : isMajor ? '9.5' : '8.8'}
                stroke={deg === 0 ? '#D4AE60' : isCardinal ? '#C4C9C1' : '#587166'}
                strokeWidth={isCardinal ? '1.25' : '0.8'}
                transform={`rotate(${deg} 32 32)`}
              />
            );
          })}

          {/* Subtle cardinal N marker */}
          <text
            x="32"
            y="16.5"
            textAnchor="middle"
            fill="#D4AE60"
            fontSize="6"
            fontWeight="700"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            letterSpacing="0.06em"
          >
            N
          </text>

          {/* Split-tone weighted expedition needle */}
          <g
            style={{
              transformOrigin: '32px 32px',
              transform: `rotate(${bearingDeg}deg)`,
              transition: transitionStyle,
              opacity: isShielded ? 0.22 : 1
            }}
          >
            {/* North pointer (brass/gold) */}
            <polygon points="32,14 35.2,32 28.8,32" fill="#D4AE60" />
            {/* South counterweight (matte bone) */}
            <polygon points="32,50 34.4,32 29.6,32" fill="#6F867B" opacity="0.8" />
            {/* Hairline center spine */}
            <line x1="32" y1="15.5" x2="32" y2="48.5" stroke="#0F1F1A" strokeWidth="0.6" />
          </g>

          {/* Center pivot cap */}
          <circle cx="32" cy="32" r="3" fill="#0F1F1A" stroke="#D4AE60" strokeWidth="1.2" />
          <circle cx="32" cy="32" r="1.1" fill={isSuccess ? '#34D399' : '#F4F1EA'} />
        </svg>

        {/* Privacy shutter overlay when password field is active */}
        <div
          aria-hidden="true"
          style={{
            backgroundColor: 'rgba(15, 31, 26, 0.92)',
            transition: animateMotion ? 'opacity 220ms ease-out, transform 240ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
            opacity: isShielded ? 1 : 0,
            transform: isShielded ? 'scale(1)' : 'scale(0.86)'
          }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full"
        >
          <Lock size={16} strokeWidth={2} className="text-emerald-300" />
        </div>
      </div>

      {/* Editorial Field Telemetry Readout */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-forest-900">
              Trail Tracker
            </span>
            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-[0.04em] ${badgeTone}`}>
              {state.badge}
            </span>
          </div>
          <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[#5D6B64] tabular-nums">
            {readoutText}
          </span>
        </div>
        <p className="mt-0.5 text-[12px] leading-snug text-[#42504A]">
          {state.caption}
        </p>
      </div>
    </div>
  );
}

import { useMemo } from 'react';
import { useReducedMotion } from 'framer-motion';
import { MASCOT_WELCOME_MESSAGE, resolveMascotState } from './mascotState.js';

export { MASCOT_WELCOME_MESSAGE, resolveMascotState };

export default function LoginMascot({
  mode = 'signin',
  focusedField = 'none',
  busy = null,
  done = false,
  emailLength = 0
}) {
  const prefersReduced = useReducedMotion();

  const state = useMemo(
    () => resolveMascotState({ mode, focusedField, busy, done, emailLength }),
    [mode, focusedField, busy, done, emailLength]
  );

  const badgeStyles =
    state.pose === 'password'
      ? 'bg-emerald-900/10 text-emerald-900 border-emerald-700/20'
      : state.pose === 'submitting' || state.pose === 'email'
        ? 'bg-amber-500/15 text-amber-950 border-amber-500/30'
        : 'bg-mountain-500/12 text-forest-900 border-mountain-500/25';

  const lensShift = state.magnifyingActive ? 'translate(2px, -3px) rotate(-8deg)' : 'translate(0px, 0px) rotate(0deg)';

  return (
    <div
      data-testid="login-mascot"
      data-mascot-pose={state.pose}
      data-eyes-closed={state.eyesClosed ? 'true' : 'false'}
      className="flex items-center gap-3.5 rounded-2xl border border-mountain-500/20 bg-gradient-to-r from-surface-green/70 via-white to-mist-50 px-3.5 py-2.5 shadow-sm transition-colors duration-200"
    >
      <div className="relative h-14 w-14 shrink-0 flex items-center justify-center rounded-xl bg-forest-950/95 border border-white/15 overflow-hidden shadow-inner">
        <svg
          viewBox="0 0 80 80"
          className="h-14 w-14 select-none"
          role="img"
          aria-label={`Explorer tracker illustration in ${state.pose} state`}
        >
          {/* Night mountain backdrop silhouette */}
          <defs>
            <linearGradient id="at-mascot-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#12281F" />
              <stop offset="100%" stopColor="#1E3F31" />
            </linearGradient>
            <linearGradient id="at-coat" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#2F6649" />
              <stop offset="100%" stopColor="#1E4631" />
            </linearGradient>
          </defs>
          <rect width="80" height="80" fill="url(#at-mascot-bg)" />
          <path d="M0 64 L18 46 L34 60 L54 42 L80 65 L80 80 L0 80 Z" fill="#132A20" opacity="0.7" />

          {/* Explorer jacket / shoulders */}
          <path d="M16 80 C16 61 25 56 38 56 C51 56 60 61 60 80 Z" fill="url(#at-coat)" />
          <path d="M31 56 L38 66 L45 56" fill="none" stroke="#E5C890" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

          {/* Explorer neck & face */}
          <rect x="33" y="47" width="10" height="10" rx="4" fill="#F0C7A5" />
          <circle cx="38" cy="36" r="14.5" fill="#F6D5B8" />
          {/* Rosy outdoor cheeks */}
          <ellipse cx="29" cy="39.5" rx="2.4" ry="1.3" fill="#E3977D" opacity="0.55" />
          <ellipse cx="47" cy="39.5" rx="2.4" ry="1.3" fill="#E3977D" opacity="0.55" />

          {/* Wide-brim ranger / trekker hat */}
          <path d="M22 25 C22 14 54 14 54 25 Z" fill="#3B5B46" />
          <rect x="24" y="21" width="28" height="3.2" rx="1.5" fill="#D4A44A" />
          <ellipse cx="38" cy="24.5" rx="20" ry="3.6" fill="#2A4635" />

          {/* Facial eyes: close gently when password field is active */}
          {state.eyesClosed ? (
            <g stroke="#24352B" strokeWidth="2.1" strokeLinecap="round" fill="none">
              <path d="M29.5 34.5 Q32.5 37.2 35.5 34.5" />
              <path d="M40.5 34.5 Q43.5 37.2 46.5 34.5" />
            </g>
          ) : (
            <g>
              <circle cx="32.5" cy="34.5" r="2.7" fill="#FFFFFF" />
              <circle cx="43.5" cy="34.5" r="2.7" fill="#FFFFFF" />
              <g
                style={{
                  transform: `translate(${state.gazeX * 0.45}px, ${state.gazeY * 0.45}px)`,
                  transition: prefersReduced ? 'none' : 'transform 160ms ease-out'
                }}
              >
                <circle cx="32.5" cy="34.5" r="1.55" fill="#162920" />
                <circle cx="43.5" cy="34.5" r="1.55" fill="#162920" />
                <circle cx="33.1" cy="33.9" r="0.5" fill="#FFFFFF" />
                <circle cx="44.1" cy="33.9" r="0.5" fill="#FFFFFF" />
              </g>
            </g>
          )}

          {/* Expressive mouth per state */}
          {state.pose === 'signup' || state.pose === 'success' ? (
            <path d="M33.5 42.5 Q38 46.8 42.5 42.5" fill="none" stroke="#8F4C36" strokeWidth="1.9" strokeLinecap="round" />
          ) : state.pose === 'password' ? (
            <path d="M35 43.2 Q38 44.2 41 43.2" fill="none" stroke="#8F4C36" strokeWidth="1.7" strokeLinecap="round" />
          ) : (
            <path d="M34.5 42.8 Q38 45.2 41.5 42.8" fill="none" stroke="#8F4C36" strokeWidth="1.7" strokeLinecap="round" />
          )}

          {/* Explorer tracking stick / hand-raised magnifying lens */}
          <g
            style={{
              transform: prefersReduced ? 'none' : lensShift,
              transition: prefersReduced ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
            }}
          >
            {/* Slim tracking staff */}
            <line x1="63" y1="34" x2="66" y2="79" stroke="#C48F3E" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="63" cy="33" r="2.2" fill="#F0C76E" />
            {/* Magnifying lens when tracking email or submitting */}
            <circle
              cx="57.5"
              cy="47.5"
              r="7.2"
              fill={state.magnifyingActive ? 'rgba(130, 214, 179, 0.28)' : 'rgba(255,255,255,0.14)'}
              stroke="#E9C46A"
              strokeWidth="2.1"
            />
            <line x1="62.6" y1="52.6" x2="67" y2="57.5" stroke="#B67B2E" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        </svg>

        {state.pose === 'submitting' && !prefersReduced && (
          <span
            aria-hidden
            className="absolute inset-0 rounded-xl ring-2 ring-amber-400/60 animate-pulse pointer-events-none"
          />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-forest-900">
            Trail Tracker
          </span>
          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeStyles}`}>
            {state.badge}
          </span>
        </div>
        <p className="mt-0.5 text-[12px] leading-snug text-charcoal/85">
          {state.caption}
        </p>
      </div>
    </div>
  );
}

/**
 * Stage 2 — Reusable Motion & Botanical Nature Primitives.
 *
 * Designed for restraint and GPU-only compositing (transform + opacity):
 * - Scroll reveals & staggered cards via Framer Motion
 * - Layered mountain parallax via useScroll + useTransform
 * - Ambient drifting clouds, sunrise light glow, swaying botanical fronds,
 *   and subtle drifting leaves using CSS keyframes that honor prefers-reduced-motion.
 */
import { useRef } from 'react';
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';

export const EASE_EDITORIAL = [0.2, 0.8, 0.2, 1];
export const VIEWPORT_ONCE = { once: true, margin: '-50px' };

export const staggerContainer = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.06, delayChildren: 0.04 }
  }
};

export const staggerItem = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: EASE_EDITORIAL }
  }
};

/**
 * Scroll-linked vertical parallax band wrapper (no JS RAF loop; skips motion if reduced-motion).
 */
export function MountainParallax({ children, distance = 28, className = '' }) {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [-distance, distance]);

  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`}>
      <motion.div style={{ y }} className="will-change-transform">
        {children}
      </motion.div>
    </div>
  );
}

/**
 * Soft drifting mountain clouds & atmospheric mist layer.
 */
export function CloudMistLayer({ className = '', tone = 'dark' }) {
  const reduce = useReducedMotion();
  if (reduce) return null;

  const mistFill = tone === 'dark' ? 'rgba(247, 250, 248, 0.16)' : 'rgba(218, 232, 224, 0.55)';
  const mistSoft = tone === 'dark' ? 'rgba(241, 226, 198, 0.10)' : 'rgba(232, 240, 235, 0.45)';

  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden="true">
      <div
        className="animate-cloud-drift absolute -left-[12%] top-[8%] h-[58%] w-[124%]"
        style={{
          background: `radial-gradient(ellipse 46% 36% at 24% 38%, ${mistFill}, transparent 72%), radial-gradient(ellipse 42% 32% at 72% 28%, ${mistSoft}, transparent 74%)`
        }}
      />
      <div
        className="animate-cloud-drift-reverse absolute -left-[10%] bottom-[4%] h-[44%] w-[120%]"
        style={{
          background: `radial-gradient(ellipse 52% 40% at 54% 66%, ${mistFill}, transparent 74%)`
        }}
      />
      <div
        className="animate-mist-breath absolute inset-x-0 bottom-0 h-[38%]"
        style={{
          background: `linear-gradient(to top, ${mistSoft}, transparent 85%)`
        }}
      />
    </div>
  );
}

/**
 * Natural morning light bloom for sunrise mountain panels.
 */
export function SunriseAtmosphere({ className = '' }) {
  const reduce = useReducedMotion();
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 ${reduce ? '' : 'animate-mist-breath'} ${className}`}
      style={{
        background:
          'radial-gradient(ellipse 55% 42% at 78% 22%, rgba(251, 211, 141, 0.20), rgba(251, 191, 36, 0.05) 48%, transparent 74%)'
      }}
    />
  );
}

/**
 * Restrained botanical leaf/branch corner silhouette with gentle wind sway.
 */
export function FoliageSway({ side = 'left', tone = 'light', className = '' }) {
  const colorClass = tone === 'dark' ? 'text-sand-100' : 'text-mountain-600';
  const opacity = tone === 'dark' ? 0.14 : 0.1;
  const animClass = side === 'right' ? 'animate-foliage-sway-right' : 'animate-foliage-sway';

  return (
    <div
      aria-hidden="true"
      style={{ opacity }}
      className={`pointer-events-none absolute bottom-0 ${side === 'right' ? 'right-0' : 'left-0'} select-none ${className}`}
    >
      <svg
        viewBox="0 0 180 180"
        fill="none"
        className={`h-28 w-28 sm:h-36 sm:w-36 lg:h-44 lg:w-44 ${colorClass} ${animClass} ${side === 'right' ? '-scale-x-100' : ''}`}
      >
        <path
          d="M12 174 C36 130, 74 96, 134 52"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M42 138 C28 122, 26 102, 42 86 C56 100, 56 122, 42 138 Z"
          fill="currentColor"
        />
        <path
          d="M66 112 C56 92, 62 72, 82 62 C92 78, 84 98, 66 112 Z"
          fill="currentColor"
        />
        <path
          d="M92 86 C88 64, 102 46, 124 44 C126 64, 112 80, 92 86 Z"
          fill="currentColor"
        />
        <path
          d="M52 142 C72 132, 92 138, 106 154 C88 164, 68 158, 52 142 Z"
          fill="currentColor"
        />
        <path
          d="M84 112 C104 102, 126 108, 138 126 C118 134, 98 128, 84 112 Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}

const LEAF_PRESETS = [
  { top: '12%', left: '8%', delay: '0s', duration: '15s' },
  { top: '26%', left: '68%', delay: '4.5s', duration: '18s' },
  { top: '42%', left: '34%', delay: '9s', duration: '16s' }
];

/**
 * Minimalist drifting leaves (at most 3 subtle botanical shapes) for selected landscape bands.
 */
export function DriftingLeaves({ tone = 'light', className = '' }) {
  const reduce = useReducedMotion();
  if (reduce) return null;

  const fill = tone === 'dark' ? 'text-sand-100/30' : 'text-mountain-600/20';

  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden hidden sm:block ${className}`}>
      {LEAF_PRESETS.map((p, idx) => (
        <svg
          key={idx}
          viewBox="0 0 24 24"
          className={`animate-leaf-drift absolute h-4 w-4 ${fill}`}
          style={{ top: p.top, left: p.left, animationDelay: p.delay, animationDuration: p.duration }}
          fill="currentColor"
        >
          <path d="M19.5 4.5C13 4.5 7.5 8 5.2 14.2c-.5 1.4-.2 2.9.8 3.9 1 .9 2.5 1.2 3.9.7C16 16.5 19.5 11 19.5 4.5ZM8.3 15.8c1.6-3.1 4.1-5.6 7.2-7.2-1.8 3.1-4.1 5.4-7.2 7.2Z" />
        </svg>
      ))}
    </div>
  );
}

/**
 * Subtle layered Western Ghats ridgeline transition band between contrasting sections.
 */
export function RidgeHorizon({ topTone = 'mist', bottomTone = 'white' }) {
  const fillMap = {
    mist: '#F3F6F4',
    white: '#FFFFFF',
    green: '#EAF1EC',
    sand: '#F5EFE4',
    forest: '#14251E'
  };
  const top = fillMap[topTone] || '#F3F6F4';
  const bottom = fillMap[bottomTone] || '#FFFFFF';

  return (
    <div aria-hidden="true" className="relative h-8 sm:h-11 w-full overflow-hidden -mb-px" style={{ backgroundColor: top }}>
      <svg viewBox="0 0 1440 56" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <path
          d="M0 34 Q 240 8 480 28 T 980 22 T 1440 30 L 1440 56 L 0 56 Z"
          fill={bottom}
          opacity="0.45"
        />
        <path
          d="M0 42 Q 320 18 680 38 T 1180 28 T 1440 40 L 1440 56 L 0 56 Z"
          fill={bottom}
        />
      </svg>
    </div>
  );
}

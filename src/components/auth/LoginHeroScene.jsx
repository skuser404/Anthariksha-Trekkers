import { motion, useReducedMotion } from 'framer-motion';
import BrandLogo from '../../modules/design_team/header/BrandLogo.jsx';

const EASE_SETTLE = [0.22, 1, 0.36, 1];

const COPY_BY_MODE = {
  signin: {
    eyebrow: 'Western Ghats Expeditions · 13.12° N, 75.25° E',
    headline: 'Return to the ridge',
    sub: 'Access your bookings, GST invoices, verified certificates, and saved trails.'
  },
  signup: {
    eyebrow: 'Join Anthariksha Trekkers · Western Ghats',
    headline: 'Begin your next ascent',
    sub: 'One account for bookings, departure updates, certificates, and trail wishlists.'
  },
  forgot: {
    eyebrow: 'Account Recovery · Secure Access',
    headline: 'Reset your trail pass',
    sub: 'We will send a single-use recovery link if the address is registered.'
  },
  recovery: {
    eyebrow: 'Credential Update · Protected',
    headline: 'Set a new password',
    sub: 'Choose a strong password to restore full access to your account.'
  }
};

/**
 * Panoramic upper arrival scene for /login and /register.
 * Uses authentic Western Ghats sunrise photography with a refined, one-shot
 * entrance sequence (lens settle, dawn mist parting once, and hairline horizon
 * rule drawing toward the authentication panel). Zero distracting loops while
 * the visitor types credentials; fully honours prefers-reduced-motion.
 */
export default function LoginHeroScene({ mode = 'signin', recoveryMode = false }) {
  const prefersReduced = useReducedMotion();
  const key = recoveryMode ? 'recovery' : COPY_BY_MODE[mode] ? mode : 'signin';
  const copy = COPY_BY_MODE[key];

  return (
    <div
      data-testid="login-hero-scene"
      className="relative isolate w-full overflow-hidden bg-[#0B1914] text-white h-[168px] sm:h-[196px] lg:h-[212px]"
    >
      {/* Authentic Western Ghats sunrise ridge photograph — gentle one-shot lens settle */}
      <motion.img
        src="/images/web/hero-sunrise-1600.webp"
        alt="Sunrise over layered Western Ghats mountain ridges"
        width="1600"
        height="900"
        decoding="async"
        loading="eager"
        initial={prefersReduced ? false : { scale: 1.07, opacity: 0.9 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={prefersReduced ? { duration: 0 } : { duration: 1.15, ease: EASE_SETTLE }}
        className="absolute inset-0 z-0 h-full w-full object-cover object-[50%_58%]"
      />

      {/* Subtle dawn horizon glow — warms the ridge edge once on arrival */}
      <motion.div
        aria-hidden="true"
        initial={prefersReduced ? false : { opacity: 0.55, scale: 0.94 }}
        animate={{ opacity: 0.24, scale: 1 }}
        transition={prefersReduced ? { duration: 0 } : { duration: 1.1, ease: EASE_SETTLE }}
        className="pointer-events-none absolute z-0 inset-x-0 bottom-[-45%] h-[120%] bg-[radial-gradient(60%_55%_at_50%_75%,rgba(229,179,98,0.44),transparent_72%)]"
      />

      {/* Delicate single-pass valley mist veil that parts softly and stays still */}
      <motion.div
        aria-hidden="true"
        initial={prefersReduced ? false : { x: '-5%', opacity: 0.34 }}
        animate={{ x: '2%', opacity: 0.12 }}
        transition={prefersReduced ? { duration: 0 } : { duration: 1.35, ease: EASE_SETTLE }}
        className="pointer-events-none absolute z-0 inset-x-[-10%] bottom-[12%] h-[42%] bg-[linear-gradient(90deg,transparent_0%,rgba(244,241,234,0.28)_35%,rgba(244,241,234,0.12)_65%,transparent_100%)] blur-[14px]"
      />

      {/* High-contrast editorial forest-night scrim guaranteeing AAA logo & text legibility */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1]"
        style={{
          background: 'linear-gradient(180deg, rgba(7,19,14,0.88) 0%, rgba(9,24,18,0.44) 48%, rgba(7,19,14,0.92) 100%)'
        }}
      />

      {/* Content locked cleanly inside the panoramic frame */}
      <div className="relative z-10 flex h-full flex-col justify-between px-4 py-4 sm:px-8 sm:py-5 lg:px-10 lg:py-6">
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReduced ? { duration: 0 } : { duration: 0.55, delay: 0.12, ease: EASE_SETTLE }}
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <BrandLogo tone="light" size="sm" />
          <span className="hidden sm:inline-flex items-center font-mono text-[10.5px] font-medium uppercase tracking-[0.16em] text-[#E6DEC8]/90">
            Born to Trek, Built to Explore
          </span>
        </motion.div>

        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReduced ? { duration: 0 } : { duration: 0.65, delay: 0.2, ease: EASE_SETTLE }}
          className="max-w-xl"
        >
          <p className="font-mono text-[10px] sm:text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#DFC07D]">
            {copy.eyebrow}
          </p>
          <h2 className="serif mt-1 text-[23px] sm:text-[30px] lg:text-[34px] font-medium leading-[1.08] tracking-[-0.02em] text-white">
            {copy.headline}
          </h2>
          <p className="mt-1 hidden sm:block text-[13.5px] leading-snug text-white/85">
            {copy.sub}
          </p>
        </motion.div>
      </div>

      {/* Guiding brass hairline rule + subtle focus pointer directing attention to the form */}
      <motion.div
        aria-hidden="true"
        initial={prefersReduced ? false : { scaleX: 0, opacity: 0 }}
        animate={{ scaleX: 1, opacity: 1 }}
        transition={prefersReduced ? { duration: 0 } : { duration: 0.72, delay: 0.34, ease: EASE_SETTLE }}
        className="absolute inset-x-0 bottom-0 z-20 h-[2px] origin-center bg-gradient-to-r from-transparent via-[#D4AE60]/85 to-transparent"
      />
    </div>
  );
}

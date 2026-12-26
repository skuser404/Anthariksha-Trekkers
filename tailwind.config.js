/** @type {import('tailwindcss').Config} */
/*
 * Anthariksha Trekkers — design tokens ("Premium Light + Forest Green").
 * Documented in docs/reviews/ANTHARIKSHA_GLOBAL_REDESIGN_REPORT.md §3.
 *
 * Contrast (WCAG AA) — measured, see report:
 *   forest-900 on white 16.0 · mountain-600 on white 7.8 · muted on white 5.0 / mist 4.7
 *   muted-strong on sand / surface-green ≥ 5.3 (use it there; plain muted fails at 4.1–4.3)
 *   sky-700 is the only sky shade allowed for text (5.7). sky-500 = icons, rings, dots.
 *   warning-700 for warning text (5.9). line-field (#87938A) = 3.2 : 1 input borders.
 *
 * Legacy tokens (base, cream, ink, moss, mist.DEFAULT, ember, muted.DEFAULT) are kept
 * because the admin panel and archived components still use them.
 */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // ── Legacy (admin + archived components) ────────────────────────────
        base: '#0E120F',
        cream: '#F4EFE6',
        moss: '#6B7A5A',
        ink: '#14191A',
        ember: { DEFAULT: '#D2772E', 600: '#A9561A', 50: '#FBF1E8' },

        // ── Brand palette — Theme Studio design tokens (src/lib/themeCore.js → themeCssVariables).
        // Fallbacks equal the Forest Standard values. Shades written as rgb(var(--anth-c-*) / <alpha-value>)
        // keep opacity modifiers (bg-forest-950/45) working; the four base vars stay plain var() so the
        // default site renders exactly as before.
        forest: { 950: 'rgb(var(--anth-c-forest-950, 12 24 19) / <alpha-value>)', 900: 'var(--anth-forest-900, #14251E)', 800: 'rgb(var(--anth-c-forest-800, 28 51 41) / <alpha-value>)', 700: 'rgb(var(--anth-c-forest-700, 38 69 54) / <alpha-value>)' },
        charcoal: '#18201D',
        mountain: { 700: 'rgb(var(--anth-c-mountain-700, 40 74 55) / <alpha-value>)', 600: 'var(--anth-mountain-600, #315B43)', 500: 'rgb(var(--anth-c-mountain-500, 61 110 82) / <alpha-value>)', 100: 'rgb(var(--anth-c-mountain-100, 226 235 228) / <alpha-value>)', 50: 'rgb(var(--anth-c-mountain-50, 234 240 233) / <alpha-value>)' },
        sky: { 700: '#1A6F8E', 500: '#279CC5', 100: '#E1F1F7', 50: '#F0F8FB' },
        sand: { 50: 'rgb(var(--anth-c-sand-50, 250 246 238) / <alpha-value>)', 100: 'var(--anth-sand-100, #F1E9D8)', 200: 'rgb(var(--anth-c-sand-200, 230 218 193) / <alpha-value>)' },
        mist: { DEFAULT: '#E7E4DD', 50: 'var(--anth-mist-50, #F7F8F5)' },
        surface: { green: 'rgb(var(--anth-c-surface-green, 234 240 233) / <alpha-value>)', stone: '#E7E9E3' },
        line: { DEFAULT: '#DCE3DC', field: '#87938A' },
        muted: { DEFAULT: '#66736A', strong: '#56625A' },
        slate: { 500: '#5B6660', 300: '#A9B2AC', 200: '#D9DED9' },

        // ── Status ─────────────────────────────────────────────────────────
        success: { DEFAULT: '#287A50', 50: '#E8F3EC' },
        warning: { DEFAULT: '#B7791F', 700: '#8A5A12', 50: '#FBF3E4' },
        error: { DEFAULT: '#B84040', 50: '#FBECEC' }
      },
      fontFamily: {
        sans: ['Manrope', 'system-ui', 'sans-serif'],
        serif: ['Fraunces', 'Georgia', 'serif']
      },
      // Type scale — pair a size with a responsive step, e.g. `text-h2 lg:text-h1`.
      fontSize: {
        display: ['3.75rem', { lineHeight: '1.02', letterSpacing: '-0.03em' }],
        h1: ['2.875rem', { lineHeight: '1.06', letterSpacing: '-0.025em' }],
        h2: ['2.25rem', { lineHeight: '1.1', letterSpacing: '-0.02em' }],
        h3: ['1.5rem', { lineHeight: '1.2', letterSpacing: '-0.01em' }],
        title: ['1.0625rem', { lineHeight: '1.35' }],
        body: ['1rem', { lineHeight: '1.65' }],
        small: ['0.875rem', { lineHeight: '1.55' }],
        micro: ['0.75rem', { lineHeight: '1.4' }],
        eyebrow: ['0.75rem', { lineHeight: '1.2', letterSpacing: '0.18em' }]
      },
      letterSpacing: {
        eyebrow: '0.18em',
        tightest: '-0.04em'
      },
      borderRadius: {
        field: '0.75rem',
        card: '1.25rem',
        panel: '1.75rem'
      },
      boxShadow: {
        card: '0 1px 2px rgba(20, 37, 30, 0.05), 0 6px 20px -12px rgba(20, 37, 30, 0.18)',
        lift: '0 18px 40px -18px rgba(20, 37, 30, 0.28)',
        panel: '0 24px 60px -28px rgba(20, 37, 30, 0.30), 0 1px 3px rgba(20, 37, 30, 0.06)',
        modal: '0 30px 80px -20px rgba(12, 24, 19, 0.45)'
      },
      maxWidth: {
        container: '1320px',
        form: '880px',
        prose: '68ch'
      },
      spacing: {
        section: '5.5rem',
        'section-sm': '3.5rem',
        // Page offset under the fixed header: live measured header height (base row + festive bar + strip) + announcement banner height.
        header: 'calc(var(--anth-header-h, calc(4.5rem + var(--anth-header-extra, 0px))) + var(--ann-h, 0px))',
        'header-gap': 'calc(var(--anth-header-h, calc(4.5rem + var(--anth-header-extra, 0px))) + var(--ann-h, 0px) + 1.5rem)',
        'header-nav': 'calc(var(--anth-header-h, calc(4.5rem + var(--anth-header-extra, 0px))) + var(--ann-h, 0px) + 4.5rem)',
        // The header's own navigation row (always 4.5rem).
        'header-row': '4.5rem'
      },
      transitionDuration: {
        fast: '150ms',
        base: '250ms',
        slow: '400ms'
      },
      keyframes: {
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' }
        },
        grain: {
          '0%, 100%': { transform: 'translate(0,0)' },
          '10%': { transform: 'translate(-5%,-10%)' },
          '20%': { transform: 'translate(-15%,5%)' },
          '30%': { transform: 'translate(7%,-25%)' },
          '40%': { transform: 'translate(-5%,25%)' },
          '50%': { transform: 'translate(-15%,10%)' },
          '60%': { transform: 'translate(15%,0%)' },
          '70%': { transform: 'translate(0%,15%)' },
          '80%': { transform: 'translate(3%,35%)' },
          '90%': { transform: 'translate(-10%,10%)' }
        }
      },
      animation: {
        marquee: 'marquee 40s linear infinite',
        grain: 'grain 8s steps(10) infinite'
      }
    }
  },
  plugins: []
};

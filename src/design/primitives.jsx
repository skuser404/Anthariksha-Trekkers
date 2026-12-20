/**
 * Anthariksha design primitives — "Premium Light + Forest Green".
 * Token reference: tailwind.config.js · component classes: src/index.css (@layer components).
 *
 * Exports keep their Sector 01 names and props so existing pages (Sector 01
 * and Sector 02) adopt the new look without call-site changes.
 */
import { localVariants, HERO_SIZES } from '../lib/media.js';
import { useRef, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight, Loader2, AlertTriangle, RefreshCw } from 'lucide-react';

/** Standard page container (max 1320px, 16/24/32px gutters). Alias: PageContainer. */
export function Container({ className = '', children, ...rest }) {
  return (
    <div className={`mx-auto w-full max-w-container px-4 sm:px-6 lg:px-8 ${className}`} {...rest}>
      {children}
    </div>
  );
}
export const PageContainer = Container;

const reveal = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }
};

export function Reveal({ as = 'div', delay = 0, className = '', children }) {
  const M = motion[as] || motion.div;
  return (
    <M {...reveal} transition={{ ...reveal.transition, delay }} className={className}>
      {children}
    </M>
  );
}

/**
 * Section heading with optional "view all" action.
 * tone: 'light' (white / mist) · 'tinted' (sand / soft-green bands — stronger muted text for AA) · 'dark' (forest bands)
 */
export function SectionHeader({ eyebrow, title, intro, action, tone = 'light', id, align = 'left' }) {
  const dark = tone === 'dark';
  const introTone = dark ? 'text-white/80' : tone === 'tinted' ? 'text-muted-strong' : 'text-muted';
  return (
    <Reveal className={`flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8 lg:mb-10 ${align === 'center' ? 'md:flex-col md:items-center text-center' : ''}`}>
      <div className={align === 'center' ? 'max-w-2xl mx-auto' : 'max-w-2xl'}>
        {eyebrow && <div className={`text-eyebrow font-bold uppercase ${dark ? 'text-sand-100' : 'text-mountain-600'}`}>{eyebrow}</div>}
        <h2 id={id} className={`serif mt-2.5 text-[30px] sm:text-h2 lg:text-[2.5rem] lg:leading-[1.08] font-medium ${dark ? 'text-white' : 'text-forest-900'}`}>
          {title}
        </h2>
        {intro && <p className={`mt-3 text-body ${introTone}`}>{intro}</p>}
      </div>
      {action && (
        <Link to={action.to} className={`group btn self-start md:self-auto ${dark ? 'btn-outline-on-dark' : 'btn-secondary'}`}>
          {action.label} <ArrowRight size={15} className="transition-transform duration-base group-hover:translate-x-0.5" aria-hidden />
        </Link>
      )}
    </Reveal>
  );
}
export const SectionHeading = SectionHeader;

/**
 * Horizontal scroller on mobile, grid from `sm` — or smooth interactive carousel
 * across all breakpoints when `carousel` is true.
 */
export function CardRail({ children, cols = 'lg:grid-cols-4', label, carousel = false }) {
  const scroller = useRef(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(carousel);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const sync = () => {
      setCanPrev(el.scrollLeft > 12);
      setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 12);
    };
    sync();
    el.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    return () => {
      el.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, [children]);

  function step(dir) {
    const el = scroller.current;
    if (!el) return;
    const dx = Math.max(280, Math.round(el.clientWidth * 0.78)) * dir;
    el.scrollBy({ left: dx, behavior: 'smooth' });
  }

  return (
    <div className="relative group/rail">
      <div
        ref={scroller}
        role="list"
        aria-label={label}
        className={
          carousel
            ? '-mx-4 px-4 sm:mx-0 sm:px-0 flex gap-4 lg:gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth scrollbar-none pb-2'
            : `-mx-4 px-4 sm:mx-0 sm:px-0 flex sm:grid gap-4 lg:gap-5 overflow-x-auto sm:overflow-visible snap-x snap-mandatory scroll-smooth scrollbar-none sm:grid-cols-2 ${cols} pb-1`
        }
      >
        {children}
      </div>

      {(canPrev || canNext) && (
        <div className={`${carousel ? 'flex' : 'flex sm:hidden'} mt-4 items-center justify-end gap-2`}>
          <button
            type="button"
            onClick={() => step(-1)}
            disabled={!canPrev}
            aria-label={`Previous ${label || 'items'}`}
            className="h-9 w-9 grid place-items-center rounded-full border border-line-field bg-white text-forest-900 shadow-card transition-colors hover:bg-surface-green disabled:opacity-40 disabled:pointer-events-none outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
          >
            <ChevronLeft size={17} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            disabled={!canNext}
            aria-label={`Next ${label || 'items'}`}
            className="h-9 w-9 grid place-items-center rounded-full border border-line-field bg-white text-forest-900 shadow-card transition-colors hover:bg-surface-green disabled:opacity-40 disabled:pointer-events-none outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
          >
            <ChevronRight size={17} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

export function RailItem({ children, className = '', carousel = false }) {
  return (
    <div
      role="listitem"
      className={
        carousel
          ? `snap-start shrink-0 w-[82vw] max-w-[330px] sm:w-[300px] lg:w-[295px] ${className}`
          : `snap-start shrink-0 w-[82vw] max-w-[340px] sm:w-auto sm:max-w-none ${className}`
      }
    >
      {children}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, actions, compact }) {
  return (
    <div className={`rounded-card border border-dashed border-line-field/60 bg-white text-center ${compact ? 'p-6' : 'p-8 sm:p-12'}`}>
      {Icon && (
        <div className="mx-auto mb-4 h-12 w-12 grid place-items-center rounded-full bg-surface-green text-mountain-600">
          <Icon size={22} aria-hidden />
        </div>
      )}
      <h3 className="serif text-[22px] font-medium text-forest-900">{title}</h3>
      {children && <div className="mt-2 mx-auto max-w-lg text-small text-muted">{children}</div>}
      {actions && <div className="mt-6 flex flex-wrap justify-center gap-2.5">{actions}</div>}
    </div>
  );
}

const VARIANT = {
  primary: 'btn-primary',
  dark: 'btn-primary', // Sector 01 alias
  secondary: 'btn-secondary',
  outline: 'btn-secondary', // Sector 01 alias
  soft: 'btn-soft',
  ghost: 'btn-ghost',
  light: 'btn-on-dark',
  ghostDark: 'btn-outline-on-dark'
};

/** Link styled as a button. Variants: primary · secondary · soft · ghost · light · ghostDark. */
export function ButtonLink({ to, href, variant = 'primary', size, children, className = '', ...rest }) {
  const cls = `btn ${VARIANT[variant] || VARIANT.primary} ${size === 'lg' ? 'btn-lg' : size === 'sm' ? 'btn-sm' : ''} ${className}`;
  if (href) return <a href={href} className={cls} {...rest}>{children}</a>;
  return <Link to={to} className={cls} {...rest}>{children}</Link>;
}

/** <button> with the same variants. Pass `loading` for a busy state. */
export function Button({ variant = 'primary', size, loading = false, children, className = '', type = 'button', disabled, ...rest }) {
  const cls = `btn ${VARIANT[variant] || VARIANT.primary} ${size === 'lg' ? 'btn-lg' : size === 'sm' ? 'btn-sm' : ''} ${className}`;
  return (
    <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <Loader2 size={16} className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
export const PrimaryButton = (p) => <Button variant="primary" {...p} />;
export const SecondaryButton = (p) => <Button variant="secondary" {...p} />;

/** Round icon-only button. `label` is required (becomes aria-label). */
export function IconButton({ label, children, className = '', tone = 'light', ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      className={`h-10 w-10 shrink-0 grid place-items-center rounded-full outline-none transition-colors duration-base focus-visible:ring-4 focus-visible:ring-sky-500/35 ${
        tone === 'dark' ? 'bg-white/15 text-white hover:bg-white/25' : 'bg-white text-forest-900 border border-line hover:bg-surface-green'
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

const BADGE = {
  neutral: 'bg-surface-stone text-charcoal',
  green: 'bg-surface-green text-mountain-700',
  forest: 'bg-forest-900 text-white',
  sky: 'bg-sky-100 text-sky-700',
  sand: 'bg-sand-100 text-[#6B4E12]',
  success: 'bg-success-50 text-success',
  warning: 'bg-warning-50 text-warning-700',
  error: 'bg-error-50 text-error',
  glass: 'bg-white/95 text-forest-900'
};
export function Badge({ tone = 'neutral', icon: Icon, children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-bold tracking-[0.02em] ${BADGE[tone] || BADGE.neutral} ${className}`}>
      {Icon && <Icon size={12} aria-hidden />}
      {children}
    </span>
  );
}

/** White surface card (border + soft shadow). */
export function SurfaceCard({ as: Tag = 'div', className = '', children, ...rest }) {
  return <Tag className={`surface-card ${className}`} {...rest}>{children}</Tag>;
}

/** items: [{ label, to? }] — last item is the current page. */
export function Breadcrumb({ items = [], className = '' }) {
  if (!items.length) return null;
  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex flex-wrap items-center gap-1 text-[13px] text-muted">
        {items.map((it, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${it.label}-${i}`} className="inline-flex items-center gap-1">
              {i > 0 && <ChevronRight size={13} className="text-line-field" aria-hidden />}
              {last || (!it.to && !it.onClick) ? (
                <span aria-current={last ? 'page' : undefined} className={last ? 'font-semibold text-forest-900' : ''}>{it.label}</span>
              ) : it.onClick ? (
                <button type="button" onClick={it.onClick} className="font-medium hover:text-forest-900 underline-offset-4 hover:underline">{it.label}</button>
              ) : (
                <Link to={it.to} className="font-medium hover:text-forest-900 underline-offset-4 hover:underline">{it.label}</Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-field bg-surface-stone ${className}`} aria-hidden />;
}

export function CardSkeleton() {
  return (
    <div className="rounded-card bg-white border border-line overflow-hidden" aria-hidden>
      <Skeleton className="aspect-[4/3] rounded-none" />
      <div className="p-4 space-y-2.5">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-9 w-full mt-4" />
      </div>
    </div>
  );
}

export function LoadingState({ label = 'Loading…', className = '' }) {
  return (
    <div role="status" className={`flex items-center justify-center gap-2 py-12 text-small text-muted ${className}`}>
      <Loader2 size={18} className="animate-spin text-mountain-600" aria-hidden /> {label}
    </div>
  );
}

export function ErrorState({ title = 'Something went wrong', children, onRetry }) {
  return (
    <div role="alert" className="rounded-card border border-error/30 bg-error-50 p-6 text-center">
      <AlertTriangle size={22} className="mx-auto text-error" aria-hidden />
      <h3 className="mt-2 text-title font-bold text-charcoal">{title}</h3>
      {children && <p className="mt-1 text-small text-muted-strong">{children}</p>}
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn btn-secondary btn-sm mt-4">
          <RefreshCw size={14} aria-hidden /> Try again
        </button>
      )}
    </div>
  );
}

/**
 * Light editorial page header used by every inner page.
 * Title block on the left, an optional rounded photograph on the right.
 * Sits below the solid header (pt-header).
 */
export function PageHero({ eyebrow, title, intro, image, imageAlt = '', breadcrumb, children, aside }) {
  const hasMedia = Boolean(image || aside);
  return (
    <section className="relative bg-mist-50 pt-header border-b border-line">
      <Container className="py-9 sm:py-12 lg:py-14">
        <div className={hasMedia ? 'grid lg:grid-cols-12 gap-8 lg:gap-12 items-center' : ''}>
          <div className={hasMedia ? 'lg:col-span-7' : 'max-w-3xl'}>
            {breadcrumb && <Breadcrumb items={breadcrumb} className="mb-5" />}
            {eyebrow && <div className="eyebrow-brand">{eyebrow}</div>}
            <h1 className="serif mt-3 text-[34px] sm:text-h1 lg:text-[3.25rem] lg:leading-[1.04] font-medium tracking-[-0.025em] text-forest-900 max-w-3xl">
              {title}
            </h1>
            {intro && <p className="mt-4 max-w-2xl text-[16.5px] leading-relaxed text-muted">{intro}</p>}
            {children}
          </div>
          {image && (
            <div className="lg:col-span-5">
              <div className="relative aspect-[16/9] lg:aspect-[5/4] overflow-hidden rounded-panel bg-surface-stone shadow-panel">
                <img
                  src={localVariants(image)?.src || image}
                  srcSet={localVariants(image)?.srcSet}
                  sizes={localVariants(image) ? HERO_SIZES : undefined}
                  alt={imageAlt}
                  className="absolute inset-0 h-full w-full object-cover"
                  fetchpriority="high"
                />
              </div>
            </div>
          )}
          {!image && aside && <div className="lg:col-span-5">{aside}</div>}
        </div>
      </Container>
    </section>
  );
}
export const HeroSection = PageHero;

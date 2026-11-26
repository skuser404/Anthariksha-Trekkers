import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

/**
 * Promotional card. Display only: no discount shown here is ever applied
 * client-side. Coupon validation belongs to the OFFERS_PROMOTIONS sector
 * (server-side, docs/02 §8).
 *
 * status: 'live' — backed by admin-set data (e.g. a trek's offer_price)
 *         'soon' — offer type the business plans; terms not published yet
 * tone:   accent for the icon chip (forest · sky · sand · ember→mountain) — the
 *         card surface itself is always white so the section stays light.
 */
const CHIP = {
  forest: 'bg-forest-900 text-white',
  sky: 'bg-sky-100 text-sky-700',
  sand: 'bg-sand-100 text-[#6B4E12]',
  ember: 'bg-surface-green text-mountain-700',
  green: 'bg-surface-green text-mountain-700'
};

export default function OfferCard({ icon: Icon, kicker, title, body, status = 'soon', cta, tone = 'forest' }) {
  const live = status === 'live';
  return (
    <article
      className={`group relative h-full overflow-hidden rounded-card p-5 lg:p-6 flex flex-col bg-white border transition-[box-shadow,transform] duration-base hover:-translate-y-0.5 hover:shadow-lift ${
        live ? 'border-mountain-600 shadow-card' : 'border-line shadow-card'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className={`h-11 w-11 grid place-items-center rounded-field ${CHIP[tone] || CHIP.forest}`}>
          {Icon && <Icon size={20} aria-hidden />}
        </span>
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.1em] ${
            live ? 'bg-success-50 text-success' : 'bg-surface-stone text-muted-strong'
          }`}
        >
          {live ? 'Live now' : 'Coming soon'}
        </span>
      </div>
      <div className="mt-5 text-eyebrow font-bold uppercase text-mountain-600">{kicker}</div>
      <h3 className="serif mt-1.5 text-[22px] leading-tight font-medium text-forest-900">{title}</h3>
      <p className="mt-2 text-small text-muted">{body}</p>
      {cta && (
        <Link
          to={cta.to}
          className="mt-auto pt-5 inline-flex items-center gap-1.5 self-start text-[14px] font-bold text-forest-900 outline-none underline-offset-4 hover:underline focus-visible:underline"
        >
          {cta.label} <ArrowRight size={15} className="transition-transform duration-base group-hover:translate-x-1" aria-hidden />
        </Link>
      )}
    </article>
  );
}

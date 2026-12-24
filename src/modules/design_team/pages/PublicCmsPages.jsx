/**
 * Dedicated CMS-driven public pages added to complete the public site map:
 * - /faq       (FaqPage)      : Searchable / category-filtered trek & booking FAQs
 * - /gallery   (GalleryPage)  : Field photography & trail media hub
 * - /pricing   (PricingPage)  : Authoritative integer-paise trek pricing matrix
 * - /packages  (PackagesPage) : Curated multi-day & themed travel packages
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { HelpCircle, ChevronDown, Tag, ArrowRight, CheckCircle2, Compass } from 'lucide-react';
import { PageHero, Container, SectionHeader, ButtonLink } from '../../../design/primitives.jsx';
import Gallery from '../../../components/Gallery.jsx';
import GroupPicturesGallery from '../../../components/GroupPicturesGallery.jsx';
import ExperienceCard from '../cards/ExperienceCard.jsx';
import { useCms } from '../../../lib/cms.js';
import { useCatalog } from '../../../lib/catalog.js';
import { computeDisplayPricing, formatPaise } from '../../../lib/pricing.js';
import { openBooking } from '../../../components/BookingModal.jsx';
import { usePageTitle } from '../../../app/usePageTitle.js';

// ── 1. FAQ Page (/faq) ─────────────────────────────────────────────────────
export function FaqPage() {
  usePageTitle('Frequently Asked Questions');
  const { faqs } = useCms();
  const [cat, setCat] = useState('All');
  const [openId, setOpenId] = useState(faqs[0]?.id || null);

  const categories = useMemo(() => {
    const s = new Set(faqs.map((f) => f.category || 'General'));
    return ['All', ...Array.from(s)];
  }, [faqs]);

  const visible = useMemo(
    () => (cat === 'All' ? faqs : faqs.filter((f) => (f.category || 'General') === cat)),
    [faqs, cat]
  );

  return (
    <>
      <PageHero
        eyebrow="Help & Logistics"
        title="Frequently asked questions"
        intro="Answers on pickups from Bangalore, difficulty levels, reusable lunchbox rules, cancellations, and booking requests."
        image="/images/web/ridge-peak-1600.webp"
      />
      <section className="bg-mist-50 py-10 sm:py-14 min-h-[45vh]">
        <Container className="max-w-4xl space-y-6">
          <h2 className="sr-only">Questions and answers</h2>
          <div role="group" aria-label="FAQ categories" className="flex flex-wrap gap-2">
            {categories.map((c) => {
              const on = cat === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCat(c)}
                  className={`h-9 px-4 rounded-full text-[13px] font-bold border transition-colors ${
                    on
                      ? 'bg-forest-900 text-white border-forest-900'
                      : 'bg-white border-line text-charcoal hover:border-forest-700'
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            {visible.map((f) => {
              const isOpen = openId === f.id;
              return (
                <div key={f.id} className="surface-card overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenId(isOpen ? null : f.id)}
                    className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left"
                  >
                    <div>
                      <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600">
                        {f.category || 'General'}
                      </span>
                      <span className="serif mt-0.5 block text-[19px] sm:text-[21px] font-medium text-forest-900">
                        {f.question}
                      </span>
                    </div>
                    <ChevronDown
                      size={18}
                      className={`shrink-0 text-mountain-600 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                      aria-hidden
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 sm:px-6 pb-5 pt-1 text-[14.5px] leading-relaxed text-charcoal border-t border-line/60">
                      {f.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="surface-card p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-start gap-3">
              <HelpCircle size={20} className="mt-0.5 shrink-0 text-mountain-600" aria-hidden />
              <div>
                <p className="font-bold text-forest-900">Still unsure about a trail or batch date?</p>
                <p className="text-[13.5px] text-muted">Write to our planners or inspect trail guidelines anytime.</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <ButtonLink to="/contact" variant="primary" size="sm">Contact Team</ButtonLink>
              <ButtonLink to="/explore#guidelines" variant="secondary" size="sm">Trail Guidelines</ButtonLink>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}

// ── 2. Gallery Page (/gallery) ─────────────────────────────────────────────
export function GalleryPage() {
  usePageTitle('Trail Gallery');
  const { experiences } = useCatalog();
  const trekOptions = useMemo(
    () => experiences.map((e) => ({ id: e.id, title: e.title })).sort((a, b) => a.title.localeCompare(b.title)),
    [experiences]
  );
  const trekNames = useMemo(() => Object.fromEntries(experiences.map((e) => [e.id, e.title])), [experiences]);
  return (
    <>
      <PageHero
        eyebrow="Field Photography"
        title="Moments from the Western Ghats"
        intro="Photographs and route footage curated across our guided treks, sunrise summits, and rainforest crossings."
        image="/images/web/waterfall-1600.webp"
      />
      <Gallery />
      <section className="bg-mist-50 py-section-sm" id="group-pictures">
        <Container>
          <GroupPicturesGallery variant="page" treks={trekOptions} trekNames={trekNames} title="Trek group pictures" />
        </Container>
      </section>
    </>
  );
}

// ── 3. Authoritative Pricing Page (/pricing) ───────────────────────────────
export function PricingPage() {
  usePageTitle('Trek Pricing');
  const { experiences } = useCatalog();

  const pricedRows = useMemo(
    () =>
      experiences.map((exp) => ({
        exp,
        pricing: exp.pricing || computeDisplayPricing({ priceInr: exp.price, offerPriceInr: exp.offerPrice, pricingTier: exp.pricingTier })
      })),
    [experiences]
  );

  return (
    <>
      <PageHero
        eyebrow="Transparent Pricing"
        title="Listed trek fares & offer snapshot"
        intro="Every displayed figure matches our authoritative trek catalogue and integer-paise booking calculator. Server-validated coupons apply cleanly at enquiry checkout."
        image="/images/web/cliff-summit-1600.webp"
      />
      <section className="bg-mist-50 py-10 sm:py-14">
        <Container className="space-y-8">
          <h2 className="sr-only">Trek pricing table</h2>
          <div className="surface-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[14px]">
                <thead className="bg-surface-green border-b border-line text-[11.5px] font-bold uppercase tracking-[0.12em] text-forest-900">
                  <tr>
                    <th className="p-4">Experience</th>
                    <th className="p-4">Duration</th>
                    <th className="p-4">Listed Price</th>
                    <th className="p-4">Offer / Savings</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {pricedRows.map(({ exp, pricing }) => (
                    <tr key={exp.slug} className="hover:bg-mist-50/70 transition-colors">
                      <td className="p-4">
                        <Link to={`/experiences/${exp.slug}`} className="font-bold text-forest-900 hover:underline">
                          {exp.title}
                        </Link>
                        {exp.location && <div className="text-[12px] text-muted">{exp.location}</div>}
                      </td>
                      <td className="p-4 text-muted whitespace-nowrap">{exp.durationLabel || '—'}</td>
                      <td className="p-4 font-bold text-forest-900 whitespace-nowrap">
                        {pricing.availabilityStatus === 'closed'
                          ? 'Unavailable (Closed)'
                          : pricing.hasPrice
                            ? `${formatPaise(pricing.sellingPaise)} / ${pricing.priceUnit === 'per_group' ? 'group' : 'person'}`
                            : 'Coming Soon'}
                        {pricing.weekendPaise != null && pricing.availabilityStatus !== 'closed' && (
                          <div className="text-[11.5px] font-normal text-muted">
                            Weekend: {formatPaise(pricing.weekendPaise)}
                          </div>
                        )}
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        {pricing.hasDiscount && pricing.availabilityStatus !== 'closed' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-mountain-100 px-2.5 py-0.5 text-[12px] font-bold text-forest-900">
                            <Tag size={12} aria-hidden /> Save {pricing.discountPercent}% (was {formatPaise(pricing.originalPaise)})
                          </span>
                        ) : (
                          <span className="text-muted text-[13px]">{pricing.availabilityStatus === 'coming_soon' ? 'TBA' : 'Standard rate'}</span>
                        )}
                      </td>
                      <td className="p-4 whitespace-nowrap">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-bold ${
                          pricing.availabilityStatus === 'closed'
                            ? 'bg-error-50 text-error'
                            : pricing.availabilityStatus === 'coming_soon'
                              ? 'bg-warning-50 text-warning-700'
                              : 'bg-success-50 text-success'
                        }`}>
                          {pricing.statusLabel || (exp.isOpen ? 'Available' : 'Closed')}
                        </span>
                      </td>
                      <td className="p-4 text-right whitespace-nowrap">
                        {pricing.bookingAllowed ? (
                          <button
                            type="button"
                            onClick={() => openBooking({
                              id: exp.id || exp.slug,
                              slug: exp.slug,
                              name: exp.title,
                              region: exp.location,
                              priceInr: pricing.hasPrice && pricing.sellingPaise != null ? Math.round(pricing.sellingPaise / 100) : exp.price,
                              displayedUnitPricePaise: pricing.hasPrice && pricing.sellingPaise != null ? Math.round(pricing.sellingPaise) : null,
                              originalPriceInr: exp.price,
                              pricing,
                              pricingTier: exp.pricingTier || null,
                              supportsTransportVariants: true,
                              durationDays: exp.durationDays,
                              departures: exp.nextDeparture ? [{ date: exp.nextDeparture.start }] : [],
                              availabilityStatus: pricing.availabilityStatus,
                              bookingAllowed: true
                            })}
                            className="btn btn-primary btn-sm"
                          >
                            Book <ArrowRight size={13} aria-hidden />
                          </button>
                        ) : (
                          <button type="button" disabled className="btn btn-secondary btn-sm opacity-55 cursor-not-allowed">
                            {pricing.availabilityStatus === 'closed' ? 'Closed' : 'Coming Soon'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 text-[13.5px]">
            {[
              ['Integer Paise Precision', 'All checkout calculations convert INR into integer paise cleanly before server validation.'],
              ['Server-Checked Coupons', 'Promo codes entered during booking are verified against live dates, caps, and minimum party thresholds.'],
              ['Clear Refund Terms', 'View cancellation windows and permit policies before sending any booking request.']
            ].map(([title, copy]) => (
              <div key={title} className="surface-card p-5 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-forest-900">
                  <CheckCircle2 size={16} className="text-mountain-600" aria-hidden /> {title}
                </div>
                <p className="text-muted leading-relaxed">{copy}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}

// ── 4. Packages Page (/packages) ───────────────────────────────────────────
export function PackagesPage() {
  usePageTitle('Trek Packages & Custom Trips');
  const { experiences } = useCatalog();

  const weekendPackages = useMemo(
    () => experiences.filter((x) => x.isWeekend),
    [experiences]
  );
  const multiDayAndCustom = useMemo(
    () => experiences.filter((x) => !x.isWeekend || /homestay|backpacking/.test(x.text)),
    [experiences]
  );

  return (
    <>
      <PageHero
        eyebrow="Curated Formats"
        title="Treks, backpacking & group packages"
        intro="Pick a scheduled weekend departure or combine homestays, custom group transport, and Western Ghats highlights around your dates."
        image="/images/web/kumara-valley-1600.webp"
      >
        <div className="mt-5 flex flex-wrap gap-2.5">
          <ButtonLink to="/contact#plan" variant="onDark" size="sm">
            <Compass size={15} aria-hidden /> Plan Custom Group Package
          </ButtonLink>
          <ButtonLink to="/pricing" variant="outline" size="sm">View Full Price Sheet</ButtonLink>
        </div>
      </PageHero>

      <section className="bg-mist-50 py-10 sm:py-14">
        <Container className="space-y-14">
          <div>
            <SectionHeader
              eyebrow="Backpacking & Extended Trips"
              title="Homestay & multi-stop trips"
              intro="Longer scenic itineraries and stays suited for holiday groups and coastal/hill loops."
              action={{ to: '/experiences', label: 'All experiences' }}
            />
            <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {multiDayAndCustom.map((exp, i) => (
                <li key={exp.slug}><ExperienceCard exp={exp} index={i} /></li>
              ))}
            </ul>
          </div>

          <div>
            <SectionHeader
              eyebrow="Weekend Treks"
              title="Saturday–Sunday departures from Bangalore"
              intro="Fast wilderness resets timed around Friday night pickups and Sunday night drops."
              action={{ to: '/experiences?filter=weekend', label: 'Filter weekend treks' }}
            />
            <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {weekendPackages.map((exp, i) => (
                <li key={exp.slug}><ExperienceCard exp={exp} index={i} /></li>
              ))}
            </ul>
          </div>
        </Container>
      </section>
    </>
  );
}

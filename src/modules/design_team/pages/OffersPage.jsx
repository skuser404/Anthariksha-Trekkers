import { ShieldCheck, BadgeCheck, Receipt } from 'lucide-react';
import { PageHero, Container, SectionHeader, CardRail, RailItem } from '../../../design/primitives.jsx';
import OfferCard from '../cards/OfferCard.jsx';
import ExperienceCard from '../cards/ExperienceCard.jsx';
import NewYear2027CampaignSection from '../home/NewYear2027CampaignSection.jsx';
import GokarnaNewYearCampaignBanner from '../home/GokarnaNewYearCampaignBanner.jsx';
import { offerDefinitions, Newsletter } from '../home/HomepageSections.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import { useCms } from '../../../lib/cms.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

export default function OffersPage() {
  const { experiences } = useCatalog();
  const { promotionalBanners } = useCms();
  const offers = offerDefinitions(experiences, promotionalBanners);
  const live = experiences.filter((x) => x.offerPrice != null);
  const gokarnaNyExp = experiences.find((x) => x.slug === 'gokarna-beachside-new-year-2027' || x.id === 'gokarna-beachside-new-year-2027') || null;
  usePageTitle('Offers');

  return (
    <>
      <PageHero
        eyebrow="Offers"
        title="Honest offers, checked at checkout"
        intro="We only mark an offer “Live now” when our team has actually set it. Discounts are always calculated and confirmed by our booking system, never by this page."
        image="/images/web/cliff-summit-1600.webp"
      />

      <NewYear2027CampaignSection experiences={experiences} />
      <GokarnaNewYearCampaignBanner experience={gokarnaNyExp} />

      <section className="bg-mist-50 py-14 lg:py-20">
        <Container>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {offers.map((o) => <li key={o.id} id={o.id} className="scroll-mt-header-gap"><OfferCard {...o} /></li>)}
          </ul>
        </Container>
      </section>

      {live.length > 0 && (
        <section className="bg-white py-14 lg:py-20">
          <Container>
            <SectionHeader eyebrow="Live now" title="Treks with an offer price" intro="Prices set by our team in the admin panel. Final price is confirmed when you book." />
            <CardRail label="Treks on offer">
              {live.map((x, i) => <RailItem key={x.slug}><ExperienceCard exp={x} index={i} /></RailItem>)}
            </CardRail>
          </Container>
        </section>
      )}

      <section className="bg-white py-14 lg:py-20 border-t border-line">
        <Container>
          <SectionHeader eyebrow="How offers work" title="No surprises at payment" />
          <ul className="grid md:grid-cols-3 gap-4">
            {[
              [BadgeCheck, 'Set by our team', 'An offer appears as “Live now” only after it is configured in our system.'],
              [ShieldCheck, 'Checked by the server', 'Eligibility, dates and limits are validated when you book — not in your browser.'],
              [Receipt, 'Shown on your receipt', 'Any discount you receive is itemised on your booking confirmation.']
            ].map(([Icon, t, b]) => (
              <li key={t} className="rounded-card border border-line p-5">
                <Icon size={22} className="text-mountain-600" aria-hidden />
                <h3 className="mt-3 text-[16.5px] font-bold text-forest-900">{t}</h3>
                <p className="mt-1.5 text-[14.5px] leading-relaxed text-muted">{b}</p>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      <div className="pt-16 bg-mist-50">
        <Newsletter />
      </div>
    </>
  );
}

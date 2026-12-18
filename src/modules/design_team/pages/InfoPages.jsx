/**
 * About and Contact pages — composed from the existing site sections,
 * which are reused unchanged.
 */
import { Link, useLocation } from 'react-router-dom';
import { Info, ShieldAlert } from 'lucide-react';
import { PageHero, Container } from '../../../design/primitives.jsx';
import { BUSINESS_IDENTITY } from '../../../config/complianceConfig.js';
import Intro from '../../../components/Intro.jsx';
import StatsCounters from '../../../components/StatsCounters.jsx';
import VideoStory from '../../../components/VideoStory.jsx';
import WhyUs from '../../../components/WhyUs.jsx';
import Gallery from '../../../components/Gallery.jsx';
import GroupPicturesGallery from '../../../components/GroupPicturesGallery.jsx';
import Testimonials from '../../../components/Testimonials.jsx';
import PlanTrip from '../../../components/PlanTrip.jsx';
import ContactSection from '../../../components/ContactSection.jsx';
import { useSiteSettings } from '../../../lib/cms.js';
import { useCatalog } from '../../../lib/catalog.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

export function AboutPage() {
  usePageTitle('About us');
  const settings = useSiteSettings();
  const { experiences } = useCatalog();
  const trekNames = Object.fromEntries((experiences || []).map((e) => [e.id, e.title]));
  return (
    <>
      <PageHero
        eyebrow="About us"
        title={settings.about_headline || 'A trekking collective from Bangalore'}
        intro={settings.about_story}
        image="/images/web/misty-trees-1600.webp"
      />
      <Intro />
      <StatsCounters />
      <VideoStory />
      <WhyUs />
      <Gallery />
      <section className="bg-white py-10 border-t border-line" aria-label="Community group pictures">
        <Container>
          <GroupPicturesGallery
            variant="section"
            featuredOnly
            trekNames={trekNames}
            title="Approved Trek Batch Group Photos"
          />
        </Container>
      </section>
      <Testimonials />
    </>
  );
}

const TOPICS = {
  'homestay-partner': 'Own a homestay near a trailhead? Use the contact form below and mention “homestay partnership” in the subject.',
  corporate: 'Planning a corporate team trek or nature offsite? Share your group size, preferred weekend, and pickup preferences below.'
};

export function ContactPage() {
  const { search } = useLocation();
  const topic = new URLSearchParams(search).get('topic');
  usePageTitle('Contact');
  return (
    <>
      <PageHero
        eyebrow="Contact"
        title="Plan a trip, or just say hello"
        intro="Tell us where and when — our planners reply with an itinerary, dates and pricing."
        image="/images/web/waterfall-1600.webp"
      />
      {TOPICS[topic] && (
        <div className="bg-mist-50">
          <Container className="pt-8">
            <p className="flex items-start gap-2.5 rounded-field border border-sky-500/25 bg-sky-50 px-4 py-3 text-[14px] text-charcoal">
              <Info size={16} className="mt-[2px] shrink-0 text-sky-700" aria-hidden /> {TOPICS[topic]}
            </p>
          </Container>
        </div>
      )}
      <PlanTrip />
      <section id="grievance" className="bg-mist-50 border-t border-line py-10">
        <Container>
          <div className="rounded-card border border-line bg-white p-6 space-y-2.5 text-[14px] text-charcoal">
            <div className="inline-flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.14em] text-forest-900">
              <ShieldAlert size={15} className="text-mountain-600" aria-hidden />
              Consumer Support &amp; Grievance Redressal
            </div>
            <p className="text-[13.5px] text-muted leading-relaxed">
              For complaints, booking disputes, or data protection requests under Indian consumer and privacy frameworks:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px] pt-1">
              <div>
                <span className="text-muted">Business Entity: </span>
                <strong className="text-forest-900">{BUSINESS_IDENTITY.legalEntityName}</strong>
              </div>
              <div>
                <span className="text-muted">Grievance Officer: </span>
                <strong className="text-forest-900">{BUSINESS_IDENTITY.grievanceOfficerName}</strong>
              </div>
              <div>
                <span className="text-muted">Grievance Contact: </span>
                <strong className="text-forest-900">{BUSINESS_IDENTITY.grievanceOfficerContact}</strong>
              </div>
              <div>
                <span className="text-muted">Registered Address: </span>
                <strong className="text-forest-900">{BUSINESS_IDENTITY.registeredAddress}</strong>
              </div>
            </div>
            <div className="flex flex-wrap gap-4 pt-2 text-[12.5px]">
              <Link to="/privacy-policy#grievance" className="font-semibold text-mountain-700 hover:underline">
                View Privacy &amp; Grievance Notice
              </Link>
              <Link to="/booking-policy" className="font-semibold text-mountain-700 hover:underline">
                Booking &amp; Pricing Policy
              </Link>
              <Link to="/cancellation-refund-policy" className="font-semibold text-mountain-700 hover:underline">
                Cancellation &amp; Refund Policy
              </Link>
            </div>
          </div>
        </Container>
      </section>
      <ContactSection />
    </>
  );
}

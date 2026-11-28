/**
 * About and Contact pages — composed from the existing site sections,
 * which are reused unchanged.
 */
import { useLocation } from 'react-router-dom';
import { Info } from 'lucide-react';
import { PageHero, Container } from '../../../design/primitives.jsx';
import Intro from '../../../components/Intro.jsx';
import StatsCounters from '../../../components/StatsCounters.jsx';
import VideoStory from '../../../components/VideoStory.jsx';
import WhyUs from '../../../components/WhyUs.jsx';
import Gallery from '../../../components/Gallery.jsx';
import Testimonials from '../../../components/Testimonials.jsx';
import PlanTrip from '../../../components/PlanTrip.jsx';
import ContactSection from '../../../components/ContactSection.jsx';
import { useSiteSettings } from '../../../lib/cms.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

export function AboutPage() {
  usePageTitle('About us');
  const settings = useSiteSettings();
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
      <ContactSection />
    </>
  );
}

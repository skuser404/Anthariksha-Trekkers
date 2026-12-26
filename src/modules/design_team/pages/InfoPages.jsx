/**
 * About and Contact pages — composed from the existing site sections,
 * which are reused unchanged.
 */
import { Link, useLocation } from 'react-router-dom';
import { Info, ShieldAlert, Users } from 'lucide-react';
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

function TeamHierarchyBoard({ compact = false }) {
  const members = BUSINESS_IDENTITY.leadership || [];
  const founder = members.find((m) => m.id === 'r-manoj') || members[0];
  const techLead = members.find((m) => m.id === 'g-sunil-kumar');
  const dataCoord = members.find((m) => m.id === 'anushka');
  const financeCoord = members.find((m) => m.id === 's-priyanshi');

  if (!founder) return null;

  return (
    <div className="space-y-5" data-testid="org-team-hierarchy">
      {/* Founder & Lead Organizer — prominent top-level organisational leadership */}
      <article className={`rounded-card border border-forest-900/15 bg-forest-900 text-white shadow-panel ${compact ? 'p-5 sm:p-6' : 'p-6 sm:p-8'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center rounded-full border border-sand-100/30 bg-sand-100/10 px-3 py-1 text-[10.5px] font-bold uppercase tracking-[0.18em] text-sand-100">
            Organisational Leadership
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sand-100/75">
            Anthariksha Trekkers
          </span>
        </div>
        <h3 className={`serif mt-3 font-medium text-white ${compact ? 'text-[22px] sm:text-[26px]' : 'text-[26px] sm:text-[32px] leading-tight'}`}>
          {founder.name}
        </h3>
        <div className="mt-1 text-[11.5px] font-bold uppercase tracking-[0.18em] text-sand-100">
          {founder.role}
        </div>
        <p className="mt-3 max-w-3xl text-[14px] sm:text-[15px] leading-relaxed text-white/85">
          {founder.discipline}
        </p>
      </article>

      {/* Connector stem on larger screens */}
      <div className="hidden lg:flex justify-center -my-2" aria-hidden="true">
        <div className="flex flex-col items-center w-full max-w-4xl">
          <span className="h-4 w-px bg-forest-900/20" />
          <span className="h-px w-2/3 bg-forest-900/20" />
        </div>
      </div>

      {/* Team Functions under Organisational Leadership */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Technology & Operations branch: G. Sunil Kumar → Anushka */}
        {techLead && (
          <div className="lg:col-span-7 space-y-3.5">
            <article className={`rounded-card border border-line bg-white shadow-card ${compact ? 'p-5' : 'p-6'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-surface-green px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.14em] text-mountain-700">
                  {techLead.department}
                </span>
                <span className="text-[11px] font-medium text-muted">
                  Reports to {founder.name}
                </span>
              </div>
              <h3 className="serif mt-2.5 text-[21px] sm:text-[23px] font-medium text-forest-900">
                {techLead.name}
              </h3>
              <div className="mt-0.5 text-[11px] font-bold uppercase tracking-[0.16em] text-mountain-700">
                {techLead.role}
              </div>
              <p className="mt-2.5 text-[13.5px] sm:text-[14px] leading-relaxed text-muted-strong">
                {techLead.discipline}
              </p>
            </article>

            {dataCoord && (
              <div className="relative pl-5 sm:pl-7 ml-3 sm:ml-5 border-l-2 border-mountain-600/25">
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-8 h-px w-4 sm:w-6 bg-mountain-600/30"
                />
                <article className={`rounded-card border border-line bg-sand-50/70 shadow-card ${compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full border border-mountain-600/20 bg-white px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.14em] text-mountain-700">
                      Reports to: {techLead.name} — {techLead.role}
                    </span>
                  </div>
                  <h4 className="serif mt-2.5 text-[19px] sm:text-[21px] font-medium text-forest-900">
                    {dataCoord.name}
                  </h4>
                  <div className="mt-0.5 text-[11px] font-bold uppercase tracking-[0.16em] text-mountain-700">
                    {dataCoord.role}
                  </div>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-muted-strong">
                    {dataCoord.discipline}
                  </p>
                </article>
              </div>
            )}
          </div>
        )}

        {/* Finance branch: S Priyanshi */}
        {financeCoord && (
          <div className="lg:col-span-5">
            <article className={`rounded-card border border-line bg-white shadow-card h-full ${compact ? 'p-5' : 'p-6'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-sand-100 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#6B4E12]">
                  Department: {financeCoord.department}
                </span>
                <span className="text-[11px] font-medium text-muted">
                  Reports to {founder.name}
                </span>
              </div>
              <h3 className="serif mt-2.5 text-[21px] sm:text-[23px] font-medium text-forest-900">
                {financeCoord.name}
              </h3>
              <div className="mt-0.5 text-[11px] font-bold uppercase tracking-[0.16em] text-mountain-700">
                {financeCoord.role}
              </div>
              <p className="mt-2.5 text-[13.5px] sm:text-[14px] leading-relaxed text-muted-strong">
                {financeCoord.discipline}
              </p>
            </article>
          </div>
        )}
      </div>
    </div>
  );
}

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
        intro="Born to Trek, Built to Explore — small guided batches, certified trek leads, and wilderness expeditions across India."
        image="/images/web/misty-trees-1600.webp"
      />
      <Intro />
      <section id="team" className="bg-mist-50 border-y border-line py-12 lg:py-16" aria-label="Founder and team structure">
        <Container>
          <div className="mb-7 max-w-2xl">
            <span className="eyebrow-brand">Founder &amp; Team</span>
            <h2 className="serif mt-2 text-[28px] sm:text-[34px] font-medium leading-tight text-forest-900">
              Official Organisational Structure
            </h2>
            <p className="mt-2 text-[14.5px] leading-relaxed text-muted">
              Led by our founder alongside dedicated technology, data, operations, and finance coordination.
            </p>
          </div>
          <TeamHierarchyBoard />
        </Container>
      </section>
      <StatsCounters />
      <VideoStory />
      <WhyUs />
      <Gallery />
      <section id="group-photos" className="bg-white py-12 lg:py-16 border-t border-line scroll-mt-header-gap" aria-label="Community group pictures">
        <Container>
          <GroupPicturesGallery
            variant="page"
            groupByBatch
            treks={(experiences || []).map((e) => ({ id: e.id, title: e.title }))}
            trekNames={trekNames}
            title="Trek Batch Group Photo Gallery"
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

function cleanBusinessDisplay(val, fallback = null) {
  const s = String(val || '').trim();
  if (!s || /\[PENDING/i.test(s)) return fallback;
  return s;
}

function cleanGrievanceContact(contact, fallbackPhone) {
  const parts = String(contact || '')
    .split('/')
    .map((p) => p.trim())
    .filter((p) => p && !/\[PENDING/i.test(p));
  return parts.length ? parts.join(' / ') : fallbackPhone;
}

export function ContactPage() {
  const { search } = useLocation();
  const topic = new URLSearchParams(search).get('topic');
  const legalEntity = cleanBusinessDisplay(BUSINESS_IDENTITY.legalEntityName, BUSINESS_IDENTITY.brandName);
  const grievanceOfficer = cleanBusinessDisplay(BUSINESS_IDENTITY.grievanceOfficerName);
  const grievanceContact = cleanGrievanceContact(BUSINESS_IDENTITY.grievanceOfficerContact, BUSINESS_IDENTITY.supportPhone);
  const registeredAddress = cleanBusinessDisplay(BUSINESS_IDENTITY.registeredAddress, BUSINESS_IDENTITY.operatingCity);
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
      <section id="leadership" className="bg-white border-t border-line py-10" aria-label="Founder and team structure">
        <Container>
          <div className="rounded-card border border-line bg-mist-50/70 p-6 sm:p-7 space-y-5">
            <h2 className="inline-flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.14em] text-forest-900">
              <Users size={15} className="text-mountain-600" aria-hidden />
              Founder &amp; Team Structure
            </h2>
            <TeamHierarchyBoard compact />
          </div>
        </Container>
      </section>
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
                <strong className="text-forest-900">{legalEntity}</strong>
              </div>
              <div>
                <span className="text-muted">Grievance Desk: </span>
                <strong className="text-forest-900">{grievanceOfficer || 'Anthariksha Trekkers Support Desk'}</strong>
              </div>
              <div>
                <span className="text-muted">Grievance Contact: </span>
                <strong className="text-forest-900">{grievanceContact}</strong>
              </div>
              <div>
                <span className="text-muted">Operating Base: </span>
                <strong className="text-forest-900">{registeredAddress}</strong>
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

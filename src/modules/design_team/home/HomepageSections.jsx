/**
 * Homepage sections C–M (A/B live in HomeHero, N is MainFooter).
 * Every section renders real catalogue data or an explicit empty state —
 * no invented prices, ratings, availability or discounts.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Home, Handshake, CalendarHeart,
  Sun, Gift, MapPin, Tag, BookOpen, Backpack, ShieldCheck, Gauge, Mail, CheckCircle2, Loader2, Instagram, ArrowRight
} from 'lucide-react';
import { Container, SectionHeader, CardRail, RailItem, EmptyState, ButtonLink, CardSkeleton, Reveal } from '../../../design/primitives.jsx';
import { FoliageSway, DriftingLeaves, CloudMistLayer } from '../../../design/motion.jsx';
import ExperienceCard from '../cards/ExperienceCard.jsx';
import FeaturedDestinationCard from '../cards/FeaturedDestinationCard.jsx';
import OfferCard from '../cards/OfferCard.jsx';
import ActivityCard from '../cards/ActivityCard.jsx';
import HeritageCard from '../cards/HeritageCard.jsx';
import { PREMIUM_ACTIVITY_CARDS } from '../search/categoryConfig.js';
import { getPathSync, listPlacesSync, scopeOf } from '../../../lib/geography.js';
import { EXPLORE_PLACES } from '../../../lib/explorePlaces.js';
import { HERITAGE_MONUMENTS } from '../../../data/heritageMonuments.js';
import { supabase, supabaseEnabled } from '../../../lib/supabase.js';
import { CONTACT } from '../header/navConfig.js';
import { destinationPhoto } from '../../destination_discovery/data/destinationPhotos.js';
import Testimonials from '../../../components/Testimonials.jsx';
import { useCms } from '../../../lib/cms.js';

// Featured order highlighting iconic Western Ghats & sunrise treks
export const PRIORITY_IDS = ['kudremukh', 'tadiandamol', 'mullayanagiri', 'netravati', 'skandagiri', 'kumara-parvatha', 'kodachadri', 'bandaje', 'kurinjal', 'gangadikal'];

const Band = ({ tone = 'mist', id, labelledBy, children, className = '', nature = false, nextTone = null }) => {
  const bg = { mist: 'bg-mist-50', white: 'bg-white', green: 'bg-surface-green', forest: 'bg-forest-900 text-white', sand: 'bg-sand-100' }[tone];
  return (
    <section id={id} aria-labelledby={labelledBy} className={`relative overflow-hidden ${bg} py-section-sm lg:py-section ${nextTone ? 'border-b border-line/50' : ''} ${className}`}>
      {nature && <DriftingLeaves tone={tone === 'forest' ? 'dark' : 'light'} />}
      {nature && <FoliageSway side="left" tone={tone === 'forest' ? 'dark' : 'light'} />}
      <Container className="relative z-10">{children}</Container>
    </section>
  );
};

function ExperienceRail({ items, loading, label, carousel = false, cols = 'lg:grid-cols-3' }) {
  if (loading && !items.length) {
    return (
      <CardRail label={label} carousel={carousel} cols={cols}>
        {[0, 1, 2].map((i) => <RailItem key={i} carousel={carousel}><CardSkeleton /></RailItem>)}
      </CardRail>
    );
  }
  return (
    <CardRail label={label} carousel={carousel} cols={cols}>
      {items.map((x, i) => (
        <RailItem key={x.slug} carousel={carousel}><ExperienceCard exp={x} index={i} /></RailItem>
      ))}
    </CardRail>
  );
}

// ── C. Trending destinations ──────────────────────────────────────────────
export function TrendingDestinations({ experiences }) {
  const regions = useMemo(() => {
    const groups = new Map();
    for (const x of experiences) {
      if (!x.placeId) continue;
      const district = getPathSync(x.placeId).find((p) => p.type === 'district');
      if (!district) continue;
      const g = groups.get(district.id) || { place: district, items: [] };
      g.items.push(x);
      groups.set(district.id, g);
    }
    return [...groups.values()].sort((a, b) => b.items.length - a.items.length).slice(0, 5);
  }, [experiences]);

  return (
    <Band tone="mist" labelledBy="trending-title" nature nextTone="white" className="pt-12 sm:pt-14 lg:pt-16">
      <SectionHeader
        id="trending-title"
        eyebrow="Trending destinations"
        title="Where the trails are calling"
        intro="Regions ranked by how many of our experiences start there."
        action={{ to: '/destinations', label: 'All destinations' }}
      />
      <div className="grid grid-cols-2 lg:grid-cols-4 lg:grid-rows-2 gap-3 sm:gap-4 lg:h-[560px]">
        {regions.map((g, i) => {
          const state = getPathSync(g.place.id).find((p) => p.type === 'region');
          return (
            <Reveal key={g.place.id} delay={i * 0.05} className={`h-full ${i === 0 ? 'col-span-2 lg:row-span-2' : ''}`}>
              <FeaturedDestinationCard
                size={i === 0 ? 'lg' : 'md'}
                fill
                title={g.place.name}
                subtitle={state?.name}
                image={g.items[0].image}
                badge={`${g.items.length} experience${g.items.length > 1 ? 's' : ''}`}
                to={`/destinations?place=${g.place.id}`}
              />
            </Reveal>
          );
        })}
      </div>
    </Band>
  );
}

// ── D. Popular trekking experiences ───────────────────────────────────────
export function PopularTreks({ experiences, loading }) {
  const items = PRIORITY_IDS.map((id) => experiences.find((x) => x.slug === id)).filter(Boolean);
  return (
    <Band tone="white" labelledBy="popular-title">
      <SectionHeader
        id="popular-title"
        eyebrow="Popular trekking experiences"
        title="Our most-requested treks"
        intro="Ridge walks, cloud forests and summit sunrises — the trails our groups return to every season."
        action={{ to: '/search?cat=trekking&country=in', label: 'All treks' }}
      />
      <ExperienceRail items={items} loading={loading} label="Popular treks" carousel />
    </Band>
  );
}

// ── E. Weekend getaways ───────────────────────────────────────────────────
export function WeekendGetaways({ experiences, loading, excludeGokarna = false }) {
  const items = experiences
    .filter((x) => x.isWeekend && !PRIORITY_IDS.includes(x.slug) && !(excludeGokarna && /gokarna/i.test(x.slug || '')))
    .slice(0, 4);
  return (
    <Band tone="mist" labelledBy="weekend-title" nextTone="green">
      <SectionHeader
        id="weekend-title"
        eyebrow="Weekend getaways"
        title="Back in Bangalore by Monday"
        intro="One-day, overnight and two-day trips that fit into a single weekend."
        action={{ to: '/search?cat=explore&experience=weekend', label: 'All weekend trips' }}
      />
      {items.length ? (
        <ExperienceRail items={items} loading={loading} label="Weekend getaways" cols="sm:grid-cols-2 lg:grid-cols-4" />
      ) : (
        <EmptyState icon={CalendarHeart} title="No weekend trips listed right now" />
      )}
    </Band>
  );
}

// ── F. Adventure activities ───────────────────────────────────────────────
export function AdventureActivities({ experiences }) {
  return (
    <Band tone="green" labelledBy="activities-title" nature nextTone="white">
      <SectionHeader
        tone="tinted"
        id="activities-title"
        eyebrow="Adventure activities"
        title="Pick the thrill, we'll find the trail"
        intro="Visual experiences curated from real Western Ghats departures and custom-planned group formats."
        action={{ to: '/explore', label: 'Explore all ways' }}
      />
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
        {PREMIUM_ACTIVITY_CARDS.map((card, i) => {
          const count = card.countFrom ? card.countFrom(experiences) : null;
          const label =
            count != null
              ? count > 0
                ? `${count} experience${count > 1 ? 's' : ''}`
                : 'On request'
              : card.fallbackLabel;
          return <ActivityCard key={card.key} item={card} countLabel={label} index={i} />;
        })}
      </ul>
    </Band>
  );
}

// ── G. Sightseeing & Indian Heritage destinations ─────────────────────────
export const ATTRACTION_FOR_PLACE = {
  horanadu: 'att-horanadu-temple',
  kalaseshwara: 'att-kalaseshwara',
  'hanging-bridge': 'att-hanging-bridge',
  'samse-tea': 'att-samse-tea',
  'somavathi-falls': 'att-somavathi'
};

export function SightseeingDestinations() {
  return (
    <Band tone="white" labelledBy="sightseeing-title" nextTone="sand">
      <SectionHeader
        id="sightseeing-title"
        eyebrow="Indian heritage & sightseeing"
        title="Monuments, temples and Western Ghats stops"
        intro="Timeless stone architecture across Karnataka alongside misty tea estates, rivers and sacred trailhead shrines."
        action={{ to: '/search?cat=sightseeing&country=in', label: 'Search sightseeing' }}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
        {HERITAGE_MONUMENTS.map((monument, i) => (
          <HeritageCard key={monument.slug} monument={monument} index={i} featured={i === 0} />
        ))}
      </div>

      <div className="mt-10 pt-8 border-t border-line">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-[13px] font-bold uppercase tracking-[0.14em] text-mountain-700">
            Trailhead temples, estates &amp; river stops
          </h3>
          <Link to="/explore#explore-around" className="text-[13px] font-bold text-sky-700 hover:underline">
            Explore around →
          </Link>
        </div>
        <CardRail cols="lg:grid-cols-5" label="Trailhead sightseeing stops">
          {EXPLORE_PLACES.map((p) => (
            <RailItem key={p.slug}>
              <FeaturedDestinationCard
                title={p.name}
                subtitle={p.region}
                image={p.image}
                badge={p.type}
                to={`/search?cat=sightseeing&attraction=${ATTRACTION_FOR_PLACE[p.slug] || ''}`}
              />
            </RailItem>
          ))}
        </CardRail>
      </div>
    </Band>
  );
}

// ── H. Featured homestays ─────────────────────────────────────────────────
export function FeaturedHomestays({ experiences }) {
  const withStay = experiences.filter((x) => /homestay/.test(x.text)).slice(0, 3);
  return (
    <Band tone="sand" labelledBy="homestays-title" nature nextTone="mist">
      <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        <div className="lg:col-span-4 min-w-0">
          <SectionHeader
            tone="tinted"
            id="homestays-title"
            eyebrow="Featured homestays"
            title="Stay where the trail begins"
            intro="Standalone homestay bookings open once our partner listings are verified. Until then, these trips already include a night at a local homestay."
          />
          <div className="flex flex-wrap gap-2.5">
            <ButtonLink to="/homestays" variant="dark"><Home size={16} aria-hidden /> Explore homestays</ButtonLink>
            <ButtonLink to="/contact?topic=homestay-partner" variant="outline"><Handshake size={16} aria-hidden /> List your homestay</ButtonLink>
          </div>
        </div>
        <div className="lg:col-span-8 min-w-0">
          {withStay.length ? (
            <CardRail cols="lg:grid-cols-3" label="Trips with a homestay night">
              {withStay.map((x, i) => <RailItem key={x.slug}><ExperienceCard exp={x} index={i} /></RailItem>)}
            </CardRail>
          ) : (
            <EmptyState icon={Home} title="Homestay listings are on the way">
              We're verifying partner homestays near the trailheads. Ask us and we'll suggest one for your dates.
            </EmptyState>
          )}
        </div>
      </div>
    </Band>
  );
}

// ── I. International adventures ──────────────────────────────────────────
// Each destination has its own licensed photograph (destinationPhotos.js);
// the country image is only a fallback, so one photo is never repeated.
const INTL_COUNTRY_IMAGES = {
  np: '/images/destinations/nepal.jpg',
  bt: '/images/destinations/bhutan.jpg',
  lk: '/images/destinations/sri-lanka.jpg',
  th: '/images/destinations/thailand.jpg',
  id: '/images/destinations/bali.jpg'
};

export function InternationalAdventures() {
  const intl = listPlacesSync((p) => p.type === 'destination' && scopeOf(p.id) === 'international').slice(0, 4);
  return (
    <Band tone="mist" labelledBy="intl-title" nextTone="white">
      <CloudMistLayer tone="light" />
      <SectionHeader
        id="intl-title"
        eyebrow="International adventures"
        title="Beyond the Ghats"
        intro="Himalayan base camps and South-East Asian summits, planned around your dates. These are arranged on request — there are no fixed departures yet."
        action={{ to: '/search?cat=international', label: 'Plan an international trip' }}
      />
      <CardRail label="International adventures">
        {intl.map((p) => {
          const path = getPathSync(p.id);
          const country = path[0];
          const city = path.find((x) => x.type === 'city');
          return (
            <RailItem key={p.id}>
              <FeaturedDestinationCard
                title={p.name}
                subtitle={[city?.name, country?.name].filter(Boolean).join(', ')}
                image={destinationPhoto(p.id)?.src || INTL_COUNTRY_IMAGES[country?.id] || '/images/destinations/nepal.jpg'}
                badge="Planned on request"
                to={`/search?cat=international&country=${country.id}&destination=${p.id}`}
              />
            </RailItem>
          );
        })}
      </CardRail>
    </Band>
  );
}

// ── J. Special offers ─────────────────────────────────────────────────────
export function offerDefinitions(experiences, promotionalBanners = []) {
  const live = experiences.filter((x) => x.offerPrice != null);
  const cmsCards = promotionalBanners.map((b) => ({
    id: b.slug || b.id,
    icon: Tag,
    kicker: b.kicker || 'Campaign',
    title: b.title,
    body: b.body || '',
    status: 'live',
    cta: { to: b.cta_url || '/offers', label: b.cta_label || 'View details' },
    tone: b.tone || 'forest'
  }));
  const base = [
    {
      id: 'trekking',
      icon: Tag,
      kicker: 'Trekking offers',
      title: live.length ? `${live.length} trek${live.length > 1 ? 's' : ''} on offer now` : 'Trek offers',
      body: live.length
        ? `Reduced prices set by our team on ${live.slice(0, 3).map((x) => x.title).join(', ')}${live.length > 3 ? ' and more' : ''}.`
        : 'No trek is discounted right now. Offer prices appear here the moment our team sets one.',
      status: live.length ? 'live' : 'soon',
      cta: { to: live.length ? '/experiences?offers=1' : '/offers', label: live.length ? 'See offer treks' : 'How offers work' },
      tone: 'forest'
    },
    {
      id: 'seasonal',
      icon: Sun,
      kicker: 'Seasonal',
      title: 'Monsoon & winter releases',
      body: 'Planned seasonal promotions when monsoon and winter batches open for booking.',
      cta: { to: '/offers#newsletter', label: 'Get notified' },
      tone: 'sky'
    },
    {
      id: 'weekend',
      icon: CalendarHeart,
      kicker: 'Weekend',
      title: 'Weekend departure alerts',
      body: 'Be first to hear when Friday-night departures and group pricing are published.',
      cta: { to: '/offers#newsletter', label: 'Get notified' },
      tone: 'sand'
    },
    {
      id: 'first-booking',
      icon: Gift,
      kicker: 'First booking',
      title: 'First-timer updates',
      body: 'Planned welcome offers for new trekkers — eligibility and availability are subject to launch terms.',
      cta: { to: '/offers#newsletter', label: 'Get notified' },
      tone: 'ember'
    },
    {
      id: 'destination',
      icon: MapPin,
      kicker: 'Destination-based',
      title: 'Region spotlights',
      body: 'Periodic offers focused on one region — Chikkamagaluru, Kodagu, Charmadi and more.',
      cta: { to: '/offers#newsletter', label: 'Get notified' },
      tone: 'forest'
    }
  ];
  return cmsCards.length ? [...cmsCards, ...base] : base;
}

export function SpecialOffers({ experiences }) {
  const { promotionalBanners } = useCms();
  const offers = offerDefinitions(experiences, promotionalBanners).slice(0, 4);
  return (
    <Band tone="white" labelledBy="offers-title">
      <SectionHeader
        id="offers-title"
        eyebrow="Special offers"
        title="Offers, without the fine print"
        intro="Only offers our team has actually set are marked “Live now”. Every discount is confirmed at checkout, never on this page."
        action={{ to: '/offers', label: 'All offers' }}
      />
      <CardRail label="Special offers">
        {offers.map((o) => (
          <RailItem key={o.id}><OfferCard {...o} /></RailItem>
        ))}
      </CardRail>
    </Band>
  );
}

// ── K. Customer reviews (existing component, unchanged) ──────────────────
export function CustomerReviews() {
  return (
    <div aria-label="Traveller stories">
      <Testimonials />
    </div>
  );
}

// ── L. Travel guides ──────────────────────────────────────────────────────
export const GUIDES = [
  { to: '/explore#guidelines', icon: ShieldCheck, title: 'Trail rules & etiquette', body: 'What to do — and not do — on every Anthariksha trek.' },
  { to: '/explore#difficulty', icon: Gauge, title: 'Difficulty levels explained', body: 'How we grade Easy, Moderate and Difficult treks.' },
  { to: '/explore#packing', icon: Backpack, title: 'Weekend trek packing list', body: 'The essentials for a two-day Western Ghats trek.' },
  { to: '/destinations', icon: BookOpen, title: 'Destination explorer', body: 'Browse every region we run trails in, state by state.' }
];

export function TravelGuides() {
  return (
    <Band tone="mist" labelledBy="guides-title">
      <SectionHeader id="guides-title" eyebrow="Travel guides" title="Before you lace up" intro="Short, practical guides from our trek leads." />
      <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {GUIDES.map((g, i) => {
          const Icon = g.icon;
          return (
            <Reveal as="li" key={g.title} delay={i * 0.05}>
              <Link to={g.to} className="group flex h-full flex-col rounded-card border border-line bg-white p-5 shadow-card hover:shadow-lift hover:-translate-y-1 transition-all duration-300 outline-none focus-visible:ring-2 focus-visible:ring-sky-500">
                <span className="h-11 w-11 grid place-items-center rounded-xl bg-mountain-100 text-mountain-600"><Icon size={20} aria-hidden /></span>
                <h3 className="mt-4 text-[17px] font-bold text-forest-900">{g.title}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{g.body}</p>
                <span className="mt-auto pt-4 inline-flex items-center gap-1.5 text-[13.5px] font-bold text-sky-700">
                  Read guide <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden />
                </span>
              </Link>
            </Reveal>
          );
        })}
      </ul>
    </Band>
  );
}

// ── M. Frequently Asked Questions ─────────────────────────────────────────
const HOMEPAGE_FAQS = [
  {
    q: 'Are guided winter & festival treks suitable for beginners?',
    a: 'Yes. Every trek shows its curated difficulty grade (Easy, Moderate, or Difficult). Beginner-friendly trails include briefings, sweep leaders, and manageable daily elevation.'
  },
  {
    q: 'Do you charge any payment online during enquiry?',
    a: 'No. Submitting a booking enquiry logs your request with zero online charge. Our coordinators verify seat availability first and issue official Booking & Invoice IDs.'
  },
  {
    q: 'Are pickup timings and WhatsApp group invitations shared in advance?',
    a: 'Yes. Once your seat is confirmed, boarding points, reporting timings, certified Trek Lead details, and official WhatsApp group invites are sent prior to departure.'
  },
  {
    q: 'What happens if forest permits or mountain weather change?',
    a: 'Safety comes first. If routes close due to weather or permit restrictions, our operations desk proactively communicates verified postponements or alternative itineraries.'
  }
];

export function HomepageFaqs() {
  const [openIdx, setOpenIdx] = useState(0);
  return (
    <Band tone="white" labelledBy="home-faqs-title">
      <SectionHeader
        id="home-faqs-title"
        eyebrow="Frequently Asked Questions"
        title="Questions trekkers ask before booking"
        intro="Transparent answers about safety, confirmed departures, pickups and booking steps."
        action={{ to: '/faq', label: 'All FAQs' }}
      />
      <div className="grid md:grid-cols-2 gap-3.5">
        {HOMEPAGE_FAQS.map((item, i) => {
          const open = openIdx === i;
          return (
            <div key={item.q} className="rounded-card border border-line bg-mist-50/70 p-5">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenIdx(open ? -1 : i)}
                className="w-full text-left flex items-start justify-between gap-3 font-bold text-[15.5px] text-forest-900 outline-none focus-visible:underline"
              >
                <span>{item.q}</span>
                <span className="text-[18px] leading-none text-mountain-600 shrink-0" aria-hidden>{open ? '−' : '+'}</span>
              </button>
              {open && <p className="mt-2.5 text-[14px] leading-relaxed text-muted-strong">{item.a}</p>}
            </div>
          );
        })}
      </div>
    </Band>
  );
}

// ── N. Newsletter ─────────────────────────────────────────────────────────
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function Newsletter({ id = "newsletter" }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [consented, setConsented] = useState(false);
  const [state, setState] = useState({ status: 'idle', error: null });

  async function submit(e) {
    e.preventDefault();
    if (name.trim().length < 2) return setState({ status: 'idle', error: 'Please enter your name.' });
    if (!EMAIL_RX.test(email.trim())) return setState({ status: 'idle', error: 'Please enter a valid e-mail address.' });
    if (!consented) return setState({ status: 'idle', error: 'Please check the newsletter consent box before subscribing.' });
    if (!supabaseEnabled) {
      return setState({ status: 'idle', error: 'Sign-up is not available on this deployment yet. Follow us on Instagram for new departures.' });
    }
    setState({ status: 'busy', error: null });
    // Stored as a contact message until a dedicated newsletter table exists
    // (newsletter_subscribers — DATABASE sector).
    const { error } = await supabase.from('contact_messages').insert({
      full_name: name.trim().slice(0, 80),
      email: email.trim().slice(0, 200),
      subject: 'Newsletter subscription',
      message: `Explicit newsletter consent checked at ${new Date().toISOString()} — new departures and offers.`
    });
    if (error) return setState({ status: 'idle', error: 'We could not save your sign-up. Please try again in a moment.' });
    setState({ status: 'done', error: null });
  }

  return (
    <section id={id} aria-labelledby="newsletter-title" className="bg-mist-50 pb-16 lg:pb-24 scroll-mt-header-gap">
      <Container>
        <Reveal className="relative overflow-hidden rounded-panel bg-forest-900 text-white px-6 py-10 sm:px-10 lg:px-14 lg:py-14">
          <img src="/images/web/cta-mist-1600.webp" alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover opacity-25" loading="lazy" />
          <div className="absolute inset-0 bg-gradient-to-r from-forest-900 via-forest-900/90 to-forest-900/40" aria-hidden />
          <div className="relative grid lg:grid-cols-2 gap-8 items-center">
            <div>
              <div className="text-eyebrow font-bold uppercase text-sand-100">Newsletter</div>
              <h2 id="newsletter-title" className="serif mt-2 text-[30px] sm:text-[38px] leading-tight font-medium">New departures, first.</h2>
              <p className="mt-3 text-[15px] text-sand-100/80 max-w-md">One e-mail when new trails, dates and offers open. No spam — unsubscribe any time by replying.</p>
            </div>
            {state.status === 'done' ? (
              <div role="status" className="flex items-start gap-3 rounded-card bg-white/10 p-5">
                <CheckCircle2 className="text-mountain-100 shrink-0" aria-hidden />
                <div>
                  <div className="font-bold">You're on the list.</div>
                  <p className="text-[14px] text-sand-100/80 mt-1">We'll write to {email} when something new opens.</p>
                </div>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="min-w-0 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] gap-2.5">
                <label className="sr-only" htmlFor="nl-name">Your name</label>
                <input id="nl-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" className="w-full min-w-0 h-12 rounded-full bg-white px-5 text-[15px] text-charcoal placeholder:text-muted outline-none focus:ring-4 focus:ring-sky-500/40" />
                <label className="sr-only" htmlFor="nl-email">E-mail address</label>
                <input id="nl-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" className="w-full min-w-0 h-12 rounded-full bg-white px-5 text-[15px] text-charcoal placeholder:text-muted outline-none focus:ring-4 focus:ring-sky-500/40" />
                <button type="submit" disabled={state.status === 'busy'} className="btn btn-on-dark h-12 px-6 w-full sm:col-span-2 xl:col-span-1 xl:w-auto justify-center whitespace-nowrap">
                  {state.status === 'busy' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Mail size={16} aria-hidden />} Subscribe
                </button>
                <label className="sm:col-span-2 xl:col-span-3 flex items-start gap-2.5 text-[12.5px] text-sand-100/90 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={consented}
                    onChange={(e) => setConsented(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-white/40 accent-sand-100 shrink-0"
                  />
                  <span>
                    I opt in to receive trek departure and seasonal offer emails from Anthariksha Trekkers. No third-party sharing. Read our{' '}
                    <Link to="/privacy-policy" className="underline text-white">Privacy Policy</Link> or{' '}
                    <Link to="/unsubscribe" className="underline text-white">unsubscribe anytime</Link>.
                  </span>
                </label>
                {state.error && (
                  <p role="alert" className="sm:col-span-2 xl:col-span-3 text-[13.5px] font-semibold text-[#FFD2BF]">
                    {state.error}{' '}
                    {!supabaseEnabled && <a href={CONTACT.instagram} target="_blank" rel="noopener noreferrer" className="underline inline-flex items-center gap-1"><Instagram size={13} aria-hidden /> Instagram</a>}
                  </p>
                )}
              </form>
            )}
          </div>
        </Reveal>
      </Container>
    </section>
  );
}

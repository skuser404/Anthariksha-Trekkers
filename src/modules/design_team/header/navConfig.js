import {
  Home, Compass, MapPin, Mountain, BadgePercent, Users, Phone,
  Map as MapIcon, Landmark, Globe2, Star, Tent, CalendarDays, Trees, Plane, Footprints
} from 'lucide-react';
import { DEFAULT_SITE_SETTINGS, contactChannels } from '../../../lib/cms.js';

/**
 * Destination explorer views (src/modules/destination_discovery). `view` is read by
 * DestinationsRoutePage; the explorer itself lists the states and union territories
 * with listed trips or a state guide, and the countries, so individual states never
 * sit in the primary navigation.
 */
export const DESTINATION_MENU = [
  { key: 'india', label: 'Explore India', to: '/destinations?view=india', icon: MapIcon, description: 'Trekking regions across India' },
  { key: 'states', label: 'Indian States & Union Territories', to: '/destinations?view=india#states-and-uts', icon: Landmark, description: 'States with listed trips and state guides' },
  { key: 'international', label: 'International Destinations', to: '/destinations?view=international', icon: Globe2, description: 'Worldwide treks & custom global expeditions' },
  { key: 'popular', label: 'Popular Destinations', to: '/destinations?view=popular', icon: Star, description: 'Places with the most listed trips' }
];

export const EXPERIENCE_MENU = [
  { key: 'all', label: 'All Experiences', to: '/experiences', icon: Mountain, description: 'Every published trek and trip' },
  { key: 'treks', label: 'Treks & Trails', to: '/search?cat=trekking&country=in', icon: Footprints, description: 'Western Ghats and Himalayan treks' },
  { key: 'weekend', label: 'Weekend Departures', to: '/search?cat=explore&experience=weekend', icon: CalendarDays, description: 'One- and two-day trips' },
  { key: 'camping', label: 'Camping & Bonfires', to: '/search?cat=activities&activity=camping', icon: Tent, description: 'Nights under the stars' },
  { key: 'homestays', label: 'Homestays', to: '/search?cat=homestays', icon: Trees, description: 'Stays near the trailheads' },
  { key: 'international', label: 'International Expeditions', to: '/search?cat=international', icon: Plane, description: 'Planned around your dates' }
];

/**
 * Primary navigation — desktop header and mobile drawer. Every entry is a real
 * route (see app/AppRouter.jsx). Wishlist, Login / Register and Book a Trek sit
 * beside it as actions (MainHeader.jsx).
 */
export const PRIMARY_NAV = [
  { key: 'home', label: 'Home', to: '/', end: true, icon: Home },
  { key: 'explore', label: 'Explore', to: '/explore', icon: Compass },
  { key: 'destinations', label: 'Destinations', to: '/destinations', icon: MapPin, items: DESTINATION_MENU },
  { key: 'experiences', label: 'Experiences', to: '/experiences', icon: Mountain, items: EXPERIENCE_MENU },
  { key: 'offers', label: 'Offers', to: '/offers', icon: BadgePercent },
  { key: 'about', label: 'About Us', to: '/about', icon: Users },
  { key: 'contact', label: 'Contact', to: '/contact', icon: Phone }
];

export const BOOK_A_TREK = { label: 'Book a Trek', to: '/experiences' };

/** Flat list of the primary pages (footer "Navigate"). */
export const NAV_LINKS = PRIMARY_NAV.map(({ to, label, icon, end }) => ({ to, label, icon, end }));

/**
 * State guide pages. They stay in the footer and in the destination explorer,
 * not in the primary navigation.
 */
export const STATE_GUIDE_LINKS = [
  { to: '/tamil-nadu', label: 'Tamil Nadu' },
  { to: '/kerala', label: 'Kerala' },
  { to: '/maharashtra', label: 'Maharashtra' },
  { to: '/andhra-pradesh', label: 'Andhra Pradesh' }
];

// Static fallback derived from the one default in lib/cms.js. Inside components,
// prefer useContactChannels() so Website CMS → Site settings edits apply.
const DEFAULT_CHANNELS = contactChannels(DEFAULT_SITE_SETTINGS);
export const CONTACT = {
  phoneDisplay: DEFAULT_CHANNELS.phoneDisplay,
  phoneHref: DEFAULT_CHANNELS.phoneHref,
  whatsapp: DEFAULT_CHANNELS.whatsappHref,
  instagram: DEFAULT_CHANNELS.instagram
};

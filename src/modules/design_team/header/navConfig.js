import { Home, Compass, MapPin, Mountain, BadgePercent, Users, Phone } from 'lucide-react';
import { DEFAULT_SITE_SETTINGS, contactChannels } from '../../../lib/cms.js';

/** Primary navigation. Every entry is a real route (see app/AppRouter.jsx). */
export const NAV_LINKS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/destinations', label: 'Destinations', icon: MapPin },
  { to: '/tamil-nadu', label: 'Tamil Nadu', icon: MapPin },
  { to: '/kerala', label: 'Kerala', icon: MapPin },
  { to: '/maharashtra', label: 'Maharashtra', icon: MapPin },
  { to: '/andhra-pradesh', label: 'Andhra Pradesh', icon: MapPin },
  { to: '/experiences', label: 'Experiences', icon: Mountain },
  { to: '/offers', label: 'Offers', icon: BadgePercent },
  { to: '/about', label: 'About Us', icon: Users },
  { to: '/contact', label: 'Contact', icon: Phone }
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

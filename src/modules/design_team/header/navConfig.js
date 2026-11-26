import { Home, Compass, MapPin, Mountain, BadgePercent, Users, Phone } from 'lucide-react';

/** Primary navigation. Every entry is a real route (see app/AppRouter.jsx). */
export const NAV_LINKS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/destinations', label: 'Destinations', icon: MapPin },
  { to: '/experiences', label: 'Experiences', icon: Mountain },
  { to: '/offers', label: 'Offers', icon: BadgePercent },
  { to: '/about', label: 'About Us', icon: Users },
  { to: '/contact', label: 'Contact', icon: Phone }
];

export const CONTACT = {
  phoneDisplay: '+91 99027 04361',
  phoneHref: 'tel:+919902704361',
  whatsapp: 'https://wa.me/919902704361',
  instagram: 'https://www.instagram.com/anthariksha_trekkers/'
};

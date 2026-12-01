/** Icon components for social link icon keys (src/lib/socialLinks.js → SOCIAL_ICON_KEYS). */
import { Instagram, Youtube, Facebook, Linkedin, Phone, Mail, Globe, MessageCircle, MapPin, Twitter, Map as MapIcon } from 'lucide-react';

export const SOCIAL_ICONS = {
  instagram: Instagram,
  youtube: Youtube,
  whatsapp: MessageCircle,
  facebook: Facebook,
  linkedin: Linkedin,
  twitter: Twitter,
  phone: Phone,
  email: Mail,
  google: MapPin,
  website: Globe,
  map: MapIcon,
  globe: Globe,
  message: MessageCircle
};

export function socialIcon(key) {
  return SOCIAL_ICONS[key] || Globe;
}

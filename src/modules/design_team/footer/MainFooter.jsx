import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Instagram, Youtube, Facebook, Linkedin, Phone, Mail, Globe, MessageCircle, MapPin, Twitter } from 'lucide-react';
import { supabase, supabaseEnabled } from '../../../lib/supabase.js';
import TermsModal from '../../../components/TermsModal.jsx';
import { openCookieSettings } from '../../../lib/consent.js';
import { useSiteSettings } from '../../../lib/cms.js';
import BrandLogo from '../header/BrandLogo.jsx';
import { NAV_LINKS, CONTACT } from '../header/navConfig.js';
import { CATEGORIES } from '../search/categoryConfig.js';
import { Container } from '../../../design/primitives.jsx';

const ICONS = { instagram: Instagram, youtube: Youtube, whatsapp: MessageCircle, facebook: Facebook, linkedin: Linkedin, twitter: Twitter, phone: Phone, email: Mail, google: MapPin, website: Globe };

// Same static fallback as the original footer; admin edits in `social_links` win.
const STATIC_LINKS = [
  { platform: 'instagram', label: 'Instagram', url: CONTACT.instagram, handle: '@anthariksha_trekkers' },
  { platform: 'whatsapp', label: 'WhatsApp', url: CONTACT.whatsapp, handle: CONTACT.phoneDisplay },
  { platform: 'phone', label: 'Phone', url: CONTACT.phoneHref, handle: CONTACT.phoneDisplay },
  { platform: 'google', label: 'Google Business', url: 'https://share.google/ufuKbaOOrvE3GrxJg', handle: 'Anthariksha Trekkers' }
];

function useSocialLinks() {
  const [links, setLinks] = useState(STATIC_LINKS);
  useEffect(() => {
    if (!supabaseEnabled) return;
    let cancelled = false;
    supabase
      .from('social_links')
      .select('platform, label, url, handle, is_active, display_order')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .then(({ data, error }) => { if (!cancelled && !error && data?.length) setLinks(data); });
    return () => { cancelled = true; };
  }, []);
  return links;
}

export default function MainFooter() {
  const links = useSocialLinks();
  const settings = useSiteSettings();
  const [openKind, setOpenKind] = useState(null);
  const heading = 'text-eyebrow font-bold uppercase text-sand-100/75 mb-4';
  const link = 'text-[14.5px] text-white/85 hover:text-white underline-offset-4 hover:underline transition-colors outline-none focus-visible:underline';
  const waHref = settings.whatsapp_phone ? `https://wa.me/${settings.whatsapp_phone.replace(/\D/g, '')}` : CONTACT.whatsapp;
  const telHref = settings.support_phone ? `tel:${settings.support_phone.replace(/\s+/g, '')}` : CONTACT.phoneHref;

  return (
    <footer className="bg-forest-900 text-sand-100">
      <Container className="pt-16 lg:pt-20 pb-10">
        <div className="grid grid-cols-2 lg:grid-cols-12 gap-x-6 gap-y-10">
          <div className="col-span-2 lg:col-span-4">
            <BrandLogo tone="light" />
            <p className="serif italic mt-5 text-[22px] leading-snug text-white/90 max-w-xs">{settings.tagline}</p>
            <p className="mt-3 text-small text-white/75 max-w-sm">
              {settings.about_story}
            </p>
            <div className="mt-5 flex gap-2">
              <a href={waHref} target="_blank" rel="noopener noreferrer" className="btn btn-on-dark h-10 px-4 text-[13.5px]">
                <MessageCircle size={16} aria-hidden /> WhatsApp us
              </a>
              <a href={telHref} className="btn btn-outline-on-dark h-10 px-4 text-[13.5px]">
                <Phone size={16} aria-hidden /> Call
              </a>
            </div>
          </div>

          <nav aria-label="Footer — site" className="lg:col-span-2">
            <div className={heading}>Navigate</div>
            <ul className="space-y-2.5">
              {NAV_LINKS.map((l) => <li key={l.to}><Link to={l.to} className={link}>{l.label}</Link></li>)}
              <li><Link to="/packages" className={link}>Packages</Link></li>
              <li><Link to="/pricing" className={link}>Pricing</Link></li>
              <li><Link to="/gallery" className={link}>Gallery</Link></li>
              <li><Link to="/faq" className={link}>FAQ</Link></li>
              <li><Link to="/wishlist" className={link}>Wishlist</Link></li>
            </ul>
          </nav>

          <nav aria-label="Footer — categories" className="lg:col-span-2">
            <div className={heading}>Adventures</div>
            <ul className="space-y-2.5">
              {CATEGORIES.map((c) => (
                <li key={c.key}><Link to={`/?tab=${c.key}#search`} className={link}>{c.title}</Link></li>
              ))}
            </ul>
          </nav>

          <div className="col-span-2 lg:col-span-4">
            <div className={heading}>Get in touch</div>
            <ul className="space-y-2.5">
              {links.map((l) => {
                const Icon = ICONS[l.platform] || Globe;
                const external = l.url.startsWith('http');
                return (
                  <li key={l.platform + l.url}>
                    <a href={l.url} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined} className={`${link} inline-flex items-center gap-2.5`}>
                      <Icon size={16} className="text-mountain-100" aria-hidden /> {l.handle || l.label}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="mt-14 pt-6 border-t border-white/10 flex flex-col gap-6">
          <nav aria-label="Legal and privacy policies" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-white/80">
            <Link to="/privacy-policy" className="hover:text-white underline-offset-4 hover:underline">Privacy Policy</Link>
            <Link to="/terms-and-conditions" className="hover:text-white underline-offset-4 hover:underline">Terms &amp; Conditions</Link>
            <Link to="/refund-policy" className="hover:text-white underline-offset-4 hover:underline">Refund Policy</Link>
            <Link to="/cookie-policy" className="hover:text-white underline-offset-4 hover:underline">Cookie Policy</Link>
            <Link to="/data-protection" className="hover:text-white underline-offset-4 hover:underline">Data Protection</Link>
            <Link to="/subprocessors" className="hover:text-white underline-offset-4 hover:underline">Subprocessors</Link>
            <Link to="/account/privacy" className="hover:text-white underline-offset-4 hover:underline">Privacy Dashboard</Link>
            <Link to="/unsubscribe" className="hover:text-white underline-offset-4 hover:underline">Unsubscribe</Link>
            <button type="button" onClick={openCookieSettings} className="hover:text-white underline-offset-4 hover:underline outline-none focus-visible:underline">
              Cookie Settings
            </button>
            <button type="button" onClick={() => setOpenKind('safety')} className="hover:text-white underline-offset-4 hover:underline outline-none focus-visible:underline">
              Safety Guidelines
            </button>
          </nav>
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 text-[12.5px] text-white/70">
            <span>© {new Date().getFullYear()} Anthariksha Trekkers · Bangalore · Made with the mountains in mind.</span>
            <div className="flex flex-wrap gap-8">
              <div>
                <div className="text-[10.5px] uppercase tracking-[0.2em] text-sand-100/65">Designed by</div>
                <div className="serif text-[15px] text-sand-100/90 mt-1">G. Sunil Kumar</div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-sand-100/65">Cybersecurity &amp; Web Developer</div>
              </div>
              <div>
                <div className="text-[10.5px] uppercase tracking-[0.2em] text-sand-100/65">Alongside</div>
                <div className="serif text-[15px] text-sand-100/90 mt-1">Anushka</div>
                <div className="text-[10px] uppercase tracking-[0.2em] text-sand-100/65">Data Analytics &amp; AI</div>
              </div>
            </div>
          </div>
        </div>
      </Container>
      {openKind && <TermsModal kind={openKind} onClose={() => setOpenKind(null)} />}
    </footer>
  );
}

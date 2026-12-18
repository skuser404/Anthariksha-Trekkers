import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Phone, MessageCircle, ChevronDown, MapPin } from 'lucide-react';
import TermsModal from '../../../components/TermsModal.jsx';
import { openCookieSettings } from '../../../lib/consent.js';
import { useCms, useSiteSettings } from '../../../lib/cms.js';
import { useCatalog } from '../../../lib/catalog.js';
import { useCatalogueStates } from '../../../lib/catalogueStates.js';
import { resolveAdminManagedStates } from '../../../lib/stateAvailability.js';
import { useSocialLinks } from '../../../lib/useSocialLinks.js';
import { socialIcon } from '../../../lib/socialIcons.js';
import BrandLogo from '../header/BrandLogo.jsx';
import { NAV_LINKS, STATE_GUIDE_LINKS, CONTACT } from '../header/navConfig.js';
import { CATEGORIES } from '../search/categoryConfig.js';
import { Container } from '../../../design/primitives.jsx';
import { useSiteTheme } from '../../../lib/theme.js';
import { ThemeArtworkMotif, ThemeHeaderStrip } from '../../themes/ThemeIllustrations.jsx';
import { FestivalBandArt } from '../../themes/festival/ornaments.jsx';
import { festivalDesignById } from '../../../lib/festivalDesigns.js';
import { ORGANIZATION_IP_NOTICE } from '../../../config/ipNotice.js';

// Social links come from one source of truth (lib/useSocialLinks.js → public.social_links).

const FOOTER_INDIAN_STATES = [
  { label: 'Karnataka', to: '/destinations?place=in-ka' },
  { label: 'Kerala', to: '/kerala' },
  { label: 'Tamil Nadu', to: '/tamil-nadu' },
  { label: 'Maharashtra', to: '/maharashtra' },
  { label: 'Andhra Pradesh', to: '/andhra-pradesh' },
  { label: 'Telangana', to: '/contact?destination=Telangana#plan' },
  { label: 'Goa', to: '/destinations?place=in-ga' },
  { label: 'Himachal Pradesh', to: '/destinations?place=in-hp' },
  { label: 'Uttarakhand', to: '/destinations?place=in-uk' },
  { label: 'Rajasthan', to: '/contact?destination=Rajasthan#plan' },
  { label: 'Meghalaya', to: '/experiences/meghalaya' },
  { label: 'Sikkim', to: '/contact?destination=Sikkim#plan' }
];

export default function MainFooter() {
  const links = useSocialLinks();
  const settings = useSiteSettings();
  const { destinationsById, sectionsByKey } = useCms();
  const { experiences } = useCatalog();
  const catalogueStates = useCatalogueStates();
  const dynamicStates = useMemo(() => {
    const resolved = resolveAdminManagedStates({ experiences, destinationsById, sectionsByKey, catalogueStates });
    return resolved.map((st) => {
      const ref = FOOTER_INDIAN_STATES.find((f) => f.label === st.name);
      return { ...st, label: st.name, to: st.to || ref?.to || '/destinations' };
    });
  }, [experiences, destinationsById, sectionsByKey, catalogueStates]);
  const { currentTheme } = useSiteTheme();
  const exp = currentTheme?.experience || {};
  // Festival design: footer art strip on top and a festival-tinted background.
  const design = currentTheme?.slug && currentTheme.slug !== 'forest-standard' ? festivalDesignById(exp.festivalDesign) : null;
  const festivePalette = exp.palette || design?.palette || null;
  const [openKind, setOpenKind] = useState(null);
  const [statesOpenDesktop, setStatesOpenDesktop] = useState(false);
  const [statesOpenMobile, setStatesOpenMobile] = useState(false);
  const statesMenuRef = useRef(null);

  useEffect(() => {
    if (!statesOpenDesktop) return undefined;
    const onPointer = (e) => {
      if (statesMenuRef.current && !statesMenuRef.current.contains(e.target)) {
        setStatesOpenDesktop(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setStatesOpenDesktop(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [statesOpenDesktop]);

  const heading = 'text-eyebrow font-bold uppercase text-sand-100/75 mb-4';
  const link = 'text-[14.5px] text-white/85 hover:text-white underline-offset-4 hover:underline transition-colors outline-none focus-visible:underline';
  const waHref = settings.whatsapp_phone ? `https://wa.me/${settings.whatsapp_phone.replace(/\D/g, '')}` : CONTACT.whatsapp;
  const telHref = settings.support_phone ? `tel:${settings.support_phone.replace(/\s+/g, '')}` : CONTACT.phoneHref;

  return (
    <footer
      className={`relative overflow-hidden bg-forest-900 text-sand-100 ${design ? 'fx-footer' : ''}`}
      data-footer-variant={exp.footerVariant || 'standard'}
      data-footer-art={design ? design.footerArt : undefined}
    >
      <ThemeHeaderStrip variant={exp.headerVariant || 'standard'} />
      {design && design.footerArt && (
        <div className="pointer-events-none relative" aria-hidden="true">
          <FestivalBandArt kind={design.footerArt} pal={festivePalette} className="block" />
        </div>
      )}
      {currentTheme?.slug !== 'forest-standard' && exp.motif && exp.motif !== 'none' && (
        <div className="pointer-events-none absolute -right-10 -bottom-10 opacity-15" aria-hidden="true">
          <ThemeArtworkMotif motif={exp.motif} className="w-64 h-64 text-sand-100" />
        </div>
      )}
      <Container className={`relative ${design ? 'pt-8 lg:pt-12' : 'pt-16 lg:pt-20'} pb-24 md:pb-10`}>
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
              {STATE_GUIDE_LINKS.map((l) => <li key={l.to}><Link to={l.to} className={link}>{l.label}</Link></li>)}
              <li><Link to="/tamil-nadu/itineraries" className={link}>TN Itineraries</Link></li>
              <li><Link to="/kerala/itineraries" className={link}>Kerala Itineraries</Link></li>
              <li><Link to="/maharashtra/itineraries" className={link}>MH Itineraries</Link></li>
              <li><Link to="/andhra-pradesh/itineraries" className={link}>AP Itineraries</Link></li>
              <li><Link to="/homestays" className={link}>Homestays</Link></li>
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

          <div className="col-span-2 lg:col-span-4 space-y-6">
            {/* Indian States Dropdown (Desktop) + Accordion (Mobile) */}
            <div ref={statesMenuRef} className="relative" data-testid="footer-states-control">
              <div className={heading}>Indian States</div>

              {/* Mobile accordion button */}
              <div className="md:hidden">
                <button
                  type="button"
                  aria-expanded={statesOpenMobile}
                  aria-controls="footer-states-mobile-panel"
                  onClick={() => setStatesOpenMobile((v) => !v)}
                  className="glass-pill flex w-full items-center justify-between rounded-xl px-4 py-3 text-[13.5px] font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                    <span className="inline-flex items-center gap-2">
                      <MapPin size={15} className="text-sand-100" aria-hidden />
                      Select an Indian State ({dynamicStates.length})
                    </span>
                    <ChevronDown size={16} className={`transition-transform duration-200 ${statesOpenMobile ? 'rotate-180' : ''}`} aria-hidden />
                  </button>
                  {statesOpenMobile && (
                    <ul id="footer-states-mobile-panel" className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl border border-white/15 bg-black/30 p-3">
                      {dynamicStates.map((st) => (
                        <li key={st.label}>
                          <Link
                            to={st.to}
                            onClick={() => setStatesOpenMobile(false)}
                            className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium text-white/90 hover:bg-white/10 hover:text-white"
                          >
                            <span className="truncate">{st.label}</span>
                            {!st.available && (
                              <span className="shrink-0 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                                Currently Unavailable
                              </span>
                            )}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
              </div>

              {/* Desktop dropdown */}
              <div className="hidden md:block relative">
                <button
                  type="button"
                  aria-expanded={statesOpenDesktop}
                  aria-controls="footer-states-desktop-panel"
                  onClick={() => setStatesOpenDesktop((v) => !v)}
                  className="glass-pill flex w-full max-w-xs items-center justify-between rounded-xl px-4 py-2.5 text-[13.5px] font-semibold text-white hover:bg-white/25 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  <span className="inline-flex items-center gap-2">
                    <MapPin size={15} className="text-sand-100" aria-hidden />
                    Browse Indian States
                  </span>
                  <ChevronDown size={16} className={`transition-transform duration-200 ${statesOpenDesktop ? 'rotate-180' : ''}`} aria-hidden />
                </button>
                  {statesOpenDesktop && (
                    <div
                      id="footer-states-desktop-panel"
                      className="mt-2 w-full max-w-md rounded-2xl border border-white/20 bg-forest-950/95 backdrop-blur-xl p-3 shadow-modal"
                    >
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {dynamicStates.map((st) => (
                          <li key={st.label}>
                            <Link
                              to={st.to}
                              onClick={() => setStatesOpenDesktop(false)}
                              className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-white/90 hover:bg-white/15 hover:text-white transition-colors"
                            >
                              <span className="truncate">{st.label}</span>
                              {!st.available && (
                                <span className="shrink-0 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[9.5px] font-semibold text-amber-200">
                                  Currently Unavailable
                                </span>
                              )}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>
            </div>

            <div>
              <div className={heading}>Get in touch</div>
              <ul className="space-y-2.5">
                {links.map((l) => {
                  const Icon = socialIcon(l.icon);
                  const external = l.external;
                  return (
                    <li key={l.platform + l.url}>
                      <a href={l.url} target={external ? '_blank' : undefined} rel={external ? 'noopener noreferrer' : undefined} className={`${link} inline-flex items-center gap-2.5`} data-testid="footer-social-link">
                        <Icon size={16} className="text-mountain-100" aria-hidden /> {l.handle || l.label}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-14 pt-6 border-t border-white/10 flex flex-col gap-6">
          <nav aria-label="Legal and privacy policies" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-white/80">
            <Link to="/privacy-policy" className="hover:text-white underline-offset-4 hover:underline">Privacy Policy</Link>
            <Link to="/terms-and-conditions" className="hover:text-white underline-offset-4 hover:underline">Terms &amp; Conditions</Link>
            <Link to="/cancellation-refund-policy" className="hover:text-white underline-offset-4 hover:underline">Cancellation &amp; Refund Policy</Link>
            <Link to="/booking-policy" className="hover:text-white underline-offset-4 hover:underline">Booking Policy</Link>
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
            <div>
              {exp.footerNote && currentTheme?.slug !== 'forest-standard' && (
                <div className="mb-1.5 font-semibold text-sand-100/95">{exp.footerNote}</div>
              )}
              <span>© {new Date().getFullYear()} Anthariksha Trekkers · Bangalore · Made with the mountains in mind.</span>
              <p data-testid="footer-ip-notice" className="mt-2 max-w-2xl text-[11.5px] leading-relaxed text-white/60">
                {ORGANIZATION_IP_NOTICE.fullNotice}
              </p>
            </div>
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

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar, Image as ImageIcon, Share2, Tag, Megaphone, FileText,
  Camera, ChevronLeft, LogOut, ClipboardList, Activity, ShieldAlert,
  Layers, Sparkles, Mail, ShieldCheck, LayoutDashboard, Palette,
  GitPullRequest, Cloud, Database, HardDrive, Users, Ticket,
  TrendingUp, Lock, KeyRound, Search, Menu, X, Globe, Star, UsersRound, Compass,
  MapPin, Flag, BedDouble, PackagePlus, ListChecks, BarChart3, MessageCircle, Award,
  Bell, RefreshCw, CheckCheck, AlertTriangle
} from 'lucide-react';
import { supabase, supabaseEnabled } from '../lib/supabase.js';
import { formatPaise } from '../lib/pricing.js';
import { EXECUTIVE_KPI_DEFS, validateDateRange, formatKpiValue } from '../lib/executiveKpis.js';
import { runClientSystemHealthChecks, formatHealthBadge } from '../lib/systemHealth.js';
import { deriveOperationalAlerts, severityBadgeClass } from '../lib/adminAlerts.js';
import { ToastHost } from './editors/_shared.jsx';
import { AdminControlProvider, useAdminControl } from './adminSessionContext.jsx';

import RecoveryCodesGate from './iam/RecoveryCodesGate.jsx';

const PriceEditor = lazy(() => import('./editors/PriceEditor.jsx'));
const ItineraryEditor = lazy(() => import('./editors/ItineraryEditor.jsx'));
const TrekManagementView = lazy(() => import('./modules/TrekManagementView.jsx'));
const ImageManager = lazy(() => import('./editors/ImageManager.jsx'));
const GalleryManager = lazy(() => import('./editors/GalleryManager.jsx'));
const SocialLinksEditor = lazy(() => import('./editors/SocialLinksEditor.jsx'));
const AnnouncementManager = lazy(() => import('./editors/AnnouncementManager.jsx'));
const TermsEditor = lazy(() => import('./editors/TermsEditor.jsx'));
const TrekGuidelinesEditor = lazy(() => import('./editors/TrekGuidelinesEditor.jsx'));
const BookingsView = lazy(() => import('./editors/BookingsView.jsx'));
const CategoryManager = lazy(() => import('./editors/CategoryManager.jsx'));
const PlanningRequestsView = lazy(() => import('./editors/PlanningRequestsView.jsx'));
const MessagesView = lazy(() => import('./editors/MessagesView.jsx'));
const PrivacyComplianceView = lazy(() => import('./editors/PrivacyComplianceView.jsx'));
const ReviewModerationView = lazy(() => import('./editors/ReviewModerationView.jsx'));
const GroupPicturesManager = lazy(() => import('./editors/GroupPicturesManager.jsx'));
const TamilNaduTourismView = lazy(() => import('./editors/TamilNaduTourismView.jsx'));
const IamCenter = lazy(() => import('./iam/IamCenter.jsx'));

const VisualPageBuilderView = lazy(() => import('./modules/EnterpriseCmsViews.jsx').then((m) => ({ default: m.VisualPageBuilderView })));
const UnifiedCmsManagerView = lazy(() => import('./modules/EnterpriseCmsViews.jsx').then((m) => ({ default: m.UnifiedCmsManagerView })));
const MediaLibraryView = lazy(() => import('./modules/EnterpriseCmsViews.jsx').then((m) => ({ default: m.MediaLibraryView })));
const ThemeStudioView = lazy(() => import('./modules/ThemeStudioView.jsx'));
const RevisionsAndApprovalsView = lazy(() => import('./modules/RevisionsApprovalsView.jsx'));
const SecurityOperationsView = lazy(() => import('./modules/SecurityOperationsView.jsx'));
const EmailSmtpView = lazy(() => import('./modules/EmailSmtpView.jsx'));
const CloudAndBackupView = lazy(() => import('./modules/CloudAndBackupView.jsx'));
const BusinessFinanceView = lazy(() => import('./modules/BusinessFinanceView.jsx'));
const TicketBookingManagementView = lazy(() => import('./modules/TicketBookingManagementView.jsx'));
const GroupUpdatesView = lazy(() => import('./modules/GroupUpdatesView.jsx'));
const EmailConfigurationView = lazy(() => import('./modules/EmailConfigurationView.jsx'));
const TrekLeadManagementView = lazy(() => import('./modules/TrekLeadManagementView.jsx'));
const CollectionMonitoringView = lazy(() => import('./modules/CollectionMonitoringView.jsx'));
const CouponManagerView = lazy(() => import('./modules/CouponManagerView.jsx'));
const StateManagerView = lazy(() => import('./modules/StateManagerView.jsx'));
const CampaignManagerView = lazy(() => import('./modules/CampaignManagerView.jsx'));
const HomestayManagerView = lazy(() => import('./modules/HomestayManagerView.jsx'));
const TrekExtrasView = lazy(() => import('./modules/TrekExtrasView.jsx'));
const TripStatusView = lazy(() => import('./modules/TripStatusView.jsx'));
const CatalogueImportView = lazy(() => import('./modules/CatalogueImportView.jsx'));
const WhatsAppCommunicationView = lazy(() => import('./modules/WhatsAppCommunicationView.jsx'));
const OperationsReportsView = lazy(() => import('./modules/OperationsReportsView.jsx'));
const CertificateManagementView = lazy(() => import('./modules/CertificateManagementView.jsx'));

let adminStatsSeq = 0;

const NAV_GROUPS = [
  {
    group: 'Control Centre',
    items: [
      { id: 'overview',      cap: 'overview',     icon: LayoutDashboard, title: 'Overview',               desc: 'Live operational metrics & workspace hub.',          accent: 'from-ember/30 to-ember/5' },
      { id: 'revisions',     cap: 'revisions',    icon: GitPullRequest,  title: 'Revisions & Approvals',  desc: 'Draft diffs, dual approvals & snapshot rollback.',    accent: 'from-amber-400/30 to-amber-400/5' }
    ]
  },
  {
    group: 'Operations, Trek Leads & Comms',
    items: [
      { id: 'ticketing',     cap: 'bookings',     icon: Ticket,          title: 'Ticket & Booking Management', desc: 'Enquiries, manual tickets, payments, PDFs, completions & refunds.', accent: 'from-ember/30 to-ember/5' },
      { id: 'bookings',      cap: 'bookings',     icon: ClipboardList,   title: 'Bookings & Enquiries',        desc: 'Track customer bookings & statuses.',                 accent: 'from-violet-400/30 to-violet-400/5' },
      { id: 'planning',      cap: 'planning',     icon: Sparkles,        title: 'Planning Requests',           desc: 'Custom trip requests from search & planners.',        accent: 'from-ember/30 to-ember/5' },
      { id: 'trek_leads',    cap: 'bookings',     icon: UsersRound,      title: 'Trek Leads, Pickups & Buses', desc: 'Multi-lead access, pickup points, sheets, permits & support.', accent: 'from-sky-400/30 to-sky-400/5' },
      { id: 'whatsapp_comms',cap: 'bookings',     icon: MessageCircle,   title: 'WhatsApp & Comms Hub',        desc: 'Central WhatsApp config, 32 safe templates & channel log.', accent: 'from-emerald-400/30 to-emerald-400/5' },
      { id: 'group_updates', cap: 'bookings',     icon: Mail,            title: 'Group Updates & Comms',       desc: 'Excel/CSV import, templates, multi-lead mail & retries.', accent: 'from-emerald-400/30 to-emerald-400/5' },
      { id: 'messages',      cap: 'messages',     icon: Mail,            title: 'Contact Messages',            desc: 'Website contact inbox & newsletter signups.',         accent: 'from-cyan-400/30 to-cyan-400/5' }
    ]
  },
  {
    group: 'Reviews, Certificates & Media',
    items: [
      { id: 'reviews',       cap: 'reviews',      icon: Star,            title: 'Reviews & Ratings',      desc: 'Moderate booking-verified reviews & consent.',       accent: 'from-amber-400/30 to-amber-400/5' },
      { id: 'certificates',  cap: 'reviews',      icon: Award,           title: 'Certificate Automation', desc: 'Approve batches, verify spelling & export Colab.',   accent: 'from-emerald-400/30 to-emerald-400/5' },
      { id: 'group_pictures',cap: 'group_pictures',icon: UsersRound,     title: 'Group Pictures',         desc: 'Private trek group photos with consent workflow.',   accent: 'from-sky-400/30 to-sky-400/5' },
      { id: 'gallery',       cap: 'cms',          icon: Camera,          title: 'Gallery Manager',        desc: 'Reorder, add, or hide gallery frames & videos.',      accent: 'from-rose-400/30 to-rose-400/5' },
      { id: 'media_library', cap: 'media',        icon: ImageIcon,       title: 'Media Library',          desc: 'Cloud storage uploads, validation & bucket URLs.',    accent: 'from-amber-400/30 to-amber-400/5' }
    ]
  },
  {
    group: 'Customers, Finance & Coupons',
    items: [
      { id: 'customers',     cap: 'customers',    icon: Users,           title: 'Customers',                desc: 'Registered accounts & profile statuses.',             accent: 'from-sky-400/30 to-sky-400/5' },
      { id: 'collections',   cap: 'finance',      icon: TrendingUp,      title: 'Collection Monitoring',    desc: 'Verify Cash/UPI lead collections, reconciliation & exports.', accent: 'from-amber-400/30 to-amber-400/5' },
      { id: 'ops_reports',   cap: 'finance',      icon: BarChart3,       title: 'Operations Reports & CSV', desc: 'Revenue, outstanding, departures, coupons, refunds & CSV export.', accent: 'from-sky-400/30 to-sky-400/5' },
      { id: 'finance',       cap: 'finance',      icon: TrendingUp,      title: 'Finance & Audit',          desc: 'Revenue snapshots & coupon redemptions (read-only).', accent: 'from-amber-400/30 to-amber-400/5' },
      { id: 'coupons',       cap: 'coupons',      icon: Ticket,          title: 'Coupons',                  desc: 'Server-validated coupon rules & limits.',             accent: 'from-emerald-400/30 to-emerald-400/5' }
    ]
  },
  {
    group: 'Trek & Travel Catalog',
    items: [
      { id: 'treks',         cap: 'treks',        icon: Compass,         title: 'Trek Management',        desc: 'All public treks, circuits, international & stays.', accent: 'from-moss/30 to-moss/5' },
      { id: 'trip_status',   cap: 'treks',        icon: ListChecks,      title: 'Trip Status',            desc: 'Draft, review, publish, booking open, Coming Soon.',   accent: 'from-moss/30 to-moss/5' },
      { id: 'catalogue_import', cap: 'treks',     icon: Database,        title: 'Research Bulk Import',   desc: 'Validate CSV/XLSX research, import drafts & rollback.',accent: 'from-sky-400/30 to-sky-400/5' },
      { id: 'prices',        cap: 'pricing',      icon: Tag,             title: 'Trip Price Editor',      desc: 'Available, Closed & Coming Soon tariffs + history.',  accent: 'from-emerald-400/30 to-emerald-400/5' },
      { id: 'itinerary',     cap: 'itineraries',  icon: Calendar,        title: 'Itinerary Editor',       desc: 'Edit all public trips, day plans, safety & permits.', accent: 'from-ember/30 to-ember/5' },
      { id: 'trek_extras',   cap: 'trek_extras',  icon: PackagePlus,     title: 'Trip Extras',            desc: 'Optional add-ons: included or charged separately.',   accent: 'from-amber-400/30 to-amber-400/5' },
      { id: 'states',        cap: 'states',       icon: MapPin,          title: 'States & Regions',       desc: 'Enable, hide or mark states Currently Unavailable.',  accent: 'from-teal-400/30 to-teal-400/5' },
      { id: 'campaigns',     cap: 'campaigns',    icon: Flag,            title: 'Seasonal Campaigns',     desc: 'Offers, banners, dates, promo prices & coupons.',     accent: 'from-fuchsia-400/30 to-fuchsia-400/5' },
      { id: 'homestays',     cap: 'homestays',    icon: BedDouble,       title: 'Homestays',              desc: 'Homestay listings, prices, photos & availability.',   accent: 'from-moss/30 to-moss/5' },
      { id: 'images',        cap: 'media',        icon: ImageIcon,       title: 'Trek Image Manager',     desc: 'Swap card / hero photos via Drive or URLs.',          accent: 'from-amber-400/30 to-amber-400/5' },
      { id: 'categories',    cap: 'cms',          icon: Layers,          title: 'Search Categories',      desc: 'Tabs in the homepage search widget.',                 accent: 'from-teal-400/30 to-teal-400/5' },
      { id: 'guidelines',    cap: 'cms',          icon: ShieldAlert,     title: 'Trek Guidelines',        desc: "General + per-trek Do's & Don'ts, lunchbox rule.",    accent: 'from-emerald-400/30 to-emerald-400/5' }
    ]
  },
  {
    group: 'Website Design & Content',
    items: [
      { id: 'page_builder',  cap: 'page_builder', icon: Layers,          title: 'Visual Page Builder',    desc: 'Select page sections, reorder layouts & preview.',    accent: 'from-sky-400/30 to-sky-400/5' },
      { id: 'website_cms',   cap: 'cms',          icon: Globe,           title: 'Website CMS & Settings', desc: 'Site settings, destinations, reviews, FAQs & offers.',accent: 'from-emerald-400/30 to-emerald-400/5' },
      { id: 'tamil_nadu',    cap: 'cms',          icon: Globe,           title: 'State Tourism (TN, KL, MH & AP)',desc: 'TN, KL, MH & Andhra Pradesh hubs & itineraries.',   accent: 'from-emerald-400/30 to-emerald-400/5' },
      { id: 'themes',        cap: 'themes',       icon: Palette,         title: 'Theme Studio',           desc: 'Festival & seasonal themes with CSS sanitization.',   accent: 'from-fuchsia-400/30 to-fuchsia-400/5' },
      { id: 'announcements', cap: 'cms',          icon: Megaphone,       title: 'Announcements',          desc: 'Banner messages + monsoon notices + campaigns.',      accent: 'from-rose-400/30 to-rose-400/5' },
      { id: 'social',        cap: 'settings',     icon: Share2,          title: 'Social Media Links',     desc: 'Instagram · LinkedIn · WhatsApp · phone · Google Business.', accent: 'from-sky-400/30 to-sky-400/5' }
    ]
  },
  {
    group: 'Security, Privacy & Legal',
    items: [
      { id: 'security',      cap: 'security',     icon: Lock,            title: 'Security Centre & SOC',  desc: 'Zero Trust posture, session revoke & incidents.',     accent: 'from-red-400/30 to-red-400/5' },
      { id: 'iam',           cap: 'iam',          icon: UsersRound,      title: 'Identity & Access',      desc: 'Members, invitations, roles, MFA, sessions & audit.',  accent: 'from-sky-400/30 to-sky-400/5' },
      { id: 'roles',         cap: 'roles',        icon: KeyRound,        title: 'Roles & Audit Logs',     desc: 'Legacy role view & immutable audit trail.',           accent: 'from-amber-400/30 to-amber-400/5' },
      { id: 'privacy',       cap: 'privacy',      icon: ShieldCheck,     title: 'Privacy & Compliance',   desc: 'DSRs, legal acceptances, marketing & guardians.',     accent: 'from-emerald-400/30 to-emerald-400/5' },
      { id: 'terms',         cap: 'cms',          icon: FileText,        title: 'Legal & Policy Docs',    desc: 'Policies · Privacy · Cancellation · Safety.',         accent: 'from-indigo-400/30 to-indigo-400/5' }
    ]
  },
  {
    group: 'Infrastructure, Email & Backups',
    items: [
      { id: 'email',         cap: 'email',        icon: Mail,            title: 'Email & SMTP',           desc: 'Secret-masked SMTP, templates & Edge test.',          accent: 'from-sky-400/30 to-sky-400/5' },
      { id: 'email_config',  cap: 'email',        icon: ShieldCheck,     title: 'Email Configuration',    desc: 'Owner-only verified sender identities & OAuth guidance.', accent: 'from-emerald-400/30 to-emerald-400/5' },
      { id: 'cloud',         cap: 'cloud',        icon: Cloud,           title: 'Cloud & Database',       desc: 'Active provider health & live Postgres inventory.',   accent: 'from-cyan-400/30 to-cyan-400/5' },
      { id: 'migration',     cap: 'migration',    icon: Database,        title: 'Migration Centre',       desc: 'AWS / GCP / Azure dry-run readiness & rollback.',     accent: 'from-violet-400/30 to-violet-400/5' },
      { id: 'backup',        cap: 'backup',       icon: HardDrive,       title: 'Backup & Recovery',      desc: 'RPO/RTO policies & SHA-256 verified exports.',        accent: 'from-emerald-400/30 to-emerald-400/5' }
    ]
  }
];

const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

const VIEWS = {
  page_builder:  VisualPageBuilderView,
  website_cms:   UnifiedCmsManagerView,
  tamil_nadu:    TamilNaduTourismView,
  themes:        ThemeStudioView,
  media_library: MediaLibraryView,
  revisions:     RevisionsAndApprovalsView,
  itinerary:     ItineraryEditor,
  treks:         TrekManagementView,
  images:        ImageManager,
  social:        SocialLinksEditor,
  prices:        PriceEditor,
  announcements: AnnouncementManager,
  terms:         TermsEditor,
  gallery:       GalleryManager,
  reviews:       ReviewModerationView,
  certificates:  CertificateManagementView,
  group_pictures: GroupPicturesManager,
  guidelines:    TrekGuidelinesEditor,
  bookings:      BookingsView,
  ticketing:     TicketBookingManagementView,
  whatsapp_comms:WhatsAppCommunicationView,
  group_updates: GroupUpdatesView,
  trek_leads:    TrekLeadManagementView,
  collections:   CollectionMonitoringView,
  ops_reports:   OperationsReportsView,
  planning:      PlanningRequestsView,
  categories:    CategoryManager,
  messages:      MessagesView,
  privacy:       PrivacyComplianceView,
  customers:     () => <BusinessFinanceView initialTab="customers" />,
  coupons:       CouponManagerView,
  states:        StateManagerView,
  campaigns:     CampaignManagerView,
  homestays:     HomestayManagerView,
  trek_extras:      TrekExtrasView,
  trip_status:      TripStatusView,
  catalogue_import: CatalogueImportView,
  finance:       () => <BusinessFinanceView initialTab="finance" />,
  security:      () => <SecurityOperationsView initialTab="soc" />,
  roles:         () => <SecurityOperationsView initialTab="roles" />,
  iam:           IamCenter,
  email:         EmailSmtpView,
  email_config:  EmailConfigurationView,
  cloud:         () => <CloudAndBackupView initialTab="cloud" />,
  migration:     () => <CloudAndBackupView initialTab="migration" />,
  backup:        () => <CloudAndBackupView initialTab="backup" />
};

export default function AdminDashboard({ user, assignment, access, sessionInfo }) {
  return (
    <AdminControlProvider user={user} assignment={assignment} access={access} sessionInfo={sessionInfo}>
      <RecoveryCodesGate>
        <DashboardShell user={user} />
      </RecoveryCodesGate>
    </AdminControlProvider>
  );
}

function DashboardShell({ user }) {
  const { roleKey, canAccess, isRootPrivileged, requestStepUp, clearPrivilegedSession, signOut } = useAdminControl();
  const [section, setSection] = useState('overview');
  const [filterText, setFilterText] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mainRef = useRef(null);

  const visibleGroups = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    return NAV_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter(
        (it) =>
          canAccess(it.cap) &&
          (!q || it.title.toLowerCase().includes(q) || it.desc.toLowerCase().includes(q))
      )
    })).filter((g) => g.items.length > 0);
  }, [canAccess, filterText]);

  const active = ALL_ITEMS.find((c) => c.id === section) || ALL_ITEMS[0];
  const ActiveView = section !== 'overview' ? VIEWS[section] : null;

  useEffect(() => {
    // Scroll only the independent main workspace container; never move the sidebar or window.
    mainRef.current?.scrollTo({ top: 0 });
  }, [section]);

  return (
    <div
      data-testid="admin-shell"
      className="h-screen h-[100dvh] bg-base text-cream flex flex-col overflow-hidden"
    >
      <ToastHost />

      {/* Top Enterprise Control Header (pinned outside both scroll containers) */}
      <header className="shrink-0 z-50 bg-base/95 backdrop-blur-xl border-b border-cream/10">
        <div className="px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen((o) => !o)}
              className="lg:hidden h-9 w-9 rounded-full bg-cream/10 grid place-items-center text-cream"
              aria-label="Toggle admin navigation"
            >
              {mobileNavOpen ? <X size={17} /> : <Menu size={17} />}
            </button>
            {section !== 'overview' ? (
              <button
                onClick={() => setSection('overview')}
                className="h-9 w-9 rounded-full bg-cream/10 hover:bg-ember hover:text-cream grid place-items-center transition-colors flex-shrink-0"
                aria-label="Back to overview"
              >
                <ChevronLeft size={18} />
              </button>
            ) : (
              <img src="/images/logo.png" alt="Anthariksha" className="h-9 w-9 rounded-full ring-1 ring-cream/15" />
            )}
            <div className="min-w-0">
              <div className="eyebrow text-ember text-[10px]">Enterprise Control Centre · {roleKey.replace(/_/g, ' ')}</div>
              <div className="serif text-base lg:text-lg truncate">
                {active ? active.title : 'Anthariksha Trekkers'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-shrink-0">
            <button
              type="button"
              onClick={() => (isRootPrivileged ? clearPrivilegedSession() : requestStepUp('root_panel').catch(() => {}))}
              className={`hidden sm:inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-colors ${
                isRootPrivileged
                  ? 'border-moss/50 bg-moss/15 text-moss'
                  : 'border-cream/15 text-cream/70 hover:border-ember'
              }`}
            >
              {isRootPrivileged ? <KeyRound size={12} /> : <Lock size={12} />}
              {isRootPrivileged ? 'Root Unlocked' : 'Step-Up Root'}
            </button>

            <div className="hidden md:block text-xs text-cream/55">{user.email}</div>
            <button
              onClick={() => signOut()}
              className="inline-flex items-center gap-2 text-xs px-3 py-1.5 rounded-full border border-cream/15 hover:border-ember hover:text-ember transition-colors"
              title="Sign out"
            >
              <LogOut size={13} />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Mobile drawer backdrop */}
        {mobileNavOpen && (
          <button
            type="button"
            aria-label="Close admin navigation"
            onClick={() => setMobileNavOpen(false)}
            className="lg:hidden absolute inset-0 z-30 bg-black/55 cursor-default"
          />
        )}

        {/* Responsive Sidebar — header/filter stay pinned; nav list scrolls independently */}
        <aside
          data-testid="admin-sidebar"
          className={`${
            mobileNavOpen ? 'absolute inset-y-0 left-0 z-40 flex shadow-2xl' : 'hidden lg:flex'
          } flex-col min-h-0 h-full w-72 max-w-[85vw] shrink-0 border-r border-cream/10 bg-base overflow-hidden`}
        >
          <div className="shrink-0 p-4 pb-3 border-b border-cream/10">
            <div className="px-1 mb-2.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-cream/55">
              Control Centre
            </div>
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-cream/40" />
              <input
                type="search"
                placeholder="Filter modules…"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className="w-full rounded-full border border-cream/15 bg-cream/[0.04] pl-8 pr-3 py-1.5 text-xs text-cream placeholder:text-cream/40 outline-none focus:border-ember"
              />
            </div>
          </div>

          <nav
            data-testid="admin-sidebar-nav"
            data-lenis-prevent
            aria-label="Control Centre Sections"
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3 pb-8 space-y-5"
          >
            {visibleGroups.map((g) => (
              <div key={g.group}>
                <div className="px-2 mb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-cream/45">
                  {g.group}
                </div>
                <ul className="space-y-0.5">
                  {g.items.map((it) => {
                    const Icon = it.icon;
                    const on = section === it.id;
                    return (
                      <li key={it.id}>
                        <button
                          type="button"
                          onClick={() => { setSection(it.id); setMobileNavOpen(false); }}
                          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition-colors ${
                            on
                              ? 'bg-ember text-cream font-semibold'
                              : 'text-cream/75 hover:bg-cream/[0.06] hover:text-cream'
                          }`}
                        >
                          <Icon size={15} className="shrink-0" />
                          <span className="truncate">{it.title}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </aside>

        {/* Main Workspace — independent vertical scroll container */}
        <main
          ref={mainRef}
          data-testid="admin-main"
          data-lenis-prevent
          className="flex-1 min-h-0 min-w-0 h-full overflow-y-auto overflow-x-hidden overscroll-contain px-5 sm:px-8 lg:px-10 py-8 lg:py-10 pb-14"
        >
          <AnimatePresence mode="wait">
            {section === 'overview' && (
              <motion.div
                key="overview"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.3 }}
              >
                <div className="mb-10">
                  <h1 className="serif text-3xl sm:text-4xl lg:text-5xl tracking-tight font-medium">
                    Welcome back, <em className="italic text-ember">{(user.email || 'admin').split('@')[0]}</em>.
                  </h1>
                  <p className="mt-3 text-cream/60 text-sm max-w-2xl">
                    Manage public pages, trek catalogue, pricing, festival themes, server-side revisions, approvals, RBAC security, SMTP, backups, and cloud portability from one central platform.
                  </p>
                </div>

                <LiveStatsRow onOpenSection={setSection} />

                <div className="space-y-10">
                  {visibleGroups.filter((g) => g.group !== 'Control Centre').map((g) => (
                    <section key={g.group}>
                      <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-cream/50 mb-4">{g.group}</h2>
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-5">
                        {g.items.map((c, i) => (
                          <AdminCard key={c.id} card={c} index={i} onOpen={() => setSection(c.id)} />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              </motion.div>
            )}

            {section !== 'overview' && ActiveView && (
              <motion.div
                key={section}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.3 }}
              >
                <Suspense fallback={<div role="status" className="py-16 text-center text-sm text-cream/60">Loading module…</div>}>
                  <ActiveView />
                </Suspense>
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

function LiveStatsRow({ onOpenSection = () => {} }) {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [trekFilter, setTrekFilter] = useState('');
  const [execState, setExecState] = useState({ data: null, missing: false, error: '' });
  const [healthReport, setHealthReport] = useState({ overall: 'not_verified', checks: [], checkedAt: null, loading: true });
  const [staffNotices, setStaffNotices] = useState({ rows: [], rpcAvailable: false });
  const [markingRead, setMarkingRead] = useState(false);
  const [stats, setStats] = useState({
    treks: { count: null, active: null },
    bookings: { count: null, recent: null },
    reviews: { pending: null, approved: null },
    groupPhotos: [],
    openIncidents: null,
    lastBackupAt: null,
    upcomingDepartures: null,
    gallery: null,
    announcements: null,
    summary: null,
    recentAudit: []
  });

  async function runHealthProbe() {
    setHealthReport((prev) => ({ ...prev, loading: true }));
    try {
      const report = await runClientSystemHealthChecks({
        client: supabase,
        isConfigured: supabaseEnabled,
        supabaseUrl: import.meta.env.VITE_SUPABASE_URL || '',
        anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
        hasAdminSession: true,
      });
      setHealthReport({ ...report, loading: false });
    } catch {
      setHealthReport({ overall: 'unavailable', checks: [], checkedAt: new Date().toISOString(), loading: false });
    }
  }

  async function load() {
    const dr = validateDateRange(fromDate, toDate);
    const [
      treksAll, treksLive,
      bookingsAll, bookingsToday,
      galleryActive,
      annActive,
      pendingRevRes, approvedRevRes,
      groupPhotosRes,
      incidentsRes,
      healthSnapRpc,
      staffNoticesRpc,
      summaryRpc,
      execRpc,
      auditRes
    ] = await Promise.all([
      supabase.from('treks').select('id', { count: 'exact', head: true }),
      supabase.from('treks').select('id', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('bookings').select('id', { count: 'exact', head: true }),
      supabase.from('bookings').select('id', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - 86400000).toISOString()),
      supabase.from('gallery_images').select('id', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('announcements').select('id', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('testimonials').select('id', { count: 'exact', head: true }).eq('moderation_status', 'pending').then((r) => r, () => ({ count: null, error: true })),
      supabase.from('testimonials').select('id', { count: 'exact', head: true }).eq('moderation_status', 'approved').then((r) => r, () => ({ count: null, error: true })),
      supabase.from('trek_group_pictures').select('id, trek_id, batch_id, moderation_status, consent_status, publication_status, created_at').order('created_at', { ascending: false }).limit(5).then((r) => r, () => ({ data: [], error: true })),
      supabase.from('security_incidents').select('id', { count: 'exact', head: true }).neq('stage', 'closed').then((r) => r, () => ({ count: null, error: true })),
      supabase.rpc('admin_system_health_snapshot').then((r) => r, () => ({ data: null, error: true })),
      supabase.rpc('admin_list_staff_notifications', { p_unread_only: false, p_limit: 20 }).then((r) => r, () => ({ data: null, error: true })),
      supabase.rpc('admin_dashboard_summary').then((r) => r, () => ({ data: null, error: true })),
      dr.ok
        ? supabase.rpc('admin_executive_dashboard_kpis', {
            p_from: fromDate || null,
            p_to: toDate || null,
            p_trek_id: trekFilter.trim() || null,
            p_departure_id: null,
          }).then((r) => r, (e) => ({ data: null, error: e }))
        : Promise.resolve({ data: null, error: { message: dr.error } }),
      supabase.from('audit_log').select('id, action, entity, created_at').order('created_at', { ascending: false }).limit(5).then((r) => r, () => ({ data: [] }))
    ]);
    const execErr = execRpc?.error;
    const isExecMissing = Boolean(execErr && (execErr.code === '42883' || execErr.code === 'PGRST202' || /could not find the function/i.test(execErr.message || '')));
    setExecState({
      data: !execErr && execRpc?.data?.ok ? execRpc.data : null,
      missing: isExecMissing,
      error: !dr.ok ? dr.error : (!isExecMissing && execErr ? String(execErr.message || 'Executive KPIs unavailable') : ''),
    });
    const snap = healthSnapRpc && !healthSnapRpc.error && healthSnapRpc.data?.ok ? healthSnapRpc.data : null;
    const noticesOk = Boolean(staffNoticesRpc && !staffNoticesRpc.error && Array.isArray(staffNoticesRpc.data));
    setStaffNotices({ rows: noticesOk ? staffNoticesRpc.data : [], rpcAvailable: noticesOk });
    setStats({
      treks: { count: treksAll.count, active: treksLive.count },
      bookings: { count: bookingsAll.count, recent: bookingsToday.count },
      reviews: {
        pending: snap?.pending_reviews ?? (pendingRevRes && !pendingRevRes.error ? pendingRevRes.count : null),
        approved: snap?.approved_reviews ?? (approvedRevRes && !approvedRevRes.error ? approvedRevRes.count : null),
      },
      groupPhotos: Array.isArray(groupPhotosRes?.data) ? groupPhotosRes.data : [],
      openIncidents: snap?.open_security_incidents ?? (incidentsRes && !incidentsRes.error ? incidentsRes.count : null),
      lastBackupAt: snap?.last_backup_at || null,
      upcomingDepartures: snap?.upcoming_departures_30d ?? null,
      gallery: galleryActive.count,
      announcements: annActive.count,
      summary: summaryRpc && !summaryRpc.error ? summaryRpc.data : null,
      recentAudit: Array.isArray(auditRes?.data) ? auditRes.data : []
    });
  }

  async function markAllNoticesRead() {
    if (!staffNotices.rpcAvailable || markingRead) return;
    setMarkingRead(true);
    try {
      await supabase.rpc('admin_mark_staff_notifications_read', { p_ids: null });
      await load();
    } catch {
      /* keep UI calm; next load reflects authoritative DB state */
    } finally {
      setMarkingRead(false);
    }
  }

  useEffect(() => {
    load();
    runHealthProbe();
    let channel = null;
    let debounceTimer = null;
    let cancelled = false;
    const scheduleReload = () => {
      if (cancelled) return;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        if (!cancelled) load();
      }, 1000);
    };
    try {
      channel = supabase
        .channel(`realtime:admin-stats:${++adminStatsSeq}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'treks' }, scheduleReload)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, scheduleReload)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery_images' }, scheduleReload)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, scheduleReload)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'testimonials' }, scheduleReload)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'trek_group_pictures' }, scheduleReload)
        .subscribe();
    } catch {}
    return () => {
      cancelled = true;
      if (debounceTimer) window.clearTimeout(debounceTimer);
      if (channel) try { supabase.removeChannel(channel); } catch {}
    };
  }, []);

  const s = stats.summary;
  const formatRs = (paise) => (paise == null ? '—' : `₹${Math.round(Number(paise) / 100).toLocaleString('en-IN')}`);
  const alertsList = useMemo(() => deriveOperationalAlerts({
    staffNotifications: staffNotices.rows,
    summary: s,
    pendingReviewsCount: stats.reviews.pending,
    recentGroupPhotos: stats.groupPhotos,
    healthChecks: healthReport.checks,
    openIncidentsCount: stats.openIncidents,
  }), [staffNotices.rows, s, stats.reviews.pending, stats.groupPhotos, healthReport.checks, stats.openIncidents]);
  const unreadAlertsCount = alertsList.filter((a) => !a.read).length;
  const overallBadge = formatHealthBadge(healthReport.overall);
  const upcomingDeps = s?.departures_next_30_days ?? stats.upcomingDepartures;

  const items = [
    {
      label: 'Enquiries (Total / Confirmed)',
      value: s ? s.enquiries?.total : stats.bookings.recent,
      total: s ? s.enquiries?.confirmed : stats.bookings.count,
      icon: ClipboardList,
      tint: 'text-ember',
      subLabel: s ? `${s.enquiries?.pending ?? 0} pending review` : 'last 24h fallback',
      section: 'bookings',
    },
    {
      label: 'Confirmed / Total Bookings',
      value: s ? s.bookings?.confirmed : stats.bookings.count,
      total: s ? s.bookings?.total : null,
      icon: Ticket,
      tint: 'text-moss',
      subLabel: s ? `${s.bookings?.cancelled ?? 0} cancelled · ${upcomingDeps ?? 0} departures (30d)` : `${upcomingDeps ?? '—'} departures (30d)`,
      section: 'ticketing',
    },
    {
      label: 'Reviews (Pending / Approved)',
      value: stats.reviews.pending,
      total: stats.reviews.approved,
      icon: Star,
      tint: (stats.reviews.pending || 0) > 0 ? 'text-amber-300' : 'text-emerald-300',
      subLabel: stats.reviews.pending == null ? 'Review count unavailable' : 'pending moderation / live approved',
      section: 'reviews',
    },
    {
      label: 'Verified Collections / Due',
      value: s ? formatRs(s.payments_received?.verified_paise) : 'Unavailable',
      total: null,
      icon: TrendingUp,
      tint: 'text-emerald-300',
      subLabel: s ? `Due: ${formatRs(s.receivables?.outstanding_paise)} · Coupons: ${s.coupons?.redemptions ?? 0}` : 'Live summary unavailable',
      section: 'collections',
    },
    {
      label: 'Active Treks & Live Alerts',
      value: stats.treks.active,
      total: stats.treks.count,
      icon: Activity,
      tint: unreadAlertsCount > 0 ? 'text-amber-300' : 'text-moss',
      subLabel: `${unreadAlertsCount} alert(s) · ${stats.announcements ?? 0} banners · ${stats.gallery ?? 0} gallery`,
      section: 'treks',
    }
  ];

  return (
    <div className="mb-10 space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        {items.map((it, i) => {
          const Icon = it.icon;
          return (
            <motion.button
              type="button"
              key={it.label}
              onClick={() => onOpenSection(it.section)}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: i * 0.04 }}
              className="text-left rounded-2xl bg-white/[0.03] hover:bg-white/[0.055] backdrop-blur-sm border border-cream/10 hover:border-ember/35 p-4 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="eyebrow text-cream/55 leading-snug">{it.label}</span>
                <Icon size={14} className={`${it.tint} shrink-0`} />
              </div>
              <div className="mt-3 serif text-2xl sm:text-3xl text-cream leading-none">
                {it.value == null ? <span className="text-cream/30">—</span> : it.value}
                {it.total != null && <span className="ml-1.5 text-sm text-cream/35">/ {it.total}</span>}
              </div>
              {it.subLabel && <div className="mt-1.5 text-[11px] text-cream/45 leading-snug">{it.subLabel}</div>}
            </motion.button>
          );
        })}
      </div>

      {/* Live System Health Strip (distinguishes Operational / Degraded / Unavailable / Not verified) */}
      <section aria-label="Live System Health" className="rounded-2xl border border-cream/10 bg-white/[0.02] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="eyebrow text-cream/55 text-[10px]">Live System Health</span>
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${overallBadge.tone}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${overallBadge.dot}`} />
              {healthReport.loading ? 'Checking…' : overallBadge.label}
            </span>
            {healthReport.checkedAt && (
              <span className="text-[10.5px] text-cream/40">
                Checked {new Date(healthReport.checkedAt).toLocaleTimeString('en-IN')}
                {stats.lastBackupAt ? ` · Last export ${new Date(stats.lastBackupAt).toLocaleDateString('en-IN')}` : ''}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={runHealthProbe}
              disabled={healthReport.loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cream/15 px-2.5 py-1 text-[11px] text-cream/80 hover:border-ember disabled:opacity-50"
            >
              <RefreshCw size={11} className={healthReport.loading ? 'animate-spin' : ''} /> Re-check
            </button>
            <button
              type="button"
              onClick={() => onOpenSection('cloud')}
              className="rounded-lg border border-cream/15 px-2.5 py-1 text-[11px] text-cream/75 hover:border-ember"
            >
              Cloud &amp; DB →
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
          {healthReport.checks.map((c) => {
            const b = formatHealthBadge(c.status);
            return (
              <div key={c.id} title={c.detail || c.label} className="rounded-xl border border-cream/10 bg-cream/[0.02] px-3 py-2">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[10.5px] text-cream/75 truncate">{c.label}</span>
                  <span className={`h-2 w-2 rounded-full shrink-0 ${b.dot}`} aria-label={b.label} />
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-cream/45">
                  <span>{b.label}</span>
                  <span>{c.latencyMs != null ? `${c.latencyMs}ms` : '—'}</span>
                </div>
              </div>
            );
          })}
          {!healthReport.loading && healthReport.checks.length === 0 && (
            <div className="col-span-full text-xs text-cream/50">No live probe results available yet.</div>
          )}
        </div>
      </section>

      {/* Operational Alerts + Recent Group Photo Uploads */}
      <div className="grid lg:grid-cols-12 gap-4">
        <section aria-label="Operational Alerts" className="lg:col-span-7 rounded-2xl border border-cream/10 bg-white/[0.02] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell size={14} className={unreadAlertsCount > 0 ? 'text-amber-300' : 'text-cream/50'} />
              <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-cream/75">
                Operational Alerts ({alertsList.length})
              </h2>
            </div>
            {staffNotices.rpcAvailable && staffNotices.rows.some((r) => !r.read) && (
              <button
                type="button"
                onClick={markAllNoticesRead}
                disabled={markingRead}
                className="inline-flex items-center gap-1 rounded-lg border border-cream/15 px-2.5 py-1 text-[11px] text-cream/75 hover:border-ember disabled:opacity-50"
              >
                <CheckCheck size={12} /> Mark all read
              </button>
            )}
          </div>
          {alertsList.length === 0 ? (
            <p className="text-xs text-cream/50 py-2">No active operational alerts reported by live database checks.</p>
          ) : (
            <ul className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {alertsList.slice(0, 8).map((a) => (
                <li key={a.id} className="rounded-xl border border-cream/10 bg-cream/[0.02] px-3 py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider font-semibold ${severityBadgeClass(a.severity)}`}>
                        {a.severity === 'critical' && <AlertTriangle size={10} />}
                        {a.severity}
                      </span>
                      <span className="text-xs font-medium text-cream truncate">{a.title}</span>
                    </div>
                    {a.body && <p className="mt-1 text-[11px] text-cream/55 leading-snug">{a.body}</p>}
                    {a.createdAt && <div className="mt-1 text-[10px] text-cream/35">{new Date(a.createdAt).toLocaleString('en-IN')}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenSection(a.section)}
                    className="shrink-0 rounded-lg border border-cream/15 px-2.5 py-1 text-[10.5px] text-cream/80 hover:border-ember"
                  >
                    Open
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Recent Group Photo Uploads" className="lg:col-span-5 rounded-2xl border border-cream/10 bg-white/[0.02] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-cream/75">
              Recent Group Photos ({stats.groupPhotos.length})
            </h2>
            <button
              type="button"
              onClick={() => onOpenSection('group_pictures')}
              className="rounded-lg border border-cream/15 px-2.5 py-1 text-[11px] text-cream/75 hover:border-ember"
            >
              Manage →
            </button>
          </div>
          {stats.groupPhotos.length === 0 ? (
            <p className="text-xs text-cream/50 py-2">No recent group photo submissions found (or table awaiting Step 13/92).</p>
          ) : (
            <ul className="space-y-2 max-h-64 overflow-y-auto pr-1 text-xs">
              {stats.groupPhotos.map((gp) => (
                <li key={gp.id} className="rounded-xl border border-cream/10 bg-cream/[0.02] px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-cream truncate">{gp.trek_id || 'trek'}</div>
                    <div className="text-[10.5px] text-cream/45">
                      {gp.batch_id ? 'Batch linked' : 'No batch yet'} · {gp.consent_status || 'not_recorded'}
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                    gp.publication_status === 'published' && gp.moderation_status === 'approved'
                      ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-400/35 bg-amber-500/15 text-amber-200'
                  }`}>
                    {gp.publication_status === 'published' ? 'Published' : (gp.moderation_status || 'pending')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {stats.recentAudit.length > 0 && (
        <div className="rounded-2xl bg-white/[0.02] border border-cream/10 px-4 py-3 flex flex-wrap items-center gap-3 text-[11.5px] text-cream/65">
          <span className="uppercase tracking-[0.16em] text-cream/45 font-semibold">Recent Activity</span>
          {stats.recentAudit.slice(0, 4).map((ev) => (
            <span key={ev.id} className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-cream/10">
              {ev.action} {ev.entity ? `(${ev.entity})` : ''}
            </span>
          ))}
        </div>
      )}

      {/* Executive Management Dashboard (Step 113 — zero fabricated KPIs) */}
      <section aria-label="Executive Management KPIs" className="rounded-2xl border border-cream/10 bg-white/[0.02] p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="eyebrow text-ember text-[10px]">Executive KPIs · Verified Database Sources</div>
            <h2 className="serif text-xl text-cream mt-0.5">Operations, Cash &amp; Support Snapshot</h2>
          </div>
          <div className="flex flex-wrap items-end gap-2 text-xs">
            <label className="block"><span className="sr-only">From date</span><input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-8 px-2.5 rounded-lg bg-ink border border-cream/15 text-cream" /></label>
            <label className="block"><span className="sr-only">To date</span><input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-8 px-2.5 rounded-lg bg-ink border border-cream/15 text-cream" /></label>
            <input type="search" value={trekFilter} onChange={(e) => setTrekFilter(e.target.value)} placeholder="Trek ID filter" className="h-8 w-36 px-2.5 rounded-lg bg-ink border border-cream/15 text-cream placeholder:text-cream/35" />
            <button type="button" onClick={load} className="h-8 px-3 rounded-lg border border-cream/15 text-cream/80 hover:border-ember">Apply</button>
          </div>
        </div>
        {execState.missing && (
          <p className="text-xs text-amber-200/85">Executive KPI RPC (`admin_executive_dashboard_kpis`) requires Staging migration Step 113. Showing no fabricated figures.</p>
        )}
        {execState.error && <p className="text-xs text-red-300">{execState.error}</p>}
        {execState.data && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
            {EXECUTIVE_KPI_DEFS.map((def) => {
              const bucket = def.group === 'bookings' ? execState.data.booking_kpis
                : def.group === 'finance' ? execState.data.finance_kpis
                : def.group === 'ops' ? execState.data.ops_kpis
                : execState.data.support_kpis;
              const unauthorized = def.group === 'finance' && bucket?.authorized === false;
              const rawVal = unauthorized ? null : bucket?.[def.key];
              return (
                <div key={def.key} title={`${def.source} :: ${def.formula}`} className="rounded-xl border border-cream/10 bg-cream/[0.02] p-3">
                  <div className="text-[10px] uppercase tracking-[0.12em] text-cream/50">{def.label}</div>
                  <div className="serif text-lg text-cream mt-1">{unauthorized ? 'Restricted' : formatKpiValue(def, rawVal, formatPaise)}</div>
                  <div className="text-[10px] text-cream/35 mt-0.5 truncate">{def.source}</div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function AdminCard({ card, index, onOpen }) {
  const Icon = card.icon;
  return (
    <motion.button
      onClick={onOpen}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: (index % 4) * 0.04, ease: [0.7, 0, 0.2, 1] }}
      whileHover={{ y: -3 }}
      className="group relative text-left rounded-2xl p-5 lg:p-6 bg-white/[0.03] border border-cream/10 hover:border-ember/40 transition-colors overflow-hidden focus:outline-none focus:ring-2 focus:ring-ember/40"
    >
      <div className={`absolute inset-0 bg-gradient-to-br ${card.accent} opacity-0 group-hover:opacity-100 transition-opacity duration-500`} aria-hidden />
      <div className="relative">
        <div className="h-10 w-10 rounded-full bg-cream/10 text-ember grid place-items-center transition-transform duration-300 group-hover:scale-105 group-hover:bg-ember group-hover:text-cream">
          <Icon size={18} strokeWidth={1.6} />
        </div>
        <h3 className="serif text-xl mt-4 tracking-tight font-medium leading-tight">{card.title}</h3>
        <p className="mt-2 text-xs text-cream/60 leading-relaxed">{card.desc}</p>
        <div className="mt-4 flex items-center gap-1.5 text-xs text-ember opacity-75 group-hover:opacity-100">
          Open <span>→</span>
        </div>
      </div>
    </motion.button>
  );
}

/**
 * Central Legal, Business Identity & Compliance Configuration.
 *
 * RULE: Do NOT fabricate legal registrations, GST numbers, street addresses,
 * or DPO names. Any field marked `[PENDING BUSINESS CONFIRMATION]` must be
 * supplied and verified by the business owner before production compliance sign-off.
 */

export const POLICY_VERSIONS = {
  // v2 = full rewrite (30 Nov 2026). DRAFT until the owner and an Indian lawyer approve it.
  terms: '2026-11-30.v2',
  privacy: '2026-11-30.v2',
  refund: '2026-11-30.v2',
  cookies: '2026-11-30.v2',
  dataProtection: '2026-11-26.v1',
  subprocessors: '2026-11-26.v1',
  lastUpdatedDisplay: '30 November 2026',
  // Set the real date only when the owner publishes the approved documents.
  effectiveDateDisplay: '[PENDING — date of publication after owner and legal approval]',
  // Flip to true only after owner + legal sign-off; the draft notice disappears then.
  approvedForPublication: false
};

export const BUSINESS_IDENTITY = {
  brandName: 'Anthariksha Trekkers',
  legalEntityName: '[PENDING BUSINESS CONFIRMATION — Registered Legal Entity Name]',
  registrationNumber: '[PENDING BUSINESS CONFIRMATION — CIN / Registration / Udyam Number]',
  gstNumber: '[PENDING BUSINESS CONFIRMATION — GSTIN if applicable]',
  operatingCity: 'Bangalore, Karnataka, India',
  registeredAddress: '[PENDING BUSINESS CONFIRMATION — Full Registered Office Street Address, Bangalore, Karnataka]',
  foundedYear: '2024',
  supportPhone: '+91 99027 04361',
  supportPhoneHref: 'tel:+919902704361',
  whatsappUrl: 'https://wa.me/919902704361',
  // Official support / privacy mailbox. Never use a personal address here: the repository is public.
  supportEmail: '[PENDING BUSINESS CONFIRMATION — official support email]',
  privacyEmail: '[PENDING BUSINESS CONFIRMATION — official support email]',
  grievanceOfficerName: '[PENDING BUSINESS CONFIRMATION — Grievance Officer Name]',
  grievanceOfficerContact: '+91 99027 04361 / [PENDING BUSINESS CONFIRMATION — grievance email]',
  websiteUrl: 'https://antharikshatrekkers.com',
  instagramUrl: 'https://www.instagram.com/anthariksha_trekkers/',
  linkedinUrl: 'https://www.linkedin.com/company/anthariksha-trekkers/home/?viewAsMember=true',
  leadership: [
    {
      id: 'r-manoj',
      name: 'R. Manoj',
      role: 'Founder & Lead Organizer',
      tier: 'founder',
      department: 'Organisational Leadership',
      reportsTo: null,
      discipline: 'Overall organisational leadership, trek organisation, transport and vendor partnerships, availability and ground operations.'
    },
    {
      id: 'g-sunil-kumar',
      name: 'G. Sunil Kumar',
      role: 'Technology & Operations Lead',
      tier: 'lead',
      department: 'Technology & Operations',
      reportsTo: 'R. Manoj — Founder & Lead Organizer',
      discipline: 'Leads the technology and operations function, including complete website development and maintenance, digital infrastructure, booking systems, ticketing and operational coordination.'
    },
    {
      id: 'anushka',
      name: 'Anushka',
      role: 'Data & Operations Coordinator',
      tier: 'coordinator',
      department: 'Technology & Operations',
      reportsTo: 'G. Sunil Kumar — Technology & Operations Lead',
      discipline: 'Data management, trek information, booking records, documentation, information organisation and operational support.'
    },
    {
      id: 's-priyanshi',
      name: 'S Priyanshi',
      role: 'Finance & Accounts Coordinator',
      tier: 'coordinator',
      department: 'Finance',
      reportsTo: 'R. Manoj — Founder & Lead Organizer',
      discipline: 'Financial documentation, expense tracking, payment records and accounts coordination.'
    }
  ]
};

export const LEGAL_DOCUMENTS = [
  { key: 'privacy', path: '/privacy-policy', title: 'Privacy Policy', version: POLICY_VERSIONS.privacy },
  { key: 'terms', path: '/terms-and-conditions', title: 'Terms & Conditions', version: POLICY_VERSIONS.terms },
  { key: 'refund', path: '/cancellation-refund-policy', title: 'Cancellation & Refund Policy', version: POLICY_VERSIONS.refund },
  { key: 'booking', path: '/booking-policy', title: 'Booking Policy', version: POLICY_VERSIONS.terms },
  { key: 'cookies', path: '/cookie-policy', title: 'Cookie Policy', version: POLICY_VERSIONS.cookies },
  { key: 'data_protection', path: '/data-protection', title: 'Data Protection & Retention', version: POLICY_VERSIONS.dataProtection },
  { key: 'subprocessors', path: '/subprocessors', title: 'Subprocessor Register', version: POLICY_VERSIONS.subprocessors }
];

/**
 * Verified active third-party processors & external services observed in codebase.
 * Hosting region & DPA signing statuses reflect observed facts (unverified items flagged).
 */
export const VERIFIED_SUBPROCESSORS = [
  {
    name: 'Supabase Inc.',
    service: 'Database (PostgreSQL), Authentication & Storage',
    purpose: 'Customer account authentication, booking enquiries, trek catalogue overrides, profiles, and consent records.',
    dataCategories: 'Email, full name, phone, booking enquiry metadata, encrypted password hashes / OAuth tokens, consent timestamps.',
    hostingLocation: 'Hosted cloud region (exact AWS region on project nyeuhreixmpajemmhhwb to be verified in Supabase Dashboard)',
    dpaStatus: 'Standard Supabase DPA available via Dashboard — owner execution review pending',
    privacyUrl: 'https://supabase.com/privacy',
    lastReviewed: '2026-11-26'
  },
  {
    name: 'Vercel Inc.',
    service: 'Static Web Hosting & Edge CDN',
    purpose: 'Serving the compiled React/Vite frontend bundle with security headers (vercel.json).',
    dataCategories: 'Standard HTTP request metadata (IP address in transient edge server logs).',
    hostingLocation: 'Global CDN edge network',
    dpaStatus: 'Vercel DPA available online — owner confirmation pending',
    privacyUrl: 'https://vercel.com/legal/privacy-policy',
    lastReviewed: '2026-11-26'
  },
  {
    name: 'Google LLC (Google Maps Embed)',
    service: 'Interactive Location Map (Contact page)',
    purpose: 'Displays Bangalore meeting/office location when the visitor enables Functional cookies/embeds.',
    dataCategories: 'IP address, browser headers, and Google Maps interaction telemetry (blocked until Functional consent is granted).',
    hostingLocation: 'United States / Global Google infrastructure',
    dpaStatus: 'Google Cloud / Maps Controller Terms',
    privacyUrl: 'https://policies.google.com/privacy',
    lastReviewed: '2026-11-26'
  },
  {
    name: 'Google LLC (Google Fonts & Drive Media)',
    service: 'Typography CDN & Public Trek Media',
    purpose: 'Serves Fraunces/Manrope font stylesheets and read-only trek gallery media.',
    dataCategories: 'Standard HTTP request headers (IP address, User-Agent). Drive assets use referrerPolicy="no-referrer".',
    hostingLocation: 'Global Google CDN',
    dpaStatus: 'Public CDN service terms',
    privacyUrl: 'https://policies.google.com/privacy',
    lastReviewed: '2026-11-26'
  },
  {
    name: 'WhatsApp / Meta Platforms (User-Initiated Handoff)',
    service: 'Messaging Handoff (Customer-Initiated)',
    purpose: 'Booking enquiries and trip planning conversations opened explicitly when the user clicks WhatsApp links.',
    dataCategories: 'Information the user chooses to send inside the WhatsApp chat thread (trek, dates, group size, name, phone).',
    hostingLocation: 'United States / Global Meta infrastructure',
    dpaStatus: 'End-user initiated channel; business WhatsApp Data Terms subject to owner review',
    privacyUrl: 'https://www.whatsapp.com/legal/privacy-policy',
    lastReviewed: '2026-11-26'
  }
];

export const SDK_AUDIT_INVENTORY = [
  {
    name: '@supabase/supabase-js',
    purpose: 'Authentication, database queries, realtime updates',
    personalData: true,
    storageUsed: 'localStorage (`anth-auth`)',
    destination: '*.supabase.co',
    consentRequired: false,
    category: 'Strictly Necessary',
    loadsBeforeConsent: true,
    action: 'Keep — required for login, bookings, and admin authentication'
  },
  {
    name: 'Google Maps Iframe Embed',
    purpose: 'Embedded office map on /contact',
    personalData: true,
    storageUsed: 'Third-party Google cookies when rendered',
    destination: 'www.google.com/maps',
    consentRequired: true,
    category: 'Functional Preferences',
    loadsBeforeConsent: false,
    action: 'Gated behind Functional consent in ContactSection.jsx'
  },
  {
    name: 'Google Fonts (fonts.googleapis.com / fonts.gstatic.com)',
    purpose: 'Website typefaces (Fraunces, Manrope)',
    personalData: true,
    storageUsed: 'None set by this website',
    destination: 'fonts.googleapis.com, fonts.gstatic.com',
    consentRequired: false,
    category: 'Strictly Necessary (content delivery)',
    loadsBeforeConsent: true,
    action: 'Loads on every page; Google receives the IP address and browser details. Self-hosting the fonts would remove this request (owner decision).'
  },
  {
    name: 'Google Analytics / Meta Pixel / Error Trackers',
    purpose: 'None installed',
    personalData: false,
    storageUsed: 'None',
    destination: 'None',
    consentRequired: true,
    category: 'Analytics / Marketing',
    loadsBeforeConsent: false,
    action: 'Verified absent in package.json and index.html; any future SDK must register via consent.js'
  }
];

export const RETENTION_RULES = [
  {
    recordType: 'Customer Accounts & Profiles',
    retentionPeriod: 'Active while account remains open; anonymized within 30 days of verified deletion approval',
    legalBasis: 'Contractual / Account operation & user request',
    exception: '[PENDING LEGAL REVIEW] Active bookings or statutory financial records retained as required'
  },
  {
    recordType: 'Booking Enquiries & Financial Snapshots',
    retentionPeriod: '[PENDING BUSINESS/LEGAL APPROVAL — e.g. 7–8 years per Indian tax/accounting obligations]',
    legalBasis: 'Tax, accounting & dispute resolution compliance',
    exception: 'Cannot be purged early on deletion request; personal identifiers minimized where permissible'
  },
  {
    recordType: 'Legal Acceptance & Consent Logs',
    retentionPeriod: 'Retained for duration of account + [PENDING LEGAL REVIEW] post-closure audit period',
    legalBasis: 'Legal accountability & proof of consent (DPDP Act / GDPR auditability)',
    exception: 'Immutable audit evidence of terms, marketing, and guardian consent decisions'
  },
  {
    recordType: 'Contact Messages & Planning Requests',
    retentionPeriod: '12–24 months from resolution [PENDING BUSINESS CONFIRMATION]',
    legalBasis: 'Customer support & legitimate enquiry follow-up',
    exception: 'Anonymized or deleted earlier on verified erasure request'
  },
  {
    recordType: 'Marketing Suppression List',
    retentionPeriod: 'Indefinite minimal record (hashed/email suppression flag only)',
    legalBasis: 'Legitimate obligation to honour unsubscribe requests',
    exception: 'Prevents accidental re-mailing after opt-out'
  },
  {
    recordType: 'Admin Audit Logs & Security Lockouts',
    retentionPeriod: 'Security logs retained for operational integrity; client throttles expire in sessionStorage',
    legalBasis: 'Security monitoring & abuse prevention',
    exception: 'Read-only admin governance trace'
  }
];

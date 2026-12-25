/**
 * Public legal pages for Anthariksha Trekkers.
 *
 * Every statement about how the website works was checked against the code
 * (forms, Supabase tables, storage keys, vercel.json CSP, package.json) on
 * 30 Nov 2026. Business facts that could not be verified are shown as
 * [PENDING BUSINESS CONFIRMATION]; cancellation charges come only from
 * src/config/cancellationPolicy.js and stay [CONFIGURABLE FEE] until approved.
 * These are drafts for owner and legal review, not legal advice.
 */
import { Link } from 'react-router-dom';
import LegalDocumentLayout from './LegalDocumentLayout.jsx';
import {
  BUSINESS_IDENTITY,
  POLICY_VERSIONS,
  VERIFIED_SUBPROCESSORS,
  RETENTION_RULES,
  SDK_AUDIT_INVENTORY
} from '../../config/complianceConfig.js';
import { CANCELLATION_POLICY, chargeLabel, refundLabel, valueOr } from '../../config/cancellationPolicy.js';
import { COOKIE_CATEGORIES, openCookieSettings } from '../../lib/consent.js';

const A = 'font-semibold text-sky-700 hover:underline';
const B = BUSINESS_IDENTITY;

function SectionBlock({ id, num, title, children }) {
  return (
    <section id={id} className="scroll-mt-header-gap space-y-3">
      <h2 className="serif text-[22px] sm:text-[24px] font-medium text-forest-900">
        {num}. {title}
      </h2>
      <div className="space-y-3 text-[15px] leading-relaxed text-charcoal">{children}</div>
    </section>
  );
}

function Sub({ children }) {
  return <h3 className="pt-1 text-[16px] font-bold text-forest-900">{children}</h3>;
}

/** Plain-language summary shown at the top of a section. */
function InShort({ children }) {
  return (
    <p className="rounded-xl border border-mountain-600/20 bg-surface-green px-4 py-3 text-[14px] text-forest-900">
      <strong>In short:</strong> {children}
    </p>
  );
}

function Pending({ children }) {
  return <span className="font-semibold text-amber-800">{children}</span>;
}

function Ul({ children }) {
  return <ul className="list-disc pl-5 space-y-2">{children}</ul>;
}

function Table({ head, rows }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className={`w-full ${head.length > 3 ? 'min-w-[560px]' : ''} text-left text-[13.5px]`}>
        <thead className="bg-mist-50 border-b border-line text-[11.5px] uppercase tracking-wider text-muted">
          <tr>{head.map((h) => <th key={h} scope="col" className="p-3 align-bottom">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={`p-3 align-top ${j === 0 ? 'font-semibold text-forest-900' : ''}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const cleanBusinessField = (val, fallback = null) => {
  const s = String(val || '').trim();
  return !s || /\[PENDING/i.test(s) ? fallback : s;
};

function ContactCard() {
  const entity = cleanBusinessField(B.legalEntityName);
  const address = cleanBusinessField(B.registeredAddress, B.operatingCity);
  const email = cleanBusinessField(B.supportEmail);
  const officer = cleanBusinessField(B.grievanceOfficerName);
  const officerContact = String(B.grievanceOfficerContact || '')
    .split('/')
    .map((p) => p.trim())
    .filter((p) => p && !/\[PENDING/i.test(p))
    .join(' / ');
  return (
    <div className="rounded-xl bg-mist-50 border border-line p-4 text-[13.5px] space-y-1">
      <p><strong>Platform:</strong> {B.brandName} ({B.websiteUrl})</p>
      <p>
        <strong>Leadership:</strong>{' '}
        {(B.leadership || []).map((l) => `${l.name} (${l.role})`).join(' · ') || 'R. Manoj (Founder & Lead Organizer) · G. Sunil Kumar (Technology & Operations Lead) · Anushka (Data & Operations Coordinator) · S Priyanshi (Finance & Accounts Coordinator)'}
      </p>
      {entity && <p><strong>Operated by:</strong> {entity}</p>}
      <p><strong>Operating Base:</strong> {address}</p>
      {email && <p><strong>Email:</strong> {email}</p>}
      <p><strong>Phone / WhatsApp:</strong> <a href={B.supportPhoneHref} className={A}>{B.supportPhone}</a></p>
      <p><strong>Grievance Desk:</strong> {officer ? `${officer} · ` : ''}{officerContact || B.supportPhone}</p>
    </div>
  );
}

// ── 1. Privacy Policy (/privacy-policy) ────────────────────────────────────
export function PrivacyPolicyPage() {
  const sections = [
    { id: 'about', title: 'About This Policy' },
    { id: 'definitions', title: 'Definitions' },
    { id: 'data-we-collect', title: 'Information We Collect' },
    { id: 'not-collected', title: 'Information We Do Not Collect' },
    { id: 'how-we-use', title: 'Why We Use Your Information' },
    { id: 'legal-basis', title: 'Consent and Legal Grounds' },
    { id: 'sharing', title: 'Service Providers and Sharing' },
    { id: 'transfers', title: 'Storage Location and Transfers Outside India' },
    { id: 'security', title: 'How We Protect Your Information' },
    { id: 'retention', title: 'How Long We Keep Information' },
    { id: 'rights', title: 'Your Rights and How to Use Them' },
    { id: 'deletion', title: 'Deleting Your Account and Data' },
    { id: 'marketing', title: 'Marketing Messages and Opting Out' },
    { id: 'cookies', title: 'Cookies and Browser Storage' },
    { id: 'children', title: "Children's Privacy" },
    { id: 'breach', title: 'Data Breaches and Incident Response' },
    { id: 'law', title: 'Indian Law That Applies' },
    { id: 'grievance', title: 'Contact and Grievance Redressal' },
    { id: 'changes', title: 'Changes to This Policy' }
  ];

  return (
    <LegalDocumentLayout
      docKey="privacy"
      title="Privacy Policy"
      subtitle="What personal information Anthariksha Trekkers collects, why, who processes it, how long it is kept, and how you can control it."
      version={POLICY_VERSIONS.privacy}
      sections={sections}
    >
      <SectionBlock id="about" num={1} title="About This Policy">
        <p>
          This Privacy Policy explains how <strong>{B.brandName}</strong> (&ldquo;we&rdquo;, &ldquo;us&rdquo;) handles
          personal information when you visit {B.websiteUrl}, create an account, send an enquiry or booking request, or
          take part in a trek or trip we organise. We are based in {B.operatingCity}.
        </p>
        <p>
          For the purposes of Indian data protection law we are the <strong>Data Fiduciary</strong>: we decide why and how
          your personal information is processed. The service providers listed in section 7 process it on our behalf.
        </p>
        <ContactCard />
      </SectionBlock>

      <SectionBlock id="definitions" num={2} title="Definitions">
        <Ul>
          <li><strong>Personal information / personal data</strong>: information about an identifiable individual, such as a name, phone number or email address.</li>
          <li><strong>You / Data Principal</strong>: the person the information is about. For a child, this includes the parent or lawful guardian.</li>
          <li><strong>Account</strong>: a customer account created on this website with email and password or with Google sign-in.</li>
          <li><strong>Booking request</strong>: the form submitted through &ldquo;Request a booking&rdquo;. It is a request, not a confirmed booking (see our <Link to="/terms-and-conditions#bookings" className={A}>Terms &amp; Conditions</Link>).</li>
          <li><strong>Child</strong>: a person under 18 years of age.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="data-we-collect" num={3} title="Information We Collect">
        <InShort>we collect what you type into our forms, a few technical details needed to run the site, and the choices you make about consent.</InShort>
        <Sub>3.1 Account and profile</Sub>
        <Ul>
          <li>Email address and password when you register with email. Passwords are handled by our authentication provider (Supabase Auth) and stored only as a secure hash; we cannot see them.</li>
          <li>If you sign in with Google: the name, email address and profile picture Google shares with us.</li>
          <li>Information you add on <Link to="/profile" className={A}>My Profile</Link>: full name, phone number, and optionally date of birth and gender.</li>
          <li>Your confirmation that you are 18 or older, the versions of the Terms and this Policy you accepted and when, and your marketing choices.</li>
        </Ul>
        <Sub>3.2 Booking requests and trip planning</Sub>
        <Ul>
          <li>Booking request: name, phone/WhatsApp number, chosen trek, preferred date, number of people, pickup point, any notes you add, coupon code and the price summary shown, and the policy versions you agreed to.</li>
          <li>Trip planning form: trip type, destination, dates, group size, budget, food, stay, transport and activity preferences, special requests, name and phone number.</li>
          <li>When you choose &ldquo;Continue on WhatsApp&rdquo;, a message containing these details opens in WhatsApp. Anything you then send on WhatsApp is handled by WhatsApp (Meta) as well as by us.</li>
          <li>We do not take payments on this website. Payment details are handled outside the site, as our coordinators explain when they confirm a booking. <Pending>[PENDING BUSINESS CONFIRMATION — how payments are collected, e.g. UPI or bank transfer, and which provider]</Pending></li>
        </Ul>
        <Sub>3.3 Contact messages</Sub>
        <p>Name, phone number, email address, subject and message from the contact form.</p>
        <Sub>3.4 Reviews, photographs and other content</Sub>
        <Ul>
          <li>Trek reviews: your rating, review text, the display name you choose and whether you allow us to publish it. You can withdraw publication permission or delete your review.</li>
          <li>Group photographs from treks are uploaded only by our team, kept in private storage, and shown only when the participants&apos; consent has been recorded. Customers cannot upload files on this website.</li>
        </Ul>
        <Sub>3.5 Health, emergency contacts and identity documents</Sub>
        <Ul>
          <li>The website does not ask for medical information, emergency contacts or identity documents.</li>
          <li>For your safety, our trek leads may ask you about relevant medical conditions and an emergency contact before departure. If you share them, we use them only to keep you safe on that trek. Health information is sensitive: please share it directly with the trek lead, not in the website&apos;s free-text notes.</li>
          <li>Some forest trekking routes in Karnataka require advance online booking in each trekker&apos;s own name, with the same government photo ID shown at the starting point. Where we arrange such a permit for you, we pass the details the permit system requires to the authority concerned. <Pending>[PENDING BUSINESS CONFIRMATION — whether and how Anthariksha Trekkers books forest permits for participants, and which details are collected]</Pending></li>
        </Ul>
        <Sub>3.6 Guardian consent and privacy requests</Sub>
        <p>
          If a parent or guardian asks to register a minor for a trek, we record the minor&apos;s date of birth, the
          guardian&apos;s name, email and relationship. We also keep the privacy requests you submit and our response.
        </p>
        <Sub>3.7 Technical information</Sub>
        <Ul>
          <li>Our hosting (Vercel) and database (Supabase) providers automatically log technical details of each request, such as IP address, browser type, date and time, for security and reliability.</li>
          <li>Your cookie choices are logged with a random identifier generated in your browser, the policy version and the time, and your account ID if you are signed in.</li>
          <li>For staff accounts only, we record sign-in sessions, the browser&apos;s user agent and an audit log of administrative actions.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="not-collected" num={4} title="Information We Do Not Collect">
        <Ul>
          <li>No device location: the site does not request your GPS location (it is blocked by our security headers). A pickup point is only what you type.</li>
          <li>No analytics, advertising or social-media tracking pixels are installed (no Google Analytics, Google Tag Manager, Meta Pixel or PostHog).</li>
          <li>No card or bank details are entered on this website.</li>
          <li>We do not sell or rent personal information, and we do not use it for automated decisions about you.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="how-we-use" num={5} title="Why We Use Your Information">
        <Table
          head={['Purpose', 'Information used']}
          rows={[
            ['Create and secure your account, and keep you signed in', 'Email, password hash, Google profile, sign-in tokens'],
            ['Respond to booking, planning and contact requests; arrange treks, transport and pickups', 'Name, phone, trek and date, group size, pickup point, notes'],
            ['Apply and validate coupons, and keep a record of the price shown', 'Coupon code, price summary, booking reference'],
            ['Safety on treks and communication about departures, weather and changes', 'Phone, booking details, any health or emergency information you give the trek lead'],
            ['Show reviews and approved group photographs', 'Review text and display name; photographs with recorded consent'],
            ['Send marketing messages, only if you opted in', 'Email address and the topics you chose'],
            ['Handle your privacy requests and complaints', 'Request details and correspondence'],
            ['Security, fraud and abuse prevention, and legal obligations', 'Technical logs, consent and acceptance records, staff audit logs']
          ]}
        />
      </SectionBlock>

      <SectionBlock id="legal-basis" num={6} title="Consent and Legal Grounds">
        <Ul>
          <li><strong>Consent</strong>: optional marketing, optional cookies, publishing reviews and group photographs. Each is a separate, unticked choice, and you can withdraw it at any time as easily as you gave it. Withdrawal does not affect processing that happened before.</li>
          <li><strong>Information you give us for a specific purpose</strong>: when you send a booking, planning or contact request, we use it to respond to that request.</li>
          <li><strong>Legal obligations</strong>: for example tax and accounting records, responding to lawful requests from authorities, and security incident reporting.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="sharing" num={7} title="Service Providers and Sharing">
        <p>We share personal information only as described here. Each provider is listed in our <Link to="/subprocessors" className={A}>Subprocessor Register</Link>.</p>
        <Table
          head={['Provider', 'What they do', 'Information involved']}
          rows={[
            ['Supabase Inc.', 'Database, sign-in (including email confirmation and password-reset emails) and private file storage', 'Account, profile, booking, review, consent and request records'],
            ['Vercel Inc.', 'Hosts and delivers the website', 'Technical request logs (IP address, browser)'],
            ['Google LLC', 'Google sign-in (if you choose it); website fonts; the Contact page map (only after you allow Functional cookies)', 'Google profile; IP address and browser details'],
            ['WhatsApp / Meta', 'Messaging, only when you choose to continue on WhatsApp', 'What you send in the chat'],
            ['Forest and government authorities', 'Trek permits and lawful requests', <Pending key="p">[PENDING BUSINESS CONFIRMATION — see 3.5]</Pending>],
            ['Transport and stay partners', 'Running the trek you booked', <Pending key="t">[PENDING BUSINESS CONFIRMATION — partners and the details shared]</Pending>]
          ]}
        />
        <p>
          We may also disclose information where the law requires it, to protect someone&apos;s life or safety in an
          emergency, or to establish or defend legal claims.
        </p>
      </SectionBlock>

      <SectionBlock id="transfers" num={8} title="Storage Location and Transfers Outside India">
        <p>
          Our providers operate cloud infrastructure that may be located outside India. The exact database region is{' '}
          <Pending>[PENDING BUSINESS CONFIRMATION — Supabase project region]</Pending>. Indian law allows personal data to
          be processed outside India except in countries the Central Government restricts by notification; we will not
          use providers in a restricted country.
        </p>
      </SectionBlock>

      <SectionBlock id="security" num={9} title="How We Protect Your Information">
        <Ul>
          <li>Encrypted connections (HTTPS) and a strict Content Security Policy that blocks unapproved third-party scripts.</li>
          <li>Database access rules (row-level security): customers can read only their own records.</li>
          <li>Staff access needs a named account, a role with limited permissions, two-factor authentication and automatic session timeouts, and every administrative action is logged.</li>
          <li>Group photographs are kept in private storage and shown only through short-lived links.</li>
        </Ul>
        <p>No system is perfectly secure. Please keep your password private and tell us at once if you suspect misuse of your account.</p>
      </SectionBlock>

      <SectionBlock id="retention" num={10} title="How Long We Keep Information">
        <p>We keep information only as long as needed for the purpose it was collected for, or as the law requires. Our full schedule is on the <Link to="/data-protection" className={A}>Data Protection &amp; Retention</Link> page.</p>
        <Table
          head={['Record', 'Proposed retention']}
          rows={RETENTION_RULES.map((r) => [r.recordType, r.retentionPeriod])}
        />
      </SectionBlock>

      <SectionBlock id="rights" num={11} title="Your Rights and How to Use Them">
        <p>You can:</p>
        <Ul>
          <li><strong>Access</strong> a summary of your information and download a copy (<Link to="/account/privacy" className={A}>Privacy &amp; Data Dashboard</Link>).</li>
          <li><strong>Correct or update</strong> it on <Link to="/profile" className={A}>My Profile</Link>, or ask us to correct booking details.</li>
          <li><strong>Erase</strong> it by requesting account deletion (section 12).</li>
          <li><strong>Withdraw consent</strong> for marketing, cookies, review publication or photographs.</li>
          <li><strong>Complain</strong> to our Grievance Officer (section 18).</li>
          <li><strong>Nominate</strong> someone to exercise your rights if you die or become incapable, by writing to us.</li>
        </Ul>
        <p>
          If you are not signed in, write to {B.supportEmail}. We may ask you to confirm your identity before acting on a
          request. We will not charge you for a reasonable request.
        </p>
      </SectionBlock>

      <SectionBlock id="deletion" num={12} title="Deleting Your Account and Data">
        <Ul>
          <li>Signed in: go to <Link to="/account/privacy" className={A}>Privacy &amp; Data Dashboard</Link> and choose to delete your account. Otherwise, email us from the address on your account.</li>
          <li>After verification, we delete or anonymise your profile and account details.</li>
          <li>We may keep some records where the law requires it or for an open booking or dispute, such as invoices and payment records, proof of the terms and consents you accepted, and security logs. These are kept for the minimum time needed and not used for anything else.</li>
          <li>Messages you sent on WhatsApp are also held by WhatsApp and on our team&apos;s devices; we delete our copies on request where we are allowed to.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="marketing" num={13} title="Marketing Messages and Opting Out">
        <p>
          We send marketing (offers, new routes, newsletters) only if you tick the optional boxes when you register or turn
          them on in your dashboard. You can opt out at any time on the <Link to="/unsubscribe" className={A}>Unsubscribe page</Link>,
          in your dashboard, or by writing to us. We keep a minimal record of your opt-out so we don&apos;t message you again
          by mistake. Service messages about a booking you made are not marketing.
        </p>
      </SectionBlock>

      <SectionBlock id="cookies" num={14} title="Cookies and Browser Storage">
        <p>
          We use only storage that is needed for the site to work, unless you choose otherwise. Details are in our{' '}
          <Link to="/cookie-policy" className={A}>Cookie Policy</Link>. You can change your choice at any time in{' '}
          <button type="button" onClick={openCookieSettings} className={A}>Cookie Settings</button>.
        </p>
      </SectionBlock>

      <SectionBlock id="children" num={15} title="Children's Privacy">
        <Ul>
          <li>You must be 18 or older to create an account. Children cannot register themselves.</li>
          <li>A child may join a trek only with the verifiable consent of a parent or lawful guardian, given through the guardian&apos;s own adult account or arranged directly with our team before departure.</li>
          <li>We do not track, profile or send targeted advertising to children.</li>
          <li>If we learn that we hold a child&apos;s information without proper consent, we will delete it. Parents can contact us about this at any time.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="breach" num={16} title="Data Breaches and Incident Response">
        <p>If a security incident affects personal information, we will:</p>
        <Ul>
          <li>contain it, investigate it and record what happened;</li>
          <li>tell affected people without delay what happened, the likely impact, what we are doing and what they can do;</li>
          <li>report it to the Indian Computer Emergency Response Team (CERT-In) within the time CERT-In requires (currently 6 hours from noticing a reportable incident);</li>
          <li>notify the Data Protection Board of India as the Digital Personal Data Protection Rules require, once those obligations are in force.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="law" num={17} title="Indian Law That Applies">
        <Ul>
          <li><strong>Digital Personal Data Protection Act, 2023 and DPDP Rules, 2025</strong>: the Rules were notified in November 2025 and take effect in phases; most duties of Data Fiduciaries (notice, consent, security, breach notification, rights) apply from 13 May 2027. We are adopting these practices now.</li>
          <li><strong>Information Technology Act, 2000</strong>, section 43A, and the <strong>Information Technology (Reasonable Security Practices and Procedures and Sensitive Personal Data or Information) Rules, 2011</strong>: these still apply until the relevant DPDP provisions take effect.</li>
          <li><strong>Consumer Protection Act, 2019</strong> and the <strong>Consumer Protection (E-Commerce) Rules, 2020</strong>, including the duty to name a grievance officer.</li>
        </Ul>
        <p className="text-[13.5px] text-muted">This summary describes the position as we understand it on {POLICY_VERSIONS.lastUpdatedDisplay}. <Pending>[PENDING LEGAL REVIEW]</Pending></p>
      </SectionBlock>

      <SectionBlock id="grievance" num={18} title="Contact and Grievance Redressal">
        <p>
          For questions, requests or complaints about privacy, contact our Grievance Officer. We will acknowledge your
          complaint within 48 hours and aim to resolve it within one month.
        </p>
        <ContactCard />
        <p>
          If you are not satisfied with our response, you may complain to the Data Protection Board of India once its
          complaint process applies to your matter.
        </p>
      </SectionBlock>

      <SectionBlock id="changes" num={19} title="Changes to This Policy">
        <p>
          We will update this Policy when our services or the law change. Each version has a version number and date at the
          top. If a change is significant, we will show a notice on the site and, where the law requires it, ask for your
          consent again.
        </p>
      </SectionBlock>
    </LegalDocumentLayout>
  );
}

// ── 2. Terms & Conditions (/terms-and-conditions) ──────────────────────────
export function TermsConditionsPage() {
  const sections = [
    { id: 'acceptance', title: 'About These Terms' },
    { id: 'definitions', title: 'Definitions' },
    { id: 'eligibility', title: 'Using the Website and Eligibility' },
    { id: 'accounts', title: 'Accounts and Security' },
    { id: 'bookings', title: 'Booking Requests and Confirmation' },
    { id: 'prices', title: 'Prices, Coupons and Payment' },
    { id: 'itineraries', title: 'Trek Descriptions, Routes and Itineraries' },
    { id: 'participation', title: 'Participation Requirements' },
    { id: 'fitness', title: 'Fitness, Health and Preparation' },
    { id: 'safety', title: 'Safety Instructions and Guide Directions' },
    { id: 'risks', title: 'Risks of Trekking and Outdoor Activities' },
    { id: 'circumstances', title: 'Weather, Terrain, Transport and Unforeseen Events' },
    { id: 'conduct', title: 'Prohibited Activities and Misconduct' },
    { id: 'property', title: 'Damage to Property' },
    { id: 'media', title: 'Photographs, Videos and Reviews' },
    { id: 'ip', title: 'Intellectual Property' },
    { id: 'third-party', title: 'Third-Party Services and Links' },
    { id: 'suspension', title: 'Suspension and Termination' },
    { id: 'liability', title: 'Liability' },
    { id: 'disputes', title: 'Complaints, Disputes and Governing Law' },
    { id: 'changes', title: 'Changes to These Terms' },
    { id: 'contact', title: 'Contact Information' }
  ];

  return (
    <LegalDocumentLayout
      docKey="terms"
      title="Terms & Conditions"
      subtitle="The terms for using this website, sending booking requests and taking part in treks and trips organised by Anthariksha Trekkers."
      version={POLICY_VERSIONS.terms}
      sections={sections}
    >
      <SectionBlock id="acceptance" num={1} title="About These Terms">
        <p>
          These Terms &amp; Conditions (&ldquo;Terms&rdquo;) apply when you use {B.websiteUrl}, create an account, send a
          booking or planning request, or take part in a trek, camp, sightseeing tour or custom trip organised by{' '}
          <strong>{B.brandName}</strong>, operated by {B.legalEntityName}.
        </p>
        <p>
          They work together with our <Link to="/privacy-policy" className={A}>Privacy Policy</Link>,{' '}
          <Link to="/cancellation-refund-policy" className={A}>Cancellation &amp; Refund Policy</Link> and{' '}
          <Link to="/cookie-policy" className={A}>Cookie Policy</Link>. You are asked to accept these Terms when you register
          and when you send a booking request. Nothing in these Terms takes away rights you have under Indian consumer law.
        </p>
      </SectionBlock>

      <SectionBlock id="definitions" num={2} title="Definitions">
        <Ul>
          <li><strong>Trek</strong>: any trek, hike, camp, tour or trip we organise, including custom trips.</li>
          <li><strong>Participant</strong>: each person taking part in a Trek. <strong>Booking person</strong>: the person who sends the request, including for a group.</li>
          <li><strong>Booking request</strong>: a request sent through the website or WhatsApp. <strong>Confirmed booking</strong>: a booking we have confirmed in writing (section 5).</li>
          <li><strong>Trek lead / guide</strong>: the person we appoint to lead the Trek, including forest-department nature guides where required.</li>
          <li><strong>Trek fee</strong>: the price per participant shown at the time of the confirmed booking, after any coupon.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="eligibility" num={3} title="Using the Website and Eligibility">
        <Ul>
          <li>You must be 18 or older to create an account or send a booking request. Participants under 18 may join a Trek only with the written consent of a parent or lawful guardian, and must be accompanied as we specify. <Pending>[PENDING BUSINESS CONFIRMATION — minimum age per trek and accompaniment rules]</Pending></li>
          <li>Use the website lawfully and only for its intended purpose. Do not attempt to break its security, overload it, scrape it in bulk or misuse coupons.</li>
          <li>Give accurate information. A booking person who books for others confirms that they have the participants&apos; permission to share their details and to accept these Terms for them.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="accounts" num={4} title="Accounts and Security">
        <Ul>
          <li>Keep your password private. You are responsible for activity in your account unless it was caused by our failure to keep the website secure.</li>
          <li>Tell us immediately if you think someone else has used your account.</li>
          <li>A customer account never gives access to staff tools. Staff accounts are created only by us, with two-factor authentication.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="bookings" num={5} title="Booking Requests and Confirmation">
        <Ul>
          <li>The &ldquo;Request a booking&rdquo; form sends us a request and opens WhatsApp. <strong>Nothing is paid or confirmed on the website.</strong></li>
          <li>A booking is confirmed only when our coordinator confirms availability, the price and payment instructions in writing (for example on WhatsApp), and the payment we ask for is received. <Pending>[PENDING BUSINESS CONFIRMATION — advance/full payment rule and deadline]</Pending></li>
          <li>Seats may be limited by group size, transport and forest-department quotas. We cannot hold a seat until the booking is confirmed.</li>
          <li>Where a forest permit must be booked in each participant&apos;s own name, the participant must provide the details required and carry the same government photo ID on the day.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="prices" num={6} title="Prices, Coupons and Payment">
        <Ul>
          <li>Prices are per participant in Indian Rupees and are those shown at the time of the request. The final price is the one confirmed in writing. We will tell you before confirmation what the price includes and excludes. <Pending>[PENDING BUSINESS CONFIRMATION — standard inclusions, exclusions and whether taxes are included]</Pending></li>
          <li>Coupons are checked by our server against their validity dates, minimum group size and usage limits. A coupon cannot be exchanged for cash. If a group falls below a coupon&apos;s minimum size, the discount may no longer apply.</li>
          <li>Payments are made outside the website, as our coordinators instruct. Always pay only through the channels we confirm in writing.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="itineraries" num={7} title="Trek Descriptions, Routes and Itineraries">
        <Ul>
          <li>Trek pages describe the usual route, distance, difficulty, timings and itinerary in good faith. They are a guide, not a guarantee.</li>
          <li>Routes, timings, campsites, meals and transport may change for safety, weather, forest-department rules, permit availability or road conditions. If a change is significant, we will tell you as early as we can and the <Link to="/cancellation-refund-policy" className={A}>Cancellation &amp; Refund Policy</Link> explains your options.</li>
          <li>Photographs on the website show the places as they can appear; conditions on the day may differ.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="participation" num={8} title="Participation Requirements">
        <Ul>
          <li>Arrive at the pickup point on time, with the items on the packing list and any ID required.</li>
          <li>Follow the rules of the Forest Department and other authorities, including group-size limits, time limits, guide requirements and any tracking or registration app they require.</li>
          <li>Bring a reusable lunchbox and water bottle. Single-use plastic and littering are not allowed on our treks.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="fitness" num={9} title="Fitness, Health and Preparation">
        <Ul>
          <li>Treks involve long walks on steep, uneven and slippery ground. Choose a trek that matches your fitness and experience, and prepare for it.</li>
          <li>Tell the trek lead before departure about any medical condition, allergy, medication, pregnancy or recent injury that may affect you. If in doubt, consult a doctor first.</li>
          <li>The trek lead may decide, for your safety or the group&apos;s, that you should not start or continue a section of the trek.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="safety" num={10} title="Safety Instructions and Guide Directions">
        <Ul>
          <li>Follow the safety briefing and the directions of the trek lead and guides at all times, including on pace, turn-around times, staying on the trail and staying with the group.</li>
          <li>Do not leave the group or the marked trail without the trek lead&apos;s permission.</li>
          <li>In an emergency, we will take reasonable steps to get help and contact your emergency contact. Reasonable costs of evacuation or medical treatment that you need are your responsibility unless they were caused by our negligence.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="risks" num={11} title="Risks of Trekking and Outdoor Activities">
        <p>
          Outdoor activities in the Western Ghats and elsewhere carry risks that care can reduce but not remove, including
          falls, slips, sprains and fractures, heat exhaustion, dehydration, leeches and insect bites, wildlife, sudden
          weather changes, flooded streams, landslides, road accidents and limited mobile signal and medical help.
        </p>
        <p>
          By joining a Trek you accept these natural risks. This does not remove our responsibility to plan and run the Trek
          with reasonable care and skill. <Pending>[PENDING BUSINESS CONFIRMATION — whether participants are covered by any insurance; none is promised here]</Pending>
        </p>
      </SectionBlock>

      <SectionBlock id="circumstances" num={12} title="Weather, Terrain, Transport and Unforeseen Events">
        <p>
          Heavy rain, weather warnings, landslides, road closures, forest fires, permit cancellations, government orders,
          strikes and similar events outside our control may delay, change, shorten or cancel a Trek. Your options in each
          case are set out in the <Link to="/cancellation-refund-policy" className={A}>Cancellation &amp; Refund Policy</Link>.
        </p>
      </SectionBlock>

      <SectionBlock id="conduct" num={13} title="Prohibited Activities and Misconduct">
        <p>To keep everyone safe and protect the places we visit, the following are not allowed:</p>
        <Ul>
          <li>alcohol, drugs or other intoxicants before or during a Trek;</li>
          <li>smoking or lighting fires in forest areas, littering, damaging plants, feeding or disturbing wildlife;</li>
          <li>harassment, discrimination, violence, threats or behaviour that endangers others;</li>
          <li>ignoring safety instructions or entering closed or prohibited areas;</li>
          <li>carrying weapons or anything prohibited by law or by forest rules.</li>
        </Ul>
        <p>
          The trek lead may remove a participant who seriously or repeatedly breaks these rules. The financial consequences
          are explained in the <Link to="/cancellation-refund-policy#interrupted" className={A}>Cancellation &amp; Refund Policy</Link>.
        </p>
      </SectionBlock>

      <SectionBlock id="property" num={14} title="Damage to Property">
        <p>
          You are responsible for loss of or damage to vehicles, equipment, homestays or other property caused deliberately
          or negligently by you, and for any fine imposed because you broke a rule. Look after your own belongings; we are
          responsible for loss of them only where it was caused by our negligence.
        </p>
      </SectionBlock>

      <SectionBlock id="media" num={15} title="Photographs, Videos and Reviews">
        <Ul>
          <li>Our team may take photographs and videos during Treks. We publish group photographs only when the participants&apos; consent has been recorded, and we remove a photograph if you withdraw your consent. Tell the trek lead if you do not want to be photographed.</li>
          <li>If you post a review, it must be honest, based on your own experience and lawful. We publish reviews only with your permission and may decline reviews that are abusive, unlawful or not about a Trek. We do not edit the meaning of a review or publish only favourable ones.</li>
          <li>Please respect other participants&apos; privacy when sharing your own photos.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="ip" num={16} title="Intellectual Property">
        <p>
          The website&apos;s design, text, logo, name and our photographs belong to {B.brandName} or are used with
          permission. You may view and share pages for personal, non-commercial use. Do not copy, reproduce or reuse them
          commercially without our written permission. Reviews remain yours; by allowing publication you give us permission
          to display them on our website.
        </p>
      </SectionBlock>

      <SectionBlock id="third-party" num={17} title="Third-Party Services and Links">
        <p>
          The website links to or uses services run by others, such as WhatsApp, Google sign-in, Google Maps, Instagram and
          forest-department portals. Their own terms and privacy policies apply, and we are not responsible for their
          content or availability.
        </p>
      </SectionBlock>

      <SectionBlock id="suspension" num={18} title="Suspension and Termination">
        <Ul>
          <li>You can stop using the website and delete your account at any time (see the <Link to="/privacy-policy#deletion" className={A}>Privacy Policy</Link>).</li>
          <li>We may suspend or close an account, or refuse a booking, if there is misuse, fraud, a security risk, abuse of staff or other participants, or a serious breach of these Terms. Where reasonable we will tell you why first.</li>
          <li>Closing an account does not cancel a confirmed booking; cancellations follow the Cancellation &amp; Refund Policy.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="liability" num={19} title="Liability">
        <Ul>
          <li>We will provide our services with reasonable care and skill. We are responsible for loss caused by our negligence or by a deficiency in our service, as Indian law provides.</li>
          <li>We are not responsible for loss caused by your own breach of these Terms or of safety instructions, by events outside our reasonable control (section 12), or by the acts of independent third parties we do not control, except to the extent we contributed to it.</li>
          <li>We are not liable for indirect losses that were not reasonably foreseeable, such as lost earnings or missed onward travel, unless caused by our negligence.</li>
          <li>Nothing in these Terms limits liability for death or personal injury caused by our negligence, for fraud, or any other liability that cannot be limited under Indian law, including the Consumer Protection Act, 2019. <Pending>[PENDING LEGAL REVIEW — whether any monetary cap is appropriate]</Pending></li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="disputes" num={20} title="Complaints, Disputes and Governing Law">
        <Ul>
          <li>Please contact us first; our Grievance Officer will acknowledge your complaint within 48 hours and aim to resolve it within one month.</li>
          <li>These Terms are governed by the laws of India. Subject to your rights below, courts at Bengaluru, Karnataka have jurisdiction. <Pending>[PENDING LEGAL REVIEW]</Pending></li>
          <li>As a consumer you may also contact the National Consumer Helpline (1915) or file a complaint with the appropriate Consumer Disputes Redressal Commission, including online through e-Daakhil. Nothing in these Terms limits that right.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="changes" num={21} title="Changes to These Terms">
        <p>
          We may update these Terms. The version and date are shown at the top. A confirmed booking is governed by the
          version in force when it was confirmed, unless a change is required by law or is in your favour.
        </p>
      </SectionBlock>

      <SectionBlock id="contact" num={22} title="Contact Information">
        <ContactCard />
      </SectionBlock>
    </LegalDocumentLayout>
  );
}

// ── 3. Cancellation & Refund Policy (/cancellation-refund-policy) ─────────
export function RefundPolicyPage() {
  const P = CANCELLATION_POLICY;
  const sections = [
    { id: 'summary', title: 'Summary' },
    { id: 'definitions', title: 'Definitions' },
    { id: 'how-to-cancel', title: 'How to Cancel' },
    { id: 'received', title: 'When a Request Counts as Received' },
    { id: 'fee-structure', title: 'Cancellation Fee Structure' },
    { id: 'calculation', title: 'How Refunds Are Calculated' },
    { id: 'deductions', title: 'Payment and Third-Party Charges' },
    { id: 'no-show', title: 'No-Show and Late Arrival' },
    { id: 'group', title: 'Partial and Group Cancellations' },
    { id: 'transfer', title: 'Transferring a Booking' },
    { id: 'operator', title: 'Cancellation by Anthariksha Trekkers' },
    { id: 'weather', title: 'Weather, Landslides, Road Closures and Government Orders' },
    { id: 'safety', title: 'Safety Concerns and Emergencies' },
    { id: 'reschedule', title: 'Rescheduling and Alternative Treks' },
    { id: 'interrupted', title: 'Incomplete or Interrupted Treks' },
    { id: 'force-majeure', title: 'Exceptional Circumstances' },
    { id: 'refund-timing', title: 'Refund Processing' },
    { id: 'complaints', title: 'Refund Complaints' }
  ];

  return (
    <LegalDocumentLayout
      docKey="refund"
      title="Cancellation & Refund Policy"
      subtitle="How to cancel, what it costs, when you get your money back, and what happens when weather or safety forces a change."
      version={POLICY_VERSIONS.refund}
      sections={sections}
    >
      <SectionBlock id="summary" num={1} title="Summary">
        <InShort>
          cancel in writing on an official channel; the earlier you cancel, the more you get back; if we cancel, you choose
          between a new date and a refund; refunds go back to the original payment method.
        </InShort>
        {!P.approved && (
          <p className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-[13.5px] text-amber-950">
            <strong>Proposed policy.</strong> The cancellation charges below are placeholders. Anthariksha Trekkers must set
            and approve them, after legal review, before this policy is published or applied to any booking.
          </p>
        )}
        <p>
          This policy applies to confirmed bookings (see our <Link to="/terms-and-conditions#bookings" className={A}>Terms &amp; Conditions</Link>).
          A booking request that was never confirmed can be withdrawn at any time at no cost.
        </p>
      </SectionBlock>

      <SectionBlock id="definitions" num={2} title="Definitions">
        <Ul>
          <li><strong>Departure time</strong>: the scheduled departure date and time from the first pickup point in Bangalore, as confirmed for your booking.</li>
          <li><strong>Trek fee</strong>: the confirmed price per participant after any coupon.</li>
          <li><strong>Amount paid</strong>: what you actually paid us for that participant.</li>
          <li><strong>Cancellation charge</strong>: the part of the trek fee we keep when you cancel (section 5). It is separate from third-party charges (section 7).</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="how-to-cancel" num={3} title="How to Cancel">
        <Ul>
          <li>Send a cancellation request in writing, either on WhatsApp to <a href={B.supportPhoneHref} className={A}>{B.supportPhone}</a> or by email to {B.supportEmail}.</li>
          <li>Include the booking person&apos;s name, the trek and date, the names of the participants who are cancelling, and your booking reference if you have one (shown in <Link to="/my-bookings" className={A}>My Bookings</Link>).</li>
          <li>We will acknowledge your request in writing. If you do not receive an acknowledgement within 24 hours, please contact us again. Phone calls and messages to individual staff members are not enough on their own.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="received" num={4} title="When a Request Counts as Received">
        <p>
          A cancellation counts as received at the date and time (Indian Standard Time) it reaches one of the official
          channels above, as shown by the WhatsApp or email timestamp. The notice period is counted from that moment to the
          departure time.
        </p>
      </SectionBlock>

      <SectionBlock id="fee-structure" num={5} title="Cancellation Fee Structure">
        <p>The charge depends on how much notice you give. It is applied per cancelling participant.</p>
        <Table
          head={['Cancellation request received', 'Cancellation charge (retained)', 'Refund of the trek fee']}
          rows={P.tiers.map((t) => [t.label, chargeLabel(t), refundLabel(t)])}
        />
        <p className="text-[13.5px] text-muted">
          Example of how the table is applied: if a tier&apos;s charge is X% and the trek fee is ₹4,000, we keep X% of ₹4,000
          and refund the rest of the amount paid, less any third-party charges permitted by section 7. We will always show
          the calculation in writing.
        </p>
      </SectionBlock>

      <SectionBlock id="calculation" num={6} title="How Refunds Are Calculated">
        <p className="rounded-xl border border-line bg-mist-50 p-4 font-mono text-[13px]">
          Refund = Amount paid − (Trek fee × cancellation charge %) − permitted third-party charges
        </p>
        <Ul>
          <li>The refund is never more than the amount paid and never less than zero.</li>
          <li>If you paid only an advance and the charge is larger than the advance, you will not be asked to pay the difference. <Pending>[PENDING BUSINESS CONFIRMATION]</Pending></li>
          <li>Instead of a refund, you may choose a credit for a future trek where we offer one. A credit is always optional; we will not force you to take one instead of a refund you are entitled to. <Pending>[PENDING BUSINESS CONFIRMATION — credit validity period]</Pending></li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="deductions" num={7} title="Payment and Third-Party Charges">
        <Ul>
          <li>We do not currently take payments on this website, so no online payment-gateway fee applies to bookings paid outside the site.</li>
          <li>If we introduce online payment in the future, we will deduct a gateway or transaction fee only if it was shown to you before you paid and the provider does not refund it to us.</li>
          <li>Other deductions are limited to costs already paid to third parties for your seat that cannot be recovered, such as a forest permit issued in your name, and only with written proof. They are never used to keep an extra profit.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="no-show" num={8} title="No-Show and Late Arrival">
        <Ul>
          <li>The group leaves the pickup point at the confirmed time. We wait up to {valueOr(P.lateArrivalWaitMinutes, ' minutes')} where it is safe to do so.</li>
          <li>A participant who does not arrive, or arrives after the group has left, is treated as a no-show and the no-show charge in section 5 applies.</li>
          <li>If you are running late, call us at once. We will try to help you join at a later point if it is practical and safe, but cannot guarantee it.</li>
          <li>A participant refused entry by an authority because they did not bring the ID required for their permit is also treated as a no-show.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="group" num={9} title="Partial and Group Cancellations">
        <Ul>
          <li>Cancellation charges apply only to the participants who cancel. The rest of the group&apos;s booking continues.</li>
          <li>If a group discount or coupon has a minimum group size and the group falls below it, the discount may be recalculated for the remaining participants. We will show the new amount before applying it.</li>
          <li>Private or custom trips may have separate terms agreed in writing before confirmation; where they differ, the written terms apply.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="transfer" num={10} title="Transferring a Booking">
        <Ul>
          <li>You may ask to transfer your seat to another person up to {valueOr(P.transferCutoffHours, ' hours')} before departure, if they meet the trek&apos;s requirements and accept our Terms.</li>
          <li>Some forest treks must be booked in each trekker&apos;s own name with ID checked at the start. Once such a permit has been issued, a transfer may not be possible, or may need a new permit at the new participant&apos;s cost.</li>
          <li>You may also ask to move to another date of the same trek, subject to availability. <Pending>[PENDING BUSINESS CONFIRMATION — whether a date change is free, and up to when]</Pending></li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="operator" num={11} title="Cancellation by Anthariksha Trekkers">
        <p>If we cancel a confirmed Trek for a reason within our control (for example, too few participants or a staffing or transport problem):</p>
        <Ul>
          <li>we will tell you as early as possible, and in any case before the departure time;</li>
          <li>you may choose a full refund of the amount paid, or a move to another date or trek;</li>
          <li>no cancellation or third-party charges are deducted. <Pending>[PENDING LEGAL REVIEW — whether compensation equal to the cancellation charge we would have applied is also payable]</Pending></li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="weather" num={12} title="Weather, Landslides, Road Closures and Government Orders">
        <p>
          If heavy rainfall, an official weather warning, a landslide, a road closure, a forest closure or permit
          cancellation, or another government restriction prevents a Trek from going ahead safely before it starts:
        </p>
        <Ul>
          <li>we will offer an alternative date or a suitable alternative trek where possible; and</li>
          <li>if you do not want the alternative, you may choose a refund of the amount paid. <Pending>[PENDING BUSINESS CONFIRMATION — proposal is a full refund; the owner may decide to deduct documented non-recoverable third-party costs, which must then be stated here]</Pending></li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="safety" num={13} title="Safety Concerns and Emergencies">
        <p>
          The trek lead may change, shorten or stop a Trek if continuing would be unsafe, including because of weather,
          terrain, wildlife, a medical emergency in the group, or a direction from the authorities. These decisions are made
          for everyone&apos;s safety and are final on the day. What you get back is explained in section 15.
        </p>
      </SectionBlock>

      <SectionBlock id="reschedule" num={14} title="Rescheduling and Alternative Treks">
        <Ul>
          <li>Where we offer an alternative date or trek and it costs more, you may pay the difference or choose a refund instead. If it costs less, we refund the difference.</li>
          <li>Accepting an alternative is your choice. If you decline it, the refund rules in sections 11 and 12 apply.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="interrupted" num={15} title="Incomplete or Interrupted Treks">
        <Ul>
          <li>If a Trek is stopped or shortened after it starts for the reasons in sections 12 or 13, we will refund the part of the amount paid for services not provided that we can recover or have not yet spent (for example, an unused night&apos;s stay or meal). <Pending>[PENDING BUSINESS CONFIRMATION]</Pending></li>
          <li>If you choose to leave a Trek early for personal reasons, no refund is due for the unused part, except for costs we are able to recover.</li>
          <li>If the trek lead removes a participant for a serious breach of the conduct or safety rules in our Terms, no refund is due for that Trek. Any extra cost of the participant&apos;s return is their responsibility. <Pending>[PENDING LEGAL REVIEW]</Pending></li>
          <li>If a Trek is interrupted because of our own fault, you are entitled to a fair refund for the part not provided, and section 11 applies.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="force-majeure" num={16} title="Exceptional Circumstances">
        <p>
          Exceptional events outside anyone&apos;s reasonable control, such as natural disasters, epidemics, war, civil unrest
          or major transport shutdowns, are handled under section 12. We will not use such an event as a reason to keep
          money for services we did not provide, except for documented third-party costs that cannot be recovered and that
          we have told you about.
        </p>
      </SectionBlock>

      <SectionBlock id="refund-timing" num={17} title="Refund Processing">
        <Ul>
          <li>We confirm the refund amount, with the calculation, in writing.</li>
          <li>Approved refunds are sent to the original payment method within {valueOr(P.refundProcessingWorkingDays, ' working days')} of approval. Your bank or payment app may take a few extra days to show it.</li>
          <li>Refunds are made in Indian Rupees. Where the original payment method is no longer available, we will agree another method with you in writing.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="complaints" num={18} title="Refund Complaints">
        <p>
          If you disagree with a cancellation or refund decision, write to our Grievance Officer with your booking details.
          We will acknowledge your complaint within 48 hours and aim to resolve it within one month. You may also contact the
          National Consumer Helpline (1915) or approach the appropriate Consumer Disputes Redressal Commission (including
          online through e-Daakhil). Nothing in this policy limits your rights under the Consumer Protection Act, 2019.
        </p>
        <ContactCard />
      </SectionBlock>
    </LegalDocumentLayout>
  );
}

// ── 4. Cookie Policy (/cookie-policy) ──────────────────────────────────────
const STORAGE_INVENTORY = [
  ['anth-auth', 'Local storage', 'Strictly necessary', 'Keeps you signed in (Supabase sign-in session).', 'Until you sign out; the session token renews automatically'],
  ['anth-auth-code-verifier', 'Local storage', 'Strictly necessary', 'Completes secure sign-in, email-link and password-reset flows.', 'Removed when the sign-in step finishes'],
  ['anth:consent:v1', 'Local storage', 'Strictly necessary', 'Remembers your cookie choices and the policy version.', 'Until you change them, or the policy version changes'],
  ['anth:consent:sid', 'Local storage', 'Strictly necessary', 'Random identifier attached to the record of your cookie choices.', 'Until you clear site data'],
  ['anth:consent:server-version', 'Session storage', 'Strictly necessary', 'The current cookie policy version.', 'Until the tab is closed'],
  ['anth:pending-consent:v1', 'Local storage', 'Strictly necessary', 'Holds your registration acceptances until your account is confirmed.', 'Removed once saved to your account'],
  ['anth:wishlist:v1', 'Local storage', 'Strictly necessary (a feature you use)', 'Treks you saved to your wishlist on this device.', 'Until you remove them or clear site data'],
  ['anth:planner-prefill', 'Local storage', 'Strictly necessary (a feature you use)', 'Pre-fills the trip planner from the page you came from.', 'Overwritten on next use'],
  ['anth-ann-dismissed', 'Local storage', 'Strictly necessary (a feature you use)', 'Remembers that you closed the announcement bar.', 'Until you clear site data'],
  ['anth-theme-cache', 'Local storage', 'Strictly necessary (site display)', 'A copy of the site’s current public colour theme, so pages open in the right colours. Contains no personal data.', 'Refreshed on each visit; ignored after 7 days'],
  ['anth-admin-* (staff only)', 'Session / local storage', 'Strictly necessary', 'Security state for staff sign-in (lockout timer, sign-out reason) and a staff-only theme preview that expires after 2 hours.', 'Until the tab is closed or the timer expires']
];

export function CookiePolicyPage() {
  const sections = [
    { id: 'summary', title: 'Summary' },
    { id: 'what', title: 'What Cookies and Browser Storage Are' },
    { id: 'what-we-use', title: 'Categories We Use' },
    { id: 'inventory', title: 'Exact Storage Used by This Website' },
    { id: 'embeds', title: 'Third-Party Services' },
    { id: 'analytics', title: 'Analytics and Marketing' },
    { id: 'manage', title: 'Managing or Withdrawing Consent' },
    { id: 'changes', title: 'Changes and Contact' }
  ];

  return (
    <LegalDocumentLayout
      docKey="cookies"
      title="Cookie Policy"
      subtitle="Exactly which cookies and browser storage this website uses, why, for how long, and how to change your choice."
      version={POLICY_VERSIONS.cookies}
      sections={sections}
    >
      <SectionBlock id="summary" num={1} title="Summary">
        <InShort>
          this website sets no advertising or analytics cookies. It uses browser storage to keep you signed in and remember
          your choices. The Google map on the Contact page loads only if you allow it.
        </InShort>
      </SectionBlock>

      <SectionBlock id="what" num={2} title="What Cookies and Browser Storage Are">
        <p>
          Cookies are small files a website saves in your browser. Local and session storage work in a similar way. This
          website itself does not set any cookies: it uses local and session storage. Third-party services may set their own
          cookies when they load (section 5).
        </p>
      </SectionBlock>

      <SectionBlock id="what-we-use" num={3} title="Categories We Use">
        <div className="space-y-3">
          {COOKIE_CATEGORIES.map((cat) => (
            <div key={cat.key} className="rounded-xl border border-line bg-mist-50 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-forest-900">{cat.label}</h3>
                <span className="rounded-full bg-white border border-line px-2.5 py-0.5 text-[11.5px] font-semibold text-muted">
                  {cat.required ? 'Always active' : 'Off until you allow it'}
                </span>
              </div>
              <p className="mt-1.5 text-[14px] text-charcoal">{cat.description}</p>
            </div>
          ))}
        </div>
      </SectionBlock>

      <SectionBlock id="inventory" num={4} title="Exact Storage Used by This Website">
        <Table head={['Name', 'Type', 'Category', 'Purpose', 'How long']} rows={STORAGE_INVENTORY} />
        <p className="text-[13.5px] text-muted">
          Wishlist, trip-planner and announcement storage is created only when you use those features, and stays on your
          device.
        </p>
      </SectionBlock>

      <SectionBlock id="embeds" num={5} title="Third-Party Services">
        <Table
          head={['Service', 'Category', 'Loads before consent?', 'Details']}
          rows={SDK_AUDIT_INVENTORY.map((i) => [i.name, i.category, i.loadsBeforeConsent ? 'Yes' : 'No', i.action])}
        />
        <p>
          The Google map on our <Link to="/contact" className={A}>Contact page</Link> does not load, and sends nothing to
          Google, until you allow Functional cookies or press &ldquo;Enable Map Embed&rdquo;. Once loaded, Google may set its own
          cookies under <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" className={A}>Google&apos;s Privacy Policy</a>;
          we cannot see or control their retention periods.
        </p>
      </SectionBlock>

      <SectionBlock id="analytics" num={6} title="Analytics and Marketing">
        <p>
          No analytics or marketing tracker is installed: there is no Google Analytics, Google Tag Manager, Meta Pixel,
          PostHog or similar tool. Our security settings block such scripts from loading. The Analytics and Marketing
          switches are kept so that, if we ever add such a tool, it will load only for visitors who have turned the switch
          on. We would update this policy and ask for your consent first.
        </p>
      </SectionBlock>

      <SectionBlock id="manage" num={7} title="Managing or Withdrawing Consent">
        <Ul>
          <li>When you first visit, choose <strong>Accept all</strong>, <strong>Reject non-essential</strong> or <strong>Customize</strong>. Both main choices are equally easy.</li>
          <li>You can change or withdraw your choice at any time using <strong>Cookie Settings</strong> in the footer of every page, or the button below. Withdrawing is as easy as giving consent.</li>
          <li>When the policy version changes, we ask you again.</li>
          <li>You can also delete stored data in your browser settings. If you delete <code>anth-auth</code>, you will be signed out.</li>
        </Ul>
        <button type="button" onClick={openCookieSettings} className="btn btn-primary">
          Open Cookie Settings
        </button>
      </SectionBlock>

      <SectionBlock id="changes" num={8} title="Changes and Contact">
        <p>
          We update this policy whenever we add or remove a service that uses cookies or browser storage. For questions,
          see the contact details in our <Link to="/privacy-policy#grievance" className={A}>Privacy Policy</Link>.
        </p>
      </SectionBlock>
    </LegalDocumentLayout>
  );
}

// ── 5. Data Protection & Retention (/data-protection) ──────────────────────
export function DataProtectionPage() {
  const sections = [
    { id: 'security', title: 'Security & Access Controls' },
    { id: 'retention-schedule', title: 'Retention Schedule & Legal Exceptions' },
    { id: 'erasure', title: 'Account Deletion & Data Portability' }
  ];

  return (
    <LegalDocumentLayout
      docKey="data_protection"
      title="Data Protection & Retention Policy"
      subtitle="Technical safeguards, database isolation rules, retention schedules, and statutory exceptions."
      version={POLICY_VERSIONS.dataProtection}
      sections={sections}
    >
      <SectionBlock id="security" num={1} title="Security & Access Controls">
        <ul className="list-disc pl-5 space-y-2">
          <li>Transport security over HTTPS and restrictive Content-Security-Policy headers in deployment configuration.</li>
          <li>Row Level Security (RLS) isolating customer profiles, bookings, legal acceptances, and privacy requests to `auth.uid()`.</li>
          <li>Staff access requires a named account with an assigned administrator role, two-factor authentication (TOTP), a registered admin session with idle timeout, and server-side permission checks; administrative actions are audit-logged.</li>
        </ul>
      </SectionBlock>

      <SectionBlock id="retention-schedule" num={2} title="Retention Schedule & Legal Exceptions">
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-[13.5px]">
            <thead className="bg-mist-50 border-b border-line text-[11.5px] uppercase tracking-wider text-muted">
              <tr>
                <th className="p-3">Record Category</th>
                <th className="p-3">Retention Window</th>
                <th className="p-3">Legal Basis &amp; Exception</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {RETENTION_RULES.map((row) => (
                <tr key={row.recordType}>
                  <td className="p-3 font-semibold text-forest-900 align-top">{row.recordType}</td>
                  <td className="p-3 align-top">{row.retentionPeriod}</td>
                  <td className="p-3 align-top">
                    <div>{row.legalBasis}</div>
                    <div className="mt-1 text-[12.5px] text-muted">{row.exception}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionBlock>

      <SectionBlock id="erasure" num={3} title="Account Deletion & Data Portability">
        <p>
          Signed-in customers can download a structured JSON archive of their personal records or submit a verified
          account deletion request inside <Link to="/account/privacy" className="font-semibold text-sky-700 hover:underline">/account/privacy</Link>.
          Deletion anonymizes profile PII after verification while retaining statutory accounting snapshots and legal
          consent audit entries where required by law.
        </p>
      </SectionBlock>
    </LegalDocumentLayout>
  );
}

// ── 6. Subprocessor Register (/subprocessors) ──────────────────────────────
export function SubprocessorsPage() {
  const sections = [
    { id: 'register', title: 'Verified Infrastructure & Third-Party Services' },
    { id: 'dpa-notes', title: 'DPA Execution & Change Notification' }
  ];

  return (
    <LegalDocumentLayout
      docKey="subprocessors"
      title="Subprocessor Register"
      subtitle="Live inventory of infrastructure, authentication, hosting, and optional third-party services referenced in our application."
      version={POLICY_VERSIONS.subprocessors}
      sections={sections}
    >
      <SectionBlock id="register" num={1} title="Verified Infrastructure & Third-Party Services">
        <div className="space-y-4">
          {VERIFIED_SUBPROCESSORS.map((sp) => (
            <div key={sp.name} className="rounded-xl border border-line bg-mist-50 p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-[16px] text-forest-900">{sp.name}</h3>
                <span className="rounded-full bg-white border border-line px-2.5 py-0.5 text-[11.5px] font-semibold text-muted">
                  Reviewed {sp.lastReviewed}
                </span>
              </div>
              <p className="text-[13.5px]"><strong>Service:</strong> {sp.service}</p>
              <p className="text-[13.5px]"><strong>Purpose:</strong> {sp.purpose}</p>
              <p className="text-[13.5px]"><strong>Data Categories:</strong> {sp.dataCategories}</p>
              <p className="text-[13.5px]"><strong>Region / Hosting:</strong> {sp.hostingLocation}</p>
              <p className="text-[13.5px]"><strong>DPA Status:</strong> {sp.dpaStatus}</p>
              <a
                href={sp.privacyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-[13px] font-semibold text-sky-700 hover:underline"
              >
                Vendor Privacy Notice ↗
              </a>
            </div>
          ))}
        </div>
      </SectionBlock>

      <SectionBlock id="dpa-notes" num={2} title="DPA Execution & Change Notification">
        <p>
          Anthariksha Trekkers updates this register whenever a new vendor or SDK is integrated into the website. DPA
          executions with hosting and database providers remain tracked internally pending formal sign-off by the owner.
        </p>
      </SectionBlock>
    </LegalDocumentLayout>
  );
}

// ── 7. Booking Policy (/booking-policy) ────────────────────────────────────
export function BookingPolicyPage() {
  const sections = [
    { id: 'enquiry-model', title: 'Enquiry Request & Batch Confirmation' },
    { id: 'pricing-coupons', title: 'Authoritative Pricing, Statuses & Coupons' },
    { id: 'pickups-permits', title: 'Pickups, Permits & Participant Conduct' }
  ];

  return (
    <LegalDocumentLayout
      docKey="booking"
      title="Booking Policy"
      subtitle="How trip enquiries, authoritative pricing statuses, permits, and seat confirmations work on Anthariksha Trekkers."
      version={POLICY_VERSIONS.terms}
      sections={sections}
    >
      <SectionBlock id="enquiry-model" num={1} title="Enquiry Request & Batch Confirmation">
        <InShort>submitting a booking request logs your preferred trip and headcount without charging online; coordinators verify slots and confirm departures officially.</InShort>
        <Ul>
          <li>All public requests create an authenticated booking enquiry tied to your account inside <Link to="/my-bookings" className={A}>My Bookings</Link>.</li>
          <li>A booking request is confirmed only after seat availability, pickup coordination, and payment confirmation are recorded by our operations desk.</li>
          <li>Adult participants (18+) must self-register; minor bookings require verified guardian consent recorded per our <Link to="/privacy-policy#children" className={A}>Privacy Policy</Link>.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="pricing-coupons" num={2} title="Authoritative Pricing, Statuses & Coupons">
        <Ul>
          <li>Trips display live authoritative statuses: <strong>Available</strong> (open for enquiry with listed tariff), <strong>Coming Soon</strong> (upcoming trips whose tariff may be optional), or <strong>Closed</strong> (new bookings paused).</li>
          <li>Every coupon code and total estimate is recalculated and validated server-side before submission.</li>
          <li>Cancellations, reschedules, and refunds follow the schedule published in our <Link to="/cancellation-refund-policy" className={A}>Cancellation &amp; Refund Policy</Link>.</li>
        </Ul>
      </SectionBlock>

      <SectionBlock id="pickups-permits" num={3} title="Pickups, Permits & Participant Conduct">
        <Ul>
          <li>Final Bangalore pickup points and departure timings are communicated 4–6 hours prior to departure via verified coordinator channels.</li>
          <li>Reserved forest routes require compliance with Forest Department permits, government photo ID verification, reusable lunchbox rules, and trek-specific <Link to="/explore#guidelines" className={A}>Safety Guidelines</Link>.</li>
        </Ul>
      </SectionBlock>
    </LegalDocumentLayout>
  );
}

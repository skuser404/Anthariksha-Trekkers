/**
 * Six public legal & compliance pages tailored specifically to Anthariksha Trekkers
 * and verified against the actual codebase, Supabase tables, and third-party services.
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
import { COOKIE_CATEGORIES, openCookieSettings } from '../../lib/consent.js';

function SectionBlock({ id, num, title, children }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-3">
      <h2 className="serif text-[22px] sm:text-[24px] font-medium text-forest-900">
        {num}. {title}
      </h2>
      <div className="space-y-3 text-[15px] leading-relaxed text-charcoal">{children}</div>
    </section>
  );
}

// ── 1. Privacy Policy (/privacy-policy) ────────────────────────────────────
export function PrivacyPolicyPage() {
  const sections = [
    { id: 'who-we-are', title: 'Who We Are & Scope' },
    { id: 'data-we-collect', title: 'Personal Data We Collect' },
    { id: 'how-we-use', title: 'How We Use Your Data & Legal Basis' },
    { id: 'sharing', title: 'Who We Share Data With' },
    { id: 'children', title: "Children's & Minor Participant Policy" },
    { id: 'retention', title: 'Data Retention & Deletion' },
    { id: 'rights', title: 'Your Privacy Rights & Self-Service Controls' },
    { id: 'grievance', title: 'Grievance Redressal & Contact' }
  ];

  return (
    <LegalDocumentLayout
      docKey="privacy"
      title="Privacy Policy"
      subtitle="Transparent explanation of what customer and trekker data Anthariksha Trekkers collects, why we need it, and how you control it."
      version={POLICY_VERSIONS.privacy}
      sections={sections}
    >
      <SectionBlock id="who-we-are" num={1} title="Who We Are & Scope">
        <p>
          This Privacy Policy applies to visitors, registered members, and trek participants using{' '}
          <strong>{BUSINESS_IDENTITY.brandName}</strong> ({BUSINESS_IDENTITY.websiteUrl}) operating from{' '}
          {BUSINESS_IDENTITY.operatingCity}.
        </p>
        <p className="rounded-xl bg-mist-50 border border-line p-4 text-[13.5px]">
          <strong>Legal Operator:</strong> {BUSINESS_IDENTITY.legalEntityName}
          <br />
          <strong>Registered Office:</strong> {BUSINESS_IDENTITY.registeredAddress}
          <br />
          <strong>Registration / GSTIN:</strong> {BUSINESS_IDENTITY.registrationNumber} ·{' '}
          {BUSINESS_IDENTITY.gstNumber}
        </p>
      </SectionBlock>

      <SectionBlock id="data-we-collect" num={2} title="Personal Data We Collect">
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Account &amp; Profile Data:</strong> Full name, email address, phone number, optional date of birth,
            optional gender, avatar URL, and authentication provider metadata (`email` or `google`).
          </li>
          <li>
            <strong>Booking &amp; Trip Planning Data:</strong> Selected trek or experience, travel dates, participant
            count, emergency/special requests, food preferences, stay/transport choices, and coupon/pricing snapshots.
          </li>
          <li>
            <strong>Contact &amp; Enquiry Messages:</strong> Name, email/phone, and message text submitted through the
            contact form or customer-initiated WhatsApp handoff.
          </li>
          <li>
            <strong>Consent &amp; Audit Records:</strong> Versions and timestamps of Terms/Privacy acceptance, optional
            marketing opt-in choices, unsubscribe suppression entries, and cookie preference selections.
          </li>
          <li>
            <strong>Device &amp; Session Storage:</strong> Strictly necessary session authentication tokens
            (`anth-auth`), local wishlist items, and your cookie banner choice (`anth:consent:v1`). We do <strong>not</strong>{' '}
            run Google Analytics, Meta Pixel, behavioral advertising trackers, or AI profiling SDKs.
          </li>
        </ul>
      </SectionBlock>

      <SectionBlock id="how-we-use" num={3} title="How We Use Your Data & Legal Basis">
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Service Delivery &amp; Trek Coordination:</strong> Authenticating accounts, processing trek booking
            requests, applying verified promotional coupons, and coordinating pickup logistics.
          </li>
          <li>
            <strong>Safety &amp; Communication:</strong> Sending itinerary updates, departure advisories, and responding
            to support messages.
          </li>
          <li>
            <strong>Consent-Based Updates:</strong> Promotional newsletters or trek departure announcements are sent{' '}
            <em>only</em> when you actively opt in via unchecked consent boxes, and can be withdrawn at any time.
          </li>
          <li>
            <strong>Security &amp; Legal Compliance:</strong> Protecting admin portals with authentication, role checks,
            and maintaining audit evidence required under Indian contract, tax, and applicable data protection laws.
          </li>
        </ul>
      </SectionBlock>

      <SectionBlock id="sharing" num={4} title="Who We Share Data With">
        <p>
          We never sell or rent personal data. Operational hosting, database storage, and optional user-enabled map embeds
          rely solely on vetted infrastructure providers listed in our{' '}
          <Link to="/subprocessors" className="font-semibold text-sky-700 hover:underline">
            Subprocessor Register
          </Link>
          . Clicking WhatsApp links opens a customer-initiated chat directly with Anthariksha Trekkers on WhatsApp.
        </p>
      </SectionBlock>

      <SectionBlock id="children" num={5} title="Children's & Minor Participant Policy">
        <p>
          Self-service online account registration requires users to confirm they are at least <strong>18 years old</strong>.
          Trek participants under 18 require verified parent or legal guardian authorization before an account or trek
          participation record can be approved. We do not collect government ID scans on public forms for age checks, and
          accounts flagged for minor participation enter a coordinator verification workflow.
        </p>
      </SectionBlock>

      <SectionBlock id="retention" num={6} title="Data Retention & Deletion">
        <p>
          We retain customer profiles while your account stays active. When you request account deletion via your{' '}
          <Link to="/account/privacy" className="font-semibold text-sky-700 hover:underline">
            Privacy Dashboard
          </Link>
          , profile identifiers are anonymized after verification, except records strictly required for open bookings,
          statutory financial/tax accounting, fraud prevention, or consent proof. Full schedules are published on our{' '}
          <Link to="/data-protection" className="font-semibold text-sky-700 hover:underline">
            Data Protection &amp; Retention
          </Link>{' '}
          page.
        </p>
      </SectionBlock>

      <SectionBlock id="rights" num={7} title="Your Privacy Rights & Self-Service Controls">
        <p>Depending on applicable law (including India&apos;s Digital Personal Data Protection framework and GDPR principles), you may:</p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>Access and edit your profile information directly in <Link to="/profile" className="font-semibold text-sky-700 hover:underline">My Profile</Link>.</li>
          <li>Download a machine-readable JSON copy of your personal records in <Link to="/account/privacy" className="font-semibold text-sky-700 hover:underline">Privacy &amp; Data Dashboard</Link>.</li>
          <li>Withdraw marketing consent via the Dashboard or our <Link to="/unsubscribe" className="font-semibold text-sky-700 hover:underline">Unsubscribe page</Link>.</li>
          <li>Change or withdraw optional cookie/map permissions via <button type="button" onClick={openCookieSettings} className="font-semibold text-sky-700 hover:underline">Cookie Settings</button>.</li>
          <li>Submit a formal deletion, correction, or grievance request through the Privacy Dashboard.</li>
        </ul>
      </SectionBlock>

      <SectionBlock id="grievance" num={8} title="Grievance Redressal & Contact">
        <p className="rounded-xl bg-mist-50 border border-line p-4 text-[13.5px]">
          <strong>Designated Grievance Officer:</strong> {BUSINESS_IDENTITY.grievanceOfficerName}
          <br />
          <strong>Privacy &amp; Grievance Contact:</strong> {BUSINESS_IDENTITY.grievanceOfficerContact}
          <br />
          <strong>Phone / WhatsApp Support:</strong> {BUSINESS_IDENTITY.supportPhone}
        </p>
      </SectionBlock>
    </LegalDocumentLayout>
  );
}

// ── 2. Terms & Conditions (/terms-and-conditions) ──────────────────────────
export function TermsConditionsPage() {
  const sections = [
    { id: 'acceptance', title: 'Acceptance of Terms' },
    { id: 'eligibility', title: 'Account Eligibility & Guardian Rules' },
    { id: 'bookings', title: 'Trek Bookings, Pricing & Coupons' },
    { id: 'safety', title: 'Outdoor Risk, Conduct & Environmental Rules' },
    { id: 'cancellations', title: 'Schedule Changes & Weather Force Majeure' },
    { id: 'liability', title: 'Limitation of Liability & Governing Law' }
  ];

  return (
    <LegalDocumentLayout
      docKey="terms"
      title="Terms & Conditions"
      subtitle="Terms governing account registration, trek enquiries, bookings, coupon usage, safety conduct, and dispute resolution."
      version={POLICY_VERSIONS.terms}
      sections={sections}
    >
      <SectionBlock id="acceptance" num={1} title="Acceptance of Terms">
        <p>
          By creating an account or submitting a booking enquiry with <strong>{BUSINESS_IDENTITY.brandName}</strong>, you
          confirm that you have read and agreed to these Terms &amp; Conditions along with our{' '}
          <Link to="/privacy-policy" className="font-semibold text-sky-700 hover:underline">Privacy Policy</Link> and{' '}
          <Link to="/refund-policy" className="font-semibold text-sky-700 hover:underline">Refund &amp; Cancellation Policy</Link>.
        </p>
      </SectionBlock>

      <SectionBlock id="eligibility" num={2} title="Account Eligibility & Guardian Rules">
        <p>
          Online customer accounts are intended for individuals aged 18 years or older. Participants under 18 may only join
          treks with verified parent/legal guardian consent recorded and approved by our team prior to departure. You are
          responsible for keeping account credentials secure and providing accurate contact details.
        </p>
      </SectionBlock>

      <SectionBlock id="bookings" num={3} title="Trek Bookings, Pricing & Coupons">
        <ul className="list-disc pl-5 space-y-2">
          <li>
            Published per-person trek prices reflect the current catalogue snapshot shown at checkout/booking time. Online
            submissions record booking details and confirm final payment/slot instructions with our trek coordinators.
          </li>
          <li>
            Promotional coupon codes (when active) are validated server-side against validity windows, minimum traveller
            thresholds, and single-use limits per customer. Tampering or duplicate automated redemptions are void.
          </li>
        </ul>
      </SectionBlock>

      <SectionBlock id="safety" num={4} title="Outdoor Risk, Conduct & Environmental Rules">
        <ul className="list-disc pl-5 space-y-2">
          <li>
            Mountain and forest trekking in the Western Ghats involves natural weather, steep terrain, and wildlife risks.
            Participants must disclose relevant medical conditions to trek leads before departure.
          </li>
          <li>
            Zero-plastic &amp; mandatory lunchbox policy: single-use plastic wrappers and littering on trails are strictly
            prohibited; participants must carry reusable containers as briefed.
          </li>
          <li>
            Alcohol, illicit substances, and unsafe deviation from group trails are grounds for immediate removal from an
            expedition without refund.
          </li>
        </ul>
      </SectionBlock>

      <SectionBlock id="cancellations" num={5} title="Schedule Changes & Weather Force Majeure">
        <p>
          Forest department permit closures, monsoon alerts, landslides, or government restrictions may require itinerary
          rerouting, rescheduling, or cancellation for participant safety. Refund and credit terms appear in our{' '}
          <Link to="/refund-policy" className="font-semibold text-sky-700 hover:underline">Refund &amp; Cancellation Policy</Link>.
        </p>
      </SectionBlock>

      <SectionBlock id="liability" num={6} title="Limitation of Liability & Governing Law">
        <p>
          To the maximum extent permitted by applicable Indian law, {BUSINESS_IDENTITY.brandName} is not liable for
          indirect, incidental, or personal-belonging losses during transit or treks, without limiting liability where
          prohibited by statute.
        </p>
        <p className="rounded-xl bg-mist-50 border border-line p-4 text-[13.5px]">
          <strong>Governing Jurisdiction:</strong> Courts in Bengaluru, Karnataka, India{' '}
          <span className="text-amber-800 font-semibold">[PENDING LEGAL REVIEW]</span>.
        </p>
      </SectionBlock>
    </LegalDocumentLayout>
  );
}

// ── 3. Refund & Cancellation Policy (/refund-policy) ───────────────────────
export function RefundPolicyPage() {
  const sections = [
    { id: 'customer-cancel', title: 'Customer-Initiated Cancellations' },
    { id: 'operator-cancel', title: 'Anthariksha-Initiated / Weather Cancellations' },
    { id: 'processing', title: 'Refund Timelines & Contact' }
  ];

  return (
    <LegalDocumentLayout
      docKey="refund"
      title="Refund & Cancellation Policy"
      subtitle="Clear cancellation windows, rescheduling options, and permit-closure rules for weekend treks and custom trips."
      version={POLICY_VERSIONS.refund}
      sections={sections}
    >
      <SectionBlock id="customer-cancel" num={1} title="Customer-Initiated Cancellations">
        <p className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-[13.5px] text-amber-950">
          <strong>[PENDING BUSINESS CONFIRMATION]</strong> Exact slab percentages and non-refundable forest permit cutoffs
          below reflect standard operational structure and await final owner confirmation before online payments go live:
        </p>
        <ul className="list-disc pl-5 space-y-2">
          <li><strong>7+ days before departure:</strong> Full refund minus payment gateway / forest permit charges (if issued), or free transfer to a future batch.</li>
          <li><strong>3 to 6 days before departure:</strong> Partial credit note / partial refund subject to transport commitments already booked.</li>
          <li><strong>Under 48 hours / no-show:</strong> Bookings are typically non-refundable because transport seats, permits, and homestay meals are pre-allocated.</li>
        </ul>
      </SectionBlock>

      <SectionBlock id="operator-cancel" num={2} title="Anthariksha-Initiated / Weather Cancellations">
        <p>
          If Anthariksha Trekkers cancels a departure due to Forest Department permit shutdowns, severe weather warnings, or
          minimum group operational reasons, registered participants are offered a choice of full reschedule credit or refund
          of amounts paid to Anthariksha Trekkers.
        </p>
      </SectionBlock>

      <SectionBlock id="processing" num={3} title="Refund Timelines & Contact">
        <p>
          Approved refunds are processed back to the original payment method within 7–10 working days once confirmed. To
          request cancellation or transfer a slot, reach our coordinator desk on{' '}
          <a href={BUSINESS_IDENTITY.supportPhoneHref} className="font-semibold text-sky-700 hover:underline">
            {BUSINESS_IDENTITY.supportPhone}
          </a>{' '}
          or quote your booking reference ID from <Link to="/my-bookings" className="font-semibold text-sky-700 hover:underline">My Bookings</Link>.
        </p>
      </SectionBlock>
    </LegalDocumentLayout>
  );
}

// ── 4. Cookie Policy (/cookie-policy) ──────────────────────────────────────
export function CookiePolicyPage() {
  const sections = [
    { id: 'what-we-use', title: 'Cookies & Browser Storage Categories' },
    { id: 'embeds', title: 'Third-Party Embeds & Consent Blocking' },
    { id: 'manage', title: 'How to Update or Withdraw Consent' }
  ];

  return (
    <LegalDocumentLayout
      docKey="cookies"
      title="Cookie Policy"
      subtitle="Exact inventory of browser cookies and localStorage keys used by Anthariksha Trekkers — zero hidden tracking pixels."
      version={POLICY_VERSIONS.cookies}
      sections={sections}
      hasBusinessPlaceholders={false}
    >
      <SectionBlock id="what-we-use" num={1} title="Cookies & Browser Storage Categories">
        <div className="space-y-3">
          {COOKIE_CATEGORIES.map((cat) => (
            <div key={cat.key} className="rounded-xl border border-line bg-mist-50 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-bold text-forest-900">{cat.label}</h3>
                <span className="rounded-full bg-white border border-line px-2.5 py-0.5 text-[11.5px] font-semibold text-muted">
                  {cat.required ? 'Always Active' : 'Opt-in Only'}
                </span>
              </div>
              <p className="mt-1.5 text-[14px] text-charcoal">{cat.description}</p>
            </div>
          ))}
        </div>
      </SectionBlock>

      <SectionBlock id="embeds" num={2} title="Third-Party Embeds & Consent Blocking">
        <p>
          Optional third-party embeds — specifically the interactive Google Map on our{' '}
          <Link to="/contact" className="font-semibold text-sky-700 hover:underline">Contact page</Link> — do{' '}
          <strong>not</strong> load or transmit network requests until you enable <strong>Functional Preferences</strong>{' '}
          (or click Accept All / Enable Map). If you choose &ldquo;Reject Optional&rdquo;, only Strictly Necessary
          authentication and preference storage remains active.
        </p>
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-[13.5px]">
            <thead className="bg-mist-50 border-b border-line text-[11.5px] uppercase tracking-wider text-muted">
              <tr>
                <th className="p-3">SDK / Service</th>
                <th className="p-3">Category</th>
                <th className="p-3">Storage</th>
                <th className="p-3">Loads Pre-Consent?</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {SDK_AUDIT_INVENTORY.map((item) => (
                <tr key={item.name}>
                  <td className="p-3 font-semibold text-forest-900">{item.name}</td>
                  <td className="p-3">{item.category}</td>
                  <td className="p-3">{item.storageUsed}</td>
                  <td className="p-3 font-semibold">{item.loadsBeforeConsent ? 'Yes (Necessary)' : 'No (Blocked)'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionBlock>

      <SectionBlock id="manage" num={3} title="How to Update or Withdraw Consent">
        <p>You can adjust or withdraw optional cookie permissions at any time using the persistent Cookie Settings control:</p>
        <button type="button" onClick={openCookieSettings} className="btn btn-primary">
          Customize Cookie Preferences
        </button>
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
          <li>Admin operations require authenticated role elevation (`profiles.role = 'admin'`), optional TOTP MFA, and 30-minute idle timeout.</li>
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

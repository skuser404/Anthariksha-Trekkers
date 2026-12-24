/**
 * Anthariksha Trekkers — Unified Responsive Branded Email Templates & HTML Composer
 *
 * Pure ES/TS module shared across Edge handlers and local Node test verification.
 * - All dynamic values interpolated into HTML are strictly HTML-escaped.
 * - Mobile- & desktop-responsive 600px table layout with brand logo header & CTA button.
 * - Supports all 14 customer/auth/booking/cancellation/group templates plus
 *   all 6 Trek Lead invitation, assignment, modification, revocation & expiry templates.
 */

export interface BrandedEmailConfig {
  brandName?: string;
  websiteUrl?: string;
  supportPhone?: string;
  supportEmail?: string;
  logoUrl?: string;
}

export interface RenderedEmail {
  templateKey: string;
  subject: string;
  text: string;
  html: string;
  ctaLabel?: string;
  ctaUrl?: string;
}

export const SUPPORTED_EMAIL_TEMPLATE_KEYS = [
  'account_verification',
  'welcome_customer',
  'signin_notification',
  'password_changed',
  'password_reset',
  'enquiry_acknowledgement',
  'admin_new_enquiry_alert',
  'booking_confirmation',
  'advance_payment_receipt',
  'additional_payment_receipt',
  'final_payment_receipt',
  'cancellation_acknowledgement',
  'refund_status',
  'trek_welcome',
  'pre_trek_instructions',
  'things_to_carry',
  'dos_and_donts',
  'pickup_details',
  'transport_information',
  'weather_and_safety_update',
  'postponement',
  'trek_updates',
  'post_trek_thankyou',
  'lead_invited',
  'lead_departure_assigned',
  'lead_assignment_modified',
  'lead_assignment_cancelled',
  'lead_departure_changed',
  'lead_access_revoked',
] as const;

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttpsOrInternalUrl(raw: unknown, base: string): string {
  const s = String(raw || '').trim();
  if (!s) return base;
  if (/^https:\/\/[^\s"'<>\\()]+$/i.test(s)) return s;
  if (/^\/(?!\/)[a-zA-Z0-9_\-/?=&.%#]*$/.test(s)) return `${base.replace(/\/+$/, '')}${s}`;
  return base;
}

export function renderPlaceholderText(template: string, vars: Record<string, string>): string {
  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key] ?? '') : ''
  );
}

/**
 * Resolves verified text, subject & optional CTA button for every email template.
 */
export function resolveTemplateDefinition(
  templateKey: string,
  vars: Record<string, string>,
  brand: BrandedEmailConfig = {}
): { subject: string; headline: string; textLines: string[]; ctaLabel?: string; ctaUrl?: string; badge?: string } {
  const siteUrl = safeHttpsOrInternalUrl(vars.website_url || brand.websiteUrl || 'https://antharikshatrekkers.com', 'https://antharikshatrekkers.com');
  const supportPhone = vars.support_phone || brand.supportPhone || '+91 99027 04361';

  switch (templateKey) {
    case 'account_verification':
      return {
        badge: 'Account Verification',
        subject: 'Verify Your Anthariksha Trekkers Account',
        headline: 'Confirm Your Email Address',
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          `Please confirm your email address (${vars.customer_email || ''}) to activate your Anthariksha Trekkers account and save bookings to My Bookings.`,
          'This confirmation link is single-use and expires shortly. If you did not create this account, you can safely ignore this message.',
          '',
          `Verify Account: ${vars.action_url || `${siteUrl}/login`}`,
          `Support: ${supportPhone}`,
        ],
        ctaLabel: 'Verify My Email',
        ctaUrl: safeHttpsOrInternalUrl(vars.action_url || `${siteUrl}/login`, siteUrl),
      };

    case 'welcome_customer':
    case 'signin_notification':
    case 'customer_welcome_signin':
      return {
        badge: 'Customer Security',
        subject: 'Welcome to Anthariksha Trekkers',
        headline: 'Welcome to the Trails',
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          `We recorded a sign-in to your Anthariksha Trekkers account (${vars.customer_email || vars.account_email || ''}).`,
          'You can browse curated treks, submit booking enquiries, and track confirmed tickets and PDF receipts inside My Bookings.',
          '',
          'Security Reminder: We never ask for passwords, OTPs, or OAuth tokens over email or WhatsApp.',
          `My Bookings: ${siteUrl}/my-bookings`,
          `Support: ${supportPhone}`,
        ],
        ctaLabel: 'Open My Bookings',
        ctaUrl: `${siteUrl}/my-bookings`,
      };

    case 'password_reset':
      return {
        badge: 'Password Recovery',
        subject: 'Reset Your Anthariksha Trekkers Password',
        headline: 'Reset Your Password',
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          'We received a request to reset the password for your Anthariksha Trekkers account.',
          'Use the secure single-use button below to set a new password. This link expires automatically for your security.',
          '',
          `Reset Password Link: ${vars.action_url || `${siteUrl}/login?mode=recovery`}`,
          '',
          'If you did not request a password reset, no action is needed and your current password remains active.',
          `Support: ${supportPhone}`,
        ],
        ctaLabel: 'Reset Password',
        ctaUrl: safeHttpsOrInternalUrl(vars.action_url || `${siteUrl}/login?mode=recovery`, siteUrl),
      };

    case 'password_changed':
      return {
        badge: 'Security Alert',
        subject: 'Your Anthariksha Trekkers Password Was Changed',
        headline: 'Password Updated Successfully',
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          `Your password for ${vars.customer_email || ''} was updated on ${vars.changed_at_ist || new Date().toISOString()}.`,
          'Your previous password no longer works. If you did not perform this change, reset your password immediately and contact our support desk.',
          '',
          `Account Recovery: ${siteUrl}/login?mode=forgot`,
          `Support: ${supportPhone}`,
        ],
        ctaLabel: 'Review Account Access',
        ctaUrl: `${siteUrl}/login`,
      };

    case 'enquiry_acknowledgement':
      return {
        badge: 'Enquiry Received',
        subject: `Booking Enquiry Received (${vars.enquiry_ref || 'Pending'}) — Anthariksha Trekkers`,
        headline: 'Your Trek Enquiry Is Under Review',
        textLines: [
          `Namaste ${vars.customer_name || 'Traveller'},`,
          '',
          'Thank you for submitting your trek booking enquiry with Anthariksha Trekkers.',
          `Enquiry Reference: ${vars.enquiry_ref || ''}`,
          `Trek / Package: ${vars.trek_name || ''}`,
          `Preferred Departure: ${vars.departure_date || ''}`,
          `Travellers: ${vars.traveller_count || '1'}`,
          '',
          'Status Notice: PENDING ADMIN REVIEW — not a confirmed ticket and no online payment has been charged.',
          `My Bookings: ${siteUrl}/my-bookings`,
          `Support: ${supportPhone}`,
        ],
        ctaLabel: 'View Enquiry in My Bookings',
        ctaUrl: `${siteUrl}/my-bookings`,
      };

    case 'admin_new_enquiry_alert':
      return {
        badge: 'Admin Notification',
        subject: `[Admin Alert] New Trek Enquiry ${vars.enquiry_ref || ''} — ${vars.trek_name || ''}`,
        headline: 'New Booking Enquiry Received',
        textLines: [
          `Enquiry Reference: ${vars.enquiry_ref || ''}`,
          `Customer: ${vars.customer_name || ''} (${vars.customer_email || ''}, ${vars.contact_phone || ''})`,
          `Trek / Package: ${vars.trek_name || ''}`,
          `Departure Date: ${vars.departure_date || ''}`,
          `Travellers: ${vars.traveller_count || '1'}`,
          '',
          `Review inside Control Room: ${siteUrl}/control-room`,
        ],
        ctaLabel: 'Open Control Room',
        ctaUrl: `${siteUrl}/control-room`,
      };

    case 'booking_confirmation':
      return {
        badge: 'Booking Confirmed',
        subject: `Booking Confirmed (${vars.booking_code || ''}) — Anthariksha Trekkers`,
        headline: 'Your Seat Is Confirmed',
        textLines: [
          `Namaste ${vars.customer_name || 'Traveller'},`,
          '',
          `Your booking status is: ${vars.booking_status || 'CONFIRMED'}.`,
          `Booking ID: ${vars.booking_code || ''}`,
          `Bill / Invoice ID: ${vars.invoice_number || ''}`,
          `Trek / Package: ${vars.trek_name || ''}`,
          `Travel Dates: ${vars.departure_date || ''}${vars.return_date ? ` to ${vars.return_date}` : ''}`,
          `Travellers: ${vars.traveller_count || '1'}`,
          `Total Amount: ${vars.total_amount || ''}`,
          `Verified Paid: ${vars.total_paid || ''}`,
          `Outstanding Balance: ${vars.outstanding_amount || ''}`,
          `Payment Status: ${vars.payment_status || ''}`,
          '',
          'Retain your PDF ticket & invoice inside My Bookings for boarding check-in.',
          `Support: ${supportPhone}`,
        ],
        ctaLabel: 'Download Ticket & Invoice PDF',
        ctaUrl: `${siteUrl}/my-bookings`,
      };

    case 'advance_payment_receipt':
    case 'payment_advance_receipt':
    case 'additional_payment_receipt':
    case 'payment_update':
    case 'final_payment_receipt':
    case 'payment_final_receipt': {
      const isFinal = templateKey.includes('final');
      const isAdditional = templateKey.includes('additional') || templateKey === 'payment_update';
      return {
        badge: isFinal ? 'Final Payment Receipt' : isAdditional ? 'Payment Installment Receipt' : 'Advance Payment Receipt',
        subject: `${isFinal ? 'Final Receipt' : isAdditional ? 'Payment Update' : 'Advance Receipt'} (${vars.booking_code || ''}) — Anthariksha Trekkers`,
        headline: isFinal ? 'Booking Paid in Full' : 'Verified Payment Recorded',
        textLines: [
          `Namaste ${vars.customer_name || 'Traveller'},`,
          '',
          `We verified a payment entry on booking ${vars.booking_code || ''}.`,
          `Receipt / Invoice ID: ${vars.invoice_number || ''}`,
          `Trek / Package: ${vars.trek_name || ''}`,
          `Newly Verified Payment: ${vars.new_payment_amount || vars.payment_amount || ''}`,
          `Previous Verified Payments: ${vars.previous_paid_amount || ''}`,
          `Total Paid So Far: ${vars.total_paid || ''}`,
          `Total Booking Amount: ${vars.total_amount || ''}`,
          `Outstanding Balance: ${vars.outstanding_amount || ''}`,
          `Payment Status: ${vars.payment_status || ''}`,
          '',
          `View your receipt PDF anytime at: ${siteUrl}/my-bookings`,
          `Support: ${supportPhone}`,
        ],
        ctaLabel: 'View Official Receipt',
        ctaUrl: `${siteUrl}/my-bookings`,
      };
    }

    case 'cancellation_acknowledgement':
    case 'cancellation_request_ack':
      return {
        badge: 'Cancellation Request',
        subject: `Cancellation Request Received (${vars.booking_code || ''}) — Anthariksha Trekkers`,
        headline: 'Cancellation Request Logged',
        textLines: [
          `Namaste ${vars.customer_name || 'Traveller'},`,
          '',
          `We received your cancellation request for booking ${vars.booking_code || ''} (${vars.trek_name || ''}).`,
          'Our bookings and finance coordinator will review applicability against the active cancellation policy and follow up.',
          `Support: ${supportPhone}`,
        ],
        ctaLabel: 'Check Request Status',
        ctaUrl: `${siteUrl}/my-bookings`,
      };

    case 'refund_status':
    case 'cancellation_status':
    case 'cancellation_status_update':
    case 'refund_processed':
      return {
        badge: 'Cancellation & Refund Status',
        subject: `Cancellation & Refund Update (${vars.booking_code || ''}) — Anthariksha Trekkers`,
        headline: 'Booking Cancellation & Refund Update',
        textLines: [
          `Namaste ${vars.customer_name || 'Traveller'},`,
          '',
          `Booking ID: ${vars.booking_code || ''}`,
          `Invoice / Statement ID: ${vars.invoice_number || ''}`,
          `Cancellation Status: ${vars.cancellation_status || ''}`,
          `Refund Status: ${vars.refund_status || ''}`,
          `Recorded Refund Amount: ${vars.refund_amount || 'Pending review'}`,
          `Refund Reference: ${vars.refund_reference || 'Pending verification'}`,
          '',
          `Support: ${supportPhone}`,
        ],
        ctaLabel: 'Open My Bookings',
        ctaUrl: `${siteUrl}/my-bookings`,
      };

    case 'trek_welcome':
    case 'trek_welcome_confirmation':
      return {
        badge: 'Trek Welcome & Confirmation',
        subject: `Welcome Aboard: ${vars.trek_name || 'Your Upcoming Trek'} (${vars.departure_date || ''}) — Anthariksha Trekkers`,
        headline: `We're Excited to Host You on ${vars.trek_name || 'the Trail'}`,
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          `Welcome to the official departure group for ${vars.trek_name || ''} on ${vars.departure_date || ''}.`,
          `Reporting Time: ${vars.reporting_time || 'Check itinerary'}`,
          `Assigned Pickup Point: ${vars.pickup_location || 'See My Bookings'}`,
          `Trek Lead Coordinator: ${vars.lead_contact || supportPhone}`,
          '',
          vars.custom_body || 'Use the WhatsApp group invite button below for live departure coordination.',
          `Support: ${supportPhone}`,
        ],
        ctaLabel: vars.whatsapp_url ? 'Join Trek WhatsApp Group' : 'View My Bookings',
        ctaUrl: vars.whatsapp_url ? safeHttpsOrInternalUrl(vars.whatsapp_url, `${siteUrl}/my-bookings`) : `${siteUrl}/my-bookings`,
      };

    case 'pre_trek_instructions':
      return {
        badge: 'Pre-Trek Briefing',
        subject: `Pre-Trek Instructions: ${vars.trek_name || ''} (${vars.departure_date || ''})`,
        headline: 'Essential Pre-Trek Instructions',
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          `Please review your pre-departure briefing for ${vars.trek_name || ''} (${vars.departure_date || ''}).`,
          `Reporting Time: ${vars.reporting_time || 'Arrive 15 minutes early'}`,
          `Boarding Point: ${vars.pickup_location || 'Configured pickup'}`,
          `Trek Rules: ${vars.trek_rules || 'Follow Trek Lead pace, carry valid ID & reusable water bottles.'}`,
          '',
          vars.custom_body || 'Reach out early if you have dietary notes or late boarding requests.',
          `Emergency Desk: ${supportPhone}`,
        ],
        ctaLabel: 'Review My Bookings',
        ctaUrl: `${siteUrl}/my-bookings`,
      };

    case 'things_to_carry':
      return {
        badge: 'Packing Checklist',
        subject: `Things to Carry: ${vars.trek_name || ''} (${vars.departure_date || ''})`,
        headline: 'Verified Packing Checklist',
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          `Pack light and smart for ${vars.trek_name || ''} (${vars.departure_date || ''}):`,
          vars.things_to_carry || 'Sturdy trekking shoes, 2L hydration, rain shell, warm mid-layer, headlamp/torch, personal medication, original Govt ID.',
          '',
          vars.custom_body || 'Avoid single-use plastics — our trails are strictly Leave-No-Trace.',
          `Support: ${supportPhone}`,
        ],
        ctaLabel: 'View Trek Preparation Guide',
        ctaUrl: `${siteUrl}/explore`,
      };

    case 'dos_and_donts':
      return {
        badge: 'Trail Conduct & Safety',
        subject: `Trail Do's & Don'ts: ${vars.trek_name || ''} (${vars.departure_date || ''})`,
        headline: 'Respect the Mountains & Your Team',
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          `Trail Ethics for ${vars.trek_name || ''} (${vars.departure_date || ''}):`,
          vars.dos_and_donts || 'DO stay with your assigned Trek Lead & sweep; carry back all wrappers. DO NOT consume alcohol/substances, play loud speakers, or stray off marked paths.',
          '',
          vars.custom_body || 'Strict compliance ensures everyone completes the expedition safely.',
          `Emergency Contact: ${supportPhone}`,
        ],
        ctaLabel: 'Read Safety Guidelines',
        ctaUrl: `${siteUrl}/terms-and-conditions`,
      };

    case 'pickup_details':
    case 'pickup_point_timing':
      return {
        badge: 'Boarding & Pickup Schedule',
        subject: `Pickup Point & Timing Confirmed: ${vars.trek_name || ''} (${vars.departure_date || ''})`,
        headline: 'Your Boarding Point & Reporting Time',
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          `Trek: ${vars.trek_name || ''} (${vars.departure_date || ''})`,
          `Confirmed Pickup Point: ${vars.pickup_location || 'Check itinerary'}`,
          `Reporting Time: ${vars.reporting_time || 'Check schedule'}`,
          `Assigned Bus / Coordinator: ${vars.bus_info || 'See boarding captain'} · ${vars.lead_contact || supportPhone}`,
          '',
          vars.custom_body || 'Please report at least 15 minutes before departure so coach boarding departs on schedule.',
        ],
        ctaLabel: 'View Boarding Info in My Bookings',
        ctaUrl: `${siteUrl}/my-bookings`,
      };

    case 'transport_information':
    case 'bus_and_transport_info':
      return {
        badge: 'Transport & Coach Info',
        subject: `Bus & Transport Information: ${vars.trek_name || ''} (${vars.departure_date || ''})`,
        headline: 'Vehicle & Route Assignment',
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          `Assigned Vehicle / Bus: ${vars.bus_info || 'Confirmed Coach'}`,
          `Pickup Point: ${vars.pickup_location || 'Assigned Stop'} (${vars.reporting_time || ''})`,
          `Onboard Trek Lead: ${vars.lead_contact || supportPhone}`,
          '',
          vars.custom_body || 'Keep your Booking ID handy while boarding.',
        ],
        ctaLabel: 'Open My Bookings',
        ctaUrl: `${siteUrl}/my-bookings`,
      };

    case 'weather_and_safety_update':
    case 'weather_safety_advisory':
      return {
        badge: 'Weather & Safety Advisory',
        subject: `Weather & Safety Update: ${vars.trek_name || ''} (${vars.departure_date || ''})`,
        headline: 'Mountain Weather & Safety Advisory',
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          `Forecast & Terrain Note for ${vars.trek_name || ''} (${vars.departure_date || ''}):`,
          vars.weather_guidance || 'Pack an extra waterproof outer shell, quick-dry layers, and dry bags for electronics.',
          vars.safety_instructions || 'Listen carefully to your Trek Lead at stream crossings and ridge viewpoints.',
          '',
          vars.custom_body || `Operations Hotline: ${supportPhone}`,
        ],
        ctaLabel: 'Check Departure Status',
        ctaUrl: `${siteUrl}/my-bookings`,
      };

    case 'postponement':
    case 'postponement_cancellation_notice':
      return {
        badge: 'Schedule Reschedule Notice',
        subject: `[Important] Schedule Update / Postponement: ${vars.trek_name || ''} (${vars.departure_date || ''})`,
        headline: 'Departure Schedule Update',
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          `Due to forest permit / weather safety conditions, the schedule for ${vars.trek_name || ''} (${vars.departure_date || ''}) has been updated.`,
          `Updated Status / New Date: ${vars.new_departure_date || vars.departure_date || 'Operations will confirm shortly'}`,
          `Booking Reference: ${vars.booking_code || vars.enquiry_ref || 'Your booking stays protected'}`,
          '',
          vars.custom_body || 'Your booking credit can be shifted to the revised departure or reviewed under the cancellation policy.',
          `Coordinator Desk: ${supportPhone}`,
        ],
        ctaLabel: 'View My Bookings',
        ctaUrl: `${siteUrl}/my-bookings`,
      };

    case 'trek_updates':
      return {
        badge: 'Pre-Trek Update',
        subject: vars.custom_subject || `Pre-Trek Briefing: ${vars.trek_name || ''} (${vars.departure_date || ''})`,
        headline: vars.trek_name || 'Pre-Trek Briefing',
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          vars.custom_body || `Important dispatch instructions for ${vars.trek_name || ''} departing ${vars.departure_date || ''}.`,
          '',
          `Reporting Time: ${vars.reporting_time || 'Check itinerary'}`,
          `Pickup Point: ${vars.pickup_location || 'Configured pickup'}`,
          `Support: ${supportPhone}`,
        ],
        ctaLabel: vars.whatsapp_url ? 'Join Trek WhatsApp Group' : 'View My Bookings',
        ctaUrl: vars.whatsapp_url ? safeHttpsOrInternalUrl(vars.whatsapp_url, `${siteUrl}/my-bookings`) : `${siteUrl}/my-bookings`,
      };

    case 'post_trek_thankyou':
    case 'trip_completed':
    case 'trek_completed_thank_you': {
      const certRef = String(vars.certificate_ref || '').trim();
      const certUrl = String(vars.portal_url || '').trim();
      const certLines = certRef
        ? [`Certificate Reference: ${certRef}`, ...(certUrl ? [`Verify Certificate: ${certUrl}`] : [])]
        : [];
      return {
        badge: 'Expedition Completed',
        subject: `Thank You for Trekking With Us (${vars.booking_code || vars.trek_name || ''}) — Anthariksha Trekkers`,
        headline: 'Thank You From the Trail Team',
        textLines: [
          `Namaste ${vars.customer_name || 'Explorer'},`,
          '',
          `Your ${vars.trek_name || 'trek'} expedition (${vars.booking_code || ''}) is complete.`,
          ...certLines,
          'Thank you for exploring responsibly with Anthariksha Trekkers. Your completed trip summary and documents stay archived in My Bookings.',
          `Explore Next Adventures: ${siteUrl}/explore`,
        ],
        ctaLabel: certUrl ? 'Verify Certificate' : 'Explore Next Trail',
        ctaUrl: certUrl || `${siteUrl}/explore`,
      };
    }

    // ── TREK LEAD LIFECYCLE TEMPLATES ───────────────────────────────────────────
    case 'lead_invited':
      return {
        badge: 'Trek Lead Onboarding',
        subject: 'Trek Lead Portal Invitation — Anthariksha Trekkers',
        headline: 'Activate Your Trek Lead Account',
        textLines: [
          `Namaste ${vars.lead_name || 'Trek Lead'},`,
          '',
          'An Anthariksha Trekkers administrator has provisioned a least-privilege Trek Lead profile for your account.',
          'Use the short-lived onboarding link below to configure your personal credentials. Passwords are NEVER sent by email.',
          '',
          `Access Scope: Restricted strictly to departures explicitly assigned to you.`,
          `Account Setup Link: ${vars.action_url || `${siteUrl}/trek-lead`}`,
          `Operations Desk: ${supportPhone}`,
        ],
        ctaLabel: 'Set Up Trek Lead Portal',
        ctaUrl: safeHttpsOrInternalUrl(vars.action_url || `${siteUrl}/trek-lead`, `${siteUrl}/trek-lead`),
      };

    case 'lead_departure_assigned':
    case 'lead_assignment_modified':
      return {
        badge: templateKey === 'lead_assignment_modified' ? 'Assignment Updated' : 'New Departure Assignment',
        subject: `${templateKey === 'lead_assignment_modified' ? '[Updated]' : '[Assigned]'} Trek Lead Duty: ${vars.trek_name || ''} (${vars.departure_date || ''})`,
        headline: templateKey === 'lead_assignment_modified' ? 'Your Departure Assignment Changed' : 'New Departure Assignment Confirmed',
        textLines: [
          `Namaste ${vars.lead_name || 'Trek Lead'},`,
          '',
          `Departure: ${vars.departure_label || `${vars.trek_name || ''} — ${vars.departure_date || ''}`}`,
          `Trek Name: ${vars.trek_name || ''}`,
          `Departure Date: ${vars.departure_date || ''}`,
          `Reporting Time: ${vars.reporting_time || 'Check schedule'}`,
          `Assigned Role: ${vars.assigned_role || 'Lead'}`,
          `Permitted Pickup Points: ${vars.permitted_pickups || 'All departure pickups'}`,
          `Assigned Bus / Vehicle: ${vars.bus_info || 'See portal roster'}`,
          `Access Expires: ${vars.access_expires_at || 'On departure close / admin revocation'}`,
          `Coordinator Contact: ${vars.coordinator_contact || supportPhone}`,
          '',
          'Least-Privilege Security Notice: Your portal view is strictly restricted to assigned departures & permitted pickups. Never collect payments without logging a Collection Report.',
          `Open Field Portal: ${vars.portal_url || `${siteUrl}/trek-lead`}`,
        ],
        ctaLabel: 'Open Trek Lead Portal',
        ctaUrl: safeHttpsOrInternalUrl(vars.portal_url, `${siteUrl}/trek-lead`),
      };

    case 'lead_departure_changed':
      return {
        badge: 'Departure Schedule Update',
        subject: `[Departure Update] ${vars.trek_name || ''} (${vars.departure_date || ''}) — Anthariksha Ops`,
        headline: 'Departure Logistics Updated',
        textLines: [
          `Namaste ${vars.lead_name || 'Trek Lead'},`,
          '',
          `Logistics for ${vars.trek_name || ''} (${vars.departure_date || ''}) have been updated by Operations.`,
          `Reporting Time: ${vars.reporting_time || ''}`,
          `Pickup Points: ${vars.permitted_pickups || 'Check portal'}`,
          `Emergency Contact: ${vars.coordinator_contact || supportPhone}`,
          `Review Live Roster: ${vars.portal_url || `${siteUrl}/trek-lead`}`,
        ],
        ctaLabel: 'View Updated Roster',
        ctaUrl: `${siteUrl}/trek-lead`,
      };

    case 'lead_assignment_cancelled':
      return {
        badge: 'Assignment Cancelled',
        subject: `[Assignment Cancelled] ${vars.trek_name || ''} (${vars.departure_date || ''}) — Anthariksha Ops`,
        headline: 'Departure Assignment Removed',
        textLines: [
          `Namaste ${vars.lead_name || 'Trek Lead'},`,
          '',
          `Your Trek Lead assignment for ${vars.trek_name || ''} (${vars.departure_date || ''}) has been cancelled or reassigned by Operations.`,
          'Your access to that departure roster and passenger details has ended immediately.',
          `Questions? Contact Operations: ${vars.coordinator_contact || supportPhone}`,
        ],
      };

    case 'lead_access_revoked':
      return {
        badge: 'Access Revoked',
        subject: 'Trek Lead Portal Access Revoked / Expired — Anthariksha Trekkers',
        headline: 'Trek Lead Portal Access Ended',
        textLines: [
          `Namaste ${vars.lead_name || 'Trek Lead'},`,
          '',
          'Your Anthariksha Trekkers Field Portal access has been revoked or reached its scheduled expiration window.',
          'All active departure roster permissions have been terminated immediately.',
          `Operations Contact: ${supportPhone}`,
        ],
      };

    default:
      return {
        badge: 'Anthariksha Notice',
        subject: `Update from Anthariksha Trekkers (${vars.booking_code || vars.enquiry_ref || ''})`,
        headline: 'Status Update',
        textLines: [
          `Namaste ${vars.customer_name || vars.lead_name || 'Explorer'},`,
          '',
          'There is an update on your Anthariksha Trekkers record.',
          `Website: ${siteUrl}`,
        ],
        ctaLabel: 'Visit Anthariksha Trekkers',
        ctaUrl: siteUrl,
      };
  }
}

/**
 * Composes responsive mobile+desktop branded HTML & plain-text email.
 */
export function buildBrandedEmail({
  templateKey,
  vars = {},
  customSubject = null,
  customBody = null,
  brand = {},
}: {
  templateKey: string;
  vars?: Record<string, string>;
  customSubject?: string | null;
  customBody?: string | null;
  brand?: BrandedEmailConfig;
}): RenderedEmail {
  const siteUrl = safeHttpsOrInternalUrl(vars.website_url || brand.websiteUrl || 'https://antharikshatrekkers.com', 'https://antharikshatrekkers.com');
  const logoUrl = safeHttpsOrInternalUrl(brand.logoUrl || `${siteUrl}/images/logo.png`, `${siteUrl}/images/logo.png`);
  const brandName = brand.brandName || 'Anthariksha Trekkers';
  const supportPhone = vars.support_phone || brand.supportPhone || '+91 99027 04361';
  const supportEmail = brand.supportEmail || '';

  const def = resolveTemplateDefinition(templateKey, vars, brand);
  const subject = renderPlaceholderText(customSubject || def.subject, vars)
    .replace(/[\r\n\0]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 180);
  const rawText = customBody
    ? renderPlaceholderText(customBody, vars)
    : def.textLines.map((line) => renderPlaceholderText(line, vars)).join('\n');

  const htmlParagraphs = rawText
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block
        .split('\n')
        .map((l) => escapeHtml(l.trim()))
        .filter(Boolean)
        .join('<br />');
      return `<p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#18201D;">${lines}</p>`;
    })
    .join('');

  const ctaHtml =
    def.ctaLabel && def.ctaUrl
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 10px 0;">
          <tr>
            <td style="border-radius:999px;background-color:#14251E;">
              <a href="${escapeHtml(def.ctaUrl)}" target="_blank" rel="noopener noreferrer"
                 style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:999px;font-family:Arial,Helvetica,sans-serif;">
                ${escapeHtml(def.ctaLabel)} &rarr;
              </a>
            </td>
          </tr>
        </table>`
      : '';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F7F8F5;font-family:Arial,Helvetica,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F7F8F5;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #DCE3DC;border-radius:18px;overflow:hidden;">
          <tr>
            <td style="background-color:#14251E;padding:24px 28px;color:#FFFFFF;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(brandName)}" width="36" height="36" style="display:inline-block;vertical-align:middle;border-radius:8px;margin-right:10px;background:#FFFFFF;" />
                    <span style="font-size:18px;font-weight:700;color:#FFFFFF;vertical-align:middle;">${escapeHtml(brandName)}</span>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#315B43;color:#F1E9D8;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">
                      ${escapeHtml(def.badge || 'Official Notice')}
                    </span>
                  </td>
                </tr>
              </table>
              <h1 style="margin:18px 0 0 0;font-size:22px;line-height:1.3;font-weight:700;color:#FFFFFF;">
                ${escapeHtml(def.headline)}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              ${htmlParagraphs}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#F1E9D8;padding:18px 28px;border-top:1px solid #DCE3DC;font-size:12px;line-height:1.5;color:#56625A;">
              <strong>${escapeHtml(brandName)}</strong> &middot; Guided Treks &amp; Outdoor Expeditions<br />
              Support: ${escapeHtml(supportPhone)} &middot; ${escapeHtml(supportEmail)}<br />
              <a href="${escapeHtml(siteUrl)}" style="color:#14251E;text-decoration:underline;">${escapeHtml(siteUrl)}</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    templateKey,
    subject,
    text: rawText,
    html,
    ctaLabel: def.ctaLabel,
    ctaUrl: def.ctaUrl,
  };
}

/**
 * Reusable WhatsApp Business Configuration & Template Catalogue (pure JS).
 *
 * Prepared for future WhatsApp Business Platform / Cloud API activation.
 * While `apiEnabled` is false (credentials pending from business owner),
 * automated Cloud API dispatch remains disabled and user-initiated
 * `https://wa.me/...` links serve as the controlled fallback without ever
 * asserting automated server delivery.
 */

export const WHATSAPP_BUSINESS_CONFIG = Object.freeze({
  provider: 'whatsapp_business_cloud_api',
  apiEnabled: false,
  apiVersion: 'v21.0',
  displayName: 'Anthariksha Trekkers',
  supportHours: '09:00 AM – 09:00 PM IST (Mon–Sun)',
  defaultGreeting: 'Namaste! Thank you for contacting Anthariksha Trekkers.',
  statusNotice:
    'WhatsApp Cloud API credentials are not yet configured. Automated server messaging is disabled; verified links open user-initiated WhatsApp chat drafts only.',
});

export const WHATSAPP_CATEGORIES = Object.freeze({
  UTILITY: 'UTILITY',
  AUTHENTICATION: 'AUTHENTICATION',
  MARKETING: 'MARKETING',
});

const CLEAN_RE = /[<>{}\u0000-\u001F]/g;

export function sanitizeTemplateValue(val, maxLen = 180) {
  if (val == null) return '';
  return String(val).replace(CLEAN_RE, '').trim().slice(0, maxLen);
}

/**
 * Validates Indian / international mobile numbers cleanly without forcing E.164 bugs.
 */
export function normalizeWhatsAppNumber(raw, defaultCountryCode = '+91') {
  const input = String(raw || '').trim();
  if (!input) return { valid: false, normalized: '', digits: '', error: 'Enter a WhatsApp mobile number.' };
  const stripped = input.replace(/[^\d+]/g, '');
  const withPrefix = stripped.startsWith('+')
    ? stripped
    : `${defaultCountryCode}${stripped.replace(/^0+/, '')}`;
  const digits = withPrefix.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    return {
      valid: false,
      normalized: '',
      digits: '',
      error: 'Enter a valid mobile number with country code (10–15 digits).',
    };
  }
  return { valid: true, normalized: `+${digits}`, digits, error: null };
}

/**
 * Reusable Templates: 15 Customer + 11 Admin + 6 Trek Lead = 32 templates total.
 */
export const WHATSAPP_TEMPLATE_CATALOGUE = Object.freeze({
  customer: [
    {
      key: 'cust_new_enquiry_ack',
      name: 'New Booking Enquiry Acknowledgement',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Namaste {{customer_name}}, we received your booking enquiry ({{booking_reference}}) for {{trek_name}} on {{departure_date}} for {{participant_count}} pax. Current status: {{booking_status}} (Pending Review). Support: {{support_number}}.',
    },
    {
      key: 'cust_booking_details_received',
      name: 'Booking Details Received',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Namaste {{customer_name}}, your participant roster for {{booking_reference}} ({{trek_name}}, {{departure_date}}) is saved for coordinator verification. Quoted amount: {{final_amount}}.',
    },
    {
      key: 'cust_coupon_validated',
      name: 'Coupon Validated',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Namaste {{customer_name}}, coupon {{coupon_code}} verified for {{trek_name}} (enquiry {{booking_reference}}). Discount: {{discount_amount}} | Indicative payable: {{final_amount}}.',
    },
    {
      key: 'cust_booking_awaiting_confirmation',
      name: 'Booking Awaiting Confirmation',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Namaste {{customer_name}}, your booking request {{booking_reference}} ({{trek_name}}, {{departure_date}}) is awaiting coordinator slot confirmation. Reach us at {{support_number}} for questions.',
    },
    {
      key: 'cust_booking_confirmed',
      name: 'Booking Confirmed',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Namaste {{customer_name}}, your seat(s) for {{trek_name}} on {{departure_date}} are CONFIRMED! Ref: {{booking_reference}} ({{participant_count}} pax). View ticket details: {{ticket_link}}.',
    },
    {
      key: 'cust_payment_instructions',
      name: 'Payment Instructions',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Namaste {{customer_name}}, to complete confirmation for {{booking_reference}} ({{trek_name}}), please verify final payable {{final_amount}} only through official Anthariksha Trekkers billing channels. Support: {{support_number}}.',
    },
    {
      key: 'cust_manual_payment_received',
      name: 'Manual Payment Received',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Namaste {{customer_name}}, payment receipt recorded for {{booking_reference}} ({{trek_name}}). Updated status: {{booking_status}}. Check My Bookings or invoice via {{ticket_link}}.',
    },
    {
      key: 'cust_ticket_issued',
      name: 'Ticket Issued',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Namaste {{customer_name}}, your official Anthariksha Trekkers ticket for {{trek_name}} ({{departure_date}}) is issued under Ref {{booking_reference}}. Access your ticket: {{ticket_link}}.',
    },
    {
      key: 'cust_departure_reminder',
      name: 'Departure Reminder',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Departure Reminder: {{trek_name}} departs on {{departure_date}}. Booking Ref: {{booking_reference}} ({{participant_count}} pax). Carry Govt photo ID & trail essentials. Helpline: {{support_number}}.',
    },
    {
      key: 'cust_pickup_transport_instructions',
      name: 'Pickup and Transport Instructions',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Namaste {{customer_name}}, pickup & coach reporting details for {{booking_reference}} ({{trek_name}}, {{departure_date}}) are updated in My Bookings: {{ticket_link}}. Helpline: {{support_number}}.',
    },
    {
      key: 'cust_cancellation_ack',
      name: 'Booking Cancellation Acknowledgement',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Namaste {{customer_name}}, we logged your cancellation request for {{booking_reference}} ({{trek_name}}). Current status: {{booking_status}}. Coordinator follow-up: {{support_number}}.',
    },
    {
      key: 'cust_refund_status_update',
      name: 'Refund Status Update',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Namaste {{customer_name}}, refund update for {{booking_reference}} ({{trek_name}}): {{booking_status}}. Statement available in My Bookings: {{ticket_link}}.',
    },
    {
      key: 'cust_trek_rescheduling',
      name: 'Trek Rescheduling',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Important Update for {{customer_name}} ({{booking_reference}}): {{trek_name}} batch date update to {{departure_date}}. Reply or contact {{support_number}} to confirm preference.',
    },
    {
      key: 'cust_support_response',
      name: 'Customer Support Response',
      category: WHATSAPP_CATEGORIES.UTILITY,
      requiresOptIn: false,
      body: 'Namaste {{customer_name}}, following up regarding your Anthariksha Trekkers query ({{booking_reference}} / {{trek_name}}). Reach our team during support hours on {{support_number}}.',
    },
    {
      key: 'cust_post_trek_feedback',
      name: 'Post-Trek Feedback Request',
      category: WHATSAPP_CATEGORIES.MARKETING,
      requiresOptIn: true,
      body: 'Namaste {{customer_name}}, hope you enjoyed {{trek_name}} ({{departure_date}})! Share your verified experience inside My Bookings: {{ticket_link}}.',
    },
  ],
  admin: [
    {
      key: 'adm_new_booking_enquiry',
      name: 'New Booking Enquiry',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[ADMIN ALERT] New enquiry {{booking_reference}} from {{customer_name}} for {{trek_name}} ({{departure_date}}, {{participant_count}} pax). Channel status: {{booking_status}}.',
    },
    {
      key: 'adm_new_booking_with_coupon',
      name: 'New Booking With Coupon',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[ADMIN ALERT] Enquiry {{booking_reference}} by {{customer_name}} used coupon {{coupon_code}} (−{{discount_amount}}). Server quote: {{final_amount}}.',
    },
    {
      key: 'adm_channel_whatsapp',
      name: 'Customer Selected WhatsApp',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[CHANNEL] {{customer_name}} chose WhatsApp coordination for {{booking_reference}} ({{trek_name}}, {{departure_date}}).',
    },
    {
      key: 'adm_channel_email',
      name: 'Customer Selected Email',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[CHANNEL] {{customer_name}} chose Email coordination for {{booking_reference}} ({{trek_name}}, {{departure_date}}).',
    },
    {
      key: 'adm_awaiting_confirmation',
      name: 'Booking Awaiting Admin Confirmation',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[ACTION NEEDED] {{booking_reference}} ({{trek_name}} · {{departure_date}}) awaits coordinator seat confirmation.',
    },
    {
      key: 'adm_followup_required',
      name: 'Customer Follow-Up Required',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[FOLLOW-UP] Reach {{customer_name}} for {{booking_reference}} ({{trek_name}}) regarding {{booking_status}}.',
    },
    {
      key: 'adm_payment_record_updated',
      name: 'Payment Record Updated',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[LEDGER] Manual payment updated on {{booking_reference}} ({{trek_name}}). Payable balance/total: {{final_amount}}.',
    },
    {
      key: 'adm_cancellation_requested',
      name: 'Cancellation Requested',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[CANCELLATION] {{customer_name}} requested cancellation for {{booking_reference}} ({{trek_name}}, {{departure_date}}).',
    },
    {
      key: 'adm_refund_request',
      name: 'Refund Request',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[REFUND] Review refund workflow for {{booking_reference}} ({{trek_name}}). Status: {{booking_status}}.',
    },
    {
      key: 'adm_upcoming_departure_alert',
      name: 'Upcoming Departure Alert',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[DEPARTURE ALERT] {{trek_name}} departs {{departure_date}} with {{participant_count}} active passengers. Verify permits & pickup dispatch.',
    },
    {
      key: 'adm_new_support_request',
      name: 'New Support Request',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[SUPPORT] New customer message from {{customer_name}} regarding {{trek_name}} ({{booking_reference}}).',
    },
  ],
  trek_lead: [
    {
      key: 'lead_new_assignment',
      name: 'New Departure Assignment',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[TREK LEAD] Assigned to {{trek_name}} departing {{departure_date}} ({{participant_count}} pax). Check portal: {{ticket_link}}.',
    },
    {
      key: 'lead_updated_manifest',
      name: 'Updated Participant Manifest',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[MANIFEST] Updated passenger roster synced for {{trek_name}} ({{departure_date}} · {{participant_count}} pax).',
    },
    {
      key: 'lead_pickup_changes',
      name: 'Pickup Changes',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[PICKUP UPDATE] Pickup timing/boarding revision for {{trek_name}} ({{departure_date}}). Ref: {{booking_reference}}.',
    },
    {
      key: 'lead_departure_reminder',
      name: 'Departure Reminder',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[TREK LEAD REMINDER] {{trek_name}} departure {{departure_date}} starts soon. Coordinate with ops desk at {{support_number}}.',
    },
    {
      key: 'lead_group_status_update',
      name: 'Group Status Update',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[GROUP STATUS] Status update logged for {{trek_name}} ({{departure_date}}): {{booking_status}}.',
    },
    {
      key: 'lead_operational_issue',
      name: 'Operational Issue Notification',
      category: WHATSAPP_CATEGORIES.UTILITY,
      body: '[OPS ISSUE] Incident / weather note logged for {{trek_name}} ({{departure_date}}). Coordinator hotline: {{support_number}}.',
    },
  ],
});

export function allWhatsAppTemplates() {
  return [
    ...WHATSAPP_TEMPLATE_CATALOGUE.customer.map((t) => ({ ...t, audience: 'customer' })),
    ...WHATSAPP_TEMPLATE_CATALOGUE.admin.map((t) => ({ ...t, audience: 'admin' })),
    ...WHATSAPP_TEMPLATE_CATALOGUE.trek_lead.map((t) => ({ ...t, audience: 'trek_lead' })),
  ];
}

export function renderWhatsAppTemplate(key, vars = {}) {
  const tpl = allWhatsAppTemplates().find((t) => t.key === key);
  if (!tpl) return '';
  const map = {
    customer_name: sanitizeTemplateValue(vars.customer_name || 'Trekker', 80),
    booking_reference: sanitizeTemplateValue(vars.booking_reference || 'PENDING-REF', 40),
    trek_name: sanitizeTemplateValue(vars.trek_name || 'Anthariksha Trek', 100),
    departure_date: sanitizeTemplateValue(vars.departure_date || 'Upcoming Date', 40),
    participant_count: sanitizeTemplateValue(vars.participant_count ?? '1', 10),
    coupon_code: sanitizeTemplateValue(vars.coupon_code || 'NONE', 32),
    discount_amount: sanitizeTemplateValue(vars.discount_amount || '₹0', 32),
    final_amount: sanitizeTemplateValue(vars.final_amount || 'Confirmed by coordinator', 40),
    booking_status: sanitizeTemplateValue(vars.booking_status || 'pending_review', 40),
    ticket_link: sanitizeTemplateValue(vars.ticket_link || 'https://antharikshatrekkers.com/my-bookings', 160),
    support_number: sanitizeTemplateValue(vars.support_number || 'official support desk', 40),
  };

  return tpl.body.replace(/\{\{([a-z0-9_]+)\}\}/g, (_match, k) => (k in map ? map[k] : ''));
}

export function buildTemplateWhatsAppHandoffUrl(phoneDigitsOrE164, key, vars = {}) {
  const digits = String(phoneDigitsOrE164 || '').replace(/\D/g, '');
  if (!digits) return '';
  const msg = renderWhatsAppTemplate(key, vars);
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

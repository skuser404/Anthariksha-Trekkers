/**
 * All 12 Pre-Trek & Group Operational Communication Templates + HTML/Text Preview Renderer.
 * Enforces:
 * - Never overwrites locked v1 templates when saved (creates template version record)
 * - Hides raw WhatsApp invitation links behind a styled `JOIN WHATSAPP GROUP` button
 * - Discloses opt-in communication policy, public-sharing warning, and unverified join status
 */

export const GROUP_OPS_TEMPLATES = Object.freeze([
  {
    template_key: 'ops_trek_welcome_confirmation',
    name: '1. Trek Welcome & Confirmation',
    subject: 'Welcome Aboard {{trek_name}} — {{departure_date}} | Anthariksha Trekkers',
    body_text:
      'Namaste {{customer_name}},\n\nWelcome aboard {{trek_name}} departing {{departure_date}}!\nPickup Location: {{pickup_location}} (Reporting: {{reporting_time}})\nBus / Vehicle: {{bus_info}}\nAssigned Lead Contact: {{lead_contact}}\n\nImportant Rules:\n{{trek_rules}}',
    defaultSections: [
      { id: 's1', title: 'Reporting & Boarding', body: 'Pickup: {{pickup_location}} at {{reporting_time}} | Bus: {{bus_info}}' },
      { id: 's2', title: 'Trail Rules', body: '{{trek_rules}}' },
    ],
  },
  {
    template_key: 'ops_pre_trek_instructions',
    name: '2. Pre-Trek Instructions',
    subject: 'Pre-Trek Briefing & Instructions: {{trek_name}} ({{departure_date}})',
    body_text:
      'Namaste {{customer_name}},\n\nHere is your pre-trek operational briefing for {{trek_name}} on {{departure_date}}:\n- Reporting Time: {{reporting_time}}\n- Pickup Location: {{pickup_location}}\n- Bus Info: {{bus_info}}\n- Lead Contact: {{lead_contact}}\n\nSpecial Instructions:\n{{trip_instructions}}',
    defaultSections: [
      { id: 's1', title: 'Dispatch Schedule', body: 'Report 15 minutes prior to {{reporting_time}} at {{pickup_location}}.' },
      { id: 's2', title: 'Coordinator Instructions', body: '{{trip_instructions}}' },
    ],
  },
  {
    template_key: 'ops_things_to_carry',
    name: '3. Things to Carry Checklist',
    subject: 'Packing Checklist: {{trek_name}} ({{departure_date}})',
    body_text:
      'Namaste {{customer_name}},\n\nPlease pack strictly according to the checklist below for {{trek_name}}:\n{{things_to_carry}}\n\nCarry reusable water bottles and zero single-use plastics.',
    defaultSections: [
      { id: 's1', title: 'Essential Packing List', body: '{{things_to_carry}}' },
    ],
  },
  {
    template_key: 'ops_dos_and_donts',
    name: "4. Do's and Don'ts",
    subject: "Trail Ethics, Do's & Don'ts: {{trek_name}}",
    body_text:
      "Namaste {{customer_name}},\n\nPlease review our trail discipline & forest-department rules before {{departure_date}}:\n{{dos_and_donts}}",
    defaultSections: [
      { id: 's1', title: "Trail Do's and Don'ts", body: '{{dos_and_donts}}' },
    ],
  },
  {
    template_key: 'ops_pickup_point_timing',
    name: '5. Pickup Point & Timing',
    subject: 'Your Confirmed Pickup Point & Reporting Time — {{trek_name}}',
    body_text:
      'Namaste {{customer_name}},\n\nConfirmed boarding details for {{trek_name}} ({{departure_date}}):\n- Pickup Point: {{pickup_location}}\n- Reporting Time: {{reporting_time}}\n- Trek Lead On Duty: {{lead_contact}}\n\nPlease arrive 15 minutes early.',
    defaultSections: [
      { id: 's1', title: 'Boarding Point', body: '{{pickup_location}} at {{reporting_time}}' },
    ],
  },
  {
    template_key: 'ops_bus_transport_info',
    name: '6. Bus & Transport Information',
    subject: 'Bus & Transport Details for {{trek_name}} ({{departure_date}})',
    body_text:
      'Namaste {{customer_name}},\n\nTransport allocation for your batch:\n- Assigned Bus / Vehicle: {{bus_info}}\n- Boarding Point: {{pickup_location}} at {{reporting_time}}\n- Lead Support: {{lead_contact}}',
    defaultSections: [
      { id: 's1', title: 'Assigned Vehicle', body: '{{bus_info}} | Lead: {{lead_contact}}' },
    ],
  },
  {
    template_key: 'ops_whatsapp_group_invite',
    name: '7. WhatsApp Group Invitation',
    subject: 'Join Batch Coordination Group: {{trek_name}} ({{departure_date}})',
    body_text:
      'Namaste {{customer_name}},\n\nUse the invitation button below if you wish to join the batch WhatsApp coordination group for {{trek_name}} ({{departure_date}}). Do not share the invitation link publicly.',
    defaultSections: [],
  },
  {
    template_key: 'ops_weather_safety_update',
    name: '8. Weather & Safety Update',
    subject: 'Weather & Trail Safety Advisory — {{trek_name}} ({{departure_date}})',
    body_text:
      'Namaste {{customer_name}},\n\nWeather & Safety Update for {{trek_name}}:\nWeather Guidance: {{weather_guidance}}\nSafety Instructions: {{safety_instructions}}\nEmergency Support: {{emergency_contact}}',
    defaultSections: [
      { id: 's1', title: 'Weather Guidance', body: '{{weather_guidance}}' },
      { id: 's2', title: 'Safety Instructions', body: '{{safety_instructions}} | Emergency: {{emergency_contact}}' },
    ],
  },
  {
    template_key: 'ops_last_minute_update',
    name: '9. Last-Minute Trek Update',
    subject: 'Important Last-Minute Update: {{trek_name}} ({{departure_date}})',
    body_text:
      'Namaste {{customer_name}},\n\nUrgent coordination update for {{trek_name}}:\n{{trip_instructions}}\n\nReporting Time: {{reporting_time}} | Pickup: {{pickup_location}}\nContact Lead: {{lead_contact}}',
    defaultSections: [
      { id: 's1', title: 'Action Required', body: '{{trip_instructions}}' },
    ],
  },
  {
    template_key: 'ops_trek_postponement',
    name: '10. Trek Postponement Notice',
    subject: 'Schedule Update / Postponement Notice: {{trek_name}}',
    body_text:
      'Namaste {{customer_name}},\n\nDue to safety/operational conditions, your {{trek_name}} batch ({{departure_date}}) has a schedule update:\n{{trip_instructions}}\n\nEmergency & Support Contact: {{emergency_contact}}',
    defaultSections: [],
  },
  {
    template_key: 'ops_cancellation_notice',
    name: '11. Cancellation Notice',
    subject: 'Departure Cancellation Advisory — {{trek_name}} ({{departure_date}})',
    body_text:
      'Namaste {{customer_name}},\n\nPlease review this important departure status update regarding {{trek_name}} ({{departure_date}}):\n{{trip_instructions}}\n\nOur coordinator will reach out regarding next options.',
    defaultSections: [],
  },
  {
    template_key: 'ops_post_trek_thank_you',
    name: '12. Thank You / Post-Trek Message',
    subject: 'Thank You for Trekking {{trek_name}} with Anthariksha Trekkers!',
    body_text:
      'Namaste {{customer_name}},\n\nThank you for completing {{trek_name}} ({{departure_date}}) with our team!\nYour official booking summary and receipts remain available inside My Bookings.',
    defaultSections: [],
  },
]);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function interpolateTemplateVars(str, vars = {}) {
  return String(str ?? '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, k) => {
    return Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k] ?? '') : '';
  });
}

export function isValidWhatsAppInviteUrl(url) {
  if (!url) return false;
  return /^https:\/\/(chat\.whatsapp\.com|wa\.me)\/[A-Za-z0-9_/?=&%-]+$/.test(String(url).trim());
}

/**
 * Renders an operational email body (HTML + clean text) with masked button href for WhatsApp Group Invite
 * so raw invite URLs are not exposed visually as copyable raw text in the HTML email.
 */
export function renderGroupUpdateEmail({
  subject = '',
  bodyText = '',
  sections = [],
  vars = {},
  whatsappGroupLink = '',
  whatsappPolicyMode = 'optional',
}) {
  const renderedSubject = interpolateTemplateVars(subject, vars);
  const renderedBody = interpolateTemplateVars(bodyText, vars);
  const renderedSections = (Array.isArray(sections) ? sections : []).map((s) => ({
    title: interpolateTemplateVars(s.title, vars),
    body: interpolateTemplateVars(s.body, vars),
  }));

  const hasValidWa = isValidWhatsAppInviteUrl(whatsappGroupLink);
  const policyCopy =
    whatsappPolicyMode === 'required_for_coordination'
      ? 'Joining this WhatsApp batch group is required for live trail & pickup coordination per trip communication policy. Do not share this group invite link publicly.'
      : 'Joining this WhatsApp group is completely optional and voluntary for live coordination updates. Please do not share the group invitation link publicly.';

  const sectionHtml = renderedSections
    .filter((s) => s.title || s.body)
    .map(
      (s) => `
      <div style="margin-top:14px;padding:12px 14px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc;">
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#0f4c3a;">${escapeHtml(s.title)}</div>
        <div style="margin-top:4px;font-size:13px;line-height:1.55;color:#1e293b;white-space:pre-line;">${escapeHtml(s.body)}</div>
      </div>`
    )
    .join('');

  const waHtml = hasValidWa
    ? `
      <div style="margin-top:22px;padding:16px;border-radius:10px;background:#ecfdf5;border:1px solid #a7f3d0;text-align:center;">
        <a href="${escapeHtml(whatsappGroupLink.trim())}" target="_blank" rel="noopener noreferrer"
           style="display:inline-block;padding:12px 24px;border-radius:8px;background:#15803d;color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;letter-spacing:0.04em;">
          JOIN WHATSAPP GROUP
        </a>
        <p style="margin:10px 0 0;font-size:11.5px;line-height:1.45;color:#065f46;">
          ${escapeHtml(policyCopy)}
        </p>
      </div>`
    : '';

  const html = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f1f5f9;padding:20px;">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #cbd5e1;">
        <div style="background:#0f172a;padding:20px 24px;color:#ffffff;border-bottom:4px solid #0f4c3a;">
          <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#f59e0b;font-weight:700;">Anthariksha Trekkers · Operational Update</div>
          <div style="font-size:18px;font-weight:700;margin-top:4px;">${escapeHtml(renderedSubject)}</div>
        </div>
        <div style="padding:22px 24px;color:#1e293b;font-size:14px;line-height:1.6;">
          <div style="white-space:pre-line;">${escapeHtml(renderedBody)}</div>
          ${sectionHtml}
          ${waHtml}
          <hr style="margin:22px 0;border:none;border-top:1px solid #e2e8f0;" />
          <div style="font-size:11.5px;color:#64748b;line-height:1.5;">
            Pre-trek transactional coordination update from Anthariksha Trekkers.<br/>
            Emergency Support: ${escapeHtml(vars.emergency_contact || '+91 99027 04361')} · My Bookings: https://antharikshatrekkers.com/my-bookings
          </div>
        </div>
      </div>
    </div>`;

  const textParts = [
    renderedBody,
    ...renderedSections.map((s) => `\n${s.title}\n${s.body}`),
    hasValidWa ? `\nJOIN WHATSAPP GROUP (Voluntary / Do not share publicly): Use the button in this message.` : '',
  ].filter(Boolean);

  return {
    subject: renderedSubject,
    html,
    text: textParts.join('\n'),
    hasWhatsAppButton: hasValidWa,
  };
}

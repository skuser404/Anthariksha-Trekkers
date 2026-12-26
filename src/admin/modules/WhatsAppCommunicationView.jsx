import { useMemo, useState } from 'react';
import { MessageCircle, Mail, CheckCircle2, AlertTriangle, Copy, ExternalLink, Send } from 'lucide-react';
import { EditorShell, LiveBadge, toast, useTable } from '../editors/_shared.jsx';
import { useSiteSettings } from '../../lib/cms.js';
import {
  WHATSAPP_BUSINESS_CONFIG,
  WHATSAPP_TEMPLATE_CATALOGUE,
  renderWhatsAppTemplate,
  buildTemplateWhatsAppHandoffUrl,
} from '../../lib/whatsappTemplates.js';

export default function WhatsAppCommunicationView() {
  const settings = useSiteSettings();
  const [audience, setAudience] = useState('customer');
  const [selectedKey, setSelectedKey] = useState('cust_new_enquiry_ack');
  const [sampleVars, setSampleVars] = useState({
    customer_name: 'Aarav',
    booking_reference: 'ENQ-2027-01',
    trek_name: 'Kudremukh Peak Trek',
    departure_date: '2026-12-26',
    participant_count: '2',
    coupon_code: 'ATNEWYEAR2027',
    discount_amount: '₹1,501',
    final_amount: '₹5,499',
    booking_status: 'awaiting_confirmation',
    ticket_link: 'https://antharikshatrekkers.com/my-bookings',
    support_number: settings?.support_phone || 'Configured in Site Settings',
  });

  const emailEvents = useTable('email_events', { order: 'created_at', ascending: false, limit: 80 });
  const enquiries = useTable('booking_enquiries', { order: 'created_at', ascending: false, limit: 60 });

  const list = WHATSAPP_TEMPLATE_CATALOGUE[audience] || [];
  const activeTpl = list.find((t) => t.key === selectedKey) || list[0];
  const previewText = useMemo(
    () => (activeTpl ? renderWhatsAppTemplate(activeTpl.key, sampleVars) : ''),
    [activeTpl, sampleVars]
  );

  const officialWa = settings?.whatsapp_phone || settings?.support_phone || '';
  const waHandoffHref = activeTpl
    ? buildTemplateWhatsAppHandoffUrl(officialWa, activeTpl.key, sampleVars)
    : '#';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(previewText);
      toast('Template preview copied to clipboard.', 'success');
    } catch {
      toast('Could not copy automatically.', 'error');
    }
  };

  return (
    <EditorShell
      title="WhatsApp Business & Communication Hub"
      subtitle="Central WhatsApp Business provider status, reusable Utility/Marketing template catalogue (32 templates), and live communication logs."
    >
      {/* Provider & Central Configuration Card */}
      <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-5 mb-6 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-amber-200 text-sm">
            <AlertTriangle size={16} aria-hidden />
            WhatsApp Business Cloud API: Disabled (Pending Credentials)
          </div>
          <LiveBadge live={WHATSAPP_BUSINESS_CONFIG.apiEnabled} label={WHATSAPP_BUSINESS_CONFIG.apiEnabled ? 'Cloud API Live' : 'Controlled Handoff Only'} />
        </div>
        <p className="text-cream/80 leading-relaxed">{WHATSAPP_BUSINESS_CONFIG.statusNotice}</p>
        <div className="grid sm:grid-cols-3 gap-3 pt-1">
          <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3">
            <div className="text-cream/55 uppercase tracking-wider text-[10px]">Business Display Name</div>
            <div className="font-bold text-cream mt-0.5">{settings?.brand_name || WHATSAPP_BUSINESS_CONFIG.displayName}</div>
          </div>
          <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3">
            <div className="text-cream/55 uppercase tracking-wider text-[10px]">Configured Support WhatsApp</div>
            <div className="font-bold text-cream mt-0.5">{officialWa || '[Pending Business Configuration]'}</div>
          </div>
          <div className="rounded-xl border border-cream/10 bg-cream/[0.03] p-3">
            <div className="text-cream/55 uppercase tracking-wider text-[10px]">Support Hours</div>
            <div className="font-bold text-cream mt-0.5">{WHATSAPP_BUSINESS_CONFIG.supportHours}</div>
          </div>
        </div>
      </div>

      {/* Reusable Template Browser & Safe Placeholder Tester */}
      <div className="grid lg:grid-cols-12 gap-6 mb-8">
        <div className="lg:col-span-5 rounded-2xl border border-cream/15 bg-cream/[0.02] p-4 space-y-4">
          <div className="flex gap-2">
            {[
              ['customer', `Customer (${WHATSAPP_TEMPLATE_CATALOGUE.customer.length})`],
              ['admin', `Admin (${WHATSAPP_TEMPLATE_CATALOGUE.admin.length})`],
              ['trek_lead', `Trek Lead (${WHATSAPP_TEMPLATE_CATALOGUE.trek_lead.length})`],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setAudience(k);
                  setSelectedKey(WHATSAPP_TEMPLATE_CATALOGUE[k][0]?.key || '');
                }}
                className={`flex-1 rounded-full py-1.5 px-2.5 text-[11px] font-bold border ${
                  audience === k ? 'bg-ember text-base border-ember' : 'border-cream/15 text-cream/75'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <ul className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1 text-xs">
            {list.map((t) => {
              const on = activeTpl?.key === t.key;
              return (
                <li key={t.key}>
                  <button
                    type="button"
                    onClick={() => setSelectedKey(t.key)}
                    className={`w-full text-left rounded-xl px-3 py-2.5 border transition-colors ${
                      on ? 'border-ember bg-ember/15 text-cream' : 'border-cream/10 bg-cream/[0.02] text-cream/80 hover:border-cream/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{t.name}</span>
                      <span className="rounded-full bg-cream/10 px-2 py-0.5 text-[9.5px] font-mono text-cream/75">
                        {t.category}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-cream/15 bg-cream/[0.02] p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10.5px] uppercase tracking-wider text-cream/55">Safe Preview Renderer</div>
              <h3 className="text-base font-bold text-cream mt-0.5">{activeTpl?.name}</h3>
            </div>
            <span className="rounded-full border border-cream/20 px-2.5 py-0.5 text-[10.5px] font-mono text-amber-200">
              {activeTpl?.requiresOptIn ? 'Marketing Opt-In Required' : 'Transactional / Utility'}
            </span>
          </div>

          <div className="grid sm:grid-cols-3 gap-2.5">
            {['customer_name', 'booking_reference', 'trek_name', 'departure_date', 'coupon_code', 'final_amount'].map((k) => (
              <label key={k} className="block">
                <span className="text-[10px] uppercase text-cream/55">{k}</span>
                <input
                  value={sampleVars[k]}
                  onChange={(e) => setSampleVars((p) => ({ ...p, [k]: e.target.value }))}
                  className="mt-1 w-full h-8 rounded-lg border border-cream/15 bg-base px-2.5 text-xs text-cream"
                />
              </label>
            ))}
          </div>

          <div className="rounded-xl border border-moss/35 bg-moss/10 p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-moss">
              <MessageCircle size={13} aria-hidden /> Rendered WhatsApp Draft
            </div>
            <p className="text-[13px] text-cream leading-relaxed whitespace-pre-wrap">{previewText}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleCopy} className="px-3.5 py-2 rounded-lg border border-cream/20 text-cream font-semibold inline-flex items-center gap-1.5">
              <Copy size={13} aria-hidden /> Copy Message Text
            </button>
            <a href={waHandoffHref} target="_blank" rel="noopener noreferrer" className="px-3.5 py-2 rounded-lg bg-moss text-base font-bold inline-flex items-center gap-1.5">
              <Send size={13} aria-hidden /> Open User-Initiated Draft <ExternalLink size={12} aria-hidden />
            </a>
          </div>
        </div>
      </div>

      {/* Live Enquiry Channel Selection & Delivery History */}
      <div className="grid lg:grid-cols-2 gap-6 text-xs">
        <div className="rounded-2xl border border-cream/15 bg-cream/[0.02] p-5">
          <h3 className="text-sm font-bold text-cream mb-3">Recent Enquiry Channel Preferences ({enquiries.rows.length})</h3>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {enquiries.rows.map((e) => {
              const isWa = e.preferred_contact_channel
                ? String(e.preferred_contact_channel).toLowerCase() === 'whatsapp'
                : /Preferred Follow-Up:\s*WhatsApp/i.test(e.special_requests || '');
              return (
                <div key={e.id} className="py-2 border-b border-cream/10 flex justify-between items-center gap-2">
                  <div>
                    <span className="font-mono text-ember font-bold">{e.enquiry_ref}</span> · {e.customer_name}
                    <div className="text-cream/55">{e.trek_name} · {e.contact_phone}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${isWa ? 'border-moss/40 text-moss bg-moss/10' : 'border-sky-400/40 text-sky-300 bg-sky-500/10'}`}>
                    {isWa ? 'WhatsApp' : 'Email'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-cream/15 bg-cream/[0.02] p-5">
          <h3 className="text-sm font-bold text-cream mb-3">Recorded Email &amp; Queue Events ({emailEvents.rows.length})</h3>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {emailEvents.rows.length === 0 ? (
              <p className="text-cream/55 py-4 text-center">No communication events recorded yet.</p>
            ) : (
              emailEvents.rows.map((ev) => (
                <div key={ev.id} className="py-2 border-b border-cream/10 flex justify-between items-center gap-2">
                  <div>
                    <div className="font-semibold text-cream">{ev.event_type || ev.template_key || 'notification'}</div>
                    <div className="text-cream/55">{ev.recipient_masked || ev.recipient_email || '—'} · {new Date(ev.created_at).toLocaleString('en-IN')}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full border border-cream/20 text-[10.5px]">{ev.status || 'logged'}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </EditorShell>
  );
}

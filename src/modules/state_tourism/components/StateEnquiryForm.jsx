import { useEffect, useState } from 'react';
import { CheckCircle2, Info, Send, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getStateConfig, submitStateEnquiry } from '../../../lib/stateTourism.js';
import { queuePlannerPrefill } from '../../../lib/plannerHandoff.js';
import { useCatalogueStates, stateSettingFor, STATE_UNAVAILABLE_LABEL } from '../../../lib/catalogueStates.js';

/**
 * Custom State Tourism trip enquiry widget (`stateCode`: 'TN' | 'KL' | ...).
 * Reuses `public.planning_requests` via `submitStateEnquiry`.
 * Explicitly discloses that fixed Anthariksha prices are Coming Soon.
 * When the admin marks the state unavailable (step 50), the form is replaced by a
 * "Currently Unavailable" notice: no enquiry or planning action is offered.
 */
export default function StateEnquiryForm({
  stateCode = 'TN',
  defaultDestination,
  destinationSlug = null,
  itinerarySlug = null,
  enquirySource,
  compact = false
}) {
  const cfg = getStateConfig(stateCode);
  const resolvedDest = defaultDestination || cfg.defaultEnquiryDestination;
  const resolvedSource = enquirySource || `${cfg.slug.replace('-', '_')}_landing`;

  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    destination: resolvedDest,
    start_date: '',
    people: '2',
    transport: 'Private Car / Traveller',
    stay_type: 'Comfortable Boutique / Heritage Stay',
    special_request: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState(null);
  const stateSettings = useCatalogueStates();
  const stateSetting = stateSettingFor(stateSettings, cfg.name);

  useEffect(() => {
    setForm((prev) => ({ ...prev, destination: resolvedDest }));
    setStatus(null);
  }, [cfg.code, resolvedDest]);

  function setField(key, val) {
    setForm((prev) => ({ ...prev, [key]: val }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setStatus(null);
    setSubmitting(true);
    const res = await submitStateEnquiry(cfg.code, {
      ...form,
      category: itinerarySlug ? `${cfg.name} Curated Itinerary` : `${cfg.name} Custom Trip`,
      budget: 'Quote on enquiry (Price Coming Soon)',
      destination_slug: destinationSlug,
      itinerary_slug: itinerarySlug,
      enquiry_source: resolvedSource
    });
    setSubmitting(false);
    if (res.error) {
      setStatus({ type: 'error', text: res.error });
    } else {
      setStatus({
        type: 'success',
        text: res.staticDemo
          ? res.message
          : `Thank you! Your ${cfg.name} enquiry has been saved for our trip planning team.`
      });
      setForm((p) => ({ ...p, full_name: '', phone: '', special_request: '' }));
    }
  }

  function handleFullPlannerHandoff() {
    queuePlannerPrefill({
      category: `${cfg.name} Custom Trip`,
      destination: form.destination || resolvedDest,
      people: form.people,
      budget: 'Quote on enquiry (Price Coming Soon)',
      special_request: form.special_request || `Interested in ${form.destination || resolvedDest}`
    });
  }

  if (stateSetting?.visibility === 'unavailable') {
    return (
      <div className="surface-card p-6 sm:p-8" data-state-unavailable="true">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sand-100 px-3 py-1.5 text-[12px] font-bold text-[#6B4E12]">
          <Info size={13} aria-hidden />
          {STATE_UNAVAILABLE_LABEL}
        </span>
        <h3 className="serif mt-3 text-[24px] sm:text-[28px] font-medium text-forest-900">
          {cfg.name} trips are currently unavailable
        </h3>
        <p className="mt-2.5 text-[14.5px] leading-relaxed text-muted">
          {stateSetting.unavailable_message || 'We are not taking enquiries for this state right now. Please check back later.'}
        </p>
      </div>
    );
  }

  return (
    <div className="surface-card p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="eyebrow-brand">Custom Enquiry · No Automated Charges</span>
          <h3 className="serif mt-1.5 text-[24px] sm:text-[28px] font-medium text-forest-900">
            Request a Tailored {cfg.name} Quote
          </h3>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sand-100 px-3 py-1.5 text-[12px] font-bold text-[#6B4E12]">
          <Info size={13} aria-hidden />
          Price Coming Soon · Enquiry Only
        </span>
      </div>

      <p className="mt-2.5 text-[14.5px] leading-relaxed text-muted">
        {cfg.fallbackNotice}
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div className={compact ? 'space-y-4' : 'grid sm:grid-cols-2 lg:grid-cols-3 gap-4'}>
          <div>
            <label htmlFor={`enq-name-${cfg.code}`} className="field-label">Your Name *</label>
            <input
              id={`enq-name-${cfg.code}`}
              type="text"
              required
              value={form.full_name}
              onChange={(e) => setField('full_name', e.target.value)}
              placeholder="e.g. Ananya Menon"
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor={`enq-phone-${cfg.code}`} className="field-label">Phone / WhatsApp number *</label>
            <input
              id={`enq-phone-${cfg.code}`}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maxLength={20}
              required
              value={form.phone}
              onChange={(e) => setField('phone', e.target.value)}
              placeholder="+91 98xxx xxxxx"
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor={`enq-dest-${cfg.code}`} className="field-label">Destination / Circuit</label>
            <input
              id={`enq-dest-${cfg.code}`}
              type="text"
              value={form.destination}
              onChange={(e) => setField('destination', e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor={`enq-date-${cfg.code}`} className="field-label">Preferred Start Date</label>
            <input
              id={`enq-date-${cfg.code}`}
              type="date"
              value={form.start_date}
              onChange={(e) => setField('start_date', e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor={`enq-people-${cfg.code}`} className="field-label">Travellers</label>
            <input
              id={`enq-people-${cfg.code}`}
              type="number"
              min="1"
              max="60"
              value={form.people}
              onChange={(e) => setField('people', e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor={`enq-stay-${cfg.code}`} className="field-label">Preferred Stay &amp; Travel</label>
            <select
              id={`enq-stay-${cfg.code}`}
              value={form.stay_type}
              onChange={(e) => setField('stay_type', e.target.value)}
              className="field-input"
            >
              <option>Comfortable Boutique / Heritage Stay</option>
              <option>Eco-Lodge / Hill Cottage</option>
              <option>Standard Family Hotel</option>
              <option>Group Coach / Custom Camp</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor={`enq-notes-${cfg.code}`} className="field-label">Preferred Places, Senior Access or Trek Notes</label>
          <textarea
            id={`enq-notes-${cfg.code}`}
            rows={3}
            value={form.special_request}
            onChange={(e) => setField('special_request', e.target.value)}
            placeholder={cfg.enquiryPlaceholder}
            className="field-input"
          />
        </div>

        {status && (
          <div
            role="status"
            className={`rounded-card px-4 py-3 text-[13.5px] font-medium flex items-start gap-2 ${
              status.type === 'success'
                ? 'bg-success-50 text-success border border-success/25'
                : 'bg-error-50 text-error border border-error/25'
            }`}
          >
            {status.type === 'success' && <CheckCircle2 size={16} className="shrink-0 mt-0.5" aria-hidden />}
            <span>{status.text}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button type="submit" disabled={submitting} className="btn btn-primary">
            <Send size={15} aria-hidden />
            {submitting ? 'Sending Enquiry…' : `Send ${cfg.name} Enquiry`}
          </button>
          <Link
            to="/contact#plan"
            onClick={handleFullPlannerHandoff}
            className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-forest-900 hover:underline underline-offset-4"
          >
            Open Full Trip Planner <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
      </form>
    </div>
  );
}

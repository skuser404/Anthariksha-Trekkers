import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Compass, MessageCircle, CheckCircle2, AlertCircle, ClipboardList, MessagesSquare, BadgeCheck } from 'lucide-react';
import { FormField, FormInput, FormSelect, FormTextarea, FieldGroup } from '../design/forms.jsx';
import { supabase, supabaseEnabled } from '../lib/supabase.js';
import { friendlyLeadFormError } from '../lib/leadFormErrors.js';
import { takePlannerPrefill } from '../lib/plannerHandoff.js';
import { useContactChannels } from '../lib/cms.js';

// WhatsApp number comes from Website CMS → Site settings (useContactChannels).
const EMPTY = {
  category: '', destination: '', start_date: '', end_date: '', people: '',
  budget: '', food_pref: '', stay_type: '', transport: '', activities: '',
  special_request: '', full_name: '', phone: ''
};

export default function PlanTrip() {
  const { waNumber: WA_PHONE, phoneDisplay } = useContactChannels();
  const waLabel = phoneDisplay ? ` (${phoneDisplay})` : '';
  const [form, setForm] = useState(EMPTY);
  const [flash, setFlash] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState(null);
  const [fieldErr, setFieldErr] = useState({});

  // Prefill from the search widget
  useEffect(() => {
    const onPrefill = (e) => {
      const d = e.detail || {};
      setDone(false);
      setForm((f) => ({
        ...f,
        ...Object.fromEntries(Object.entries(d).filter(([, v]) => v != null && v !== '')),
        people: d.people ? String(d.people) : f.people
      }));
      setFlash(true);
      setTimeout(() => setFlash(false), 1800);
    };
    window.addEventListener('anth:plan-prefill', onPrefill);
    // A prefill queued by another route (e.g. /search → "Send to planners")
    const pending = takePlannerPrefill();
    if (pending) onPrefill({ detail: pending });
    return () => window.removeEventListener('anth:plan-prefill', onPrefill);
  }, []);


  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const name = form.full_name.trim();
    const phone = form.phone.trim();
    const fe = {};
    if (name.length < 2) fe.full_name = 'Please enter your name.';
    if (phone.replace(/\D/g, '').length < 7) fe.phone = 'Please enter a valid phone number.';
    if (form.people !== '' && (Number(form.people) < 1 || Number(form.people) > 500 || !Number.isFinite(Number(form.people)))) {
      fe.people = 'Please enter between 1 and 500 travellers.';
    }
    if (form.start_date && form.end_date && form.end_date < form.start_date) {
      fe.end_date = 'End date must be on or after the start date.';
    }
    setFieldErr(fe);
    if (Object.keys(fe).length > 0) {
      setErr(fe.people || fe.end_date || null);
      document.getElementById(fe.full_name ? 'plan-name' : fe.phone ? 'plan-phone' : fe.people ? 'plan-people' : 'plan-end')?.focus();
      return;
    }
    setErr(null);
    setBusy(true);

    const row = {
      category: form.category || 'Custom Trip',
      destination: form.destination.trim() || null,
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      people: Number(form.people) || null,
      budget: form.budget || null,
      food_pref: form.food_pref || null,
      stay_type: form.stay_type || null,
      transport: form.transport || null,
      activities: form.activities.trim() || null,
      special_request: form.special_request.trim() || null,
      full_name: name,
      phone
    };

    // Only confirm "received" when the request was actually stored.
    if (!supabaseEnabled) {
      setBusy(false);
      return setErr(`Online requests are unavailable right now. Please message us on WhatsApp${waLabel} and we will plan it with you.`);
    }
    const { error } = await supabase.from('planning_requests').insert(row);
    setBusy(false);
    if (error) {
      console.warn('[plan] save failed:', error.code || 'error');
      if (friendlyLeadFormError(error).startsWith('Too many')) return setErr(friendlyLeadFormError(error));
      return setErr(`We could not save your request. Please try again, or message us on WhatsApp${waLabel}.`);
    }
    setDone(true);
  }

  function whatsappNow() {
    const lines = [
      `Hey Anthariksha! I just sent a trip planning request.`,
      '',
      `Name: ${form.full_name}`,
      `Category: ${form.category || 'Custom Trip'}`,
      form.destination && `Destination: ${form.destination}`,
      form.start_date && `Dates: ${form.start_date}${form.end_date ? ' → ' + form.end_date : ''}`,
      form.people && `People: ${form.people}`,
      form.budget && `Budget: ${form.budget}`
    ].filter(Boolean);
    window.open(`https://wa.me/${WA_PHONE || ''}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
  }

  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value });
    if (fieldErr[k]) setFieldErr((x) => ({ ...x, [k]: undefined }));
  };

  const BUDGETS = ['Under ₹3,000', '₹3,000–₹5,000', '₹5,000–₹10,000', '₹10,000–₹25,000', '₹25,000+'];

  return (
    <section id="plan" aria-labelledby="plan-title" className="bg-mist-50 py-section-sm lg:py-section scroll-mt-header-gap">
      <div className="mx-auto w-full max-w-container px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Editorial intro */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
            className="lg:col-span-4 lg:sticky lg:top-header-gap"
          >
            <span className="eyebrow-brand inline-flex items-center gap-2"><Compass size={13} aria-hidden /> Custom trips</span>
            <h2 id="plan-title" className="serif mt-3 text-[32px] sm:text-h2 font-medium text-forest-900">
              Start planning your <em className="italic text-mountain-600">dream trip</em>
            </h2>
            <p className="mt-3 text-body text-muted">
              Tell us what you're imagining — we design the route, stay, food, and price, and reply on WhatsApp within 24 hours.
            </p>
            <div className="mt-6 relative aspect-[4/3] overflow-hidden rounded-card bg-surface-stone">
              <img src="/images/web/forest-stream-800.webp" alt="A forest stream on a Western Ghats trail" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            </div>
            <ol className="mt-6 space-y-3">
              {[
                [ClipboardList, 'Share your plan', 'Dates, group size, budget and the kind of trip you want.'],
                [MessagesSquare, 'We reply on WhatsApp', 'An itinerary and pricing options from our planners.'],
                [BadgeCheck, 'You decide', 'Nothing is booked or paid until you confirm with us.']
              ].map(([Icon, t, b], i) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-0.5 h-9 w-9 shrink-0 grid place-items-center rounded-full bg-surface-green text-mountain-600" aria-hidden>
                    <Icon size={17} />
                  </span>
                  <span>
                    <span className="block text-[15px] font-bold text-forest-900">{i + 1}. {t}</span>
                    <span className="block text-small text-muted">{b}</span>
                  </span>
                </li>
              ))}
            </ol>
          </motion.div>

          {/* Form */}
          <div className="lg:col-span-8">
            {done ? (
              <div role="status" className="surface-card p-8 sm:p-10 text-center">
                <div className="mx-auto h-14 w-14 grid place-items-center rounded-full bg-success-50 text-success">
                  <CheckCircle2 size={30} aria-hidden />
                </div>
                <h3 className="serif text-h3 mt-4 text-forest-900">Request received!</h3>
                <p className="text-small text-muted mt-2 max-w-md mx-auto">
                  We'll get back to you on WhatsApp within 24 hours with a full plan and pricing.
                </p>
                <button type="button" onClick={whatsappNow} className="btn btn-primary mt-6">
                  <MessageCircle size={16} aria-hidden /> Chat with us now
                </button>
              </div>
            ) : (
              <form
                onSubmit={submit}
                noValidate
                className={`surface-card p-5 sm:p-8 transition-shadow duration-slow ${flash ? 'ring-4 ring-mountain-600/25 border-mountain-600' : ''}`}
              >
                {flash && (
                  <p role="status" className="mb-5 rounded-field bg-surface-green px-4 py-2.5 text-small font-semibold text-mountain-700">
                    We've filled in the details from your search — check them and add your contact details.
                  </p>
                )}

                <FieldGroup title="Trip details">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-5">
                    <FormField id="plan-category" label="Trip type">
                      <FormInput id="plan-category" value={form.category} onChange={set('category')} placeholder="Trekking, family trip…" />
                    </FormField>
                    <FormField id="plan-destination" label="Destination">
                      <FormInput id="plan-destination" value={form.destination} onChange={set('destination')} placeholder="Kudremukh, Manali, Bali…" />
                    </FormField>
                    <FormField id="plan-people" label="People">
                      <FormInput id="plan-people" type="number" inputMode="numeric" min={1} value={form.people} onChange={set('people')} placeholder="4" />
                    </FormField>
                    <FormField id="plan-start" label="Start date">
                      <FormInput id="plan-start" type="date" value={form.start_date} onChange={set('start_date')} className="[color-scheme:light]" />
                    </FormField>
                    <FormField id="plan-end" label="End date">
                      <FormInput id="plan-end" type="date" value={form.end_date} min={form.start_date || undefined} onChange={set('end_date')} className="[color-scheme:light]" />
                    </FormField>
                    <FormField id="plan-budget" label="Budget (per person)">
                      <FormSelect id="plan-budget" value={form.budget} onChange={set('budget')}>
                        <option value="">Select…</option>
                        {BUDGETS.map((b) => <option key={b} value={b}>{b}</option>)}
                      </FormSelect>
                    </FormField>
                  </div>
                </FieldGroup>

                <FieldGroup title="Preferences" className="mt-8 pt-7 border-t border-line">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-5">
                    <FormField id="plan-food" label="Food preference">
                      <FormSelect id="plan-food" value={form.food_pref} onChange={set('food_pref')}>
                        <option value="">Any</option>
                        {['Veg', 'Non-Veg', 'Both', 'Jain'].map((o) => <option key={o} value={o}>{o}</option>)}
                      </FormSelect>
                    </FormField>
                    <FormField id="plan-stay" label="Stay">
                      <FormSelect id="plan-stay" value={form.stay_type} onChange={set('stay_type')}>
                        <option value="">Any</option>
                        {['Homestay', 'Camping / Tent', 'Hotel', 'Resort'].map((o) => <option key={o} value={o}>{o}</option>)}
                      </FormSelect>
                    </FormField>
                    <FormField id="plan-transport" label="Transport">
                      <FormSelect id="plan-transport" value={form.transport} onChange={set('transport')}>
                        <option value="">Any</option>
                        {['Tempo Traveller', 'Mini Bus', 'Car', 'Own vehicle'].map((o) => <option key={o} value={o}>{o}</option>)}
                      </FormSelect>
                    </FormField>
                    <FormField id="plan-activities" label="Activities" className="sm:col-span-3">
                      <FormInput id="plan-activities" value={form.activities} onChange={set('activities')} placeholder="Trekking, rafting, campfire, temple visits…" />
                    </FormField>
                    <FormField id="plan-request" label="Special requests" className="sm:col-span-3">
                      <FormTextarea id="plan-request" rows={3} value={form.special_request} onChange={set('special_request')} placeholder="Birthdays, dietary needs, photography, senior citizens…" />
                    </FormField>
                  </div>
                </FieldGroup>

                <FieldGroup title="Your details" description="We reply on WhatsApp — no account needed." className="mt-8 pt-7 border-t border-line">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5">
                    <FormField id="plan-name" label="Your name" required error={fieldErr.full_name}>
                      <FormInput id="plan-name" maxLength={80} value={form.full_name} onChange={set('full_name')} placeholder="Full name" autoComplete="name" error={fieldErr.full_name} />
                    </FormField>
                    <FormField id="plan-phone" label="Phone / WhatsApp" required error={fieldErr.phone}>
                      <FormInput
                        id="plan-phone"
                        type="tel"
                        inputMode="tel"
                        maxLength={20}
                        value={form.phone}
                        onChange={(e) => {
                          setForm({ ...form, phone: e.target.value.replace(/[^\d+\-() ]/g, '') });
                          if (fieldErr.phone) setFieldErr((x) => ({ ...x, phone: undefined }));
                        }}
                        placeholder="+91 98765 43210"
                        autoComplete="tel"
                        error={fieldErr.phone}
                      />
                    </FormField>
                  </div>
                </FieldGroup>

                {err && (
                  <p role="alert" className="mt-6 flex items-start gap-2 rounded-field border border-error/30 bg-error-50 px-4 py-3 text-small font-semibold text-error">
                    <AlertCircle size={16} className="mt-[2px] shrink-0" aria-hidden /> {err}
                  </p>
                )}

                <div className="mt-7 flex flex-col sm:flex-row sm:items-center gap-4">
                  <button type="submit" disabled={busy} aria-busy={busy || undefined} className="btn btn-primary btn-lg w-full sm:w-auto sm:min-w-[240px]">
                    {busy ? 'Sending…' : 'Send my trip request'}
                  </button>
                  <p className="text-[12.5px] text-muted">
                    No payment now. Your request goes straight to our team — we reply with itinerary, dates, and pricing (with-food / without-food options).
                  </p>
                  <p className="text-[12.5px] text-muted">
                    We use these details only to plan and reply to your trip request. See our{' '}
                    <Link to="/privacy-policy" className="font-semibold text-sky-700 hover:underline">Privacy Policy</Link>.
                  </p>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

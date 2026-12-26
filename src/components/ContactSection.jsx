import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MapPin, Phone, MessageCircle, CheckCircle2, ExternalLink, AlertCircle, ShieldCheck } from 'lucide-react';
import { FormField, FormInput, FormTextarea } from '../design/forms.jsx';
import { supabase, supabaseEnabled } from '../lib/supabase.js';
import { friendlyLeadFormError } from '../lib/leadFormErrors.js';
import { openCookieSettings, useCookieConsent } from '../lib/consent.js';
import { useContactChannels, useSiteSettings } from '../lib/cms.js';

const EMPTY = { full_name: '', phone: '', email: '', subject: '', message: '' };

export default function ContactSection() {
  const settings = useSiteSettings();
  const MAPS_QUERY = encodeURIComponent(settings.maps_query || 'Anthariksha Trekkers, Bangalore, Karnataka');
  const { phoneHref: telHref, whatsappHref: waHref, phoneDisplay } = useContactChannels();
  const reachUs = phoneDisplay ? ` on ${phoneDisplay}` : '';
  const { consent, hasFunctional, saveCustom } = useCookieConsent();
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState(null);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    if (form.full_name.trim().length < 2) return setErr('Please enter your name.');
    if (form.message.trim().length < 5) return setErr('Please write a message.');
    setErr(null);
    // Only show "sent" when the message was actually stored.
    if (!supabaseEnabled) {
      return setErr(`Online messages are unavailable right now. Please call or WhatsApp us${reachUs}.`);
    }
    setBusy(true);
    const { error } = await supabase.from('contact_messages').insert({
      full_name: form.full_name.trim(),
      phone: form.phone.trim() || null,
      email: form.email.trim() || null,
      subject: form.subject.trim() || null,
      message: form.message.trim()
    });
    setBusy(false);
    if (error) {
      console.warn('[contact] save failed:', error.code || 'error');
      if (friendlyLeadFormError(error).startsWith('Too many')) return setErr(friendlyLeadFormError(error));
      return setErr(`We could not send your message. Please try again, or call / WhatsApp us${reachUs}.`);
    }
    setDone(true);
  }

  return (
    <section id="contact" aria-labelledby="contact-title" className="bg-white py-section-sm lg:py-section border-t border-line scroll-mt-header-gap">
      <div className="mx-auto w-full max-w-container px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
          className="mb-8 lg:mb-10 max-w-2xl"
        >
          <span className="eyebrow-brand">Contact</span>
          <h2 id="contact-title" className="serif mt-3 text-[32px] sm:text-h2 font-medium text-forest-900">
            Talk to a <em className="italic text-mountain-600">real trekker</em>
          </h2>
          <p className="mt-3 text-body text-muted">Questions about a trek, a group booking or a partnership — write to us and we'll reply.</p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
          <div className="lg:col-span-7">
            {done ? (
              <div role="status" className="surface-card p-8 sm:p-10 text-center">
                <div className="mx-auto h-14 w-14 grid place-items-center rounded-full bg-success-50 text-success">
                  <CheckCircle2 size={30} aria-hidden />
                </div>
                <h3 className="serif text-h3 mt-4 text-forest-900">Message sent!</h3>
                <p className="text-small text-muted mt-2">We usually reply within a few hours on WhatsApp or email.</p>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="surface-card p-5 sm:p-8">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5">
                  <FormField id="ct-name" label="Name" required>
                    <FormInput id="ct-name" maxLength={80} value={form.full_name} onChange={set('full_name')} autoComplete="name" placeholder="Your name" />
                  </FormField>
                  <FormField id="ct-phone" label="Phone">
                    <FormInput
                      id="ct-phone"
                      type="tel"
                      inputMode="tel"
                      maxLength={20}
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/[^\d+\-() ]/g, '') })}
                      autoComplete="tel"
                      placeholder="+91 98765 43210"
                    />
                  </FormField>
                  <FormField id="ct-email" label="Email" className="sm:col-span-2">
                    <FormInput id="ct-email" type="email" value={form.email} onChange={set('email')} autoComplete="email" placeholder="you@example.com" />
                  </FormField>
                  <FormField id="ct-subject" label="Subject" className="sm:col-span-2">
                    <FormInput id="ct-subject" maxLength={150} value={form.subject} onChange={set('subject')} placeholder="What is it about?" />
                  </FormField>
                  <FormField id="ct-message" label="Message" required className="sm:col-span-2">
                    <FormTextarea id="ct-message" maxLength={2000} rows={5} value={form.message} onChange={set('message')} placeholder="How can we help?" />
                  </FormField>
                </div>
                {err && (
                  <p role="alert" className="mt-5 flex items-start gap-2 rounded-field border border-error/30 bg-error-50 px-4 py-3 text-small font-semibold text-error">
                    <AlertCircle size={16} className="mt-[2px] shrink-0" aria-hidden /> {err}
                  </p>
                )}
                <button type="submit" disabled={busy} aria-busy={busy || undefined} className="btn btn-primary btn-lg mt-6 w-full sm:w-auto sm:min-w-[200px]">
                  {busy ? 'Sending…' : 'Send message'}
                </button>
                <p className="mt-3 text-[12.5px] text-muted">
                  We use your details only to reply to your message. See our{' '}
                  <Link to="/privacy-policy" className="font-semibold text-sky-700 hover:underline">Privacy Policy</Link>.
                </p>
              </form>
            )}
          </div>

          <div className="lg:col-span-5 surface-card overflow-hidden flex flex-col">
            {hasFunctional ? (
              <iframe
                title="Anthariksha Trekkers on Google Maps"
                src={`https://www.google.com/maps?q=${MAPS_QUERY}&output=embed`}
                className="w-full flex-1 min-h-[280px] border-0 bg-surface-stone"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            ) : (
              <div className="flex-1 min-h-[280px] bg-mist-50 p-6 flex flex-col justify-center items-start gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-forest-900/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-forest-900">
                  <ShieldCheck size={13} aria-hidden /> Privacy Guard Active
                </span>
                <h3 className="serif text-[20px] font-medium text-forest-900">
                  Interactive map blocked until Functional consent
                </h3>
                <p className="text-[13.5px] leading-relaxed text-muted">
                  Loading Google Maps sends requests to Google LLC. Enable Functional cookies to view the embedded map
                  here, or use the direct directions link below.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      saveCustom({
                        functional: true,
                        analytics: Boolean(consent?.analytics),
                        marketing: Boolean(consent?.marketing)
                      })
                    }
                    className="btn btn-primary btn-sm"
                  >
                    Enable Map Embed
                  </button>
                  <button
                    type="button"
                    onClick={openCookieSettings}
                    className="btn btn-secondary btn-sm"
                  >
                    Cookie Settings
                  </button>
                </div>
              </div>
            )}
            <div className="p-5 border-t border-line">
              <p className="inline-flex items-center gap-2 text-small font-semibold text-forest-900">
                <MapPin size={15} className="text-sky-500" aria-hidden /> {settings.office_city || 'Bangalore, Karnataka'}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${MAPS_QUERY}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  Get directions <ExternalLink size={13} aria-hidden />
                </a>
                <a href={telHref} className="btn btn-soft btn-sm"><Phone size={14} aria-hidden /> Call</a>
                <a href={waHref} target="_blank" rel="noopener noreferrer" className="btn btn-soft btn-sm"><MessageCircle size={14} aria-hidden /> WhatsApp</a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Award, CheckCircle2, Search, XCircle, ShieldAlert } from 'lucide-react';
import { PageHero, Container } from '../../../design/primitives.jsx';
import { supabase, supabaseEnabled } from '../../../lib/supabase.js';
import { sanitizeUserErrorMessage } from '../../../lib/resilience.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

export default function CertificateVerifyPage() {
  usePageTitle('Verify Trek Completion Certificate');
  const [params, setParams] = useSearchParams();
  const initialRef = (params.get('ref') || '').trim().toUpperCase();
  const [refInput, setRefInput] = useState(initialRef);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function runVerify(code) {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) {
      setError('Enter a certificate reference number (e.g. AT-CERT-2026-XXXXXX).');
      setResult(null);
      return;
    }
    if (!supabaseEnabled || !supabase) {
      setError('Online verification is unavailable when Supabase is disconnected.');
      return;
    }
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const { data, error: rpcErr } = await supabase.rpc('verify_trek_certificate', {
        p_certificate_ref: clean,
      });
      if (rpcErr) {
        if (rpcErr.code === 'PGRST202' || /could not find the function/i.test(rpcErr.message || '')) {
          setError('Certificate verification is not available yet on this site.');
        } else {
          setError(sanitizeUserErrorMessage(rpcErr, 'Verification lookup failed. Please try again.'));
        }
      } else {
        setResult(data || { valid: false });
      }
    } catch (err) {
      setError(sanitizeUserErrorMessage(err, 'Verification check failed. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (initialRef) {
      runVerify(initialRef);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = refInput.trim().toUpperCase();
    setParams(clean ? { ref: clean } : {}, { replace: true });
    runVerify(clean);
  };

  return (
    <>
      <PageHero
        eyebrow="Certificate Verification"
        title="Verify Trek Completion Certificate"
        intro="Check authenticity of an official Anthariksha Trekkers completion certificate by reference code. Public output intentionally omits private personal contact data."
        image="/images/web/ridge-peak-1600.webp"
      />
      <section className="bg-mist-50 py-12 min-h-[45vh]">
        <Container className="max-w-2xl space-y-6">
          <form onSubmit={handleSubmit} className="surface-card p-6 space-y-4 bg-white">
            <label htmlFor="cert-ref-input" className="block text-sm font-bold text-forest-900">
              Certificate Reference Code
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="cert-ref-input"
                type="text"
                value={refInput}
                onChange={(e) => setRefInput(e.target.value.toUpperCase())}
                placeholder="AT-CERT-2026-XXXXXX"
                className="flex-1 h-11 px-4 rounded-field border border-line-field bg-white font-mono text-sm uppercase text-forest-900"
              />
              <button
                type="submit"
                disabled={busy}
                className="btn btn-primary h-11 px-6 inline-flex items-center justify-center gap-2 font-bold"
              >
                <Search size={15} aria-hidden />
                <span>{busy ? 'Verifying…' : 'Verify'}</span>
              </button>
            </div>
          </form>

          {error && (
            <div role="alert" className="rounded-card border border-amber-400/50 bg-amber-50 p-4 text-sm text-amber-950 flex items-start gap-2.5">
              <ShieldAlert size={18} className="shrink-0 mt-0.5 text-amber-700" aria-hidden />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div
              className={`rounded-card border p-6 space-y-3 bg-white ${
                result.valid ? 'border-emerald-500/40' : 'border-error/40'
              }`}
            >
              {result.valid ? (
                <>
                  <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-base">
                    <CheckCircle2 size={20} aria-hidden />
                    Valid Anthariksha Trekkers Completion Certificate
                  </div>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm pt-2">
                    <div>
                      <dt className="text-xs uppercase text-muted font-bold">Reference</dt>
                      <dd className="font-mono font-bold text-forest-900">{result.certificate_ref}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase text-muted font-bold">Participant</dt>
                      <dd className="font-semibold text-forest-900">{result.participant_label}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase text-muted font-bold">Trek / Expedition</dt>
                      <dd className="font-semibold text-charcoal">{result.trek_name}</dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase text-muted font-bold">Batch &amp; Date</dt>
                      <dd className="text-charcoal">
                        {result.batch_code || 'Verified Batch'} {result.trek_date ? `· ${result.trek_date}` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase text-muted font-bold">Status</dt>
                      <dd className="inline-flex items-center gap-1 font-bold text-emerald-800 uppercase">
                        <Award size={14} aria-hidden /> {result.status}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs uppercase text-muted font-bold">Issued Date</dt>
                      <dd className="text-charcoal">{String(result.issued_at || '').slice(0, 10)}</dd>
                    </div>
                  </dl>
                </>
              ) : (
                <div className="flex items-start gap-2.5 text-error text-sm">
                  <XCircle size={20} className="shrink-0 mt-0.5" aria-hidden />
                  <div>
                    <div className="font-bold">
                      {result.status === 'revoked' ? 'Certificate Revoked' : 'Certificate Not Found'}
                    </div>
                    <p className="text-muted mt-0.5">
                      {result.status === 'revoked'
                        ? 'This completion certificate was revoked by operations administrators.'
                        : 'No matching completion certificate exists for that reference code.'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="text-center text-xs text-muted">
            Completed a trek with us? View &amp; download your personal PDF certificates inside{' '}
            <Link to="/my-bookings" className="font-bold text-forest-900 underline">
              My Bookings
            </Link>
            .
          </div>
        </Container>
      </section>
    </>
  );
}

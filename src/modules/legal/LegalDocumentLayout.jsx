/**
 * Reusable editorial legal document layout (Fraunces + Manrope, Forest Green / Mist-50 theme).
 * Provides structured TOC sidebar, version & last-updated metadata, print button,
 * `[PENDING BUSINESS CONFIRMATION]` status alert when placeholders remain, and cross-links.
 */
import { Link } from 'react-router-dom';
import { Printer, ShieldCheck, AlertTriangle, ArrowRight } from 'lucide-react';
import { Container } from '../../design/primitives.jsx';
import { LEGAL_DOCUMENTS, POLICY_VERSIONS, BUSINESS_IDENTITY } from '../../config/complianceConfig.js';
import { openCookieSettings } from '../../lib/consent.js';
import { usePageTitle } from '../../app/usePageTitle.js';
import { useCms } from '../../lib/cms.js';
import { Markdown } from '../../lib/markdown.jsx';

export default function LegalDocumentLayout({
  docKey,
  eyebrow = 'Legal & Compliance',
  title,
  subtitle,
  version,
  sections = [],
  hasBusinessPlaceholders = true,
  children
}) {
  usePageTitle(title);
  const { legalDocsByKind } = useCms();
  const cmsKind = docKey === 'refund' ? 'cancellation' : docKey;
  const cmsDoc = cmsKind ? legalDocsByKind?.[cmsKind] : null;
  const hasCmsOverride = Boolean(cmsDoc?.is_published && String(cmsDoc?.body || '').trim().length > 0);

  return (
    <>
      <section className="relative bg-forest-900 pt-header pb-12 sm:pb-14 text-white">
        <Container className="pt-8 sm:pt-10">
          <div className="max-w-3xl">
            <p className="text-[11.5px] font-bold uppercase tracking-[0.16em] text-sand-100/85">{eyebrow}</p>
            <h1 className="serif mt-2 text-[32px] sm:text-[42px] font-medium leading-[1.12] text-white">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-3 text-[15.5px] sm:text-[16.5px] leading-relaxed text-sand-100/85">
                {subtitle}
              </p>
            )}
            <div className="mt-5 flex flex-wrap items-center gap-2.5 text-[12.5px]">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 font-semibold text-sand-100">
                <ShieldCheck size={14} aria-hidden /> Version {version || '2026-11-26.v1'}
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 font-medium text-white/85">
                Effective {POLICY_VERSIONS.lastUpdatedDisplay}
              </span>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/5 px-3 py-1 font-semibold text-white hover:bg-white/15 transition-colors print:hidden"
              >
                <Printer size={13} aria-hidden /> Print / Save PDF
              </button>
            </div>
          </div>
        </Container>
      </section>

      <section className="bg-mist-50 py-10 sm:py-14">
        <Container>
          {hasBusinessPlaceholders && (
            <div className="mb-8 flex items-start gap-3 rounded-card border border-amber-300 bg-amber-50 px-5 py-4 text-[13.5px] text-amber-950">
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-700" aria-hidden />
              <div>
                <p className="font-bold">Draft Compliance Document — Pending Owner &amp; Legal Sign-Off</p>
                <p className="mt-0.5 leading-relaxed text-amber-900">
                  Fields marked <code>[PENDING BUSINESS CONFIRMATION]</code> (legal registration, street address,
                  GSTIN, and designated Grievance Officer email) must be confirmed by the Anthariksha Trekkers team and
                  reviewed by qualified legal counsel before treating this document as final statutory notice.
                </p>
              </div>
            </div>
          )}

          <div className="grid gap-8 lg:grid-cols-12 items-start">
            {/* Sidebar TOC & quick legal navigation */}
            <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24 print:hidden">
              {sections.length > 0 && (
                <nav aria-label="On this page" className="surface-card p-5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600">Contents</p>
                  <ol className="mt-3 space-y-2 text-[13.5px]">
                    {sections.map((s, idx) => (
                      <li key={s.id}>
                        <a
                          href={`#${s.id}`}
                          className="inline-flex items-start gap-2 text-charcoal hover:text-forest-900 hover:underline underline-offset-4"
                        >
                          <span className="font-mono text-[12px] text-muted mt-0.5">{idx + 1}.</span>
                          <span>{s.title}</span>
                        </a>
                      </li>
                    ))}
                  </ol>
                </nav>
              )}

              <nav aria-label="All legal policies" className="surface-card p-5">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600">Legal Hub</p>
                <ul className="mt-3 space-y-1.5 text-[13.5px]">
                  {LEGAL_DOCUMENTS.map((doc) => {
                    const active = doc.key === docKey;
                    return (
                      <li key={doc.key}>
                        <Link
                          to={doc.path}
                          className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 font-medium transition-colors ${
                            active
                              ? 'bg-forest-900 text-white'
                              : 'text-charcoal hover:bg-surface-green'
                          }`}
                        >
                          <span>{doc.title}</span>
                          {!active && <ArrowRight size={13} className="text-muted" aria-hidden />}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-4 pt-3.5 border-t border-line space-y-2 text-[13px]">
                  <Link to="/account/privacy" className="block font-semibold text-sky-700 hover:underline">
                    Your Privacy &amp; Data Dashboard →
                  </Link>
                  <Link to="/unsubscribe" className="block font-semibold text-sky-700 hover:underline">
                    Unsubscribe from Marketing Emails →
                  </Link>
                  <button
                    type="button"
                    onClick={openCookieSettings}
                    className="block font-semibold text-forest-900 hover:underline text-left"
                  >
                    Open Cookie Preferences
                  </button>
                </div>
              </nav>
            </aside>

            {/* Main document body */}
            <article className="lg:col-span-8 surface-card p-6 sm:p-8 lg:p-10 space-y-8 text-[15px] leading-relaxed text-charcoal">
              {hasCmsOverride ? (
                <div className="space-y-6">
                  <div className="rounded-xl border border-mountain-600/25 bg-mist-50 px-4 py-3 text-[13px] text-forest-900 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>Published Policy Document:</strong> {cmsDoc.title || title}
                    </span>
                    {cmsDoc.updated_at && (
                      <span className="text-[12px] text-muted">
                        Updated {new Date(cmsDoc.updated_at).toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })}
                      </span>
                    )}
                  </div>
                  <Markdown>{cmsDoc.body}</Markdown>
                </div>
              ) : (
                children
              )}

              <footer className="pt-6 border-t border-line text-[13px] text-muted space-y-1.5">
                <p>
                  <strong className="text-forest-900">Operator:</strong> {BUSINESS_IDENTITY.brandName} ·{' '}
                  {BUSINESS_IDENTITY.legalEntityName}
                </p>
                <p>
                  <strong className="text-forest-900">Contact / Grievance:</strong>{' '}
                  {BUSINESS_IDENTITY.grievanceOfficerName} · {BUSINESS_IDENTITY.grievanceOfficerContact}
                </p>
              </footer>
            </article>
          </div>
        </Container>
      </section>
    </>
  );
}

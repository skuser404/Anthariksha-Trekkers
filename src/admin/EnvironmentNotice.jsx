import { runtimeEnvironment } from '../lib/supabase.js';

const BADGE_TONES = {
  production: 'border-ember/60 text-ember bg-ember/10',
  staging: 'border-sky-500/60 text-sky-100 bg-sky-500/10',
  development: 'border-amber-300/60 text-amber-200 bg-amber-400/10'
};

/**
 * Which environment this Control Room is, shown before anyone signs in, so an
 * administrator never mistakes the live site for staging (or the reverse).
 */
export function EnvironmentBadge({ env = runtimeEnvironment, className = '' }) {
  if (!env) return null;
  return (
    <div className={`flex flex-col items-start gap-1.5 ${className}`} data-admin-env={env.key}>
      <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] ${BADGE_TONES[env.key] || BADGE_TONES.production}`}>
        <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
        {env.label} environment
      </span>
      <span className="text-[11px] text-cream/50">
        Connected to the {env.databaseLabel}{env.maskedRef ? ` (${env.maskedRef})` : ''}.
      </span>
      {env.warning && <span className="text-[11px] font-semibold text-amber-200" role="note">{env.warning}</span>}
    </div>
  );
}

/** Environment-level explanation for a locked Control Room (src/lib/environment.js). */
export function EnvironmentDiagnosticPanel({ diagnostic, accessCode = null }) {
  if (!diagnostic) return null;
  return (
    <section
      aria-labelledby="admin-env-diagnostic-title"
      data-admin-diagnostic={diagnostic.code}
      className="mt-6 rounded-2xl border border-cream/15 bg-cream/[0.04] p-5 text-left"
    >
      <h2 id="admin-env-diagnostic-title" className="text-[15px] font-semibold text-cream">{diagnostic.title}</h2>
      <p className="mt-1 text-[12px] text-cream/55">Where: {diagnostic.where}</p>
      <div className="mt-3 space-y-2 text-[13px] leading-relaxed text-cream/80">
        {diagnostic.lines.map((line) => <p key={line}>{line}</p>)}
      </div>
      {diagnostic.steps.length > 0 && (
        <>
          <h3 className="mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-cream/55">What to do</h3>
          <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[13px] leading-relaxed text-cream/80">
            {diagnostic.steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </>
      )}
      <p className="mt-4 text-[11px] text-cream/40">
        Diagnostic code: {diagnostic.code}{accessCode ? ` · ${accessCode}` : ''}
      </p>
    </section>
  );
}

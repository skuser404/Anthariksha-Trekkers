import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';
import { Button, Field, TextArea } from '../editors/_shared.jsx';

/** Loads data with explicit loading / error states and a reload function. */
export function useAsyncData(loader, deps = []) {
  const [state, setState] = useState({ loading: true, error: null, data: null });
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await loader();
      if (id === seq.current) setState({ loading: false, error: null, data });
    } catch (err) {
      if (id === seq.current) setState({ loading: false, error: err?.message || 'Could not load data.', data: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}

export function LoadBlock({ loading, error, onRetry, children, empty = false, emptyText = 'Nothing to show yet.' }) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-cream/55 py-6" role="status">
        <Loader2 size={15} className="animate-spin" aria-hidden /> Loading…
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-100 flex flex-wrap items-center justify-between gap-3">
        <span className="flex gap-2"><AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden /> {error}</span>
        {onRetry && <Button variant="ghost" onClick={onRetry}><RefreshCw size={13} aria-hidden /> Retry</Button>}
      </div>
    );
  }
  if (empty) return <div className="rounded-2xl border border-cream/10 p-6 text-center text-sm text-cream/55">{emptyText}</div>;
  return children;
}

export function Stat({ label, value, hint, tone = 'default' }) {
  const ring = tone === 'warn' ? 'border-amber-400/30' : tone === 'bad' ? 'border-red-400/30' : 'border-cream/10';
  return (
    <div className={`rounded-2xl border ${ring} bg-cream/[0.03] p-4`}>
      <div className="text-[11px] uppercase tracking-[0.14em] text-cream/50">{label}</div>
      <div className="serif text-3xl mt-1 text-cream">{value ?? '—'}</div>
      {hint && <div className="text-[11px] text-cream/45 mt-1">{hint}</div>}
    </div>
  );
}

export function Section({ title, action, children }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-cream">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * Confirmation dialog with a required reason (audited server-side).
 * destructive: red confirm button. minLength: reason length the server requires.
 */
export function ReasonDialog({ title, description, confirmLabel = 'Confirm', destructive = false, minLength = 5, busy, onCancel, onConfirm, children }) {
  const [reason, setReason] = useState('');
  const valid = reason.trim().length >= minLength && reason.trim().length <= 500;
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onCancel]);
  return (
    <div className="fixed inset-0 z-[215] bg-black/75 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="iam-reason-title">
      <div className="w-full max-w-md rounded-2xl border border-cream/20 bg-base p-6 text-cream shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
        <h2 id="iam-reason-title" className="serif text-2xl">{title}</h2>
        {description && <p className="text-xs text-cream/65 leading-relaxed">{description}</p>}
        {children}
        <Field label={`Reason (${minLength}–500 characters, recorded in the audit log)`}>
          <TextArea rows={3} value={reason} onChange={(v) => setReason(v.slice(0, 500))} autoFocus />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button variant={destructive ? 'danger' : 'primary'} onClick={() => onConfirm(reason.trim())} loading={busy} disabled={!valid || busy}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Runs an action after a server step-up; returns true on success. */
export async function withStepUp(requestStepUp, scope, fn, toast) {
  try {
    await requestStepUp(scope);
  } catch (err) {
    if (!/cancel/i.test(String(err?.message))) toast(err?.message || 'Verification failed.', 'error');
    return false;
  }
  try {
    await fn();
    return true;
  } catch (err) {
    toast(err?.message || 'The server rejected the request.', 'error');
    return false;
  }
}

export function fmtDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return String(iso);
  }
}

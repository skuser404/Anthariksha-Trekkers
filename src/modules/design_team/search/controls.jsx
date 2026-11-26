import { useEffect, useId, useState } from 'react';
import { ChevronDown, AlertCircle } from 'lucide-react';
import { listWithin, listCountries, LEVEL_LABEL } from '../../../lib/geography.js';

/**
 * A labelled field "tile" — the visual unit of the search panel.
 * `wide` spans two columns on large screens.
 */
export function FieldShell({ id, label, error, hint, wide, className = '', children }) {
  return (
    <div className={`${wide ? 'lg:col-span-2' : ''} ${className}`}>
      <div
        className={`relative h-full rounded-field border bg-white px-4 pt-2.5 pb-2 transition-colors duration-fast focus-within:ring-4 ${
          error
            ? 'border-error bg-error-50/40 focus-within:ring-error/15'
            : 'border-line-field hover:border-forest-700 focus-within:border-forest-900 focus-within:ring-sky-500/20'
        }`}
      >
        <label htmlFor={id} className="block text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
          {label}
        </label>
        {children}
        {hint && !error && <p className="text-[12px] text-muted leading-snug mt-0.5 truncate">{hint}</p>}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[12.5px] font-semibold text-error">
          <AlertCircle size={14} className="mt-[1px] shrink-0" aria-hidden /> {error}
        </p>
      )}
    </div>
  );
}

export const valueClass =
  'block w-full bg-transparent text-[16px] sm:text-[17px] font-semibold text-charcoal placeholder:text-muted placeholder:font-medium outline-none truncate';

/** Native select styled as a tile — accessible and mobile-native by default. */
export function SelectField({ label, value, onChange, options, placeholder = 'Any', error, hint, disabled, wide, loading }) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} wide={wide}>
      <div className="relative">
        <select
          id={id}
          value={value || ''}
          disabled={disabled || loading}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${valueClass} appearance-none pr-7 py-0.5 cursor-pointer disabled:cursor-not-allowed disabled:text-muted/60 ${value ? '' : 'text-muted font-medium'}`}
        >
          <option value="">{loading ? 'Loading…' : placeholder}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <ChevronDown size={16} className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
      </div>
    </FieldShell>
  );
}

/**
 * One level of the geographic cascade (Country / State / District / City …).
 * Loads its options from lib/geography.js, scoped to the parent selection.
 */
export function CascadeSelect({ level, parentId, value, onChange, scope, experience, error, label, requireParent = true }) {
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const waiting = requireParent && level !== 'country' && !parentId;

  useEffect(() => {
    let cancelled = false;
    if (waiting) { setOptions([]); setLoading(false); return; }
    setLoading(true);
    const p = level === 'country' ? listCountries({ scope }) : listWithin(parentId, level, { experience });
    p.then((list) => {
      if (cancelled) return;
      setOptions(list.map((x) => ({ value: x.id, label: x.name })));
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [level, parentId, scope, experience, waiting]);

  const name = label || LEVEL_LABEL[level];
  const placeholder = waiting
    ? 'Select the level above'
    : options.length === 0
      ? `No ${name.toLowerCase()} listed`
      : `Any ${name.toLowerCase()}`;

  return (
    <SelectField
      label={name}
      value={value}
      onChange={onChange}
      options={options}
      placeholder={placeholder}
      disabled={waiting || (!loading && options.length === 0)}
      loading={loading}
      error={error}
    />
  );
}

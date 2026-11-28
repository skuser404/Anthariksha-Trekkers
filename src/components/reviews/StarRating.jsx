import { useId, useState } from 'react';
import { Star } from 'lucide-react';

/** Read-only star display. `value` may be fractional (rounded to nearest half visually). */
export function StarDisplay({ value, size = 14, className = '', label }) {
  const v = Math.max(0, Math.min(5, Number(value) || 0));
  const rounded = Math.round(v * 2) / 2;
  return (
    <span
      className={`inline-flex items-center gap-0.5 ${className}`}
      role="img"
      aria-label={label || `${v.toFixed(1)} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((i) => {
        const full = rounded >= i;
        const half = !full && rounded >= i - 0.5;
        return (
          <span key={i} className="relative inline-block" style={{ width: size, height: size }} aria-hidden>
            <Star size={size} className="absolute inset-0 text-charcoal/15" fill="currentColor" strokeWidth={0} />
            {(full || half) && (
              <span className="absolute inset-0 overflow-hidden" style={{ width: full ? size : size / 2 }}>
                <Star size={size} className="text-[#E2A62A]" fill="currentColor" strokeWidth={0} />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

/** Accessible 1–5 star input (radio group, arrow-key friendly). */
export function StarInput({ value, onChange, size = 28, disabled = false, describedBy }) {
  const name = useId();
  const [hover, setHover] = useState(0);
  const shown = hover || Number(value) || 0;
  const labels = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

  return (
    <fieldset className="border-0 p-0 m-0" aria-describedby={describedBy} disabled={disabled}>
      <legend className="sr-only">Your rating</legend>
      <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <label
            key={i}
            className={`cursor-pointer rounded-md p-0.5 outline-none focus-within:ring-2 focus-within:ring-sky-500 ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
            onMouseEnter={() => !disabled && setHover(i)}
          >
            <input
              type="radio"
              name={name}
              value={i}
              checked={Number(value) === i}
              onChange={() => onChange(i)}
              className="sr-only"
              aria-label={`${i} star${i === 1 ? '' : 's'} — ${labels[i - 1]}`}
            />
            <Star
              size={size}
              className={shown >= i ? 'text-[#E2A62A]' : 'text-charcoal/20'}
              fill="currentColor"
              strokeWidth={0}
              aria-hidden
            />
          </label>
        ))}
        <span className="ml-2 text-small font-semibold text-muted-strong min-w-[5.5rem]" aria-live="polite">
          {shown ? labels[shown - 1] : 'Select'}
        </span>
      </div>
    </fieldset>
  );
}

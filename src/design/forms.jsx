/**
 * Form controls for the light design system.
 * Styling lives in src/index.css (.field-input, .field-label, .field-error).
 *
 *   <FormField id="name" label="Full name" required error={err}>
 *     <FormInput id="name" value={v} onChange={...} />
 *   </FormField>
 */
import { forwardRef } from 'react';
import { AlertCircle } from 'lucide-react';

export function FormField({ id, label, required, hint, error, className = '', children }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="field-label">
          {label}
          {required && <span className="text-error" aria-hidden> *</span>}
          {required && <span className="sr-only"> (required)</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="field-error">
          <AlertCircle size={14} className="mt-[1px] shrink-0" aria-hidden /> {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="field-hint">{hint}</p>
      ) : null}
    </div>
  );
}

const describedBy = (id, error, hint) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined);

export const FormInput = forwardRef(function FormInput({ id, error, hint, className = '', ...rest }, ref) {
  return (
    <input
      ref={ref}
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, error, hint)}
      className={`field-input ${className}`}
      {...rest}
    />
  );
});

export const FormSelect = forwardRef(function FormSelect({ id, error, hint, className = '', children, ...rest }, ref) {
  return (
    <select
      ref={ref}
      id={id}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, error, hint)}
      className={`field-input ${className}`}
      {...rest}
    >
      {children}
    </select>
  );
});

export const FormTextarea = forwardRef(function FormTextarea({ id, error, hint, className = '', rows = 3, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      id={id}
      rows={rows}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, error, hint)}
      className={`field-input ${className}`}
      {...rest}
    />
  );
});

/** Grouped block of fields with a heading (e.g. "Trip details", "Your details"). */
export function FieldGroup({ title, description, children, className = '' }) {
  // Spacing/borders go on the wrapper: a <legend> otherwise renders *on* the
  // fieldset's top border.
  return (
    <div className={className}>
      <fieldset className="min-w-0">
        {title && <legend className="float-left w-full text-[15px] font-bold text-forest-900">{title}</legend>}
        {description && <p className="clear-both pt-1 text-small text-muted">{description}</p>}
        <div className="clear-both pt-4">{children}</div>
      </fieldset>
    </div>
  );
}

import { useId, useRef } from 'react';
import { CalendarDays } from 'lucide-react';
import { FieldShell, valueClass } from './controls.jsx';
import { todayISO } from './searchQuery.js';

const weekday = (iso) => {
  if (!iso) return null;
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-IN', { weekday: 'long' });
};

/**
 * Date tile around the native date input (keyboard + screen-reader friendly,
 * native picker on mobile). Clicking anywhere on the tile opens the picker.
 */
export default function DateSelector({ label = 'Date', value, onChange, min, error, optionalHint = 'Flexible dates are fine' }) {
  const id = useId();
  const ref = useRef(null);
  const lowest = min || todayISO();

  const openPicker = () => {
    const el = ref.current;
    if (!el) return;
    try { el.showPicker?.(); } catch { /* not allowed in this context — focus is enough */ }
  };

  return (
    <FieldShell id={id} label={label} error={error} hint={weekday(value) || optionalHint}>
      <div className="flex items-center gap-2 cursor-pointer" onClick={openPicker}>
        <CalendarDays size={16} className="shrink-0 text-mountain-600" aria-hidden />
        <input
          ref={ref}
          id={id}
          type="date"
          min={lowest}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${valueClass} py-0.5 [color-scheme:light] ${value ? '' : 'text-muted font-medium'}`}
        />
      </div>
    </FieldShell>
  );
}

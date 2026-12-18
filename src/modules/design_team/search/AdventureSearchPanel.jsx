import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, Loader2, Info } from 'lucide-react';
import AdventureCategoryTabs from './AdventureCategoryTabs.jsx';
import { FIELD_COMPONENTS } from './fields/index.jsx';
import { getCategory, CATEGORY_KEYS } from './categoryConfig.js';
import { defaultValues, validate, setLevel, applyPlace, toSearchParams } from './searchQuery.js';
import { useCatalog } from '../../../lib/catalog.js';

/**
 * Category-first booking/search panel.
 * - Keeps each category's values separately, so switching tabs and back
 *   doesn't wipe what the user typed.
 * - Validates on submit, then re-validates as the user fixes fields.
 * - Submits to /search?cat=…&… (the results page reads the same params).
 */
export default function AdventureSearchPanel({
  initialCategory = 'trekking',
  initialValues = null,
  onCategoryChange,
  idPrefix = 'adv',
  compact = false
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { experiences, loading: catalogLoading } = useCatalog();
  const [category, setCategory] = useState(CATEGORY_KEYS.includes(initialCategory) ? initialCategory : 'trekking');
  const [byCat, setByCat] = useState(() => {
    const init = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, defaultValues(k)]));
    if (initialValues) init[initialCategory] = { ...init[initialCategory], ...initialValues };
    return init;
  });
  const [errors, setErrors] = useState({});
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [announce, setAnnounce] = useState('');
  const formRef = useRef(null);

  // Re-enable the button once the results route has rendered
  useEffect(() => { setSubmitting(false); }, [location.search]);

  useEffect(() => {
    if (CATEGORY_KEYS.includes(initialCategory)) setCategory(initialCategory);
  }, [initialCategory]);

  const values = byCat[category];
  const meta = getCategory(category);
  const Fields = FIELD_COMPONENTS[category];

  function update(next) {
    setByCat((all) => ({ ...all, [category]: next }));
    if (attempted) setErrors(validate(category, next));
  }

  const api = useMemo(
    () => ({
      set: (k, x) => update({ ...values, [k]: x }),
      setLoc: (k, id) => update(setLevel(category, values, k, id)),
      pick: (id, extra = {}) => {
        const base = applyPlace(category, values, id);
        update({ ...base, ...(category === 'trekking' ? { trek: '' } : {}), ...extra });
      }
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [values, category, attempted]
  );

  function switchCategory(key) {
    setCategory(key);
    setErrors({});
    setAttempted(false);
    setAnnounce(`${getCategory(key).title} search selected`);
    onCategoryChange?.(key);
  }

  function submit(e) {
    e.preventDefault();
    const errs = validate(category, values);
    setAttempted(true);
    setErrors(errs);
    const count = Object.keys(errs).length;
    if (count) {
      setAnnounce(`Please check ${count} field${count > 1 ? 's' : ''}.`);
      requestAnimationFrame(() => {
        formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
      });
      return;
    }
    setSubmitting(true);
    navigate(`/search?${toSearchParams(category, values).toString()}`);
  }

  return (
    <div className={`glass-surface relative rounded-[24px] sm:rounded-panel text-charcoal border border-white/75 shadow-panel ${compact ? '' : 'pb-6 sm:pb-12'}`}>
      <div className="border-b border-line pt-2">
        <AdventureCategoryTabs active={category} onChange={switchCategory} idPrefix={idPrefix} />
      </div>

      <form
        ref={formRef}
        id={`${idPrefix}-panel`}
        role="tabpanel"
        aria-labelledby={`${idPrefix}-tab-${category}`}
        onSubmit={submit}
        noValidate
        className="px-4 sm:px-6 lg:px-8 pt-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 mb-4">
          <p className="text-[14px] text-muted">
            <span className="font-semibold text-forest-900">{meta.title}</span>
            <span aria-hidden> · </span>
            {meta.blurb}
          </p>
          {catalogLoading && (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-muted">
              <Loader2 size={13} className="animate-spin" aria-hidden /> Updating listings…
            </span>
          )}
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={category}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <Fields values={values} errors={errors} experiences={experiences} {...api} />
          </motion.div>
        </AnimatePresence>

        {(category === 'homestays' || category === 'international') && (
          <p className="mt-4 flex items-start gap-2 text-[12.5px] text-muted">
            <Info size={14} className="mt-[2px] shrink-0 text-sky-700" aria-hidden />
            {category === 'homestays'
              ? 'Homestay listings are being onboarded. Searching shows treks that include a homestay night, and lets you send the request to our planners.'
              : 'International trips are planned on request. Searching shows what we can arrange and sends your dates to our planners.'}
          </p>
        )}

        <p className="sr-only" aria-live="polite">{announce}</p>

        <div className={`${compact ? 'mt-5 pb-5 flex justify-end' : 'mt-6 sm:mt-0 sm:absolute sm:left-1/2 sm:-translate-x-1/2 sm:-bottom-7'}`}>
          <button
            type="submit"
            data-search-submit
            disabled={submitting}
            className="group relative w-full sm:w-auto inline-flex items-center justify-center gap-2.5 h-14 px-10 rounded-full bg-forest-900 text-white text-[14.5px] font-extrabold tracking-[0.12em] uppercase shadow-[0_16px_36px_-14px_rgba(20,37,30,0.7)] hover:bg-forest-800 hover:-translate-y-0.5 active:translate-y-0 transition-[background-color,transform] duration-base outline-none focus-visible:ring-4 focus-visible:ring-sky-500/40 disabled:opacity-80"
          >
            {submitting ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Search size={18} strokeWidth={2.6} aria-hidden />}
            {meta.cta}
          </button>
        </div>
      </form>
    </div>
  );
}

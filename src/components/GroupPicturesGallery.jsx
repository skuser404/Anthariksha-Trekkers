import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Users, Loader2, RefreshCw, Lock, Maximize2, ImageOff } from 'lucide-react';
import {
  listVisibleGroupPictures,
  resolveGroupPictureBatchLabel,
  subscribeGroupPicturesInvalidation,
  subscribeGroupPicturesRealtime
} from '../lib/groupPictures.js';
import { platformClient } from '../services/platform/platformClient.js';
import ImageLightbox from './ImageLightbox.jsx';

const PAGE = 24;

function fmtDate(iso) {
  if (!iso) return '';
  try {
    return new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
}

/**
 * Group pictures visible to the current viewer:
 *  - everyone: published + approved + participant consent recorded
 *  - signed-in participants: also approved pictures shared with participants of their trek date
 * Images are served by short-lived signed URLs from a private bucket.
 *
 * Props: trekId (fixed trek) | treks (filter options [{ id, title }]); variant 'section' | 'page'
 */
export default function GroupPicturesGallery({
  trekId = null,
  treks = null,
  trekNames = {},
  variant = 'section',
  title = 'Group pictures',
  featuredOnly = false,
  groupByBatch = null
}) {
  const [filter, setFilter] = useState(trekId || '');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [viewer, setViewer] = useState(null);
  const [brokenIds, setBrokenIds] = useState(() => new Set());
  const refreshedRef = useRef(false);
  const configured = platformClient.isConfigured();
  const activeTrek = trekId || filter || null;

  const load = useCallback(async () => {
    if (!configured) { setLoading(false); return; }
    setLoading(true);
    setError(null);
    try {
      const rows = await listVisibleGroupPictures({ trekId: activeTrek, limit: PAGE, offset: 0 });
      setItems(rows);
      setHasMore(rows.length === PAGE);
    } catch (e) {
      setError(e?.message || 'Could not load group pictures.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [configured, activeTrek]);

  useEffect(() => {
    refreshedRef.current = false;
    load();
    const unsubRt = subscribeGroupPicturesRealtime(`gp-gallery-${activeTrek || 'all'}`, load);
    const unsubLocal = subscribeGroupPicturesInvalidation(load);
    return () => {
      unsubRt?.();
      unsubLocal?.();
    };
  }, [load]);

  async function more() {
    setLoadingMore(true);
    try {
      const rows = await listVisibleGroupPictures({ trekId: activeTrek, limit: PAGE, offset: items.length });
      setItems((prev) => [...prev, ...rows.filter((r) => !prev.some((p) => p.id === r.id))]);
      setHasMore(rows.length === PAGE);
    } catch (e) {
      setError(e?.message || 'Could not load more pictures.');
    } finally {
      setLoadingMore(false);
    }
  }

  // Signed URLs expire after an hour: refresh the list once when an image fails.
  const onImageError = useCallback((id) => {
    setBrokenIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    if (refreshedRef.current) return;
    refreshedRef.current = true;
    load();
  }, [load]);

  const visibleItems = useMemo(() => {
    if (!featuredOnly) return items;
    const featured = items.filter((p) => Boolean(p.is_featured));
    return featured.length ? featured : items;
  }, [items, featuredOnly]);

  const useGroupedLayout = groupByBatch ?? variant === 'page';

  const groupedBatches = useMemo(() => {
    if (!useGroupedLayout) return [];
    const buckets = new Map();
    visibleItems.forEach((p, flatIdx) => {
      const tName = trekNames[p.trek_id] || p.trek_name || p.trek_id || 'Trek Batch';
      const batchRef = resolveGroupPictureBatchLabel(p);
      const dateStr = fmtDate(p.trek_date);
      const groupKey = `${p.trek_id}|${batchRef || dateStr || 'general'}`;
      if (!buckets.has(groupKey)) {
        buckets.set(groupKey, {
          key: groupKey,
          heading: batchRef ? `${tName} — Batch ${batchRef}` : tName,
          dateLabel: dateStr,
          items: [],
        });
      }
      buckets.get(groupKey).items.push({ ...p, _flatIndex: flatIdx });
    });
    return Array.from(buckets.values());
  }, [useGroupedLayout, visibleItems, trekNames]);

  const viewerItems = useMemo(
    () => visibleItems.map((p) => ({
      src: p.signedUrl,
      alt: p.caption || `Group picture${trekNames[p.trek_id] ? ` — ${trekNames[p.trek_id]}` : ''}`,
      caption: p.caption || trekNames[p.trek_id] || 'Group picture',
      description: p.description,
      meta: [trekNames[p.trek_id], p.batch_code ? `Batch ${p.batch_code}` : null, fmtDate(p.trek_date)].filter(Boolean).join(' · ')
    })),
    [visibleItems, trekNames]
  );

  if (!configured) return null;
  // On trek detail pages, stay out of the way when there is nothing to show.
  if (variant === 'section' && !loading && !error && visibleItems.length === 0) return null;

  return (
    <section
      className={variant === 'section' ? 'mt-12 pt-10 border-t border-line' : ''}
      aria-labelledby={`gp-${trekId || 'all'}`}
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow text-muted flex items-center gap-2"><Users size={14} aria-hidden /> From our trek groups</span>
          <h3 id={`gp-${trekId || 'all'}`} className="serif text-2xl mt-1 text-forest-900">{title}</h3>
          <p className="mt-1 text-xs text-muted max-w-xl">
            Shared only after every pictured participant agreed. Ask us anytime to remove a photo of you.
          </p>
        </div>
        {!trekId && Array.isArray(treks) && treks.length > 0 && (
          <label className="text-sm">
            <span className="sr-only">Filter group pictures by trek</span>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="h-11 rounded-field border border-line-field bg-white px-3 text-sm text-charcoal outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-500/15"
            >
              <option value="">All treks</option>
              {treks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </label>
        )}
      </div>

      {loading ? (
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3" role="status" aria-label="Loading group pictures">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="aspect-[4/3] rounded-card bg-forest-900/10 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div role="alert" className="mt-6 rounded-card border border-error/30 bg-error-50 p-4 text-sm text-charcoal flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={load} className="btn btn-secondary btn-sm"><RefreshCw size={14} aria-hidden /> Retry</button>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="mt-6 rounded-card border border-dashed border-line-field/70 bg-white p-8 text-center text-sm text-muted">
          No group pictures {activeTrek ? 'for this trek ' : ''}have been published yet.
        </div>
      ) : (
        <>
          {useGroupedLayout ? (
            <div className="mt-6 space-y-8">
              {groupedBatches.map((grp) => (
                <div key={grp.key} className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
                    <h4 className="serif text-xl font-medium text-forest-900">{grp.heading}</h4>
                    {grp.dateLabel && (
                      <span className="text-[12px] font-semibold text-mountain-700">{grp.dateLabel}</span>
                    )}
                  </div>
                  <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {grp.items.map((p) => {
                      const batchBadge = resolveGroupPictureBatchLabel(p);
                      return (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => setViewer(p._flatIndex)}
                          className="group relative block w-full overflow-hidden rounded-card bg-[#132920] aspect-[4/3] outline-none focus-visible:ring-4 focus-visible:ring-sky-500/40"
                          aria-label={`Open ${p.caption || 'group picture'} full screen`}
                        >
                          {p.signedUrl && !brokenIds.has(p.id) ? (
                            <img
                              src={p.signedUrl}
                              alt={p.caption || 'Trek group picture'}
                              loading="lazy"
                              decoding="async"
                              width={p.width}
                              height={p.height}
                              onError={() => onImageError(p.id)}
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                            />
                          ) : (
                            <span className="absolute inset-0 grid place-items-center text-white/60">
                              <span className="flex flex-col items-center gap-1 text-xs">
                                <ImageOff size={18} aria-hidden />
                                <span>Image unavailable</span>
                              </span>
                            </span>
                          )}
                          {batchBadge && (
                            <span
                              data-testid="group-photo-batch-badge"
                              className="absolute top-2.5 left-2.5 inline-flex items-center rounded-full bg-[#0E241C] px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#F0C75E] ring-1 ring-[#F0C75E]/40 shadow-md"
                            >
                              Batch {batchBadge}
                            </span>
                          )}
                          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3 pt-8 text-left">
                            <span className="block text-[13px] font-semibold text-white truncate">{p.caption || trekNames[p.trek_id] || 'Group picture'}</span>
                            <span className="block text-[11px] text-white/85 truncate">
                              {[trekNames[p.trek_id] || p.trek_name || p.trek_id, fmtDate(p.trek_date)].filter(Boolean).join(' · ')}
                            </span>
                          </span>
                          {!p.is_public && (
                            <span className={`absolute ${batchBadge ? 'top-9' : 'top-2'} left-2.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10.5px] font-semibold text-white`}>
                              <Lock size={10} aria-hidden /> Participants only
                            </span>
                          )}
                          <span className="absolute top-2 right-2 h-7 w-7 grid place-items-center rounded-full bg-black/50 text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity" aria-hidden>
                            <Maximize2 size={13} />
                          </span>
                        </button>
                      </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <ul className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {visibleItems.map((p, i) => {
                const batchBadge = resolveGroupPictureBatchLabel(p);
                return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setViewer(i)}
                    className="group relative block w-full overflow-hidden rounded-card bg-[#132920] aspect-[4/3] outline-none focus-visible:ring-4 focus-visible:ring-sky-500/40"
                    aria-label={`Open ${p.caption || 'group picture'} full screen`}
                  >
                    {p.signedUrl && !brokenIds.has(p.id) ? (
                      <img
                        src={p.signedUrl}
                        alt={p.caption || 'Trek group picture'}
                        loading="lazy"
                        decoding="async"
                        width={p.width}
                        height={p.height}
                        onError={() => onImageError(p.id)}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    ) : (
                      <span className="absolute inset-0 grid place-items-center text-white/60">
                        <span className="flex flex-col items-center gap-1 text-xs">
                          <ImageOff size={18} aria-hidden />
                          <span>Image unavailable</span>
                        </span>
                      </span>
                    )}
                    {batchBadge && (
                      <span
                        data-testid="group-photo-batch-badge"
                        className="absolute top-2.5 left-2.5 inline-flex items-center rounded-full bg-[#0E241C] px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#F0C75E] ring-1 ring-[#F0C75E]/40 shadow-md"
                      >
                        Batch {batchBadge}
                      </span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3 pt-8 text-left">
                      <span className="block text-[13px] font-semibold text-white truncate">{p.caption || trekNames[p.trek_id] || 'Group picture'}</span>
                      {(trekNames[p.trek_id] || p.trek_date) && (
                        <span className="block text-[11px] text-white/85 truncate">
                          {[trekNames[p.trek_id] || p.trek_name || p.trek_id, fmtDate(p.trek_date)].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>
                    {!p.is_public && (
                      <span className={`absolute ${batchBadge ? 'top-9' : 'top-2'} left-2.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10.5px] font-semibold text-white`}>
                        <Lock size={10} aria-hidden /> Participants only
                      </span>
                    )}
                    <span className="absolute top-2 right-2 h-7 w-7 grid place-items-center rounded-full bg-black/50 text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity" aria-hidden>
                      <Maximize2 size={13} />
                    </span>
                  </button>
                </li>
                );
              })}
            </ul>
          )}
          {hasMore && (
            <div className="mt-5 text-center">
              <button type="button" onClick={more} disabled={loadingMore} className="btn btn-secondary btn-sm">
                {loadingMore && <Loader2 size={14} className="animate-spin" aria-hidden />} Load more pictures
              </button>
            </div>
          )}
        </>
      )}

      {viewer != null && viewerItems[viewer] && (
        <ImageLightbox
          items={viewerItems}
          index={viewer}
          onIndex={setViewer}
          onClose={() => setViewer(null)}
          labelId={`gp-viewer-${trekId || 'all'}`}
        />
      )}
    </section>
  );
}

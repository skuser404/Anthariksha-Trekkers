import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ImageOff, Maximize2, Users } from 'lucide-react';
import {
  listVisibleGroupPictures,
  resolveGroupPictureBatchLabel,
  subscribeGroupPicturesInvalidation,
  subscribeGroupPicturesRealtime
} from '../lib/groupPictures.js';
import { useCatalog } from '../lib/catalog.js';
import { platformClient } from '../services/platform/platformClient.js';
import ImageLightbox from './ImageLightbox.jsx';

const HOMEPAGE_LIMIT = 6;

function fmtDate(iso) {
  if (!iso) return '';
  try {
    return new Date(`${String(iso).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return '';
  }
}

function sortNewestFirst(rows) {
  return [...rows].sort((a, b) => {
    const ta = new Date(a?.trek_date || a?.created_at || 0).getTime() || 0;
    const tb = new Date(b?.trek_date || b?.created_at || 0).getTime() || 0;
    return tb - ta;
  });
}

/**
 * Homepage "Recent Group Photos" section (separate from Testimonials).
 * Displays only recently published, approved, consented group photos sorted newest first.
 * Shows prominent batch number overlay badges and links via "View More" to /about#group-photos.
 * Never invents photos or batch numbers — hides cleanly when offline or empty.
 */
export default function RecentGroupPhotos() {
  const { experiences } = useCatalog();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewer, setViewer] = useState(null);
  const [brokenIds, setBrokenIds] = useState(() => new Set());
  const refreshedRef = useRef(false);
  const configured = platformClient.isConfigured();

  const trekNames = useMemo(
    () => Object.fromEntries((experiences || []).map((e) => [e.id, e.title])),
    [experiences]
  );

  const load = useCallback(async () => {
    if (!configured) {
      setLoading(false);
      setItems([]);
      return;
    }
    try {
      const rows = await listVisibleGroupPictures({ limit: HOMEPAGE_LIMIT * 2, offset: 0 });
      const publishedOnly = (Array.isArray(rows) ? rows : []).filter((r) => r && r.is_public !== false);
      setItems(sortNewestFirst(publishedOnly).slice(0, HOMEPAGE_LIMIT));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [configured]);

  useEffect(() => {
    refreshedRef.current = false;
    load();
    const unsubRt = subscribeGroupPicturesRealtime('home-recent-group-photos', load);
    const unsubLocal = subscribeGroupPicturesInvalidation(load);
    return () => {
      unsubRt?.();
      unsubLocal?.();
    };
  }, [load]);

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

  const viewerItems = useMemo(
    () => items.map((p) => {
      const batchLabel = resolveGroupPictureBatchLabel(p);
      const tName = trekNames[p.trek_id] || p.trek_name || p.trek_id || 'Trek Batch';
      return {
        src: p.signedUrl,
        alt: p.caption || `${tName}${batchLabel ? ` — Batch ${batchLabel}` : ''} group photo`,
        caption: p.caption || tName,
        description: p.description,
        meta: [tName, batchLabel ? `Batch ${batchLabel}` : null, fmtDate(p.trek_date || p.created_at)].filter(Boolean).join(' · ')
      };
    }),
    [items, trekNames]
  );

  if (!configured || loading || items.length === 0) return null;

  return (
    <section
      aria-labelledby="recent-group-photos-title"
      data-testid="recent-group-photos-section"
      className="bg-white border-t border-line py-section-sm lg:py-section"
    >
      <div className="max-w-[1400px] mx-auto px-6 lg:px-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <span className="eyebrow-brand inline-flex items-center gap-2">
              <Users size={14} aria-hidden /> Recent Batches
            </span>
            <h2 id="recent-group-photos-title" className="serif mt-3 text-4xl md:text-5xl font-medium tracking-tight text-forest-900">
              Recent Group Photos
            </h2>
            <p className="mt-2 text-sm text-muted max-w-xl">
              Moments from our latest completed trek batches — published only with participant consent.
            </p>
          </div>
          <Link
            to="/about#group-photos"
            data-testid="group-photos-view-more"
            className="btn btn-secondary btn-sm inline-flex items-center gap-2 self-start sm:self-auto"
          >
            View More <ArrowRight size={15} aria-hidden />
          </Link>
        </div>

        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {items.map((p, idx) => {
            const batchLabel = resolveGroupPictureBatchLabel(p);
            const tName = trekNames[p.trek_id] || p.trek_name || p.trek_id || 'Trek Batch';
            const dateLabel = fmtDate(p.trek_date || p.created_at);
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setViewer(idx)}
                  aria-label={`Open ${tName}${batchLabel ? ` Batch ${batchLabel}` : ''} group photo`}
                  className="group relative block w-full overflow-hidden rounded-card bg-[#132920] aspect-[4/3] shadow-card hover:shadow-lift transition-all duration-300 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/40"
                >
                  {p.signedUrl && !brokenIds.has(p.id) ? (
                    <img
                      src={p.signedUrl}
                      alt={p.caption || `${tName}${batchLabel ? ` Batch ${batchLabel}` : ''} group photo`}
                      loading="lazy"
                      decoding="async"
                      width={p.width}
                      height={p.height}
                      onError={() => onImageError(p.id)}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                  ) : (
                    <span className="absolute inset-0 grid place-items-center text-white/60">
                      <span className="flex flex-col items-center gap-1.5 text-xs">
                        <ImageOff size={20} aria-hidden />
                        <span>Image unavailable</span>
                      </span>
                    </span>
                  )}

                  {/* High-contrast batch number badge (explicit hex so Tailwind opacity always compiles) */}
                  {batchLabel && (
                    <span
                      data-testid="group-photo-batch-badge"
                      className="absolute top-3 left-3 inline-flex items-center rounded-full bg-[#0E241C] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#F0C75E] ring-1 ring-[#F0C75E]/40 shadow-lg"
                    >
                      Batch {batchLabel}
                    </span>
                  )}

                  <span className="absolute top-3 right-3 h-8 w-8 grid place-items-center rounded-full bg-black/50 text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity" aria-hidden>
                    <Maximize2 size={14} />
                  </span>

                  {/* Dark gradient scrim for legible trek name & date */}
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 pt-10 text-left">
                    <span className="block text-[15px] font-semibold text-white truncate">{tName}</span>
                    {(p.caption || dateLabel) && (
                      <span className="mt-0.5 block text-[12px] text-white/85 truncate">
                        {[p.caption, dateLabel].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {viewer != null && viewerItems[viewer] && (
        <ImageLightbox
          items={viewerItems}
          index={viewer}
          onIndex={setViewer}
          onClose={() => setViewer(null)}
          labelId="home-group-photos-lightbox"
        />
      )}
    </section>
  );
}

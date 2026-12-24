import { useEffect, useState } from 'react';
import { Camera, ExternalLink, ImageOff } from 'lucide-react';
import { formatAttributionLine } from '../../../lib/stateTourism.js';
import { HERO_SIZES, wikimediaSrcSet } from '../../../lib/media.js';

/**
 * Copyright-safe state tourism destination photograph renderer.
 * Displays creator + licence metadata visibly whenever verified image data
 * is present, and falls back cleanly to an honest editorial placeholder when
 * no copyright-cleared photo exists or remote loading fails.
 */
export default function TamilNaduImage({
  image,
  alt,
  aspect = 'aspect-[16/10]',
  showAttribution = true,
  linkSource = true,
  eager = false,
  className = '',
  onClick
}) {
  const [failed, setFailed] = useState(false);
  const src = image?.image_url || '';
  useEffect(() => {
    setFailed(false);
  }, [src]);
  const hasValidImage = Boolean(src && !failed);
  const resolvedAlt = image?.alt_text || alt || 'Verified Indian tourism destination';

  if (!hasValidImage) {
    return (
      <div
        className={`relative ${aspect} w-full overflow-hidden bg-surface-green/80 border border-line/70 flex flex-col items-center justify-center px-5 text-center ${className}`}
      >
        <div className="h-11 w-11 rounded-full bg-white border border-line grid place-items-center text-mountain-600 shadow-sm">
          <ImageOff size={18} aria-hidden />
        </div>
        <p className="mt-2.5 text-[12px] font-semibold text-forest-900">
          Verified landmark photo pending
        </p>
        <p className="mt-0.5 text-[11px] text-muted max-w-[230px]">
          Only copyright-cleared images with verified creator attribution are displayed here.
        </p>
      </div>
    );
  }

  return (
    <div className={`relative ${aspect} w-full overflow-hidden bg-surface-stone group ${className}`}>
      <img
        src={src}
        srcSet={wikimediaSrcSet(src)}
        sizes={wikimediaSrcSet(src) ? (eager ? HERO_SIZES : '(max-width: 640px) 260px, (max-width: 1024px) 50vw, 33vw') : undefined}
        alt={resolvedAlt}
        loading={eager ? 'eager' : 'lazy'}
        fetchpriority={eager ? 'high' : undefined}
        decoding="async"
        onError={() => setFailed(true)}
        onClick={onClick}
        className={`h-full w-full object-cover transition-transform duration-500 ${onClick ? 'cursor-pointer group-hover:scale-[1.03]' : ''}`}
      />
      {showAttribution && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-3 pt-7 pb-2 text-[10.5px] leading-snug text-white/95">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 truncate" title={formatAttributionLine(image)}>
              <Camera size={11} className="shrink-0 text-sand-100" aria-hidden />
              <span className="truncate">{image.photographer} · {image.licence_name}</span>
            </span>
            {image.source_page_url && linkSource && (
              <a
                href={image.source_page_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                aria-label={`View image licence source on ${image.source_provider || 'Wikimedia Commons'}`}
                className="inline-flex items-center gap-0.5 shrink-0 underline underline-offset-2 text-sand-100 hover:text-white"
              >
                Source <ExternalLink size={10} aria-hidden />
              </a>
            )}
            {image.source_page_url && !linkSource && (
              <span className="inline-flex items-center gap-0.5 shrink-0 text-sand-100/90">
                {image.source_provider || 'Wikimedia Commons'}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

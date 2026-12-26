import { useEffect, useState } from 'react';
import { capPhoneSizes } from '../../../lib/media.js';

/**
 * Local responsive photograph for the destination explorer (WebP, lazy).
 * Never leaves a broken <img>: on error it swaps to drawn contour artwork.
 * `photo` comes from destinationPhoto() in data/destinationPhotos.js.
 */
export default function ExplorerPhoto({ photo, sizes = '(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 320px', className = '', eager = false }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [photo?.src]);

  if (!photo || failed) {
    return (
      <div className={`bg-forest-900 ${className}`} role="img" aria-label={photo?.alt || 'Photograph unavailable'}>
        <svg className="h-full w-full text-mountain-500/45" viewBox="0 0 320 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect width="320" height="240" fill="#14251E" />
          {Array.from({ length: 8 }).map((_, i) => (
            <path
              key={i}
              d={`M-20 ${40 + i * 24} C 60 ${15 + i * 22}, 130 ${85 + i * 18}, 200 ${45 + i * 20} S 290 ${70 + i * 18}, 340 ${30 + i * 22}`}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.1"
            />
          ))}
        </svg>
      </div>
    );
  }

  return (
    <img
      src={photo.src}
      srcSet={photo.srcSet}
      sizes={photo.srcSet ? capPhoneSizes(sizes) : undefined}
      alt={photo.alt}
      width={photo.width}
      height={photo.height}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      fetchpriority={eager ? 'high' : undefined}
      onError={() => setFailed(true)}
      className={className}
      data-photo-key={photo.key}
    />
  );
}

/**
 * Attribution line (TASL: title/subject, author, source, licence). Brand
 * photographs owned by Anthariksha Trekkers carry no licence link.
 */
export function PhotoCredit({ photo, tone = 'light', className = '' }) {
  if (!photo?.credit) return null;
  const { creator, licence, licenceUrl, source, owned } = photo.credit;
  const text = tone === 'overlay' ? 'text-white/85' : 'text-muted';
  const link = tone === 'overlay'
    ? 'underline decoration-white/40 underline-offset-2 hover:text-white hover:decoration-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 rounded-sm'
    : 'underline decoration-line-field underline-offset-2 hover:text-forest-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-sm';
  if (owned) {
    return <p className={`text-[11px] leading-snug ${text} ${className}`}>Photo: {creator}</p>;
  }
  return (
    <p className={`text-[11px] leading-snug ${text} ${className}`} data-photo-credit>
      Photo:{' '}
      {source ? (
        <a href={source} target="_blank" rel="noopener noreferrer" className={link}>{creator}</a>
      ) : creator}
      {licence && (
        <>
          {' · '}
          {licenceUrl ? (
            <a href={licenceUrl} target="_blank" rel="noopener noreferrer license" className={link}>{licence}</a>
          ) : licence}
        </>
      )}
      {source && /wikimedia\.org/.test(source) ? ' · Wikimedia Commons' : ''}
    </p>
  );
}

import { useEffect, useState, memo } from 'react';
import { ImageOff } from 'lucide-react';
import { toDriveImageURL, isDriveURL } from '../lib/drive.js';
import { localVariants, optimizedSrc } from '../lib/media.js';

const FALLBACK_SRC = '/images/ridge-peak.jpg';
const SIZES_DEFAULT = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw';

function buildSrcSet(src) {
  if (!src || !isDriveURL(src)) return undefined;
  return [400, 800, 1200, 1800, 2400].map((w) => `${toDriveImageURL(src, w)} ${w}w`).join(', ');
}

/**
 * Image component with a three-stage fallback:
 *   1. the requested image (Drive, local responsive WebP, or a safe https URL)
 *   2. the brand fallback photo (web-sized WebP)
 *   3. a neutral placeholder block — never an invisible/broken <img>
 * Failure state resets whenever `src` changes, so one bad image does not
 * poison later ones. Unsafe URL schemes resolve to the fallback.
 */
function DriveImage({
  src,
  alt = '',
  fallback = FALLBACK_SRC,
  width = 1800,
  sizes = SIZES_DEFAULT,
  className = '',
  style,
  loading = 'lazy',
  fetchpriority,
  ...rest
}) {
  const [stage, setStage] = useState('primary'); // primary | fallback | placeholder
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setStage('primary');
    setLoaded(false);
  }, [src]);

  const local = stage === 'primary' ? localVariants(src) : null;
  const primaryUrl = local ? local.src : src ? toDriveImageURL(src, width) : '';
  const effectivePrimary = stage === 'primary' && !primaryUrl ? null : primaryUrl;

  // An unsafe or empty source skips straight to the fallback photo.
  useEffect(() => {
    if (stage === 'primary' && !effectivePrimary) setStage('fallback');
  }, [stage, effectivePrimary]);

  if (stage === 'placeholder') {
    return (
      <div
        role="img"
        aria-label={alt || 'Image unavailable'}
        className={`grid place-items-center bg-forest-900/10 text-forest-900/40 ${className}`}
        style={style}
      >
        <ImageOff size={22} aria-hidden />
      </div>
    );
  }

  const isFallback = stage === 'fallback';
  const effective = isFallback ? optimizedSrc(fallback, 800) : effectivePrimary;

  return (
    <img
      src={effective || undefined}
      srcSet={isFallback ? undefined : local ? local.srcSet : buildSrcSet(src)}
      sizes={!isFallback && (local || isDriveURL(src)) ? sizes : undefined}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchpriority={fetchpriority}
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(true)}
      onError={() => {
        setLoaded(false);
        setStage((s) => (s === 'primary' ? 'fallback' : 'placeholder'));
      }}
      className={`transition-opacity duration-700 ${loaded ? 'opacity-100' : 'opacity-0'} ${className}`}
      style={style}
      {...rest}
    />
  );
}

export default memo(DriveImage);

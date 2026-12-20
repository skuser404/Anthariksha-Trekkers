import { useEffect, useLayoutEffect, useRef, useState, memo } from 'react';
import { ImageOff } from 'lucide-react';
import { toDriveImageURL, extractDriveId, isDriveURL } from '../lib/drive.js';
import { capPhoneSizes, localVariants, optimizedSrc } from '../lib/media.js';

const FALLBACK_SRC = '/images/web/ridge-peak-1600.webp';
const SIZES_DEFAULT = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw';

function encodeLocalSafe(url) {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('/') && /\s/.test(url)) return encodeURI(url);
  return url;
}

function buildSrcSet(src) {
  if (!src || !isDriveURL(src)) return undefined;
  return [400, 800, 1200, 1800, 2400].map((w) => `${toDriveImageURL(src, w)} ${w}w`).join(', ');
}

/**
 * Image component with multi-stage fallback:
 *   1. Requested image (local responsive WebP, Drive thumbnail, or safe https URL)
 *   2. Alternate Google Drive direct endpoint (`uc?export=view`) if Drive thumbnail fails
 *   3. Brand fallback photo (local WebP)
 *   4. Neutral placeholder block — never an invisible/broken <img>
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
  const [stage, setStage] = useState('primary'); // primary | drive-alt | fallback | placeholder
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef(null);

  useEffect(() => {
    setStage('primary');
    setLoaded(false);
  }, [src]);

  const local = stage === 'primary' ? localVariants(src) : null;
  const driveId = extractDriveId(src);
  const primaryUrl = local
    ? local.src
    : src
      ? encodeLocalSafe(toDriveImageURL(src, width))
      : '';
  const effectivePrimary = stage === 'primary' && !primaryUrl ? null : primaryUrl;

  useEffect(() => {
    if (stage === 'primary' && !effectivePrimary) setStage('fallback');
  }, [stage, effectivePrimary]);

  useLayoutEffect(() => {
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    }
  }, [src, stage]);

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
  const isDriveAlt = stage === 'drive-alt' && driveId;
  const effective = isFallback
    ? optimizedSrc(fallback, 800)
    : isDriveAlt
      ? `https://drive.google.com/uc?export=view&id=${driveId}`
      : effectivePrimary;

  return (
    <img
      ref={imgRef}
      src={effective || undefined}
      srcSet={isFallback || isDriveAlt ? undefined : local ? local.srcSet : buildSrcSet(src)}
      sizes={!isFallback && !isDriveAlt && (local || isDriveURL(src)) ? capPhoneSizes(sizes) : undefined}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchpriority={fetchpriority}
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(true)}
      onError={() => {
        setLoaded(false);
        setStage((s) => {
          if (s === 'primary') return driveId ? 'drive-alt' : 'fallback';
          if (s === 'drive-alt') return 'fallback';
          return 'placeholder';
        });
      }}
      className={`transition-opacity duration-500 ${loaded ? 'opacity-100' : 'opacity-0'} ${className}`}
      style={style}
      {...rest}
    />
  );
}

export default memo(DriveImage);

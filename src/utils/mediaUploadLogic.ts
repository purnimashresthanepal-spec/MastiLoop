export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/pjpeg',
  'image/jfif',
  'image/png',
  'image/x-png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'image/x-ms-bmp',
  'image/tiff',
  'image/tif',
  'image/x-tiff',
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/jxl',
  'image/jp2',
] as const;

export const SAFE_IMAGE_EXT_REGEX =
  /\.(jpe?g|jfif|pjp|pjpeg|png|webp|gif|avif|bmp|dib|tiff?|heic|heif|ico|jxl|jp2)$/i;

export const VIDEO_EXT_REGEX =
  /\.(mp4|mov|qt|m4v|webm|3gp|3gpp|3g2|ogg|ogv|mkv|avi|flv|wmv|mpg|mpeg|m2v|ts|m2ts|mts|asf|vob)$/i;

export function isVideoFileCandidate(file: { type?: string; name?: string }): boolean {
  const mime = (file.type || '').split(';')[0].trim().toLowerCase();
  if (mime.startsWith('video/')) return true;
  return VIDEO_EXT_REGEX.test(file.name || '');
}

export const MEDIA_LIMITS = {
  MAX_SOURCE_BYTES: 15 * 1024 * 1024, // 15 MB raw gallery image input limit
  MAX_UPLOAD_BYTES: 5 * 1024 * 1024, // 5 MB Firebase Storage rule ceiling
  AVATAR_SIZE: 512,
  COVER_WIDTH: 1440,
  COVER_HEIGHT: 480,
  POST_MAX_DIM: 1280,
  STATUS_MAX_DIM: 1080,
  TARGET_JPEG_BYTES: 900 * 1024,
} as const;

export type CropPreset = 'avatar' | 'cover';

export interface CropParams {
  naturalWidth: number;
  naturalHeight: number;
  aspectWidth: number;
  aspectHeight: number;
  zoom: number;
  offsetXPercent: number; // -50 to +50 relative pan
  offsetYPercent: number; // -50 to +50 relative pan
}

export interface CropSourceRect {
  sx: number;
  sy: number;
  sWidth: number;
  sHeight: number;
}

export function validateImageFileCandidate(file: {
  type?: string;
  size: number;
  name?: string;
}): { valid: boolean; error?: string } {
  const mime = (file.type || '').split(';')[0].trim().toLowerCase();
  const name = file.name || '';
  const hasAllowedExt = SAFE_IMAGE_EXT_REGEX.test(name);
  const isSvg = mime === 'image/svg+xml' || /\.svgz?$/i.test(name);

  if (isSvg) {
    return {
      valid: false,
      error: 'SVG files are not allowed for safety. Please pick a photo (JPG, PNG, WebP, GIF, HEIC, AVIF, BMP, or TIFF).',
    };
  }

  const mimeAllowed = (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime);
  const isGenericImageMime = mime.startsWith('image/');
  const isUnknownMimeWithImageExt =
    (mime === '' || mime === 'application/octet-stream') && hasAllowedExt;

  if (!mimeAllowed && !isGenericImageMime && !isUnknownMimeWithImageExt) {
    return {
      valid: false,
      error: 'Please choose a valid photo (JPG, PNG, WebP, GIF, HEIC, AVIF, BMP, or TIFF).',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      error: 'The selected image appears empty or unreadable.',
    };
  }
  if (file.size > MEDIA_LIMITS.MAX_SOURCE_BYTES) {
    return {
      valid: false,
      error: 'Image is too large (max 15 MB). Please choose a smaller photo.',
    };
  }
  return { valid: true };
}

export type DetectedClientImageType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/gif'
  | 'image/bmp'
  | 'image/tiff'
  | 'image/avif'
  | 'image/x-icon'
  | 'heic';

/**
 * Sniffs the real image container format from the first 16 bytes so we can
 * normalize mismatched Android gallery MIME types and route HEIC/TIFF/AVIF safely.
 */
export function detectClientImageContainerFromBytes(
  bytes: Uint8Array,
): DetectedClientImageType | null {
  if (bytes.length < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  const ascii = (start: number, end: number) =>
    Array.from(bytes.slice(start, end))
      .map((b) => String.fromCharCode(b))
      .join('');
  // GIF: GIF87a / GIF89a
  if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') {
    return 'image/gif';
  }
  // BMP: BM
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'image/bmp';
  }
  // TIFF: II*\0 (little-endian) or MM\0* (big-endian)
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a)
  ) {
    return 'image/tiff';
  }
  // ICO: 00 00 01 00
  if (bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00) {
    return 'image/x-icon';
  }
  // WebP: RIFF....WEBP
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    return 'image/webp';
  }
  // ISO BMFF (AVIF / HEIC / HEIF): ....ftyp<brand>
  if (ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12).toLowerCase();
    if (brand === 'avif' || brand === 'avis') {
      return 'image/avif';
    }
    if (
      brand === 'heic' ||
      brand === 'heix' ||
      brand === 'hevc' ||
      brand === 'hevx' ||
      brand === 'heim' ||
      brand === 'heis' ||
      brand === 'hevm' ||
      brand === 'hevs' ||
      brand === 'mif1' ||
      brand === 'msf1'
    ) {
      return 'heic';
    }
  }
  return null;
}

export function clampCoverPositionY(value: number | undefined | null): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function computeCropSourceRect(params: CropParams): CropSourceRect {
  const { naturalWidth, naturalHeight, aspectWidth, aspectHeight, zoom, offsetXPercent, offsetYPercent } =
    params;

  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const targetRatio = Math.max(0.1, aspectWidth) / Math.max(0.1, aspectHeight);
  const naturalRatio = safeW / safeH;
  const safeZoom = Math.max(1, Math.min(4, Number.isFinite(zoom) ? zoom : 1));

  let baseCropW: number;
  let baseCropH: number;

  if (naturalRatio > targetRatio) {
    // Source image is wider than target aspect: height-limited base crop
    baseCropH = safeH;
    baseCropW = safeH * targetRatio;
  } else {
    // Source image is taller than target aspect: width-limited base crop
    baseCropW = safeW;
    baseCropH = safeW / targetRatio;
  }

  const sWidth = Math.max(1, Math.min(safeW, baseCropW / safeZoom));
  const sHeight = Math.max(1, Math.min(safeH, baseCropH / safeZoom));

  const maxPanX = Math.max(0, (safeW - sWidth) / 2);
  const maxPanY = Math.max(0, (safeH - sHeight) / 2);

  const clampedPanX = Math.max(-50, Math.min(50, offsetXPercent)) / 50;
  const clampedPanY = Math.max(-50, Math.min(50, offsetYPercent)) / 50;

  const centerX = safeW / 2 - clampedPanX * maxPanX;
  const centerY = safeH / 2 - clampedPanY * maxPanY;

  const sx = Math.max(0, Math.min(safeW - sWidth, centerX - sWidth / 2));
  const sy = Math.max(0, Math.min(safeH - sHeight, centerY - sHeight / 2));

  return {
    sx: Math.round(sx),
    sy: Math.round(sy),
    sWidth: Math.round(sWidth),
    sHeight: Math.round(sHeight),
  };
}

export function computeResizedDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxDimension: number,
): { width: number; height: number } {
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const maxSide = Math.max(safeW, safeH);
  if (maxSide <= maxDimension) {
    return { width: Math.round(safeW), height: Math.round(safeH) };
  }
  const scale = maxDimension / maxSide;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

export function formatStorageUploadError(error: unknown, projectId = 'your-firebase-project'): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const serverResponse =
    typeof error === 'object' &&
    error !== null &&
    'customData' in error &&
    typeof (error as { customData?: { serverResponse?: unknown } }).customData?.serverResponse ===
      'string'
      ? String((error as { customData?: { serverResponse?: string } }).customData?.serverResponse)
      : '';
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');
  const combined = `${code} ${serverResponse} ${rawMessage}`.toLowerCase();

  if (
    code === 'storage/bucket-not-found' ||
    combined.includes('no default bucket') ||
    combined.includes('bucket does not exist') ||
    combined.includes('"code": 404') ||
    combined.includes('"code":404') ||
    (code === 'storage/unknown' && !combined.includes('network'))
  ) {
    return `Photo storage isn't enabled yet in Firebase project "${projectId}". Open Firebase Console → Build → Storage → Get started, then publish storage.rules.`;
  }
  if (code === 'storage/unauthenticated') {
    return 'Please sign in again with your verified account before uploading photos.';
  }
  if (code === 'storage/unauthorized') {
    return 'Upload permission was denied. Make sure storage.rules is published in Firebase Console and your email is verified.';
  }
  if (code === 'storage/quota-exceeded') {
    return 'Firebase Storage quota has been reached. Please check your Firebase plan limits.';
  }
  if (code === 'storage/retry-limit-exceeded') {
    return 'Upload timed out on this connection. Please try again with a stronger network.';
  }
  if (code === 'storage/canceled') {
    return 'Photo upload was canceled.';
  }
  if (rawMessage) return rawMessage;
  return 'Could not upload your photo right now. Please try again.';
}

export const VIDEO_COMPRESSION_LIMITS = {
  MAX_OUTPUT_BYTES: 50 * 1024 * 1024, // Matches MAX_DIRECT_VIDEO_BYTES
  SKIP_BELOW_BYTES: 3.5 * 1024 * 1024, // Already compact clips don't need re-encoding
  MAX_DURATION_SEC: 120, // Avoid long realtime waits on mobile browsers
  MAX_LONG_SIDE: 1280, // Crisp HD ceiling (1280x720 / 720x1280) preserving orientation
  TARGET_FPS: 30,
  AUDIO_BPS: 128_000,
  MIN_SAVINGS_RATIO: 0.12, // Keep compressed output only if at least 12% smaller
} as const;

export interface VideoCompressionTarget {
  shouldCompress: boolean;
  width: number;
  height: number;
  videoBitsPerSecond: number;
  audioBitsPerSecond: number;
  fps: number;
}

function roundEven(value: number): number {
  const rounded = Math.max(2, Math.round(value));
  return rounded % 2 === 0 ? rounded : rounded - 1;
}

export function computeVideoCompressionTarget(params: {
  width: number;
  height: number;
  durationSec: number;
  sourceBytes: number;
  maxDimension?: number;
}): VideoCompressionTarget {
  const maxDim = Math.max(360, params.maxDimension ?? VIDEO_COMPRESSION_LIMITS.MAX_LONG_SIDE);
  const rawW = Math.max(2, Math.round(params.width || 0));
  const rawH = Math.max(2, Math.round(params.height || 0));
  const duration = Number.isFinite(params.durationSec) && params.durationSec > 0 ? params.durationSec : 0;
  const sourceBytes = Number.isFinite(params.sourceBytes) && params.sourceBytes > 0 ? params.sourceBytes : 0;

  if (duration <= 0 || duration > VIDEO_COMPRESSION_LIMITS.MAX_DURATION_SEC || sourceBytes <= 0) {
    return {
      shouldCompress: false,
      width: roundEven(rawW),
      height: roundEven(rawH),
      videoBitsPerSecond: 0,
      audioBitsPerSecond: VIDEO_COMPRESSION_LIMITS.AUDIO_BPS,
      fps: VIDEO_COMPRESSION_LIMITS.TARGET_FPS,
    };
  }

  const maxSide = Math.max(rawW, rawH);
  const scale = maxSide > maxDim ? maxDim / maxSide : 1;
  const targetW = roundEven(rawW * scale);
  const targetH = roundEven(rawH * scale);

  const sourceBps = (sourceBytes * 8) / duration;
  const isSmallAndCrisp =
    sourceBytes <= VIDEO_COMPRESSION_LIMITS.SKIP_BELOW_BYTES &&
    maxSide <= maxDim &&
    sourceBps <= 3_800_000;

  if (isSmallAndCrisp) {
    return {
      shouldCompress: false,
      width: targetW,
      height: targetH,
      videoBitsPerSecond: 0,
      audioBitsPerSecond: VIDEO_COMPRESSION_LIMITS.AUDIO_BPS,
      fps: VIDEO_COMPRESSION_LIMITS.TARGET_FPS,
    };
  }

  // Perceptually crisp bitrate scaled by output pixels (~3.8 Mbps @ 1080p, ~2.0 Mbps @ 720p)
  const pixels = targetW * targetH;
  const ref1080pPixels = 1920 * 1080;
  const idealBps = Math.round(Math.max(1_100_000, Math.min(4_500_000, (pixels / ref1080pPixels) * 4_200_000)));
  // Never exceed 78% of source bitrate so we don't bloat an already efficient recording
  const cappedBps = Math.min(idealBps, Math.max(900_000, Math.round(sourceBps * 0.78)));

  return {
    shouldCompress: true,
    width: targetW,
    height: targetH,
    videoBitsPerSecond: cappedBps,
    audioBitsPerSecond: VIDEO_COMPRESSION_LIMITS.AUDIO_BPS,
    fps: VIDEO_COMPRESSION_LIMITS.TARGET_FPS,
  };
}

const PREFERRED_VIDEO_MIMES = [
  'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
] as const;

export function pickSupportedVideoRecorderMime(
  isTypeSupported: (mime: string) => boolean,
): string | null {
  for (const mime of PREFERRED_VIDEO_MIMES) {
    try {
      if (isTypeSupported(mime)) return mime;
    } catch {
      // Ignore browser quirks
    }
  }
  return null;
}

export function shouldUseCompressedVideo(
  originalBytes: number,
  compressedBytes: number,
  minSavingsRatio = VIDEO_COMPRESSION_LIMITS.MIN_SAVINGS_RATIO,
): boolean {
  if (!Number.isFinite(originalBytes) || originalBytes <= 0) return false;
  if (!Number.isFinite(compressedBytes) || compressedBytes <= 0) return false;
  return compressedBytes <= originalBytes * (1 - minSavingsRatio);
}


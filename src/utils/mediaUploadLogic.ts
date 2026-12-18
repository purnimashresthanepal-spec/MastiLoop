export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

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
  const mime = (file.type || '').toLowerCase();
  const hasAllowedExt = /\.(jpe?g|png|webp)$/i.test(file.name || '');
  const mimeAllowed =
    (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime) ||
    mime === 'image/jpg' ||
    mime === 'image/x-png';

  if (!mimeAllowed && !(mime === '' && hasAllowedExt)) {
    return {
      valid: false,
      error: 'Please choose a JPG, PNG, or WebP image file.',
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

/**
 * Sniffs the real image container format from the first 16 bytes so we can
 * normalize mismatched Android gallery MIME types and give a clear message for HEIC/HEIF.
 */
export function detectClientImageContainerFromBytes(
  bytes: Uint8Array,
): 'image/jpeg' | 'image/png' | 'image/webp' | 'heic' | null {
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
  // WebP: RIFF....WEBP
  const ascii = (start: number, end: number) =>
    Array.from(bytes.slice(start, end))
      .map((b) => String.fromCharCode(b))
      .join('');
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    return 'image/webp';
  }
  // ISO BMFF (HEIC/HEIF): ....ftyp<brand>
  if (ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12).toLowerCase();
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

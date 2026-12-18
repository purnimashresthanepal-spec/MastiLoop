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
  const mimeAllowed = (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime);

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

import { auth } from '../firebase';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  computeCropSourceRect,
  computeResizedDimensions,
  computeVideoCompressionTarget,
  detectClientImageContainerFromBytes,
  formatStorageUploadError as formatStorageUploadErrorBase,
  MEDIA_LIMITS,
  pickSupportedVideoRecorderMime,
  shouldUseCompressedVideo,
  validateImageFileCandidate,
  VIDEO_EXT_REGEX,
} from '../utils/mediaUploadLogic';

export type StorageFolder = 'avatars' | 'covers' | 'posts' | 'statuses' | 'chat_images';

const CLOUDINARY_SAFE_BLOB_BYTES = 2.8 * 1024 * 1024; // Keeps base64 JSON under Vercel 4.5 MB limit
const STANDARD_WEB_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const NON_WEB_VIDEO_EXT_REGEX =
  /\.(avi|mkv|wmv|flv|mpg|mpeg|m2v|ts|m2ts|mts|asf|vob|3g2|mov|qt)$/i;

const DECODE_FAILED_ERROR =
  'Could not open this photo. If it is stored in Google Photos cloud or is an unsupported format, download it to your device first or pick another photo.';

function toAutoConvertedCloudinaryUrl(url: string): string {
  if (
    url.startsWith('https://res.cloudinary.com/') &&
    url.includes('/image/upload/') &&
    !url.includes('/image/upload/f_auto')
  ) {
    return url.replace('/image/upload/', '/image/upload/f_auto,q_auto/');
  }
  return url;
}

function toPlayableCloudinaryVideoUrl(url: string, fileName: string): string {
  if (
    url.startsWith('https://res.cloudinary.com/') &&
    url.includes('/video/upload/') &&
    !url.includes('/video/upload/f_') &&
    (NON_WEB_VIDEO_EXT_REGEX.test(fileName) || NON_WEB_VIDEO_EXT_REGEX.test(url))
  ) {
    return url
      .replace('/video/upload/', '/video/upload/f_mp4,q_auto/')
      .replace(NON_WEB_VIDEO_EXT_REGEX, '.mp4');
  }
  return url;
}

function inferImageExtFromMime(mime: string): string {
  switch (mime) {
    case 'image/png':
    case 'image/x-png':
      return '.png';
    case 'image/webp':
      return '.webp';
    case 'image/gif':
      return '.gif';
    case 'image/avif':
      return '.avif';
    case 'image/bmp':
    case 'image/x-ms-bmp':
      return '.bmp';
    case 'image/tiff':
    case 'image/tif':
    case 'image/x-tiff':
      return '.tif';
    case 'image/heic':
    case 'image/heif':
    case 'image/heic-sequence':
    case 'image/heif-sequence':
      return '.heic';
    case 'image/x-icon':
    case 'image/vnd.microsoft.icon':
      return '.ico';
    case 'image/jxl':
      return '.jxl';
    case 'image/jp2':
      return '.jp2';
    default:
      return '.jpg';
  }
}

export interface ProcessedImageResult {
  blob: Blob;
  previewDataUrl: string;
  width: number;
  height: number;
}

export function formatStorageUploadError(error: unknown): string {
  return formatStorageUploadErrorBase(error, firebaseConfig.projectId);
}

async function materializeNormalizedImageBlob(file: File): Promise<Blob> {
  const check = validateImageFileCandidate(file);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid image file.');
  }

  let bytes: ArrayBuffer | null = null;
  try {
    bytes = await readBlobBytesReliably(file);
  } catch {
    // Do not fail yet: Android content:// URIs can still decode via createImageBitmap / objectURL
    return file;
  }

  if (!bytes || bytes.byteLength === 0) {
    return file;
  }

  const header = new Uint8Array(bytes.slice(0, 16));
  const detected = detectClientImageContainerFromBytes(header);
  const normalizedDetected = detected === 'heic' ? 'image/heic' : detected;

  const fallbackMime =
    file.type && file.type.startsWith('image/') ? file.type : 'image/jpeg';
  return new Blob([bytes], { type: normalizedDetected || fallbackMime });
}

function loadImageFromSrc(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if ((img.naturalWidth || img.width) > 0 && (img.naturalHeight || img.height) > 0) {
        resolve(img);
      } else {
        reject(new Error('Image has zero dimensions.'));
      }
    };
    img.onerror = () => reject(new Error(DECODE_FAILED_ERROR));
    img.src = src;
  });
}

async function loadImageElementFromBlob(blob: Blob): Promise<{
  image: HTMLImageElement;
  objectUrl: string;
}> {
  // Stage 1: object URL (fast, low memory)
  let objectUrl = '';
  try {
    objectUrl = URL.createObjectURL(blob);
    const image = await loadImageFromSrc(objectUrl);
    return { image, objectUrl };
  } catch {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }

  // Stage 2: Data URL fallback (fixes intermittent Android content:// blob decode errors)
  try {
    const dataUrl = await blobToPreviewDataUrl(blob);
    const image = await loadImageFromSrc(dataUrl);
    return { image, objectUrl: '' };
  } catch {
    throw new Error(DECODE_FAILED_ERROR);
  }
}

interface DecodedDrawable {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImageDrawableFromFile(file: File): Promise<DecodedDrawable> {
  const blob = await materializeNormalizedImageBlob(file);

  // Stage 1: createImageBitmap (handles 50MP+ phone camera shots & EXIF rotation reliably)
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => bitmap.close(),
        };
      }
      bitmap.close();
    } catch {
      try {
        const bitmap = await createImageBitmap(blob);
        if (bitmap.width > 0 && bitmap.height > 0) {
          return {
            source: bitmap,
            width: bitmap.width,
            height: bitmap.height,
            cleanup: () => bitmap.close(),
          };
        }
        bitmap.close();
      } catch {
        // Fall through to HTMLImageElement pipeline
      }
    }
  }

  // Stage 2 & 3: HTMLImageElement via objectURL, then dataURL fallback
  const { image, objectUrl } = await loadImageElementFromBlob(blob);
  return {
    source: image,
    width: image.naturalWidth || image.width,
    height: image.naturalHeight || image.height,
    cleanup: () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    },
  };
}

export async function loadImageElementFromFile(file: File): Promise<{
  image: HTMLImageElement;
  objectUrl: string;
}> {
  const blob = await materializeNormalizedImageBlob(file);
  return loadImageElementFromBlob(blob);
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return btoa(parts.join(''));
}

function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Could not encode processed image.');
  }
  const header = dataUrl.slice(0, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /^data:([^;,]+)/i.exec(header);
  const mime = mimeMatch?.[1] || 'image/jpeg';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function blobToPreviewDataUrl(blob: Blob): Promise<string> {
  if (blob && blob.size > 0) {
    try {
      const buffer = await readBlobBytesReliably(blob);
      if (buffer && buffer.byteLength > 0) {
        const mime = (blob.type || 'image/jpeg').split(';')[0].trim() || 'image/jpeg';
        return `data:${mime};base64,${arrayBufferToBase64(buffer)}`;
      }
    } catch {
      // Fall through to FileReader data URL fallback below
    }
  }

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) {
        resolve(result);
      } else {
        reject(new Error(DECODE_FAILED_ERROR));
      }
    };
    reader.onerror = () => reject(new Error(DECODE_FAILED_ERROR));
    reader.readAsDataURL(blob);
  });
}

async function encodeCanvasWithFormat(
  canvas: HTMLCanvasElement,
  mime: 'image/webp' | 'image/jpeg',
  quality: number,
): Promise<{ blob: Blob; dataUrl: string } | null> {
  const expectedPrefix = `data:${mime};base64,`;
  try {
    const dataUrl = canvas.toDataURL(mime, quality);
    if (dataUrl && dataUrl.startsWith(expectedPrefix)) {
      const blob = dataUrlToBlob(dataUrl);
      if (blob.size > 0) {
        return { blob, dataUrl };
      }
    }
  } catch {
    // Fall through to canvas.toBlob below
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((result) => resolve(result), mime, quality),
  );
  if (blob && blob.size > 0 && blob.type === mime) {
    const dataUrl = await blobToPreviewDataUrl(blob);
    return { blob, dataUrl };
  }
  return null;
}

/**
 * Encodes at high perceptual quality comparing WebP vs JPEG and picks whichever
 * produces the smaller file size without visible quality loss.
 */
async function encodeCanvasUnderByteLimit(
  canvas: HTMLCanvasElement,
  initialQuality = 0.86,
  maxBytes = CLOUDINARY_SAFE_BLOB_BYTES,
): Promise<{ blob: Blob; dataUrl: string }> {
  const qualities = [initialQuality, 0.8, 0.72, 0.62, 0.52];
  for (const quality of qualities) {
    const [webpCandidate, jpegCandidate] = await Promise.all([
      encodeCanvasWithFormat(canvas, 'image/webp', quality),
      encodeCanvasWithFormat(canvas, 'image/jpeg', quality),
    ]);

    const validCandidates = [webpCandidate, jpegCandidate].filter(
      (item): item is { blob: Blob; dataUrl: string } =>
        Boolean(item && item.blob.size > 0 && item.blob.size <= maxBytes),
    );
    if (validCandidates.length > 0) {
      validCandidates.sort((a, b) => a.blob.size - b.blob.size);
      return validCandidates[0];
    }
  }
  throw new Error('Processed image is still too large to upload. Please pick a smaller image.');
}

export async function cropImageFileToBlob(params: {
  file: File;
  aspectWidth: number;
  aspectHeight: number;
  outputWidth: number;
  outputHeight: number;
  zoom: number;
  offsetXPercent: number;
  offsetYPercent: number;
}): Promise<ProcessedImageResult> {
  const drawable = await decodeImageDrawableFromFile(params.file);
  try {
    const sourceRect = computeCropSourceRect({
      naturalWidth: drawable.width,
      naturalHeight: drawable.height,
      aspectWidth: params.aspectWidth,
      aspectHeight: params.aspectHeight,
      zoom: params.zoom,
      offsetXPercent: params.offsetXPercent,
      offsetYPercent: params.offsetYPercent,
    });

    const canvas = document.createElement('canvas');
    canvas.width = params.outputWidth;
    canvas.height = params.outputHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is not available in this browser.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      drawable.source,
      sourceRect.sx,
      sourceRect.sy,
      sourceRect.sWidth,
      sourceRect.sHeight,
      0,
      0,
      params.outputWidth,
      params.outputHeight,
    );

    const encoded = await encodeCanvasUnderByteLimit(canvas, 0.86);
    return {
      blob: encoded.blob,
      previewDataUrl: encoded.dataUrl,
      width: params.outputWidth,
      height: params.outputHeight,
    };
  } finally {
    drawable.cleanup();
  }
}

export async function compressImageFileToBlob(
  file: File,
  maxDimension: number = MEDIA_LIMITS.POST_MAX_DIM,
): Promise<ProcessedImageResult> {
  const check = validateImageFileCandidate(file);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid image file.');
  }

  const rawMime = (file.type || '').split(';')[0].trim().toLowerCase();
  const isGif = rawMime === 'image/gif' || /\.gif$/i.test(file.name || '');
  if (isGif && file.size <= MEDIA_LIMITS.MAX_SOURCE_BYTES) {
    const normalized = await materializeNormalizedImageBlob(file).catch(() => file);
    const previewDataUrl = await blobToPreviewDataUrl(normalized).catch(() => '');
    return {
      blob: normalized,
      previewDataUrl,
      width: Math.min(1080, maxDimension),
      height: Math.min(1080, maxDimension),
    };
  }

  let drawable: DecodedDrawable;
  try {
    drawable = await decodeImageDrawableFromFile(file);
  } catch {
    // Browser cannot decode HEIC/TIFF/AVIF/JXL/JP2 locally — upload raw normalized bytes
    // directly so Cloudinary can convert it into a browser-ready format.
    const normalized = await materializeNormalizedImageBlob(file).catch(() => file);
    const previewDataUrl =
      normalized.size <= 4 * 1024 * 1024
        ? await blobToPreviewDataUrl(normalized).catch(() => '')
        : '';
    return {
      blob: normalized,
      previewDataUrl,
      width: Math.min(1080, maxDimension),
      height: Math.min(1080, maxDimension),
    };
  }

  try {
    const dims = computeResizedDimensions(
      drawable.width,
      drawable.height,
      maxDimension,
    );
    const canvas = document.createElement('canvas');
    canvas.width = dims.width;
    canvas.height = dims.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is not available in this browser.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, dims.width, dims.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(drawable.source, 0, 0, dims.width, dims.height);

    const encoded = await encodeCanvasUnderByteLimit(canvas, 0.84);
    return {
      blob: encoded.blob,
      previewDataUrl: encoded.dataUrl,
      width: dims.width,
      height: dims.height,
    };
  } finally {
    drawable.cleanup();
  }
}

export async function uploadCompressedImageToStorage(params: {
  blob: Blob;
  folder: StorageFolder;
  uid: string;
  docId: string;
}): Promise<{ downloadUrl: string; storagePath: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Please sign in with a verified account before uploading photos.');
  }
  if (params.blob.size > MEDIA_LIMITS.MAX_SOURCE_BYTES) {
    throw new Error('Image is too large to upload (max 15 MB). Please choose a smaller photo.');
  }

  const safeId = params.docId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96) || `img_${Date.now()}`;
  const normalizedMime = (params.blob.type || '').split(';')[0].trim().toLowerCase();
  const needsDirectUpload =
    params.blob.size > CLOUDINARY_SAFE_BLOB_BYTES ||
    !STANDARD_WEB_IMAGE_MIMES.has(normalizedMime);

  const idToken = await currentUser.getIdToken();

  if (needsDirectUpload) {
    let signResponse: Response;
    try {
      signResponse = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          action: 'sign-image-upload',
          folder: params.folder,
          docId: safeId,
        }),
      });
    } catch {
      throw new Error('Could not reach the photo upload server. Please check your connection and try again.');
    }

    const signPayload = (await signResponse.json().catch(() => null)) as {
      uploadUrl?: unknown;
      apiKey?: unknown;
      publicId?: unknown;
      storagePath?: unknown;
      timestamp?: unknown;
      overwrite?: unknown;
      allowedFormats?: unknown;
      signature?: unknown;
      error?: unknown;
    } | null;

    if (!signResponse.ok && params.blob.size > CLOUDINARY_SAFE_BLOB_BYTES) {
      const serverError =
        signPayload && typeof signPayload.error === 'string' ? signPayload.error.trim() : '';
      throw new Error(serverError || 'Could not prepare your photo upload right now.');
    }

    if (
      signResponse.ok &&
      signPayload &&
      typeof signPayload.uploadUrl === 'string' &&
      typeof signPayload.apiKey === 'string' &&
      typeof signPayload.publicId === 'string' &&
      typeof signPayload.storagePath === 'string' &&
      typeof signPayload.signature === 'string' &&
      typeof signPayload.allowedFormats === 'string' &&
      signPayload.uploadUrl.startsWith('https://api.cloudinary.com/')
    ) {
      const fileExt = inferImageExtFromMime(normalizedMime);
      const formData = new FormData();
      formData.append('file', params.blob, `${safeId}${fileExt}`);
      formData.append('api_key', signPayload.apiKey);
      formData.append('timestamp', String(signPayload.timestamp ?? ''));
      formData.append('public_id', signPayload.publicId);
      formData.append('overwrite', String(signPayload.overwrite ?? 'true'));
      formData.append('allowed_formats', signPayload.allowedFormats);
      formData.append('signature', signPayload.signature);

      let cloudRes: Response | null = null;
      try {
        cloudRes = await fetch(signPayload.uploadUrl, {
          method: 'POST',
          body: formData,
        });
      } catch {
        if (params.blob.size > CLOUDINARY_SAFE_BLOB_BYTES) {
          throw new Error('Photo upload failed or lost connection. Please try again.');
        }
        cloudRes = null;
      }

      if (cloudRes) {
        const cloudJson = (await cloudRes.json().catch(() => null)) as {
          secure_url?: unknown;
          error?: { message?: unknown };
        } | null;
        if (cloudRes.ok) {
          const rawSecureUrl =
            typeof cloudJson?.secure_url === 'string' ? cloudJson.secure_url.trim() : '';
          if (!rawSecureUrl.startsWith('https://res.cloudinary.com/') || rawSecureUrl.length > 512) {
            throw new Error('Photo hosting returned an unexpected URL.');
          }
          return {
            downloadUrl: toAutoConvertedCloudinaryUrl(rawSecureUrl),
            storagePath: signPayload.storagePath,
          };
        }
        if (params.blob.size > CLOUDINARY_SAFE_BLOB_BYTES) {
          const providerMsg =
            typeof cloudJson?.error?.message === 'string'
              ? cloudJson.error.message.trim().slice(0, 180)
              : '';
          throw new Error(
            providerMsg ? `Photo upload failed: ${providerMsg}` : 'Could not upload your photo right now.',
          );
        }
      }
    }
  }

  if (params.blob.size > 3 * 1024 * 1024) {
    throw new Error('Processed image is too large to upload directly right now. Please pick a slightly smaller photo.');
  }

  const imageDataUrl = await blobToPreviewDataUrl(params.blob);

  let response: Response;
  try {
    response = await fetch('/api/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        imageDataUrl,
        folder: params.folder,
        docId: safeId,
      }),
    });
  } catch {
    throw new Error('Could not reach the photo upload server. Please check your connection and try again.');
  }

  let payload: { downloadUrl?: unknown; storagePath?: unknown; error?: unknown } | null = null;
  try {
    payload = (await response.json()) as {
      downloadUrl?: unknown;
      storagePath?: unknown;
      error?: unknown;
    };
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const serverError =
      payload && typeof payload.error === 'string' ? payload.error.trim() : '';
    if (serverError) {
      throw new Error(serverError);
    }
    if (response.status === 413) {
      throw new Error('Photo is too large to upload. Please pick a smaller image.');
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error('Please sign in again with your verified account before uploading photos.');
    }
    throw new Error('Could not upload your photo right now. Please try again.');
  }

  const downloadUrl =
    payload && typeof payload.downloadUrl === 'string' ? payload.downloadUrl.trim() : '';
  const storagePath =
    payload && typeof payload.storagePath === 'string' ? payload.storagePath.trim() : '';

  if (!downloadUrl || !storagePath) {
    throw new Error('Photo upload returned an incomplete response. Please try again.');
  }

  return {
    downloadUrl: toAutoConvertedCloudinaryUrl(downloadUrl),
    storagePath,
  };
}

export async function deleteStorageObjectByPathOrUrl(pathOrUrl?: string | null): Promise<void> {
  if (!pathOrUrl) return;
  const trimmed = pathOrUrl.trim();
  if (
    !trimmed ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('repost/') ||
    trimmed.startsWith('text_post/') ||
    trimmed.startsWith('text://')
  ) {
    return;
  }

  const isCloudinaryManaged =
    trimmed.startsWith('cloudinary:mastiloop/') ||
    (trimmed.startsWith('https://res.cloudinary.com/') && trimmed.includes('/mastiloop/'));
  if (!isCloudinaryManaged) return;

  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;

  try {
    const idToken = await currentUser.getIdToken();
    await fetch('/api/upload', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ storagePath: trimmed }),
    });
  } catch {
    // Non-blocking cleanup failure
  }
}

export async function uploadVoiceNoteToStorage(params: {
  blob: Blob;
  docId?: string;
}): Promise<{ downloadUrl: string; storagePath: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Please sign in with a verified account before sending voice notes.');
  }
  if (!params.blob || params.blob.size === 0) {
    throw new Error('Voice recording appears empty. Please try again.');
  }
  if (params.blob.size > 3 * 1024 * 1024) {
    throw new Error('Voice note is too large (max 3 MB). Please record a shorter clip.');
  }

  const safeId =
    (params.docId || `voice_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 96) || `voice_${Date.now()}`;

  const [idToken, rawDataUrl] = await Promise.all([
    currentUser.getIdToken(),
    blobToPreviewDataUrl(params.blob),
  ]);

  let response: Response;
  try {
    response = await fetch('/api/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        audioDataUrl: rawDataUrl,
        folder: 'voices',
        docId: safeId,
      }),
    });
  } catch {
    throw new Error('Could not reach the server to upload your voice note. Check your connection.');
  }

  let payload: { downloadUrl?: unknown; storagePath?: unknown; error?: unknown } | null = null;
  try {
    payload = (await response.json()) as {
      downloadUrl?: unknown;
      storagePath?: unknown;
      error?: unknown;
    };
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const serverError =
      payload && typeof payload.error === 'string' ? payload.error.trim() : '';
    throw new Error(serverError || 'Could not upload your voice note right now.');
  }

  const downloadUrl =
    payload && typeof payload.downloadUrl === 'string' ? payload.downloadUrl.trim() : '';
  const storagePath =
    payload && typeof payload.storagePath === 'string' ? payload.storagePath.trim() : '';
  if (!downloadUrl || !storagePath) {
    throw new Error('Voice upload returned an incomplete response.');
  }
  return { downloadUrl, storagePath };
}

function inferVideoMimeFromName(fileName: string, fallbackType?: string): string {
  const clean = (fallbackType || '').split(';')[0].trim().toLowerCase();
  if (clean.startsWith('video/')) return clean;
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.mov') || lower.endsWith('.qt')) return 'video/quicktime';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.3gp') || lower.endsWith('.3gpp')) return 'video/3gpp';
  if (lower.endsWith('.3g2')) return 'video/3gpp2';
  if (lower.endsWith('.mkv')) return 'video/x-matroska';
  if (lower.endsWith('.avi')) return 'video/x-msvideo';
  if (lower.endsWith('.flv')) return 'video/x-flv';
  if (lower.endsWith('.wmv') || lower.endsWith('.asf')) return 'video/x-ms-wmv';
  if (lower.endsWith('.mpg') || lower.endsWith('.mpeg') || lower.endsWith('.m2v')) return 'video/mpeg';
  if (lower.endsWith('.ogv') || lower.endsWith('.ogg')) return 'video/ogg';
  if (lower.endsWith('.ts') || lower.endsWith('.m2ts') || lower.endsWith('.mts')) return 'video/mp2t';
  if (lower.endsWith('.m4v')) return 'video/x-m4v';
  return 'video/mp4';
}

function readBlobWithFileReader(blob: Blob): Promise<ArrayBuffer> {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (reader.result instanceof ArrayBuffer) {
        resolve(reader.result);
      } else {
        reject(new Error('FileReader returned empty buffer.'));
      }
    };
    reader.onerror = () => {
      reject(reader.error || new Error('FileReader failed.'));
    };
    reader.readAsArrayBuffer(blob);
  });
}

async function readBlobChunked(blob: Blob, chunkSize = 1024 * 1024): Promise<ArrayBuffer> {
  const total = blob.size;
  if (total <= 0) return new ArrayBuffer(0);
  const out = new Uint8Array(total);
  let offset = 0;
  while (offset < total) {
    const slice = blob.slice(offset, Math.min(total, offset + chunkSize));
    let chunkBuf: ArrayBuffer;
    try {
      chunkBuf = await slice.arrayBuffer();
    } catch {
      chunkBuf = await readBlobWithFileReader(slice);
    }
    const chunkBytes = new Uint8Array(chunkBuf);
    if (chunkBytes.byteLength === 0) break;
    out.set(chunkBytes, offset);
    offset += chunkBytes.byteLength;
  }
  return offset === total ? out.buffer : out.buffer.slice(0, offset);
}

/**
 * Reliably reads bytes from a File/Blob across Android Chrome, Samsung Gallery,
 * and nested iframes where single-shot arrayBuffer() can throw NotReadableError.
 */
export async function readBlobBytesReliably(file: Blob): Promise<ArrayBuffer> {
  let lastErr: unknown = null;

  // Stage 1: native arrayBuffer()
  if (typeof file.arrayBuffer === 'function') {
    try {
      const buf = await file.arrayBuffer();
      if (buf && buf.byteLength > 0) return buf;
    } catch (err) {
      lastErr = err;
    }
  }

  // Stage 2: classic FileReader
  try {
    const buf = await readBlobWithFileReader(file);
    if (buf && buf.byteLength > 0) return buf;
  } catch (err) {
    lastErr = err;
  }

  // Stage 3: ReadableStream via Response (different Chromium blob reader path)
  if (typeof file.stream === 'function' && typeof Response !== 'undefined') {
    try {
      const buf = await new Response(file.stream()).arrayBuffer();
      if (buf && buf.byteLength > 0) return buf;
    } catch (err) {
      lastErr = err;
    }
  }

  // Stage 4: 1 MB chunked slice() reads (bypasses Android content:// single-read limits)
  try {
    const buf = await readBlobChunked(file, 1024 * 1024);
    if (buf && buf.byteLength > 0) return buf;
  } catch (err) {
    lastErr = err;
  }

  // Stage 5: fetch(blobUrl) via Chromium network pipe
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof fetch === 'function') {
    let tempUrl = '';
    try {
      tempUrl = URL.createObjectURL(file);
      const res = await fetch(tempUrl);
      if (res.ok) {
        const buf = await res.arrayBuffer();
        if (buf && buf.byteLength > 0) return buf;
      }
    } catch (err) {
      if (!lastErr) lastErr = err;
    } finally {
      if (tempUrl) URL.revokeObjectURL(tempUrl);
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('NotReadableError');
}

function probeVideoObjectUrlPlayable(previewUrl: string, timeoutMs = 4500): Promise<boolean> {
  if (typeof document === 'undefined' || !previewUrl) return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    const video = document.createElement('video');
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeEventListener('loadedmetadata', onReady);
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('error', onFail);
      try {
        video.removeAttribute('src');
        video.load();
      } catch {
        // Ignore teardown issues
      }
      resolve(ok);
    };
    const onReady = () => {
      finish(video.videoWidth > 0 || (Number.isFinite(video.duration) && video.duration > 0));
    };
    const onFail = () => finish(false);
    const timer = window.setTimeout(() => finish(false), timeoutMs);

    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.addEventListener('loadedmetadata', onReady, { once: true });
    video.addEventListener('loadeddata', onReady, { once: true });
    video.addEventListener('error', onFail, { once: true });
    video.src = previewUrl;
  });
}

const MAX_IN_MEMORY_VIDEO_SNAPSHOT_BYTES = 24 * 1024 * 1024;

/**
 * Eagerly snapshots a picked video File into an in-memory File + objectURL
 * right inside the <input onChange> handler while Android content:// permission is fresh.
 * Falls back cleanly to a direct playable File handle when in-memory reading hits
 * mobile Chrome RAM limits or iframe restrictions (avoiding false TypeError failures).
 */
export async function materializeVideoFileForMobile(file: File): Promise<{
  file: File;
  previewUrl: string;
  readError: string | null;
}> {
  const safeName = file.name || `video_${Date.now()}.mp4`;
  const safeMime = inferVideoMimeFromName(safeName, file.type);

  let readErrName: string | null = null;

  if (file.size > 0 && file.size <= MAX_IN_MEMORY_VIDEO_SNAPSHOT_BYTES) {
    try {
      const buffer = await readBlobBytesReliably(file);
      const materialized = new File([buffer], safeName, {
        type: safeMime,
        lastModified: file.lastModified || Date.now(),
      });
      return {
        file: materialized,
        previewUrl: URL.createObjectURL(materialized),
        readError: null,
      };
    } catch (err) {
      readErrName =
        err && typeof err === 'object' && 'name' in err && typeof (err as { name?: unknown }).name === 'string'
          ? String((err as { name: string }).name)
          : 'NotReadableError';
    }
  }

  // Fallback: verify whether the browser's media decoder can read the original File directly
  const directPreviewUrl = URL.createObjectURL(file);
  const canPlayDirect = await probeVideoObjectUrlPlayable(directPreviewUrl);
  if (canPlayDirect) {
    return {
      file,
      previewUrl: directPreviewUrl,
      readError: null,
    };
  }

  return {
    file,
    previewUrl: directPreviewUrl,
    readError: readErrName || 'NotReadableError',
  };
}

/**
 * Compresses large video files in-browser using hardware-accelerated Canvas + MediaRecorder
 * while keeping crisp resolution, aspect ratio, and original audio intact.
 * Safely returns the original file untouched if compression is unsupported, doesn't save
 * meaningful size, or risks losing audio.
 */
export async function compressVideoFileIfBeneficial(
  file: File | Blob,
): Promise<{ blob: File | Blob; compressed: boolean; mimeType: string }> {
  const fallback = {
    blob: file,
    compressed: false,
    mimeType: file.type || 'video/mp4',
  };

  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof MediaRecorder === 'undefined' ||
    typeof MediaRecorder.isTypeSupported !== 'function'
  ) {
    return fallback;
  }

  const chosenMime = pickSupportedVideoRecorderMime((m) => MediaRecorder.isTypeSupported(m));
  if (!chosenMime) return fallback;

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  let audioCtx: AudioContext | null = null;
  let canvasStream: MediaStream | null = null;
  let combinedStream: MediaStream | null = null;
  let cancelled = false;
  let timeoutId: number | null = null;
  let rafId: number | null = null;

  const cleanup = () => {
    cancelled = true;
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
      timeoutId = null;
    }
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {
      // Ignore media teardown errors
    }
    canvasStream?.getTracks().forEach((t) => t.stop());
    combinedStream?.getTracks().forEach((t) => t.stop());
    if (audioCtx && audioCtx.state !== 'closed') {
      void audioCtx.close().catch(() => {});
    }
    URL.revokeObjectURL(objectUrl);
  };

  try {
    video.preload = 'auto';
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => resolve();
      const onError = () => reject(new Error('Could not decode video metadata.'));
      video.addEventListener('loadedmetadata', onLoaded, { once: true });
      video.addEventListener('error', onError, { once: true });
    });

    const target = computeVideoCompressionTarget({
      width: video.videoWidth,
      height: video.videoHeight,
      durationSec: video.duration,
      sourceBytes: file.size,
    });
    if (!target.shouldCompress) {
      cleanup();
      return fallback;
    }

    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function') {
      cleanup();
      return fallback;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    canvasStream = canvas.captureStream(target.fps);
    const videoTracks = canvasStream.getVideoTracks();
    if (videoTracks.length === 0) {
      cleanup();
      return fallback;
    }

    const allTracks: MediaStreamTrack[] = [...videoTracks];
    const extendedVideo = video as HTMLVideoElement & {
      mozHasAudio?: boolean;
      webkitAudioDecodedByteCount?: number;
      audioTracks?: { length: number };
    };
    const likelyHasAudio =
      Boolean(extendedVideo.mozHasAudio) ||
      (typeof extendedVideo.webkitAudioDecodedByteCount === 'number' &&
        extendedVideo.webkitAudioDecodedByteCount > 0) ||
      Boolean(extendedVideo.audioTracks && extendedVideo.audioTracks.length > 0);

    // Route audio silently through Web Audio so the phone does not play out loud during compression
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtxCtor) {
      try {
        audioCtx = new AudioCtxCtor();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        const sourceNode = audioCtx.createMediaElementSource(video);
        const destNode = audioCtx.createMediaStreamDestination();
        sourceNode.connect(destNode);
        const audioTracks = destNode.stream.getAudioTracks();
        if (audioTracks.length > 0) {
          allTracks.push(...audioTracks);
        }
      } catch {
        if (likelyHasAudio) {
          cleanup();
          return fallback;
        }
      }
    } else if (likelyHasAudio) {
      cleanup();
      return fallback;
    }

    // Never strip sound from a clip that appears to have audio
    const capturedAudioCount = allTracks.filter((t) => t.kind === 'audio').length;
    if (likelyHasAudio && capturedAudioCount === 0) {
      cleanup();
      return fallback;
    }

    combinedStream = new MediaStream(allTracks);
    const recorder = new MediaRecorder(combinedStream, {
      mimeType: chosenMime,
      videoBitsPerSecond: target.videoBitsPerSecond,
      audioBitsPerSecond: target.audioBitsPerSecond,
    });

    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    const drawFrame = () => {
      if (cancelled) return;
      ctx.drawImage(video, 0, 0, target.width, target.height);
    };

    const resultBlob = await new Promise<Blob | null>((resolve) => {
      let finished = false;
      const finish = (blob: Blob | null) => {
        if (finished) return;
        finished = true;
        resolve(blob);
      };

      const maxWaitMs = Math.max(15_000, Math.round(video.duration * 1800) + 10_000);
      timeoutId = window.setTimeout(() => {
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch {
          // ignore
        }
        finish(null);
      }, maxWaitMs);

      recorder.onerror = () => finish(null);
      recorder.onstop = () => {
        const baseMime = chosenMime.split(';')[0] || 'video/mp4';
        if (chunks.length === 0) {
          finish(null);
          return;
        }
        finish(new Blob(chunks, { type: baseMime }));
      };

      const pumpFrames = () => {
        if (cancelled || video.ended) return;
        drawFrame();
        const rvfc = (
          video as HTMLVideoElement & {
            requestVideoFrameCallback?: (cb: () => void) => number;
          }
        ).requestVideoFrameCallback;
        if (typeof rvfc === 'function') {
          rvfc.call(video, pumpFrames);
        } else {
          rafId = window.requestAnimationFrame(pumpFrames);
        }
      };

      video.addEventListener(
        'ended',
        () => {
          drawFrame();
          window.setTimeout(() => {
            try {
              if (recorder.state !== 'inactive') recorder.stop();
            } catch {
              finish(null);
            }
          }, 120);
        },
        { once: true },
      );

      video.addEventListener('error', () => finish(null), { once: true });

      try {
        video.currentTime = 0;
        recorder.start(250);
        drawFrame();
        pumpFrames();
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            try {
              if (recorder.state !== 'inactive') recorder.stop();
            } catch {
              // ignore
            }
            finish(null);
          });
        }
      } catch {
        finish(null);
      }
    });

    cleanup();

    if (!resultBlob || !shouldUseCompressedVideo(file.size, resultBlob.size)) {
      return fallback;
    }

    return {
      blob: resultBlob,
      compressed: true,
      mimeType: resultBlob.type || chosenMime.split(';')[0] || 'video/mp4',
    };
  } catch {
    cleanup();
    return fallback;
  }
}

export async function uploadChatVideoToStorage(params: {
  file: File | Blob;
  docId?: string;
}): Promise<{ downloadUrl: string; storagePath: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    throw new Error('Please sign in with a verified account before sending videos.');
  }
  if (!params.file || params.file.size === 0) {
    throw new Error('Selected video appears empty. Please try another clip.');
  }
  const maxRawInputBytes = 80 * 1024 * 1024;
  if (params.file.size > maxRawInputBytes) {
    const sizeMb = (params.file.size / (1024 * 1024)).toFixed(1);
    throw new Error(`Video is ${sizeMb} MB (max 80 MB). Please choose or trim a slightly shorter clip.`);
  }

  // Smart high-quality compression before uploading (reduces size without dropping clarity)
  const optimized = await compressVideoFileIfBeneficial(params.file);
  const uploadFile = optimized.blob;
  const maxBytes = 50 * 1024 * 1024;
  if (uploadFile.size > maxBytes) {
    const sizeMb = (uploadFile.size / (1024 * 1024)).toFixed(1);
    throw new Error(`Video is ${sizeMb} MB (max 50 MB). Please choose or trim a slightly shorter clip.`);
  }

  const safeId =
    (params.docId || `vid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 96) || `vid_${Date.now()}`;

  const rawName =
    params.file instanceof File && params.file.name ? params.file.name.trim() : '';
  const compressedExt = optimized.mimeType.includes('webm') ? '.webm' : '.mp4';
  const hasVideoExt = VIDEO_EXT_REGEX.test(rawName);
  const uploadFilename = optimized.compressed
    ? `${safeId}${compressedExt}`
    : hasVideoExt
      ? rawName
      : `${safeId}.mp4`;

  const requestSignTicket = async (forceRefresh: boolean) => {
    if (forceRefresh) {
      await currentUser.reload().catch(() => {});
    }
    const token = await currentUser.getIdToken(forceRefresh);
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action: 'sign-video-upload',
        folder: 'chat_videos',
        docId: safeId,
      }),
    });
    return { res, token };
  };

  // Preferred path: request a tiny signed ticket from /api/upload and stream raw binary straight to Cloudinary
  // (bypasses Vercel's 4.5 MB body limit and removes base64 overhead).
  let signResponse: Response;
  let idToken: string;
  try {
    const first = await requestSignTicket(false);
    signResponse = first.res;
    idToken = first.token;
    if (signResponse.status === 401 || signResponse.status === 403) {
      const retry = await requestSignTicket(true);
      signResponse = retry.res;
      idToken = retry.token;
    }
  } catch {
    throw new Error('Could not reach the server to upload your video. Check your connection.');
  }

  const signPayload = (await signResponse.json().catch(() => null)) as {
    ok?: boolean;
    uploadUrl?: unknown;
    apiKey?: unknown;
    publicId?: unknown;
    storagePath?: unknown;
    timestamp?: unknown;
    overwrite?: unknown;
    signature?: unknown;
    error?: unknown;
  } | null;

  if (!signResponse.ok) {
    const serverError =
      signPayload && typeof signPayload.error === 'string' ? signPayload.error.trim() : '';
    throw new Error(serverError || 'Could not prepare video upload right now.');
  }

  if (
    signPayload &&
    typeof signPayload.uploadUrl === 'string' &&
    typeof signPayload.apiKey === 'string' &&
    typeof signPayload.publicId === 'string' &&
    typeof signPayload.storagePath === 'string' &&
    typeof signPayload.signature === 'string' &&
    signPayload.uploadUrl.startsWith('https://api.cloudinary.com/')
  ) {
    const formData = new FormData();
    formData.append('file', uploadFile, uploadFilename);
    formData.append('api_key', signPayload.apiKey);
    formData.append('timestamp', String(signPayload.timestamp ?? ''));
    formData.append('public_id', signPayload.publicId);
    formData.append('overwrite', String(signPayload.overwrite ?? 'true'));
    formData.append('signature', signPayload.signature);

    let cloudRes: Response | null = null;
    try {
      cloudRes = await fetch(signPayload.uploadUrl, {
        method: 'POST',
        body: formData,
      });
    } catch {
      // If direct upload fails on mobile browser for small clips, try server proxy fallback below
      if (uploadFile.size > 3 * 1024 * 1024) {
        throw new Error('Video upload failed or lost connection. Please try again.');
      }
      cloudRes = null;
    }

    if (cloudRes) {
      const cloudJson = (await cloudRes.json().catch(() => null)) as {
        secure_url?: unknown;
        error?: { message?: unknown };
      } | null;

      if (cloudRes.ok) {
        const downloadUrl =
          typeof cloudJson?.secure_url === 'string' ? cloudJson.secure_url.trim() : '';
        if (!downloadUrl.startsWith('https://res.cloudinary.com/') || downloadUrl.length > 512) {
          throw new Error('Video hosting returned an unexpected URL.');
        }
        return {
          downloadUrl: toPlayableCloudinaryVideoUrl(downloadUrl, uploadFilename),
          storagePath: signPayload.storagePath,
        };
      }

      if (uploadFile.size > 3 * 1024 * 1024) {
        const providerMsg =
          typeof cloudJson?.error?.message === 'string'
            ? cloudJson.error.message.trim().slice(0, 180)
            : '';
        throw new Error(
          providerMsg
            ? `Video upload failed: ${providerMsg}`
            : 'Could not upload your video right now.',
        );
      }
    }
  }

  // Fallback for older servers without sign-video-upload (clips <= 3 MB only)
  if (uploadFile.size > 3 * 1024 * 1024) {
    throw new Error('Direct video upload is not available on this server yet. Redeploy to enable videos up to 50 MB.');
  }
  const rawDataUrl = await blobToPreviewDataUrl(uploadFile);
  const response = await fetch('/api/upload', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      videoDataUrl: rawDataUrl,
      folder: 'chat_videos',
      docId: safeId,
    }),
  });
  const payload = (await response.json().catch(() => null)) as {
    downloadUrl?: unknown;
    storagePath?: unknown;
    error?: unknown;
  } | null;
  if (!response.ok) {
    const serverError =
      payload && typeof payload.error === 'string' ? payload.error.trim() : '';
    throw new Error(serverError || 'Could not upload your video right now.');
  }
  const downloadUrl =
    payload && typeof payload.downloadUrl === 'string' ? payload.downloadUrl.trim() : '';
  const storagePath =
    payload && typeof payload.storagePath === 'string' ? payload.storagePath.trim() : '';
  if (!downloadUrl || !storagePath) {
    throw new Error('Video upload returned an incomplete response.');
  }
  return {
    downloadUrl: toPlayableCloudinaryVideoUrl(downloadUrl, uploadFilename),
    storagePath,
  };
}

import { auth } from '../firebase';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  computeCropSourceRect,
  computeResizedDimensions,
  formatStorageUploadError as formatStorageUploadErrorBase,
  MEDIA_LIMITS,
  validateImageFileCandidate,
} from '../utils/mediaUploadLogic';

export type StorageFolder = 'avatars' | 'covers' | 'posts' | 'statuses';

const CLOUDINARY_SAFE_BLOB_BYTES = 2.8 * 1024 * 1024; // Keeps base64 JSON under Vercel 4.5 MB limit

export interface ProcessedImageResult {
  blob: Blob;
  previewDataUrl: string;
  width: number;
  height: number;
}

export function formatStorageUploadError(error: unknown): string {
  return formatStorageUploadErrorBase(error, firebaseConfig.projectId);
}

export async function loadImageElementFromFile(file: File): Promise<{
  image: HTMLImageElement;
  objectUrl: string;
}> {
  const check = validateImageFileCandidate(file);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid image file.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not decode this image file.'));
      img.src = objectUrl;
    });
    return { image, objectUrl };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

export function blobToPreviewDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not create image preview.'));
    reader.readAsDataURL(blob);
  });
}

async function encodeCanvasUnderByteLimit(
  canvas: HTMLCanvasElement,
  initialQuality = 0.86,
  maxBytes = CLOUDINARY_SAFE_BLOB_BYTES,
): Promise<Blob> {
  const qualities = [initialQuality, 0.78, 0.68, 0.56];
  for (const quality of qualities) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), 'image/jpeg', quality),
    );
    if (blob && blob.size > 0 && blob.size <= maxBytes) {
      return blob;
    }
  }
  const fallback = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((result) => resolve(result), 'image/jpeg', 0.48),
  );
  if (!fallback || fallback.size === 0 || fallback.size > maxBytes) {
    throw new Error('Processed image is still too large to upload. Please pick a smaller image.');
  }
  return fallback;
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
  const { image, objectUrl } = await loadImageElementFromFile(params.file);
  try {
    const sourceRect = computeCropSourceRect({
      naturalWidth: image.naturalWidth || image.width,
      naturalHeight: image.naturalHeight || image.height,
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
      image,
      sourceRect.sx,
      sourceRect.sy,
      sourceRect.sWidth,
      sourceRect.sHeight,
      0,
      0,
      params.outputWidth,
      params.outputHeight,
    );

    const blob = await encodeCanvasUnderByteLimit(canvas, 0.86);
    const previewDataUrl = await blobToPreviewDataUrl(blob);
    return {
      blob,
      previewDataUrl,
      width: params.outputWidth,
      height: params.outputHeight,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function compressImageFileToBlob(
  file: File,
  maxDimension: number = MEDIA_LIMITS.POST_MAX_DIM,
): Promise<ProcessedImageResult> {
  const { image, objectUrl } = await loadImageElementFromFile(file);
  try {
    const dims = computeResizedDimensions(
      image.naturalWidth || image.width,
      image.naturalHeight || image.height,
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
    ctx.drawImage(image, 0, 0, dims.width, dims.height);

    const blob = await encodeCanvasUnderByteLimit(canvas, 0.84);
    const previewDataUrl = await blobToPreviewDataUrl(blob);
    return {
      blob,
      previewDataUrl,
      width: dims.width,
      height: dims.height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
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
  if (params.blob.size > 3 * 1024 * 1024) {
    throw new Error('Processed image is too large to upload (max 3 MB). Please choose a smaller photo.');
  }

  const safeId = params.docId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96) || `img_${Date.now()}`;
  const [idToken, imageDataUrl] = await Promise.all([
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

  return { downloadUrl, storagePath };
}

export async function deleteStorageObjectByPathOrUrl(pathOrUrl?: string | null): Promise<void> {
  if (!pathOrUrl) return;
  const trimmed = pathOrUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return;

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

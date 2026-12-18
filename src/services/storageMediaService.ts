import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes,
} from 'firebase/storage';
import { auth, storage } from '../firebase';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  computeCropSourceRect,
  computeResizedDimensions,
  formatStorageUploadError as formatStorageUploadErrorBase,
  MEDIA_LIMITS,
  validateImageFileCandidate,
} from '../utils/mediaUploadLogic';

export type StorageFolder = 'avatars' | 'covers' | 'posts' | 'statuses';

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
  maxBytes = MEDIA_LIMITS.MAX_UPLOAD_BYTES,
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
    throw new Error('Processed image is still larger than 5 MB. Please pick a smaller image.');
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
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    throw new Error('Please sign in with a verified account before uploading photos.');
  }
  const safeId = params.docId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 96) || `img_${Date.now()}`;
  const storagePath = `${params.folder}/${params.uid}/${safeId}.jpg`;
  const storageRef = ref(storage, storagePath);
  try {
    const snapshot = await uploadBytes(storageRef, params.blob, {
      contentType: 'image/jpeg',
      cacheControl: 'public, max-age=86400',
    });
    const downloadUrl = await getDownloadURL(snapshot.ref);
    return { downloadUrl, storagePath };
  } catch (error) {
    throw new Error(formatStorageUploadError(error));
  }
}

export async function deleteStorageObjectByPathOrUrl(pathOrUrl?: string | null): Promise<void> {
  if (!pathOrUrl) return;
  const trimmed = pathOrUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return;

  const isStoragePath = /^(avatars|covers|posts|statuses)\//.test(trimmed);
  const isFirebaseUrl = trimmed.includes('firebasestorage.googleapis.com') || trimmed.startsWith('gs://');
  if (!isStoragePath && !isFirebaseUrl) return;

  try {
    const targetRef = ref(storage, trimmed);
    await deleteObject(targetRef);
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (!message.includes('object-not-found')) {
      console.warn('Could not clean up Firebase Storage object:', trimmed, error);
    }
  }
}

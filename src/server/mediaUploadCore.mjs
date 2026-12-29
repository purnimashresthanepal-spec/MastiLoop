import crypto from 'node:crypto';

export const ALLOWED_UPLOAD_FOLDERS = [
  'avatars',
  'covers',
  'posts',
  'statuses',
  'voices',
  'chat_images',
  'chat_videos',
];
export const CLOUDINARY_PUBLIC_PREFIX = 'mastiloop';
export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024; // 3 MB decoded (fits under Vercel 4.5 MB body cap after base64)
export const MAX_DIRECT_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB direct-to-Cloudinary signed video upload (bypasses Vercel 4.5 MB body cap)
export const MAX_DOWNLOAD_URL_LENGTH = 512;
export const MAX_STORAGE_PATH_LENGTH = 256;

const ALLOWED_FOLDER_SET = new Set(ALLOWED_UPLOAD_FOLDERS);
const SAFE_UID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_DOC_ID_PATTERN = /^[a-zA-Z0-9_-]{1,96}$/;
const OWNED_PUBLIC_ID_PATTERN =
  /^mastiloop\/(avatars|covers|posts|statuses|voices|chat_images|chat_videos)\/([a-zA-Z0-9_-]{1,128})\/([a-zA-Z0-9_-]{1,96})$/;
const SAFE_IMAGE_ALLOWED_FORMATS =
  'jpg,jpeg,jfif,png,webp,gif,avif,bmp,tiff,tif,heic,heif,ico,jp2,jxl';
const DATA_URL_PATTERN =
  /^data:image\/(jpeg|jpg|pjpeg|jfif|png|x-png|webp|gif|avif|bmp|x-ms-bmp|tiff|tif|x-tiff|heic|heif|heic-sequence|heif-sequence|x-icon|vnd\.microsoft\.icon|jxl|jp2);base64,([A-Za-z0-9+/=\s]+)$/i;
const AUDIO_DATA_URL_PATTERN =
  /^data:audio\/(webm|ogg|mp4|x-m4a|m4a|mpeg|mp3|wav|wave)(?:;[a-zA-Z0-9=._+\s-]+)?;base64,([A-Za-z0-9+/=\s]+)$/i;
const VIDEO_DATA_URL_PATTERN =
  /^data:video\/(mp4|webm|quicktime|mov|x-m4v|m4v|ogg|ogv|3gpp|3gpp2|3g2|x-matroska|mkv|x-msvideo|avi|x-flv|flv|x-ms-wmv|wmv|mpeg|mpg|mp2t|ts|x-ms-asf|asf)(?:;[a-zA-Z0-9=._+\s-]+)?;base64,([A-Za-z0-9+/=\s]+)$/i;
const ALLOWED_CLOUDINARY_ORIGIN = 'https://res.cloudinary.com/';
const UPLOAD_RATE_WINDOW_MS = 10 * 60 * 1000;
const UPLOAD_MAX_PER_WINDOW = 45;
const uploadRateBuckets = new Map();

function checkUploadRateLimit(uid, nowMs = Date.now()) {
  if (uploadRateBuckets.size > 1000) {
    for (const [key, timestamps] of uploadRateBuckets.entries()) {
      const alive = timestamps.filter((ts) => nowMs - ts < UPLOAD_RATE_WINDOW_MS);
      if (alive.length === 0) {
        uploadRateBuckets.delete(key);
      } else if (alive.length !== timestamps.length) {
        uploadRateBuckets.set(key, alive);
      }
    }
  }
  const prev = uploadRateBuckets.get(uid) || [];
  const recent = prev.filter((ts) => nowMs - ts < UPLOAD_RATE_WINDOW_MS);
  if (recent.length >= UPLOAD_MAX_PER_WINDOW) {
    uploadRateBuckets.set(uid, recent);
    return false;
  }
  recent.push(nowMs);
  uploadRateBuckets.set(uid, recent);
  return true;
}

/**
 * @param {Record<string, string | undefined>} [env]
 */
export function getCloudinaryConfig(env = process.env) {
  const cloudName = String(env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = String(env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = String(env.CLOUDINARY_API_SECRET || '').trim();
  return {
    configured: Boolean(cloudName && apiKey && apiSecret),
    cloudName,
    apiKey,
    apiSecret,
  };
}

/**
 * @param {unknown} docId
 * @returns {string}
 */
export function sanitizeDocId(docId) {
  const cleaned = String(docId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 96);
  return cleaned || `img_${Date.now().toString(36)}`;
}

/**
 * @param {string} folder
 * @param {string} uid
 * @param {unknown} docId
 * @returns {string}
 */
export function buildCloudinaryPublicId(folder, uid, docId) {
  if (!ALLOWED_FOLDER_SET.has(folder)) {
    throw new Error('Invalid upload folder.');
  }
  if (!SAFE_UID_PATTERN.test(uid)) {
    throw new Error('Invalid user identifier.');
  }
  const safeId = sanitizeDocId(docId);
  if (!SAFE_DOC_ID_PATTERN.test(safeId)) {
    throw new Error('Invalid document identifier.');
  }
  return `${CLOUDINARY_PUBLIC_PREFIX}/${folder}/${uid}/${safeId}`;
}

/**
 * Extracts a validated Cloudinary public_id from either `cloudinary:<publicId>`
 * or a full `https://res.cloudinary.com/.../image/upload/...` URL.
 * @param {unknown} pathOrUrl
 * @returns {string | null}
 */
export function extractCloudinaryPublicId(pathOrUrl) {
  if (typeof pathOrUrl !== 'string') return null;
  const trimmed = pathOrUrl.trim();
  if (!trimmed) return null;

  let candidate = '';
  if (trimmed.startsWith('cloudinary:')) {
    candidate = trimmed.slice('cloudinary:'.length).trim();
  } else if (trimmed.startsWith(ALLOWED_CLOUDINARY_ORIGIN)) {
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch {
      return null;
    }
    const uploadMarker = parsed.pathname.includes('/video/upload/')
      ? '/video/upload/'
      : '/image/upload/';
    const idx = parsed.pathname.indexOf(uploadMarker);
    if (idx === -1) return null;
    const afterUpload = parsed.pathname.slice(idx + uploadMarker.length);
    const prefixToken = `${CLOUDINARY_PUBLIC_PREFIX}/`;
    const prefixIdx = afterUpload.indexOf(prefixToken);
    if (prefixIdx === -1) return null;
    candidate = afterUpload
      .slice(prefixIdx)
      .replace(
        /\.(jpe?g|jfif|png|webp|gif|avif|bmp|tiff?|heic|heif|ico|jxl|jp2|webm|ogg|ogv|mp4|mov|m4v|m4a|mp3|wav|3gp|3g2|mkv|avi|flv|wmv|mpeg?|ts|asf)$/i,
        '',
      );
  } else {
    return null;
  }

  if (!OWNED_PUBLIC_ID_PATTERN.test(candidate)) {
    return null;
  }
  return candidate;
}

/**
 * @param {string | null} publicId
 * @param {string} uid
 * @returns {boolean}
 */
export function isOwnedCloudinaryPublicId(publicId, uid) {
  if (!publicId || !SAFE_UID_PATTERN.test(uid)) return false;
  const match = OWNED_PUBLIC_ID_PATTERN.exec(publicId);
  if (!match) return false;
  return match[2] === uid;
}

function normalizeDeclaredImageMime(rawSubtype) {
  const s = String(rawSubtype || '').toLowerCase();
  if (s === 'jpg' || s === 'pjpeg' || s === 'jfif') return 'image/jpeg';
  if (s === 'x-png') return 'image/png';
  if (s === 'x-ms-bmp') return 'image/bmp';
  if (s === 'tif' || s === 'x-tiff') return 'image/tiff';
  if (s === 'heif' || s === 'heic-sequence' || s === 'heif-sequence') return 'image/heic';
  if (s === 'vnd.microsoft.icon') return 'image/x-icon';
  return `image/${s}`;
}

/**
 * Validates real raster image bytes by magic header instead of trusting MIME strings.
 * Explicitly excludes SVG/HTML/script payloads.
 * @param {Buffer} buffer
 * @returns {string | null}
 */
export function detectImageMimeFromBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // GIF: GIF87a / GIF89a
  const sig6 = buffer.subarray(0, 6).toString('ascii');
  if (sig6 === 'GIF87a' || sig6 === 'GIF89a') {
    return 'image/gif';
  }
  // BMP: BM
  if (buffer[0] === 0x42 && buffer[1] === 0x4d) {
    return 'image/bmp';
  }
  // TIFF: II*\0 or MM\0*
  if (
    (buffer[0] === 0x49 && buffer[1] === 0x49 && buffer[2] === 0x2a && buffer[3] === 0x00) ||
    (buffer[0] === 0x4d && buffer[1] === 0x4d && buffer[2] === 0x00 && buffer[3] === 0x2a)
  ) {
    return 'image/tiff';
  }
  // ICO: 00 00 01 00
  if (buffer[0] === 0x00 && buffer[1] === 0x00 && buffer[2] === 0x01 && buffer[3] === 0x00) {
    return 'image/x-icon';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  // JPEG XL codestream (FF 0A) or container
  if (buffer[0] === 0xff && buffer[1] === 0x0a) {
    return 'image/jxl';
  }
  // ISO BMFF (AVIF / HEIC / HEIF / JP2 / JXL): ....ftyp<brand>
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii').toLowerCase();
    if (brand === 'avif' || brand === 'avis') {
      return 'image/avif';
    }
    if (brand === 'jxl ') {
      return 'image/jxl';
    }
    if (brand === 'jp2 ') {
      return 'image/jp2';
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
      return 'image/heic';
    }
  }
  return null;
}

/**
 * @param {unknown} rawDataUrl
 * @param {number} [maxBytes]
 */
export function parseImageDataInput(rawDataUrl, maxBytes = MAX_UPLOAD_BYTES) {
  if (typeof rawDataUrl !== 'string' || !rawDataUrl.trim()) {
    return {
      ok: false,
      status: 400,
      error: 'Please select a valid photo file.',
    };
  }
  const match = DATA_URL_PATTERN.exec(rawDataUrl.trim());
  if (!match) {
    return {
      ok: false,
      status: 400,
      error: 'Unsupported image format. Please choose JPG, PNG, WebP, GIF, HEIC, AVIF, BMP, or TIFF.',
    };
  }
  const declared = normalizeDeclaredImageMime(match[1]);
  const base64Body = match[2].replace(/\s+/g, '');
  if (!base64Body) {
    return {
      ok: false,
      status: 400,
      error: 'Image data is empty.',
    };
  }

  // Reject oversized base64 before allocating full decode buffer
  const estimatedBytes = Math.ceil((base64Body.length * 3) / 4);
  if (estimatedBytes > maxBytes + 64) {
    return {
      ok: false,
      status: 413,
      error: 'Photo is too large to upload (max 3 MB). Please choose a smaller photo.',
    };
  }

  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'Could not read image data.',
    };
  }
  if (buffer.length > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: 'Photo is too large to upload (max 3 MB). Please choose a smaller photo.',
    };
  }

  const detectedMime = detectImageMimeFromBytes(buffer);
  if (!detectedMime) {
    return {
      ok: false,
      status: 400,
      error: 'The uploaded file is not a valid raster image.',
    };
  }
  if (detectedMime !== declared) {
    return {
      ok: false,
      status: 400,
      error: 'Image file content does not match its declared format.',
    };
  }

  return {
    ok: true,
    buffer,
    mimeType: detectedMime,
    normalizedDataUrl: `data:${detectedMime};base64,${buffer.toString('base64')}`,
  };
}

/**
 * Validates real audio container bytes by magic header.
 * @param {Buffer} buffer
 * @returns {'audio/webm' | 'audio/ogg' | 'audio/mp4' | 'audio/wav' | 'audio/mpeg' | null}
 */
export function detectAudioMimeFromBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // WebM / EBML: 1A 45 DF A3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return 'audio/webm';
  }
  // OGG: OggS
  if (buffer.subarray(0, 4).toString('ascii') === 'OggS') {
    return 'audio/ogg';
  }
  // MP4 / M4A: ....ftyp
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return 'audio/mp4';
  }
  // WAV: RIFF....WAVE
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return 'audio/wav';
  }
  // MP3: ID3 tag or frame sync 0xFF 0xE0+
  if (
    buffer.subarray(0, 3).toString('ascii') === 'ID3' ||
    (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
  ) {
    return 'audio/mpeg';
  }
  return null;
}

/**
 * @param {unknown} rawDataUrl
 * @param {number} [maxBytes]
 */
export function parseAudioDataInput(rawDataUrl, maxBytes = MAX_UPLOAD_BYTES) {
  if (typeof rawDataUrl !== 'string' || !rawDataUrl.trim()) {
    return {
      ok: false,
      status: 400,
      error: 'Voice recording appears empty. Please record again.',
    };
  }
  const match = AUDIO_DATA_URL_PATTERN.exec(rawDataUrl.trim());
  if (!match) {
    return {
      ok: false,
      status: 400,
      error: 'Unsupported voice recording format.',
    };
  }
  const base64Body = match[2].replace(/\s+/g, '');
  if (!base64Body) {
    return {
      ok: false,
      status: 400,
      error: 'Voice recording data is empty.',
    };
  }
  const estimatedBytes = Math.ceil((base64Body.length * 3) / 4);
  if (estimatedBytes > maxBytes + 64) {
    return {
      ok: false,
      status: 413,
      error: 'Voice note is too long (max 3 MB). Please send a shorter clip.',
    };
  }
  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length === 0 || buffer.length > maxBytes) {
    return {
      ok: false,
      status: buffer.length > maxBytes ? 413 : 400,
      error:
        buffer.length > maxBytes
          ? 'Voice note is too long (max 3 MB). Please send a shorter clip.'
          : 'Could not read voice recording data.',
    };
  }
  const detectedMime = detectAudioMimeFromBytes(buffer);
  if (!detectedMime) {
    return {
      ok: false,
      status: 400,
      error: 'The uploaded file is not a valid voice recording.',
    };
  }
  return {
    ok: true,
    buffer,
    mimeType: detectedMime,
    normalizedDataUrl: `data:${detectedMime};base64,${buffer.toString('base64')}`,
  };
}

/**
 * Validates real video container bytes by magic header.
 * Supports MP4, MOV, 3GP, 3G2, M4V, WebM, MKV, OGG/OGV, AVI, FLV, WMV/ASF, MPEG-PS, MPEG-TS.
 * @param {Buffer} buffer
 * @returns {string | null}
 */
export function detectVideoMimeFromBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // MP4 / MOV / 3GP / 3G2 / M4V: ....ftyp
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    return 'video/mp4';
  }
  // WebM / Matroska (MKV) EBML: 1A 45 DF A3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return 'video/webm';
  }
  // OGG / OGV: OggS
  if (buffer.subarray(0, 4).toString('ascii') === 'OggS') {
    return 'video/ogg';
  }
  // AVI: RIFF....AVI 
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'AVI '
  ) {
    return 'video/x-msvideo';
  }
  // FLV: FLV\x01
  if (buffer.subarray(0, 3).toString('ascii') === 'FLV') {
    return 'video/x-flv';
  }
  // WMV / ASF: 30 26 B2 75 8E 66 CF 11
  if (
    buffer[0] === 0x30 &&
    buffer[1] === 0x26 &&
    buffer[2] === 0xb2 &&
    buffer[3] === 0x75 &&
    buffer[4] === 0x8e &&
    buffer[5] === 0x66 &&
    buffer[6] === 0xcf &&
    buffer[7] === 0x11
  ) {
    return 'video/x-ms-wmv';
  }
  // MPEG-PS: 00 00 01 BA / 00 00 01 B3
  if (
    buffer[0] === 0x00 &&
    buffer[1] === 0x00 &&
    buffer[2] === 0x01 &&
    (buffer[3] === 0xba || buffer[3] === 0xb3)
  ) {
    return 'video/mpeg';
  }
  // MPEG-TS: sync byte 0x47
  if (buffer[0] === 0x47 && buffer.length >= 190 && buffer[188] === 0x47) {
    return 'video/mp2t';
  }
  return null;
}

/**
 * @param {unknown} rawDataUrl
 * @param {number} [maxBytes]
 */
export function parseVideoDataInput(rawDataUrl, maxBytes = MAX_UPLOAD_BYTES) {
  if (typeof rawDataUrl !== 'string' || !rawDataUrl.trim()) {
    return {
      ok: false,
      status: 400,
      error: 'Video file appears empty. Please select another video.',
    };
  }
  const match = VIDEO_DATA_URL_PATTERN.exec(rawDataUrl.trim());
  if (!match) {
    return {
      ok: false,
      status: 400,
      error: 'Unsupported video format. Please choose a valid video file (MP4, MOV, WebM, MKV, AVI, 3GP, WMV, etc.).',
    };
  }
  const base64Body = match[2].replace(/\s+/g, '');
  if (!base64Body) {
    return {
      ok: false,
      status: 400,
      error: 'Video data is empty.',
    };
  }
  const estimatedBytes = Math.ceil((base64Body.length * 3) / 4);
  if (estimatedBytes > maxBytes + 64) {
    return {
      ok: false,
      status: 413,
      error: 'Video is too large to send (max 3 MB). Please choose or record a shorter clip.',
    };
  }
  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length === 0 || buffer.length > maxBytes) {
    return {
      ok: false,
      status: buffer.length > maxBytes ? 413 : 400,
      error:
        buffer.length > maxBytes
          ? 'Video is too large to send (max 3 MB). Please choose or record a shorter clip.'
          : 'Could not read video data.',
    };
  }
  const detectedMime = detectVideoMimeFromBytes(buffer);
  if (!detectedMime) {
    return {
      ok: false,
      status: 400,
      error: 'The uploaded file is not a valid video file.',
    };
  }
  return {
    ok: true,
    buffer,
    mimeType: detectedMime,
    normalizedDataUrl: `data:${detectedMime};base64,${buffer.toString('base64')}`,
  };
}

/**
 * Generates Cloudinary SHA-1 signature over sorted non-empty parameter pairs.
 * @param {Record<string, string | number | boolean | undefined | null>} params
 * @param {string} apiSecret
 * @returns {string}
 */
export function signCloudinaryParams(params, apiSecret) {
  const excluded = new Set(['file', 'cloud_name', 'resource_type', 'api_key', 'signature']);
  const pairs = Object.keys(params)
    .filter((key) => {
      if (excluded.has(key)) return false;
      const value = params[key];
      return value !== undefined && value !== null && String(value) !== '';
    })
    .sort()
    .map((key) => `${key}=${String(params[key])}`);
  return crypto
    .createHash('sha1')
    .update(`${pairs.join('&')}${apiSecret}`)
    .digest('hex');
}

/**
 * Verifies a Firebase Auth ID token server-side via Identity Toolkit REST API.
 * Enforces `emailVerified === true` without requiring Admin SDK IAM privileges.
 * @param {string | undefined} authHeader
 * @param {string | undefined} firebaseApiKey
 * @param {typeof fetch} [fetchImpl]
 */
export async function verifyFirebaseIdToken(
  authHeader,
  firebaseApiKey,
  fetchImpl = fetch,
) {
  if (!authHeader || typeof authHeader !== 'string') {
    return {
      ok: false,
      status: 401,
      error: 'Please sign in before uploading photos or videos.',
    };
  }
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const idToken = match ? match[1].trim() : '';
  if (!idToken || idToken.length > 8192) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid sign-in session. Please sign in again.',
    };
  }
  if (!firebaseApiKey || typeof firebaseApiKey !== 'string') {
    return {
      ok: false,
      status: 503,
      error: 'Authentication verification is not configured on the server.',
    };
  }

  let response;
  try {
    response = await fetchImpl(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(10000),
      },
    );
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Could not verify your account right now. Please try again.',
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      status: 401,
      error: 'Your sign-in session has expired. Please sign in again.',
    };
  }

  let data;
  try {
    data = await response.json();
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Unexpected response while verifying your account.',
    };
  }

  const user = Array.isArray(data?.users) ? data.users[0] : null;
  const uid = typeof user?.localId === 'string' ? user.localId.trim() : '';
  if (!uid || !SAFE_UID_PATTERN.test(uid)) {
    return {
      ok: false,
      status: 401,
      error: 'Invalid sign-in session. Please sign in again.',
    };
  }
  if (user?.disabled === true) {
    return {
      ok: false,
      status: 403,
      error: 'This account is currently disabled.',
    };
  }
  if (user?.emailVerified !== true) {
    return {
      ok: false,
      status: 403,
      error: 'Please verify your email address before uploading photos or videos.',
    };
  }

  return {
    ok: true,
    uid,
    email: typeof user.email === 'string' ? user.email : '',
  };
}

/**
 * Shared handler used by both Express (`server.ts`) and Vercel (`api/upload.mjs`).
 * @param {{
 *   method?: string;
 *   headers?: Record<string, string | string[] | undefined>;
 *   body?: Record<string, unknown> | null;
 *   env?: Record<string, string | undefined>;
 *   firebaseApiKey?: string;
 *   fetchImpl?: typeof fetch;
 *   nowMs?: number;
 * }} params
 * @returns {Promise<{ status: number; json: Record<string, unknown> | null }>}
 */
export async function handleUploadRequest({
  method,
  headers = {},
  body = null,
  env = process.env,
  firebaseApiKey,
  fetchImpl = fetch,
  nowMs = Date.now(),
}) {
  const upperMethod = String(method || '').toUpperCase();
  if (upperMethod === 'OPTIONS') {
    return { status: 204, json: null };
  }
  if (upperMethod !== 'POST' && upperMethod !== 'DELETE') {
    return { status: 405, json: { error: 'Method not allowed.' } };
  }

  const rawAuthHeader =
    headers.authorization ?? headers.Authorization ?? '';
  const authHeader = Array.isArray(rawAuthHeader) ? rawAuthHeader[0] : String(rawAuthHeader || '');

  const authCheck = await verifyFirebaseIdToken(authHeader, firebaseApiKey, fetchImpl);
  if (!authCheck.ok) {
    return { status: authCheck.status, json: { error: authCheck.error } };
  }
  if (!checkUploadRateLimit(authCheck.uid, nowMs)) {
    return {
      status: 429,
      json: { error: 'Too many upload requests right now. Please wait a few minutes and try again.' },
    };
  }

  const cfg = getCloudinaryConfig(env);
  if (!cfg.configured) {
    return {
      status: 503,
      json: {
        code: 'cloudinary-not-configured',
        error:
          'Free photo hosting is not configured yet. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your server environment variables.',
      },
    };
  }

  const safeBody = body && typeof body === 'object' ? body : {};
  const timestamp = Math.floor(nowMs / 1000);

  if (upperMethod === 'DELETE') {
    const rawTarget = safeBody.storagePath ?? safeBody.url ?? safeBody.pathOrUrl;
    const publicId = extractCloudinaryPublicId(rawTarget);
    if (!publicId || !isOwnedCloudinaryPublicId(publicId, authCheck.uid)) {
      return {
        status: 403,
        json: { error: 'You can only delete your own uploaded photos.' },
      };
    }

    const destroyParams = {
      invalidate: 'true',
      public_id: publicId,
      timestamp,
    };
    const signature = signCloudinaryParams(destroyParams, cfg.apiSecret);
    const form = new URLSearchParams({
      public_id: publicId,
      timestamp: String(timestamp),
      invalidate: 'true',
      api_key: cfg.apiKey,
      signature,
    });

    const isVideoResourceDestroy =
      publicId.startsWith(`${CLOUDINARY_PUBLIC_PREFIX}/voices/`) ||
      publicId.startsWith(`${CLOUDINARY_PUBLIC_PREFIX}/chat_videos/`);
    const destroyResourceType = isVideoResourceDestroy ? 'video' : 'image';

    let response;
    try {
      response = await fetchImpl(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/${destroyResourceType}/destroy`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: form.toString(),
          signal: AbortSignal.timeout(15000),
        },
      );
    } catch {
      return { status: 502, json: { error: 'Could not reach photo storage to remove this photo.' } };
    }

    if (!response.ok) {
      return { status: 502, json: { error: 'Failed to delete photo from storage.' } };
    }

    let resultJson = null;
    try {
      resultJson = await response.json();
    } catch {
      resultJson = null;
    }
    const resultStatus = String(resultJson?.result || '').toLowerCase();
    return {
      status: 200,
      json: { ok: true, deleted: resultStatus === 'ok' },
    };
  }

  // POST signed direct image upload ticket (allows HEIC/HEIF/AVIF/TIFF/GIF/BMP and large photos up to 15 MB with server-enforced raster allowlist)
  if (safeBody.action === 'sign-image-upload') {
    const folder = String(safeBody.folder || '').trim();
    const allowedImageFolders = new Set(['avatars', 'covers', 'posts', 'statuses', 'chat_images']);
    if (!allowedImageFolders.has(folder)) {
      return {
        status: 400,
        json: { error: 'Direct image signing is only allowed for image uploads.' },
      };
    }
    let publicId;
    try {
      publicId = buildCloudinaryPublicId(folder, authCheck.uid, safeBody.docId);
    } catch (err) {
      return {
        status: 400,
        json: { error: err instanceof Error ? err.message : 'Invalid upload parameters.' },
      };
    }
    const storagePath = `cloudinary:${publicId}`;
    if (storagePath.length > MAX_STORAGE_PATH_LENGTH) {
      return { status: 400, json: { error: 'Upload identifier is too long.' } };
    }
    const signParams = {
      allowed_formats: SAFE_IMAGE_ALLOWED_FORMATS,
      overwrite: 'true',
      public_id: publicId,
      timestamp,
    };
    const signature = signCloudinaryParams(signParams, cfg.apiSecret);
    return {
      status: 200,
      json: {
        ok: true,
        uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`,
        apiKey: cfg.apiKey,
        cloudName: cfg.cloudName,
        publicId,
        storagePath,
        timestamp,
        overwrite: 'true',
        allowedFormats: SAFE_IMAGE_ALLOWED_FORMATS,
        signature,
        maxBytes: 15 * 1024 * 1024,
      },
    };
  }

  // POST signed direct video upload ticket (bypasses Vercel 4.5 MB body limit so videos up to 50 MB upload directly to Cloudinary)
  if (safeBody.action === 'sign-video-upload') {
    const folder = String(safeBody.folder || 'chat_videos').trim();
    if (folder !== 'chat_videos') {
      return {
        status: 400,
        json: { error: 'Direct video signing is only allowed for video uploads.' },
      };
    }
    let publicId;
    try {
      publicId = buildCloudinaryPublicId(folder, authCheck.uid, safeBody.docId);
    } catch (err) {
      return {
        status: 400,
        json: { error: err instanceof Error ? err.message : 'Invalid upload parameters.' },
      };
    }
    const storagePath = `cloudinary:${publicId}`;
    if (storagePath.length > MAX_STORAGE_PATH_LENGTH) {
      return { status: 400, json: { error: 'Upload identifier is too long.' } };
    }
    const signParams = {
      overwrite: 'true',
      public_id: publicId,
      timestamp,
    };
    const signature = signCloudinaryParams(signParams, cfg.apiSecret);
    return {
      status: 200,
      json: {
        ok: true,
        uploadUrl: `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/video/upload`,
        apiKey: cfg.apiKey,
        cloudName: cfg.cloudName,
        publicId,
        storagePath,
        timestamp,
        overwrite: 'true',
        signature,
        maxBytes: MAX_DIRECT_VIDEO_BYTES,
      },
    };
  }

  // POST upload
  const folder = String(safeBody.folder || '').trim();
  if (!ALLOWED_FOLDER_SET.has(folder)) {
    return {
      status: 400,
      json: { error: 'Invalid upload destination folder.' },
    };
  }

  const isVoiceUpload = folder === 'voices';
  const isChatVideoUpload = folder === 'chat_videos';
  const parsedMedia = isVoiceUpload
    ? parseAudioDataInput(safeBody.audioDataUrl ?? safeBody.imageDataUrl ?? safeBody.mediaDataUrl)
    : isChatVideoUpload
      ? parseVideoDataInput(safeBody.videoDataUrl ?? safeBody.mediaDataUrl)
      : parseImageDataInput(safeBody.imageDataUrl ?? safeBody.image);
  if (!parsedMedia.ok) {
    return { status: parsedMedia.status, json: { error: parsedMedia.error } };
  }

  let publicId;
  try {
    // Always bind path owner to the verified token UID, never client-supplied uid.
    publicId = buildCloudinaryPublicId(folder, authCheck.uid, safeBody.docId);
  } catch (err) {
    return {
      status: 400,
      json: { error: err instanceof Error ? err.message : 'Invalid upload parameters.' },
    };
  }

  const storagePath = `cloudinary:${publicId}`;
  if (storagePath.length > MAX_STORAGE_PATH_LENGTH) {
    return {
      status: 400,
      json: { error: 'Upload identifier is too long.' },
    };
  }

  const signParams = {
    overwrite: 'true',
    public_id: publicId,
    timestamp,
  };
  const signature = signCloudinaryParams(signParams, cfg.apiSecret);
  const form = new URLSearchParams({
    file: parsedMedia.normalizedDataUrl,
    api_key: cfg.apiKey,
    timestamp: String(timestamp),
    public_id: publicId,
    overwrite: 'true',
    signature,
  });

  const resourceType = isVoiceUpload || isChatVideoUpload ? 'video' : 'image';
  let response;
  try {
    response = await fetchImpl(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/${resourceType}/upload`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: AbortSignal.timeout(20000),
      },
    );
  } catch {
    return {
      status: 502,
      json: { error: 'Photo upload timed out. Please check your connection and try again.' },
    };
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      return {
        status: 502,
        json: {
          error:
            'Photo hosting credentials were rejected. Please double-check your Cloudinary Cloud name, API Key, and API Secret.',
        },
      };
    }
    return {
      status: 502,
      json: {
        error: 'Photo hosting could not save your media right now. Please try again.',
      },
    };
  }

  const secureUrl = typeof payload?.secure_url === 'string' ? payload.secure_url.trim() : '';
  if (!secureUrl.startsWith(ALLOWED_CLOUDINARY_ORIGIN) || secureUrl.length > MAX_DOWNLOAD_URL_LENGTH) {
    return {
      status: 502,
      json: { error: 'Photo hosting returned an unexpected image URL.' },
    };
  }

  return {
    status: 200,
    json: {
      ok: true,
      downloadUrl: secureUrl,
      storagePath,
    },
  };
}

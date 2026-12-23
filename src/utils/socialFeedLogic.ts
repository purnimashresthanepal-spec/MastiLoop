import type {
  ImageStatus,
  PostComment,
  PostVisibility,
  SocialPost,
  StatusGroup,
} from '../types';

export const STATUS_LIFETIME_MS = 24 * 60 * 60 * 1000;

// Boundary constants synchronized with firebase-blueprint.json & firestore.rules
export const SOCIAL_LIMITS = {
  POST_CAPTION_MAX: 500,
  STATUS_CAPTION_MAX: 160,
  COMMENT_TEXT_MIN: 1,
  COMMENT_TEXT_MAX: 400,
  AUTHOR_NAME_MAX: 28,
  REGION_LABEL_MAX: 64,
  IMAGE_URL_MAX: 512,
  STORAGE_PATH_MAX: 256,
  FEED_PAGE_SIZE: 6,
  STATUS_LIST_LIMIT: 30,
  COMMENTS_PAGE_SIZE: 30,
} as const;

export const MAX_POST_VIDEO_BYTES = 50 * 1024 * 1024;

export function isVideoPostMedia(url?: string | null, storagePath?: string | null): boolean {
  const path = (storagePath ?? '').toLowerCase();
  if (path.includes('chat_videos/')) return true;
  const src = (url ?? '').trim();
  if (!src) return false;
  if (/^data:video\//i.test(src)) return true;
  if (src.toLowerCase().includes('/video/upload/')) return true;
  return /\.(mp4|webm|mov|m4v|3gp)(\?|#|$)/i.test(src);
}


export function clampSocialText(raw: string | undefined | null, maxLength: number): string {
  return (raw ?? '').trim().slice(0, maxLength);
}

export function validatePostCaption(
  caption: string,
  hasImage: boolean,
): { valid: boolean; normalized: string; error?: string } {
  const normalized = caption.trim();
  if (!hasImage && !normalized) {
    return { valid: false, normalized: '', error: 'Please select a photo or write a caption.' };
  }
  if (!hasImage) {
    return { valid: false, normalized, error: 'Please select an image from your device to share.' };
  }
  if (normalized.length > SOCIAL_LIMITS.POST_CAPTION_MAX) {
    return {
      valid: false,
      normalized: normalized.slice(0, SOCIAL_LIMITS.POST_CAPTION_MAX),
      error: `Caption must be ${SOCIAL_LIMITS.POST_CAPTION_MAX} characters or fewer.`,
    };
  }
  return { valid: true, normalized };
}

export function validateStatusCaption(caption: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = caption.trim();
  if (normalized.length > SOCIAL_LIMITS.STATUS_CAPTION_MAX) {
    return {
      valid: false,
      normalized: normalized.slice(0, SOCIAL_LIMITS.STATUS_CAPTION_MAX),
      error: `Status caption must be ${SOCIAL_LIMITS.STATUS_CAPTION_MAX} characters or fewer.`,
    };
  }
  return { valid: true, normalized };
}

export function validateCommentText(text: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = text.trim();
  if (normalized.length < SOCIAL_LIMITS.COMMENT_TEXT_MIN) {
    return { valid: false, normalized: '', error: 'Write a comment before posting.' };
  }
  if (normalized.length > SOCIAL_LIMITS.COMMENT_TEXT_MAX) {
    return {
      valid: false,
      normalized: normalized.slice(0, SOCIAL_LIMITS.COMMENT_TEXT_MAX),
      error: `Comment must be ${SOCIAL_LIMITS.COMMENT_TEXT_MAX} characters or fewer.`,
    };
  }
  return { valid: true, normalized };
}

export function formatRelativeTime(timestampMs: number, nowMs = Date.now()): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return 'Just now';
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  try {
    return new Date(timestampMs).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'Earlier';
  }
}

export function isStatusExpired(expiresAtMs: number, nowMs = Date.now()): boolean {
  if (!Number.isFinite(expiresAtMs)) return true;
  return expiresAtMs <= nowMs;
}

export function canViewerSeeContent(params: {
  authorUid: string;
  visibility: PostVisibility;
  selfUid?: string;
  friendUidSet: Set<string>;
  blockedUidSet: Set<string>;
}): boolean {
  const { authorUid, visibility, selfUid, friendUidSet, blockedUidSet } = params;
  if (blockedUidSet.has(authorUid)) return false;
  if (selfUid && authorUid === selfUid) return true;
  if (visibility === 'public') return true;
  return friendUidSet.has(authorUid);
}

export function filterAndSortPosts(
  posts: SocialPost[],
  params: {
    selfUid?: string;
    friendUids: string[];
    blockedIds: string[];
  },
): SocialPost[] {
  const friendUidSet = new Set(params.friendUids);
  const blockedUidSet = new Set(params.blockedIds);
  const deduped = new Map<string, SocialPost>();

  for (const post of posts) {
    if (
      !canViewerSeeContent({
        authorUid: post.authorUid,
        visibility: post.visibility,
        selfUid: params.selfUid,
        friendUidSet,
        blockedUidSet,
      })
    ) {
      continue;
    }
    const existing = deduped.get(post.id);
    if (!existing || post.createdAtMs >= existing.createdAtMs) {
      deduped.set(post.id, post);
    }
  }

  return Array.from(deduped.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export function filterAndGroupActiveStatuses(
  statuses: ImageStatus[],
  params: {
    selfUid?: string;
    friendUids: string[];
    blockedIds: string[];
    viewedStatusIds?: Set<string>;
    nowMs?: number;
  },
): StatusGroup[] {
  const nowMs = params.nowMs ?? Date.now();
  const friendUidSet = new Set(params.friendUids);
  const blockedUidSet = new Set(params.blockedIds);
  const viewedSet = params.viewedStatusIds ?? new Set<string>();
  const byAuthor = new Map<string, ImageStatus[]>();

  for (const status of statuses) {
    if (isStatusExpired(status.expiresAtMs, nowMs)) continue;
    if (
      !canViewerSeeContent({
        authorUid: status.authorUid,
        visibility: status.visibility,
        selfUid: params.selfUid,
        friendUidSet,
        blockedUidSet,
      })
    ) {
      continue;
    }
    const list = byAuthor.get(status.authorUid) ?? [];
    if (!list.some((item) => item.id === status.id)) {
      list.push(status);
    }
    byAuthor.set(status.authorUid, list);
  }

  const groups: StatusGroup[] = [];
  for (const [authorUid, items] of byAuthor.entries()) {
    const sorted = [...items].sort((a, b) => a.createdAtMs - b.createdAtMs);
    const latest = sorted[sorted.length - 1];
    const hasUnviewed = sorted.some(
      (item) => item.authorUid !== params.selfUid && !viewedSet.has(item.id),
    );
    groups.push({
      authorUid,
      authorName: latest.authorName,
      authorInitials: latest.authorInitials,
      avatarColor: latest.avatarColor,
      authorPhotoURL: latest.authorPhotoURL,
      statuses: sorted,
      latestCreatedAtMs: latest.createdAtMs,
      hasUnviewed,
    });
  }

  return groups.sort((a, b) => {
    if (params.selfUid && a.authorUid === params.selfUid) return -1;
    if (params.selfUid && b.authorUid === params.selfUid) return 1;
    if (a.hasUnviewed !== b.hasUnviewed) return a.hasUnviewed ? -1 : 1;
    return b.latestCreatedAtMs - a.latestCreatedAtMs;
  });
}

export const THUMBNAIL_TAG_REGEX = /\s*\[\[thumb:(https?:\/\/[^\s\]"'<>]+)\]\]/i;

export function extractThumbnailFromCaption(caption: string | undefined | null): {
  cleanCaption: string;
  thumbnailUrl: string | null;
} {
  const raw = (caption ?? '').trim();
  if (!raw) return { cleanCaption: '', thumbnailUrl: null };
  const match = raw.match(THUMBNAIL_TAG_REGEX);
  if (!match) return { cleanCaption: raw, thumbnailUrl: null };
  const thumbnailUrl = match[1].trim();
  const cleanCaption = raw.replace(THUMBNAIL_TAG_REGEX, ' ').replace(/\s{2,}/g, ' ').trim();
  return {
    cleanCaption,
    thumbnailUrl: /^https?:\/\//i.test(thumbnailUrl) ? thumbnailUrl : null,
  };
}

export function appendThumbnailTagToCaption(
  caption: string,
  thumbnailUrl: string | null | undefined,
  maxLength: number = SOCIAL_LIMITS.POST_CAPTION_MAX,
): string {
  const base = extractThumbnailFromCaption(caption).cleanCaption;
  const cleanUrl = (thumbnailUrl ?? '').trim();
  if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
    return base.slice(0, maxLength);
  }
  const tag = ` [[thumb:${cleanUrl}]]`;
  if (tag.length >= maxLength) {
    return base.slice(0, maxLength);
  }
  const maxBaseLen = Math.max(0, maxLength - tag.length);
  const trimmedBase = base.slice(0, maxBaseLen).trimEnd();
  return `${trimmedBase}${tag}`.trim();
}

function stripShareSnippetMetadata(caption: string): string {
  return extractThumbnailFromCaption(caption)
    .cleanCaption
    .replace(/(?:^|\s*[·|•\-–—]?\s*)♪\s*([^\n]+)$/, '')
    .trim();
}

export function buildPostShareChatMessage(
  post: Pick<SocialPost, 'authorName' | 'caption'>,
  shareUrl?: string,
): string {
  const snippet = stripShareSnippetMetadata(post.caption);
  const base = snippet
    ? `Shared a photo post from ${post.authorName}: "${snippet.slice(0, 140)}${snippet.length > 140 ? '…' : ''}"`
    : `Shared a photo post from ${post.authorName} on MastiLoop`;
  const cleanUrl = (shareUrl ?? '').trim();
  const combined = cleanUrl ? `${base}\n${cleanUrl}` : base;
  return combined.slice(0, 480);
}

export function sortPostComments(comments: PostComment[]): PostComment[] {
  return [...comments].sort((a, b) => a.createdAtMs - b.createdAtMs);
}

export const SAVED_POSTS_STORAGE_KEY = 'mastiloop_saved_posts_v1';
export const STORY_AUTO_ADVANCE_MS = 6000;
export const STORY_QUICK_REACTIONS = ['❤️', '🔥', '😂', '😍', '👏', '😮'] as const;

export function parseSavedPostIds(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const unique = new Set<string>();
    for (const item of parsed) {
      if (typeof item === 'string' && item.trim()) {
        unique.add(item.trim());
      }
    }
    return Array.from(unique).slice(0, 200);
  } catch {
    return [];
  }
}

export function toggleSavedPostId(currentIds: string[], postId: string): string[] {
  const clean = postId.trim();
  if (!clean) return currentIds;
  if (currentIds.includes(clean)) {
    return currentIds.filter((id) => id !== clean);
  }
  return [clean, ...currentIds].slice(0, 200);
}

export function buildStoryReplyChatMessage(params: {
  text: string;
  isReaction?: boolean;
}): string {
  const clean = params.text.trim();
  if (!clean) return '';
  const message = params.isReaction
    ? `Reacted ${clean} to your story`
    : `Replied to your story: "${clean.slice(0, 320)}"`;
  return message.slice(0, 400);
}

export function filterReelPosts(posts: SocialPost[]): SocialPost[] {
  return [...posts]
    .filter((post) => isVideoPostMedia(post.imageUrl, post.storagePath))
    .sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export function buildReelShareChatMessage(
  post: Pick<SocialPost, 'authorName' | 'caption'>,
  shareUrl?: string,
): string {
  const snippet = stripShareSnippetMetadata(post.caption);
  const base = snippet
    ? `Shared a Reel from ${post.authorName}: "${snippet.slice(0, 140)}${snippet.length > 140 ? '…' : ''}"`
    : `Shared a Reel from ${post.authorName} on MastiLoop`;
  const cleanUrl = (shareUrl ?? '').trim();
  const combined = cleanUrl ? `${base}\n${cleanUrl}` : base;
  return combined.slice(0, 480);
}

export function parseSharedPostLinkFromText(text: string | undefined | null): {
  postId: string;
  isReel: boolean;
  url: string;
  displayText: string;
} | null {
  const raw = (text ?? '').trim();
  if (!raw) return null;
  const urlMatch = raw.match(/https?:\/\/[^\s"'<>]+(?:\?|&)(reel|post)=([A-Za-z0-9._%-]+)/i);
  if (!urlMatch) return null;
  const url = urlMatch[0];
  const isReel = urlMatch[1].toLowerCase() === 'reel';
  let postId = urlMatch[2];
  try {
    postId = decodeURIComponent(postId);
  } catch {
    // Keep raw token if malformed percent-encoding
  }
  const displayText = raw.replace(url, '').replace(/\s+\n/g, '\n').trim();
  return { postId, isReel, url, displayText };
}

const CLOUDINARY_VIDEO_UPLOAD_REGEX =
  /^(https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\/)(.+)$/i;

/**
 * Ensures Cloudinary video URLs deliver browser-safe H.264/MP4 streams so iPhone .MOV / HEVC
 * recordings do not render as a black screen on Chrome, Android, or Windows browsers.
 * Leaves local blob:, data:, and non-Cloudinary URLs untouched.
 */
export function getPlayableVideoUrl(url?: string | null): string {
  const src = (url ?? '').trim();
  if (!src || /^(blob:|data:)/i.test(src)) return src;
  const match = src.match(CLOUDINARY_VIDEO_UPLOAD_REGEX);
  if (!match) return src;
  const [, prefix, rest] = match;
  const firstSegment = rest.split('/')[0] ?? '';
  if (!/^v\d+$/i.test(firstSegment) && /(^|,)(f|vc|q|so|w|h|c|e|br)_/i.test(firstSegment)) {
    return src;
  }
  const [pathPart, suffix = ''] = rest.split(/([?#].*)/, 2);
  const normalizedPath = pathPart.replace(/\.(mov|hevc|qt|3gp|3g2|m4v|mkv)$/i, '.mp4');
  return `${prefix}f_mp4,vc_h264,q_auto/${normalizedPath}${suffix}`;
}

/**
 * Generates a crisp non-black JPEG poster frame URL directly from a Cloudinary video URL
 * using Cloudinary's smart offset (`so_auto`). Returns null for blob:/data:/non-Cloudinary URLs.
 */
export function getCloudinaryVideoPosterUrl(url?: string | null): string | null {
  const src = (url ?? '').trim();
  if (!src || /^(blob:|data:)/i.test(src)) return null;
  const match = src.match(CLOUDINARY_VIDEO_UPLOAD_REGEX);
  if (!match) return null;
  const [, prefix, rest] = match;
  const [pathOnly] = rest.split(/[?#]/, 1);
  const vIdx = pathOnly.search(/(?:^|\/)v\d+\//);
  const mIdx = pathOnly.indexOf('mastiloop/');
  let targetPath = pathOnly;
  if (vIdx !== -1) {
    targetPath = pathOnly.slice(vIdx).replace(/^\//, '');
  } else if (mIdx !== -1) {
    targetPath = pathOnly.slice(mIdx);
  }
  const jpgPath = `${targetPath.replace(/\.(mp4|webm|mov|m4v|3gp|3g2|hevc|qt|mkv|ogg)$/i, '')}.jpg`;
  return `${prefix}so_auto,f_jpg,q_auto,w_720/${jpgPath}`;
}

/**
 * Detects blank / solid-black video frames captured before a decoder outputs a real image
 * so the app never saves a pure-black thumbnail poster.
 */
export function isLikelyBlackVideoFrame(pixels: Uint8ClampedArray | number[]): boolean {
  if (!pixels || pixels.length < 4) return true;
  const totalPixels = Math.floor(pixels.length / 4);
  if (totalPixels === 0) return true;
  const step = Math.max(1, Math.floor(totalPixels / 256));
  let sumLuma = 0;
  let maxLuma = 0;
  let sampled = 0;
  let opaqueCount = 0;
  for (let i = 0; i < totalPixels; i += step) {
    const idx = i * 4;
    const r = pixels[idx] ?? 0;
    const g = pixels[idx + 1] ?? 0;
    const b = pixels[idx + 2] ?? 0;
    const a = pixels[idx + 3] ?? 255;
    if (a > 16) opaqueCount += 1;
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    sumLuma += luma;
    if (luma > maxLuma) maxLuma = luma;
    sampled += 1;
  }
  if (opaqueCount === 0) return true;
  const avgLuma = sumLuma / Math.max(1, sampled);
  return avgLuma < 8 && maxLuma < 18;
}

/**
 * Inspects the leading bytes of a video file (first ~256 KB) to detect container MIME type
 * and common video codecs (e.g., HEVC/H.265 from Samsung/iPhone cameras) without decoding.
 */
export function detectVideoCodecFromBytes(bytes: Uint8Array): {
  containerMime: string;
  codecLabel: string;
  isHevc: boolean;
} {
  if (!bytes || bytes.length < 12) {
    return { containerMime: 'video/mp4', codecLabel: 'Video', isHevc: false };
  }
  const isEbml =
    bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  const scanLen = Math.min(bytes.length, 262_144);
  let text = '';
  for (let i = 0; i < scanLen; i += 1) {
    const c = bytes[i];
    text += c >= 32 && c <= 126 ? String.fromCharCode(c) : ' ';
  }

  if (isEbml) {
    if (text.includes('V_VP9')) {
      return { containerMime: 'video/webm', codecLabel: 'VP9 (WebM)', isHevc: false };
    }
    if (text.includes('V_AV1')) {
      return { containerMime: 'video/webm', codecLabel: 'AV1 (WebM)', isHevc: false };
    }
    return { containerMime: 'video/webm', codecLabel: 'WebM', isHevc: false };
  }

  if (/\b(hvc1|hev1|dvh1|dvhe)\b/.test(text) || text.includes('hvc1') || text.includes('hev1')) {
    return { containerMime: 'video/mp4', codecLabel: 'HEVC (H.265)', isHevc: true };
  }
  if (text.includes('av01')) {
    return { containerMime: 'video/mp4', codecLabel: 'AV1 (MP4)', isHevc: false };
  }
  if (text.includes('vp09')) {
    return { containerMime: 'video/webm', codecLabel: 'VP9', isHevc: false };
  }
  if (text.includes('avc1') || text.includes('avc3')) {
    return { containerMime: 'video/mp4', codecLabel: 'H.264 (MP4)', isHevc: false };
  }
  if (text.slice(4, 16).includes('ftyp')) {
    return { containerMime: 'video/mp4', codecLabel: 'MP4', isHevc: false };
  }
  return { containerMime: 'video/mp4', codecLabel: 'Video', isHevc: false };
}

export interface ViewportPostRect {
  id: string;
  top: number;
  bottom: number;
}

/**
 * Selects the single feed post most in focus inside the viewport for autoplay.
 * Supports tall mobile videos by considering either >=45% of the card visible OR
 * >=45% of the viewport filled by the card, preferring the card closest to viewport center.
 */
export function selectActiveViewportPostId(
  items: ViewportPostRect[],
  viewportHeight: number,
  minRatio = 0.45,
): string | null {
  if (!Number.isFinite(viewportHeight) || viewportHeight <= 0 || items.length === 0) {
    return null;
  }

  const vpCenter = viewportHeight / 2;
  let bestId: string | null = null;
  let bestScore = -Infinity;

  for (const item of items) {
    const height = item.bottom - item.top;
    if (height <= 0) continue;

    const visibleTop = Math.max(item.top, 0);
    const visibleBottom = Math.min(item.bottom, viewportHeight);
    const visibleHeight = Math.max(0, visibleBottom - visibleTop);
    if (visibleHeight <= 0) continue;

    const elementRatio = visibleHeight / height;
    const viewportRatio = visibleHeight / viewportHeight;
    if (elementRatio < minRatio && viewportRatio < minRatio) continue;

    const cardCenter = (item.top + item.bottom) / 2;
    const centerDistance = Math.abs(cardCenter - vpCenter) / viewportHeight;
    // Center proximity dominates so swiping from video A -> photo -> video B switches cleanly
    const score = Math.max(elementRatio, viewportRatio) * 0.45 - centerDistance;

    if (score > bestScore) {
      bestScore = score;
      bestId = item.id;
    }
  }

  return bestId;
}

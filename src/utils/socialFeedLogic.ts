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

export const MAX_POST_VIDEO_BYTES = 3 * 1024 * 1024;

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

export function buildPostShareChatMessage(post: Pick<SocialPost, 'authorName' | 'caption'>): string {
  const snippet = post.caption.trim();
  const base = snippet
    ? `Shared a photo post from ${post.authorName}: "${snippet.slice(0, 140)}${snippet.length > 140 ? '…' : ''}"`
    : `Shared a photo post from ${post.authorName} on MastiLoop`;
  return base.slice(0, 400);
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

export function buildReelShareChatMessage(post: Pick<SocialPost, 'authorName' | 'caption'>): string {
  const snippet = post.caption.trim();
  const base = snippet
    ? `Shared a Reel from ${post.authorName}: "${snippet.slice(0, 140)}${snippet.length > 140 ? '…' : ''}"`
    : `Shared a Reel from ${post.authorName} on MastiLoop`;
  return base.slice(0, 400);
}


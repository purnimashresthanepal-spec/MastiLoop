import type { Person, UserNotification, UserNotificationType } from '../types';

// Boundary constants synchronized with firebase-blueprint.json & firestore.rules
export const NOTIFICATION_LIMITS = {
  ID_MAX: 128,
  ACTOR_NAME_MAX: 28,
  ACTOR_INITIALS_MAX: 4,
  TARGET_ID_MAX: 128,
  PREVIEW_URL_MAX: 512,
  SNIPPET_MAX: 140,
  LIST_LIMIT: 35,
  MAX_FRIEND_POST_FANOUT: 20,
  MAX_MENTIONS_PER_ITEM: 10,
} as const;

export const NOTIFICATION_TYPES: readonly UserNotificationType[] = [
  'post_like',
  'post_comment',
  'friend_request',
  'friend_accept',
  'friend_post',
  'post_mention',
  'story_mention',
  'room_invite',
] as const;

const HIDDEN_TAG_REGEX = /\[\[(?:thumb|mus|nomusbadge|aud|lyr)[^\]]*\]\]/gi;
const MENTION_REGEX = /(?:^|[^a-zA-Z0-9_.])@([a-z0-9_]{3,24})\b/gi;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function stripCaptionMetadataTags(raw: string | undefined | null): string {
  return (raw ?? '')
    .replace(HIDDEN_TAG_REGEX, ' ')
    .replace(/(?:^|\s*[·|•\-–—]?\s*)♪\s*([^\n]+)$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function clampNotificationSnippet(
  raw: string | undefined | null,
  maxLen: number = NOTIFICATION_LIMITS.SNIPPET_MAX,
): string {
  const clean = stripCaptionMetadataTags(raw).replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

export function sanitizeNotificationId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, NOTIFICATION_LIMITS.ID_MAX);
  return cleaned && SAFE_ID_REGEX.test(cleaned)
    ? cleaned
    : `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function buildDeterministicNotificationId(
  type: UserNotificationType,
  targetId: string,
  actorUid: string,
): string {
  if (type === 'post_like') {
    return sanitizeNotificationId(`like_${targetId}_${actorUid}`);
  }
  if (type === 'friend_request') {
    return sanitizeNotificationId(`freq_${actorUid}_${targetId}`);
  }
  if (type === 'friend_accept') {
    return sanitizeNotificationId(`facc_${actorUid}_${targetId}`);
  }
  if (type === 'room_invite') {
    const suffix = Date.now().toString(36);
    return sanitizeNotificationId(`rinv_${targetId}_${actorUid.slice(0, 8)}_${suffix}`);
  }
  const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  return sanitizeNotificationId(`${type}_${actorUid.slice(0, 8)}_${suffix}`);
}

/**
 * Extracts unique lowercase @username tokens (3..24 chars [a-z0-9_]) from captions or comments,
 * ignoring email addresses and hidden [[...]] metadata tags.
 */
export function extractMentionUsernames(text: string | undefined | null): string[] {
  const cleaned = stripCaptionMetadataTags(text);
  if (!cleaned || !cleaned.includes('@')) return [];

  const unique = new Set<string>();
  MENTION_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MENTION_REGEX.exec(cleaned)) !== null) {
    const username = (match[1] ?? '').toLowerCase().trim();
    if (username.length >= 3 && username.length <= 24) {
      unique.add(username);
    }
    if (unique.size >= NOTIFICATION_LIMITS.MAX_MENTIONS_PER_ITEM) break;
  }
  return Array.from(unique);
}

/**
 * Resolves @username mentions in text to matching people, excluding self and duplicates.
 */
export function resolveMentionedPeople(
  text: string | undefined | null,
  people: Pick<Person, 'id' | 'uid' | 'username' | 'name' | 'isFriend'>[],
  selfUid?: string,
): Pick<Person, 'id' | 'uid' | 'username' | 'name' | 'isFriend'>[] {
  const usernames = extractMentionUsernames(text);
  if (usernames.length === 0 || people.length === 0) return [];

  const byUsername = new Map<string, Pick<Person, 'id' | 'uid' | 'username' | 'name' | 'isFriend'>>();
  for (const person of people) {
    const u = (person.username ?? '').toLowerCase().trim();
    if (u) byUsername.set(u, person);
  }

  const seenUids = new Set<string>();
  const resolved: Pick<Person, 'id' | 'uid' | 'username' | 'name' | 'isFriend'>[] = [];
  for (const username of usernames) {
    const match = byUsername.get(username);
    if (!match) continue;
    const uid = match.uid ?? match.id;
    if (!uid || (selfUid && uid === selfUid) || seenUids.has(uid)) continue;
    seenUids.add(uid);
    resolved.push(match);
  }
  return resolved;
}

/**
 * Toggles a @username mention inside a caption while respecting Firestore max length bounds.
 */
export function toggleMentionInCaption(
  caption: string,
  rawUsername: string,
  maxLength: number,
): string {
  const username = rawUsername.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24);
  if (username.length < 3) return caption;
  const token = `@${username}`;
  const existing = extractMentionUsernames(caption);
  if (existing.includes(username)) {
    const removeRegex = new RegExp(`(^|\\s)@${username}\\b`, 'gi');
    return caption.replace(removeRegex, ' ').replace(/\s{2,}/g, ' ').trim();
  }
  const base = caption.trimEnd();
  const next = base ? `${base} ${token}` : token;
  if (next.length <= maxLength) return next;
  return base.slice(0, maxLength);
}

/**
 * Splits a caption into plain text and @mention segments for interactive rendering.
 */
export function parseTextWithMentions(
  text: string,
): Array<{ type: 'text' | 'mention'; value: string; username?: string }> {
  if (!text) return [];
  const segments: Array<{ type: 'text' | 'mention'; value: string; username?: string }> = [];
  const splitter = /((?:^|[^a-zA-Z0-9_.])@[a-z0-9_]{3,24}\b)/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = splitter.exec(text)) !== null) {
    const full = match[1];
    const atPos = full.indexOf('@');
    const prefix = full.slice(0, atPos);
    const mentionText = full.slice(atPos);
    const startIdx = match.index;
    const pushText = (chunk: string) => {
      if (!chunk) return;
      const last = segments[segments.length - 1];
      if (last && last.type === 'text') {
        last.value += chunk;
      } else {
        segments.push({ type: 'text', value: chunk });
      }
    };
    if (startIdx > lastIndex) {
      pushText(text.slice(lastIndex, startIdx));
    }
    if (prefix) {
      pushText(prefix);
    }
    segments.push({
      type: 'mention',
      value: mentionText,
      username: mentionText.slice(1).toLowerCase(),
    });
    lastIndex = startIdx + full.length;
  }
  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex);
    const last = segments[segments.length - 1];
    if (last && last.type === 'text') {
      last.value += tail;
    } else {
      segments.push({ type: 'text', value: tail });
    }
  }
  return segments;
}

export function formatNotificationCopy(
  notif: Pick<UserNotification, 'type' | 'actorName' | 'snippet'>,
): { actionText: string; detail: string } {
  const snippet = notif.snippet.trim();
  switch (notif.type) {
    case 'post_like':
      return {
        actionText: 'liked your post.',
        detail: snippet ? `“${snippet}”` : '',
      };
    case 'post_comment':
      return {
        actionText: 'commented on your post.',
        detail: snippet ? `“${snippet}”` : '',
      };
    case 'friend_request':
      return {
        actionText: 'sent you a friend request.',
        detail: '',
      };
    case 'friend_accept':
      return {
        actionText: 'accepted your friend request.',
        detail: 'You are now friends!',
      };
    case 'friend_post':
      return {
        actionText: 'shared a new post.',
        detail: snippet ? `“${snippet}”` : '',
      };
    case 'post_mention':
      return {
        actionText: 'tagged you in a post.',
        detail: snippet ? `“${snippet}”` : '',
      };
    case 'story_mention':
      return {
        actionText: 'mentioned you in their story.',
        detail: snippet ? `“${snippet}”` : '',
      };
    case 'room_invite':
      return {
        actionText: 'invited you to a voice room.',
        detail: snippet ? `“${snippet}”` : '',
      };
    default:
      return { actionText: 'sent you an update.', detail: snippet };
  }
}

export function countUnreadNotifications(items: Pick<UserNotification, 'read'>[]): number {
  let total = 0;
  for (const item of items) {
    if (!item.read) total += 1;
  }
  return total;
}

export function sortNotificationsNewestFirst(items: UserNotification[]): UserNotification[] {
  return [...items].sort((a, b) => b.createdAtMs - a.createdAtMs);
}

export interface CommentStickerItem {
  id: string;
  label: string;
  emoji: string;
  bg: string;
  accent: string;
  kind: 'thumbs-up' | 'big-smile' | 'heart-eyes' | 'laugh' | 'fire' | 'namaste' | 'party' | 'cool' | 'hug' | 'wow' | 'clap' | 'love' | 'chai' | 'momo' | 'ok' | 'night';
}

export const QUICK_COMMENT_EMOJIS = ['❤️', '🙌', '🔥', '👏', '😢', '😍', '😮', '😂'] as const;

export const COMMENT_STICKERS: CommentStickerItem[] = [
  { id: 'big-smile', label: 'Happy', emoji: '😄', bg: '#FFE36E', accent: '#FF9F1C', kind: 'big-smile' },
  { id: 'thumbs-up', label: 'Super', emoji: '👍', bg: '#FFD6A5', accent: '#3B82F6', kind: 'thumbs-up' },
  { id: 'heart-eyes', label: 'Love it', emoji: '😍', bg: '#FFE0EC', accent: '#FF4D6D', kind: 'heart-eyes' },
  { id: 'laugh', label: 'Haha', emoji: '😂', bg: '#FFF099', accent: '#38BDF8', kind: 'laugh' },
  { id: 'fire', label: 'Lit', emoji: '🔥', bg: '#FFE5D9', accent: '#F97316', kind: 'fire' },
  { id: 'namaste', label: 'Namaste', emoji: '🙏', bg: '#E9D5FF', accent: '#7C3AED', kind: 'namaste' },
  { id: 'party', label: 'Party', emoji: '🥳', bg: '#CCFBF1', accent: '#14B8A6', kind: 'party' },
  { id: 'cool', label: 'Cool', emoji: '😎', bg: '#DBEAFE', accent: '#2563EB', kind: 'cool' },
  { id: 'love', label: 'Heart', emoji: '❤️', bg: '#FFE4E6', accent: '#E11D48', kind: 'love' },
  { id: 'clap', label: 'Bravo', emoji: '👏', bg: '#FEF3C7', accent: '#D97706', kind: 'clap' },
  { id: 'wow', label: 'Wow', emoji: '😮', bg: '#E0E7FF', accent: '#4F46E5', kind: 'wow' },
  { id: 'hug', label: 'Aww', emoji: '🥹', bg: '#FCE7F3', accent: '#EC4899', kind: 'hug' },
  { id: 'chai', label: 'Chai', emoji: '☕', bg: '#FDE68A', accent: '#92400E', kind: 'chai' },
  { id: 'momo', label: 'Momo', emoji: '🥟', bg: '#FFEDD5', accent: '#EA580C', kind: 'momo' },
  { id: 'ok', label: '100%', emoji: '💯', bg: '#DCFCE7', accent: '#16A34A', kind: 'ok' },
  { id: 'night', label: 'Vibe', emoji: '🌙', bg: '#EDE9FE', accent: '#6D28D9', kind: 'night' },
];

const STICKER_TOKEN_RE = /\[\[stk:([a-z0-9-]+)\]\]/i;
const REPLY_TOKEN_RE = /^\[\[reply:([a-zA-Z0-9_-]{1,64}):([^\]\n]{1,32})\]\]\s*/;
const MAX_STORED_COMMENT_CHARS = 400;

export interface CommentReplyMeta {
  parentId: string;
  name: string;
}

export interface CommentThreadGroup {
  comment: PostCommentLike;
  replies: Array<{
    comment: PostCommentLike;
    replyToName: string;
  }>;
}

interface PostCommentLike {
  id: string;
  text: string;
  createdAtMs: number;
}

export function getCommentStickerById(id: string | null | undefined): CommentStickerItem | null {
  if (!id) return null;
  const clean = id.trim().toLowerCase();
  return COMMENT_STICKERS.find((s) => s.id === clean) || null;
}

export function encodeStickerComment(stickerId: string, text = ''): string {
  const token = `[[stk:${stickerId.trim().toLowerCase()}]]`;
  const cleanText = text.trim();
  return cleanText ? `${cleanText}\n${token}` : token;
}

function sanitizeReplyName(rawName: string): string {
  const cleaned = (rawName || 'Member')
    .replace(/[\[\]:\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28);
  return cleaned || 'Member';
}

export function encodeReplyComment(
  parentCommentId: string,
  replyToName: string,
  body: string,
): string {
  const safeParentId = (parentCommentId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  const cleanBody = (body || '').trim();
  if (!safeParentId) {
    return cleanBody.slice(0, MAX_STORED_COMMENT_CHARS);
  }
  const safeName = sanitizeReplyName(replyToName);
  const prefix = `[[reply:${safeParentId}:${safeName}]] `;
  const maxBodyLen = Math.max(0, MAX_STORED_COMMENT_CHARS - prefix.length);
  return `${prefix}${cleanBody.slice(0, maxBodyLen)}`;
}

export function parseCommentContent(raw: string): {
  text: string;
  sticker: CommentStickerItem | null;
  replyTo: CommentReplyMeta | null;
} {
  let value = (raw || '').trim();
  let replyTo: CommentReplyMeta | null = null;
  const replyMatch = value.match(REPLY_TOKEN_RE);
  if (replyMatch) {
    replyTo = {
      parentId: replyMatch[1],
      name: replyMatch[2].trim() || 'Member',
    };
    value = value.slice(replyMatch[0].length).trim();
  }

  const stickerMatch = value.match(STICKER_TOKEN_RE);
  if (!stickerMatch) {
    return { text: value, sticker: null, replyTo };
  }
  const sticker = getCommentStickerById(stickerMatch[1]);
  const text = value.replace(STICKER_TOKEN_RE, '').trim();
  return { text, sticker, replyTo };
}

/**
 * Organizes flat chronological comments into Facebook-style 1-level nested threads.
 * Replies to deleted parents stay visible as top-level items so nothing is hidden.
 */
export function groupCommentsIntoThreads<T extends PostCommentLike>(
  comments: T[],
): Array<{
  comment: T;
  replies: Array<{ comment: T; replyToName: string }>;
}> {
  const byId = new Map<string, T>();
  for (const cmt of comments) {
    byId.set(cmt.id, cmt);
  }

  const topLevel: T[] = [];
  const repliesByParent = new Map<string, Array<{ comment: T; replyToName: string }>>();

  for (const cmt of comments) {
    const parsed = parseCommentContent(cmt.text);
    const parentId = parsed.replyTo?.parentId;
    if (parentId && parentId !== cmt.id && byId.has(parentId)) {
      const bucket = repliesByParent.get(parentId) ?? [];
      bucket.push({ comment: cmt, replyToName: parsed.replyTo!.name });
      repliesByParent.set(parentId, bucket);
    } else {
      topLevel.push(cmt);
    }
  }

  return topLevel.map((comment) => ({
    comment,
    replies: (repliesByParent.get(comment.id) ?? []).sort(
      (a, b) => a.comment.createdAtMs - b.comment.createdAtMs,
    ),
  }));
}

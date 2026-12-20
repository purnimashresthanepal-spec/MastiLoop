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

export function parseCommentContent(raw: string): {
  text: string;
  sticker: CommentStickerItem | null;
} {
  const value = (raw || '').trim();
  const match = value.match(STICKER_TOKEN_RE);
  if (!match) {
    return { text: value, sticker: null };
  }
  const sticker = getCommentStickerById(match[1]);
  const text = value.replace(STICKER_TOKEN_RE, '').trim();
  return { text, sticker };
}

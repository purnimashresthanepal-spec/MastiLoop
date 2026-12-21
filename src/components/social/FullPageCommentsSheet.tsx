import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Heart, Send, SmilePlus, Trash2, X } from 'lucide-react';
import type { PostComment, SocialPost, UserProfile } from '../../types';
import { formatRelativeTime, SOCIAL_LIMITS, validateCommentText } from '../../utils/socialFeedLogic';
import {
  COMMENT_STICKERS,
  QUICK_COMMENT_EMOJIS,
  encodeStickerComment,
  parseCommentContent,
} from '../../utils/commentStickers';
import { Avatar } from '../Avatar';
import { CommentStickerArt } from './CommentStickerArt';

interface FullPageCommentsSheetProps {
  post: SocialPost;
  profile: UserProfile;
  comments: PostComment[];
  draft: string;
  busy: boolean;
  isLiked: boolean;
  onDraftChange: (value: string) => void;
  onToggleLike: (post: SocialPost) => Promise<void> | void;
  onSubmitText: (text: string) => Promise<void>;
  onDeleteComment: (postId: string, commentId: string) => Promise<void>;
  resolveIsOwner: (authorUid: string) => boolean;
  onClose: () => void;
}

export const FullPageCommentsSheet: React.FC<FullPageCommentsSheetProps> = ({
  post,
  profile,
  comments,
  draft,
  busy,
  isLiked,
  onDraftChange,
  onToggleLike,
  onSubmitText,
  onDeleteComment,
  resolveIsOwner,
  onClose,
}) => {
  const [stickerOpen, setStickerOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const prevCountRef = useRef(comments.length);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    if (comments.length > prevCountRef.current) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
    prevCountRef.current = comments.length;
  }, [comments.length]);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateCommentText(draft);
    if (!check.valid || busy) return;
    await onSubmitText(check.normalized);
    onDraftChange('');
  };

  const handleSendSticker = async (stickerId: string) => {
    if (busy) return;
    const encoded = encodeStickerComment(stickerId, draft);
    setStickerOpen(false);
    await onSubmitText(encoded);
    onDraftChange('');
  };

  const handleQuickEmoji = (emoji: string) => {
    onDraftChange(`${draft}${draft && !draft.endsWith(' ') ? ' ' : ''}${emoji}`);
    inputRef.current?.focus();
  };

  const node = (
    <div
      className="fixed inset-0 z-[9990] flex h-dvh w-screen flex-col bg-white text-[#201C2B] sm:items-center sm:justify-center sm:bg-[#0E0B16]/75 sm:p-6 sm:backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Comments on ${post.authorName}'s post`}
      data-testid={`comments-fullpage-${post.id}`}
    >
      <div className="flex h-full w-full flex-col bg-white sm:h-[90dvh] sm:max-w-lg sm:overflow-hidden sm:rounded-[26px] sm:border sm:border-[#E7E3F3] sm:shadow-2xl">
        {/* Top sheet handle + header */}
        <header className="shrink-0 border-b border-[#EFEBF9] bg-white px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-3">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-[#DDD7EE] sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => void onToggleLike(post)}
                aria-pressed={isLiked}
                aria-label={isLiked ? 'Unlike post' : 'Like post'}
                className="inline-flex items-center gap-1.5 bg-transparent text-sm font-bold text-[#201C2B] hover:opacity-80 active:scale-95 transition-transform"
              >
                <Heart
                  className={`h-5 w-5 transition-colors ${
                    isLiked ? 'fill-[#FF3040] text-[#FF3040]' : 'text-[#201C2B]'
                  }`}
                  aria-hidden="true"
                />
                <span className="tabular-nums">{post.likesCount.toLocaleString()}</span>
              </button>
              <span className="text-sm font-medium text-[#716D7D] tabular-nums">
                {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close comments"
              data-testid="close-comments-sheet"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F3F0FF] text-[#201C2B] hover:bg-[#E7E3F3]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Scrollable comments list */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
          {comments.length === 0 ? (
            <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-2 text-center px-4">
              <span className="text-4xl" aria-hidden="true">💬</span>
              <p className="font-display text-base font-semibold text-[#201C2B]">
                No comments yet
              </p>
              <p className="text-xs text-[#716D7D]">
                Be the first to drop a kind comment or sticker!
              </p>
            </div>
          ) : (
            comments.map((cmt) => {
              const canDelete = resolveIsOwner(cmt.authorUid);
              const parsed = parseCommentContent(cmt.text);
              return (
                <div key={cmt.id} className="flex items-start gap-2.5">
                  <Avatar
                    initials={cmt.authorInitials}
                    color={cmt.avatarColor}
                    photoUrl={cmt.authorPhotoURL}
                    size="sm"
                    shape="circle"
                    alt={cmt.authorName}
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-[13px] whitespace-nowrap">
                          <span className="font-semibold text-[#201C2B] truncate">
                            {cmt.authorName}
                          </span>
                          <span className="text-xs text-[#716D7D] shrink-0">
                            · {formatRelativeTime(cmt.createdAtMs)}
                          </span>
                        </p>
                        {parsed.text && (
                          <p className="mt-0.5 text-[15px] leading-snug text-[#201C2B] break-words">
                            {parsed.text}
                          </p>
                        )}
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void onDeleteComment(post.id, cmt.id)}
                          aria-label="Delete comment"
                          data-testid={`delete-comment-${cmt.id}`}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#716D7D] hover:bg-[#FFF0F0] hover:text-[#D93D43]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    {parsed.sticker && (
                      <div className="pt-0.5">
                        <CommentStickerArt sticker={parsed.sticker} size="lg" />
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={listEndRef} />
        </div>

        {/* Sticky bottom dock: sticker drawer + quick emojis + input */}
        <div className="shrink-0 border-t border-[#EFEBF9] bg-white pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {stickerOpen && (
            <div
              className="max-h-56 overflow-y-auto border-b border-[#EFEBF9] bg-[#FAF9FE] p-3"
              aria-label="Comment sticker picker"
            >
              <div className="grid grid-cols-4 gap-2.5">
                {COMMENT_STICKERS.map((sticker) => (
                  <button
                    key={sticker.id}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSendSticker(sticker.id)}
                    className="flex flex-col items-center gap-1 rounded-2xl p-1.5 transition-transform hover:scale-105 active:scale-95 disabled:opacity-50"
                  >
                    <CommentStickerArt sticker={sticker} size="sm" />
                    <span className="text-[11px] font-medium text-[#524E5E] truncate w-full text-center">
                      {sticker.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick emoji bar like Facebook comments */}
          <div className="flex items-center justify-between gap-1 overflow-x-auto px-3 py-2">
            {QUICK_COMMENT_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleQuickEmoji(emoji)}
                aria-label={`Insert ${emoji}`}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-2xl transition-transform hover:scale-110 hover:bg-[#F3F0FF] active:scale-95"
              >
                {emoji}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => void handleFormSubmit(e)}
            className="flex items-center gap-2 px-3"
          >
            <button
              type="button"
              onClick={() => setStickerOpen((open) => !open)}
              aria-label={stickerOpen ? 'Close sticker picker' : 'Send a sticker'}
              aria-pressed={stickerOpen}
              data-testid={`comment-sticker-toggle-${post.id}`}
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
                stickerOpen
                  ? 'bg-[#6C4CF1] text-white'
                  : 'bg-[#F3F0FF] text-[#6C4CF1] hover:bg-[#E7E3F3]'
              }`}
            >
              <SmilePlus className="h-5 w-5" aria-hidden="true" />
            </button>

            <input
              ref={inputRef}
              id={`comment-input-${post.id}`}
              type="text"
              maxLength={SOCIAL_LIMITS.COMMENT_TEXT_MAX}
              value={draft}
              onChange={(e) => onDraftChange(e.target.value)}
              placeholder={`Comment as ${profile.displayName}…`}
              data-testid={`comment-input-${post.id}`}
              className="min-h-[42px] min-w-0 flex-1 rounded-full border border-[#E7E3F3] bg-[#F8F7FC] px-4 text-base sm:text-sm text-[#201C2B] placeholder:text-[#716D7D] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
            />

            <button
              type="submit"
              disabled={busy || !draft.trim()}
              aria-label="Send comment"
              data-testid={`comment-submit-${post.id}`}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#6C4CF1] text-white hover:bg-[#5738DB] disabled:opacity-45"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
};

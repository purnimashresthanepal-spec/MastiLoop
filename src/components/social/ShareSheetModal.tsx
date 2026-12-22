import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Instagram,
  MessageCircle,
  Send,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';
import type { Person, SocialPost } from '../../types';
import {
  extractThumbnailFromCaption,
  getCloudinaryVideoPosterUrl,
  isVideoPostMedia,
} from '../../utils/socialFeedLogic';
import {
  buildExternalShareLinks,
  buildExternalShareText,
  buildShareUrl,
  copyTextSafely,
} from '../../utils/shareLogic';
import { Avatar } from '../Avatar';

interface ShareSheetModalProps {
  post: SocialPost;
  isReel?: boolean;
  friends: Person[];
  onShareToFriend: (post: SocialPost, friend: Person) => Promise<void> | void;
  onClose: () => void;
}

export const ShareSheetModal: React.FC<ShareSheetModalProps> = ({
  post,
  isReel = false,
  friends,
  onShareToFriend,
  onClose,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [shareHint, setShareHint] = useState<string | null>(null);
  const [busyFriendId, setBusyFriendId] = useState<string | null>(null);

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return buildShareUrl({
      origin: window.location.origin,
      pathname: window.location.pathname,
      postId: post.id,
      isReel,
    });
  }, [post.id, isReel]);

  const shareText = useMemo(
    () => buildExternalShareText({ authorName: post.authorName, caption: post.caption, isReel }),
    [post.authorName, post.caption, isReel],
  );

  const externalLinks = useMemo(
    () => buildExternalShareLinks({ url: shareUrl, text: shareText }),
    [shareUrl, shareText],
  );

  const previewThumbUrl = useMemo(() => {
    const isVideo = isVideoPostMedia(post.imageUrl, post.storagePath);
    if (isVideo) {
      return (
        post.thumbnailUrl ||
        extractThumbnailFromCaption(post.caption).thumbnailUrl ||
        getCloudinaryVideoPosterUrl(post.imageUrl) ||
        '/pwa-512x512.png'
      );
    }
    return post.imageUrl || '/pwa-512x512.png';
  }, [post]);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopyLink = async (customHint?: string) => {
    const ok = await copyTextSafely(shareUrl);
    if (ok) {
      setCopiedLink(true);
      setShareHint(customHint ?? null);
      window.setTimeout(() => setCopiedLink(false), 2200);
    }
  };

  const handleNativeShare = async () => {
    setShareHint(null);
    if (!canNativeShare) {
      await handleCopyLink('Link copied! Paste it into any app on your device.');
      return;
    }
    try {
      await navigator.share({
        title: isReel ? `${post.authorName}'s Reel · MastiLoop` : `${post.authorName}'s post · MastiLoop`,
        text: shareText,
        url: shareUrl,
      });
    } catch (err) {
      // Ignore user cancelling the share sheet
      if (err instanceof Error && err.name === 'AbortError') return;
      await handleCopyLink('Link copied! Paste it into any app on your device.');
    }
  };

  const handleInstagramShare = async () => {
    const ok = await copyTextSafely(shareUrl);
    if (ok) setCopiedLink(true);
    setShareHint('Link copied! Open Instagram and paste it in your Story or DM.');
    window.setTimeout(() => setCopiedLink(false), 2400);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isReel ? 'Share Reel' : 'Share post'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-3xl border border-[#E7E3F3] bg-white p-5 text-[#201C2B] shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">
            {isReel ? 'Share Reel' : 'Share post'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-[#524E5E] hover:bg-[#F3F0FF]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Mini branded preview card showing post thumbnail or MastiLoop logo */}
        <div className="flex items-center gap-3 rounded-2xl border border-[#EFEBF9] bg-[#F8F7FC] p-2.5">
          <img
            src={previewThumbUrl}
            alt="Share preview"
            className="h-12 w-12 shrink-0 rounded-xl border border-[#E7E3F3] bg-white object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-[#6C4CF1]">MastiLoop</p>
            <p className="line-clamp-2 text-xs text-[#3C3748]">{shareText}</p>
          </div>
        </div>

        {/* Native mobile Share Sheet button (opens FB, Instagram, WhatsApp, Messenger, SMS, etc.) */}
        <button
          type="button"
          onClick={() => void handleNativeShare()}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#6C4CF1] px-4 text-sm font-semibold text-white shadow-sm hover:bg-[#5738DB] active:scale-[0.99] transition-all"
        >
          <Smartphone className="h-4 w-4" aria-hidden="true" />
          Share to apps (FB, Insta, WhatsApp…)
        </button>

        {/* Direct social app buttons */}
        <div className="grid grid-cols-5 gap-2">
          <a
            href={externalLinks.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center gap-1.5 rounded-2xl p-2 text-center hover:bg-[#F3F0FF]"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xs">
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-[#3C3748] whitespace-nowrap">WhatsApp</span>
          </a>

          <a
            href={externalLinks.facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center gap-1.5 rounded-2xl p-2 text-center hover:bg-[#F3F0FF]"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1877F2] text-white shadow-xs font-bold text-lg">
              f
            </span>
            <span className="text-[11px] font-medium text-[#3C3748] whitespace-nowrap">Facebook</span>
          </a>

          <button
            type="button"
            onClick={() => void handleInstagramShare()}
            className="flex flex-col items-center gap-1.5 rounded-2xl p-2 text-center hover:bg-[#F3F0FF]"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white shadow-xs">
              <Instagram className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-[#3C3748] whitespace-nowrap">Instagram</span>
          </button>

          <a
            href={externalLinks.telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center gap-1.5 rounded-2xl p-2 text-center hover:bg-[#F3F0FF]"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#26A5E4] text-white shadow-xs">
              <Send className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-medium text-[#3C3748] whitespace-nowrap">Telegram</span>
          </a>

          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="flex flex-col items-center gap-1.5 rounded-2xl p-2 text-center hover:bg-[#F3F0FF]"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#DDD7EE] bg-[#F8F7FC] text-[#6C4CF1]">
              {copiedLink ? (
                <Check className="h-5 w-5 text-[#175B40]" aria-hidden="true" />
              ) : (
                <Copy className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <span className="text-[11px] font-medium text-[#3C3748] whitespace-nowrap">
              {copiedLink ? 'Copied' : 'Copy'}
            </span>
          </button>
        </div>

        {shareHint && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-xl border border-[#DDD7EE] bg-[#F3F0FF] px-3 py-2 text-xs font-medium text-[#4B32B8]"
          >
            <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{shareHint}</span>
          </p>
        )}

        {/* In-app friend list */}
        <div className="space-y-2 border-t border-[#EFEBF9] pt-3">
          <p className="text-xs font-semibold text-[#716D7D]">Send to a MastiLoop friend</p>
          {friends.length === 0 ? (
            <p className="rounded-2xl bg-[#F8F7FC] p-3.5 text-center text-xs text-[#716D7D]">
              Connect with friends to send {isReel ? 'Reels' : 'posts'} directly in chat.
            </p>
          ) : (
            <div className="max-h-52 divide-y divide-[#F1EEF8] overflow-y-auto rounded-2xl border border-[#E7E3F3]">
              {friends.map((friend) => (
                <div key={friend.id} className="flex items-center justify-between gap-3 p-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar
                      initials={friend.initials}
                      color={friend.avatarColor}
                      photoUrl={friend.photoURL}
                      size="sm"
                      shape="circle"
                      alt={friend.name}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#201C2B]">
                        {friend.name}
                      </p>
                      {friend.regionLabel && (
                        <p className="truncate text-[11px] text-[#716D7D]">{friend.regionLabel}</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyFriendId === friend.id}
                    onClick={async () => {
                      setBusyFriendId(friend.id);
                      try {
                        await onShareToFriend(post, friend);
                        onClose();
                      } finally {
                        setBusyFriendId(null);
                      }
                    }}
                    className="min-h-[36px] rounded-xl bg-[#6C4CF1] px-3.5 text-xs font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60"
                  >
                    {busyFriendId === friend.id ? 'Sending…' : 'Send'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

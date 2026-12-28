import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  Globe,
  Link2,
  MessageCircle,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  Search,
  Send,
  Smile,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Person, PostVisibility, SocialPost, UserProfile } from '../../types';
import { isTextOnlyPost } from '../../utils/socialFeedLogic';
import {
  buildExternalShareLinks,
  buildExternalShareText,
  buildShareUrl,
  copyTextSafely,
} from '../../utils/shareLogic';
import { Avatar } from '../Avatar';

interface ShareSheetModalProps {
  post: SocialPost;
  profile: UserProfile;
  isReel?: boolean;
  friends: Person[];
  onShareToFriend: (
    post: SocialPost,
    friend: Person,
    options?: { note?: string; silent?: boolean },
  ) => Promise<void> | void;
  onShareToFeed?: (
    post: SocialPost,
    options?: { note?: string; visibility?: PostVisibility },
  ) => Promise<void> | void;
  onShareToStory?: (post: SocialPost) => Promise<void> | void;
  onNotify?: (message: string) => void;
  onClose: () => void;
}

type ShareTarget = 'feed' | 'story';
type SheetView = 'main' | 'sendTo';

const MAX_MULTI_SHARE = 15;
const QUICK_EMOJIS = ['😂', '❤️', '🔥', '👏', '😍', '🙌', '😮', '🎉'];

export const ShareSheetModal: React.FC<ShareSheetModalProps> = ({
  post,
  profile,
  isReel = false,
  friends,
  onShareToFriend,
  onShareToFeed,
  onShareToStory,
  onNotify,
  onClose,
}) => {
  const canShareStory = Boolean(onShareToStory && !isTextOnlyPost(post));
  const canShareFeed = Boolean(onShareToFeed);

  const [sheetView, setSheetView] = useState<SheetView>('main');
  const [shareTarget, setShareTarget] = useState<ShareTarget>(canShareFeed ? 'feed' : 'story');
  const [visibility, setVisibility] = useState<PostVisibility>('friends');
  const [openMenu, setOpenMenu] = useState<'target' | 'visibility' | null>(null);
  const [note, setNote] = useState('');
  const [showEmojis, setShowEmojis] = useState(false);

  const [copiedLink, setCopiedLink] = useState(false);
  const [shareHint, setShareHint] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyAction, setBusyAction] = useState<'composer' | 'friends' | 'story' | null>(null);

  const noteInputRef = useRef<HTMLTextAreaElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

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

  const smsUrl = useMemo(
    () => buildExternalShareLinks({ url: shareUrl, text: shareText }).smsUrl,
    [shareUrl, shareText],
  );

  const filteredFriends = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter((f) => {
      const name = (f.name ?? '').toLowerCase();
      const username = (f.username ?? '').toLowerCase();
      const region = (f.regionLabel ?? f.country ?? '').toLowerCase();
      return name.includes(q) || username.includes(q) || region.includes(q);
    });
  }, [friends, searchQuery]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (openMenu) {
        setOpenMenu(null);
      } else if (sheetView === 'sendTo') {
        setSheetView('main');
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openMenu, sheetView, onClose]);

  useEffect(() => {
    if (sheetView === 'sendTo') {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [sheetView]);

  const toggleFriend = (friendId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(friendId)) return prev.filter((id) => id !== friendId);
      if (prev.length >= MAX_MULTI_SHARE) return prev;
      return [...prev, friendId];
    });
  };

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopyLink = async (customHint?: string) => {
    const ok = await copyTextSafely(shareUrl);
    if (ok) {
      setCopiedLink(true);
      setShareHint(customHint ?? null);
      if (!customHint) onNotify?.('Link copied!');
      window.setTimeout(() => setCopiedLink(false), 2200);
    }
  };

  const handleNativeShare = async () => {
    setOpenMenu(null);
    setShareHint(null);
    if (!canNativeShare) {
      await handleCopyLink('Link copied! Paste it into any app on your device.');
      return;
    }
    try {
      await navigator.share({
        title: isReel
          ? `${post.authorName}'s Reel · MastiLoop`
          : `${post.authorName}'s post · MastiLoop`,
        text: note.trim() ? `${note.trim()}\n${shareText}` : shareText,
        url: shareUrl,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      await handleCopyLink('Link copied! Paste it into any app on your device.');
    }
  };

  const handleShareToStoryAction = async () => {
    if (!onShareToStory || busyAction || !canShareStory) return;
    setOpenMenu(null);
    setBusyAction('story');
    try {
      await onShareToStory(post);
      onClose();
    } finally {
      setBusyAction(null);
    }
  };

  const handleShareNow = async () => {
    if (busyAction) return;
    setOpenMenu(null);

    if (shareTarget === 'story' && canShareStory && onShareToStory) {
      await handleShareToStoryAction();
      return;
    }

    if (onShareToFeed) {
      setBusyAction('composer');
      try {
        await onShareToFeed(post, {
          note: note.trim() || undefined,
          visibility,
        });
        onClose();
      } finally {
        setBusyAction(null);
      }
      return;
    }

    await handleNativeShare();
  };

  const handleSendSelectedFriends = async () => {
    if (selectedIds.length === 0 || busyAction) return;
    const targets = friends.filter((f) => selectedIds.includes(f.id));
    if (targets.length === 0) return;

    setBusyAction('friends');
    try {
      const silent = targets.length > 1;
      const results = await Promise.allSettled(
        targets.map((friend) =>
          onShareToFriend(post, friend, {
            note: note.trim() || undefined,
            silent,
          }),
        ),
      );
      if (silent) {
        const sentCount = results.filter((r) => r.status === 'fulfilled').length;
        if (sentCount > 0) {
          onNotify?.(
            sentCount === 1
              ? `Shared ${isReel ? 'Reel' : 'post'} with 1 friend!`
              : `Shared ${isReel ? 'Reel' : 'post'} with ${sentCount} friends!`,
          );
        }
      }
      setSelectedIds([]);
      onClose();
    } finally {
      setBusyAction(null);
    }
  };

  const handleInsertMention = () => {
    setNote((prev) => {
      if (!prev) return '@';
      return /\s$/.test(prev) ? `${prev}@` : `${prev} @`;
    });
    window.setTimeout(() => noteInputRef.current?.focus(), 0);
  };

  const handleAppendEmoji = (emoji: string) => {
    setNote((prev) => `${prev}${emoji}`.slice(0, 300));
    window.setTimeout(() => noteInputRef.current?.focus(), 0);
  };

  const handleMessageIconClick = () => {
    if (selectedIds.length > 0) {
      void handleSendSelectedFriends();
      return;
    }
    setOpenMenu(null);
    setShareHint(null);
    setSheetView('sendTo');
  };

  const openSendToView = () => {
    setOpenMenu(null);
    setShareHint(null);
    setSheetView('sendTo');
  };

  const shortFirstName = (name: string) => name.trim() || 'Friend';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={sheetView === 'sendTo' ? 'Send to friends' : isReel ? 'Share Reel' : 'Share post'}
      onClick={onClose}
    >
      {sheetView === 'sendTo' ? (
        <div
          className="flex w-full max-w-md max-h-[88dvh] flex-col rounded-t-[28px] border-t border-[#E7E3F3] bg-white px-4 pb-5 pt-2.5 text-[#201C2B] shadow-2xl sm:rounded-3xl sm:border"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top drag handle */}
          <div className="mb-2 flex justify-center">
            <span className="h-1 w-10 rounded-full bg-[#DDD7EE]" aria-hidden="true" />
          </div>

          {/* Header: Back + centered "Send to" (no More button) */}
          <div className="flex items-center justify-between pb-3">
            <button
              type="button"
              onClick={() => setSheetView('main')}
              aria-label="Back to share options"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#524E5E] hover:bg-[#F3F0FF]"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <h2 className="font-display text-base font-semibold text-[#201C2B]">
              Send to
            </h2>
            <span className="h-9 w-9" aria-hidden="true" />
          </div>

          {/* Rounded Search pill */}
          <div className="relative mb-3">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#716D7D]"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              aria-label="Search friends"
              data-testid="send-to-search-input"
              className="min-h-[42px] w-full rounded-full bg-[#F1EEF8] pl-10 pr-9 text-sm text-[#201C2B] placeholder:text-[#716D7D] focus:outline-none focus:ring-2 focus:ring-[#6C4CF1]/40"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#716D7D] hover:bg-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Vertical friend list with square checkboxes */}
          <div className="min-h-[160px] flex-1 overflow-y-auto -mx-1 px-1">
            {friends.length === 0 ? (
              <p className="rounded-2xl bg-[#F8F7FC] p-6 text-center text-sm text-[#716D7D]">
                Connect with friends to send {isReel ? 'Reels' : 'posts'} directly in chat.
              </p>
            ) : filteredFriends.length === 0 ? (
              <div className="rounded-2xl bg-[#F8F7FC] p-6 text-center space-y-2">
                <p className="text-sm text-[#716D7D]">No friends match “{searchQuery}”.</p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs font-semibold text-[#6C4CF1] hover:underline"
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="space-y-0.5">
                {filteredFriends.map((friend) => {
                  const selected = selectedIds.includes(friend.id);
                  return (
                    <button
                      key={friend.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleFriend(friend.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-2xl px-2 py-2.5 text-left transition-colors ${
                        selected ? 'bg-[#F3F0FF]/70' : 'hover:bg-[#F8F7FC]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar
                          initials={friend.initials}
                          color={friend.avatarColor}
                          photoUrl={friend.photoURL}
                          size="md"
                          shape="circle"
                          alt={friend.name}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold text-[#201C2B]">
                            {friend.name}
                          </p>
                          {(friend.regionLabel || friend.username) && (
                            <p className="truncate text-xs text-[#716D7D]">
                              {friend.username ? `@${friend.username}` : ''}
                              {friend.username && friend.regionLabel ? ' · ' : ''}
                              {friend.regionLabel ?? ''}
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${
                          selected
                            ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                            : 'border-[#B8B1CA] bg-white'
                        }`}
                      >
                        {selected && <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Sticky bottom: message input + single Send button (no group / no Send Separately) */}
          <div className="mt-3 space-y-2.5 border-t border-[#E7E3F3] pt-3">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 300))}
              placeholder="Write a message..."
              aria-label="Write a message"
              className="min-h-[42px] w-full rounded-full bg-[#F1EEF8] px-4 text-sm text-[#201C2B] placeholder:text-[#716D7D] focus:outline-none focus:ring-2 focus:ring-[#6C4CF1]/40"
            />
            <button
              type="button"
              disabled={selectedIds.length === 0 || busyAction !== null}
              onClick={() => void handleSendSelectedFriends()}
              data-testid="send-to-submit-button"
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#6C4CF1] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#5738DB] disabled:opacity-50"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {busyAction === 'friends'
                ? 'Sending…'
                : selectedIds.length === 0
                  ? 'Send'
                  : selectedIds.length === 1
                    ? 'Send to 1 friend'
                    : `Send to ${selectedIds.length} friends`}
            </button>
          </div>
        </div>
      ) : (
        <div
          className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-t-[28px] border-t border-[#E7E3F3] bg-[#F8F7FC] px-4 pb-5 pt-2.5 text-[#201C2B] shadow-2xl sm:rounded-3xl sm:border"
          onClick={(e) => {
            e.stopPropagation();
            if (openMenu) setOpenMenu(null);
          }}
        >
          {/* Top drag handle */}
          <div className="mb-3 flex justify-center">
            <span className="h-1 w-10 rounded-full bg-[#DDD7EE]" aria-hidden="true" />
          </div>

          {/* Facebook-style top composer card */}
          <div className="relative rounded-2xl border border-[#E7E3F3] bg-white p-3.5 shadow-sm">
            <div className="flex items-start gap-3">
              <Avatar
                initials={profile.avatarInitials}
                color={profile.avatarColor}
                photoUrl={profile.photoURL}
                size="md"
                shape="circle"
                alt={profile.displayName}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] font-semibold leading-tight text-[#201C2B]">
                  {profile.displayName}
                </p>

                {/* Target & Audience selector pills */}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <div className="relative">
                    <button
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={openMenu === 'target'}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!canShareStory || !canShareFeed) return;
                        setOpenMenu((prev) => (prev === 'target' ? null : 'target'));
                      }}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-[#EFEBF9] px-2.5 py-1 text-xs font-semibold text-[#201C2B] hover:bg-[#E4DCF7]"
                    >
                      <span>{shareTarget === 'feed' ? 'Feed' : 'Your story'}</span>
                      {canShareStory && canShareFeed && (
                        <ChevronDown className="h-3.5 w-3.5 text-[#524E5E]" aria-hidden="true" />
                      )}
                    </button>
                    {openMenu === 'target' && (
                      <div
                        role="listbox"
                        onClick={(e) => e.stopPropagation()}
                        className="absolute left-0 top-full z-20 mt-1 w-36 overflow-hidden rounded-xl border border-[#DDD7EE] bg-white p-1 shadow-lg"
                      >
                        {canShareFeed && (
                          <button
                            type="button"
                            role="option"
                            aria-selected={shareTarget === 'feed'}
                            onClick={() => {
                              setShareTarget('feed');
                              setOpenMenu(null);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold ${
                              shareTarget === 'feed'
                                ? 'bg-[#F3F0FF] text-[#6C4CF1]'
                                : 'text-[#201C2B] hover:bg-[#F8F7FC]'
                            }`}
                          >
                            <span>Feed</span>
                            {shareTarget === 'feed' && (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        )}
                        {canShareStory && (
                          <button
                            type="button"
                            role="option"
                            aria-selected={shareTarget === 'story'}
                            onClick={() => {
                              setShareTarget('story');
                              setOpenMenu(null);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold ${
                              shareTarget === 'story'
                                ? 'bg-[#F3F0FF] text-[#6C4CF1]'
                                : 'text-[#201C2B] hover:bg-[#F8F7FC]'
                            }`}
                          >
                            <span>Your story</span>
                            {shareTarget === 'story' && (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {shareTarget === 'feed' && canShareFeed && (
                    <div className="relative">
                      <button
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={openMenu === 'visibility'}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenu((prev) => (prev === 'visibility' ? null : 'visibility'));
                        }}
                        className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-[#EFEBF9] px-2.5 py-1 text-xs font-semibold text-[#201C2B] hover:bg-[#E4DCF7]"
                      >
                        {visibility === 'friends' ? (
                          <Users className="h-3.5 w-3.5 text-[#524E5E]" aria-hidden="true" />
                        ) : (
                          <Globe className="h-3.5 w-3.5 text-[#524E5E]" aria-hidden="true" />
                        )}
                        <span>{visibility === 'friends' ? 'Friends' : 'Public'}</span>
                        <ChevronDown className="h-3.5 w-3.5 text-[#524E5E]" aria-hidden="true" />
                      </button>
                      {openMenu === 'visibility' && (
                        <div
                          role="listbox"
                          onClick={(e) => e.stopPropagation()}
                          className="absolute left-0 top-full z-20 mt-1 w-36 overflow-hidden rounded-xl border border-[#DDD7EE] bg-white p-1 shadow-lg"
                        >
                          <button
                            type="button"
                            role="option"
                            aria-selected={visibility === 'friends'}
                            onClick={() => {
                              setVisibility('friends');
                              setOpenMenu(null);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold ${
                              visibility === 'friends'
                                ? 'bg-[#F3F0FF] text-[#6C4CF1]'
                                : 'text-[#201C2B] hover:bg-[#F8F7FC]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Users className="h-3.5 w-3.5" aria-hidden="true" />
                              Friends
                            </span>
                            {visibility === 'friends' && (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            role="option"
                            aria-selected={visibility === 'public'}
                            onClick={() => {
                              setVisibility('public');
                              setOpenMenu(null);
                            }}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs font-semibold ${
                              visibility === 'public'
                                ? 'bg-[#F3F0FF] text-[#6C4CF1]'
                                : 'text-[#201C2B] hover:bg-[#F8F7FC]'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                              Public
                            </span>
                            {visibility === 'public' && (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close share sheet"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#716D7D] hover:bg-[#F3F0FF] hover:text-[#201C2B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3">
              <textarea
                ref={noteInputRef}
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 300))}
                rows={2}
                placeholder={
                  shareTarget === 'story'
                    ? 'Add a note for friends you send this to...'
                    : 'Say something...'
                }
                className="w-full resize-none bg-transparent text-[15px] leading-snug text-[#201C2B] placeholder:text-[#716D7D] focus:outline-none"
              />
            </div>

            {showEmojis && (
              <div className="mb-2 flex items-center gap-1 overflow-x-auto rounded-xl bg-[#F8F7FC] px-2 py-1.5">
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleAppendEmoji(emoji)}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg hover:bg-white"
                    aria-label={`Add ${emoji}`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShowEmojis((prev) => !prev)}
                  aria-label="Add emoji"
                  aria-pressed={showEmojis}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                    showEmojis
                      ? 'bg-[#F3F0FF] text-[#6C4CF1]'
                      : 'text-[#524E5E] hover:bg-[#F3F0FF]'
                  }`}
                >
                  <Smile className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={handleInsertMention}
                  aria-label="Mention a friend"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#524E5E] transition-colors hover:bg-[#F3F0FF]"
                >
                  <UserPlus className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleShareNow()}
                data-testid="share-now-button"
                className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-[#6C4CF1] px-4 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#5738DB] disabled:opacity-60"
              >
                {busyAction === 'composer' || busyAction === 'story' ? 'Sharing…' : 'Share now'}
              </button>
            </div>
          </div>

          {/* Horizontal scrollable friends avatar row (multi-select + Search button -> Send to sheet) */}
          {friends.length > 0 && (
            <div className="mt-4">
              <div className="flex items-start gap-3 overflow-x-auto px-0.5 pb-1">
                {friends.map((friend) => {
                  const selected = selectedIds.includes(friend.id);
                  return (
                    <button
                      key={friend.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleFriend(friend.id)}
                      className="group flex w-[68px] shrink-0 flex-col items-center gap-1.5 text-center focus:outline-none"
                    >
                      <span
                        className={`relative inline-flex rounded-full p-[2px] transition-all ${
                          selected
                            ? 'ring-2 ring-[#6C4CF1] ring-offset-1 ring-offset-[#F8F7FC]'
                            : ''
                        }`}
                      >
                        <Avatar
                          initials={friend.initials}
                          color={friend.avatarColor}
                          photoUrl={friend.photoURL}
                          size="lg"
                          shape="circle"
                          alt={friend.name}
                        />
                        {selected && (
                          <span className="absolute -bottom-0.5 -right-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#F8F7FC] bg-[#6C4CF1] text-white">
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </span>
                        )}
                      </span>
                      <span className="line-clamp-2 w-full text-[11px] font-medium leading-tight text-[#201C2B]">
                        {shortFirstName(friend.name)}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={openSendToView}
                  data-testid="share-open-send-to-button"
                  className="flex w-[68px] shrink-0 flex-col items-center gap-1.5 text-center focus:outline-none"
                >
                  <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#EFEBF9] text-[#201C2B] hover:bg-[#DDD7EE]">
                    <Search className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="w-full text-[11px] font-medium leading-tight text-[#201C2B]">
                    Search
                  </span>
                </button>
              </div>

              {selectedIds.length > 0 && (
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleSendSelectedFriends()}
                    data-testid="share-send-selected-button"
                    className="flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#6C4CF1] px-4 text-sm font-semibold text-white shadow-xs hover:bg-[#5738DB] disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    {busyAction === 'friends'
                      ? 'Sending…'
                      : selectedIds.length === 1
                        ? 'Send to 1 friend'
                        : `Send to ${selectedIds.length} friends`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-xl border border-[#DDD7EE] bg-white px-3.5 text-xs font-semibold text-[#524E5E] hover:bg-[#F3F0FF]"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
          )}

          {shareHint && (
            <p
              role="status"
              className="mt-3 rounded-xl border border-[#DDD7EE] bg-white px-3 py-2 text-xs font-medium text-[#4B32B8]"
            >
              {shareHint}
            </p>
          )}

          {/* Horizontal scrollable circular action strip (FB-style, More opens native OS share) */}
          <div className="mt-4 flex items-start gap-3 overflow-x-auto border-t border-[#E7E3F3] px-0.5 pt-4 pb-1">
            {canShareStory && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleShareToStoryAction()}
                className="flex w-[68px] shrink-0 flex-col items-center gap-1.5 text-center disabled:opacity-60"
              >
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#201C2B] shadow-xs ring-1 ring-[#E7E3F3] transition-colors hover:bg-[#F3F0FF]">
                  <Plus className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="w-full text-[11px] font-medium leading-tight text-[#201C2B]">
                  Your story
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleMessageIconClick}
              className="flex w-[68px] shrink-0 flex-col items-center gap-1.5 text-center disabled:opacity-60"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#6C4CF1] text-white shadow-xs transition-transform active:scale-95">
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="w-full text-[11px] font-medium leading-tight text-[#201C2B]">
                Message
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="flex w-[68px] shrink-0 flex-col items-center gap-1.5 text-center"
            >
              <span
                className={`inline-flex h-12 w-12 items-center justify-center rounded-full shadow-xs ring-1 transition-colors ${
                  copiedLink
                    ? 'bg-[#E5F7EF] text-[#175B40] ring-[#B8E6D0]'
                    : 'bg-white text-[#201C2B] ring-[#E7E3F3] hover:bg-[#F3F0FF]'
                }`}
              >
                {copiedLink ? (
                  <Check className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Link2 className="h-5 w-5" aria-hidden="true" />
                )}
              </span>
              <span className="w-full text-[11px] font-medium leading-tight text-[#201C2B]">
                {copiedLink ? 'Copied' : 'Copy link'}
              </span>
            </button>

            <a
              href={smsUrl}
              className="flex w-[68px] shrink-0 flex-col items-center gap-1.5 text-center"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#0084FF] text-white shadow-xs transition-transform active:scale-95">
                <MessageSquareText className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="w-full text-[11px] font-medium leading-tight text-[#201C2B]">
                Text
              </span>
            </a>

            <button
              type="button"
              onClick={() => void handleNativeShare()}
              data-testid="share-more-native-button"
              className="flex w-[68px] shrink-0 flex-col items-center gap-1.5 text-center"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#201C2B] shadow-xs ring-1 ring-[#E7E3F3] transition-colors hover:bg-[#F3F0FF]">
                <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="w-full text-[11px] font-medium leading-tight text-[#201C2B]">
                More
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

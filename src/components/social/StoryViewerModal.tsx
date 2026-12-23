import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Globe,
  Pause,
  Play,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { ImageStatus, StatusGroup, StatusViewerEntry } from '../../types';
import {
  buildStoryReplyChatMessage,
  formatRelativeTime,
  getCloudinaryVideoPosterUrl,
  getPlayableVideoUrl,
  isVideoPostMedia,
  STORY_AUTO_ADVANCE_MS,
  STORY_QUICK_REACTIONS,
} from '../../utils/socialFeedLogic';
import { extractMusicMetaFromCaption } from '../../utils/musicSearch';
import { parseTextWithMentions } from '../../utils/notificationLogic';
import { playPopSound } from '../../utils/soundEffects';
import { Avatar } from '../Avatar';
import { LyricsOverlay } from './LyricsOverlay';
import { PostMusicPill } from './PostMusicPill';

interface StoryViewerModalProps {
  group: StatusGroup;
  selfUid?: string;
  onClose: () => void;
  onRecordView: (status: ImageStatus) => void;
  onDeleteStatus: (status: ImageStatus) => Promise<void>;
  onLoadViewers?: (statusId: string) => Promise<StatusViewerEntry[]>;
  onReplyToStatus?: (status: ImageStatus, messageText: string) => Promise<void> | void;
  onMentionClick?: (username: string) => void;
}

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  group,
  selfUid,
  onClose,
  onRecordView,
  onDeleteStatus,
  onLoadViewers,
  onReplyToStatus,
  onMentionClick,
}) => {
  const [index, setIndex] = useState(0);
  const [loadedStatusId, setLoadedStatusId] = useState<string | null>(null);
  const statusImgRef = useRef<HTMLImageElement | null>(null);
  const statusVideoRef = useRef<HTMLVideoElement | null>(null);
  const [useRawVideoFallback, setUseRawVideoFallback] = useState(false);
  const [videoDurationMs, setVideoDurationMs] = useState<number | null>(null);
  const [showViewers, setShowViewers] = useState(false);
  const [viewers, setViewers] = useState<StatusViewerEntry[]>([]);
  const [loadingViewers, setLoadingViewers] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // IG/FB story playback controls
  const [progress, setProgress] = useState(0);
  const [manualPaused, setManualPaused] = useState(false);
  const [holdingPause, setHoldingPause] = useState(false);
  const [replyFocused, setReplyFocused] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [sentFeedback, setSentFeedback] = useState<string | null>(null);
  const [floatingEmoji, setFloatingEmoji] = useState<{ emoji: string; key: number } | null>(null);

  const holdTimerRef = useRef<number | null>(null);
  const didHoldRef = useRef(false);
  const lastTickRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);

  const safeIndex = Math.max(0, Math.min(group.statuses.length - 1, index));
  const current = group.statuses[safeIndex];
  const isOwner = Boolean(selfUid && current?.authorUid === selfUid);
  const isVideoStory = isVideoPostMedia(current?.imageUrl, current?.storagePath);
  const imgLoaded = Boolean(current?.id && loadedStatusId === current.id);
  const {
    label: statusMusicLabel,
    cleanCaption: statusCleanCaption,
    hideDetails: statusHideMusicDetails,
    lyrics: statusLyrics,
    videoVolume: statusVideoVolume,
    musicVolume: statusMusicVolume,
  } = extractMusicMetaFromCaption(current?.caption || '');
  const effectiveDurationMs =
    isVideoStory && videoDurationMs && videoDurationMs > 1000
      ? Math.min(videoDurationMs, 60_000)
      : STORY_AUTO_ADVANCE_MS;

  const isPaused =
    manualPaused ||
    holdingPause ||
    showViewers ||
    replyFocused ||
    Boolean(replyDraft.trim()) ||
    !imgLoaded;

  const goNext = useCallback(() => {
    if (safeIndex < group.statuses.length - 1) {
      setIndex((i) => Math.min(group.statuses.length - 1, i + 1));
    } else {
      onClose();
    }
  }, [group.statuses.length, onClose, safeIndex]);

  const goPrev = useCallback(() => {
    if (safeIndex > 0) {
      setIndex((i) => Math.max(0, i - 1));
    } else {
      setProgress(0);
    }
  }, [safeIndex]);

  useEffect(() => {
    setShowViewers(false);
    setViewers([]);
    setProgress(0);
    setManualPaused(false);
    setUseRawVideoFallback(false);
    setVideoDurationMs(null);
    lastTickRef.current = null;
    if (!isVideoStory) {
      const img = statusImgRef.current;
      if (current?.id && img && img.complete && img.naturalWidth > 0) {
        setLoadedStatusId(current.id);
      }
    }
    if (current && (!selfUid || current.authorUid !== selfUid)) {
      onRecordView(current);
    }
  }, [current?.id, isVideoStory, selfUid]);

  // Keep video story playback & saved original sound volume synced with pause state
  useEffect(() => {
    if (!isVideoStory) return;
    const video = statusVideoRef.current;
    if (!video) return;
    video.volume = Math.max(0, Math.min(1, statusVideoVolume / 100));
    video.muted = statusVideoVolume === 0;
    if (isPaused) {
      video.pause();
    } else {
      const promise = video.play();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          video.muted = true;
          video.play().catch(() => {});
        });
      }
    }
  }, [isVideoStory, isPaused, current?.id, statusVideoVolume]);

  // Smooth auto-advance timer (pauses cleanly when holding, typing, or viewing list)
  useEffect(() => {
    if (!current || isPaused) {
      lastTickRef.current = null;
      return;
    }
    let rafId = 0;
    const step = (now: number) => {
      if (lastTickRef.current === null) {
        lastTickRef.current = now;
      }
      const delta = Math.max(0, now - lastTickRef.current);
      lastTickRef.current = now;
      setProgress((prev) => {
        const next = prev + delta / effectiveDurationMs;
        if (next >= 1) {
          window.setTimeout(goNext, 0);
          return 1;
        }
        return next;
      });
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [current, effectiveDurationMs, goNext, isPaused]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (replyFocused) {
        if (event.key === 'Escape') {
          setReplyFocused(false);
        }
        return;
      }
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowRight') {
        goNext();
      } else if (event.key === 'ArrowLeft') {
        goPrev();
      } else if (event.key === ' ') {
        event.preventDefault();
        setManualPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [goNext, goPrev, onClose, replyFocused]);

  if (!current) return null;

  const flashFeedback = (msg: string) => {
    setSentFeedback(msg);
    if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setSentFeedback(null);
    }, 1800);
  };

  const handleToggleViewers = async () => {
    const next = !showViewers;
    setShowViewers(next);
    if (next && onLoadViewers) {
      setLoadingViewers(true);
      try {
        const list = await onLoadViewers(current.id);
        setViewers(list);
      } finally {
        setLoadingViewers(false);
      }
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await onDeleteStatus(current);
      if (group.statuses.length <= 1) {
        onClose();
      } else if (safeIndex >= group.statuses.length - 1) {
        setIndex(Math.max(0, safeIndex - 1));
      }
    } finally {
      setDeleting(false);
    }
  };

  const handleQuickReaction = async (emoji: string) => {
    if (!onReplyToStatus || sendingReply) return;
    setFloatingEmoji({ emoji, key: Date.now() });
    playPopSound();
    const text = buildStoryReplyChatMessage({ text: emoji, isReaction: true });
    setSendingReply(true);
    try {
      await onReplyToStatus(current, text);
      flashFeedback(`Sent ${emoji}`);
    } finally {
      setSendingReply(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onReplyToStatus || sendingReply || !replyDraft.trim()) return;
    const text = buildStoryReplyChatMessage({ text: replyDraft });
    setSendingReply(true);
    try {
      await onReplyToStatus(current, text);
      setReplyDraft('');
      setReplyFocused(false);
      playPopSound();
      flashFeedback('Reply sent');
    } finally {
      setSendingReply(false);
    }
  };

  const handleStagePointerDown = () => {
    didHoldRef.current = false;
    if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      didHoldRef.current = true;
      setHoldingPause(true);
    }, 180);
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (holdingPause || didHoldRef.current) {
      setHoldingPause(false);
      didHoldRef.current = false;
      return;
    }
    if (showViewers || replyFocused) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
    if (ratio < 0.3) {
      goPrev();
    } else {
      goNext();
    }
  };

  const handleStagePointerCancel = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldingPause(false);
    didHoldRef.current = false;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black p-0 sm:bg-[#0E0B16]/90 sm:p-6 sm:backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${group.authorName} status viewer`}
      data-testid="story-viewer-modal"
    >
      <div className="relative h-dvh w-screen overflow-hidden bg-black text-white sm:h-[90dvh] sm:max-h-[840px] sm:w-full sm:max-w-[440px] sm:rounded-[24px] sm:border sm:border-white/15 sm:shadow-2xl">
        {/* Full-size background image or video */}
        <div
          onPointerDown={handleStagePointerDown}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerCancel}
          onPointerLeave={handleStagePointerCancel}
          className="absolute inset-0 bg-black select-none touch-manipulation"
        >
          {!imgLoaded && (
            <div className="absolute inset-0 animate-pulse bg-white/10" />
          )}
          {isVideoStory ? (
            <video
              key={current.id}
              ref={statusVideoRef}
              src={useRawVideoFallback ? current.imageUrl : getPlayableVideoUrl(current.imageUrl)}
              poster={getCloudinaryVideoPosterUrl(current.imageUrl) || undefined}
              playsInline
              loop
              muted={statusVideoVolume === 0}
              preload="auto"
              onLoadedMetadata={(e) => {
                e.currentTarget.volume = Math.max(0, Math.min(1, statusVideoVolume / 100));
                const dur = e.currentTarget.duration;
                if (Number.isFinite(dur) && dur > 0) {
                  setVideoDurationMs(Math.round(dur * 1000));
                }
              }}
              onLoadedData={() => setLoadedStatusId(current.id)}
              onCanPlay={() => setLoadedStatusId(current.id)}
              onError={() => {
                if (!useRawVideoFallback && getPlayableVideoUrl(current.imageUrl) !== current.imageUrl) {
                  setUseRawVideoFallback(true);
                } else {
                  setLoadedStatusId(current.id);
                }
              }}
              className={`h-full w-full object-contain bg-black transition-opacity duration-200 ${
                imgLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ) : (
            <img
              ref={statusImgRef}
              src={current.imageUrl}
              alt={statusCleanCaption || `${group.authorName} status`}
              referrerPolicy="no-referrer"
              draggable={false}
              onLoad={() => setLoadedStatusId(current.id)}
              className={`h-full w-full object-cover object-center transition-opacity duration-200 ${
                imgLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}
          {statusLyrics && (
            <LyricsOverlay
              lyrics={statusLyrics}
              musicLabel={statusMusicLabel}
              isPlaying={!isPaused && statusMusicVolume > 0}
            />
          )}
        </div>

        {/* Floating emoji burst when reacting to a story */}
        {floatingEmoji && (
          <div
            key={floatingEmoji.key}
            aria-hidden="true"
            className="story-emoji-float pointer-events-none fixed left-1/2 top-1/2 z-40 text-6xl drop-shadow-2xl sm:absolute"
          >
            {floatingEmoji.emoji}
          </div>
        )}

        {/* Readability gradients */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 via-black/35 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/85 via-black/45 to-transparent"
        />

        {/* Top overlay: animated progress segments + header */}
        <div className="absolute inset-x-0 top-0 z-20 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex gap-1.5 px-3 sm:px-4">
            {group.statuses.map((st, i) => {
              const fillWidth =
                i < safeIndex ? 100 : i === safeIndex ? Math.min(100, progress * 100) : 0;
              return (
                <div
                  key={st.id}
                  className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
                >
                  <div
                    style={{ width: `${fillWidth}%` }}
                    className="keep-light-surface h-full rounded-full bg-white transition-[width] duration-75 ease-linear"
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 px-3 py-2.5 sm:px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar
                initials={group.authorInitials}
                color={group.avatarColor}
                photoUrl={group.authorPhotoURL}
                size="sm"
                shape="circle"
                alt={group.authorName}
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white drop-shadow-sm">
                  {isOwner ? 'Your status' : group.authorName}
                </p>
                <p className="flex items-center gap-1.5 text-xs text-white/85 whitespace-nowrap drop-shadow-sm">
                  <span className="shrink-0">{formatRelativeTime(current.createdAtMs)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex shrink-0 items-center gap-1">
                    {current.visibility === 'public' ? (
                      <Globe className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <Users className="h-3 w-3" aria-hidden="true" />
                    )}
                    {current.visibility === 'public' ? 'Public' : 'Friends'}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setManualPaused((p) => !p)}
                aria-label={manualPaused ? 'Play story' : 'Pause story'}
                data-testid="toggle-story-pause"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-xs hover:bg-black/65"
              >
                {manualPaused ? (
                  <Play className="h-4 w-4 fill-white" />
                ) : (
                  <Pause className="h-4 w-4" />
                )}
              </button>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={deleting}
                  data-testid="delete-status-button"
                  aria-label="Delete status"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-xs hover:bg-[#D93D43]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close status viewer"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-xs hover:bg-black/65"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Desktop Prev / Next arrows */}
        {safeIndex > 0 && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous status"
            className="hidden sm:inline-flex absolute left-2 top-1/2 z-20 -translate-y-1/2 h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs hover:bg-black/70"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        {safeIndex < group.statuses.length - 1 && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Next status"
            className="hidden sm:inline-flex absolute right-2 top-1/2 z-20 -translate-y-1/2 h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs hover:bg-black/70"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}

        {/* Sent feedback pill */}
        {sentFeedback && (
          <div className="pointer-events-none absolute left-1/2 bottom-36 z-30 -translate-x-1/2 rounded-full bg-white/95 px-4 py-1.5 text-xs font-bold text-[#201C2B] shadow-lg">
            {sentFeedback}
          </div>
        )}

        {/* Bottom overlay: music pill, caption, viewers bar OR IG/FB reply & reactions */}
        <div className="absolute inset-x-0 bottom-0 z-20 space-y-2.5 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {statusMusicLabel && (
            isVideoStory && statusHideMusicDetails ? (
              <PostMusicPill
                label={statusMusicLabel}
                externalPlaying={!isPaused}
                muted={statusMusicVolume === 0}
                volume={Math.max(0, Math.min(1, statusMusicVolume / 100))}
                headless
              />
            ) : (
              <div className={`flex ${statusHideMusicDetails ? 'justify-end' : 'justify-center'}`}>
                <PostMusicPill
                  label={statusMusicLabel}
                  externalPlaying={!isPaused}
                  muted={statusMusicVolume === 0}
                  volume={Math.max(0, Math.min(1, statusMusicVolume / 100))}
                  compactHidden={statusHideMusicDetails}
                />
              </div>
            )
          )}

          {statusCleanCaption && (
            <p className="text-center text-sm font-medium leading-relaxed text-white drop-shadow-sm">
              {parseTextWithMentions(statusCleanCaption).map((seg, i) =>
                seg.type === 'mention' && seg.username ? (
                  <button
                    key={`${seg.username}-${i}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMentionClick?.(seg.username!);
                    }}
                    className="inline rounded-md bg-white/20 px-1.5 py-0.5 font-semibold text-white backdrop-blur-xs hover:bg-white/30 transition cursor-pointer"
                  >
                    {seg.value}
                  </button>
                ) : (
                  <React.Fragment key={i}>{seg.value}</React.Fragment>
                ),
              )}
            </p>
          )}

          {isOwner ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => void handleToggleViewers()}
                data-testid="toggle-status-viewers"
                className="inline-flex min-h-[38px] items-center gap-2 rounded-full bg-black/45 px-3.5 text-xs font-semibold text-white backdrop-blur-xs hover:bg-black/65"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Viewed by {current.viewsCount}{' '}
                  {current.viewsCount === 1 ? 'person' : 'people'}
                </span>
              </button>

              {showViewers && (
                <div className="max-h-40 space-y-2 overflow-y-auto rounded-2xl border border-white/15 bg-black/75 p-3 backdrop-blur-md">
                  {loadingViewers ? (
                    <p className="text-xs text-white/75">Loading viewers…</p>
                  ) : viewers.length === 0 ? (
                    <p className="text-xs text-white/75">
                      {current.viewsCount > 0
                        ? `${current.viewsCount} friend view recorded.`
                        : 'No one has viewed this status yet.'}
                    </p>
                  ) : (
                    viewers.map((viewer) => (
                      <div key={viewer.viewerUid} className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar
                            initials={viewer.viewerInitials}
                            color={viewer.viewerColor}
                            photoUrl={viewer.viewerPhotoURL}
                            size="sm"
                            shape="circle"
                            alt={viewer.viewerName}
                          />
                          <span className="truncate font-semibold text-white">{viewer.viewerName}</span>
                        </div>
                        <span className="shrink-0 whitespace-nowrap text-white/70">
                          {formatRelativeTime(viewer.viewedAtMs)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ) : (
            onReplyToStatus && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-1 px-1">
                  {STORY_QUICK_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      disabled={sendingReply}
                      onClick={() => void handleQuickReaction(emoji)}
                      aria-label={`React ${emoji} to story`}
                      data-testid={`story-react-${emoji}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-xl backdrop-blur-xs transition-transform hover:scale-125 active:scale-95 disabled:opacity-50"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => void handleReplySubmit(e)}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    onFocus={() => setReplyFocused(true)}
                    onBlur={() => setReplyFocused(false)}
                    maxLength={240}
                    placeholder={`Reply to ${group.authorName}…`}
                    data-testid="story-reply-input"
                    className="min-h-[42px] min-w-0 flex-1 rounded-full border border-white/35 bg-black/45 px-4 text-sm text-white placeholder:text-white/70 backdrop-blur-md focus:border-white focus:outline-none"
                  />
                  {replyDraft.trim() && (
                    <button
                      type="submit"
                      disabled={sendingReply}
                      aria-label="Send story reply"
                      data-testid="story-reply-send"
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1877F2] text-white shadow-lg hover:bg-[#1567D3] disabled:opacity-60"
                    >
                      <Send className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </form>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};

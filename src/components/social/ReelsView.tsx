import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Film,
  Flag,
  Globe,
  Heart,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Share2,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  Person,
  PostComment,
  PostVisibility,
  SocialPost,
  UserProfile,
} from '../../types';
import {
  materializeVideoFileForMobile,
  type ProcessedImageResult,
} from '../../services/storageMediaService';
import { subscribeToPostComments } from '../../services/socialService';
import {
  extractThumbnailFromCaption,
  filterReelPosts,
  formatRelativeTime,
  getCloudinaryVideoPosterUrl,
  getPlayableVideoUrl,
  MAX_POST_VIDEO_BYTES,
  parseSavedPostIds,
  SAVED_POSTS_STORAGE_KEY,
  SOCIAL_LIMITS,
  toggleSavedPostId,
} from '../../utils/socialFeedLogic';
import { isVideoFileCandidate } from '../../utils/mediaUploadLogic';
import { appendCustomMusicTagToCaption } from '../../utils/photoEditorLogic';
import { extractMusicMetaFromCaption } from '../../utils/musicSearch';
import {
  RealtimeCameraModal,
  type RealtimeCameraCaptureResult,
} from '../media/RealtimeCameraModal';
import { MediaSourceSheet } from '../media/MediaSourceSheet';
import {
  loadUserAppSettings,
  subscribeUserAppSettings,
  type UserAppSettings,
} from '../../utils/userSettings';
import { Avatar } from '../Avatar';
import { FbStoryEditor } from './FbStoryEditor';
import { FullPageCommentsSheet } from './FullPageCommentsSheet';
import { LyricsOverlay } from './LyricsOverlay';
import { PostMusicPill } from './PostMusicPill';
import { ShareSheetModal } from './ShareSheetModal';

interface ReelsViewProps {
  profile: UserProfile;
  posts: SocialPost[];
  likedPostIds: string[];
  commentsByPostId: Record<string, PostComment[]>;
  friends: Person[];
  selfUid?: string;
  isLiveMode?: boolean;
  loadingPosts?: boolean;
  hasMorePosts?: boolean;
  loadingMorePosts?: boolean;
  onLoadMorePosts?: () => void;
  onCreatePost: (params: {
    imageResult?: ProcessedImageResult;
    videoFile?: File;
    videoPreviewUrl?: string;
    thumbnailImage?: ProcessedImageResult | null;
    caption: string;
    visibility: PostVisibility;
  }) => Promise<void>;
  onDeletePost: (post: SocialPost) => Promise<void>;
  onToggleLike: (post: SocialPost) => Promise<void>;
  onAddComment: (postId: string, text: string) => Promise<void>;
  onDeleteComment: (postId: string, commentId: string) => Promise<void>;
  onSharePostToPerson: (
    post: SocialPost,
    person: Person,
    options?: { note?: string; silent?: boolean },
  ) => Promise<void> | void;
  onRepostPost?: (
    post: SocialPost,
    options?: { note?: string; visibility?: PostVisibility },
  ) => Promise<void> | void;
  onSharePostToStory?: (post: SocialPost) => Promise<void> | void;
  onNotify?: (message: string) => void;
  onReportPost: (post: SocialPost) => void;
  focusReelId?: string | null;
  focusOpenComments?: boolean;
  onConsumeFocusReel?: () => void;
}

interface ReelSlideProps {
  reel: SocialPost;
  isActive: boolean;
  isMuted: boolean;
  autoplayEnabled: boolean;
  dataSaver: boolean;
  doubleTapEnabled: boolean;
  isLiked: boolean;
  isSaved: boolean;
  isOwner: boolean;
  isHeartBurst: boolean;
  onToggleMute: () => void;
  onToggleLike: () => void;
  onDoubleTapLike: () => void;
  onToggleSave: () => void;
  onOpenComments: () => void;
  onOpenShare: () => void;
  onDelete: () => Promise<void>;
  onReport: () => void;
}

const ReelSlide: React.FC<ReelSlideProps> = ({
  reel,
  isActive,
  isMuted,
  autoplayEnabled,
  dataSaver,
  doubleTapEnabled,
  isLiked,
  isSaved,
  isOwner,
  isHeartBurst,
  onToggleMute,
  onToggleLike,
  onDoubleTapLike,
  onToggleSave,
  onOpenComments,
  onOpenShare,
  onDelete,
  onReport,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const singleTapTimerRef = useRef<number | null>(null);
  const lastTouchTapRef = useRef<{ time: number; firedAt: number }>({ time: 0, firedAt: 0 });
  const prevTouchTapTimeRef = useRef<number>(0);
  const [userPaused, setUserPaused] = useState(false);
  const [playIconFlash, setPlayIconFlash] = useState<'play' | 'pause' | null>(null);
  const [progress, setProgress] = useState(0);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [useRawVideoFallback, setUseRawVideoFallback] = useState(false);
  const [appHidden, setAppHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden,
  );

  useEffect(() => {
    const handleVisibility = () => {
      const hidden = Boolean(document.hidden);
      setAppHidden(hidden);
      if (hidden) {
        videoRef.current?.pause();
      }
    };
    const forcePause = () => {
      setAppHidden(true);
      videoRef.current?.pause();
    };
    const handlePageShow = () => {
      setAppHidden(Boolean(document.hidden));
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', forcePause);
    window.addEventListener('pageshow', handlePageShow);
    document.addEventListener('freeze', forcePause);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', forcePause);
      window.removeEventListener('pageshow', handlePageShow);
      document.removeEventListener('freeze', forcePause);
    };
  }, []);

  const playableVideoUrl = useMemo(
    () => (useRawVideoFallback ? reel.imageUrl : getPlayableVideoUrl(reel.imageUrl)),
    [reel.imageUrl, useRawVideoFallback],
  );
  const reelPosterUrl = useMemo(
    () =>
      reel.thumbnailUrl ||
      extractThumbnailFromCaption(reel.caption).thumbnailUrl ||
      getCloudinaryVideoPosterUrl(reel.imageUrl) ||
      undefined,
    [reel.imageUrl, reel.thumbnailUrl, reel.caption],
  );

  const {
    cleanCaption: cleanedCaption,
    label: musicLabel,
    hideDetails: hideMusicDetails,
    lyrics: reelLyrics,
    videoVolume: reelVideoVolume,
    musicVolume: reelMusicVolume,
  } = useMemo(() => extractMusicMetaFromCaption(reel.caption), [reel.caption]);

  // Play / pause video based on active visibility, autoplay preference, and manual pause state
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = Math.max(0, Math.min(1, reelVideoVolume / 100));
    video.muted = isMuted || reelVideoVolume === 0;
    if (isActive && !userPaused && autoplayEnabled && !appHidden) {
      const promise = video.play();
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          // Fallback to muted playback if browser blocks unmuted autoplay
          if (!video.muted) {
            video.muted = true;
            video.play().catch(() => {});
          }
        });
      }
    } else {
      video.pause();
      if (!isActive) {
        setUserPaused(false);
        setMenuOpen(false);
        setCaptionExpanded(false);
        try {
          video.currentTime = 0;
        } catch {
          // Ignore seek errors before metadata loads
        }
        setProgress(0);
      }
    }
  }, [isActive, isMuted, userPaused, autoplayEnabled, appHidden, musicLabel, reelVideoVolume]);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
      }
    };
  }, []);

  const flashPlayPause = (state: 'play' | 'pause') => {
    setPlayIconFlash(state);
    window.setTimeout(() => setPlayIconFlash((prev) => (prev === state ? null : prev)), 550);
  };

  const togglePlayPause = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || userPaused) {
      setUserPaused(false);
      video.volume = Math.max(0, Math.min(1, reelVideoVolume / 100));
      video.muted = isMuted || reelVideoVolume === 0;
      video.play().catch(() => {});
      flashPlayPause('play');
    } else {
      setUserPaused(true);
      video.pause();
      flashPlayPause('pause');
    }
  };

  const handleStageTouchEnd = () => {
    const now = Date.now();
    lastTouchTapRef.current = { time: now, firedAt: now };
    if (singleTapTimerRef.current) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
    if (now - prevTouchTapTimeRef.current < 300) {
      prevTouchTapTimeRef.current = 0;
      if (doubleTapEnabled) {
        onDoubleTapLike();
      } else {
        togglePlayPause();
      }
      return;
    }
    prevTouchTapTimeRef.current = now;
    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null;
      togglePlayPause();
    }, 260);
  };

  const handleStageClick = (e: React.MouseEvent) => {
    if (Date.now() - lastTouchTapRef.current.firedAt < 500) return;
    if (e.detail === 2) {
      if (singleTapTimerRef.current) {
        window.clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      if (doubleTapEnabled) {
        onDoubleTapLike();
      } else {
        togglePlayPause();
      }
      return;
    }
    if (singleTapTimerRef.current) {
      window.clearTimeout(singleTapTimerRef.current);
    }
    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null;
      togglePlayPause();
    }, 240);
  };

  const handleDeleteClick = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete();
      setMenuOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const isLongCaption = cleanedCaption.length > 110;

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-black select-none">
      <video
        ref={videoRef}
        src={playableVideoUrl?.trim() || undefined}
        poster={reelPosterUrl}
        loop
        playsInline
        muted={isMuted || reelVideoVolume === 0}
        preload={dataSaver ? 'none' : isActive ? 'auto' : 'metadata'}
        onError={() => {
          if (!useRawVideoFallback && playableVideoUrl !== reel.imageUrl) {
            setUseRawVideoFallback(true);
          }
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (el.duration > 0 && Number.isFinite(el.duration)) {
            setProgress(Math.min(1, Math.max(0, el.currentTime / el.duration)));
          }
        }}
        className="max-h-full max-w-full h-full w-full object-contain bg-black"
      />
      {reelLyrics && (
        <LyricsOverlay
          lyrics={reelLyrics}
          musicLabel={musicLabel}
          isPlaying={
            isActive && !userPaused && autoplayEnabled && !appHidden && !isMuted && reelMusicVolume > 0
          }
        />
      )}

      {/* Tap / double-tap gesture layer */}
      <div
        role="button"
        tabIndex={0}
        aria-label={userPaused || !autoplayEnabled ? 'Play reel' : 'Pause reel'}
        onClick={handleStageClick}
        onTouchEnd={handleStageTouchEnd}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            togglePlayPause();
          }
        }}
        className="absolute inset-0 z-10 cursor-pointer"
      />

      {/* Center play/pause visual cue */}
      {(playIconFlash || userPaused || !autoplayEnabled) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs">
            {playIconFlash === 'play' ? (
              <Play className="h-7 w-7 fill-white translate-x-0.5" />
            ) : (
              <Pause className="h-7 w-7 fill-white" />
            )}
          </span>
        </div>
      )}

      {/* Instagram-style double-tap heart burst (uses absolute left-1/2 top-1/2 to match keyframe translate) */}
      {isHeartBurst && (
        <span
          aria-hidden="true"
          className="ig-heart-burst pointer-events-none absolute left-1/2 top-1/2 z-30"
        >
          <Heart className="h-28 w-28 fill-[#FF4D6D] text-white drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]" />
        </span>
      )}

      {/* Measured contrast scrim at bottom */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-60 bg-gradient-to-t from-black/85 via-black/40 to-transparent"
      />

      {/* Top scrim for header legibility */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-24 bg-gradient-to-b from-black/65 to-transparent"
      />

      {/* Right vertical action rail (FB/IG Reels clean icon-only style) */}
      <div
        className="absolute bottom-7 right-2.5 z-20 flex flex-col items-center gap-3.5"
        onClick={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onToggleLike}
          aria-label={isLiked ? 'Unlike reel' : 'Like reel'}
          aria-pressed={isLiked}
          className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 text-white active:scale-90 transition-transform"
        >
          <Heart
            className={`h-7 w-7 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${
              isLiked ? 'fill-[#FF3040] text-[#FF3040]' : 'text-white'
            }`}
            aria-hidden="true"
          />
          {reel.likesCount > 0 && (
            <span className="text-xs font-semibold tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
              {reel.likesCount.toLocaleString()}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenComments}
          aria-label="Open reel comments"
          className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 text-white active:scale-90 transition-transform"
        >
          <MessageCircle
            className="h-7 w-7 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
            aria-hidden="true"
          />
          {reel.commentsCount > 0 && (
            <span className="text-xs font-semibold tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
              {reel.commentsCount.toLocaleString()}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onOpenShare}
          aria-label="Share reel"
          className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center text-white active:scale-90 transition-transform"
        >
          <Share2
            className="h-6 w-6 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={onToggleSave}
          aria-label={isSaved ? 'Remove reel from saved' : 'Save reel'}
          aria-pressed={isSaved}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center text-white active:scale-90 transition-transform"
        >
          <Bookmark
            className={`h-6 w-6 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${
              isSaved ? 'fill-white text-white' : 'text-white'
            }`}
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? 'Unmute reel' : 'Mute reel'}
          aria-pressed={!isMuted}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center text-white active:scale-90 transition-transform"
        >
          {isMuted ? (
            <VolumeX className="h-6 w-6 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]" aria-hidden="true" />
          ) : (
            <Volume2 className="h-6 w-6 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]" aria-hidden="true" />
          )}
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="More reel options"
            aria-expanded={menuOpen}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center text-white active:scale-90 transition-transform"
          >
            <MoreHorizontal className="h-6 w-6 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute bottom-12 right-0 w-44 overflow-hidden rounded-2xl border border-white/15 bg-[#1B1726]/95 p-1.5 text-sm text-white shadow-2xl backdrop-blur-md"
            >
              {isOwner ? (
                <button
                  type="button"
                  role="menuitem"
                  disabled={deleting}
                  onClick={() => void handleDeleteClick()}
                  className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left font-medium text-[#FF8A8E] hover:bg-white/10 disabled:opacity-60"
                >
                  {deleting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  Delete reel
                </button>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onReport();
                  }}
                  className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 text-left font-medium text-white hover:bg-white/10"
                >
                  <Flag className="h-4 w-4" aria-hidden="true" />
                  Report reel
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom-left creator metadata, caption, and music */}
      <div
        className="absolute bottom-6 left-4 right-20 z-20 space-y-2.5 text-white"
        onClick={(e) => e.stopPropagation()}
        onTouchEnd={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5">
          <Avatar
            initials={reel.authorInitials}
            color={reel.avatarColor}
            photoUrl={reel.authorPhotoURL}
            size="sm"
            alt={reel.authorName}
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight drop-shadow">
              {reel.authorName}
            </p>
            <p className="flex items-center gap-1.5 text-xs text-white/80 drop-shadow">
              {reel.authorUsername && <span>@{reel.authorUsername}</span>}
              {reel.authorUsername && <span aria-hidden="true">·</span>}
              <span>{formatRelativeTime(reel.createdAtMs)}</span>
              <span aria-hidden="true">·</span>
              {reel.visibility === 'friends' ? (
                <Users className="h-3 w-3" aria-label="Friends only" />
              ) : (
                <Globe className="h-3 w-3" aria-label="Public" />
              )}
            </p>
          </div>
        </div>

        {cleanedCaption && (
          <div className="text-sm leading-snug text-white/95 drop-shadow">
            <p className={captionExpanded ? 'whitespace-pre-wrap break-words' : 'line-clamp-2 break-words'}>
              {cleanedCaption}
            </p>
            {isLongCaption && (
              <button
                type="button"
                onClick={() => setCaptionExpanded((prev) => !prev)}
                className="mt-0.5 text-xs font-semibold text-white/80 hover:text-white"
              >
                {captionExpanded ? 'Show less' : 'See more'}
              </button>
            )}
          </div>
        )}

        {musicLabel && (
          hideMusicDetails ? (
            <PostMusicPill
              label={musicLabel}
              externalPlaying={isActive && !userPaused && autoplayEnabled && !appHidden}
              muted={isMuted || reelMusicVolume === 0}
              volume={Math.max(0, Math.min(1, reelMusicVolume / 100))}
              headless
            />
          ) : (
            <div className="pt-0.5">
              <PostMusicPill
                label={musicLabel}
                externalPlaying={isActive && !userPaused && autoplayEnabled && !appHidden}
                muted={isMuted || reelMusicVolume === 0}
                volume={Math.max(0, Math.min(1, reelMusicVolume / 100))}
              />
            </div>
          )
        )}
      </div>

      {/* Bottom playback progress bar (compositor-only scaleX) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-0.5 bg-white/25"
      >
        <div
          className="keep-light-surface h-full origin-left bg-white transition-transform duration-150 linear"
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>
    </div>
  );
};

export const ReelsView: React.FC<ReelsViewProps> = ({
  profile,
  posts,
  likedPostIds,
  commentsByPostId,
  friends,
  selfUid,
  isLiveMode = false,
  loadingPosts = false,
  hasMorePosts = false,
  loadingMorePosts = false,
  onLoadMorePosts,
  onCreatePost,
  onDeletePost,
  onToggleLike,
  onAddComment,
  onDeleteComment,
  onSharePostToPerson,
  onRepostPost,
  onSharePostToStory,
  onNotify,
  onReportPost,
  focusReelId = null,
  focusOpenComments = false,
  onConsumeFocusReel,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const localVideoInputRef = useRef<HTMLInputElement | null>(null);
  const activePreviewUrlRef = useRef<string | null>(null);

  const [savedPostIds, setSavedPostIds] = useState<string[]>(() => {
    try {
      return parseSavedPostIds(window.localStorage.getItem(SAVED_POSTS_STORAGE_KEY));
    } catch {
      return [];
    }
  });
  const [appSettings, setAppSettings] = useState<UserAppSettings>(() => loadUserAppSettings());
  const [filterMode, setFilterMode] = useState<'all' | 'saved'>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(() => loadUserAppSettings().reelsStartMuted);
  const [heartBurstId, setHeartBurstId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [videoReadFailed, setVideoReadFailed] = useState(false);
  const [pickingVideo, setPickingVideo] = useState(false);
  const [editorVideoSource, setEditorVideoSource] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);
  const [visibility, setVisibility] = useState<PostVisibility>(
    () => loadUserAppSettings().defaultPostVisibility,
  );

  useEffect(() => {
    return subscribeUserAppSettings((next) => {
      setAppSettings(next);
      setVisibility(next.defaultPostVisibility);
      setIsMuted(next.reelsStartMuted);
    });
  }, []);

  const [commentsReelId, setCommentsReelId] = useState<string | null>(null);
  const [liveComments, setLiveComments] = useState<PostComment[]>([]);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);

  const [shareReel, setShareReel] = useState<SocialPost | null>(null);

  const allReels = useMemo(() => filterReelPosts(posts), [posts]);
  const savedReelCount = useMemo(
    () => allReels.filter((r) => savedPostIds.includes(r.id)).length,
    [allReels, savedPostIds],
  );
  const [sourceMenuOpen, setSourceMenuOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const visibleReels = useMemo(
    () =>
      filterMode === 'saved'
        ? allReels.filter((r) => savedPostIds.includes(r.id))
        : allReels,
    [allReels, filterMode, savedPostIds],
  );

  useEffect(() => {
    if (filterMode === 'saved' && savedReelCount === 0) {
      setFilterMode('all');
    }
  }, [filterMode, savedReelCount]);

  useEffect(() => {
    if (activeIndex >= visibleReels.length && visibleReels.length > 0) {
      setActiveIndex(visibleReels.length - 1);
    }
  }, [activeIndex, visibleReels.length]);

  useEffect(() => {
    if (!focusReelId || allReels.length === 0) return;
    const idx = allReels.findIndex((r) => r.id === focusReelId);
    if (idx === -1) return;
    setFilterMode('all');
    setActiveIndex(idx);
    const timer = window.setTimeout(() => {
      const targetSlide = slideRefs.current[idx];
      if (targetSlide) {
        targetSlide.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      if (focusOpenComments) {
        setCommentsReelId(focusReelId);
      }
    }, 100);
    onConsumeFocusReel?.();
    return () => window.clearTimeout(timer);
  }, [focusReelId, focusOpenComments, allReels, onConsumeFocusReel]);

  useEffect(() => {
    return () => {
      if (activePreviewUrlRef.current) {
        URL.revokeObjectURL(activePreviewUrlRef.current);
        activePreviewUrlRef.current = null;
      }
    };
  }, []);

  const clearVideoEditor = (revokeUrl: boolean) => {
    if (revokeUrl && activePreviewUrlRef.current) {
      URL.revokeObjectURL(activePreviewUrlRef.current);
      activePreviewUrlRef.current = null;
    } else if (!revokeUrl) {
      activePreviewUrlRef.current = null;
    }
    setEditorVideoSource(null);
  };

  // Track which reel slide is in view
  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root || visibleReels.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx = -1;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.intersectionRatio > bestRatio) {
            const idxAttr = (entry.target as HTMLElement).dataset.reelIndex;
            const parsed = idxAttr ? Number(idxAttr) : -1;
            if (parsed >= 0) {
              bestRatio = entry.intersectionRatio;
              bestIdx = parsed;
            }
          }
        }
        if (bestIdx >= 0 && bestRatio >= 0.55) {
          setActiveIndex(bestIdx);
        }
      },
      { root, threshold: [0.35, 0.55, 0.8] },
    );

    slideRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [visibleReels]);

  // Live comments subscription for currently open reel
  useEffect(() => {
    if (!isLiveMode || !commentsReelId) {
      setLiveComments([]);
      return;
    }
    const unsub = subscribeToPostComments(commentsReelId, (items) => {
      setLiveComments(items);
    });
    return () => unsub();
  }, [isLiveMode, commentsReelId]);

  const scrollToIndex = useCallback(
    (nextIndex: number) => {
      const bounded = Math.max(0, Math.min(visibleReels.length - 1, nextIndex));
      const target = slideRefs.current[bounded];
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setActiveIndex(bounded);
    },
    [visibleReels.length],
  );

  // Desktop keyboard navigation
  useEffect(() => {
    if (commentsReelId || shareReel || editorVideoSource) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      } else if (e.key === 'm' || e.key === 'M') {
        setIsMuted((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, commentsReelId, shareReel, editorVideoSource, scrollToIndex]);

  const handleToggleSave = (postId: string) => {
    setSavedPostIds((prev) => {
      const next = toggleSavedPostId(prev, postId);
      try {
        window.localStorage.setItem(SAVED_POSTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const handleDoubleTapLike = (reel: SocialPost) => {
    setHeartBurstId(reel.id);
    window.setTimeout(
      () => setHeartBurstId((prev) => (prev === reel.id ? null : prev)),
      750,
    );
    if (!likedPostIds.includes(reel.id)) {
      void onToggleLike(reel);
    }
  };

  const processReelVideoFile = async (file: File) => {
    setUploadError(null);
    setVideoReadFailed(false);

    if (!isVideoFileCandidate(file)) {
      setUploadError('Please choose a valid video file for your Reel.');
      return;
    }
    if (file.size === 0) {
      setUploadError('Selected video appears empty. Please try another clip.');
      return;
    }
    if (file.size > MAX_POST_VIDEO_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      setUploadError(
        `This clip is ${sizeMb} MB. Please pick a Reel under 50 MB so it uploads cleanly.`,
      );
      return;
    }

    setPickingVideo(true);
    try {
      const snapped = await materializeVideoFileForMobile(file);
      if (snapped.readError) {
        URL.revokeObjectURL(snapped.previewUrl);
        setVideoReadFailed(true);
        setUploadError(
          'This video could not be opened from your gallery. Save it to phone storage or tap "Choose from Files".',
        );
        return;
      }
      if (activePreviewUrlRef.current) {
        URL.revokeObjectURL(activePreviewUrlRef.current);
      }
      activePreviewUrlRef.current = snapped.previewUrl;
      setEditorVideoSource({ file: snapped.file, previewUrl: snapped.previewUrl });
    } finally {
      setPickingVideo(false);
    }
  };

  const handlePickVideo = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      await processReelVideoFile(file);
    } finally {
      input.value = '';
    }
  };

  const commentsReel = commentsReelId
    ? allReels.find((r) => r.id === commentsReelId) ?? null
    : null;
  const activeComments = commentsReel
    ? isLiveMode
      ? liveComments
      : commentsByPostId[commentsReel.id] ?? []
    : [];

  return (
    <div className="relative flex h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] w-full flex-col overflow-hidden bg-black lg:h-[calc(100dvh-3rem)] lg:rounded-[24px] lg:shadow-2xl">
      {/* Compact translucent Reels header */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <h1 className="font-display text-lg font-bold tracking-tight text-white drop-shadow whitespace-nowrap shrink-0">
            Reels
          </h1>
          {savedReelCount > 0 && (
            <div className="flex items-center gap-1 rounded-full bg-black/45 p-0.5 backdrop-blur-xs">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`min-h-[32px] rounded-full px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  filterMode === 'all'
                    ? 'keep-light-surface bg-white text-[#201C2B]'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                For you
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('saved')}
                className={`min-h-[32px] rounded-full px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  filterMode === 'saved'
                    ? 'keep-light-surface bg-white text-[#201C2B]'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                Saved ({savedReelCount})
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={pickingVideo}
          onClick={() => {
            setUploadError(null);
            setVideoReadFailed(false);
            setSourceMenuOpen(true);
          }}
          className="pointer-events-auto inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#6C4CF1] px-4 text-xs font-semibold text-white shadow-lg hover:bg-[#5738DB] active:scale-95 transition-all whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
        >
          {pickingVideo ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="h-4 w-4" aria-hidden="true" />
          )}
          {pickingVideo ? 'Opening…' : 'New Reel'}
        </button>

        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          onClick={(e) => {
            e.currentTarget.value = '';
          }}
          onChange={(e) => void handlePickVideo(e)}
          className="hidden"
          aria-label="Upload a Reel video"
        />
        <input
          ref={localVideoInputRef}
          type="file"
          accept="video/*,application/octet-stream"
          onClick={(e) => {
            e.currentTarget.value = '';
          }}
          onChange={(e) => void handlePickVideo(e)}
          className="hidden"
          aria-label="Choose Reel video from local Files"
        />
      </div>

      {uploadError && (
        <div
          role="alert"
          className="absolute inset-x-4 top-16 z-40 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#FF6B70]/40 bg-[#2C1219]/95 px-4 py-3 text-xs font-medium text-[#FFD0D2] shadow-xl backdrop-blur-md"
        >
          <span className="min-w-0 flex-1">{uploadError}</span>
          {videoReadFailed && (
            <button
              type="button"
              onClick={() => localVideoInputRef.current?.click()}
              className="shrink-0 rounded-full bg-[#6C4CF1] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#5738DB] cursor-pointer"
            >
              Choose from Files
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setUploadError(null);
              setVideoReadFailed(false);
            }}
            aria-label="Dismiss error"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main vertical snap-scroll reel stage */}
      {loadingPosts && visibleReels.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-white/80">
          <Loader2 className="h-7 w-7 animate-spin text-[#A892FF]" aria-hidden="true" />
          <p className="text-sm font-medium">Loading Reels…</p>
        </div>
      ) : visibleReels.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center text-white">
          <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white/10 text-[#C6B8FF]">
            <Film className="h-8 w-8" aria-hidden="true" />
          </span>
          <div className="max-w-xs space-y-1.5">
            <h2 className="font-display text-xl font-semibold">
              {filterMode === 'saved' ? 'No saved Reels yet' : 'Share your first Reel'}
            </h2>
            <p className="text-sm leading-relaxed text-white/70">
              {filterMode === 'saved'
                ? 'Tap the bookmark icon on any Reel to keep it right here.'
                : 'Upload a video clip (under 50 MB), add music, stickers, or captions, and share it with everyone.'}
            </p>
          </div>
          {filterMode === 'saved' ? (
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className="keep-light-surface min-h-[44px] rounded-full bg-white px-5 text-sm font-semibold text-[#201C2B] hover:opacity-90"
            >
              Browse all Reels
            </button>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setUploadError(null);
                  setSourceMenuOpen(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#6C4CF1] px-6 text-sm font-semibold text-white shadow-lg hover:bg-[#5738DB] cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Reel
              </button>
              {hasMorePosts && onLoadMorePosts && (
                <button
                  type="button"
                  onClick={onLoadMorePosts}
                  disabled={loadingMorePosts}
                  className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white hover:bg-white/20 disabled:opacity-60"
                >
                  {loadingMorePosts ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  Load older posts
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="relative flex flex-1 items-center justify-center overflow-hidden">
          <div
            ref={scrollContainerRef}
            className="h-full w-full snap-y snap-mandatory overflow-y-scroll scroll-smooth"
          >
            {visibleReels.map((reel, idx) => (
              <div
                key={reel.id}
                ref={(el) => {
                  slideRefs.current[idx] = el;
                }}
                data-reel-index={idx}
                className="h-full w-full shrink-0 snap-start snap-always"
              >
                <ReelSlide
                  reel={reel}
                  isActive={idx === activeIndex && !editorVideoSource}
                  isMuted={isMuted}
                  autoplayEnabled={appSettings.reelsAutoplay}
                  dataSaver={appSettings.dataSaver}
                  doubleTapEnabled={appSettings.doubleTapToLike}
                  isLiked={likedPostIds.includes(reel.id)}
                  isSaved={savedPostIds.includes(reel.id)}
                  isOwner={
                    reel.authorUid === (selfUid ?? 'local-self') ||
                    reel.authorUid === 'local-self'
                  }
                  isHeartBurst={heartBurstId === reel.id}
                  onToggleMute={() => setIsMuted((prev) => !prev)}
                  onToggleLike={() => void onToggleLike(reel)}
                  onDoubleTapLike={() => handleDoubleTapLike(reel)}
                  onToggleSave={() => handleToggleSave(reel.id)}
                  onOpenComments={() => {
                    setCommentDraft('');
                    setCommentsReelId(reel.id);
                  }}
                  onOpenShare={() => {
                    setShareReel(reel);
                  }}
                  onDelete={() => onDeletePost(reel)}
                  onReport={() => onReportPost(reel)}
                />
              </div>
            ))}

            {hasMorePosts && onLoadMorePosts && filterMode === 'all' && (
              <div className="flex h-44 w-full snap-start flex-col items-center justify-center gap-3 bg-[#151120] px-6 text-center text-white">
                <p className="text-sm text-white/75">Want to check older video Reels?</p>
                <button
                  type="button"
                  onClick={onLoadMorePosts}
                  disabled={loadingMorePosts}
                  className="keep-light-surface inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-[#201C2B] hover:opacity-90 disabled:opacity-60"
                >
                  {loadingMorePosts && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  Load more Reels
                </button>
              </div>
            )}
          </div>

          {/* Desktop prev/next navigation controls */}
          {visibleReels.length > 1 && (
            <div className="hidden lg:flex lg:flex-col lg:gap-3 lg:absolute lg:right-8 lg:top-1/2 lg:-translate-y-1/2">
              <button
                type="button"
                onClick={() => scrollToIndex(activeIndex - 1)}
                disabled={activeIndex === 0}
                aria-label="Previous reel"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20 disabled:opacity-35"
              >
                <ChevronUp className="h-6 w-6" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => scrollToIndex(activeIndex + 1)}
                disabled={activeIndex >= visibleReels.length - 1}
                aria-label="Next reel"
                className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20 disabled:opacity-35"
              >
                <ChevronDown className="h-6 w-6" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Full-screen Reel editor reusing FbStoryEditor */}
      {editorVideoSource && (
        <FbStoryEditor
          mode="post"
          videoSource={editorVideoSource}
          visibility={visibility}
          onChangeVisibility={setVisibility}
          onReplaceVideo={(next) => {
            if (activePreviewUrlRef.current && activePreviewUrlRef.current !== next.previewUrl) {
              URL.revokeObjectURL(activePreviewUrlRef.current);
            }
            activePreviewUrlRef.current = next.previewUrl;
            setEditorVideoSource(next);
          }}
          onCancel={() => clearVideoEditor(true)}
          onShare={async ({
            videoFile,
            thumbnailImage,
            suggestedCaption,
            musicId,
            musicLabel,
            showMusicDetails,
            lyrics,
            videoVolume,
            musicVolume,
          }) => {
            if (!videoFile) return;
            const baseCaption = (suggestedCaption ?? '').trim().slice(0, SOCIAL_LIMITS.POST_CAPTION_MAX);
            const finalCaption = appendCustomMusicTagToCaption(
              baseCaption,
              musicId ?? null,
              musicLabel ?? null,
              {
                showMusicDetails,
                lyrics: lyrics ?? null,
                videoVolume,
                musicVolume,
                maxLength: SOCIAL_LIMITS.POST_CAPTION_MAX,
              },
            ).slice(0, SOCIAL_LIMITS.POST_CAPTION_MAX);
            const previewUrl = editorVideoSource.previewUrl;
            await onCreatePost({
              videoFile,
              videoPreviewUrl: previewUrl,
              thumbnailImage: thumbnailImage ?? null,
              caption: finalCaption,
              visibility,
            });
            // Keep blob URL alive in guest mode so the published reel plays immediately
            clearVideoEditor(isLiveMode);
            setFilterMode('all');
            window.setTimeout(() => {
              scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
              setActiveIndex(0);
            }, 80);
          }}
        />
      )}

      {/* Full-page comments drawer */}
      {commentsReel && (
        <FullPageCommentsSheet
          post={commentsReel}
          profile={profile}
          comments={activeComments}
          draft={commentDraft}
          busy={commentBusy}
          isLiked={likedPostIds.includes(commentsReel.id)}
          onDraftChange={setCommentDraft}
          onToggleLike={onToggleLike}
          onSubmitText={async (text) => {
            setCommentBusy(true);
            try {
              await onAddComment(commentsReel.id, text);
            } finally {
              setCommentBusy(false);
            }
          }}
          onDeleteComment={onDeleteComment}
          resolveIsOwner={(authorUid) =>
            authorUid === (selfUid ?? 'local-self') || authorUid === 'local-self'
          }
          onClose={() => setCommentsReelId(null)}
        />
      )}

      {/* Facebook-style Share Sheet with Feed/Story composer, multi-select friends, and native More share */}
      {shareReel && (
        <ShareSheetModal
          post={shareReel}
          profile={profile}
          isReel
          friends={friends}
          onShareToFriend={onSharePostToPerson}
          onShareToFeed={onRepostPost}
          onShareToStory={onSharePostToStory}
          onNotify={onNotify}
          onClose={() => setShareReel(null)}
        />
      )}
      {sourceMenuOpen && (
        <MediaSourceSheet
          title="New Reel"
          cameraLabel="Record video"
          galleryLabel="Gallery"
          onSelectCamera={() => setCameraOpen(true)}
          onSelectGallery={() => videoInputRef.current?.click()}
          onClose={() => setSourceMenuOpen(false)}
        />
      )}
      {cameraOpen && (
        <RealtimeCameraModal
          initialMode="video"
          allowPhoto={false}
          allowVideo
          maxDurationSec={60}
          confirmLabel="Use video"
          onCapture={(result: RealtimeCameraCaptureResult) => {
            void processReelVideoFile(result.file);
          }}
          onClose={() => setCameraOpen(false)}
        />
      )}
    </div>
  );
};

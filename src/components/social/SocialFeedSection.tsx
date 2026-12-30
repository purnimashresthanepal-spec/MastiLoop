import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  Edit3,
  Flag,
  Globe,
  Heart,
  ImagePlus,
  MessageCircle,
  PlusCircle,
  Repeat2,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  Person,
  PostComment,
  PostVisibility,
  SocialPost,
  UserProfile,
} from '../../types';
import {
  compressImageFileToBlob,
  materializeVideoFileForMobile,
  type ProcessedImageResult,
} from '../../services/storageMediaService';
import { subscribeToPostComments } from '../../services/socialService';
import {
  isVideoFileCandidate,
  MEDIA_LIMITS,
  validateImageFileCandidate,
} from '../../utils/mediaUploadLogic';
import {
  extractThumbnailFromCaption,
  formatRelativeTime,
  getCloudinaryVideoPosterUrl,
  getPlayableVideoUrl,
  getPostImageUrls,
  getTextPostBackgroundId,
  getTextPostBackgroundPreset,
  isTextOnlyPost,
  isUserMentionedInText,
  isVideoPostMedia,
  MAX_POST_VIDEO_BYTES,
  parseSavedPostIds,
  SAVED_POSTS_STORAGE_KEY,
  selectActiveViewportPostId,
  SOCIAL_LIMITS,
  toggleSavedPostId,
} from '../../utils/socialFeedLogic';
import { appendCustomMusicTagToCaption } from '../../utils/photoEditorLogic';
import { extractMusicMetaFromCaption } from '../../utils/musicSearch';
import { parseTextWithMentions } from '../../utils/notificationLogic';
import {
  loadUserAppSettings,
  subscribeUserAppSettings,
  type UserAppSettings,
} from '../../utils/userSettings';
import { Avatar } from '../Avatar';
import { CreateTextPostModal } from './CreateTextPostModal';
import {
  RealtimeCameraModal,
  type RealtimeCameraCaptureResult,
} from '../media/RealtimeCameraModal';
import { MediaSourceSheet } from '../media/MediaSourceSheet';
import { FbStoryEditor } from './FbStoryEditor';
import { MultiPhotoComposerModal } from './MultiPhotoComposerModal';
import { PostMediaCarousel } from './PostMediaCarousel';
import { FeedVideoPlayer } from './FeedVideoPlayer';
import { PostMusicPill } from './PostMusicPill';
import { FullPageCommentsSheet } from './FullPageCommentsSheet';
import { PostLikesSheet } from './PostLikesSheet';
import { ShareSheetModal } from './ShareSheetModal';

interface SocialFeedSectionProps {
  profile: UserProfile;
  posts: SocialPost[];
  likedPostIds: string[];
  commentsByPostId: Record<string, PostComment[]>;
  friends: Person[];
  allPeople?: Person[];
  selfUid?: string;
  isLiveMode?: boolean;
  loadingPosts?: boolean;
  hasMorePosts?: boolean;
  loadingMorePosts?: boolean;
  onLoadMorePosts?: () => void;
  onCreatePost: (params: {
    imageResult?: ProcessedImageResult;
    extraImages?: ProcessedImageResult[];
    videoFile?: File;
    videoPreviewUrl?: string;
    thumbnailImage?: ProcessedImageResult | null;
    caption: string;
    visibility: PostVisibility;
    textOnly?: boolean;
    backgroundId?: string;
  }) => Promise<void>;
  onUpdatePost: (postId: string, caption: string, visibility: PostVisibility) => Promise<void>;
  onDeletePost: (post: SocialPost) => Promise<void>;
  onToggleLike: (post: SocialPost) => Promise<void>;
  onAddComment: (postId: string, text: string) => Promise<void>;
  onDeleteComment: (postId: string, commentId: string) => Promise<void>;
  onSharePostToPerson: (
    post: SocialPost,
    person: Person,
    options?: { note?: string; silent?: boolean },
  ) => Promise<void> | void;
  onReportPost: (post: SocialPost) => void;
  onOpenReels?: () => void;
  onMentionClick?: (username: string) => void;
  onMessagePerson?: (person: Person) => void;
  onRepostPost?: (
    post: SocialPost,
    options?: { note?: string; visibility?: PostVisibility },
  ) => Promise<void> | void;
  onSharePostToStory?: (post: SocialPost) => Promise<void> | void;
  onNotify?: (message: string) => void;
  focusPostId?: string | null;
  focusOpenComments?: boolean;
  focusOpenLikes?: boolean;
  onConsumeFocusPost?: () => void;
}

export const SocialFeedSection: React.FC<SocialFeedSectionProps> = ({
  profile,
  posts,
  likedPostIds,
  commentsByPostId,
  friends,
  allPeople,
  selfUid,
  isLiveMode = false,
  loadingPosts = false,
  hasMorePosts = false,
  loadingMorePosts = false,
  onLoadMorePosts,
  onCreatePost,
  onUpdatePost,
  onDeletePost,
  onToggleLike,
  onAddComment,
  onDeleteComment,
  onSharePostToPerson,
  onReportPost,
  onOpenReels,
  onMentionClick,
  onMessagePerson,
  onRepostPost,
  onSharePostToStory,
  onNotify,
  focusPostId = null,
  focusOpenComments = false,
  focusOpenLikes = false,
  onConsumeFocusPost,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const localPhotoFileInputRef = useRef<HTMLInputElement | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);
  const localVideoFileInputRef = useRef<HTMLInputElement | null>(null);

  // Composer state
  const [appSettings, setAppSettings] = useState<UserAppSettings>(() => loadUserAppSettings());
  const [captionDraft, setCaptionDraft] = useState('');
  const [textComposerOpen, setTextComposerOpen] = useState(false);
  const [repostBusyKey, setRepostBusyKey] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<PostVisibility>(
    () => loadUserAppSettings().defaultPostVisibility,
  );

  useEffect(() => {
    return subscribeUserAppSettings((next) => {
      setAppSettings(next);
      setVisibility(next.defaultPostVisibility);
    });
  }, []);
  const [editorSource, setEditorSource] = useState<ProcessedImageResult | null>(null);
  const [multiImages, setMultiImages] = useState<ProcessedImageResult[]>([]);
  const [editorVideoSource, setEditorVideoSource] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);
  const [composerBusy, setComposerBusy] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [composerVideoReadFailed, setComposerVideoReadFailed] = useState(false);
  const [composerPhotoReadFailed, setComposerPhotoReadFailed] = useState(false);
  const [mediaSourceOpen, setMediaSourceOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const activeVideoUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (activeVideoUrlRef.current) {
        URL.revokeObjectURL(activeVideoUrlRef.current);
        activeVideoUrlRef.current = null;
      }
    };
  }, []);

  const clearVideoEditor = (revokeUrl: boolean) => {
    if (revokeUrl && activeVideoUrlRef.current) {
      URL.revokeObjectURL(activeVideoUrlRef.current);
      activeVideoUrlRef.current = null;
    } else if (!revokeUrl) {
      activeVideoUrlRef.current = null;
    }
    setEditorVideoSource(null);
  };

  // Post editing state
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [editVisibility, setEditVisibility] = useState<PostVisibility>('public');
  const [editBusy, setEditBusy] = useState(false);

  // Comments state
  const [openCommentsPostId, setOpenCommentsPostId] = useState<string | null>(null);
  const [liveCommentsByPost, setLiveCommentsByPost] = useState<Record<string, PostComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentBusyPostId, setCommentBusyPostId] = useState<string | null>(null);

  // Share modal state
  const [sharePost, setSharePost] = useState<SocialPost | null>(null);

  // Saved / bookmarked posts & feed filter (Instagram-style)
  const [savedPostIds, setSavedPostIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      return parseSavedPostIds(window.localStorage.getItem(SAVED_POSTS_STORAGE_KEY));
    } catch {
      return [];
    }
  });
  const [feedFilter, setFeedFilter] = useState<'all' | 'saved'>('all');
  const [expandedCaptionIds, setExpandedCaptionIds] = useState<Record<string, boolean>>({});
  const [heartBurst, setHeartBurst] = useState<{ postId: string; key: number } | null>(null);
  const lastMediaTapRef = useRef<{ postId: string; timeMs: number } | null>(null);
  const burstTimerRef = useRef<number | null>(null);

  // Image loaded tracking + active audio / playing video coordination
  const [loadedImageIds, setLoadedImageIds] = useState<Record<string, boolean>>({});
  const [likesSheetPost, setLikesSheetPost] = useState<SocialPost | null>(null);
  const [activeAudioPostId, setActiveAudioPostId] = useState<string | null>(null);
  const [playingVideoPostId, setPlayingVideoPostId] = useState<string | null>(null);
  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(null);
  const articleRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (!focusPostId) return;
    const match = posts.find((p) => p.id === focusPostId);
    if (!match) return;
    setFeedFilter('all');
    setHighlightedPostId(focusPostId);
    const scrollTimer = window.setTimeout(() => {
      const node = articleRefs.current[focusPostId];
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      if (focusOpenComments) {
        setOpenCommentsPostId(focusPostId);
      } else if (focusOpenLikes) {
        setLikesSheetPost(match);
      }
    }, 120);
    const clearHighlightTimer = window.setTimeout(() => {
      setHighlightedPostId((cur) => (cur === focusPostId ? null : cur));
    }, 2800);
    onConsumeFocusPost?.();
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearHighlightTimer);
    };
  }, [focusPostId, focusOpenComments, focusOpenLikes, posts, onConsumeFocusPost]);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
    };
  }, []);

  // Observe visible feed posts so centered videos & photo music autoplay smoothly while swiping
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let rafId: number | null = null;

    const recomputeActivePost = () => {
      rafId = null;
      if (typeof document !== 'undefined' && document.hidden) {
        setActiveAudioPostId((cur) => (cur === null ? cur : null));
        return;
      }
      const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
      const rects: { id: string; top: number; bottom: number }[] = [];
      for (const [id, node] of Object.entries(articleRefs.current)) {
        if (!node || !node.isConnected) continue;
        const r = node.getBoundingClientRect();
        rects.push({ id, top: r.top, bottom: r.bottom });
      }
      const bestId = selectActiveViewportPostId(rects, viewportHeight, 0.45);
      setActiveAudioPostId((cur) => (cur === bestId ? cur : bestId));
    };

    const scheduleRecompute = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(recomputeActivePost);
    };

    // Prune stale refs not in DOM
    for (const [id, node] of Object.entries(articleRefs.current)) {
      if (!node || !node.isConnected) {
        delete articleRefs.current[id];
      }
    }

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            () => {
              scheduleRecompute();
            },
            { threshold: [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1] },
          )
        : null;

    if (observer) {
      for (const node of Object.values(articleRefs.current)) {
        if (node) observer.observe(node);
      }
    }

    window.addEventListener('scroll', scheduleRecompute, { passive: true });
    window.addEventListener('resize', scheduleRecompute, { passive: true });
    document.addEventListener('visibilitychange', scheduleRecompute);
    scheduleRecompute();

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('scroll', scheduleRecompute);
      window.removeEventListener('resize', scheduleRecompute);
      document.removeEventListener('visibilitychange', scheduleRecompute);
    };
  }, [posts, feedFilter, savedPostIds]);

  const handleToggleSavePost = (postId: string) => {
    setSavedPostIds((prev) => {
      const next = toggleSavedPostId(prev, postId);
      try {
        window.localStorage.setItem(SAVED_POSTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      if (next.length === 0) setFeedFilter('all');
      return next;
    });
  };

  const triggerDoubleTapLike = (post: SocialPost) => {
    if (!appSettings.doubleTapToLike) return;
    setHeartBurst({ postId: post.id, key: Date.now() });
    if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
    burstTimerRef.current = window.setTimeout(() => setHeartBurst(null), 820);
    if (!likedSet.has(post.id)) {
      void onToggleLike(post);
    }
  };

  const handlePhotoTap = (post: SocialPost) => {
    if (!appSettings.doubleTapToLike) return;
    const now = Date.now();
    const prev = lastMediaTapRef.current;
    if (prev && prev.postId === post.id && now - prev.timeMs <= 320) {
      lastMediaTapRef.current = null;
      triggerDoubleTapLike(post);
    } else {
      lastMediaTapRef.current = { postId: post.id, timeMs: now };
    }
  };

  useEffect(() => {
    if (!isLiveMode || !openCommentsPostId) return;
    const unsub = subscribeToPostComments(openCommentsPostId, (comments) => {
      setLiveCommentsByPost((prev) => ({
        ...prev,
        [openCommentsPostId]: comments,
      }));
    });
    return () => unsub();
  }, [isLiveMode, openCommentsPostId]);

  const likedSet = new Set(likedPostIds);

  const processPostMediaFile = async (file: File, forcedKind?: 'image' | 'video') => {
    const looksLikeVideo = forcedKind === 'video' || (forcedKind !== 'image' && isVideoFileCandidate(file));
    if (looksLikeVideo) {
      if (file.size === 0) {
        setComposerVideoReadFailed(false);
        setComposerError('Selected video appears empty. Please try another clip.');
        return;
      }
      if (file.size > MAX_POST_VIDEO_BYTES) {
        setComposerVideoReadFailed(false);
        setComposerError(
          'Video is too large (max 50 MB). Please choose a shorter or compressed clip.',
        );
        return;
      }
      setComposerError(null);
      setComposerVideoReadFailed(false);
      setComposerPhotoReadFailed(false);
      setComposerBusy(true);
      try {
        const snapped = await materializeVideoFileForMobile(file);
        if (snapped.readError) {
          URL.revokeObjectURL(snapped.previewUrl);
          setComposerVideoReadFailed(true);
          setComposerError(
            'This video could not be opened from your gallery. Save it to phone storage or tap "Choose from Files" below.',
          );
          return;
        }
        clearVideoEditor(true);
        activeVideoUrlRef.current = snapped.previewUrl;
        setEditorSource(null);
        setEditorVideoSource({ file: snapped.file, previewUrl: snapped.previewUrl });
      } finally {
        setComposerBusy(false);
      }
      return;
    }

    const check = validateImageFileCandidate(file);
    if (!check.valid) {
      setComposerVideoReadFailed(false);
      setComposerPhotoReadFailed(false);
      setComposerError(check.error || 'Please choose a valid photo or video file.');
      return;
    }
    setComposerError(null);
    setComposerVideoReadFailed(false);
    setComposerPhotoReadFailed(false);
    setComposerBusy(true);
    try {
      const compressed = await compressImageFileToBlob(file, MEDIA_LIMITS.POST_MAX_DIM);
      clearVideoEditor(true);
      setEditorSource(compressed);
    } catch (error) {
      setComposerPhotoReadFailed(true);
      setComposerError(
        error instanceof Error ? error.message : 'Unable to process the selected photo.',
      );
    } finally {
      setComposerBusy(false);
    }
  };

  const compressMultipleImageFiles = async (
    files: File[],
    limit: number,
  ): Promise<{ results: ProcessedImageResult[]; skippedCount: number; hadVideo: boolean }> => {
    let hadVideo = false;
    let skippedCount = 0;
    const validImages: File[] = [];
    for (const f of files) {
      if (isVideoFileCandidate(f)) {
        hadVideo = true;
        continue;
      }
      const check = validateImageFileCandidate(f);
      if (!check.valid) {
        skippedCount += 1;
        continue;
      }
      validImages.push(f);
      if (validImages.length >= limit) break;
    }
    const results: ProcessedImageResult[] = [];
    for (const imgFile of validImages) {
      try {
        const compressed = await compressImageFileToBlob(imgFile, MEDIA_LIMITS.POST_MAX_DIM);
        results.push(compressed);
      } catch {
        skippedCount += 1;
      }
    }
    return { results, skippedCount, hadVideo };
  };

  const handleSelectPostMedia = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    if (files.length === 0) return;
    try {
      if (files.length === 1) {
        await processPostMediaFile(files[0]);
        return;
      }
      setComposerError(null);
      setComposerVideoReadFailed(false);
      setComposerPhotoReadFailed(false);
      setComposerBusy(true);
      try {
        const { results, skippedCount, hadVideo } = await compressMultipleImageFiles(
          files,
          SOCIAL_LIMITS.MAX_POST_PHOTOS,
        );
        if (results.length === 0) {
          setComposerPhotoReadFailed(true);
          setComposerError(
            hadVideo
              ? 'Please select videos one at a time, or choose up to 10 photos together.'
              : 'Could not open the selected photos. Please try again.',
          );
          return;
        }
        clearVideoEditor(true);
        if (results.length === 1) {
          setEditorSource(results[0]);
        } else {
          setEditorSource(null);
          setMultiImages(results);
        }
        if (hadVideo) {
          onNotify?.('Photos added! Videos can be posted separately.');
        } else if (files.length > SOCIAL_LIMITS.MAX_POST_PHOTOS) {
          onNotify?.(`Added first ${SOCIAL_LIMITS.MAX_POST_PHOTOS} photos.`);
        } else if (skippedCount > 0) {
          onNotify?.(`Skipped ${skippedCount} unsupported photo(s).`);
        }
      } finally {
        setComposerBusy(false);
      }
    } finally {
      input.value = '';
    }
  };

  const handleCameraCapture = (result: RealtimeCameraCaptureResult) => {
    void processPostMediaFile(result.file, result.kind);
  };

  const handleOpenMediaPicker = (event: React.FormEvent) => {
    event.preventDefault();
    fileInputRef.current?.click();
  };

  const startEditing = (post: SocialPost) => {
    setEditingPostId(post.id);
    setEditCaption(post.caption);
    setEditVisibility(post.visibility);
  };

  const handleSaveEdit = async (postId: string) => {
    setEditBusy(true);
    try {
      await onUpdatePost(postId, editCaption.trim(), editVisibility);
      setEditingPostId(null);
    } finally {
      setEditBusy(false);
    }
  };

  const resolveIsOwner = (postAuthorUid: string) =>
    Boolean((selfUid && postAuthorUid === selfUid) || (!selfUid && postAuthorUid === (profile.uid || 'local-self')));

  return (
    <section aria-label="Social image feed" className="space-y-2">
      {/* Compact, clean composer bar with unified Camera + Gallery button */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setMediaSourceOpen(true);
        }}
        className="rounded-2xl border border-[#E7E3F3]/80 bg-white px-2.5 py-1.5 space-y-2"
      >
        <div className="flex items-center gap-2">
          <Avatar
            initials={profile.avatarInitials}
            color={profile.avatarColor}
            photoUrl={profile.photoURL}
            size="sm"
            shape="circle"
            alt={profile.displayName}
            className="!h-8 !w-8 shrink-0"
          />
          <button
            type="button"
            onClick={() => {
              if (composerError) setComposerError(null);
              setTextComposerOpen(true);
            }}
            data-testid="post-caption-input"
            className="h-9 min-w-0 flex-1 rounded-full bg-[#F8F7FC] px-3.5 text-left text-[13px] text-[#716D7D] hover:bg-[#F3F0FF] transition cursor-pointer truncate"
          >
            {captionDraft.trim() || 'Share a moment…'}
          </button>
          <button
            type="button"
            onClick={() => setMediaSourceOpen(true)}
            disabled={composerBusy}
            aria-label="Add photo or video from camera or gallery"
            title="Camera or gallery"
            data-testid="post-image-picker"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F3F0FF] text-[#6C4CF1] hover:bg-[#E7E0FF] active:scale-95 transition disabled:opacity-60 cursor-pointer"
          >
            <ImagePlus className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            multiple
            onClick={(e) => {
              e.currentTarget.value = '';
            }}
            onChange={(e) => void handleSelectPostMedia(e)}
            className="hidden"
            aria-label="Upload post photos or video"
            data-testid="post-file-input"
          />
          <input
            ref={videoFileInputRef}
            type="file"
            accept="video/*"
            onClick={(e) => {
              e.currentTarget.value = '';
            }}
            onChange={(e) => void handleSelectPostMedia(e)}
            className="hidden"
            aria-label="Upload video from gallery"
            data-testid="post-video-file-input"
          />
          <input
            ref={localVideoFileInputRef}
            type="file"
            accept="video/*,application/octet-stream"
            onClick={(e) => {
              e.currentTarget.value = '';
            }}
            onChange={(e) => void handleSelectPostMedia(e)}
            className="hidden"
            aria-label="Choose video from local Files"
            data-testid="post-local-video-file-input"
          />
          <input
            ref={localPhotoFileInputRef}
            type="file"
            accept="image/*,application/octet-stream"
            multiple
            onClick={(e) => {
              e.currentTarget.value = '';
            }}
            onChange={(e) => void handleSelectPostMedia(e)}
            className="hidden"
            aria-label="Choose photos from local Files"
            data-testid="post-local-photo-file-input"
          />
        </div>

        {composerError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F5C5C7] bg-[#FFF4F4] px-3 py-2 text-xs font-medium text-[#9E262B]"
          >
            <span className="min-w-0 flex-1">{composerError}</span>
            {(composerVideoReadFailed || composerPhotoReadFailed) && (
              <button
                type="button"
                onClick={() =>
                  composerVideoReadFailed
                    ? localVideoFileInputRef.current?.click()
                    : localPhotoFileInputRef.current?.click()
                }
                className="shrink-0 rounded-full bg-[#6C4CF1] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#5738DB] cursor-pointer"
              >
                Choose from Files
              </button>
            )}
          </div>
        )}
      </form>

      {textComposerOpen && (
        <CreateTextPostModal
          profile={profile}
          friends={friends}
          initialText={captionDraft}
          initialVisibility={visibility}
          onClose={() => setTextComposerOpen(false)}
          onPublishTextPost={async ({ caption, visibility: nextVisibility, backgroundId }) => {
            await onCreatePost({
              caption,
              visibility: nextVisibility,
              textOnly: true,
              backgroundId,
            });
            setCaptionDraft('');
            setVisibility(appSettings.defaultPostVisibility);
          }}
          onPickPhoto={(draft) => {
            setCaptionDraft(draft);
            window.setTimeout(() => fileInputRef.current?.click(), 40);
          }}
          onPickVideo={(draft) => {
            setCaptionDraft(draft);
            window.setTimeout(() => videoFileInputRef.current?.click(), 40);
          }}
          onOpenCamera={(draft) => {
            setCaptionDraft(draft);
            setMediaSourceOpen(true);
          }}
        />
      )}

      {(editorSource || editorVideoSource) && (
        <FbStoryEditor
          mode="post"
          sourceImage={editorSource}
          videoSource={editorVideoSource}
          initialCaption={captionDraft}
          taggablePeople={friends}
          visibility={visibility}
          onChangeVisibility={setVisibility}
          onReplaceVideo={(next) => {
            if (activeVideoUrlRef.current && activeVideoUrlRef.current !== next.previewUrl) {
              URL.revokeObjectURL(activeVideoUrlRef.current);
            }
            activeVideoUrlRef.current = next.previewUrl;
            setEditorVideoSource(next);
          }}
          onCancel={() => {
            setEditorSource(null);
            clearVideoEditor(true);
          }}
          onShare={async ({
            image,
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
            const baseCaption = (suggestedCaption ?? captionDraft).trim().slice(0, SOCIAL_LIMITS.POST_CAPTION_MAX);
            const finalCaption = appendCustomMusicTagToCaption(
              baseCaption,
              musicId ?? null,
              musicLabel ?? null,
              {
                showMusicDetails,
                lyrics: videoFile ? lyrics ?? null : null,
                videoVolume: videoFile ? videoVolume : undefined,
                musicVolume,
                maxLength: SOCIAL_LIMITS.POST_CAPTION_MAX,
              },
            ).slice(0, SOCIAL_LIMITS.POST_CAPTION_MAX);

            setComposerError(null);
            if (videoFile) {
              const previewUrl = editorVideoSource?.previewUrl;
              await onCreatePost({
                videoFile,
                videoPreviewUrl: previewUrl,
                thumbnailImage: thumbnailImage ?? null,
                caption: finalCaption,
                visibility,
              });
              // Keep guest objectURL alive if live mode isn't used; revoke only in live mode
              clearVideoEditor(Boolean(isLiveMode));
            } else if (image) {
              await onCreatePost({
                imageResult: image,
                caption: finalCaption,
                visibility,
              });
              setEditorSource(null);
            }
            setCaptionDraft('');
            setVisibility(appSettings.defaultPostVisibility);
          }}
        />
      )}

      {/* Optional Saved / All filter toggle when user has bookmarked posts */}
      {savedPostIds.length > 0 && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFeedFilter('all')}
            aria-pressed={feedFilter === 'all'}
            className={`min-h-[34px] rounded-full border px-3.5 text-xs font-semibold transition-colors ${
              feedFilter === 'all'
                ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                : 'border-[#DDD7EE] bg-white text-[#524E5E] hover:bg-[#F3F0FF]'
            }`}
          >
            All posts
          </button>
          <button
            type="button"
            onClick={() => setFeedFilter('saved')}
            aria-pressed={feedFilter === 'saved'}
            data-testid="saved-posts-filter"
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
              feedFilter === 'saved'
                ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                : 'border-[#DDD7EE] bg-white text-[#524E5E] hover:bg-[#F3F0FF]'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            Saved ({posts.filter((p) => savedPostIds.includes(p.id)).length})
          </button>
        </div>
      )}

      {/* Feed list */}
      {loadingPosts && posts.length === 0 ? (
        <div className="-mx-4 space-y-2 sm:mx-0 sm:space-y-5">
          {[1, 2].map((key) => (
            <div
              key={key}
              className="border-b border-[#E7E3F3] bg-white py-3 space-y-3 sm:rounded-[20px] sm:border sm:p-5"
            >
              <div className="flex items-center gap-2.5 px-3 sm:px-0">
                <div className="h-9 w-9 rounded-full animate-pulse bg-[#E7E3F3]" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-28 rounded animate-pulse bg-[#E7E3F3]" />
                  <div className="h-2.5 w-16 rounded animate-pulse bg-[#F1EEF8]" />
                </div>
              </div>
              <div className="h-72 w-full animate-pulse bg-[#F1EEF8] sm:rounded-2xl" />
            </div>
          ))}
        </div>
      ) : (() => {
        const visiblePosts =
          feedFilter === 'saved'
            ? posts.filter((p) => savedPostIds.includes(p.id))
            : posts;
        if (visiblePosts.length === 0) {
          return (
            <div className="rounded-[20px] border border-[#E7E3F3] bg-white p-6 text-center space-y-2">
              <p className="font-display text-base font-semibold text-[#201C2B]">
                {feedFilter === 'saved'
                  ? 'No saved posts in view yet'
                  : 'No photo or video posts yet'}
              </p>
              <p className="text-sm text-[#716D7D]">
                {feedFilter === 'saved'
                  ? 'Tap the bookmark icon on any post to save it here for later.'
                  : 'Tap the gallery icon above to share a photo or short video with your friends or the MastiLoop community.'}
              </p>
            </div>
          );
        }
        return (
        <div className="-mx-4 space-y-1.5 sm:mx-0 sm:space-y-3.5" data-testid="social-feed-list">
          {visiblePosts.map((post) => {
            const isOwner = resolveIsOwner(post.authorUid);
            const isLiked = likedSet.has(post.id);
            const isSaved = savedPostIds.includes(post.id);
            const commentsOpen = openCommentsPostId === post.id;
            const imageLoaded = Boolean(loadedImageIds[post.id]);
            const {
              label: postMusicLabel,
              cleanCaption,
              hideDetails: hideMusicDetails,
              lyrics: postLyrics,
              videoVolume: postVideoVolume,
              musicVolume: postMusicVolume,
            } = extractMusicMetaFromCaption(post.caption || '');
            const captionBody = cleanCaption;
            const isLongCaption = captionBody.length > 96;
            const captionExpanded = Boolean(expandedCaptionIds[post.id]);
            const authorHandle = post.authorUsername || post.authorName;

            return (
              <article
                key={post.id}
                ref={(el) => {
                  articleRefs.current[post.id] = el;
                }}
                data-post-id={post.id}
                data-testid={`social-post-card-${post.id}`}
                className={`overflow-hidden border-b bg-white transition-shadow duration-500 sm:rounded-2xl sm:border ${
                  highlightedPostId === post.id
                    ? 'border-[#6C4CF1] ring-2 ring-[#6C4CF1]/50 ring-offset-2 sm:border-[#6C4CF1]'
                    : 'border-[#EFEBF9] sm:border-[#E7E3F3]/80'
                }`}
              >
                {/* Header */}
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <Avatar
                      initials={post.authorInitials}
                      color={post.avatarColor}
                      photoUrl={post.authorPhotoURL}
                      size="sm"
                      shape="circle"
                      alt={post.authorName}
                      className="!h-8 !w-8 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="truncate text-[13.5px] font-semibold leading-tight text-[#201C2B]">
                          {post.authorName}
                        </span>
                        {post.visibility === 'friends' && (
                          <Users className="h-3 w-3 shrink-0 text-[#716D7D]" aria-label="Friends only" />
                        )}
                      </div>
                      {post.regionLabel && (
                        <p className="flex items-center gap-1 truncate text-[11px] leading-tight text-[#716D7D]">
                          <span className="truncate">{post.regionLabel}</span>
                          {post.visibility === 'public' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <Globe className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            </>
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    {isOwner ? (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditing(post)}
                          aria-label={`Edit post caption by ${post.authorName}`}
                          data-testid={`edit-post-${post.id}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#6C4CF1]"
                        >
                          <Edit3 className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeletePost(post)}
                          aria-label={`Delete post by ${post.authorName}`}
                          data-testid={`delete-post-${post.id}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#524E5E] hover:bg-[#FFF0F0] hover:text-[#D93D43]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onReportPost(post)}
                        aria-label={`Report post by ${post.authorName}`}
                        data-testid={`report-post-${post.id}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#716D7D] hover:bg-[#FFF0F0] hover:text-[#D93D43]"
                      >
                        <Flag className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Edge-to-edge Media or Text-Only Status Card */}
                {isTextOnlyPost(post) ? (() => {
                  const bgId = getTextPostBackgroundId(post);
                  const bgPreset = getTextPostBackgroundPreset(bgId);
                  const isColored = bgId !== 'plain' && Boolean(bgPreset.gradient);
                  return (
                    <div
                      onDoubleClick={() => triggerDoubleTapLike(post)}
                      onClick={() => handlePhotoTap(post)}
                      style={isColored ? { background: bgPreset.gradient } : undefined}
                      data-testid={`text-post-canvas-${post.id}`}
                      className={`relative select-none cursor-pointer px-6 ${
                        isColored
                          ? 'flex min-h-[250px] sm:min-h-[300px] items-center justify-center py-10 text-center'
                          : 'bg-transparent pt-1 pb-3'
                      }`}
                    >
                      <p
                        className={`whitespace-pre-wrap break-words ${
                          isColored
                            ? 'text-[22px] sm:text-[26px] font-bold leading-snug text-white drop-shadow-sm'
                            : 'text-[17px] sm:text-[18px] font-normal leading-relaxed text-[#201C2B]'
                        }`}
                      >
                        {parseTextWithMentions(cleanCaption).map((seg, idx) =>
                          seg.type === 'mention' && seg.username ? (
                            <button
                              key={`${seg.username}-${idx}`}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onMentionClick?.(seg.username!);
                              }}
                              className={`font-semibold hover:underline cursor-pointer ${
                                isColored ? 'text-white underline decoration-white/60' : 'text-[#6C4CF1]'
                              }`}
                            >
                              {seg.value}
                            </button>
                          ) : (
                            <React.Fragment key={idx}>{seg.value}</React.Fragment>
                          ),
                        )}
                      </p>
                      {heartBurst?.postId === post.id && (
                        <span
                          key={heartBurst.key}
                          aria-hidden="true"
                          className="ig-heart-burst pointer-events-none absolute left-1/2 top-1/2 z-20"
                        >
                          <Heart className="h-24 w-24 fill-[#FF3040] text-white drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]" />
                        </span>
                      )}
                      {postMusicLabel && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className={
                            isColored
                              ? `absolute bottom-3 left-3 right-3 z-10 flex ${
                                  hideMusicDetails ? 'justify-end' : 'justify-start'
                                }`
                              : 'mt-3 flex justify-start'
                          }
                        >
                          <PostMusicPill
                            label={postMusicLabel}
                            autoPlay={activeAudioPostId === post.id && !playingVideoPostId}
                            volume={Math.max(0, Math.min(1, postMusicVolume / 100))}
                            muted={postMusicVolume === 0}
                            compactHidden={hideMusicDetails}
                          />
                        </div>
                      )}
                    </div>
                  );
                })() : isVideoPostMedia(post.imageUrl, post.storagePath) ? (
                  <FeedVideoPlayer
                    postId={post.id}
                    src={getPlayableVideoUrl(post.imageUrl)}
                    fallbackSrc={post.imageUrl}
                    poster={
                      post.thumbnailUrl ||
                      extractThumbnailFromCaption(post.caption).thumbnailUrl ||
                      getCloudinaryVideoPosterUrl(post.imageUrl) ||
                      undefined
                    }
                    ariaLabel={cleanCaption || `Video shared by ${post.authorName}`}
                    preload={appSettings.dataSaver ? 'none' : 'metadata'}
                    musicLabel={postMusicLabel}
                    hideMusicDetails={hideMusicDetails}
                    lyrics={postLyrics}
                    videoVolume={postVideoVolume}
                    musicVolume={postMusicVolume}
                    autoPlayWhenVisible={!appSettings.dataSaver && activeAudioPostId === post.id}
                    isExternallyPlaying={
                      playingVideoPostId === post.id ||
                      (!appSettings.dataSaver && activeAudioPostId === post.id)
                    }
                    onPlayStateChange={(id, isPlaying) => {
                      setPlayingVideoPostId((cur) => {
                        if (isPlaying) return id;
                        return cur === id ? null : cur;
                      });
                    }}
                  />
                ) : getPostImageUrls(post).length > 1 ? (
                  <PostMediaCarousel
                    postId={post.id}
                    imageUrls={getPostImageUrls(post)}
                    alt={cleanCaption || `Photo shared by ${post.authorName}`}
                    onDoubleTap={() => triggerDoubleTapLike(post)}
                    onTap={() => handlePhotoTap(post)}
                    showHeartBurst={heartBurst?.postId === post.id}
                    heartBurstKey={heartBurst?.key}
                    musicLabel={postMusicLabel}
                    hideMusicDetails={hideMusicDetails}
                    musicAutoPlay={activeAudioPostId === post.id && !playingVideoPostId}
                    musicVolume={Math.max(0, Math.min(1, postMusicVolume / 100))}
                    musicMuted={postMusicVolume === 0}
                  />
                ) : (
                  <div
                    onDoubleClick={() => triggerDoubleTapLike(post)}
                    onClick={() => handlePhotoTap(post)}
                    className="relative flex items-center justify-center select-none bg-[#120E1D] cursor-pointer overflow-hidden"
                  >
                    {!imageLoaded && (
                      <div className="aspect-[4/3] w-full animate-pulse bg-[#E7E3F3]" />
                    )}
                    {post.imageUrl?.trim() ? (
                      <img
                        src={post.imageUrl}
                        alt={cleanCaption || `Photo shared by ${post.authorName}`}
                        referrerPolicy="no-referrer"
                        onLoad={() => setLoadedImageIds((prev) => ({ ...prev, [post.id]: true }))}
                        className={`h-auto max-h-[640px] w-full object-contain transition-opacity duration-200 ${
                          imageLoaded ? 'opacity-100' : 'opacity-0 absolute inset-0'
                        }`}
                      />
                    ) : null}
                    {heartBurst?.postId === post.id && (
                      <span
                        key={heartBurst.key}
                        aria-hidden="true"
                        className="ig-heart-burst pointer-events-none absolute left-1/2 top-1/2 z-20"
                      >
                        <Heart className="h-24 w-24 fill-[#FF3040] text-white drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]" />
                      </span>
                    )}
                    {postMusicLabel && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`absolute bottom-3 left-3 right-3 z-10 flex ${
                          hideMusicDetails ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <PostMusicPill
                          label={postMusicLabel}
                          autoPlay={activeAudioPostId === post.id && !playingVideoPostId}
                          volume={Math.max(0, Math.min(1, postMusicVolume / 100))}
                          muted={postMusicVolume === 0}
                          compactHidden={hideMusicDetails}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Instagram-style Actions Bar immediately below media */}
                <div className="px-3 pt-1.5 pb-3 sm:px-4 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="inline-flex min-h-[34px] items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void onToggleLike(post)}
                          aria-pressed={isLiked}
                          aria-label={isLiked ? 'Unlike post' : 'Like post'}
                          data-testid={`like-post-${post.id}`}
                          className="inline-flex min-h-[34px] items-center justify-center bg-transparent text-[#201C2B] transition-transform active:scale-90 hover:opacity-75"
                        >
                          <Heart
                            className={`h-[21px] w-[21px] shrink-0 transition-colors ${
                              isLiked ? 'fill-[#FF3040] text-[#FF3040]' : 'text-[#201C2B]'
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                        {post.likesCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setLikesSheetPost(post)}
                            aria-label={`View ${post.likesCount.toLocaleString()} likes`}
                            data-testid={`like-count-${post.id}`}
                            className="min-h-[34px] rounded-md px-1 tabular-nums text-[12.5px] font-semibold text-[#201C2B] hover:bg-black/5 hover:underline active:scale-95 transition cursor-pointer"
                          >
                            {post.likesCount.toLocaleString()}
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenCommentsPostId((cur) => (cur === post.id ? null : post.id))
                        }
                        aria-expanded={commentsOpen}
                        aria-label="Open comments"
                        data-testid={`comment-toggle-${post.id}`}
                        className={`inline-flex min-h-[34px] items-center gap-1 bg-transparent transition-transform active:scale-90 hover:opacity-75 ${
                          commentsOpen ? 'text-[#6C4CF1]' : 'text-[#201C2B]'
                        }`}
                      >
                        <MessageCircle className="h-[21px] w-[21px] shrink-0" aria-hidden="true" />
                        {post.commentsCount > 0 && (
                          <span className="tabular-nums text-[12.5px] font-semibold text-[#201C2B]">
                            {post.commentsCount.toLocaleString()}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setSharePost(post);
                        }}
                        aria-label="Share post"
                        data-testid={`share-post-${post.id}`}
                        className="inline-flex min-h-[34px] items-center bg-transparent text-[#201C2B] transition-transform active:scale-90 hover:opacity-75"
                      >
                        <Send className="h-[19px] w-[19px] shrink-0 -rotate-12" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleSavePost(post.id)}
                      aria-pressed={isSaved}
                      aria-label={isSaved ? 'Remove from saved' : 'Save post'}
                      data-testid={`save-post-${post.id}`}
                      className="inline-flex h-8 w-8 items-center justify-center bg-transparent text-[#201C2B] transition-transform active:scale-90 hover:opacity-75"
                    >
                      <Bookmark
                        className={`h-[21px] w-[21px] transition-colors ${
                          isSaved ? 'fill-current text-[#201C2B]' : 'text-[#201C2B]'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {/* Mentioned user quick Repost / Add to story strip */}
                  {!isOwner &&
                    isUserMentionedInText(cleanCaption, profile.username) &&
                    (onRepostPost || onSharePostToStory) && (
                      <div
                        data-testid={`mention-repost-bar-${post.id}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DDD7EE] bg-[#F3F0FF] px-3 py-2"
                      >
                        <span className="text-xs font-semibold text-[#5738DB]">
                          You were mentioned in this post
                        </span>
                        <div className="flex items-center gap-1.5">
                          {onRepostPost && (
                            <button
                              type="button"
                              disabled={repostBusyKey !== null}
                              onClick={async () => {
                                setRepostBusyKey(`post:${post.id}`);
                                try {
                                  await onRepostPost(post);
                                } finally {
                                  setRepostBusyKey(null);
                                }
                              }}
                              data-testid={`repost-post-${post.id}`}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-full bg-[#6C4CF1] px-3 text-xs font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60 cursor-pointer"
                            >
                              <Repeat2 className="h-3.5 w-3.5" aria-hidden="true" />
                              {repostBusyKey === `post:${post.id}` ? 'Posting…' : 'Repost'}
                            </button>
                          )}
                          {onSharePostToStory && !isTextOnlyPost(post) && (
                            <button
                              type="button"
                              disabled={repostBusyKey !== null}
                              onClick={async () => {
                                setRepostBusyKey(`story:${post.id}`);
                                try {
                                  await onSharePostToStory(post);
                                } finally {
                                  setRepostBusyKey(null);
                                }
                              }}
                              data-testid={`share-post-story-${post.id}`}
                              className="keep-light-surface inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[#DDD7EE] bg-white px-3 text-xs font-semibold text-[#201C2B] hover:bg-[#FAF9FE] disabled:opacity-60 cursor-pointer"
                            >
                              <PlusCircle className="h-3.5 w-3.5 text-[#6C4CF1]" aria-hidden="true" />
                              {repostBusyKey === `story:${post.id}` ? 'Adding…' : 'Add to story'}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                  {/* Caption or Inline Edit */}
                  {editingPostId === post.id ? (
                    <div className="space-y-2.5 rounded-2xl border border-[#DDD7EE] bg-[#F8F7FC] p-3">
                      <textarea
                        rows={2}
                        maxLength={SOCIAL_LIMITS.POST_CAPTION_MAX}
                        value={editCaption}
                        onChange={(e) => setEditCaption(e.target.value)}
                        data-testid={`edit-caption-input-${post.id}`}
                        className="w-full rounded-xl border border-[#DDD7EE] bg-white px-3 py-2 text-sm text-[#201C2B] focus:border-[#6C4CF1] focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditVisibility('public')}
                            className={`min-h-[34px] rounded-xl px-2.5 text-xs font-semibold ${
                              editVisibility === 'public'
                                ? 'bg-[#6C4CF1] text-white'
                                : 'bg-white text-[#524E5E] border border-[#DDD7EE]'
                            }`}
                          >
                            Public
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditVisibility('friends')}
                            className={`min-h-[34px] rounded-xl px-2.5 text-xs font-semibold ${
                              editVisibility === 'friends'
                                ? 'bg-[#6C4CF1] text-white'
                                : 'bg-white text-[#524E5E] border border-[#DDD7EE]'
                            }`}
                          >
                            Friends only
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingPostId(null)}
                            className="min-h-[36px] rounded-xl border border-[#DDD7EE] bg-white px-3 text-xs font-semibold text-[#524E5E]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(post.id)}
                            disabled={editBusy}
                            data-testid={`save-edit-${post.id}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#6C4CF1] px-3 text-xs font-semibold text-white hover:bg-[#5738DB]"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Save
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    cleanCaption && !isTextOnlyPost(post) && (
                      <p className="text-[13.5px] leading-snug text-[#201C2B] break-words">
                        <span className="mr-1.5 font-semibold text-[#201C2B]">
                          {authorHandle}
                        </span>
                        {parseTextWithMentions(
                          isLongCaption && !captionExpanded
                            ? `${captionBody.slice(0, 96)}…`
                            : captionBody,
                        ).map((seg, idx) =>
                          seg.type === 'mention' && seg.username ? (
                            <button
                              key={`${seg.username}-${idx}`}
                              type="button"
                              onClick={() => onMentionClick?.(seg.username!)}
                              className="font-semibold text-[#6C4CF1] hover:underline cursor-pointer"
                            >
                              {seg.value}
                            </button>
                          ) : (
                            <React.Fragment key={idx}>{seg.value}</React.Fragment>
                          ),
                        )}
                        {isLongCaption && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCaptionIds((prev) => ({
                                ...prev,
                                [post.id]: !prev[post.id],
                              }))
                            }
                            className="ml-1 text-[13px] font-medium text-[#716D7D] hover:text-[#201C2B]"
                          >
                            {captionExpanded ? 'less' : 'more'}
                          </button>
                        )}
                      </p>
                    )
                  )}

                  <p className="text-[11px] font-normal text-[#716D7D]">
                    {formatRelativeTime(post.createdAtMs)}
                  </p>
                </div>

                {/* Comments now open in FullPageCommentsSheet */}
              </article>
            );
          })}
        </div>
        );
      })()}

      {openCommentsPostId && (() => {
        const activePost = posts.find((p) => p.id === openCommentsPostId);
        if (!activePost) return null;
        const activeComments = isLiveMode
          ? liveCommentsByPost[activePost.id] ?? commentsByPostId[activePost.id] ?? []
          : commentsByPostId[activePost.id] ?? [];
        return (
          <FullPageCommentsSheet
            post={activePost}
            profile={profile}
            comments={activeComments}
            draft={commentDrafts[activePost.id] || ''}
            busy={commentBusyPostId === activePost.id}
            isLiked={likedSet.has(activePost.id)}
            onDraftChange={(val) =>
              setCommentDrafts((prev) => ({
                ...prev,
                [activePost.id]: val,
              }))
            }
            onToggleLike={onToggleLike}
            onSubmitText={async (text) => {
              setCommentBusyPostId(activePost.id);
              try {
                await onAddComment(activePost.id, text);
              } finally {
                setCommentBusyPostId(null);
              }
            }}
            onDeleteComment={onDeleteComment}
            resolveIsOwner={resolveIsOwner}
            onClose={() => setOpenCommentsPostId(null)}
          />
        );
      })()}

      {hasMorePosts && onLoadMorePosts && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onLoadMorePosts}
            disabled={loadingMorePosts}
            data-testid="load-more-posts-button"
            className="min-h-[44px] rounded-xl border border-[#DDD7EE] bg-white px-5 text-sm font-semibold text-[#6C4CF1] hover:bg-[#F3F0FF] disabled:opacity-60"
          >
            {loadingMorePosts ? 'Loading more…' : 'Load more posts'}
          </button>
        </div>
      )}

      {/* Facebook-style Share Sheet with Feed/Story composer, multi-select friends, and native More share */}
      {sharePost && (
        <ShareSheetModal
          post={sharePost}
          profile={profile}
          isReel={isVideoPostMedia(sharePost.imageUrl, sharePost.storagePath)}
          friends={friends}
          onShareToFriend={onSharePostToPerson}
          onShareToFeed={onRepostPost}
          onShareToStory={onSharePostToStory}
          onNotify={onNotify}
          onClose={() => setSharePost(null)}
        />
      )}
      {likesSheetPost && (
        <PostLikesSheet
          post={likesSheetPost}
          profile={profile}
          people={allPeople && allPeople.length > 0 ? allPeople : friends}
          selfUid={selfUid}
          isSelfLiked={likedSet.has(likesSheetPost.id)}
          isLiveMode={isLiveMode}
          onMessagePerson={onMessagePerson}
          onClose={() => setLikesSheetPost(null)}
        />
      )}
      {mediaSourceOpen && (
        <MediaSourceSheet
          title="Add photo or video"
          onSelectCamera={() => setCameraOpen(true)}
          onSelectGallery={() => fileInputRef.current?.click()}
          onClose={() => setMediaSourceOpen(false)}
        />
      )}
      {multiImages.length > 0 && (
        <MultiPhotoComposerModal
          images={multiImages}
          initialCaption={captionDraft}
          initialVisibility={visibility}
          onAddMoreFiles={async (files) => {
            const remaining = SOCIAL_LIMITS.MAX_POST_PHOTOS - multiImages.length;
            if (remaining <= 0) return;
            const { results } = await compressMultipleImageFiles(files, remaining);
            if (results.length > 0) {
              setMultiImages((prev) => [...prev, ...results].slice(0, SOCIAL_LIMITS.MAX_POST_PHOTOS));
            }
          }}
          onRemoveAt={(idx) => {
            setMultiImages((prev) => prev.filter((_, i) => i !== idx));
          }}
          onPublish={async ({ caption, visibility: nextVisibility }) => {
            if (multiImages.length === 0) return;
            await onCreatePost({
              imageResult: multiImages[0],
              extraImages: multiImages.slice(1),
              caption,
              visibility: nextVisibility,
            });
            setMultiImages([]);
            setCaptionDraft('');
            setVisibility(appSettings.defaultPostVisibility);
          }}
          onCancel={() => setMultiImages([])}
        />
      )}
      {cameraOpen && (
        <RealtimeCameraModal
          initialMode="photo"
          maxDurationSec={60}
          onCapture={handleCameraCapture}
          onClose={() => setCameraOpen(false)}
        />
      )}
    </section>
  );
};

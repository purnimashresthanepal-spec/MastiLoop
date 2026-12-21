import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Edit3,
  Film,
  Flag,
  Globe,
  Heart,
  ImagePlus,
  MessageCircle,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  Person,
  PostComment,
  PostVisibility,
  SocialPost,
  UserProfile,
} from '../../types';
import { compressImageFileToBlob, type ProcessedImageResult } from '../../services/storageMediaService';
import { subscribeToPostComments } from '../../services/socialService';
import { MEDIA_LIMITS, validateImageFileCandidate } from '../../utils/mediaUploadLogic';
import {
  extractThumbnailFromCaption,
  formatRelativeTime,
  isVideoPostMedia,
  MAX_POST_VIDEO_BYTES,
  parseSavedPostIds,
  SAVED_POSTS_STORAGE_KEY,
  SOCIAL_LIMITS,
  toggleSavedPostId,
} from '../../utils/socialFeedLogic';
import { appendCustomMusicTagToCaption } from '../../utils/photoEditorLogic';
import { extractMusicTagFromCaption } from '../../utils/musicSearch';
import {
  loadUserAppSettings,
  subscribeUserAppSettings,
  type UserAppSettings,
} from '../../utils/userSettings';
import { Avatar } from '../Avatar';
import { FbStoryEditor } from './FbStoryEditor';
import { PostMusicPill } from './PostMusicPill';
import { FullPageCommentsSheet } from './FullPageCommentsSheet';

interface SocialFeedSectionProps {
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
  onUpdatePost: (postId: string, caption: string, visibility: PostVisibility) => Promise<void>;
  onDeletePost: (post: SocialPost) => Promise<void>;
  onToggleLike: (post: SocialPost) => Promise<void>;
  onAddComment: (postId: string, text: string) => Promise<void>;
  onDeleteComment: (postId: string, commentId: string) => Promise<void>;
  onSharePostToPerson: (post: SocialPost, person: Person) => Promise<void> | void;
  onReportPost: (post: SocialPost) => void;
  onOpenReels?: () => void;
}

export const SocialFeedSection: React.FC<SocialFeedSectionProps> = ({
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
  onUpdatePost,
  onDeletePost,
  onToggleLike,
  onAddComment,
  onDeleteComment,
  onSharePostToPerson,
  onReportPost,
  onOpenReels,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);

  // Composer state
  const [appSettings, setAppSettings] = useState<UserAppSettings>(() => loadUserAppSettings());
  const [captionDraft, setCaptionDraft] = useState('');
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
  const [editorVideoSource, setEditorVideoSource] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);
  const [composerBusy, setComposerBusy] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);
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
  const [copiedShareLink, setCopiedShareLink] = useState(false);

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

  // Image loaded tracking
  const [loadedImageIds, setLoadedImageIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
    };
  }, []);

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

  const handleCopyPostLink = async (post: SocialPost) => {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?post=${encodeURIComponent(post.id)}`
        : '';
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShareLink(true);
      window.setTimeout(() => setCopiedShareLink(false), 1800);
    } catch {
      setCopiedShareLink(false);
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

  const handleSelectPostMedia = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    if (file.type.startsWith('video/')) {
      if (file.size === 0) {
        input.value = '';
        setComposerError('Selected video appears empty. Please try another clip.');
        return;
      }
      if (file.size > MAX_POST_VIDEO_BYTES) {
        input.value = '';
        setComposerError(
          'Video is too large (max 3 MB). Please choose a shorter clip (about 5–10 seconds).',
        );
        return;
      }
      setComposerError(null);
      clearVideoEditor(true);
      const previewUrl = URL.createObjectURL(file);
      activeVideoUrlRef.current = previewUrl;
      setEditorSource(null);
      setEditorVideoSource({ file, previewUrl });
      input.value = '';
      return;
    }

    const check = validateImageFileCandidate(file);
    if (!check.valid) {
      input.value = '';
      setComposerError(check.error || 'Please choose a JPG, PNG, WebP image, or short video.');
      return;
    }
    setComposerError(null);
    setComposerBusy(true);
    try {
      const compressed = await compressImageFileToBlob(file, MEDIA_LIMITS.POST_MAX_DIM);
      clearVideoEditor(true);
      setEditorSource(compressed);
    } catch (error) {
      setComposerError(
        error instanceof Error ? error.message : 'Unable to process the selected photo.',
      );
    } finally {
      input.value = '';
      setComposerBusy(false);
    }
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
    <section aria-label="Social image feed" className="space-y-5">
      {/* Composer matching clean pill bar + right photo/video button */}
      <form
        onSubmit={handleOpenMediaPicker}
        className="rounded-[20px] border border-[#E7E3F3] bg-white p-4 shadow-xs space-y-3"
      >
        <div className="flex items-center gap-3">
          <Avatar
            initials={profile.avatarInitials}
            color={profile.avatarColor}
            photoUrl={profile.photoURL}
            size="md"
            shape="circle"
            alt={profile.displayName}
          />
          <label htmlFor="social-post-caption" className="sr-only">
            What’s happening today?
          </label>
          <input
            id="social-post-caption"
            type="text"
            maxLength={SOCIAL_LIMITS.POST_CAPTION_MAX}
            value={captionDraft}
            onChange={(e) => {
              setCaptionDraft(e.target.value);
              if (composerError) setComposerError(null);
            }}
            placeholder="Share a moment…"
            data-testid="post-caption-input"
            className="min-h-[46px] min-w-0 flex-1 rounded-full border border-[#E7E3F3] bg-[#F8F7FC] px-3.5 sm:px-4 text-base sm:text-sm text-[#201C2B] placeholder:text-[#716D7D] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={composerBusy}
            aria-label="Choose a photo to post"
            title="Add photo"
            data-testid="post-image-picker"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] text-[#6C4CF1] hover:bg-[#F3F0FF] disabled:opacity-60"
          >
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => videoFileInputRef.current?.click()}
            disabled={composerBusy}
            aria-label="Upload video from gallery"
            title="Upload video"
            data-testid="post-video-picker"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] text-[#D94A4F] hover:bg-[#FFF0F0] disabled:opacity-60"
          >
            <Film className="h-5 w-5" aria-hidden="true" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            onChange={(e) => void handleSelectPostMedia(e)}
            className="hidden"
            aria-label="Upload post photo or video"
            data-testid="post-file-input"
          />
          <input
            ref={videoFileInputRef}
            type="file"
            accept="video/*"
            onChange={(e) => void handleSelectPostMedia(e)}
            className="hidden"
            aria-label="Upload video from gallery"
            data-testid="post-video-file-input"
          />
        </div>

        {composerError && (
          <p
            role="alert"
            className="rounded-xl border border-[#F5C5C7] bg-[#FFF4F4] px-3 py-2 text-xs font-medium text-[#9E262B]"
          >
            {composerError}
          </p>
        )}
      </form>

      {(editorSource || editorVideoSource) && (
        <FbStoryEditor
          mode="post"
          sourceImage={editorSource}
          videoSource={editorVideoSource}
          initialCaption={captionDraft}
          visibility={visibility}
          onChangeVisibility={setVisibility}
          onCancel={() => {
            setEditorSource(null);
            clearVideoEditor(true);
          }}
          onShare={async ({ image, videoFile, thumbnailImage, suggestedCaption, musicId, musicLabel }) => {
            const baseCaption = (suggestedCaption ?? captionDraft).trim().slice(0, SOCIAL_LIMITS.POST_CAPTION_MAX);
            const finalCaption = appendCustomMusicTagToCaption(
              baseCaption,
              musicId ?? null,
              musicLabel ?? null,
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
        <div className="space-y-4">
          {[1, 2].map((key) => (
            <div
              key={key}
              className="rounded-[20px] border border-[#E7E3F3] bg-white p-5 space-y-3"
            >
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-full animate-pulse bg-[#E7E3F3]" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-32 rounded animate-pulse bg-[#E7E3F3]" />
                  <div className="h-3 w-20 rounded animate-pulse bg-[#F1EEF8]" />
                </div>
              </div>
              <div className="h-60 w-full rounded-2xl animate-pulse bg-[#F1EEF8]" />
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
        <div className="space-y-5" data-testid="social-feed-list">
          {visiblePosts.map((post) => {
            const isOwner = resolveIsOwner(post.authorUid);
            const isLiked = likedSet.has(post.id);
            const isSaved = savedPostIds.includes(post.id);
            const commentsOpen = openCommentsPostId === post.id;
            const imageLoaded = Boolean(loadedImageIds[post.id]);
            const { label: postMusicLabel, cleanCaption } = extractMusicTagFromCaption(
              post.caption || '',
            );
            const captionBody = cleanCaption || post.caption || '';
            const isLongCaption = captionBody.length > 180;
            const captionExpanded = Boolean(expandedCaptionIds[post.id]);

            return (
              <article
                key={post.id}
                data-testid={`social-post-card-${post.id}`}
                className="overflow-hidden rounded-[20px] border border-[#E7E3F3] bg-white shadow-xs"
              >
                {/* Header */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-3 sm:gap-3 sm:px-5 sm:py-3.5">
                  <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                    <Avatar
                      initials={post.authorInitials}
                      color={post.avatarColor}
                      photoUrl={post.authorPhotoURL}
                      size="md"
                      shape="circle"
                      alt={post.authorName}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="truncate text-[15px] font-semibold text-[#201C2B]">
                          {post.authorName}
                        </span>
                        {post.authorUsername && (
                          <span className="truncate text-xs text-[#716D7D]">
                            @{post.authorUsername}
                          </span>
                        )}
                      </div>
                      <p className="flex flex-nowrap items-center gap-1 text-[11px] sm:gap-1.5 sm:text-xs text-[#716D7D] whitespace-nowrap overflow-hidden">
                        <span className="truncate min-w-0">{post.regionLabel}</span>
                        <span className="shrink-0" aria-hidden="true">·</span>
                        <span className="shrink-0 whitespace-nowrap">
                          {formatRelativeTime(post.createdAtMs)}
                        </span>
                        <span className="shrink-0" aria-hidden="true">·</span>
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
                          {post.visibility === 'public' ? (
                            <Globe className="h-3 w-3 shrink-0" aria-hidden="true" />
                          ) : (
                            <Users className="h-3 w-3 shrink-0" aria-hidden="true" />
                          )}
                          {post.visibility === 'public' ? 'Public' : 'Friends'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                    {isOwner ? (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditing(post)}
                          aria-label={`Edit post caption by ${post.authorName}`}
                          data-testid={`edit-post-${post.id}`}
                          className="inline-flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#6C4CF1]"
                        >
                          <Edit3 className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeletePost(post)}
                          aria-label={`Delete post by ${post.authorName}`}
                          data-testid={`delete-post-${post.id}`}
                          className="inline-flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-[#524E5E] hover:bg-[#FFF0F0] hover:text-[#D93D43]"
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
                        className="inline-flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#FFF0F0] hover:text-[#D93D43]"
                      >
                        <Flag className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Media (Photo or Video full-display) */}
                {isVideoPostMedia(post.imageUrl, post.storagePath) ? (
                  <div className="relative bg-black">
                    <video
                      src={post.imageUrl}
                      poster={
                        post.thumbnailUrl ||
                        extractThumbnailFromCaption(post.caption).thumbnailUrl ||
                        undefined
                      }
                      controls
                      playsInline
                      preload={appSettings.dataSaver ? 'none' : 'metadata'}
                      aria-label={cleanCaption || post.caption || `Video shared by ${post.authorName}`}
                      className="max-h-[640px] w-full bg-black object-contain"
                    />
                    {postMusicLabel && (
                      <div className="pointer-events-none absolute top-3 left-3 right-3 flex justify-start">
                        <div className="pointer-events-auto">
                          <PostMusicPill label={postMusicLabel} />
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    onDoubleClick={() => triggerDoubleTapLike(post)}
                    onClick={() => handlePhotoTap(post)}
                    className="relative select-none bg-[#F3F0FF] cursor-pointer"
                  >
                    {!imageLoaded && (
                      <div className="aspect-[16/10] w-full animate-pulse bg-[#E7E3F3]" />
                    )}
                    <img
                      src={post.imageUrl}
                      alt={cleanCaption || post.caption || `Photo shared by ${post.authorName}`}
                      referrerPolicy="no-referrer"
                      onLoad={() => setLoadedImageIds((prev) => ({ ...prev, [post.id]: true }))}
                      className={`max-h-[600px] w-full object-cover transition-opacity duration-200 ${
                        imageLoaded ? 'opacity-100' : 'opacity-0 absolute inset-0'
                      }`}
                    />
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
                        className="absolute bottom-3 left-3 right-3 flex justify-start"
                      >
                        <PostMusicPill label={postMusicLabel} />
                      </div>
                    )}
                  </div>
                )}

                {/* Caption or Inline Edit */}
                <div className="px-4 py-3 sm:px-5 space-y-2.5">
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
                    (cleanCaption || !postMusicLabel) &&
                    post.caption && (
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-[15px] leading-relaxed text-[#201C2B] min-w-0 break-words">
                          {isLongCaption && !captionExpanded
                            ? `${captionBody.slice(0, 180)}… `
                            : captionBody}
                          {isLongCaption && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCaptionIds((prev) => ({
                                  ...prev,
                                  [post.id]: !prev[post.id],
                                }))
                              }
                              className="ml-1 text-xs font-semibold text-[#6C4CF1] hover:underline"
                            >
                              {captionExpanded ? 'Show less' : 'See more'}
                            </button>
                          )}
                        </p>
                        <span className="shrink-0 text-xs text-[#716D7D] whitespace-nowrap">
                          {formatRelativeTime(post.createdAtMs)}
                        </span>
                      </div>
                    )
                  )}

                  {/* Instagram-style icon-only Like / Comment / Share + Bookmark bar */}
                  <div className="flex items-center justify-between gap-2 border-t border-[#F1EEF8] pt-1.5">
                    <div className="flex items-center gap-3 sm:gap-4">
                      <button
                        type="button"
                        onClick={() => void onToggleLike(post)}
                        aria-pressed={isLiked}
                        aria-label={isLiked ? 'Unlike post' : 'Like post'}
                        data-testid={`like-post-${post.id}`}
                        className="inline-flex min-h-[40px] items-center gap-1.5 bg-transparent px-1 text-[#201C2B] transition-transform active:scale-90 hover:opacity-75"
                      >
                        <Heart
                          className={`h-6 w-6 shrink-0 transition-colors ${
                            isLiked ? 'fill-[#FF3040] text-[#FF3040]' : 'text-[#201C2B]'
                          }`}
                          aria-hidden="true"
                        />
                        {post.likesCount > 0 && (
                          <span className="tabular-nums text-sm font-semibold text-[#201C2B]">
                            {post.likesCount.toLocaleString()}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setOpenCommentsPostId((cur) => (cur === post.id ? null : post.id))
                        }
                        aria-expanded={commentsOpen}
                        aria-label="Open comments"
                        data-testid={`comment-toggle-${post.id}`}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 bg-transparent px-1 transition-transform active:scale-90 hover:opacity-75 ${
                          commentsOpen ? 'text-[#6C4CF1]' : 'text-[#201C2B]'
                        }`}
                      >
                        <MessageCircle className="h-6 w-6 shrink-0" aria-hidden="true" />
                        {post.commentsCount > 0 && (
                          <span className="tabular-nums text-sm font-semibold text-[#201C2B]">
                            {post.commentsCount.toLocaleString()}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCopiedShareLink(false);
                          setSharePost(post);
                        }}
                        aria-label="Share post"
                        data-testid={`share-post-${post.id}`}
                        className="inline-flex min-h-[40px] items-center bg-transparent px-1 text-[#201C2B] transition-transform active:scale-90 hover:opacity-75"
                      >
                        <Share2 className="h-[22px] w-[22px] shrink-0" aria-hidden="true" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleSavePost(post.id)}
                      aria-pressed={isSaved}
                      aria-label={isSaved ? 'Remove from saved' : 'Save post'}
                      data-testid={`save-post-${post.id}`}
                      className="inline-flex h-10 w-10 items-center justify-center bg-transparent text-[#201C2B] transition-transform active:scale-90 hover:opacity-75"
                    >
                      <Bookmark
                        className={`h-6 w-6 transition-colors ${
                          isSaved ? 'fill-current text-[#201C2B]' : 'text-[#201C2B]'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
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

      {/* Share-to-friend modal */}
      {sharePost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#201C2B]/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="share-post-title"
        >
          <div className="w-full max-w-md rounded-[20px] border border-[#E7E3F3] bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 id="share-post-title" className="font-display text-lg font-semibold text-[#201C2B]">
                  Share with a friend
                </h3>
                <p className="text-xs text-[#716D7D]">
                  Send {sharePost.authorName}’s post to a MastiLoop chat
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSharePost(null)}
                aria-label="Close share dialog"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyPostLink(sharePost)}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-4 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
            >
              {copiedShareLink ? (
                <>
                  <Check className="h-4 w-4 text-[#2BAE7B]" aria-hidden="true" />
                  Link copied!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
                  Copy post link
                </>
              )}
            </button>

            {friends.length === 0 ? (
              <p className="rounded-xl bg-[#F8F7FC] p-4 text-center text-sm text-[#716D7D]">
                Add friends first to share posts directly in Inbox.
              </p>
            ) : (
              <div className="max-h-64 divide-y divide-[#F1EEF8] overflow-y-auto rounded-2xl border border-[#E7E3F3]">
                {friends.map((friend) => (
                  <div key={friend.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="flex min-w-0 items-center gap-3">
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
                        <p className="truncate text-xs text-[#716D7D]">
                          {friend.regionLabel}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void onSharePostToPerson(sharePost, friend);
                        setSharePost(null);
                      }}
                      className="min-h-[38px] rounded-xl bg-[#6C4CF1] px-3.5 text-xs font-semibold text-white hover:bg-[#5738DB]"
                    >
                      Send
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

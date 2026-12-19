import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Edit3,
  Flag,
  Globe,
  Heart,
  ImagePlus,
  MessageCircle,
  Send,
  Share2,
  Trash2,
  Users,
  Wand2,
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
  formatRelativeTime,
  SOCIAL_LIMITS,
  validateCommentText,
  validatePostCaption,
} from '../../utils/socialFeedLogic';
import { appendCustomMusicTagToCaption, type PhotoMusicId } from '../../utils/photoEditorLogic';
import { extractMusicTagFromCaption } from '../../utils/musicSearch';
import { Avatar } from '../Avatar';
import { PhotoEditorModal } from '../PhotoEditorModal';
import { PostMusicPill } from './PostMusicPill';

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
    imageResult: ProcessedImageResult;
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
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Composer state
  const [captionDraft, setCaptionDraft] = useState('');
  const [visibility, setVisibility] = useState<PostVisibility>('public');
  const [processedImage, setProcessedImage] = useState<ProcessedImageResult | null>(null);
  const [editorSource, setEditorSource] = useState<ProcessedImageResult | null>(null);
  const [attachedMusicId, setAttachedMusicId] = useState<PhotoMusicId | null>(null);
  const [attachedMusicLabel, setAttachedMusicLabel] = useState<string | null>(null);
  const [composerBusy, setComposerBusy] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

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

  // Image loaded tracking
  const [loadedImageIds, setLoadedImageIds] = useState<Record<string, boolean>>({});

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

  const handleSelectPostImage = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const check = validateImageFileCandidate(file);
    if (!check.valid) {
      input.value = '';
      setComposerError(check.error || 'Please choose a JPG, PNG, or WebP image.');
      return;
    }
    setComposerError(null);
    setComposerBusy(true);
    try {
      const compressed = await compressImageFileToBlob(file, MEDIA_LIMITS.POST_MAX_DIM);
      setProcessedImage(compressed);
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

  const handlePublishPost = async (event: React.FormEvent) => {
    event.preventDefault();
    const check = validatePostCaption(captionDraft, Boolean(processedImage));
    if (!check.valid || !processedImage) {
      setComposerError(check.error || 'Please select an image to share.');
      return;
    }
    setComposerBusy(true);
    setComposerError(null);
    try {
      await onCreatePost({
        imageResult: processedImage,
        caption: appendCustomMusicTagToCaption(
          check.normalized,
          attachedMusicId,
          attachedMusicLabel,
        ),
        visibility,
      });
      setCaptionDraft('');
      setProcessedImage(null);
      setAttachedMusicId(null);
      setAttachedMusicLabel(null);
      setVisibility('public');
    } catch (error) {
      setComposerError(
        error instanceof Error ? error.message : 'Unable to publish your post right now.',
      );
    } finally {
      setComposerBusy(false);
    }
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

  const handleSubmitComment = async (event: React.FormEvent, postId: string) => {
    event.preventDefault();
    const raw = commentDrafts[postId] || '';
    const check = validateCommentText(raw);
    if (!check.valid) return;
    setCommentBusyPostId(postId);
    try {
      await onAddComment(postId, check.normalized);
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    } finally {
      setCommentBusyPostId(null);
    }
  };

  const resolveIsOwner = (postAuthorUid: string) =>
    Boolean((selfUid && postAuthorUid === selfUid) || (!selfUid && postAuthorUid === (profile.uid || 'local-self')));

  return (
    <section aria-label="Social image feed" className="space-y-5">
      {/* Composer matching clean pill bar + right photo button */}
      <form
        onSubmit={(e) => void handlePublishPost(e)}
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
            data-testid="post-image-picker"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] text-[#6C4CF1] hover:bg-[#F3F0FF] disabled:opacity-60"
          >
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleSelectPostImage(e)}
            className="hidden"
            aria-label="Upload post photo"
            data-testid="post-file-input"
          />
        </div>

        {processedImage && (
          <div className="space-y-3 rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC] p-3">
            <div className="relative overflow-hidden rounded-xl bg-white">
              <img
                src={processedImage.previewDataUrl}
                alt="Selected post preview"
                className="max-h-72 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setEditorSource(processedImage)}
                className="absolute left-2.5 top-2.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#6C4CF1]/90 px-3 text-xs font-semibold text-white shadow-md hover:bg-[#5738DB]"
              >
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                Edit photo
              </button>
              <button
                type="button"
                onClick={() => {
                  setProcessedImage(null);
                  setAttachedMusicId(null);
                }}
                aria-label="Remove selected post image"
                className="absolute right-2.5 top-2.5 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#201C2B]/75 text-white hover:bg-[#D93D43]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setVisibility('public')}
                  aria-pressed={visibility === 'public'}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                    visibility === 'public'
                      ? 'border-[#6C4CF1] bg-white text-[#6C4CF1]'
                      : 'border-transparent text-[#524E5E] hover:bg-white/70'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                  Public
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('friends')}
                  aria-pressed={visibility === 'friends'}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                    visibility === 'friends'
                      ? 'border-[#6C4CF1] bg-white text-[#6C4CF1]'
                      : 'border-transparent text-[#524E5E] hover:bg-white/70'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  Friends only
                </button>
              </div>

              <button
                type="submit"
                disabled={composerBusy}
                data-testid="publish-post-button"
                className="min-h-[42px] w-full sm:w-auto rounded-xl bg-[#6C4CF1] px-5 text-sm font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60"
              >
                {composerBusy ? 'Publishing…' : 'Post photo'}
              </button>
            </div>
          </div>
        )}

        {composerError && (
          <p
            role="alert"
            className="rounded-xl border border-[#F5C5C7] bg-[#FFF4F4] px-3 py-2 text-xs font-medium text-[#9E262B]"
          >
            {composerError}
          </p>
        )}
      </form>

      {editorSource && (
        <PhotoEditorModal
          sourceImage={editorSource}
          title="Edit post photo"
          applyLabel="Use photo"
          maxDimension={MEDIA_LIMITS.POST_MAX_DIM}
          onCancel={() => setEditorSource(null)}
          onApply={({ image, suggestedCaption, musicId, musicLabel }) => {
            setProcessedImage(image);
            setAttachedMusicId(musicId ?? null);
            setAttachedMusicLabel(musicLabel ?? null);
            if (!captionDraft.trim() && suggestedCaption) {
              setCaptionDraft(suggestedCaption.slice(0, SOCIAL_LIMITS.POST_CAPTION_MAX));
            }
            setEditorSource(null);
          }}
        />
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
      ) : posts.length === 0 ? (
        <div className="rounded-[20px] border border-[#E7E3F3] bg-white p-6 text-center space-y-2">
          <p className="font-display text-base font-semibold text-[#201C2B]">
            No photo posts in your feed yet
          </p>
          <p className="text-sm text-[#716D7D]">
            Tap the photo icon above to share a moment with your friends or the MastiLoop community.
          </p>
        </div>
      ) : (
        <div className="space-y-5" data-testid="social-feed-list">
          {posts.map((post) => {
            const isOwner = resolveIsOwner(post.authorUid);
            const isLiked = likedSet.has(post.id);
            const commentsOpen = openCommentsPostId === post.id;
            const comments = isLiveMode
              ? liveCommentsByPost[post.id] ?? commentsByPostId[post.id] ?? []
              : commentsByPostId[post.id] ?? [];
            const imageLoaded = Boolean(loadedImageIds[post.id]);
            const { label: postMusicLabel, cleanCaption } = extractMusicTagFromCaption(
              post.caption || '',
            );

            return (
              <article
                key={post.id}
                data-testid={`social-post-card-${post.id}`}
                className="overflow-hidden rounded-[20px] border border-[#E7E3F3] bg-white shadow-xs"
              >
                {/* Header */}
                <div className="flex items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar
                      initials={post.authorInitials}
                      color={post.avatarColor}
                      photoUrl={post.authorPhotoURL}
                      size="md"
                      shape="circle"
                      alt={post.authorName}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-[15px] font-semibold text-[#201C2B]">
                          {post.authorName}
                        </span>
                        {post.authorUsername && (
                          <span className="truncate text-xs text-[#716D7D]">
                            @{post.authorUsername}
                          </span>
                        )}
                      </div>
                      <p className="flex items-center gap-1.5 text-xs text-[#716D7D]">
                        <span>{post.regionLabel}</span>
                        <span>·</span>
                        <span>{formatRelativeTime(post.createdAtMs)}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          {post.visibility === 'public' ? (
                            <Globe className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Users className="h-3 w-3" aria-hidden="true" />
                          )}
                          {post.visibility === 'public' ? 'Public' : 'Friends'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {isOwner ? (
                      <>
                        <button
                          type="button"
                          onClick={() => startEditing(post)}
                          aria-label={`Edit post caption by ${post.authorName}`}
                          data-testid={`edit-post-${post.id}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#524E5E] hover:bg-[#F3F0FF] hover:text-[#6C4CF1]"
                        >
                          <Edit3 className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeletePost(post)}
                          aria-label={`Delete post by ${post.authorName}`}
                          data-testid={`delete-post-${post.id}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#524E5E] hover:bg-[#FFF0F0] hover:text-[#D93D43]"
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
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#FFF0F0] hover:text-[#D93D43]"
                      >
                        <Flag className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Image */}
                <div className="relative bg-[#F3F0FF]">
                  {!imageLoaded && (
                    <div className="aspect-[16/10] w-full animate-pulse bg-[#E7E3F3]" />
                  )}
                  <img
                    src={post.imageUrl}
                    alt={cleanCaption || post.caption || `Photo shared by ${post.authorName}`}
                    referrerPolicy="no-referrer"
                    onLoad={() => setLoadedImageIds((prev) => ({ ...prev, [post.id]: true }))}
                    className={`max-h-[480px] w-full object-cover transition-opacity duration-200 ${
                      imageLoaded ? 'opacity-100' : 'opacity-0 absolute inset-0'
                    }`}
                  />
                  {postMusicLabel && (
                    <div className="absolute bottom-3 left-3 right-3 flex justify-start">
                      <PostMusicPill label={postMusicLabel} />
                    </div>
                  )}
                </div>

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
                        <p className="text-[15px] leading-relaxed text-[#201C2B]">
                          {cleanCaption || post.caption}
                        </p>
                        <span className="shrink-0 text-xs text-[#716D7D] whitespace-nowrap">
                          {formatRelativeTime(post.createdAtMs)}
                        </span>
                      </div>
                    )
                  )}

                  {/* Like / Comment / Share action bar */}
                  <div className="flex flex-wrap items-center justify-between gap-1 border-t border-[#F1EEF8] pt-2 sm:justify-start sm:gap-2">
                    <button
                      type="button"
                      onClick={() => void onToggleLike(post)}
                      aria-pressed={isLiked}
                      data-testid={`like-post-${post.id}`}
                      className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl px-2 text-xs font-semibold transition-colors whitespace-nowrap sm:gap-1.5 sm:px-3 sm:text-sm ${
                        isLiked
                          ? 'bg-[#FFF0F0] text-[#D93D43]'
                          : 'text-[#524E5E] hover:bg-[#F8F7FC] hover:text-[#201C2B]'
                      }`}
                    >
                      <Heart
                        className={`h-4 w-4 shrink-0 ${isLiked ? 'fill-[#D93D43] text-[#D93D43]' : ''}`}
                        aria-hidden="true"
                      />
                      <span>Like</span>
                      {post.likesCount > 0 && (
                        <span className="tabular-nums text-[11px] sm:text-xs">({post.likesCount})</span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenCommentsPostId((cur) => (cur === post.id ? null : post.id))
                      }
                      aria-expanded={commentsOpen}
                      data-testid={`comment-toggle-${post.id}`}
                      className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl px-2 text-xs font-semibold transition-colors whitespace-nowrap sm:gap-1.5 sm:px-3 sm:text-sm ${
                        commentsOpen
                          ? 'bg-[#F3F0FF] text-[#6C4CF1]'
                          : 'text-[#524E5E] hover:bg-[#F8F7FC] hover:text-[#201C2B]'
                      }`}
                    >
                      <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Comment</span>
                      {post.commentsCount > 0 && (
                        <span className="tabular-nums text-[11px] sm:text-xs">({post.commentsCount})</span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setSharePost(post)}
                      data-testid={`share-post-${post.id}`}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl px-2 text-xs font-semibold text-[#524E5E] hover:bg-[#F8F7FC] hover:text-[#201C2B] whitespace-nowrap sm:gap-1.5 sm:px-3 sm:text-sm"
                    >
                      <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Share</span>
                    </button>
                  </div>
                </div>

                {/* Expandable comments drawer */}
                {commentsOpen && (
                  <div className="border-t border-[#EFEBF9] bg-[#F8F7FC] px-4 py-3.5 sm:px-5 space-y-3">
                    {comments.length === 0 ? (
                      <p className="text-xs text-[#716D7D]">
                        No comments yet. Say something warm to start the conversation!
                      </p>
                    ) : (
                      <div className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
                        {comments.map((cmt) => {
                          const canDeleteComment = resolveIsOwner(cmt.authorUid);
                          return (
                            <div
                              key={cmt.id}
                              className="flex items-start justify-between gap-2.5 rounded-xl border border-[#E7E3F3] bg-white p-2.5"
                            >
                              <div className="flex min-w-0 items-start gap-2.5">
                                <Avatar
                                  initials={cmt.authorInitials}
                                  color={cmt.avatarColor}
                                  photoUrl={cmt.authorPhotoURL}
                                  size="sm"
                                  shape="circle"
                                  alt={cmt.authorName}
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-[#201C2B]">
                                    {cmt.authorName}{' '}
                                    <span className="font-normal text-[#716D7D]">
                                      · {formatRelativeTime(cmt.createdAtMs)}
                                    </span>
                                  </p>
                                  <p className="mt-0.5 text-sm text-[#201C2B] break-words">
                                    {cmt.text}
                                  </p>
                                </div>
                              </div>
                              {canDeleteComment && (
                                <button
                                  type="button"
                                  onClick={() => void onDeleteComment(post.id, cmt.id)}
                                  aria-label="Delete comment"
                                  data-testid={`delete-comment-${cmt.id}`}
                                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#716D7D] hover:bg-[#FFF0F0] hover:text-[#D93D43]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => void handleSubmitComment(e, post.id)}
                      className="flex items-center gap-2"
                    >
                      <label htmlFor={`comment-input-${post.id}`} className="sr-only">
                        Write a comment
                      </label>
                      <input
                        id={`comment-input-${post.id}`}
                        type="text"
                        maxLength={SOCIAL_LIMITS.COMMENT_TEXT_MAX}
                        value={commentDrafts[post.id] || ''}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({
                            ...prev,
                            [post.id]: e.target.value,
                          }))
                        }
                        placeholder="Write a kind comment…"
                        data-testid={`comment-input-${post.id}`}
                        className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[#DDD7EE] bg-white px-3.5 text-base sm:text-sm text-[#201C2B] focus:border-[#6C4CF1] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={
                          commentBusyPostId === post.id ||
                          !(commentDrafts[post.id] || '').trim()
                        }
                        aria-label="Send comment"
                        data-testid={`comment-submit-${post.id}`}
                        className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-[#6C4CF1] text-white hover:bg-[#5738DB] disabled:opacity-50"
                      >
                        <Send className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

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

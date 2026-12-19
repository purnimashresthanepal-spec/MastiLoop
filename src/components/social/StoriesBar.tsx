import React, { useRef, useState } from 'react';
import { Globe, ImagePlus, Lock, Plus, Users, Wand2, X } from 'lucide-react';
import type { PostVisibility, StatusGroup, UserProfile } from '../../types';
import { compressImageFileToBlob, type ProcessedImageResult } from '../../services/storageMediaService';
import { MEDIA_LIMITS, validateImageFileCandidate } from '../../utils/mediaUploadLogic';
import { appendCustomMusicTagToCaption, type PhotoMusicId } from '../../utils/photoEditorLogic';
import { SOCIAL_LIMITS, validateStatusCaption } from '../../utils/socialFeedLogic';
import { Avatar } from '../Avatar';
import { PhotoEditorModal } from '../PhotoEditorModal';

interface StoriesBarProps {
  profile: UserProfile;
  statusGroups: StatusGroup[];
  selfUid?: string;
  onSelectGroup: (group: StatusGroup) => void;
  onPublishStatus: (params: {
    imageResult: ProcessedImageResult;
    caption: string;
    visibility: PostVisibility;
  }) => Promise<void>;
}

export const StoriesBar: React.FC<StoriesBarProps> = ({
  profile,
  statusGroups,
  selfUid,
  onSelectGroup,
  onPublishStatus,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [processedImage, setProcessedImage] = useState<ProcessedImageResult | null>(null);
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<PostVisibility>('friends');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editorSource, setEditorSource] = useState<ProcessedImageResult | null>(null);
  const [attachedMusicId, setAttachedMusicId] = useState<PhotoMusicId | null>(null);
  const [attachedMusicLabel, setAttachedMusicLabel] = useState<string | null>(null);

  const resetModal = () => {
    setComposerOpen(false);
    setProcessedImage(null);
    setEditorSource(null);
    setAttachedMusicId(null);
    setAttachedMusicLabel(null);
    setCaption('');
    setVisibility('friends');
    setError(null);
    setBusy(false);
  };

  const handleSelectFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const validation = validateImageFileCandidate(file);
    if (!validation.valid) {
      input.value = '';
      setError(validation.error || 'Please choose a JPG, PNG, or WebP image.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const compressed = await compressImageFileToBlob(file, MEDIA_LIMITS.STATUS_MAX_DIM);
      setProcessedImage(compressed);
      setEditorSource(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process this image.');
    } finally {
      input.value = '';
      setBusy(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!processedImage) {
      setError('Please pick a photo for your 24-hour status.');
      return;
    }
    const captionCheck = validateStatusCaption(caption);
    if (!captionCheck.valid) {
      setError(captionCheck.error || 'Caption is too long.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onPublishStatus({
        imageResult: processedImage,
        caption: appendCustomMusicTagToCaption(
          captionCheck.normalized,
          attachedMusicId,
          attachedMusicLabel,
        ),
        visibility,
      });
      resetModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share status right now.');
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="stories-heading" className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="stories-heading" className="font-display text-lg font-semibold text-[#201C2B]">
          Your Stories
        </h2>
        <span className="text-xs font-medium text-[#716D7D]">Disappears after 24h</span>
      </div>

      <div className="flex items-start gap-3.5 overflow-x-auto px-0.5 py-1.5">
        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          data-testid="add-status-button"
          aria-label="Add a 24-hour photo status"
          className="flex w-[74px] shrink-0 flex-col items-center gap-1.5 text-center group"
        >
          <span className="relative inline-flex h-[74px] w-[74px] shrink-0 items-center justify-center rounded-full border-2 border-dashed border-[#6C4CF1]/60 bg-[#F3F0FF] p-[3px] text-[#6C4CF1] transition-colors group-hover:bg-[#E8E2FF]">
            <span className="inline-flex h-16 w-16 items-center justify-center overflow-hidden rounded-full">
              {profile.photoURL ? (
                <Avatar
                  initials={profile.avatarInitials}
                  color={profile.avatarColor}
                  photoUrl={profile.photoURL}
                  size="xl"
                  shape="circle"
                  alt={profile.displayName}
                />
              ) : (
                <Plus className="h-6 w-6" aria-hidden="true" />
              )}
            </span>
            <span className="absolute bottom-0 right-0 inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#6C4CF1] text-white shadow-xs">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </span>
          <span className="w-full truncate text-xs font-semibold leading-tight text-[#201C2B]">
            Your status
          </span>
        </button>

        {statusGroups.map((group) => {
          const isSelf = Boolean(selfUid && group.authorUid === selfUid);
          return (
            <button
              key={group.authorUid}
              type="button"
              onClick={() => onSelectGroup(group)}
              data-testid={`story-ring-${group.authorUid}`}
              aria-label={`View ${isSelf ? 'your' : `${group.authorName}'s`} status (${group.statuses.length})`}
              className="flex w-[74px] shrink-0 flex-col items-center gap-1.5 text-center"
            >
              <span
                className={`inline-flex h-[74px] w-[74px] shrink-0 items-center justify-center rounded-full p-[3px] transition-transform hover:scale-105 ${
                  group.hasUnviewed || isSelf
                    ? 'bg-gradient-to-tr from-[#6C4CF1] via-[#8368F7] to-[#FF6B70]'
                    : 'bg-[#DDD7EE]'
                }`}
              >
                <span className="inline-flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-white p-[2px]">
                  <Avatar
                    initials={group.authorInitials}
                    color={group.avatarColor}
                    photoUrl={group.authorPhotoURL}
                    size="xl"
                    shape="circle"
                    alt={group.authorName}
                  />
                </span>
              </span>
              <span className="w-full truncate text-xs font-medium leading-tight text-[#201C2B]">
                {isSelf ? 'Your story' : group.authorName}
              </span>
            </button>
          );
        })}
      </div>

      {composerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#201C2B]/55 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="story-upload-title"
        >
          <div className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[22px] border border-[#E7E3F3] bg-white p-5 shadow-2xl sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 id="story-upload-title" className="font-display text-lg font-semibold text-[#201C2B]">
                  Share a 24-hour status
                </h3>
                <p className="text-xs text-[#716D7D]">
                  Automatically expires and disappears after 24 hours.
                </p>
              </div>
              <button
                type="button"
                onClick={resetModal}
                aria-label="Close story upload dialog"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {processedImage ? (
                <div className="relative flex items-center justify-center overflow-hidden rounded-2xl border border-[#E7E3F3] bg-[#140F26]/90">
                  <img
                    src={processedImage.previewDataUrl}
                    alt="Status preview"
                    className="max-h-[55dvh] w-auto max-w-full object-contain"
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
                    aria-label="Remove selected status photo"
                    className="absolute right-2.5 top-2.5 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#201C2B]/75 text-white hover:bg-[#D93D43]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busy}
                  data-testid="status-file-button"
                  className="flex min-h-[168px] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#DDD7EE] bg-[#F8F7FC] p-6 text-center hover:border-[#6C4CF1] hover:bg-[#F3F0FF] transition-colors"
                >
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#6C4CF1] shadow-xs">
                    <ImagePlus className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-semibold text-[#201C2B]">
                    {busy ? 'Compressing photo…' : 'Choose a photo from your device'}
                  </span>
                  <span className="text-xs text-[#716D7D]">
                    JPG, PNG, or WebP · compressed automatically before upload
                  </span>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleSelectFile(e)}
                className="hidden"
                aria-label="Select status image"
                data-testid="status-file-input"
              />

              <div>
                <label htmlFor="status-caption-input" className="block text-xs font-semibold text-[#201C2B] mb-1.5">
                  Short caption (optional)
                </label>
                <input
                  id="status-caption-input"
                  type="text"
                  maxLength={SOCIAL_LIMITS.STATUS_CAPTION_MAX}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="What are you up to right now?"
                  className="min-h-[44px] w-full rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3.5 text-sm text-[#201C2B] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[#201C2B]">Who can view</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibility('friends')}
                    aria-pressed={visibility === 'friends'}
                    className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      visibility === 'friends'
                        ? 'border-[#6C4CF1] bg-[#F3F0FF] text-[#6C4CF1]'
                        : 'border-[#E7E3F3] bg-white text-[#524E5E] hover:bg-[#F8F7FC]'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    Friends only
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility('public')}
                    aria-pressed={visibility === 'public'}
                    className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      visibility === 'public'
                        ? 'border-[#6C4CF1] bg-[#F3F0FF] text-[#6C4CF1]'
                        : 'border-[#E7E3F3] bg-white text-[#524E5E] hover:bg-[#F8F7FC]'
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    Everyone
                  </button>
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-xl border border-[#F5C5C7] bg-[#FFF4F4] px-3 py-2 text-xs font-medium text-[#9E262B]">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 border-t border-[#EFEBF9] pt-3">
                <span className="inline-flex items-center gap-1 text-xs text-[#716D7D]">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  Expires in 24h
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={resetModal}
                    disabled={busy}
                    className="min-h-[42px] rounded-xl border border-[#DDD7EE] px-4 text-sm font-semibold text-[#201C2B]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy || !processedImage}
                    data-testid="publish-status-button"
                    className="min-h-[42px] rounded-xl bg-[#6C4CF1] px-4 text-sm font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60"
                  >
                    {busy ? 'Sharing…' : 'Share status'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {editorSource && (
        <PhotoEditorModal
          sourceImage={editorSource}
          title="Edit status photo"
          applyLabel="Use photo"
          maxDimension={MEDIA_LIMITS.STATUS_MAX_DIM}
          onCancel={() => setEditorSource(null)}
          onApply={({ image, suggestedCaption, musicId, musicLabel }) => {
            setProcessedImage(image);
            setAttachedMusicId(musicId ?? null);
            setAttachedMusicLabel(musicLabel ?? null);
            if (!caption.trim() && suggestedCaption) {
              setCaption(suggestedCaption.slice(0, SOCIAL_LIMITS.STATUS_CAPTION_MAX));
            }
            setEditorSource(null);
          }}
        />
      )}
    </section>
  );
};

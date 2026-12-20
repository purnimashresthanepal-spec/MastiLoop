import React, { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import type { PostVisibility, StatusGroup, UserProfile } from '../../types';
import { compressImageFileToBlob, type ProcessedImageResult } from '../../services/storageMediaService';
import { MEDIA_LIMITS, validateImageFileCandidate } from '../../utils/mediaUploadLogic';
import { appendCustomMusicTagToCaption } from '../../utils/photoEditorLogic';
import { SOCIAL_LIMITS } from '../../utils/socialFeedLogic';
import { Avatar } from '../Avatar';
import { FbStoryEditor } from './FbStoryEditor';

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
  const [visibility, setVisibility] = useState<PostVisibility>('public');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editorSource, setEditorSource] = useState<ProcessedImageResult | null>(null);

  const handleOpenGallery = () => {
    if (busy) return;
    setError(null);
    fileInputRef.current?.click();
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
      // Immediately open FB-style full-screen Story Editor (Music, Stickers, Text, Filters, Share)
      setEditorSource(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process this image.');
    } finally {
      input.value = '';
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

      {/* Always-mounted file input so tapping Your status opens mobile gallery directly */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleSelectFile(e)}
        className="hidden"
        aria-label="Select status image from gallery"
        data-testid="status-file-input"
      />

      <div className="flex items-start gap-3.5 overflow-x-auto px-0.5 py-1.5">
        <button
          type="button"
          onClick={handleOpenGallery}
          disabled={busy}
          data-testid="add-status-button"
          aria-label="Add a 24-hour photo status from gallery"
          className="flex w-[74px] shrink-0 flex-col items-center gap-1.5 text-center group disabled:opacity-60"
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
            {busy ? 'Opening…' : 'Your status'}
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

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-[#F5C5C7] bg-[#FFF4F4] px-3 py-2 text-xs font-medium text-[#9E262B]"
        >
          {error}
        </p>
      )}

      {editorSource && (
        <FbStoryEditor
          sourceImage={editorSource}
          visibility={visibility}
          onChangeVisibility={setVisibility}
          onCancel={() => setEditorSource(null)}
          onShare={async ({ image, suggestedCaption, musicId, musicLabel }) => {
            if (!image) return;
            setEditorSource(null);
            setBusy(true);
            setError(null);
            try {
              const baseCaption = (suggestedCaption || '').slice(0, SOCIAL_LIMITS.STATUS_CAPTION_MAX);
              const finalCaption = appendCustomMusicTagToCaption(
                baseCaption,
                musicId ?? null,
                musicLabel ?? null,
              ).slice(0, SOCIAL_LIMITS.STATUS_CAPTION_MAX);
              await onPublishStatus({
                imageResult: image,
                caption: finalCaption,
                visibility,
              });
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Unable to share status right now.');
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </section>
  );
};

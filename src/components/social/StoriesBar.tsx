import React, { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import type { Person, PostVisibility, StatusGroup, UserProfile } from '../../types';
import {
  compressImageFileToBlob,
  materializeVideoFileForMobile,
  type ProcessedImageResult,
} from '../../services/storageMediaService';
import {
  isVideoFileCandidate,
  MEDIA_LIMITS,
  validateImageFileCandidate,
} from '../../utils/mediaUploadLogic';
import { appendCustomMusicTagToCaption } from '../../utils/photoEditorLogic';
import { MAX_POST_VIDEO_BYTES, SOCIAL_LIMITS } from '../../utils/socialFeedLogic';
import { Avatar } from '../Avatar';
import { FbStoryEditor } from './FbStoryEditor';
import {
  RealtimeCameraModal,
  type RealtimeCameraCaptureResult,
} from '../media/RealtimeCameraModal';
import { MediaSourceSheet } from '../media/MediaSourceSheet';
import { StoryCollageModal } from './StoryCollageModal';
import { MAX_STORY_COLLAGE_PHOTOS } from '../../utils/storyCollageLogic';

interface StoriesBarProps {
  profile: UserProfile;
  statusGroups: StatusGroup[];
  taggablePeople?: Person[];
  selfUid?: string;
  onSelectGroup: (group: StatusGroup) => void;
  onPublishStatus: (params: {
    imageResult?: ProcessedImageResult;
    videoFile?: File;
    videoPreviewUrl?: string;
    caption: string;
    visibility: PostVisibility;
  }) => Promise<void>;
}

export const StoriesBar: React.FC<StoriesBarProps> = ({
  profile,
  statusGroups,
  taggablePeople = [],
  selfUid,
  onSelectGroup,
  onPublishStatus,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const localVideoInputRef = useRef<HTMLInputElement | null>(null);
  const [visibility, setVisibility] = useState<PostVisibility>('public');
  const [error, setError] = useState<string | null>(null);
  const [videoReadFailed, setVideoReadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sourceMenuOpen, setSourceMenuOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [editorSource, setEditorSource] = useState<ProcessedImageResult | null>(null);
  const [collageImages, setCollageImages] = useState<ProcessedImageResult[]>([]);
  const [editorVideoSource, setEditorVideoSource] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);

  const clearVideoSource = (revoke = true) => {
    setEditorVideoSource((prev) => {
      if (prev && revoke) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return null;
    });
  };

  const handleOpenGallery = () => {
    if (busy) return;
    setError(null);
    setSourceMenuOpen(true);
  };

  const processStoryFile = async (file: File, forcedKind?: 'image' | 'video') => {
    const looksLikeVideo = forcedKind === 'video' || (forcedKind !== 'image' && isVideoFileCandidate(file));

    if (looksLikeVideo) {
      if (file.size === 0) {
        setVideoReadFailed(false);
        setError('Selected video appears empty. Please try another clip.');
        return;
      }
      if (file.size > MAX_POST_VIDEO_BYTES) {
        setVideoReadFailed(false);
        setError('Please pick a video under 50 MB for your story.');
        return;
      }
      setError(null);
      setVideoReadFailed(false);
      setBusy(true);
      try {
        const snapped = await materializeVideoFileForMobile(file);
        if (snapped.readError) {
          URL.revokeObjectURL(snapped.previewUrl);
          setVideoReadFailed(true);
          setError(
            'This video could not be opened from your gallery. Save it to phone storage or tap "Choose from Files" below.',
          );
          return;
        }
        clearVideoSource(true);
        setEditorSource(null);
        setEditorVideoSource({ file: snapped.file, previewUrl: snapped.previewUrl });
      } finally {
        setBusy(false);
      }
      return;
    }

    const validation = validateImageFileCandidate(file);
    if (!validation.valid) {
      setVideoReadFailed(false);
      setError(validation.error || 'Please choose a photo or video.');
      return;
    }
    setError(null);
    setVideoReadFailed(false);
    setBusy(true);
    try {
      const compressed = await compressImageFileToBlob(file, MEDIA_LIMITS.STATUS_MAX_DIM);
      clearVideoSource(true);
      setEditorSource(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process this image.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    if (files.length === 0) return;
    try {
      if (files.length === 1) {
        await processStoryFile(files[0]);
        return;
      }
      setError(null);
      setVideoReadFailed(false);
      setBusy(true);
      try {
        const picked: ProcessedImageResult[] = [];
        for (const f of files) {
          if (picked.length >= MAX_STORY_COLLAGE_PHOTOS) break;
          if (isVideoFileCandidate(f)) continue;
          const check = validateImageFileCandidate(f);
          if (!check.valid) continue;
          try {
            const compressed = await compressImageFileToBlob(f, MEDIA_LIMITS.STATUS_MAX_DIM);
            picked.push(compressed);
          } catch {
            // Skip unreadable image
          }
        }
        if (picked.length === 0) {
          setError('Please pick up to 6 photos for a story frame, or 1 video.');
          return;
        }
        clearVideoSource(true);
        if (picked.length === 1) {
          setEditorSource(picked[0]);
        } else {
          setEditorSource(null);
          setCollageImages(picked);
        }
      } finally {
        setBusy(false);
      }
    } finally {
      input.value = '';
    }
  };

  const handleStoryCameraCapture = (result: RealtimeCameraCaptureResult) => {
    void processStoryFile(result.file, result.kind);
  };

  return (
    <section aria-label="Stories" className="space-y-2">
      {/* Always-mounted file input so tapping Your status opens mobile gallery for both photo & video */}
      <input
        ref={localVideoInputRef}
        type="file"
        accept="video/*,application/octet-stream"
        onClick={(e) => {
          e.currentTarget.value = '';
        }}
        onChange={(e) => void handleSelectFile(e)}
        className="hidden"
        aria-label="Choose story video from local Files"
        data-testid="status-local-video-input"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        onClick={(e) => {
          e.currentTarget.value = '';
        }}
        onChange={(e) => void handleSelectFile(e)}
        className="hidden"
        aria-label="Select photos or video for your story"
        data-testid="status-file-input"
      />

      <div className="flex items-start gap-3 overflow-x-auto px-0.5 pt-0 pb-0.5">
        <button
          type="button"
          onClick={handleOpenGallery}
          disabled={busy}
          data-testid="add-status-button"
          aria-label="Add a photo or video story"
          className="flex w-[66px] shrink-0 flex-col items-center gap-1 text-center group disabled:opacity-60"
        >
          <span className="relative inline-flex h-[64px] w-[64px] shrink-0 items-center justify-center rounded-full border-2 border-dashed border-[#6C4CF1]/60 bg-[#F3F0FF] p-[2px] text-[#6C4CF1] transition-colors group-hover:bg-[#E8E2FF]">
            <span className="inline-flex h-14 w-14 items-center justify-center overflow-hidden rounded-full">
              {profile.photoURL ? (
                <Avatar
                  initials={profile.avatarInitials}
                  color={profile.avatarColor}
                  photoUrl={profile.photoURL}
                  size="lg"
                  shape="circle"
                  alt={profile.displayName}
                />
              ) : (
                <Plus className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <span className="absolute bottom-0 right-0 inline-flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#6C4CF1] text-white shadow-xs">
              <Plus className="h-3 w-3" aria-hidden="true" />
            </span>
          </span>
          <span className="w-full truncate text-[11px] font-semibold leading-tight text-[#201C2B]">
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
              className="flex w-[66px] shrink-0 flex-col items-center gap-1 text-center"
            >
              <span
                className={`inline-flex h-[64px] w-[64px] shrink-0 items-center justify-center rounded-full p-[2.5px] transition-transform hover:scale-105 ${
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
                    size="lg"
                    shape="circle"
                    alt={group.authorName}
                  />
                </span>
              </span>
              <span className="w-full truncate text-[11px] font-medium leading-tight text-[#201C2B]">
                {isSelf ? 'Your story' : group.authorName}
              </span>
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F5C5C7] bg-[#FFF4F4] px-3 py-2 text-xs font-medium text-[#9E262B]"
        >
          <span className="min-w-0 flex-1">{error}</span>
          {videoReadFailed && (
            <button
              type="button"
              onClick={() => localVideoInputRef.current?.click()}
              className="shrink-0 rounded-full bg-[#6C4CF1] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#5738DB] cursor-pointer"
            >
              Choose from Files
            </button>
          )}
        </div>
      )}

      {(editorSource || editorVideoSource) && (
        <FbStoryEditor
          mode="story"
          sourceImage={editorSource}
          videoSource={editorVideoSource}
          taggablePeople={taggablePeople}
          visibility={visibility}
          onChangeVisibility={setVisibility}
          onReplaceVideo={(next) => {
            setEditorVideoSource((prev) => {
              if (prev && prev.previewUrl !== next.previewUrl) {
                URL.revokeObjectURL(prev.previewUrl);
              }
              return next;
            });
          }}
          onCancel={() => {
            setEditorSource(null);
            clearVideoSource(true);
          }}
          onShare={async ({
            image,
            videoFile,
            suggestedCaption,
            musicId,
            musicLabel,
            showMusicDetails,
            lyrics,
            videoVolume,
            musicVolume,
          }) => {
            const baseCaption = (suggestedCaption || '').slice(0, SOCIAL_LIMITS.STATUS_CAPTION_MAX);
            const finalCaption = appendCustomMusicTagToCaption(
              baseCaption,
              musicId ?? null,
              musicLabel ?? null,
              {
                showMusicDetails,
                // Photos already have lyrics baked into the image canvas; videos keep compact [[lyr:...]] tag
                lyrics: videoFile ? lyrics ?? null : null,
                videoVolume: videoFile ? videoVolume : undefined,
                musicVolume,
                maxLength: SOCIAL_LIMITS.STATUS_CAPTION_MAX,
              },
            ).slice(0, SOCIAL_LIMITS.STATUS_CAPTION_MAX);

            setBusy(true);
            setError(null);
            try {
              if (videoFile) {
                const previewUrl = editorVideoSource?.previewUrl;
                setEditorSource(null);
                clearVideoSource(false);
                await onPublishStatus({
                  videoFile,
                  videoPreviewUrl: previewUrl,
                  caption: finalCaption,
                  visibility,
                });
              } else if (image) {
                setEditorSource(null);
                clearVideoSource(true);
                await onPublishStatus({
                  imageResult: image,
                  caption: finalCaption,
                  visibility,
                });
              }
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Unable to share status right now.');
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
      {sourceMenuOpen && (
        <MediaSourceSheet
          title="Add to your story"
          onSelectCamera={() => setCameraOpen(true)}
          onSelectGallery={() => fileInputRef.current?.click()}
          onClose={() => setSourceMenuOpen(false)}
        />
      )}

      {collageImages.length > 0 && (
        <StoryCollageModal
          initialImages={collageImages}
          onDone={(result) => {
            setCollageImages([]);
            setEditorSource(result);
          }}
          onCancel={() => setCollageImages([])}
        />
      )}

      {cameraOpen && (
        <RealtimeCameraModal
          initialMode="photo"
          maxDurationSec={60}
          onCapture={handleStoryCameraCapture}
          onClose={() => setCameraOpen(false)}
        />
      )}
    </section>
  );
};

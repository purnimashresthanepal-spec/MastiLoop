import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AtSign,
  Check,
  ChevronLeft,
  Crop,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Flower2,
  Globe,
  Image as ImageIcon,
  Loader2,
  MessageSquareText,
  MoreHorizontal,
  Music,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Users,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import type { Person, PostVisibility } from '../../types';
import { auth } from '../../firebase';
import {
  compressImageFileToBlob,
  materializeVideoFileForMobile,
  readBlobBytesReliably,
  type ProcessedImageResult,
} from '../../services/storageMediaService';
import {
  ASPECT_RATIO_OPTIONS,
  DEFAULT_PHOTO_EDIT_STATE,
  FEATURED_BADGE_STICKERS,
  FULL_CROP_RECT,
  PHOTO_FILTERS,
  PHOTO_TEXT_FONTS,
  QUICK_LOOK_PRESETS,
  STICKER_CATEGORY_TABS,
  STICKER_EMOJI_CATEGORIES,
  STICKER_SIZE_MAX,
  STICKER_SIZE_MIN,
  TEXT_COLOR_SWATCHES,
  TEXT_GRADIENTS,
  TEXT_SIZE_MAX,
  TEXT_SIZE_MIN,
  buildCssFilterString,
  clampCropRect,
  clampPinchSize,
  clampTextPosition,
  computeAspectCropRect,
  formatStickerBadgeLabel,
  getBadgeVisualTokens,
  getMusicTrackById,
  getPointerDistance,
  getTextFontById,
  getTextGradientById,
  isCropModified,
  isDarkHexColor,
  isTapGesture,
  renderEditedPhotoToResult,
  type CropRect,
  type PhotoEditState,
  type PhotoMusicId,
  type StickerBadgePreset,
  type StickerCategoryId,
} from '../../utils/photoEditorLogic';
import {
  playAmbientMusic,
  setAmbientMusicVolume,
  stopAmbientMusic,
} from '../../utils/ambientMusicPlayer';
import {
  LYRICS_TRANSITIONS,
  cacheResolvedSongPreview,
  clampLyricsOverlay,
  fetchSongLyrics,
  formatSongBadgeLabel,
  playExternalSongPreview,
  setExternalSongVolume,
  stopExternalSongPreview,
  type ExternalSongTrack,
  type SongLyricsOverlay,
  type SongLyricsStyle,
  type SongLyricsTransition,
} from '../../utils/musicSearch';
import { ViralMusicPicker } from '../photo/ViralMusicPicker';
import { playPopSound, playTapSound } from '../../utils/soundEffects';
import {
  detectVideoCodecFromBytes,
  isLikelyBlackVideoFrame,
  SOCIAL_LIMITS,
} from '../../utils/socialFeedLogic';
import {
  extractMentionUsernames,
  toggleMentionInCaption,
} from '../../utils/notificationLogic';
import { formatFirebaseErrorMessage } from '../../utils/profileSyncLogic';

import { BeautyPanel } from './BeautyPanel';

type StoryTool =
  | 'music'
  | 'lyrics'
  | 'thumbnail'
  | 'caption'
  | 'tag'
  | 'stickers'
  | 'text'
  | 'beauty'
  | 'effects'
  | 'ai'
  | 'adjust'
  | 'rotate';

interface FbStoryEditorProps {
  mode?: 'story' | 'post';
  sourceImage?: ProcessedImageResult | null;
  videoSource?: { file: File; previewUrl: string } | null;
  initialCaption?: string;
  taggablePeople?: Person[];
  visibility: PostVisibility;
  shareButtonLabel?: string;
  hideVisibilityToggle?: boolean;
  onChangeVisibility: (next: PostVisibility) => void;
  onReplaceVideo?: (next: { file: File; previewUrl: string }) => void;
  onCancel: () => void;
  onShare: (result: {
    image?: ProcessedImageResult;
    videoFile?: File;
    thumbnailImage?: ProcessedImageResult | null;
    suggestedCaption?: string;
    musicId?: PhotoMusicId | null;
    musicLabel?: string | null;
    showMusicDetails?: boolean;
    lyrics?: SongLyricsOverlay | null;
    videoVolume?: number;
    musicVolume?: number;
  }) => Promise<void> | void;
}

const STORY_TOOLS: { id: StoryTool; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'music', label: 'Music', icon: Music },
  { id: 'lyrics', label: 'Lyrics', icon: MessageSquareText },
  { id: 'tag', label: 'Tag', icon: AtSign },
  { id: 'stickers', label: 'Stickers', icon: Smile },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'beauty', label: 'Beauty', icon: Flower2 },
  { id: 'effects', label: 'Effects', icon: Sparkles },
  { id: 'ai', label: 'AI Edit', icon: Wand2 },
  { id: 'adjust', label: 'Adjust', icon: SlidersHorizontal },
  { id: 'rotate', label: 'Crop', icon: Crop },
];

const POST_PHOTO_TOOLS: { id: StoryTool; label: string; icon: React.FC<{ className?: string }> }[] =
  [
    { id: 'music', label: 'Music', icon: Music },
    { id: 'lyrics', label: 'Lyrics', icon: MessageSquareText },
    { id: 'tag', label: 'Tag', icon: AtSign },
    { id: 'caption', label: 'Caption', icon: MessageSquareText },
    { id: 'stickers', label: 'Stickers', icon: Smile },
    { id: 'text', label: 'Text', icon: Type },
    { id: 'beauty', label: 'Beauty', icon: Flower2 },
    { id: 'effects', label: 'Effects', icon: Sparkles },
    { id: 'ai', label: 'AI Edit', icon: Wand2 },
    { id: 'adjust', label: 'Adjust', icon: SlidersHorizontal },
    { id: 'rotate', label: 'Crop', icon: Crop },
  ];

const POST_VIDEO_TOOLS: { id: StoryTool; label: string; icon: React.FC<{ className?: string }> }[] =
  [
    { id: 'music', label: 'Music', icon: Music },
    { id: 'lyrics', label: 'Lyrics', icon: MessageSquareText },
    { id: 'tag', label: 'Tag', icon: AtSign },
    { id: 'thumbnail', label: 'Thumbnail', icon: ImageIcon },
    { id: 'caption', label: 'Caption', icon: MessageSquareText },
  ];

export const FbStoryEditor: React.FC<FbStoryEditorProps> = ({
  mode = 'story',
  sourceImage = null,
  videoSource = null,
  initialCaption = '',
  taggablePeople = [],
  visibility,
  shareButtonLabel,
  hideVisibilityToggle = false,
  onChangeVisibility,
  onReplaceVideo,
  onCancel,
  onShare,
}) => {
  const isPostMode = mode === 'post';
  const isVideoMode = Boolean(videoSource);
  const replaceVideoInputRef = useRef<HTMLInputElement | null>(null);
  const [localVideoFile, setLocalVideoFile] = useState<File | null>(videoSource?.file ?? null);
  useEffect(() => {
    setLocalVideoFile(videoSource?.file ?? null);
  }, [videoSource?.file]);
  const availableTools = isVideoMode
    ? POST_VIDEO_TOOLS
    : isPostMode
      ? POST_PHOTO_TOOLS
      : STORY_TOOLS;

  const [edit, setEdit] = useState<PhotoEditState>(DEFAULT_PHOTO_EDIT_STATE);
  const [captionText, setCaptionText] = useState(initialCaption);
  const [tagSearch, setTagSearch] = useState('');
  const [videoMuted, setVideoMuted] = useState(false);
  const [videoVolume, setVideoVolume] = useState(100);
  const lastNonZeroVideoVolRef = useRef(100);
  const [musicVolume, setMusicVolume] = useState(85);
  const [videoReady, setVideoReady] = useState(false);
  const [videoPaused, setVideoPaused] = useState(false);
  const [videoDecodeError, setVideoDecodeError] = useState(false);
  const [videoRetryPending, setVideoRetryPending] = useState(false);
  const [activeVideoUrl, setActiveVideoUrl] = useState<string>(videoSource?.previewUrl || '');
  const [videoCodecInfo, setVideoCodecInfo] = useState<{
    codecLabel: string;
    isHevc: boolean;
  } | null>(null);
  const [videoErrorCode, setVideoErrorCode] = useState<number | null>(null);
  const [videoReadError, setVideoReadError] = useState<string | null>(null);
  const retriedVideoBlobUrlRef = useRef<string | null>(null);
  const videoRetryStageRef = useRef<0 | 1 | 2>(0);
  const cachedVideoBufferRef = useRef<{ buffer: ArrayBuffer; mime: string; isHevc: boolean } | null>(null);
  const [activeTool, setActiveTool] = useState<StoryTool | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  // Music & lyrics state
  const [playingMusicId, setPlayingMusicId] = useState<PhotoMusicId | null>(null);
  const [selectedExternalSong, setSelectedExternalSong] = useState<ExternalSongTrack | null>(null);
  const [playingExternalId, setPlayingExternalId] = useState<string | null>(null);
  const [showMusicDetails, setShowMusicDetails] = useState(true);
  const [lyricsLines, setLyricsLines] = useState<string[]>([]);
  const [lyricsMatchMeta, setLyricsMatchMeta] = useState<{
    trackName: string;
    artistName: string;
    hasSynced: boolean;
    hookIndex: number;
  } | null>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [lyricsNotFound, setLyricsNotFound] = useState(false);
  const [lyricsOverlay, setLyricsOverlay] = useState<SongLyricsOverlay | null>(null);
  const [lyricsActive, setLyricsActive] = useState(false);
  const [lyricsAnimKey, setLyricsAnimKey] = useState(0);
  const [musicDrawerTab, setMusicDrawerTab] = useState<'songs' | 'mix'>('songs');
  const [lyricsDrawerTab, setLyricsDrawerTab] = useState<'lines' | 'style' | 'motion'>('lines');

  // Keep live editor preview audio levels synced with sliders
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.volume = Math.max(0, Math.min(1, videoVolume / 100));
    el.muted = videoMuted || videoVolume === 0;
  }, [videoVolume, videoMuted, activeVideoUrl]);

  useEffect(() => {
    const vol = Math.max(0, Math.min(1, musicVolume / 100));
    setExternalSongVolume(vol);
    setAmbientMusicVolume(vol);
  }, [musicVolume]);

  // Sticker state
  const [stickerCategory, setStickerCategory] = useState<StickerCategoryId>('featured');
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);

  // AI state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiCaption, setAiCaption] = useState<string | null>(null);

  // Video thumbnail state
  const [thumbnailResult, setThumbnailResult] = useState<ProcessedImageResult | null>(null);
  const [thumbnailBusy, setThumbnailBusy] = useState(false);
  const [thumbnailError, setThumbnailError] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState(0);
  const [thumbScrubTime, setThumbScrubTime] = useState(0);
  const [editingThumbnail, setEditingThumbnail] = useState(false);
  const thumbFileInputRef = useRef<HTMLInputElement | null>(null);
  const captureReqIdRef = useRef(0);

  // Drag & multi-touch pinch refs
  const stageRef = useRef<HTMLDivElement | null>(null);
  const previewBoxRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stagePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  type CropHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';
  const cropDragRef = useRef<{
    handle: CropHandle;
    startX: number;
    startY: number;
    startRect: CropRect;
  } | null>(null);
  const [orientedSrc, setOrientedSrc] = useState<string>(sourceImage?.previewDataUrl || '');
  const [orientedSize, setOrientedSize] = useState<{ width: number; height: number }>({
    width: Math.max(1, sourceImage?.width || 1080),
    height: Math.max(1, sourceImage?.height || 1080),
  });
  const [stageBounds, setStageBounds] = useState<{ width: number; height: number }>({
    width: 340,
    height: 480,
  });
  const textGestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    moved: boolean;
    pinched: boolean;
  } | null>(null);
  const lyricsGestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    moved: boolean;
    pinched: boolean;
  } | null>(null);
  const mediaPanRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);
  const pinchRef = useRef<{
    target: 'text' | 'sticker' | 'lyrics' | 'media';
    stickerId: string | null;
    startDist: number;
    startSize: number;
  } | null>(null);
  const draggingStickerRef = useRef<{ id: string } | null>(null);
  const [isTextActive, setIsTextActive] = useState(false);
  const mediaZoom = edit.mediaZoom ?? 1;
  const mediaPanX = edit.mediaPanX ?? 0;
  const mediaPanY = edit.mediaPanY ?? 0;
  const didPinchMediaRef = useRef(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      stopAmbientMusic();
      stopExternalSongPreview();
    };
  }, []);

  // Measure live stage dimensions so photo fits fully without auto-cropping on mobile & desktop
  useEffect(() => {
    if (isVideoMode) return;
    const el = stageRef.current;
    if (!el) return;
    const isCrop = activeTool === 'rotate';
    const measure = () => {
      const padX = isCrop ? 28 : 0;
      const padY = isCrop ? 28 : 0;
      setStageBounds({
        width: Math.max(180, el.clientWidth - padX),
        height: Math.max(180, el.clientHeight - padY),
      });
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isVideoMode, activeTool, sourceImage?.previewDataUrl]);

  // Build upright rotated/flipped preview data URL for accurate 1:1 crop alignment
  useEffect(() => {
    if (!sourceImage?.previewDataUrl || isVideoMode) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const natW = img.naturalWidth || sourceImage.width || 1080;
      const natH = img.naturalHeight || sourceImage.height || 1080;
      const normalizedRot = ((edit.rotationDeg % 360) + 360) % 360;
      if (normalizedRot === 0 && !edit.flipX) {
        setOrientedSrc(sourceImage.previewDataUrl);
        setOrientedSize({ width: natW, height: natH });
        return;
      }
      const rot90 = normalizedRot === 90 || normalizedRot === 270;
      const outW = rot90 ? natH : natW;
      const outH = rot90 ? natW : natH;
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.translate(outW / 2, outH / 2);
      if (edit.flipX) ctx.scale(-1, 1);
      ctx.rotate((normalizedRot * Math.PI) / 180);
      ctx.drawImage(img, -natW / 2, -natH / 2, natW, natH);
      ctx.restore();
      setOrientedSrc(canvas.toDataURL('image/jpeg', 0.9));
      setOrientedSize({ width: outW, height: outH });
    };
    img.src = sourceImage.previewDataUrl;
    return () => {
      cancelled = true;
    };
  }, [sourceImage?.previewDataUrl, sourceImage?.width, sourceImage?.height, edit.rotationDeg, edit.flipX, isVideoMode]);

  useEffect(() => {
    return () => {
      if (retriedVideoBlobUrlRef.current) {
        URL.revokeObjectURL(retriedVideoBlobUrlRef.current);
        retriedVideoBlobUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (retriedVideoBlobUrlRef.current) {
      URL.revokeObjectURL(retriedVideoBlobUrlRef.current);
      retriedVideoBlobUrlRef.current = null;
    }
    videoRetryStageRef.current = 0;
    cachedVideoBufferRef.current = null;
    setVideoRetryPending(false);
    setVideoReady(false);
    setVideoPaused(false);
    setVideoDecodeError(false);
    setVideoCodecInfo(null);
    setVideoErrorCode(null);
    setVideoReadError(null);
    setThumbnailResult(null);
    setThumbnailError(null);
    setActiveVideoUrl(videoSource?.previewUrl || '');
  }, [videoSource?.previewUrl]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !activeVideoUrl) return;
    el.muted = videoMuted;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (!el.muted) {
          el.muted = true;
          setVideoMuted(true);
          el.play().catch(() => setVideoPaused(true));
        } else {
          setVideoPaused(true);
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVideoUrl]);

  useEffect(() => {
    const el = videoRef.current;
    if (el) el.muted = videoMuted;
  }, [videoMuted]);

  // Auto-fetch real synced song lyrics whenever an external song is selected
  useEffect(() => {
    if (!selectedExternalSong) {
      setLyricsLines([]);
      setLyricsMatchMeta(null);
      setLyricsNotFound(false);
      setLyricsLoading(false);
      setLyricsOverlay(null);
      return;
    }
    const controller = new AbortController();
    setLyricsLoading(true);
    setLyricsNotFound(false);
    setLyricsLines([]);
    setLyricsMatchMeta(null);
    // Reset old song's lyrics immediately so mismatched words never linger when changing songs
    setLyricsOverlay(null);
    fetchSongLyrics({
      title: selectedExternalSong.title,
      artist: selectedExternalSong.artist,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        setLyricsLoading(false);
        if (res.found && res.lines.length > 0) {
          const hookIdx =
            typeof res.hookIndex === 'number' && res.hookIndex >= 0 && res.hookIndex < res.lines.length
              ? res.hookIndex
              : 0;
          setLyricsLines(res.lines);
          setLyricsMatchMeta({
            trackName: res.trackName || selectedExternalSong.title,
            artistName: res.artistName || selectedExternalSong.artist,
            hasSynced: Boolean(res.hasSynced),
            hookIndex: hookIdx,
          });
          // Start on the recognizable chorus/hook instead of the song's quiet intro
          const snippet = res.lines.slice(hookIdx, hookIdx + 2).join('\n').slice(0, 95);
          setLyricsOverlay({
            text: snippet,
            x: 0.5,
            y: isVideoMode ? 0.68 : 0.72,
            size: 18,
            style: 'glass',
          });
        } else {
          setLyricsNotFound(true);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setLyricsLoading(false);
          setLyricsNotFound(true);
        }
      });

    return () => {
      controller.abort();
    };
  }, [selectedExternalSong, isVideoMode]);

  const readFileBytesSafely = async (file: File): Promise<ArrayBuffer> =>
    readBlobBytesReliably(file);

  const handleReplaceVideoFromFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    setVideoRetryPending(true);
    setVideoReadError(null);
    setVideoDecodeError(false);
    setVideoReady(false);
    try {
      const snapped = await materializeVideoFileForMobile(file);
      if (snapped.readError) {
        URL.revokeObjectURL(snapped.previewUrl);
        setVideoReadError(snapped.readError);
        setVideoDecodeError(true);
        setVideoReady(true);
        return;
      }
      if (retriedVideoBlobUrlRef.current) {
        URL.revokeObjectURL(retriedVideoBlobUrlRef.current);
        retriedVideoBlobUrlRef.current = null;
      }
      if (!onReplaceVideo) {
        retriedVideoBlobUrlRef.current = snapped.previewUrl;
      }
      videoRetryStageRef.current = 0;
      cachedVideoBufferRef.current = null;
      setLocalVideoFile(snapped.file);
      setActiveVideoUrl(snapped.previewUrl);
      setVideoReadError(null);
      setVideoDecodeError(false);
      onReplaceVideo?.({ file: snapped.file, previewUrl: snapped.previewUrl });
    } finally {
      setVideoRetryPending(false);
    }
  };

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result);
        else reject(new Error('Data URL conversion failed.'));
      };
      reader.onerror = () => reject(reader.error || new Error('Data URL read failed.'));
      reader.readAsDataURL(blob);
    });

  const handleVideoLoadError = async (errCode: number | null) => {
    setVideoErrorCode(errCode);
    const file = localVideoFile || videoSource?.file;
    if (!file) {
      setVideoRetryPending(false);
      setVideoDecodeError(true);
      setVideoReady(true);
      return;
    }

    // Stage 0 -> Stage 1: read bytes (with FileReader fallback), sniff codec, retry fresh typed Blob URL
    if (videoRetryStageRef.current === 0) {
      videoRetryStageRef.current = 1;
      setVideoRetryPending(true);
      try {
        const buffer = await readFileBytesSafely(file);
        const detected = detectVideoCodecFromBytes(
          new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 262_144)),
        );
        const mime = detected.containerMime || 'video/mp4';
        cachedVideoBufferRef.current = { buffer, mime, isHevc: detected.isHevc };
        setVideoCodecInfo({ codecLabel: detected.codecLabel, isHevc: detected.isHevc });

        if (detected.isHevc) {
          const probe = document.createElement('video');
          const canPlayHevc =
            probe.canPlayType('video/mp4; codecs="hvc1"') ||
            probe.canPlayType('video/mp4; codecs="hev1"');
          if (!canPlayHevc) {
            setVideoRetryPending(false);
            setVideoDecodeError(true);
            setVideoReady(true);
            return;
          }
        }

        const normalizedBlob = new Blob([buffer], { type: mime });
        const retryUrl = URL.createObjectURL(normalizedBlob);
        if (retriedVideoBlobUrlRef.current) {
          URL.revokeObjectURL(retriedVideoBlobUrlRef.current);
        }
        retriedVideoBlobUrlRef.current = retryUrl;
        setVideoReady(false);
        setVideoDecodeError(false);
        setActiveVideoUrl(retryUrl);
        setVideoRetryPending(false);
        return;
      } catch (err) {
        const errName =
          err && typeof err === 'object' && 'name' in err && typeof err.name === 'string'
            ? err.name
            : 'ReadError';
        setVideoReadError(errName);
        setVideoRetryPending(false);
        setVideoDecodeError(true);
        setVideoReady(true);
        return;
      }
    }

    // Stage 1 -> Stage 2: if blob: URL still fails in a nested Android iframe, retry once via data: URL (<= 12 MB)
    const cached = cachedVideoBufferRef.current;
    if (
      videoRetryStageRef.current === 1 &&
      cached &&
      !cached.isHevc &&
      cached.buffer.byteLength > 0 &&
      cached.buffer.byteLength <= 12 * 1024 * 1024
    ) {
      videoRetryStageRef.current = 2;
      setVideoRetryPending(true);
      try {
        const dataUrl = await blobToDataUrl(new Blob([cached.buffer], { type: cached.mime }));
        setVideoReady(false);
        setVideoDecodeError(false);
        setActiveVideoUrl(dataUrl);
        setVideoRetryPending(false);
        return;
      } catch {
        // Fall through to decode error card
      }
    }

    setVideoRetryPending(false);
    setVideoDecodeError(true);
    setVideoReady(true);
  };

  const toggleEditorVideoPlayback = () => {
    const el = videoRef.current;
    if (!el || videoDecodeError) return;
    if (el.paused) {
      el.play()
        .then(() => setVideoPaused(false))
        .catch(() => setVideoPaused(true));
    } else {
      el.pause();
      setVideoPaused(true);
    }
  };

  const waitForDecodedVideoFrame = (videoEl: HTMLVideoElement): Promise<void> =>
    new Promise((resolve) => {
      const done = () => resolve();
      const withRvfc = videoEl as HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: () => void) => number;
      };
      if (typeof withRvfc.requestVideoFrameCallback === 'function') {
        const fallback = window.setTimeout(done, 250);
        withRvfc.requestVideoFrameCallback(() => {
          window.clearTimeout(fallback);
          done();
        });
        return;
      }
      window.requestAnimationFrame(() => window.setTimeout(done, 60));
    });

  const seekCaptureVideo = (videoEl: HTMLVideoElement, targetTime: number): Promise<void> =>
    new Promise((resolve, reject) => {
      const ensureReady = () => {
        if (Math.abs(videoEl.currentTime - targetTime) <= 0.04 && videoEl.readyState >= 2) {
          resolve();
          return;
        }
        const timeout = window.setTimeout(() => {
          videoEl.onseeked = null;
          videoEl.onerror = null;
          resolve();
        }, 1800);
        videoEl.onseeked = () => {
          window.clearTimeout(timeout);
          videoEl.onseeked = null;
          videoEl.onerror = null;
          resolve();
        };
        videoEl.onerror = () => {
          window.clearTimeout(timeout);
          videoEl.onseeked = null;
          videoEl.onerror = null;
          reject(new Error('Could not read video frame.'));
        };
        try {
          videoEl.currentTime = targetTime;
        } catch (err) {
          window.clearTimeout(timeout);
          videoEl.onseeked = null;
          videoEl.onerror = null;
          reject(err);
        }
      };

      if (videoEl.readyState >= 2) {
        ensureReady();
        return;
      }
      const readyTimeout = window.setTimeout(ensureReady, 1500);
      videoEl.addEventListener(
        'loadeddata',
        () => {
          window.clearTimeout(readyTimeout);
          ensureReady();
        },
        { once: true },
      );
    });

  const captureCurrentVideoFrameAsBlob = async (
    videoEl: HTMLVideoElement,
  ): Promise<{ result: ProcessedImageResult | null; isBlack: boolean }> => {
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    if (!vw || !vh) return { result: null, isBlack: true };
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(vw, vh));
    const width = Math.max(1, Math.round(vw * scale));
    const height = Math.max(1, Math.round(vh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { result: null, isBlack: true };
    ctx.drawImage(videoEl, 0, 0, width, height);
    const imgData = ctx.getImageData(0, 0, width, height);
    const isBlack = isLikelyBlackVideoFrame(imgData.data);
    if (isBlack) return { result: null, isBlack: true };
    const previewDataUrl = canvas.toDataURL('image/jpeg', 0.84);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.84),
    );
    if (!blob) return { result: null, isBlack: false };
    return {
      result: { blob, previewDataUrl, width, height },
      isBlack: false,
    };
  };

  const captureFrameAtTime = async (
    targetTime: number,
    options?: { retryNonBlack?: boolean; skipSeek?: boolean },
  ): Promise<ProcessedImageResult | null> => {
    const captureVideo = videoRef.current;
    if (!captureVideo || !videoSource || videoDecodeError) return null;
    const reqId = ++captureReqIdRef.current;
    setThumbnailBusy(true);
    setThumbnailError(null);
    const wasPlaying = !captureVideo.paused;
    try {
      if (options?.skipSeek && captureVideo.readyState >= 2) {
        const direct = await captureCurrentVideoFrameAsBlob(captureVideo);
        if (reqId !== captureReqIdRef.current) return null;
        if (direct.result && !direct.isBlack) {
          setThumbScrubTime(captureVideo.currentTime || 0);
          setThumbnailResult(direct.result);
          return direct.result;
        }
      }

      const duration = Number.isFinite(captureVideo.duration) ? captureVideo.duration : 0;
      const candidates = options?.retryNonBlack
        ? Array.from(
            new Set(
              [
                targetTime,
                duration > 0.8 ? Math.min(duration - 0.1, 0.8) : 0,
                duration > 1.8 ? Math.min(duration - 0.1, 1.8) : 0,
                duration > 0.4 ? duration * 0.25 : 0,
              ].map((t) => Math.max(0, Math.min(Math.max(0, duration - 0.05), t))),
            ),
          )
        : [Math.max(0, Math.min(Math.max(0, duration - 0.05), targetTime))];

      if (wasPlaying) captureVideo.pause();

      for (const safeTime of candidates) {
        await seekCaptureVideo(captureVideo, safeTime);
        if (reqId !== captureReqIdRef.current) return null;
        await waitForDecodedVideoFrame(captureVideo);
        if (reqId !== captureReqIdRef.current) return null;

        const captured = await captureCurrentVideoFrameAsBlob(captureVideo);
        if (reqId !== captureReqIdRef.current) return null;
        if (captured.isBlack && options?.retryNonBlack && safeTime !== candidates[candidates.length - 1]) {
          continue;
        }
        if (captured.isBlack || !captured.result) {
          return null;
        }
        setThumbScrubTime(safeTime);
        setThumbnailResult(captured.result);
        return captured.result;
      }
      return null;
    } catch {
      if (reqId === captureReqIdRef.current) {
        setThumbnailError('Could not capture this frame. You can upload a cover photo instead.');
      }
      return null;
    } finally {
      if (wasPlaying && captureVideo.paused && activeTool !== 'thumbnail') {
        captureVideo.play().catch(() => {});
      }
      if (reqId === captureReqIdRef.current) {
        setThumbnailBusy(false);
      }
    }
  };

  const handleUploadCustomThumbnail = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setThumbnailError('Please select an image file for the thumbnail.');
      return;
    }
    setThumbnailBusy(true);
    setThumbnailError(null);
    try {
      const compressed = await compressImageFileToBlob(file, 960);
      setThumbnailResult(compressed);
      playPopSound();
    } catch (error) {
      setThumbnailError(
        error instanceof Error ? error.message : 'Unable to load the selected cover photo.',
      );
    } finally {
      setThumbnailBusy(false);
    }
  };

  const stopAllMusic = () => {
    stopAmbientMusic();
    stopExternalSongPreview();
    setPlayingMusicId(null);
    setPlayingExternalId(null);
  };

  const handleToggleBuiltIn = (musicId: PhotoMusicId) => {
    if (playingMusicId === musicId) {
      stopAllMusic();
      return;
    }
    stopExternalSongPreview();
    setPlayingExternalId(null);
    setSelectedExternalSong(null);
    const ok = playAmbientMusic(musicId, Math.max(0, Math.min(1, musicVolume / 100)));
    setPlayingMusicId(ok ? musicId : null);
    setEdit((prev) => ({ ...prev, musicId, musicLabel: null }));
  };

  const handleToggleExternal = (track: ExternalSongTrack) => {
    if (playingExternalId === track.id) {
      stopAllMusic();
      return;
    }
    stopAmbientMusic();
    setPlayingMusicId(null);
    const label = formatSongBadgeLabel(track.title, track.artist);
    cacheResolvedSongPreview(label, track);
    setSelectedExternalSong(track);
    setEdit((prev) => ({ ...prev, musicId: null, musicLabel: label }));
    const started = playExternalSongPreview(track.previewUrl, {
      loop: true,
      volume: Math.max(0, Math.min(1, musicVolume / 100)),
      onEnded: () => setPlayingExternalId(null),
      onError: () => setPlayingExternalId(null),
    });
    setPlayingExternalId(started ? track.id : null);
  };

  const handleAddEmojiSticker = (emoji: string) => {
    const id = `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setEdit((prev) => ({
      ...prev,
      stickers: [
        ...prev.stickers,
        { id, kind: 'emoji', emoji, x: 0.5, y: 0.45, size: 62, rotation: 0 },
      ],
    }));
    setSelectedStickerId(id);
    playPopSound();
  };

  const handleAddBadgeSticker = (badge: StickerBadgePreset) => {
    const id = `bdg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setEdit((prev) => ({
      ...prev,
      stickers: [
        ...prev.stickers,
        {
          id,
          kind: 'badge',
          emoji: badge.emoji || '✨',
          label: formatStickerBadgeLabel(badge),
          badgeStyle: badge.style,
          x: 0.5,
          y: 0.42,
          size: 24,
          rotation: badge.defaultRotation ?? 0,
        },
      ],
    }));
    setSelectedStickerId(id);
    playPopSound();
  };

  const handleRunAi = async () => {
    if (!sourceImage) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      if (!idToken) {
        setAiError('Please sign in with a verified account to use AI enhance.');
        return;
      }
      const response = await fetch('/api/photo-ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          imageDataUrl: sourceImage.previewDataUrl,
          prompt: aiPrompt.trim() || undefined,
        }),
      });
      const payload = (await response.json()) as Record<string, unknown>;
      if (!response.ok) {
        setAiError(typeof payload.error === 'string' ? payload.error : 'AI enhance failed.');
        return;
      }
      if (typeof payload.suggestedCaption === 'string') setAiCaption(payload.suggestedCaption);
      setEdit((prev) => ({
        ...prev,
        filterId:
          typeof payload.filterId === 'string'
            ? (payload.filterId as PhotoEditState['filterId'])
            : prev.filterId,
        brightness: typeof payload.brightness === 'number' ? payload.brightness : prev.brightness,
        contrast: typeof payload.contrast === 'number' ? payload.contrast : prev.contrast,
        saturation: typeof payload.saturation === 'number' ? payload.saturation : prev.saturation,
        warmth: typeof payload.warmth === 'number' ? payload.warmth : prev.warmth,
        vignette: typeof payload.vignette === 'number' ? payload.vignette : prev.vignette,
      }));
      playPopSound();
    } catch {
      setAiError('Could not reach AI editor right now.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleCropPointerDown = (e: React.PointerEvent<HTMLElement>, handle: CropHandle) => {
    if (activeTool !== 'rotate' || isVideoMode) return;
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events
    }
    cropDragRef.current = {
      handle,
      startX: e.clientX,
      startY: e.clientY,
      startRect: { ...edit.cropRect },
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = cropDragRef.current;
    const box = previewBoxRef.current;
    if (!drag || !box) return;
    e.stopPropagation();
    const rect = box.getBoundingClientRect();
    const dx = (e.clientX - drag.startX) / Math.max(1, rect.width);
    const dy = (e.clientY - drag.startY) / Math.max(1, rect.height);
    const sr = drag.startRect;
    const minS = 0.16;

    let next: CropRect = { ...sr };
    if (drag.handle === 'move') {
      next = {
        x: Math.max(0, Math.min(1 - sr.w, sr.x + dx)),
        y: Math.max(0, Math.min(1 - sr.h, sr.y + dy)),
        w: sr.w,
        h: sr.h,
      };
    } else {
      let left = sr.x;
      let top = sr.y;
      let right = sr.x + sr.w;
      let bottom = sr.y + sr.h;

      if (drag.handle.includes('w')) left = Math.max(0, Math.min(right - minS, sr.x + dx));
      if (drag.handle.includes('e')) right = Math.min(1, Math.max(left + minS, sr.x + sr.w + dx));
      if (drag.handle.includes('n')) top = Math.max(0, Math.min(bottom - minS, sr.y + dy));
      if (drag.handle.includes('s')) bottom = Math.min(1, Math.max(top + minS, sr.y + sr.h + dy));

      next = { x: left, y: top, w: right - left, h: bottom - top };
    }

    setEdit((prev) => ({
      ...prev,
      aspectRatio: drag.handle === 'move' ? prev.aspectRatio : 'free',
      cropRect: clampCropRect(next, minS),
    }));
  };

  const handleCropPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (!cropDragRef.current) return;
    e.stopPropagation();
    cropDragRef.current = null;
  };

  const handlePointerToNormalized = (clientX: number, clientY: number) => {
    const targetEl = !isVideoMode && previewBoxRef.current ? previewBoxRef.current : stageRef.current;
    const rect = targetEl?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return clampTextPosition((clientX - rect.left) / rect.width, (clientY - rect.top) / rect.height);
  };

  const handlePointerToRawNormalized = (clientX: number, clientY: number) => {
    const targetEl = !isVideoMode && previewBoxRef.current ? previewBoxRef.current : stageRef.current;
    const rect = targetEl?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
    };
  };

  const startPinchIfPossible = () => {
    const pts = Array.from(stagePointersRef.current.values());
    if (pts.length < 2) return;
    const dist = getPointerDistance(pts[0], pts[1]);
    if (dist <= 0) return;

    draggingStickerRef.current = null;
    mediaPanRef.current = null;
    if (textGestureRef.current) textGestureRef.current.pinched = true;
    if (lyricsGestureRef.current) lyricsGestureRef.current.pinched = true;

    if (!isVideoMode && selectedStickerId) {
      const stk = edit.stickers.find((item) => item.id === selectedStickerId);
      if (stk) {
        pinchRef.current = {
          target: 'sticker',
          stickerId: stk.id,
          startDist: dist,
          startSize: stk.size,
        };
        return;
      }
    }

    if (lyricsActive && lyricsOverlay?.text.trim()) {
      pinchRef.current = {
        target: 'lyrics',
        stickerId: null,
        startDist: dist,
        startSize: lyricsOverlay.size,
      };
      return;
    }

    if (!isVideoMode && isTextActive && edit.overlayText.trim()) {
      pinchRef.current = {
        target: 'text',
        stickerId: null,
        startDist: dist,
        startSize: edit.textSize,
      };
      return;
    }

    // Default 2-finger pinch zooms the photo or video itself IN / OUT!
    didPinchMediaRef.current = true;
    pinchRef.current = {
      target: 'media',
      stickerId: null,
      startDist: dist,
      startSize: edit.mediaZoom ?? 1,
    };
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    stagePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (stagePointersRef.current.size >= 2) {
      startPinchIfPossible();
    } else if (
      stagePointersRef.current.size === 1 &&
      (edit.mediaZoom ?? 1) > 1.02 &&
      !textGestureRef.current &&
      !lyricsGestureRef.current &&
      !draggingStickerRef.current
    ) {
      mediaPanRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startPanX: edit.mediaPanX ?? 0,
        startPanY: edit.mediaPanY ?? 0,
      };
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stagePointersRef.current.has(e.pointerId)) {
      stagePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (stagePointersRef.current.size >= 2 && pinchRef.current) {
      const pts = Array.from(stagePointersRef.current.values());
      const dist = getPointerDistance(pts[0], pts[1]);
      const activePinch = pinchRef.current;
      if (activePinch.target === 'media') {
        const ratio = activePinch.startDist > 0 ? dist / activePinch.startDist : 1;
        const nextZoom = Math.max(0.6, Math.min(4, Number((activePinch.startSize * ratio).toFixed(2))));
        setEdit((prev) => ({
          ...prev,
          mediaZoom: nextZoom,
          ...(nextZoom <= 1.02 ? { mediaPanX: 0, mediaPanY: 0 } : {}),
        }));
      } else if (activePinch.target === 'sticker' && activePinch.stickerId) {
        const nextSize = clampPinchSize(
          activePinch.startSize,
          activePinch.startDist,
          dist,
          STICKER_SIZE_MIN,
          STICKER_SIZE_MAX,
        );
        setEdit((prev) => ({
          ...prev,
          stickers: prev.stickers.map((item) =>
            item.id === activePinch.stickerId ? { ...item, size: nextSize } : item,
          ),
        }));
      } else if (activePinch.target === 'lyrics') {
        const nextSize = clampPinchSize(
          activePinch.startSize,
          activePinch.startDist,
          dist,
          12,
          40,
        );
        setLyricsOverlay((prev) => (prev ? { ...prev, size: nextSize } : prev));
      } else {
        const nextSize = clampPinchSize(
          activePinch.startSize,
          activePinch.startDist,
          dist,
          TEXT_SIZE_MIN,
          TEXT_SIZE_MAX,
        );
        setEdit((prev) => ({ ...prev, textSize: nextSize }));
      }
      return;
    }

    // 1-finger pan when zoomed into photo or video
    const pan = mediaPanRef.current;
    if (stagePointersRef.current.size === 1 && pan && pan.pointerId === e.pointerId) {
      const rect = stageRef.current?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        const dxNorm = (e.clientX - pan.startX) / rect.width;
        const dyNorm = (e.clientY - pan.startY) / rect.height;
        const maxPan = Math.min(0.65, Math.max(0.1, ((edit.mediaZoom ?? 1) - 1) * 0.5));
        const nextPanX = Math.max(-maxPan, Math.min(maxPan, pan.startPanX + dxNorm));
        const nextPanY = Math.max(-maxPan, Math.min(maxPan, pan.startPanY + dyNorm));
        setEdit((prev) => ({ ...prev, mediaPanX: nextPanX, mediaPanY: nextPanY }));
      }
      return;
    }

    const lyrGesture = lyricsGestureRef.current;
    if (
      stagePointersRef.current.size === 1 &&
      lyrGesture &&
      lyrGesture.pointerId === e.pointerId &&
      !lyrGesture.pinched
    ) {
      const dx = e.clientX - lyrGesture.startX;
      const dy = e.clientY - lyrGesture.startY;
      if (!lyrGesture.moved && !isTapGesture(dx, dy, 8)) {
        lyrGesture.moved = true;
        setLyricsActive(true);
      }
      if (lyrGesture.moved) {
        const raw = handlePointerToRawNormalized(e.clientX, e.clientY);
        if (!raw) return;
        const clamped = clampTextPosition(raw.x + lyrGesture.offsetX, raw.y + lyrGesture.offsetY);
        setLyricsOverlay((prev) => (prev ? { ...prev, x: clamped.x, y: clamped.y } : prev));
      }
      return;
    }

    const textGesture = textGestureRef.current;
    if (
      stagePointersRef.current.size === 1 &&
      textGesture &&
      textGesture.pointerId === e.pointerId &&
      !textGesture.pinched
    ) {
      const dx = e.clientX - textGesture.startX;
      const dy = e.clientY - textGesture.startY;
      if (!textGesture.moved && !isTapGesture(dx, dy, 8)) {
        textGesture.moved = true;
        setIsTextActive(true);
      }
      if (textGesture.moved) {
        const raw = handlePointerToRawNormalized(e.clientX, e.clientY);
        if (!raw) return;
        const clamped = clampTextPosition(raw.x + textGesture.offsetX, raw.y + textGesture.offsetY);
        setEdit((prev) => ({ ...prev, textX: clamped.x, textY: clamped.y }));
      }
    }
  };

  const handleStagePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const hadPointer = stagePointersRef.current.delete(e.pointerId);
    if (stagePointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    if (mediaPanRef.current?.pointerId === e.pointerId) {
      mediaPanRef.current = null;
    }

    if (draggingStickerRef.current && stagePointersRef.current.size === 0) {
      draggingStickerRef.current = null;
    }

    const lyrGesture = lyricsGestureRef.current;
    if (hadPointer && lyrGesture && lyrGesture.pointerId === e.pointerId) {
      if (!lyrGesture.moved && !lyrGesture.pinched && e.type === 'pointerup') {
        setActiveTool('lyrics');
        playTapSound();
      }
      lyricsGestureRef.current = null;
    }

    const textGesture = textGestureRef.current;
    if (hadPointer && textGesture && textGesture.pointerId === e.pointerId) {
      if (!textGesture.moved && !textGesture.pinched && e.type === 'pointerup') {
        setActiveTool('text');
        playTapSound();
      }
      textGestureRef.current = null;
    }

    if (stagePointersRef.current.size === 0) {
      setIsTextActive(false);
    }
  };

  const handleShareClick = async () => {
    if (sharing) return;
    if (!videoSource && !sourceImage) return;
    setSharing(true);
    setShareError(null);
    stopAllMusic();
    const resolvedMusicLabel = selectedExternalSong
      ? formatSongBadgeLabel(selectedExternalSong.title, selectedExternalSong.artist)
      : null;
    const resolvedCaption = isPostMode
      ? captionText.trim() || aiCaption || edit.overlayText || undefined
      : captionText.trim() || aiCaption || edit.overlayText || undefined;
    const finalLyrics =
      lyricsOverlay && lyricsOverlay.text.trim() ? clampLyricsOverlay(lyricsOverlay) : null;

    try {
      if (videoSource) {
        const uploadFile = localVideoFile || videoSource.file;
        if (videoReadError) {
          setShareError('Please tap "Choose from Files" to pick a readable local copy of this video first.');
          setSharing(false);
          return;
        }
        let finalThumb = thumbnailResult;
        if (!finalThumb && !videoDecodeError) {
          finalThumb = await captureFrameAtTime(thumbScrubTime || 0.25, { retryNonBlack: true });
        }
        await onShare({
          videoFile: uploadFile,
          thumbnailImage: finalThumb,
          suggestedCaption: resolvedCaption,
          musicId: resolvedMusicLabel ? null : edit.musicId,
          musicLabel: resolvedMusicLabel,
          showMusicDetails,
          lyrics: finalLyrics,
          videoVolume: videoMuted ? 0 : videoVolume,
          musicVolume,
        });
        return;
      }

      if (!sourceImage) return;
      let rendered = sourceImage;
      try {
        rendered = await renderEditedPhotoToResult({
          sourceDataUrl: sourceImage.previewDataUrl,
          editState: {
            ...edit,
            musicLabel: resolvedMusicLabel,
            showMusicDetails,
            lyrics: finalLyrics,
          },
          maxDimension: 1280,
        });
      } catch {
        rendered = sourceImage;
      }

      await onShare({
        image: rendered,
        suggestedCaption: resolvedCaption,
        musicId: resolvedMusicLabel ? null : edit.musicId,
        musicLabel: resolvedMusicLabel,
        showMusicDetails,
        lyrics: finalLyrics,
        musicVolume,
      });
    } catch (error) {
      setShareError(
        formatFirebaseErrorMessage(error, 'Unable to share right now. Please try again.'),
      );
    } finally {
      setSharing(false);
    }
  };

  if (!videoSource && !sourceImage) return null;

  const attachedTrack = getMusicTrackById(edit.musicId);
  const activeFilterPreset = isVideoMode ? null : PHOTO_FILTERS.find((f) => f.id === edit.filterId) ?? null;
  const cssFilter = isVideoMode ? undefined : buildCssFilterString(edit);
  const activeTextFont = getTextFontById(edit.textFont);
  const activeTextGradient = getTextGradientById(edit.textGradient);
  const isPlayingCurrent = selectedExternalSong
    ? playingExternalId === selectedExternalSong.id
    : Boolean(attachedTrack && playingMusicId === attachedTrack.id);

  const isCropMode = activeTool === 'rotate' && !isVideoMode;
  const activeCrop = clampCropRect(edit.cropRect);
  const hasCustomCrop = isCropModified(activeCrop);
  const photoAspect = isCropMode
    ? orientedSize.width / Math.max(1, orientedSize.height)
    : (activeCrop.w * orientedSize.width) / Math.max(1, activeCrop.h * orientedSize.height);
  let fittedPhotoW = stageBounds.width;
  let fittedPhotoH = fittedPhotoW / Math.max(0.15, photoAspect);
  if (fittedPhotoH > stageBounds.height) {
    fittedPhotoH = stageBounds.height;
    fittedPhotoW = fittedPhotoH * photoAspect;
  }
  const photoBoxStyle = {
    width: `${Math.max(1, Math.round(fittedPhotoW))}px`,
    height: `${Math.max(1, Math.round(fittedPhotoH))}px`,
  };

  const node = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isPostMode ? 'Create post' : 'Create story'}
      data-testid={isPostMode ? 'fb-post-editor' : 'fb-story-editor'}
      className="fixed inset-0 z-[9999] flex h-dvh w-screen flex-col overflow-hidden bg-black text-white"
    >
      {/* Full-bleed Photo/Video Canvas with rounded bottom corners like Facebook Story */}
      <div
        ref={stageRef}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerEnd}
        onPointerCancel={handleStagePointerEnd}
        onClick={() => {
          setMenuOpen(false);
          setSelectedStickerId(null);
          setLyricsActive(false);
          if (didPinchMediaRef.current) {
            didPinchMediaRef.current = false;
            return;
          }
          if (isVideoMode && !activeTool) {
            toggleEditorVideoPlayback();
          }
        }}
        className={`relative flex min-h-0 flex-1 items-center justify-center touch-none overflow-hidden bg-black ${
          isCropMode ? 'p-3.5' : 'rounded-b-[26px]'
        }`}
      >
        {videoSource ? (
          <>
            <video
              ref={videoRef}
              key={activeVideoUrl || 'empty-video'}
              src={activeVideoUrl || undefined}
              poster={thumbnailResult?.previewDataUrl || undefined}
              playsInline
              autoPlay
              loop
              preload="auto"
              muted={videoMuted || videoVolume === 0}
              onLoadedData={(e) => {
                e.currentTarget.volume = Math.max(0, Math.min(1, videoVolume / 100));
                setVideoReady(true);
                setVideoRetryPending(false);
                setVideoDecodeError(false);
                const dur = Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0;
                if (dur > 0) setVideoDuration(dur);
                if (!thumbnailResult) {
                  void captureFrameAtTime(dur > 0.6 ? 0.3 : 0, {
                    skipSeek: true,
                    retryNonBlack: true,
                  });
                }
              }}
              onCanPlay={() => setVideoReady(true)}
              onPlay={() => setVideoPaused(false)}
              onPause={() => setVideoPaused(true)}
              onError={(e) => {
                const code = e.currentTarget.error?.code ?? null;
                void handleVideoLoadError(code);
              }}
              style={{
                transform: `translate(${mediaPanX * 100}%, ${mediaPanY * 100}%) scale(${mediaZoom})`,
                transformOrigin: 'center center',
              }}
              className="h-full w-full object-contain object-center select-none bg-black"
            />
            {(!videoReady || videoRetryPending) && !videoDecodeError && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/40 text-white/85"
              >
                <Loader2 className="h-8 w-8 animate-spin text-white" />
                <span className="text-xs font-medium">Loading video preview…</span>
              </div>
            )}
            {videoReady && !videoRetryPending && videoPaused && !videoDecodeError && !activeTool && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs shadow-lg">
                  <Play className="h-7 w-7 fill-white translate-x-0.5" />
                </span>
              </div>
            )}
            {videoDecodeError && (
              <div className="absolute inset-0 z-10 flex items-center justify-center px-6 text-center">
                <div className="max-w-xs space-y-2.5 rounded-2xl border border-white/15 bg-black/80 p-4 backdrop-blur-md">
                  <p className="text-sm font-semibold text-white">
                    {videoReadError ? 'Could not read video file' : 'Preview unavailable on this browser'}
                  </p>
                  <p className="text-xs font-medium text-[#C6B8FF]">
                    {videoCodecInfo?.codecLabel || (localVideoFile || videoSource.file).type || 'Video'} ·{' '}
                    {((localVideoFile || videoSource.file).size / (1024 * 1024)).toFixed(1)} MB
                    {videoReadError
                      ? ` (${videoReadError})`
                      : videoErrorCode
                        ? ` (code ${videoErrorCode})`
                        : ''}
                  </p>
                  <p className="text-xs leading-relaxed text-white/75">
                    {videoReadError
                      ? 'Your gallery did not share this file cleanly (it may be cloud-only). Save it to phone storage or pick it from Files below.'
                      : videoCodecInfo?.isHevc
                        ? 'This video is saved in HEVC (H.265), which Chrome cannot preview locally. Tap Share to upload — it will convert automatically to MP4.'
                        : 'This video format cannot be previewed directly here, but you can still tap Share — it will be converted automatically after upload.'}
                  </p>
                  {videoReadError && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          replaceVideoInputRef.current?.click();
                        }}
                        className="inline-flex min-h-[38px] items-center justify-center rounded-full bg-[#6C4CF1] px-4 text-xs font-semibold text-white shadow-md hover:bg-[#5738DB] cursor-pointer"
                      >
                        Choose from Files
                      </button>
                      <input
                        ref={replaceVideoInputRef}
                        type="file"
                        accept="video/*,application/octet-stream"
                        onClick={(e) => {
                          e.currentTarget.value = '';
                        }}
                        onChange={(e) => void handleReplaceVideoFromFiles(e)}
                        className="hidden"
                      />
                    </div>
                  )}
                  {videoCodecInfo?.isHevc && (
                    <p className="text-[11px] leading-snug text-white/55">
                      Tip: In camera settings, turn off “High efficiency videos” for instant preview next time.
                    </p>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <div
            ref={previewBoxRef}
            style={{
              ...photoBoxStyle,
              ...(isCropMode
                ? {}
                : {
                    transform: `translate(${mediaPanX * 100}%, ${mediaPanY * 100}%) scale(${mediaZoom})`,
                    transformOrigin: 'center center',
                  }),
            }}
            className={`relative shrink-0 overflow-hidden bg-black ${
              isCropMode ? 'rounded-xl ring-1 ring-white/15' : ''
            }`}
          >
            {(orientedSrc || sourceImage?.previewDataUrl) ? (
            <img
              src={orientedSrc || sourceImage?.previewDataUrl || undefined}
              alt={isPostMode ? 'Post preview' : 'Story preview'}
              draggable={false}
              style={
                isCropMode || !hasCustomCrop
                  ? {
                      filter: cssFilter,
                      width: '100%',
                      height: '100%',
                      objectFit: 'contain',
                    }
                  : {
                      filter: cssFilter,
                      position: 'absolute',
                      maxWidth: 'none',
                      maxHeight: 'none',
                      width: `${(1 / activeCrop.w) * 100}%`,
                      height: `${(1 / activeCrop.h) * 100}%`,
                      left: `${-(activeCrop.x / activeCrop.w) * 100}%`,
                      top: `${-(activeCrop.y / activeCrop.h) * 100}%`,
                    }
              }
              className="select-none transition-[filter] duration-150"
            />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-white/50">
                <ImageIcon className="h-10 w-10" aria-hidden="true" />
              </div>
            )}

            {/* Beauty live preview: Clear Skin smooth + radiant Skin Glow + Rosy Blush (photo only) */}
            {(orientedSrc || sourceImage?.previewDataUrl) && (edit.beautySmooth ?? 0) > 0 && (
              <img
                src={orientedSrc || sourceImage?.previewDataUrl || undefined}
                alt=""
                aria-hidden="true"
                draggable={false}
                style={
                  isCropMode || !hasCustomCrop
                    ? {
                        filter: `${cssFilter && cssFilter !== 'none' ? `${cssFilter} ` : ''}blur(${((edit.beautySmooth ?? 0) * 0.055).toFixed(1)}px)`,
                        opacity: Math.min(0.46, (edit.beautySmooth ?? 0) / 185),
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                      }
                    : {
                        filter: `${cssFilter && cssFilter !== 'none' ? `${cssFilter} ` : ''}blur(${((edit.beautySmooth ?? 0) * 0.055).toFixed(1)}px)`,
                        opacity: Math.min(0.46, (edit.beautySmooth ?? 0) / 185),
                        position: 'absolute',
                        maxWidth: 'none',
                        maxHeight: 'none',
                        width: `${(1 / activeCrop.w) * 100}%`,
                        height: `${(1 / activeCrop.h) * 100}%`,
                        left: `${-(activeCrop.x / activeCrop.w) * 100}%`,
                        top: `${-(activeCrop.y / activeCrop.h) * 100}%`,
                      }
                }
                className="pointer-events-none absolute inset-0 select-none"
              />
            )}
            {(edit.beautyGlow ?? 0) > 0 && (
              <div
                aria-hidden="true"
                style={{
                  background: `radial-gradient(circle at 50% 36%, rgba(255,240,224,${(((edit.beautyGlow ?? 0) / 100) * 0.44).toFixed(3)}) 0%, rgba(255,210,185,${(((edit.beautyGlow ?? 0) / 100) * 0.18).toFixed(3)}) 58%, rgba(255,210,185,0) 100%)`,
                  mixBlendMode: 'soft-light',
                }}
                className="pointer-events-none absolute inset-0"
              />
            )}
            {(edit.beautyRosy ?? 0) > 0 && (
              <div
                aria-hidden="true"
                style={{
                  backgroundColor: `rgba(255,148,174,${(((edit.beautyRosy ?? 0) / 100) * 0.28).toFixed(3)})`,
                  mixBlendMode: 'soft-light',
                }}
                className="pointer-events-none absolute inset-0"
              />
            )}

            {/* Filter tint, HD/4K gradient overlay, warmth & vignette (photo only) */}
            {activeFilterPreset?.tintColor && (
              <div
                aria-hidden="true"
                style={{ backgroundColor: activeFilterPreset.tintColor }}
                className="pointer-events-none absolute inset-0"
              />
            )}
            {activeFilterPreset?.overlayGradient && (
              <div
                aria-hidden="true"
                style={{
                  background: activeFilterPreset.overlayGradient,
                  mixBlendMode: activeFilterPreset.overlayBlend ?? 'soft-light',
                }}
                className="pointer-events-none absolute inset-0"
              />
            )}
            {edit.warmth !== 0 && (
              <div
                aria-hidden="true"
                style={{
                  backgroundColor:
                    edit.warmth > 0
                      ? `rgba(255, 168, 76, ${Math.min(0.28, edit.warmth / 160)})`
                      : `rgba(88, 166, 255, ${Math.min(0.24, Math.abs(edit.warmth) / 160)})`,
                  mixBlendMode: 'soft-light',
                }}
                className="pointer-events-none absolute inset-0"
              />
            )}
            {Math.max(edit.vignette, activeFilterPreset?.vignetteHint ?? 0) > 0 && (
              <div
                aria-hidden="true"
                style={{
                  background: `radial-gradient(circle, rgba(0,0,0,0) 45%, rgba(0,0,0,${Math.min(
                    0.7,
                    Math.max(edit.vignette, activeFilterPreset?.vignetteHint ?? 0) / 95,
                  )}) 100%)`,
                }}
                className="pointer-events-none absolute inset-0"
              />
            )}

            {/* Placed stickers (photo only, hidden while adjusting crop) */}
            {!isCropMode && edit.stickers.map((s) => {
              const isSelected = selectedStickerId === s.id;
              return (
                <div
                  key={s.id}
                  onPointerDown={() => {
                    setSelectedStickerId(s.id);
                    draggingStickerRef.current = { id: s.id };
                  }}
                  onPointerMove={(e) => {
                    if (draggingStickerRef.current?.id !== s.id || stagePointersRef.current.size >= 2) return;
                    const pos = handlePointerToNormalized(e.clientX, e.clientY);
                    if (!pos) return;
                    setEdit((prev) => ({
                      ...prev,
                      stickers: prev.stickers.map((item) =>
                        item.id === s.id ? { ...item, x: pos.x, y: pos.y } : item,
                      ),
                    }));
                  }}
                  onPointerUp={() => {
                    draggingStickerRef.current = null;
                  }}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    left: `${s.x * 100}%`,
                    top: `${s.y * 100}%`,
                    transform: `translate(-50%, -50%) rotate(${s.rotation || 0}deg)`,
                  }}
                  className={`absolute z-10 cursor-grab touch-none select-none active:cursor-grabbing ${
                    isSelected ? 'ring-2 ring-[#22C7B8] rounded-xl' : ''
                  }`}
                >
                  {s.kind === 'badge' ? (() => {
                    const tokens = getBadgeVisualTokens(s.badgeStyle);
                    return (
                      <span
                        style={{
                          background: tokens.cssBackground,
                          color: tokens.textColor,
                          border: `1px solid ${tokens.borderColor}`,
                          fontSize: `${s.size}px`,
                        }}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 font-bold shadow-lg"
                      >
                        {s.emoji && <span aria-hidden="true">{s.emoji}</span>}
                        <span>{s.label || s.emoji}</span>
                      </span>
                    );
                  })() : (
                    <span style={{ fontSize: `${s.size}px`, lineHeight: 1 }} className="drop-shadow-lg">
                      {s.emoji}
                    </span>
                  )}
                  {isSelected && (
                    <button
                      type="button"
                      aria-label="Remove sticker"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEdit((prev) => ({
                          ...prev,
                          stickers: prev.stickers.filter((item) => item.id !== s.id),
                        }));
                        setSelectedStickerId(null);
                      }}
                      className="absolute -right-2.5 -top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#D93D43] text-white shadow"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}

            {/* Tap-to-edit, draggable, pinch-zoomable overlay text (photo only, hidden while cropping) */}
            {!isCropMode && edit.overlayText.trim() && (
              <div
                role="button"
                tabIndex={0}
                aria-label="Edit or move text"
                data-testid="photo-overlay-text"
                onPointerDown={(e) => {
                  const raw = handlePointerToRawNormalized(e.clientX, e.clientY);
                  if (stagePointersRef.current.size === 0) {
                    textGestureRef.current = {
                      pointerId: e.pointerId,
                      startX: e.clientX,
                      startY: e.clientY,
                      offsetX: raw ? edit.textX - raw.x : 0,
                      offsetY: raw ? edit.textY - raw.y : 0,
                      moved: false,
                      pinched: false,
                    };
                  } else if (textGestureRef.current) {
                    textGestureRef.current.pinched = true;
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveTool('text');
                    playTapSound();
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                style={{
                  left: `${edit.textX * 100}%`,
                  top: `${edit.textY * 100}%`,
                  transform: 'translate(-50%, -50%)',
                  fontFamily: activeTextFont.cssFamily,
                  fontSize: `${edit.textSize}px`,
                  fontWeight: activeTextFont.weight,
                  ...(activeTextGradient
                    ? {
                        backgroundImage: `linear-gradient(135deg, ${activeTextGradient.stops[0]}, ${activeTextGradient.stops[1]})`,
                        WebkitBackgroundClip: 'text',
                        backgroundClip: 'text',
                        color: 'transparent',
                      }
                    : { color: edit.textColor }),
                  textShadow: isDarkHexColor(edit.textColor)
                    ? '0 2px 10px rgba(255,255,255,0.45)'
                    : '0 2px 12px rgba(0,0,0,0.65)',
                }}
                className={`absolute z-10 max-w-[92%] cursor-grab touch-none select-none whitespace-nowrap rounded-xl px-2 py-0.5 text-center leading-tight active:cursor-grabbing ${
                  isTextActive || activeTool === 'text' ? 'ring-1 ring-dashed ring-white/75' : ''
                }`}
              >
                {edit.overlayText}
              </div>
            )}

            {/* Interactive Adjustable Crop Overlay */}
            {isCropMode && (
              <div
                data-testid="story-editor-crop-box"
                onPointerDown={(e) => handleCropPointerDown(e, 'move')}
                onPointerMove={handleCropPointerMove}
                onPointerUp={handleCropPointerUp}
                onPointerCancel={handleCropPointerUp}
                style={{
                  left: `${activeCrop.x * 100}%`,
                  top: `${activeCrop.y * 100}%`,
                  width: `${activeCrop.w * 100}%`,
                  height: `${activeCrop.h * 100}%`,
                  boxShadow: '0 0 0 9999px rgba(10, 8, 18, 0.72)',
                }}
                className="absolute z-20 cursor-move border-2 border-white touch-none"
              >
                {/* Rule of thirds grid */}
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <div key={idx} className="border border-white/25" />
                  ))}
                </div>

                {/* 4 Corner L-Handles */}
                {(
                  [
                    { id: 'nw', pos: '-left-2 -top-2', border: 'border-l-4 border-t-4 rounded-tl-md', cursor: 'cursor-nwse-resize' },
                    { id: 'ne', pos: '-right-2 -top-2', border: 'border-r-4 border-t-4 rounded-tr-md', cursor: 'cursor-nesw-resize' },
                    { id: 'sw', pos: '-left-2 -bottom-2', border: 'border-l-4 border-b-4 rounded-bl-md', cursor: 'cursor-nesw-resize' },
                    { id: 'se', pos: '-right-2 -bottom-2', border: 'border-r-4 border-b-4 rounded-br-md', cursor: 'cursor-nwse-resize' },
                  ] as const
                ).map((c) => (
                  <div
                    key={c.id}
                    onPointerDown={(e) => handleCropPointerDown(e, c.id)}
                    onPointerMove={handleCropPointerMove}
                    onPointerUp={handleCropPointerUp}
                    onPointerCancel={handleCropPointerUp}
                    className={`absolute ${c.pos} flex h-9 w-9 items-center justify-center touch-none ${c.cursor}`}
                  >
                    <div className={`h-5 w-5 border-[#22C7B8] ${c.border}`} />
                  </div>
                ))}

                {/* 4 Edge Drag Bars */}
                {(
                  [
                    { id: 'n', pos: 'left-1/2 -top-3 -translate-x-1/2 h-6 w-12', bar: 'h-1.5 w-8', cursor: 'cursor-ns-resize' },
                    { id: 's', pos: 'left-1/2 -bottom-3 -translate-x-1/2 h-6 w-12', bar: 'h-1.5 w-8', cursor: 'cursor-ns-resize' },
                    { id: 'w', pos: 'top-1/2 -left-3 -translate-y-1/2 w-6 h-12', bar: 'w-1.5 h-8', cursor: 'cursor-ew-resize' },
                    { id: 'e', pos: 'top-1/2 -right-3 -translate-y-1/2 w-6 h-12', bar: 'w-1.5 h-8', cursor: 'cursor-ew-resize' },
                  ] as const
                ).map((edge) => (
                  <div
                    key={edge.id}
                    onPointerDown={(e) => handleCropPointerDown(e, edge.id)}
                    onPointerMove={handleCropPointerMove}
                    onPointerUp={handleCropPointerUp}
                    onPointerCancel={handleCropPointerUp}
                    className={`absolute ${edge.pos} flex items-center justify-center touch-none ${edge.cursor}`}
                  >
                    <div className={`${edge.bar} keep-light-surface rounded-full bg-white shadow`} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Draggable, pinch-resizable Song Lyrics overlay (works for BOTH photos & videos!) */}
        {!isCropMode && lyricsOverlay && lyricsOverlay.text.trim() && (
          <div
            role="button"
            tabIndex={0}
            aria-label="Adjust song lyrics"
            data-testid="editor-lyrics-overlay"
            onPointerDown={(e) => {
              const raw = handlePointerToRawNormalized(e.clientX, e.clientY);
              setLyricsActive(true);
              setSelectedStickerId(null);
              if (stagePointersRef.current.size === 0) {
                lyricsGestureRef.current = {
                  pointerId: e.pointerId,
                  startX: e.clientX,
                  startY: e.clientY,
                  offsetX: raw ? lyricsOverlay.x - raw.x : 0,
                  offsetY: raw ? lyricsOverlay.y - raw.y : 0,
                  moved: false,
                  pinched: false,
                };
              } else if (lyricsGestureRef.current) {
                lyricsGestureRef.current.pinched = true;
              }
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              left: `${lyricsOverlay.x * 100}%`,
              top: `${lyricsOverlay.y * 100}%`,
              transform: 'translate(-50%, -50%)',
              fontSize: `${lyricsOverlay.size}px`,
              ...(lyricsOverlay.style === 'glass'
                ? {
                    backgroundColor: 'rgba(18, 13, 30, 0.58)',
                    border: '1px solid rgba(255, 255, 255, 0.32)',
                    backdropFilter: 'blur(10px)',
                    WebkitBackdropFilter: 'blur(10px)',
                  }
                : lyricsOverlay.style === 'pill'
                  ? {
                      backgroundColor: 'rgba(18, 13, 30, 0.92)',
                    }
                  : {}),
              ...(lyricsOverlay.style === 'outline'
                ? {
                    WebkitTextStroke: '1.2px #120E1D',
                    paintOrder: 'stroke fill',
                  }
                : {
                    textShadow: '0 2px 10px rgba(0,0,0,0.65)',
                  }),
            }}
            className={`absolute z-10 max-w-[88%] cursor-grab touch-none select-none overflow-hidden whitespace-pre-wrap text-center font-bold leading-snug text-white active:cursor-grabbing ${
              lyricsOverlay.style === 'glass' || lyricsOverlay.style === 'pill'
                ? 'rounded-2xl px-3.5 py-2 shadow-lg'
                : 'px-2 py-0.5'
            } ${lyricsActive || activeTool === 'lyrics' ? 'ring-1 ring-dashed ring-[#22C7B8]' : ''}`}
          >
            <span
              key={`${lyricsOverlay.transition || 'fade'}-${lyricsAnimKey}`}
              className={`block lyr-anim-${lyricsOverlay.transition || 'fade'}`}
            >
              {lyricsOverlay.text}
            </span>
          </div>
        )}

        {/* Zoom indicator & quick reset pill when user pinches photo/video */}
        {Math.abs(mediaZoom - 1) > 0.04 && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setEdit((prev) => ({ ...prev, mediaZoom: 1, mediaPanX: 0, mediaPanY: 0 }));
              playTapSound();
            }}
            className="absolute right-3 top-[max(4.5rem,calc(env(safe-area-inset-top)+3.75rem))] z-20 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-[11px] font-semibold text-white shadow backdrop-blur-md hover:bg-black/80"
          >
            <span className="tabular-nums">{mediaZoom.toFixed(1)}×</span>
            <span className="text-[#22C7B8]">Reset</span>
          </button>
        )}

        {/* Subtle top & bottom gradients for ultra-clean floating controls */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/55 via-black/20 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/70 via-black/30 to-transparent"
        />

        {/* Floating Top Bar: < back | Music Pill | ... menu */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]"
        >
          <button
            type="button"
            onClick={() => {
              stopAllMusic();
              onCancel();
            }}
            aria-label="Back"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-xs hover:bg-black/50"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>

          {/* Center FB-style Song Pill (only shown when a song is selected!) */}
          {(selectedExternalSong || attachedTrack) && (
            <div className="flex min-w-0 max-w-[70%] items-center gap-2 rounded-full bg-[#1C2733]/85 py-1.5 pl-1.5 pr-1.5 text-white shadow-lg backdrop-blur-md">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (selectedExternalSong) handleToggleExternal(selectedExternalSong);
                  else if (attachedTrack) handleToggleBuiltIn(attachedTrack.id);
                }}
                className="flex min-w-0 flex-1 items-center gap-2 text-left"
              >
                <span className="relative h-8 w-8 shrink-0 overflow-hidden rounded-lg bg-[#6C4CF1]">
                  {selectedExternalSong?.artworkUrl ? (
                    <img
                      src={selectedExternalSong.artworkUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center">
                      <Music className="h-4 w-4 text-white" />
                    </span>
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                    {isPlayingCurrent ? (
                      <Pause className="h-3.5 w-3.5 fill-white text-white" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-white text-white" />
                    )}
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold leading-tight text-white">
                    {selectedExternalSong ? selectedExternalSong.title : attachedTrack?.title}
                  </span>
                  <span className="block truncate text-[10px] leading-tight text-white/75">
                    {selectedExternalSong ? selectedExternalSong.artist : attachedTrack?.mood}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowMusicDetails((prev) => !prev);
                  playTapSound();
                }}
                aria-label={showMusicDetails ? 'Hide song details on post' : 'Show song details on post'}
                title={showMusicDetails ? 'Song details shown (tap to hide)' : 'Song details hidden (tap to show)'}
                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-white transition-colors ${
                  showMusicDetails
                    ? 'border-[#22C7B8]/70 bg-[#22C7B8]/25 hover:bg-[#22C7B8]/40'
                    : 'border-white/40 bg-white/10 opacity-75 hover:bg-white/20'
                }`}
              >
                {showMusicDetails ? (
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  stopAllMusic();
                  setSelectedExternalSong(null);
                  setLyricsOverlay(null);
                  setLyricsLines([]);
                  setEdit((prev) => ({ ...prev, musicId: null, musicLabel: null }));
                }}
                aria-label="Remove song"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/50 text-white hover:bg-white/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((o) => !o);
              }}
              aria-label={isPostMode ? 'Post options' : 'Story options'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-xs hover:bg-black/50"
            >
              <MoreHorizontal className="h-5 w-5" />
            </button>
            {menuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute right-0 top-11 w-40 overflow-hidden rounded-2xl border border-white/15 bg-[#1B1726]/95 p-1 shadow-xl backdrop-blur-md"
              >
                <button
                  type="button"
                  onClick={() => {
                    stopAllMusic();
                    setSelectedExternalSong(null);
                    setShowMusicDetails(true);
                    setVideoMuted(false);
                    setVideoVolume(100);
                    lastNonZeroVideoVolRef.current = 100;
                    setMusicVolume(85);
                    setLyricsLines([]);
                    setLyricsMatchMeta(null);
                    setLyricsNotFound(false);
                    setLyricsOverlay(null);
                    setLyricsActive(false);
                    setEdit(DEFAULT_PHOTO_EDIT_STATE);
                    setAiCaption(null);
                    setShareError(null);
                    if (isPostMode) setCaptionText('');
                    setMenuOpen(false);
                    playTapSound();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset edits
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Floating error pill if share fails */}
        {shareError && (
          <div
            role="alert"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-4 top-[max(4.75rem,calc(env(safe-area-inset-top)+4rem))] z-30 flex items-center justify-between gap-2 rounded-2xl border border-[#FF9A9E]/40 bg-[#3B1218]/90 px-3.5 py-2 text-xs font-medium text-[#FFD9DB] shadow-lg backdrop-blur-md"
          >
            <span className="min-w-0 flex-1">{shareError}</span>
            <button
              type="button"
              onClick={() => setShareError(null)}
              aria-label="Dismiss error"
              className="shrink-0 rounded-full p-1 hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Floating subtle caption preview pill when user added a post caption */}
        {isPostMode && captionText.trim() && !activeTool && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setActiveTool('caption');
              playTapSound();
            }}
            className="absolute inset-x-4 bottom-[5.8rem] z-20 mx-auto line-clamp-2 max-w-[90%] rounded-2xl bg-black/45 px-3.5 py-2 text-left text-xs font-medium text-white shadow backdrop-blur-sm hover:bg-black/60"
          >
            {captionText.trim()}
          </button>
        )}

        {/* Floating Bottom Circular Icon Row (FB exact style!) */}
        {!activeTool && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="no-scrollbar absolute inset-x-0 bottom-3 z-20 flex touch-pan-x items-center gap-3 overflow-x-auto px-3.5 pb-1"
          >
            {availableTools.map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveTool(tool.id);
                    playTapSound();
                  }}
                  className="flex min-w-[54px] shrink-0 flex-col items-center gap-1.5 text-center transition-transform active:scale-95"
                >
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white shadow-md backdrop-blur-sm hover:bg-black/65">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-medium text-white drop-shadow-sm whitespace-nowrap">
                    {tool.label}
                  </span>
                </button>
              );
            })}

            {isVideoMode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (videoMuted || videoVolume === 0) {
                    const restore = Math.max(20, lastNonZeroVideoVolRef.current || 100);
                    setVideoVolume(restore);
                    setVideoMuted(false);
                  } else {
                    lastNonZeroVideoVolRef.current = videoVolume;
                    setVideoVolume(0);
                    setVideoMuted(true);
                  }
                  playTapSound();
                }}
                aria-pressed={videoMuted || videoVolume === 0}
                className="flex min-w-[54px] shrink-0 flex-col items-center gap-1.5 text-center transition-transform active:scale-95"
              >
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white shadow-md backdrop-blur-sm hover:bg-black/65">
                  {videoMuted || videoVolume === 0 ? (
                    <VolumeX className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-5 w-5" aria-hidden="true" />
                  )}
                </span>
                <span className="text-[11px] font-medium text-white drop-shadow-sm whitespace-nowrap">
                  {videoMuted || videoVolume === 0 ? 'No audio' : 'Orig. on'}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Pop-up Tool Drawer Sheet (only visible when a tool button is tapped; hidden here when Crop renders as sibling below stage!) */}
        {activeTool && !isCropMode && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onPointerMove={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 z-30 flex max-h-[54%] touch-auto flex-col rounded-t-[24px] border-t border-white/15 bg-[#151122]/95 px-4 pt-3 pb-4 shadow-2xl backdrop-blur-xl"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-white capitalize">
                {availableTools.find((t) => t.id === activeTool)?.label}
              </span>
              <button
                type="button"
                onClick={() => setActiveTool(null)}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white hover:bg-white/25"
              >
                <Check className="h-3.5 w-3.5" />
                Done
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-0.5">
              {activeTool === 'music' && (
                <div className="space-y-3 pb-1">
                  {/* Compact segmented switcher separating Song Library from Volume & Display settings */}
                  {(isVideoMode || selectedExternalSong || attachedTrack) && (
                    <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/8 p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMusicDrawerTab('songs');
                          playTapSound();
                        }}
                        className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                          musicDrawerTab === 'songs'
                            ? 'keep-light-surface bg-white text-[#151122] shadow-xs'
                            : 'text-white/75 hover:text-white'
                        }`}
                      >
                        Songs
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMusicDrawerTab('mix');
                          playTapSound();
                        }}
                        className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                          musicDrawerTab === 'mix'
                            ? 'keep-light-surface bg-white text-[#151122] shadow-xs'
                            : 'text-white/75 hover:text-white'
                        }`}
                      >
                        Mix &amp; Display
                      </button>
                    </div>
                  )}

                  {musicDrawerTab === 'mix' && (isVideoMode || selectedExternalSong || attachedTrack) ? (
                    <div className="space-y-3">
                      <div className="space-y-3.5 rounded-2xl border border-white/12 bg-white/6 p-3.5">
                        {isVideoMode && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-white">
                                Original video sound
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  if (videoMuted || videoVolume === 0) {
                                    const restore = Math.max(20, lastNonZeroVideoVolRef.current || 100);
                                    setVideoVolume(restore);
                                    setVideoMuted(false);
                                  } else {
                                    lastNonZeroVideoVolRef.current = videoVolume;
                                    setVideoVolume(0);
                                    setVideoMuted(true);
                                  }
                                  playTapSound();
                                }}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                  videoMuted || videoVolume === 0
                                    ? 'bg-white/15 text-white/80 hover:bg-white/25'
                                    : 'bg-[#22C7B8] text-[#111827]'
                                }`}
                              >
                                {videoMuted || videoVolume === 0 ? (
                                  <>
                                    <VolumeX className="h-3 w-3" aria-hidden="true" />
                                    Off
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="h-3 w-3" aria-hidden="true" />
                                    {videoVolume}%
                                  </>
                                )}
                              </button>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              value={videoMuted ? 0 : videoVolume}
                              aria-label="Original video sound volume"
                              onChange={(e) => {
                                const next = Number(e.target.value);
                                setVideoVolume(next);
                                if (next === 0) {
                                  setVideoMuted(true);
                                } else {
                                  lastNonZeroVideoVolRef.current = next;
                                  setVideoMuted(false);
                                }
                              }}
                              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/20 accent-[#22C7B8]"
                            />
                          </div>
                        )}

                        {(selectedExternalSong || attachedTrack) && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-white">
                                Added song volume
                              </span>
                              <span className="rounded-full bg-[#6C4CF1]/25 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#DDD4FF]">
                                {musicVolume}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              value={musicVolume}
                              aria-label="Added song volume"
                              onChange={(e) => setMusicVolume(Number(e.target.value))}
                              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/20 accent-[#6C4CF1]"
                            />
                          </div>
                        )}
                      </div>

                      {(selectedExternalSong || attachedTrack) && (
                        <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/12 bg-white/6 px-3.5 py-3">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white">Show song details</p>
                            <p className="text-[11px] text-white/60">
                              {showMusicDetails
                                ? 'Song title badge visible on post'
                                : 'Badge hidden (song still plays)'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowMusicDetails((prev) => !prev);
                              playTapSound();
                            }}
                            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                              showMusicDetails
                                ? 'bg-[#22C7B8] text-[#111827]'
                                : 'bg-white/15 text-white hover:bg-white/25'
                            }`}
                          >
                            {showMusicDetails ? (
                              <>
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                On
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                Off
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <ViralMusicPicker
                      selectedMusicId={edit.musicId}
                      selectedExternalSong={selectedExternalSong}
                      playingKey={playingExternalId || playingMusicId}
                      onSelectBuiltIn={(musicId) => {
                        setSelectedExternalSong(null);
                        setEdit((prev) => ({ ...prev, musicId, musicLabel: null }));
                        if (!musicId) stopAllMusic();
                        else {
                          stopExternalSongPreview();
                          setPlayingExternalId(null);
                          playPopSound();
                        }
                      }}
                      onToggleBuiltInPreview={handleToggleBuiltIn}
                      onSelectExternal={(track) => {
                        if (!track) {
                          setSelectedExternalSong(null);
                          setEdit((prev) => ({ ...prev, musicLabel: null }));
                          stopAllMusic();
                          return;
                        }
                        stopAmbientMusic();
                        setPlayingMusicId(null);
                        const label = formatSongBadgeLabel(track.title, track.artist);
                        cacheResolvedSongPreview(label, track);
                        setSelectedExternalSong(track);
                        setEdit((prev) => ({ ...prev, musicId: null, musicLabel: label }));
                        playPopSound();
                      }}
                      onToggleExternalPreview={handleToggleExternal}
                      onClearAll={() => {
                        stopAllMusic();
                        setSelectedExternalSong(null);
                        setLyricsOverlay(null);
                        setLyricsLines([]);
                        setLyricsMatchMeta(null);
                        setMusicDrawerTab('songs');
                        setEdit((prev) => ({ ...prev, musicId: null, musicLabel: null }));
                      }}
                    />
                  )}
                </div>
              )}

              {activeTool === 'lyrics' && (
                <div className="space-y-3 pb-1">
                  {!selectedExternalSong && !attachedTrack ? (
                    <div className="rounded-2xl border border-white/12 bg-white/6 p-4 text-center space-y-2.5">
                      <p className="text-xs font-semibold text-white">Select a song first to add lyrics</p>
                      <button
                        type="button"
                        onClick={() => {
                          setMusicDrawerTab('songs');
                          setActiveTool('music');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#6C4CF1] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#5738DB]"
                      >
                        <Music className="h-3.5 w-3.5" aria-hidden="true" />
                        Choose song
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Single calm header line with song match + Keep/Remove action */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-white">
                            {lyricsLoading
                              ? 'Finding lyrics…'
                              : lyricsMatchMeta
                                ? lyricsMatchMeta.trackName
                                : lyricsNotFound
                                  ? 'No auto lyrics found'
                                  : selectedExternalSong?.title || attachedTrack?.title || 'Lyrics'}
                          </p>
                          <p className="truncate text-[11px] text-white/55">
                            {lyricsMatchMeta
                              ? `${lyricsMatchMeta.artistName || 'Matched'}${lyricsMatchMeta.hasSynced ? ' · Live synced' : ''}`
                              : lyricsOverlay
                                ? 'Drag on screen to move'
                                : 'Tap Add to write custom lines'}
                          </p>
                        </div>
                        {lyricsOverlay ? (
                          <button
                            type="button"
                            onClick={() => {
                              setLyricsOverlay(null);
                              setLyricsActive(false);
                              playTapSound();
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FF4D6D]/20 px-3 py-1 text-[11px] font-semibold text-[#FFD0D8] hover:bg-[#FF4D6D]/35"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const startIdx = lyricsMatchMeta?.hookIndex ?? 0;
                              const starter =
                                lyricsLines.slice(startIdx, startIdx + 2).join('\n').slice(0, 95) ||
                                (selectedExternalSong?.title || attachedTrack?.title || '');
                              setLyricsOverlay({
                                text: starter,
                                x: 0.5,
                                y: isVideoMode ? 0.68 : 0.72,
                                size: 18,
                                style: 'glass',
                                transition: 'fade',
                              });
                              setLyricsActive(true);
                              setLyricsAnimKey((k) => k + 1);
                              playPopSound();
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#22C7B8] px-3 py-1 text-[11px] font-semibold text-[#111827]"
                          >
                            Add lyrics
                          </button>
                        )}
                      </div>

                      {/* Segmented tabs: Lines | Style | Motion */}
                      <div className="grid grid-cols-3 gap-1 rounded-xl bg-white/8 p-1">
                        {([
                          { id: 'lines', label: 'Lines' },
                          { id: 'style', label: 'Style' },
                          { id: 'motion', label: 'Motion' },
                        ] as const).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                              setLyricsDrawerTab(tab.id);
                              playTapSound();
                            }}
                            className={`rounded-lg py-1.5 text-xs font-semibold transition-colors ${
                              lyricsDrawerTab === tab.id
                                ? 'keep-light-surface bg-white text-[#151122] shadow-xs'
                                : 'text-white/75 hover:text-white'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      {lyricsDrawerTab === 'lines' && (
                        <div className="space-y-2.5">
                          {lyricsLoading ? (
                            <div className="flex items-center gap-2 rounded-xl bg-white/6 px-3 py-2.5 text-xs text-white/80">
                              <Loader2 className="h-4 w-4 animate-spin text-[#22C7B8]" aria-hidden="true" />
                              <span>Searching matching lyrics…</span>
                            </div>
                          ) : lyricsLines.length > 0 ? (
                            <div className="space-y-1.5">
                              {lyricsMatchMeta && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] text-white/55">
                                    Tap a starting line:
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const h = lyricsMatchMeta.hookIndex;
                                      const pair = lyricsLines.slice(h, h + 2).join('\n').slice(0, 95);
                                      if (!pair) return;
                                      setLyricsOverlay((prev) => ({
                                        text: pair,
                                        x: prev?.x ?? 0.5,
                                        y: prev?.y ?? (isVideoMode ? 0.68 : 0.72),
                                        size: prev?.size ?? 18,
                                        style: prev?.style ?? 'glass',
                                        transition: prev?.transition ?? 'fade',
                                      }));
                                      setLyricsActive(true);
                                      setLyricsAnimKey((k) => k + 1);
                                      playTapSound();
                                    }}
                                    className="rounded-full bg-[#22C7B8]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#22C7B8] hover:bg-[#22C7B8]/30"
                                  >
                                    ★ Jump to chorus
                                  </button>
                                </div>
                              )}
                              <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                                {lyricsLines.slice(0, 60).map((line, i) => {
                                  const isHook = lyricsMatchMeta?.hookIndex === i;
                                  const isSelected = Boolean(
                                    lyricsOverlay?.text.split('\n')[0]?.trim() === line.trim(),
                                  );
                                  return (
                                    <button
                                      key={`${i}-${line.slice(0, 12)}`}
                                      type="button"
                                      onClick={() => {
                                        const pair =
                                          i + 1 < lyricsLines.length
                                            ? `${line}\n${lyricsLines[i + 1]}`.slice(0, 95)
                                            : line.slice(0, 95);
                                        setLyricsOverlay((prev) => ({
                                          text: pair,
                                          x: prev?.x ?? 0.5,
                                          y: prev?.y ?? (isVideoMode ? 0.68 : 0.72),
                                          size: prev?.size ?? 18,
                                          style: prev?.style ?? 'glass',
                                          transition: prev?.transition ?? 'fade',
                                        }));
                                        setLyricsActive(true);
                                        setLyricsAnimKey((k) => k + 1);
                                        playTapSound();
                                      }}
                                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left text-xs transition-colors ${
                                        isSelected
                                          ? 'bg-[#22C7B8]/25 text-white font-semibold'
                                          : 'bg-white/5 text-white/85 hover:bg-white/12'
                                      }`}
                                    >
                                      <span className="truncate">{line}</span>
                                      {isHook && (
                                        <span className="shrink-0 rounded-full bg-[#22C7B8]/20 px-2 py-0.5 text-[10px] font-semibold text-[#22C7B8]">
                                          Chorus
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ) : (
                            <p className="rounded-xl bg-white/6 px-3 py-2 text-xs text-white/70">
                              No auto lyrics found. Tap Add lyrics to type your own lines.
                            </p>
                          )}

                          {lyricsOverlay && (
                            <textarea
                              rows={2}
                              maxLength={95}
                              value={lyricsOverlay.text}
                              onChange={(e) =>
                                setLyricsOverlay((prev) =>
                                  prev ? { ...prev, text: e.target.value } : prev,
                                )
                              }
                              placeholder="Edit selected lyrics…"
                              className="w-full resize-none rounded-xl border border-white/15 bg-white/8 px-3 py-2 text-xs text-white placeholder:text-white/45 focus:border-[#22C7B8] focus:outline-none"
                            />
                          )}
                        </div>
                      )}

                      {lyricsDrawerTab === 'style' && (
                        lyricsOverlay ? (
                          <div className="space-y-3.5 rounded-2xl border border-white/12 bg-white/6 p-3.5">
                            <div className="space-y-1.5">
                              <span className="text-[11px] font-medium text-white/60">Look</span>
                              <div className="grid grid-cols-4 gap-1.5">
                                {([
                                  { id: 'glass', label: 'Glass' },
                                  { id: 'pill', label: 'Pill' },
                                  { id: 'clean', label: 'Clean' },
                                  { id: 'outline', label: 'Outline' },
                                ] as { id: SongLyricsStyle; label: string }[]).map((st) => (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() => {
                                      setLyricsOverlay((prev) =>
                                        prev ? { ...prev, style: st.id } : prev,
                                      );
                                      playTapSound();
                                    }}
                                    className={`rounded-xl py-2 text-xs font-semibold transition-colors ${
                                      lyricsOverlay.style === st.id
                                        ? 'keep-light-surface bg-white text-[#151122]'
                                        : 'bg-white/10 text-white/80 hover:bg-white/20'
                                    }`}
                                  >
                                    {st.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <label className="block space-y-1.5 text-xs text-white/80">
                              <div className="flex items-center justify-between">
                                <span>Text size</span>
                                <span className="tabular-nums font-semibold text-white">
                                  {lyricsOverlay.size}px
                                </span>
                              </div>
                              <input
                                type="range"
                                min={12}
                                max={40}
                                value={lyricsOverlay.size}
                                onChange={(e) =>
                                  setLyricsOverlay((prev) =>
                                    prev ? { ...prev, size: Number(e.target.value) } : prev,
                                  )
                                }
                                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/20 accent-[#22C7B8]"
                              />
                            </label>
                            <p className="text-[11px] text-white/55">
                              Drag directly on screen to move · Pinch with 2 fingers to resize
                            </p>
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-white/12 bg-white/6 p-4 text-center text-xs text-white/70">
                            Tap <strong className="text-white">Add lyrics</strong> above to customize style.
                          </div>
                        )
                      )}

                      {lyricsDrawerTab === 'motion' && (
                        lyricsOverlay ? (
                          <div className="space-y-3 rounded-2xl border border-white/12 bg-white/6 p-3.5">
                            <span className="block text-[11px] font-medium text-white/60">
                              Tap to preview line transition:
                            </span>
                            <div className="grid grid-cols-3 gap-2">
                              {LYRICS_TRANSITIONS.map((tr) => {
                                const active = (lyricsOverlay.transition || 'fade') === tr.id;
                                return (
                                  <button
                                    key={tr.id}
                                    type="button"
                                    onClick={() => {
                                      setLyricsOverlay((prev) =>
                                        prev
                                          ? { ...prev, transition: tr.id as SongLyricsTransition }
                                          : prev,
                                      );
                                      setLyricsAnimKey((k) => k + 1);
                                      playTapSound();
                                    }}
                                    className={`rounded-xl py-2.5 text-xs font-semibold transition-colors ${
                                      active
                                        ? 'bg-[#22C7B8] text-[#111827] shadow-sm'
                                        : 'bg-white/10 text-white/85 hover:bg-white/20'
                                    }`}
                                  >
                                    {tr.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-white/12 bg-white/6 p-4 text-center text-xs text-white/70">
                            Tap <strong className="text-white">Add lyrics</strong> above to choose animation.
                          </div>
                        )
                      )}
                    </>
                  )}
                </div>
              )}

              {activeTool === 'thumbnail' && isVideoMode && (
                <div className="space-y-3 pb-1">
                  <div className="flex items-start gap-3">
                    <div className="relative h-28 w-20 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-black">
                      {thumbnailResult?.previewDataUrl ? (
                        <img
                          src={thumbnailResult.previewDataUrl}
                          alt="Selected video thumbnail"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-white/50">
                          <ImageIcon className="h-6 w-6" aria-hidden="true" />
                        </div>
                      )}
                      {thumbnailBusy && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                          <Loader2 className="h-5 w-5 animate-spin text-white" aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="flex-1 space-y-2 min-w-0">
                      <p className="text-xs leading-relaxed text-white/80">
                        Pick a frame from your video, upload a custom cover photo, or edit it with text, stickers & filters.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => thumbFileInputRef.current?.click()}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-semibold text-white hover:bg-white/25"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          Upload cover
                        </button>
                        <button
                          type="button"
                          disabled={!thumbnailResult || thumbnailBusy}
                          onClick={() => {
                            stopAllMusic();
                            setEditingThumbnail(true);
                          }}
                          data-testid="edit-video-thumbnail-button"
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#6C4CF1] px-3 text-xs font-semibold text-white hover:bg-[#5738DB] disabled:opacity-50"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit thumbnail
                        </button>
                      </div>
                      <input
                        ref={thumbFileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleUploadCustomThumbnail(e)}
                        className="hidden"
                        aria-label="Upload custom video thumbnail"
                      />
                    </div>
                  </div>

                  {videoDuration > 0 && (
                    <label className="block space-y-1.5 rounded-xl bg-white/8 px-3 py-2.5">
                      <div className="flex items-center justify-between text-[11px] font-medium text-white/80">
                        <span>Choose frame from video</span>
                        <span className="tabular-nums">
                          {thumbScrubTime.toFixed(1)}s / {videoDuration.toFixed(1)}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0.1, Number(videoDuration.toFixed(2)))}
                        step={0.1}
                        value={Math.min(thumbScrubTime, videoDuration)}
                        onChange={(e) => {
                          const next = Number(e.target.value);
                          setThumbScrubTime(next);
                        }}
                        onMouseUp={(e) => void captureFrameAtTime(Number(e.currentTarget.value))}
                        onTouchEnd={(e) => void captureFrameAtTime(Number(e.currentTarget.value))}
                        onKeyUp={(e) => void captureFrameAtTime(Number(e.currentTarget.value))}
                        className="w-full accent-[#22C7B8]"
                        aria-label="Scrub video frame for thumbnail"
                      />
                    </label>
                  )}

                  {thumbnailError && (
                    <p role="alert" className="rounded-xl bg-[#FF4D6D]/20 px-3 py-2 text-xs text-[#FFD0D8]">
                      {thumbnailError}
                    </p>
                  )}
                </div>
              )}

              {activeTool === 'caption' && (
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    maxLength={SOCIAL_LIMITS.POST_CAPTION_MAX}
                    value={captionText}
                    onChange={(e) => setCaptionText(e.target.value)}
                    placeholder="Write a caption for your post…"
                    data-testid="post-editor-caption-input"
                    autoFocus
                    className="w-full resize-none rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-white/50 focus:border-[#22C7B8] focus:outline-none"
                  />
                  <div className="flex items-center justify-between text-[11px] text-white/60">
                    <span>{isVideoMode ? 'Short clip ready to share' : 'Caption appears below your photo'}</span>
                    <span className="tabular-nums">
                      {captionText.length}/{SOCIAL_LIMITS.POST_CAPTION_MAX}
                    </span>
                  </div>
                </div>
              )}

              {activeTool === 'tag' && (() => {
                const maxLen = isPostMode
                  ? SOCIAL_LIMITS.POST_CAPTION_MAX
                  : SOCIAL_LIMITS.STATUS_CAPTION_MAX;
                const activeMentions = extractMentionUsernames(captionText);
                const q = tagSearch.trim().toLowerCase().replace(/^@/, '');
                const candidates = taggablePeople.filter((p) => {
                  const u = (p.username ?? '').toLowerCase();
                  if (!u || u.length < 3) return false;
                  if (!q) return true;
                  return u.includes(q) || p.name.toLowerCase().includes(q);
                });
                const sorted = [...candidates].sort((a, b) => {
                  const aTagged = activeMentions.includes((a.username ?? '').toLowerCase()) ? 1 : 0;
                  const bTagged = activeMentions.includes((b.username ?? '').toLowerCase()) ? 1 : 0;
                  if (aTagged !== bTagged) return bTagged - aTagged;
                  if (Boolean(a.isFriend) !== Boolean(b.isFriend)) return a.isFriend ? -1 : 1;
                  return a.name.localeCompare(b.name);
                });
                return (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={tagSearch}
                        onChange={(e) => setTagSearch(e.target.value)}
                        placeholder="Search friends to @mention…"
                        className="flex-1 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/50 focus:border-[#22C7B8] focus:outline-none"
                      />
                      <span className="shrink-0 text-[11px] font-semibold text-white/70 tabular-nums">
                        {activeMentions.length} tagged
                      </span>
                    </div>

                    {activeMentions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {activeMentions.map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() =>
                              setCaptionText((prev) => toggleMentionInCaption(prev, u, maxLen))
                            }
                            className="inline-flex items-center gap-1 rounded-full bg-[#6C4CF1] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#5837DC] transition cursor-pointer"
                          >
                            <span>@{u}</span>
                            <X className="h-3 w-3" />
                          </button>
                        ))}
                      </div>
                    )}

                    {sorted.length === 0 ? (
                      <p className="py-3 text-center text-xs text-white/60">
                        {taggablePeople.length === 0
                          ? 'Add friends to tag or mention them here.'
                          : 'No matching friends with a @username found.'}
                      </p>
                    ) : (
                      <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-0.5">
                        {sorted.slice(0, 24).map((person) => {
                          const uname = (person.username ?? '').toLowerCase();
                          const isSelected = activeMentions.includes(uname);
                          return (
                            <button
                              key={person.uid || person.id}
                              type="button"
                              onClick={() => {
                                setCaptionText((prev) =>
                                  toggleMentionInCaption(prev, uname, maxLen),
                                );
                                playTapSound();
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                                isSelected
                                  ? 'bg-[#22C7B8] text-[#111827] shadow-sm'
                                  : 'bg-white/12 text-white hover:bg-white/20'
                              }`}
                            >
                              <span className="truncate max-w-[110px]">{person.name}</span>
                              <span className={isSelected ? 'text-[#111827]/75 text-[10.5px]' : 'text-white/60 text-[10.5px]'}>
                                @{uname}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <p className="text-[11px] text-white/55">
                      Tagged friends will get a notification when you share this {isPostMode ? 'post' : 'story'}.
                    </p>
                  </div>
                );
              })()}

              {activeTool === 'stickers' && !isVideoMode && (
                <div className="space-y-2.5">
                  <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
                    {STICKER_CATEGORY_TABS.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setStickerCategory(cat.id)}
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                          stickerCategory === cat.id
                            ? 'bg-[#6C4CF1] text-white'
                            : 'bg-white/10 text-white/75'
                        }`}
                      >
                        {cat.emoji} {cat.label}
                      </button>
                    ))}
                  </div>
                  {stickerCategory === 'featured' ? (
                    <div className="flex flex-wrap gap-2">
                      {FEATURED_BADGE_STICKERS.map((badge) => {
                        const tokens = getBadgeVisualTokens(badge.style);
                        return (
                          <button
                            key={badge.id}
                            type="button"
                            onClick={() => {
                              handleAddBadgeSticker(badge);
                              setActiveTool(null);
                            }}
                            style={{
                              background: tokens.cssBackground,
                              color: tokens.textColor,
                              border: `1px solid ${tokens.borderColor}`,
                            }}
                            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold shadow"
                          >
                            {badge.emoji && <span aria-hidden="true">{badge.emoji}</span>}
                            <span>{formatStickerBadgeLabel(badge)}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-6 gap-2">
                      {STICKER_EMOJI_CATEGORIES[stickerCategory].map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            handleAddEmojiSticker(emoji);
                            setActiveTool(null);
                          }}
                          className="flex h-11 items-center justify-center rounded-xl bg-white/10 text-2xl hover:bg-white/20"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                  {selectedStickerId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEdit((prev) => ({
                          ...prev,
                          stickers: prev.stickers.filter((item) => item.id !== selectedStickerId),
                        }));
                        setSelectedStickerId(null);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#FF9A9E]"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove selected sticker
                    </button>
                  )}
                </div>
              )}

              {activeTool === 'text' && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={edit.overlayText}
                      onChange={(e) => setEdit((prev) => ({ ...prev, overlayText: e.target.value }))}
                      placeholder="Type text… (tap to edit, drag to move, pinch to zoom)"
                      maxLength={80}
                      autoFocus
                      data-testid="photo-text-editor-input"
                      className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-white/50 focus:border-[#22C7B8] focus:outline-none"
                    />
                    {edit.overlayText && (
                      <button
                        type="button"
                        aria-label="Remove text"
                        onClick={() => setEdit((prev) => ({ ...prev, overlayText: '' }))}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#FF9A9E] hover:bg-white/20"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
                    {PHOTO_TEXT_FONTS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setEdit((prev) => ({ ...prev, textFont: f.id }))}
                        style={{ fontFamily: f.cssFamily }}
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                          edit.textFont === f.id
                            ? 'keep-light-surface bg-white text-[#151122]'
                            : 'bg-white/10 text-white/80'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
                    {TEXT_GRADIENTS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          setEdit((prev) => ({ ...prev, textGradient: g.id, textColor: '#FFFFFF' }))
                        }
                        aria-label={g.label}
                        style={{ background: `linear-gradient(135deg, ${g.stops[0]}, ${g.stops[1]})` }}
                        className={`h-7 w-7 shrink-0 rounded-full ring-2 ${
                          edit.textGradient === g.id ? 'ring-white scale-110' : 'ring-transparent'
                        }`}
                      />
                    ))}
                    {TEXT_COLOR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() =>
                          setEdit((prev) => ({ ...prev, textColor: hex, textGradient: null }))
                        }
                        aria-label={`Text color ${hex}`}
                        style={{ backgroundColor: hex }}
                        className={`h-7 w-7 shrink-0 rounded-full ring-2 ${
                          !edit.textGradient && edit.textColor === hex
                            ? 'ring-[#22C7B8] scale-110'
                            : 'ring-white/25'
                        }`}
                      />
                    ))}
                  </div>
                  <label className="flex items-center gap-3 text-xs text-white/75">
                    <span>Size</span>
                    <input
                      type="range"
                      min={TEXT_SIZE_MIN}
                      max={TEXT_SIZE_MAX}
                      value={edit.textSize}
                      onChange={(e) =>
                        setEdit((prev) => ({ ...prev, textSize: Number(e.target.value) }))
                      }
                      className="flex-1 accent-[#22C7B8]"
                    />
                    <span className="w-9 text-right tabular-nums text-white/80">
                      {edit.textSize}px
                    </span>
                  </label>
                  <p className="text-[11px] text-white/55">
                    Tap text to edit · Drag to move · Pinch with 2 fingers to resize
                  </p>
                </div>
              )}

              {activeTool === 'beauty' && sourceImage && !isVideoMode && (
                <BeautyPanel
                  edit={edit}
                  previewSrc={sourceImage.previewDataUrl}
                  onChange={(patch) => setEdit((prev) => ({ ...prev, ...patch }))}
                  onTap={playTapSound}
                />
              )}

              {activeTool === 'effects' && sourceImage && !isVideoMode && (
                <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
                  {PHOTO_FILTERS.map((preset) => {
                    const active = edit.filterId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setEdit((prev) => ({ ...prev, filterId: preset.id }));
                          playTapSound();
                        }}
                        className={`flex shrink-0 flex-col items-center gap-1 rounded-xl border p-1 ${
                          active ? 'border-[#22C7B8] bg-[#22C7B8]/20' : 'border-white/10 bg-white/5'
                        }`}
                      >
                        <div className="relative h-16 w-16 overflow-hidden rounded-lg">
                          {sourceImage.previewDataUrl ? (
                            <img
                              src={sourceImage.previewDataUrl}
                              alt={preset.label}
                              style={{ filter: preset.cssFilter || 'none' }}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center bg-white/10 text-white/50">
                              <ImageIcon className="h-5 w-5" aria-hidden="true" />
                            </div>
                          )}
                          {preset.tintColor && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0"
                              style={{ backgroundColor: preset.tintColor }}
                            />
                          )}
                          {preset.overlayGradient && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0"
                              style={{
                                background: preset.overlayGradient,
                                mixBlendMode: preset.overlayBlend ?? 'soft-light',
                              }}
                            />
                          )}
                          {preset.badge && (
                            <span
                              className={`absolute right-1 top-1 rounded px-1 py-px text-[8px] font-extrabold leading-tight tracking-wide text-white shadow ${
                                preset.badge === '4K'
                                  ? 'bg-gradient-to-r from-[#6C4CF1] to-[#EC4899]'
                                  : 'bg-[#22C7B8]/90'
                              }`}
                            >
                              {preset.badge}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-white/90">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeTool === 'ai' && (
                <div className="space-y-2.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      placeholder="e.g. warm golden hour glow"
                      className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs text-white placeholder:text-white/50 focus:border-[#22C7B8] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={() => void handleRunAi()}
                      className="shrink-0 rounded-xl bg-[#6C4CF1] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
                    >
                      {aiLoading ? 'Editing…' : 'Enhance'}
                    </button>
                  </div>
                  {aiError && <p className="text-xs text-[#FF9A9E]">{aiError}</p>}
                  <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {QUICK_LOOK_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setEdit((prev) => ({ ...prev, ...p.patch }));
                          playPopSound();
                        }}
                        className="shrink-0 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                      >
                        {p.emoji} {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeTool === 'adjust' && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {[
                    { key: 'brightness' as const, label: 'Brightness', min: 60, max: 145 },
                    { key: 'contrast' as const, label: 'Contrast', min: 60, max: 150 },
                    { key: 'saturation' as const, label: 'Saturation', min: 0, max: 180 },
                    { key: 'warmth' as const, label: 'Warmth', min: -35, max: 45 },
                    { key: 'vignette' as const, label: 'Vignette', min: 0, max: 70 },
                  ].map((slider) => (
                    <label key={slider.key} className="flex items-center gap-3 text-xs text-white/80">
                      <span className="w-20 shrink-0">{slider.label}</span>
                      <input
                        type="range"
                        min={slider.min}
                        max={slider.max}
                        value={edit[slider.key]}
                        onChange={(e) =>
                          setEdit((prev) => ({ ...prev, [slider.key]: Number(e.target.value) }))
                        }
                        className="flex-1 accent-[#22C7B8]"
                      />
                    </label>
                  ))}
                </div>
              )}

              {activeTool === 'rotate' && isVideoMode && (
                <div className="flex items-center gap-2 py-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEdit((prev) => ({ ...prev, rotationDeg: (prev.rotationDeg + 90) % 360 }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/25"
                  >
                    <RotateCw className="h-4 w-4" /> Rotate 90°
                  </button>
                  <button
                    type="button"
                    onClick={() => setEdit((prev) => ({ ...prev, flipX: !prev.flipX }))}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/25"
                  >
                    <FlipHorizontal2 className="h-4 w-4" /> Flip
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Dedicated Non-Overlapping Crop & Rotate Panel so full photo & bottom handles stay reachable */}
      {isCropMode && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="shrink-0 rounded-t-[24px] border-t border-white/15 bg-[#151122] px-4 pt-3 pb-3 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-sm font-bold text-white">Crop &amp; Size</span>
              <span className="ml-2 text-[11px] font-semibold tabular-nums text-[#A3F5ED]">
                {Math.round(activeCrop.w * 100)}% × {Math.round(activeCrop.h * 100)}%
              </span>
              <span className="ml-1.5 text-[10px] tabular-nums text-white/55">
                ({Math.round(activeCrop.w * orientedSize.width)}×{Math.round(activeCrop.h * orientedSize.height)})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTool(null)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white hover:bg-white/25"
            >
              <Check className="h-3.5 w-3.5" />
              Done
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {ASPECT_RATIO_OPTIONS.map((opt) => {
              const active = edit.aspectRatio === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setEdit((prev) => ({
                      ...prev,
                      aspectRatio: opt.id,
                      cropRect:
                        opt.id === 'free'
                          ? prev.cropRect
                          : computeAspectCropRect(orientedSize.width, orientedSize.height, opt.id),
                    }));
                    playTapSound();
                  }}
                  className={`min-h-[36px] min-w-[54px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#22C7B8] bg-[#6C4CF1] text-white'
                      : 'border-white/15 bg-white/10 text-white/80 hover:bg-white/20'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEdit((prev) => ({
                  ...prev,
                  rotationDeg: (prev.rotationDeg + 90) % 360,
                  cropRect: FULL_CROP_RECT,
                  aspectRatio: 'original',
                }));
                playTapSound();
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Rotate 90°
            </button>
            <button
              type="button"
              onClick={() => {
                setEdit((prev) => ({
                  ...prev,
                  flipX: !prev.flipX,
                  cropRect: FULL_CROP_RECT,
                }));
                playTapSound();
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" />
              Flip
            </button>
            <button
              type="button"
              disabled={!hasCustomCrop}
              onClick={() => {
                setEdit((prev) => ({
                  ...prev,
                  cropRect: FULL_CROP_RECT,
                  aspectRatio: 'original',
                }));
                playTapSound();
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset crop
            </button>
          </div>
        </div>
      )}

      {/* Pure Black Bottom Bar matching exact Facebook Story UI */}
      <footer className="flex shrink-0 items-center justify-between gap-3 bg-black px-4 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))]">
        {hideVisibilityToggle ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white/15 px-4 text-xs font-semibold text-white hover:bg-white/25 whitespace-nowrap"
          >
            Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onChangeVisibility(visibility === 'public' ? 'friends' : 'public')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white/15 px-4 text-xs font-semibold text-white hover:bg-white/25 whitespace-nowrap"
          >
            {visibility === 'public' ? (
              <Globe className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Users className="h-4 w-4" aria-hidden="true" />
            )}
            {visibility === 'public' ? 'Public' : 'Friends'}
          </button>
        )}

        <button
          type="button"
          disabled={sharing}
          onClick={() => void handleShareClick()}
          data-testid="photo-editor-done"
          className="inline-flex min-h-[42px] min-w-[116px] items-center justify-center gap-1.5 rounded-xl bg-[#1877F2] px-6 text-sm font-bold text-white shadow-lg hover:bg-[#1567D3] disabled:opacity-60 whitespace-nowrap"
        >
          {sharing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {sharing ? 'Saving…' : shareButtonLabel || 'Share'}
        </button>
      </footer>

      {editingThumbnail && thumbnailResult && (
        <FbStoryEditor
          mode="story"
          sourceImage={thumbnailResult}
          visibility={visibility}
          shareButtonLabel="Save cover"
          hideVisibilityToggle
          onChangeVisibility={onChangeVisibility}
          onCancel={() => setEditingThumbnail(false)}
          onShare={async ({ image }) => {
            if (image) {
              setThumbnailResult(image);
              playPopSound();
            }
            setEditingThumbnail(false);
          }}
        />
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
};

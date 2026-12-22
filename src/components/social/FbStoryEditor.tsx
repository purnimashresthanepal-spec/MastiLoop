import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronLeft,
  Crop,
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
import type { PostVisibility } from '../../types';
import {
  compressImageFileToBlob,
  type ProcessedImageResult,
} from '../../services/storageMediaService';
import {
  DEFAULT_PHOTO_EDIT_STATE,
  FEATURED_BADGE_STICKERS,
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
  clampPinchSize,
  clampTextPosition,
  formatStickerBadgeLabel,
  getBadgeVisualTokens,
  getMusicTrackById,
  getPointerDistance,
  getTextFontById,
  getTextGradientById,
  isDarkHexColor,
  isTapGesture,
  renderEditedPhotoToResult,
  type PhotoEditState,
  type PhotoMusicId,
  type StickerBadgePreset,
  type StickerCategoryId,
} from '../../utils/photoEditorLogic';
import { playAmbientMusic, stopAmbientMusic } from '../../utils/ambientMusicPlayer';
import {
  cacheResolvedSongPreview,
  formatSongBadgeLabel,
  playExternalSongPreview,
  stopExternalSongPreview,
  type ExternalSongTrack,
} from '../../utils/musicSearch';
import { ViralMusicPicker } from '../photo/ViralMusicPicker';
import { playPopSound, playTapSound } from '../../utils/soundEffects';
import {
  detectVideoCodecFromBytes,
  isLikelyBlackVideoFrame,
  SOCIAL_LIMITS,
} from '../../utils/socialFeedLogic';

type StoryTool =
  | 'music'
  | 'thumbnail'
  | 'caption'
  | 'stickers'
  | 'text'
  | 'effects'
  | 'ai'
  | 'adjust'
  | 'rotate';

interface FbStoryEditorProps {
  mode?: 'story' | 'post';
  sourceImage?: ProcessedImageResult | null;
  videoSource?: { file: File; previewUrl: string } | null;
  initialCaption?: string;
  visibility: PostVisibility;
  shareButtonLabel?: string;
  hideVisibilityToggle?: boolean;
  onChangeVisibility: (next: PostVisibility) => void;
  onCancel: () => void;
  onShare: (result: {
    image?: ProcessedImageResult;
    videoFile?: File;
    thumbnailImage?: ProcessedImageResult | null;
    suggestedCaption?: string;
    musicId?: PhotoMusicId | null;
    musicLabel?: string | null;
  }) => Promise<void> | void;
}

const STORY_TOOLS: { id: StoryTool; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'music', label: 'Music', icon: Music },
  { id: 'stickers', label: 'Stickers', icon: Smile },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'effects', label: 'Effects', icon: Sparkles },
  { id: 'ai', label: 'AI Edit', icon: Wand2 },
  { id: 'adjust', label: 'Adjust', icon: SlidersHorizontal },
  { id: 'rotate', label: 'Rotate', icon: Crop },
];

const POST_PHOTO_TOOLS: { id: StoryTool; label: string; icon: React.FC<{ className?: string }> }[] =
  [
    { id: 'music', label: 'Music', icon: Music },
    { id: 'caption', label: 'Caption', icon: MessageSquareText },
    { id: 'stickers', label: 'Stickers', icon: Smile },
    { id: 'text', label: 'Text', icon: Type },
    { id: 'effects', label: 'Effects', icon: Sparkles },
    { id: 'ai', label: 'AI Edit', icon: Wand2 },
    { id: 'adjust', label: 'Adjust', icon: SlidersHorizontal },
    { id: 'rotate', label: 'Rotate', icon: Crop },
  ];

const POST_VIDEO_TOOLS: { id: StoryTool; label: string; icon: React.FC<{ className?: string }> }[] =
  [
    { id: 'music', label: 'Music', icon: Music },
    { id: 'thumbnail', label: 'Thumbnail', icon: ImageIcon },
    { id: 'caption', label: 'Caption', icon: MessageSquareText },
  ];

export const FbStoryEditor: React.FC<FbStoryEditorProps> = ({
  mode = 'story',
  sourceImage = null,
  videoSource = null,
  initialCaption = '',
  visibility,
  shareButtonLabel,
  hideVisibilityToggle = false,
  onChangeVisibility,
  onCancel,
  onShare,
}) => {
  const isPostMode = mode === 'post';
  const isVideoMode = Boolean(videoSource);
  const availableTools = isVideoMode
    ? POST_VIDEO_TOOLS
    : isPostMode
      ? POST_PHOTO_TOOLS
      : STORY_TOOLS;

  const [edit, setEdit] = useState<PhotoEditState>(DEFAULT_PHOTO_EDIT_STATE);
  const [captionText, setCaptionText] = useState(initialCaption);
  const [videoMuted, setVideoMuted] = useState(true);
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
  const retriedVideoBlobUrlRef = useRef<string | null>(null);
  const hasRetriedVideoLoadRef = useRef(false);
  const [activeTool, setActiveTool] = useState<StoryTool | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  // Music state
  const [playingMusicId, setPlayingMusicId] = useState<PhotoMusicId | null>(null);
  const [selectedExternalSong, setSelectedExternalSong] = useState<ExternalSongTrack | null>(null);
  const [playingExternalId, setPlayingExternalId] = useState<string | null>(null);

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
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stagePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const textGestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    moved: boolean;
    pinched: boolean;
  } | null>(null);
  const pinchRef = useRef<{
    target: 'text' | 'sticker';
    stickerId: string | null;
    startDist: number;
    startSize: number;
  } | null>(null);
  const draggingStickerRef = useRef<{ id: string } | null>(null);
  const [isTextActive, setIsTextActive] = useState(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      stopAmbientMusic();
      stopExternalSongPreview();
    };
  }, []);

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
    hasRetriedVideoLoadRef.current = false;
    setVideoRetryPending(false);
    setVideoReady(false);
    setVideoPaused(false);
    setVideoDecodeError(false);
    setVideoCodecInfo(null);
    setVideoErrorCode(null);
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

  const handleVideoLoadError = async (errCode: number | null) => {
    setVideoErrorCode(errCode);
    const file = videoSource?.file;
    if (!file || hasRetriedVideoLoadRef.current) {
      setVideoRetryPending(false);
      setVideoDecodeError(true);
      setVideoReady(true);
      return;
    }

    hasRetriedVideoLoadRef.current = true;
    setVideoRetryPending(true);
    try {
      // Sniff header bytes and re-wrap the File into a fresh memory-backed typed Blob.
      // Fixes Android/Samsung content:// blob permission errors and missing/wrong MIME types.
      const buffer = await file.arrayBuffer();
      const detected = detectVideoCodecFromBytes(new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 262_144)));
      setVideoCodecInfo({ codecLabel: detected.codecLabel, isHevc: detected.isHevc });
      if (detected.isHevc) {
        // Check if this browser explicitly reports it cannot decode HEVC before retrying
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
      const normalizedBlob = new Blob([buffer], {
        type: detected.containerMime || 'video/mp4',
      });
      const retryUrl = URL.createObjectURL(normalizedBlob);
      if (retriedVideoBlobUrlRef.current) {
        URL.revokeObjectURL(retriedVideoBlobUrlRef.current);
      }
      retriedVideoBlobUrlRef.current = retryUrl;
      setVideoReady(false);
      setVideoDecodeError(false);
      setActiveVideoUrl(retryUrl);
      setVideoRetryPending(false);
    } catch {
      setVideoRetryPending(false);
      setVideoDecodeError(true);
      setVideoReady(true);
    }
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
    const ok = playAmbientMusic(musicId);
    setPlayingMusicId(ok ? musicId : null);
    setEdit((prev) => ({ ...prev, musicId, musicLabel: null }));
    if (isVideoMode && ok) setVideoMuted(true);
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
      onEnded: () => setPlayingExternalId(null),
      onError: () => setPlayingExternalId(null),
    });
    setPlayingExternalId(started ? track.id : null);
    if (isVideoMode && started) setVideoMuted(true);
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
      const response = await fetch('/api/photo-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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

  const handlePointerToNormalized = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return clampTextPosition((clientX - rect.left) / rect.width, (clientY - rect.top) / rect.height);
  };

  const handlePointerToRawNormalized = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
    };
  };

  const startPinchIfPossible = () => {
    if (isVideoMode) return;
    const pts = Array.from(stagePointersRef.current.values());
    if (pts.length < 2) return;
    const dist = getPointerDistance(pts[0], pts[1]);
    if (dist <= 0) return;

    draggingStickerRef.current = null;
    if (textGestureRef.current) {
      textGestureRef.current.pinched = true;
    }

    if (selectedStickerId) {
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

    if (edit.overlayText.trim()) {
      pinchRef.current = {
        target: 'text',
        stickerId: null,
        startDist: dist,
        startSize: edit.textSize,
      };
      setIsTextActive(true);
    }
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    stagePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (stagePointersRef.current.size >= 2) {
      startPinchIfPossible();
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
      if (activePinch.target === 'sticker' && activePinch.stickerId) {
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

    if (draggingStickerRef.current && stagePointersRef.current.size === 0) {
      draggingStickerRef.current = null;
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
      : aiCaption || edit.overlayText || undefined;

    try {
      if (videoSource) {
        let finalThumb = thumbnailResult;
        if (!finalThumb && !videoDecodeError) {
          finalThumb = await captureFrameAtTime(thumbScrubTime || 0.25, { retryNonBlack: true });
        }
        await onShare({
          videoFile: videoSource.file,
          thumbnailImage: finalThumb,
          suggestedCaption: resolvedCaption,
          musicId: resolvedMusicLabel ? null : edit.musicId,
          musicLabel: resolvedMusicLabel,
        });
        return;
      }

      if (!sourceImage) return;
      let rendered = sourceImage;
      try {
        rendered = await renderEditedPhotoToResult({
          sourceDataUrl: sourceImage.previewDataUrl,
          editState: { ...edit, musicLabel: resolvedMusicLabel },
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
      });
    } catch (error) {
      setShareError(
        error instanceof Error ? error.message : 'Unable to share right now. Please try again.',
      );
    } finally {
      setSharing(false);
    }
  };

  if (!videoSource && !sourceImage) return null;

  const attachedTrack = getMusicTrackById(edit.musicId);
  const cssFilter = isVideoMode ? undefined : buildCssFilterString(edit);
  const activeTextFont = getTextFontById(edit.textFont);
  const activeTextGradient = getTextGradientById(edit.textGradient);
  const isPlayingCurrent = selectedExternalSong
    ? playingExternalId === selectedExternalSong.id
    : Boolean(attachedTrack && playingMusicId === attachedTrack.id);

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
          if (isVideoMode && !activeTool) {
            toggleEditorVideoPlayback();
          }
        }}
        className="relative flex-1 touch-none overflow-hidden rounded-b-[26px] bg-black"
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
              muted={videoMuted}
              onLoadedData={(e) => {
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
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6 text-center">
                <div className="max-w-xs space-y-2 rounded-2xl border border-white/15 bg-black/75 p-4 backdrop-blur-md">
                  <p className="text-sm font-semibold text-white">Preview unavailable on this browser</p>
                  <p className="text-xs font-medium text-[#C6B8FF]">
                    {videoCodecInfo?.codecLabel || videoSource.file.type || 'Video'} ·{' '}
                    {(videoSource.file.size / (1024 * 1024)).toFixed(1)} MB
                    {videoErrorCode ? ` (code ${videoErrorCode})` : ''}
                  </p>
                  <p className="text-xs leading-relaxed text-white/75">
                    {videoCodecInfo?.isHevc
                      ? 'This video is saved in HEVC (H.265), which Chrome cannot preview locally. Tap Share to upload — it will convert automatically to MP4.'
                      : 'This video format cannot be previewed directly here, but you can still tap Share — it will be converted automatically after upload.'}
                  </p>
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
          <img
            src={sourceImage!.previewDataUrl}
            alt={isPostMode ? 'Post preview' : 'Story preview'}
            draggable={false}
            style={{
              filter: cssFilter,
              transform: `rotate(${edit.rotationDeg}deg) scaleX(${edit.flipX ? -1 : 1})`,
            }}
            className="h-full w-full object-cover object-center select-none transition-[filter] duration-150"
          />
        )}

        {/* Warmth & Vignette subtle live overlays (photo only) */}
        {!isVideoMode && edit.warmth !== 0 && (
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
        {!isVideoMode && edit.vignette > 0 && (
          <div
            aria-hidden="true"
            style={{
              background: `radial-gradient(circle, rgba(0,0,0,0) 45%, rgba(0,0,0,${Math.min(
                0.7,
                edit.vignette / 95,
              )}) 100%)`,
            }}
            className="pointer-events-none absolute inset-0"
          />
        )}

        {/* Placed stickers (photo only) */}
        {!isVideoMode && edit.stickers.map((s) => {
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

        {/* Tap-to-edit, draggable, pinch-zoomable overlay text (photo only) */}
        {!isVideoMode && edit.overlayText.trim() && (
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
          className="absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))]"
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
                  stopAllMusic();
                  setSelectedExternalSong(null);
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
            className="absolute inset-x-0 bottom-3 z-20 flex touch-pan-x items-center gap-3 overflow-x-auto px-3.5 pb-1"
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
                  setVideoMuted((muted) => !muted);
                  playTapSound();
                }}
                aria-pressed={videoMuted}
                className="flex min-w-[54px] shrink-0 flex-col items-center gap-1.5 text-center transition-transform active:scale-95"
              >
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-black/45 text-white shadow-md backdrop-blur-sm hover:bg-black/65">
                  {videoMuted ? (
                    <VolumeX className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-5 w-5" aria-hidden="true" />
                  )}
                </span>
                <span className="text-[11px] font-medium text-white drop-shadow-sm whitespace-nowrap">
                  {videoMuted ? 'Muted' : 'Sound'}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Pop-up Tool Drawer Sheet (only visible when a tool button is tapped!) */}
        {activeTool && (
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
                    setEdit((prev) => ({ ...prev, musicId: null, musicLabel: null }));
                  }}
                />
              )}

              {activeTool === 'thumbnail' && isVideoMode && (
                <div className="space-y-3 pb-1">
                  <div className="flex items-start gap-3">
                    <div className="relative h-28 w-20 shrink-0 overflow-hidden rounded-xl border border-white/20 bg-black">
                      {thumbnailResult ? (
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

              {activeTool === 'stickers' && !isVideoMode && (
                <div className="space-y-2.5">
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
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
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {PHOTO_TEXT_FONTS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setEdit((prev) => ({ ...prev, textFont: f.id }))}
                        style={{ fontFamily: f.cssFamily }}
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                          edit.textFont === f.id
                            ? 'bg-white text-[#151122]'
                            : 'bg-white/10 text-white/80'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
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

              {activeTool === 'effects' && sourceImage && !isVideoMode && (
                <div className="flex gap-2.5 overflow-x-auto pb-1">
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
                        <img
                          src={sourceImage.previewDataUrl}
                          alt={preset.label}
                          style={{ filter: preset.cssFilter || 'none' }}
                          className="h-16 w-16 rounded-lg object-cover"
                        />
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
                  <div className="flex gap-2 overflow-x-auto pb-1">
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

              {activeTool === 'rotate' && (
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
                    Flip Horizontal
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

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

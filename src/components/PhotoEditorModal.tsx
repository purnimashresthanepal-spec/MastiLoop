import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Crop,
  Eye,
  FlipHorizontal2,
  Flower2,
  Globe,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Music,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type { PostVisibility } from '../types';
import { auth } from '../firebase';
import type { ProcessedImageResult } from '../services/storageMediaService';
import {
  AI_PROMPT_SUGGESTIONS,
  ASPECT_RATIO_OPTIONS,
  DEFAULT_PHOTO_EDIT_STATE,
  FEATURED_BADGE_STICKERS,
  FULL_CROP_RECT,
  PHOTO_FILTERS,
  PHOTO_TEXT_FONTS,
  QUICK_LOOK_PRESETS,
  STICKER_CATEGORY_TABS,
  STICKER_EMOJI_CATEGORIES,
  TEXT_COLOR_SWATCHES,
  TEXT_GRADIENTS,
  TEXT_STYLE_MODES,
  buildCssFilterString,
  clampCropRect,
  clampTextPosition,
  computeAspectCropRect,
  formatStickerBadgeLabel,
  getBadgeVisualTokens,
  getMusicTrackById,
  getTextFontById,
  getTextGradientById,
  isCropModified,
  isDarkHexColor,
  hasBeautyEdits,
  renderEditedPhotoToResult,
  type CropRect,
  type PhotoEditState,
  type PhotoFilterId,
  type PhotoMusicId,
  type StickerBadgePreset,
  type StickerCategoryId,
} from '../utils/photoEditorLogic';
import { playAmbientMusic, stopAmbientMusic } from '../utils/ambientMusicPlayer';
import {
  cacheResolvedSongPreview,
  formatSongBadgeLabel,
  playExternalSongPreview,
  stopExternalSongPreview,
  type ExternalSongTrack,
} from '../utils/musicSearch';
import { ViralMusicPicker } from './photo/ViralMusicPicker';
import { playPopSound, playTapSound } from '../utils/soundEffects';

import { BeautyPanel } from './social/BeautyPanel';

type EditorTab = 'beauty' | 'filters' | 'ai' | 'music' | 'adjust' | 'text' | 'stickers' | 'draw' | 'crop';

interface PhotoEditorModalProps {
  sourceImage: ProcessedImageResult;
  title?: string;
  applyLabel?: string;
  maxDimension?: number;
  shareBar?: {
    visibility: PostVisibility;
    onChangeVisibility: (next: PostVisibility) => void;
    shareLabel: string;
    initialTab?: EditorTab;
  };
  onCancel: () => void;
  onApply: (result: {
    image: ProcessedImageResult;
    suggestedCaption?: string;
    musicId?: PhotoMusicId | null;
    musicLabel?: string | null;
  }) => void;
}

const TABS: { id: EditorTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'beauty', label: 'Beauty', icon: Flower2 },
  { id: 'filters', label: 'Filters', icon: Sparkles },
  { id: 'ai', label: 'AI Edit', icon: Wand2 },
  { id: 'music', label: 'Music', icon: Music },
  { id: 'adjust', label: 'Adjust', icon: SlidersHorizontal },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'stickers', label: 'Stickers', icon: Smile },
  { id: 'draw', label: 'Draw', icon: PenTool },
  { id: 'crop', label: 'Crop', icon: Crop },
];

const DRAW_COLORS = ['#FFFFFF', '#FF6B70', '#FFC857', '#22C7B8', '#6C4CF1', '#201C2B'];

export const PhotoEditorModal: React.FC<PhotoEditorModalProps> = ({
  sourceImage,
  title = 'Edit photo',
  applyLabel = 'Done',
  maxDimension = 1280,
  shareBar,
  onCancel,
  onApply,
}) => {
  const [tab, setTab] = useState<EditorTab>(shareBar?.initialTab || 'filters');
  const [edit, setEdit] = useState<PhotoEditState>(DEFAULT_PHOTO_EDIT_STATE);
  const [playingMusicId, setPlayingMusicId] = useState<PhotoMusicId | null>(null);
  const [selectedExternalSong, setSelectedExternalSong] = useState<ExternalSongTrack | null>(null);
  const [playingExternalId, setPlayingExternalId] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);

  // AI Edit state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiCaption, setAiCaption] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);

  // Stickers & Crop state
  const [stickerCategory, setStickerCategory] = useState<StickerCategoryId>('featured');
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const [orientedSrc, setOrientedSrc] = useState<string>(sourceImage.previewDataUrl);
  const [orientedSize, setOrientedSize] = useState<{ width: number; height: number }>({
    width: Math.max(1, sourceImage.width || 1080),
    height: Math.max(1, sourceImage.height || 1080),
  });
  const [stageBounds, setStageBounds] = useState<{ width: number; height: number }>({
    width: 340,
    height: 360,
  });

  // Drawing, text drag, sticker drag & crop drag state
  const [drawColor, setDrawColor] = useState('#FF6B70');
  const [drawSize, setDrawSize] = useState(6);
  const drawingRef = useRef(false);
  const draggingTextRef = useRef(false);
  const textDragOffsetRef = useRef({ dx: 0, dy: 0 });
  const textPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const textPinchRef = useRef<{ startDist: number; startSize: number } | null>(null);
  const textResizeHandleRef = useRef<{
    startDist: number;
    startSize: number;
    centerX: number;
    centerY: number;
  } | null>(null);
  const [isDraggingText, setIsDraggingText] = useState(false);

  const draggingStickerRef = useRef<string | null>(null);
  const stickerDragOffsetRef = useRef({ dx: 0, dy: 0 });
  const stickerPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const stickerPinchRef = useRef<{
    stickerId: string;
    startDist: number;
    startSize: number;
    startAngle: number;
    startRotation: number;
  } | null>(null);
  const stickerResizeHandleRef = useRef<{
    stickerId: string;
    startDist: number;
    startSize: number;
    centerX: number;
    centerY: number;
  } | null>(null);

  type CropHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';
  const cropDragRef = useRef<{
    handle: CropHandle;
    startX: number;
    startY: number;
    startRect: CropRect;
  } | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const previewBoxRef = useRef<HTMLDivElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Measure available preview stage cleanly for both mobile and desktop viewports
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const padX = window.innerWidth >= 640 ? 40 : 24;
      const padY = window.innerWidth >= 640 ? 40 : 24;
      setStageBounds({
        width: Math.max(200, el.clientWidth - padX),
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
  }, []);

  // Build upright rotated/flipped preview data URL only when rotationDeg or flipX changes
  useEffect(() => {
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
  }, [sourceImage.previewDataUrl, sourceImage.width, sourceImage.height, edit.rotationDeg, edit.flipX]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      stopAmbientMusic();
      stopExternalSongPreview();
    };
  }, []);

  // Re-render live doodle overlay canvas whenever strokes change
  useEffect(() => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const stroke of edit.strokes) {
      if (stroke.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      stroke.points.forEach((pt, i) => {
        const px = pt.x * canvas.width;
        const py = pt.y * canvas.height;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }
  }, [edit.strokes]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handleDrawDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tab !== 'draw') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getNormalizedPoint(e);
    setEdit((prev) => ({
      ...prev,
      strokes: [...prev.strokes, { color: drawColor, size: drawSize, points: [pt] }],
    }));
  };

  const handleDrawMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || tab !== 'draw') return;
    const pt = getNormalizedPoint(e);
    setEdit((prev) => {
      if (prev.strokes.length === 0) return prev;
      const updated = [...prev.strokes];
      const last = updated[updated.length - 1];
      updated[updated.length - 1] = {
        ...last,
        points: [...last.points, pt],
      };
      return { ...prev, strokes: updated };
    });
  };

  const handleDrawUp = () => {
    drawingRef.current = false;
  };

  const updateTextPositionFromClientPoint = (clientX: number, clientY: number) => {
    const box = previewBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const rawX = (clientX - rect.left) / Math.max(1, rect.width);
    const rawY = (clientY - rect.top) / Math.max(1, rect.height);
    const clamped = clampTextPosition(rawX, rawY);
    const nextPos = clamped.y < 0.34 ? 'top' : clamped.y > 0.66 ? 'bottom' : 'center';
    setEdit((prev) => ({
      ...prev,
      textX: clamped.x,
      textY: clamped.y,
      textPosition: nextPos,
    }));
  };

  const handlePreviewPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tab !== 'text' || !edit.overlayText.trim()) return;
    updateTextPositionFromClientPoint(e.clientX, e.clientY);
  };

  const handleTextPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tab === 'draw') return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    textPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (textPointersRef.current.size === 2) {
      const pts = Array.from(textPointersRef.current.values());
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      textPinchRef.current = { startDist: dist, startSize: edit.textSize };
      draggingTextRef.current = false;
      return;
    }

    draggingTextRef.current = true;
    setIsDraggingText(true);
    const box = previewBoxRef.current;
    if (box) {
      const rect = box.getBoundingClientRect();
      const pointerX = (e.clientX - rect.left) / Math.max(1, rect.width);
      const pointerY = (e.clientY - rect.top) / Math.max(1, rect.height);
      textDragOffsetRef.current = {
        dx: edit.textX - pointerX,
        dy: edit.textY - pointerY,
      };
    } else {
      textDragOffsetRef.current = { dx: 0, dy: 0 };
    }
  };

  const handleTextPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!textPointersRef.current.has(e.pointerId)) return;
    e.stopPropagation();
    textPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (textPointersRef.current.size === 2 && textPinchRef.current) {
      const pts = Array.from(textPointersRef.current.values());
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const nextSize = Math.max(
        14,
        Math.min(72, Math.round(textPinchRef.current.startSize * (dist / textPinchRef.current.startDist))),
      );
      setEdit((prev) => ({ ...prev, textSize: nextSize }));
      return;
    }

    if (!draggingTextRef.current) return;
    const box = previewBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const rawX = (e.clientX - rect.left) / Math.max(1, rect.width) + textDragOffsetRef.current.dx;
    const rawY = (e.clientY - rect.top) / Math.max(1, rect.height) + textDragOffsetRef.current.dy;
    const clamped = clampTextPosition(rawX, rawY);
    const nextPos = clamped.y < 0.34 ? 'top' : clamped.y > 0.66 ? 'bottom' : 'center';
    setEdit((prev) => ({
      ...prev,
      textX: clamped.x,
      textY: clamped.y,
      textPosition: nextPos,
    }));
  };

  const handleTextPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!textPointersRef.current.has(e.pointerId)) return;
    e.stopPropagation();
    textPointersRef.current.delete(e.pointerId);
    if (textPointersRef.current.size < 2) {
      textPinchRef.current = null;
    }
    if (textPointersRef.current.size === 1) {
      const remaining = Array.from(textPointersRef.current.values())[0];
      const box = previewBoxRef.current;
      if (box) {
        const rect = box.getBoundingClientRect();
        textDragOffsetRef.current = {
          dx: edit.textX - (remaining.x - rect.left) / Math.max(1, rect.width),
          dy: edit.textY - (remaining.y - rect.top) / Math.max(1, rect.height),
        };
      }
      draggingTextRef.current = true;
      return;
    }
    draggingTextRef.current = false;
    setIsDraggingText(false);
    textDragOffsetRef.current = { dx: 0, dy: 0 };
  };

  const handleTextResizeHandleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const box = previewBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const centerX = rect.left + edit.textX * rect.width;
    const centerY = rect.top + edit.textY * rect.height;
    const startDist = Math.max(14, Math.hypot(e.clientX - centerX, e.clientY - centerY));
    textResizeHandleRef.current = {
      startDist,
      startSize: edit.textSize,
      centerX,
      centerY,
    };
  };

  const handleTextResizeHandleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = textResizeHandleRef.current;
    if (!r) return;
    e.stopPropagation();
    const dist = Math.max(14, Math.hypot(e.clientX - r.centerX, e.clientY - r.centerY));
    const nextSize = Math.max(14, Math.min(72, Math.round(r.startSize * (dist / r.startDist))));
    setEdit((prev) => ({ ...prev, textSize: nextSize }));
  };

  const handleTextResizeHandleUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!textResizeHandleRef.current) return;
    e.stopPropagation();
    textResizeHandleRef.current = null;
  };

  const stopAllMusicPreviews = () => {
    stopAmbientMusic();
    stopExternalSongPreview();
    setPlayingMusicId(null);
    setPlayingExternalId(null);
  };

  const handleToggleMusicPreview = (musicId: PhotoMusicId) => {
    if (playingMusicId === musicId) {
      stopAllMusicPreviews();
      return;
    }
    stopExternalSongPreview();
    setPlayingExternalId(null);
    setSelectedExternalSong(null);
    const ok = playAmbientMusic(musicId);
    if (ok) {
      setPlayingMusicId(musicId);
    }
    setEdit((prev) => ({ ...prev, musicId, musicLabel: null }));
  };

  const handleToggleExternalSongPreview = (track: ExternalSongTrack) => {
    if (playingExternalId === track.id) {
      stopAllMusicPreviews();
      return;
    }
    stopAmbientMusic();
    setPlayingMusicId(null);
    const label = formatSongBadgeLabel(track.title, track.artist);
    cacheResolvedSongPreview(label, track);
    setSelectedExternalSong(track);
    setEdit((prev) => ({ ...prev, musicId: null, musicLabel: label }));
    const started = playExternalSongPreview(track.previewUrl, {
      onEnded: () => setPlayingExternalId(null),
      onError: () => setPlayingExternalId(null),
    });
    setPlayingExternalId(started ? track.id : null);
  };

  const handleRunAiEnhance = async () => {
    setAiLoading(true);
    setAiError(null);
    setAiSummary(null);
    try {
      const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
      if (!idToken) {
        setAiError('Please sign in with a verified account to use AI editing.');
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
        setAiError(
          typeof payload.error === 'string'
            ? payload.error
            : 'Could not run AI edit right now.',
        );
        return;
      }

      const nextFilter =
        typeof payload.filterId === 'string'
          ? (payload.filterId as PhotoFilterId)
          : 'clarendon';
      const nextMusic =
        typeof payload.musicId === 'string'
          ? (payload.musicId as PhotoMusicId)
          : null;
      const nextSticker = typeof payload.sticker === 'string' ? payload.sticker : '';

      setEdit((prev) => ({
        ...prev,
        filterId: nextFilter,
        brightness: typeof payload.brightness === 'number' ? payload.brightness : prev.brightness,
        contrast: typeof payload.contrast === 'number' ? payload.contrast : prev.contrast,
        saturation: typeof payload.saturation === 'number' ? payload.saturation : prev.saturation,
        warmth: typeof payload.warmth === 'number' ? payload.warmth : prev.warmth,
        vignette: typeof payload.vignette === 'number' ? payload.vignette : prev.vignette,
        musicId: nextMusic || prev.musicId,
        stickers:
          nextSticker && prev.stickers.length < 6
            ? [
                ...prev.stickers,
                {
                  id: `stk-ai-${Date.now()}`,
                  emoji: nextSticker,
                  x: 0.82,
                  y: 0.2,
                  size: 46,
                },
              ]
            : prev.stickers,
      }));
      if (typeof payload.caption === 'string' && payload.caption.trim()) {
        setAiCaption(payload.caption.trim());
      }
      if (typeof payload.summary === 'string' && payload.summary.trim()) {
        setAiSummary(payload.summary.trim());
      }
      playPopSound();
    } catch {
      setAiError('Network error while contacting AI editor. Try a quick look preset below.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddSticker = (emoji: string) => {
    playPopSound();
    const count = edit.stickers.length;
    const x = 0.28 + ((count * 17) % 46) / 100;
    const y = 0.3 + ((count * 21) % 38) / 100;
    const id = `stk-${Date.now()}-${count}`;
    setEdit((prev) => ({
      ...prev,
      stickers: [
        ...prev.stickers.slice(-11),
        { id, emoji, kind: 'emoji', x, y, size: 54, rotation: 0 },
      ],
    }));
    setSelectedStickerId(id);
  };

  const handleAddBadgeSticker = (preset: StickerBadgePreset) => {
    playPopSound();
    const count = edit.stickers.length;
    const x = 0.5;
    const y = Math.min(0.78, Math.max(0.22, 0.35 + ((count % 4) - 1.5) * 0.14));
    const id = `bdg-${Date.now()}-${count}`;
    setEdit((prev) => ({
      ...prev,
      stickers: [
        ...prev.stickers.slice(-11),
        {
          id,
          emoji: preset.emoji || '',
          kind: 'badge',
          label: formatStickerBadgeLabel(preset),
          badgeStyle: preset.style,
          x,
          y,
          size: 20,
          rotation: preset.defaultRotation ?? 0,
        },
      ],
    }));
    setSelectedStickerId(id);
  };

  const handleStickerPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    stickerId: string,
    sx: number,
    sy: number,
    sSize: number,
    sRot: number,
  ) => {
    if (tab === 'draw' || tab === 'crop') return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedStickerId(stickerId);
    stickerPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (stickerPointersRef.current.size === 2) {
      const pts = Array.from(stickerPointersRef.current.values());
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const angle = (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
      stickerPinchRef.current = {
        stickerId,
        startDist: dist,
        startSize: sSize,
        startAngle: angle,
        startRotation: sRot,
      };
      draggingStickerRef.current = null;
      return;
    }

    draggingStickerRef.current = stickerId;
    const box = previewBoxRef.current;
    if (box) {
      const rect = box.getBoundingClientRect();
      const pointerX = (e.clientX - rect.left) / Math.max(1, rect.width);
      const pointerY = (e.clientY - rect.top) / Math.max(1, rect.height);
      stickerDragOffsetRef.current = { dx: sx - pointerX, dy: sy - pointerY };
    } else {
      stickerDragOffsetRef.current = { dx: 0, dy: 0 };
    }
  };

  const handleStickerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stickerPointersRef.current.has(e.pointerId)) return;
    e.stopPropagation();
    stickerPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (stickerPointersRef.current.size === 2 && stickerPinchRef.current) {
      const p = stickerPinchRef.current;
      const pts = Array.from(stickerPointersRef.current.values());
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const angle = (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
      const deltaAngle = Math.round(angle - p.startAngle);
      setEdit((prev) => ({
        ...prev,
        stickers: prev.stickers.map((s) => {
          if (s.id !== p.stickerId) return s;
          const minS = s.kind === 'badge' ? 12 : 24;
          const maxS = s.kind === 'badge' ? 46 : 140;
          const nextSize = Math.max(minS, Math.min(maxS, Math.round(p.startSize * (dist / p.startDist))));
          return { ...s, size: nextSize, rotation: p.startRotation + deltaAngle };
        }),
      }));
      return;
    }

    const activeId = draggingStickerRef.current;
    if (!activeId) return;
    const box = previewBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) + stickerDragOffsetRef.current.dx;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) + stickerDragOffsetRef.current.dy;
    const clamped = clampTextPosition(nx, ny);
    setEdit((prev) => ({
      ...prev,
      stickers: prev.stickers.map((s) =>
        s.id === activeId ? { ...s, x: clamped.x, y: clamped.y } : s,
      ),
    }));
  };

  const handleStickerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stickerPointersRef.current.has(e.pointerId)) return;
    e.stopPropagation();
    stickerPointersRef.current.delete(e.pointerId);
    if (stickerPointersRef.current.size < 2) {
      stickerPinchRef.current = null;
    }
    if (stickerPointersRef.current.size === 0) {
      draggingStickerRef.current = null;
      stickerDragOffsetRef.current = { dx: 0, dy: 0 };
    }
  };

  const handleStickerResizeHandleDown = (
    e: React.PointerEvent<HTMLDivElement>,
    stickerId: string,
    sx: number,
    sy: number,
    sSize: number,
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const box = previewBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const centerX = rect.left + sx * rect.width;
    const centerY = rect.top + sy * rect.height;
    const startDist = Math.max(14, Math.hypot(e.clientX - centerX, e.clientY - centerY));
    stickerResizeHandleRef.current = {
      stickerId,
      startDist,
      startSize: sSize,
      centerX,
      centerY,
    };
  };

  const handleStickerResizeHandleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = stickerResizeHandleRef.current;
    if (!r) return;
    e.stopPropagation();
    const dist = Math.max(14, Math.hypot(e.clientX - r.centerX, e.clientY - r.centerY));
    setEdit((prev) => ({
      ...prev,
      stickers: prev.stickers.map((s) => {
        if (s.id !== r.stickerId) return s;
        const minS = s.kind === 'badge' ? 12 : 24;
        const maxS = s.kind === 'badge' ? 46 : 140;
        return {
          ...s,
          size: Math.max(minS, Math.min(maxS, Math.round(r.startSize * (dist / r.startDist)))),
        };
      }),
    }));
  };

  const handleStickerResizeHandleUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!stickerResizeHandleRef.current) return;
    e.stopPropagation();
    stickerResizeHandleRef.current = null;
  };

  const handleCropPointerDown = (e: React.PointerEvent<HTMLElement>, handle: CropHandle) => {
    if (tab !== 'crop') return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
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

  const handleDone = async () => {
    setApplying(true);
    stopAllMusicPreviews();
    const resolvedMusicLabel = selectedExternalSong
      ? formatSongBadgeLabel(selectedExternalSong.title, selectedExternalSong.artist)
      : null;
    try {
      if (edit.overlayText.trim() && typeof document !== 'undefined' && document.fonts?.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise<void>((resolve) => setTimeout(resolve, 400)),
        ]);
      }
      const rendered = await renderEditedPhotoToResult({
        sourceDataUrl: sourceImage.previewDataUrl,
        editState: { ...edit, musicLabel: resolvedMusicLabel },
        maxDimension,
      });
      onApply({
        image: rendered,
        suggestedCaption: aiCaption || edit.overlayText || undefined,
        musicId: resolvedMusicLabel ? null : edit.musicId,
        musicLabel: resolvedMusicLabel,
      });
    } catch {
      onApply({
        image: sourceImage,
        suggestedCaption: aiCaption || undefined,
        musicId: resolvedMusicLabel ? null : edit.musicId,
        musicLabel: resolvedMusicLabel,
      });
    } finally {
      setApplying(false);
    }
  };

  const activeFilterPreset = PHOTO_FILTERS.find((f) => f.id === edit.filterId);
  const cssFilter = buildCssFilterString(edit);
  const attachedTrack = getMusicTrackById(edit.musicId);
  const activeTextFont = getTextFontById(edit.textFont);
  const selectedSticker = edit.stickers.find((s) => s.id === selectedStickerId) || null;
  const activeCrop = clampCropRect(edit.cropRect);
  const hasCustomCrop = isCropModified(activeCrop);

  const activeTextGradient = getTextGradientById(edit.textGradient);
  const textIsDark = isDarkHexColor(edit.textColor);
  const hasColorEdits =
    edit.filterId !== 'original' ||
    edit.brightness !== 100 ||
    edit.contrast !== 100 ||
    edit.saturation !== 100 ||
    edit.warmth !== 0 ||
    edit.vignette !== 0 ||
    hasBeautyEdits(edit);

  // Compute exact pixel size of the preview box so Crop & non-Crop views match export 1:1
  const activeAspect =
    tab === 'crop'
      ? orientedSize.width / Math.max(1, orientedSize.height)
      : (activeCrop.w * orientedSize.width) / Math.max(1, activeCrop.h * orientedSize.height);
  let fittedW = stageBounds.width;
  let fittedH = fittedW / Math.max(0.15, activeAspect);
  if (fittedH > stageBounds.height) {
    fittedH = stageBounds.height;
    fittedW = fittedH * activeAspect;
  }
  const boxStyle = { width: `${Math.round(fittedW)}px`, height: `${Math.round(fittedH)}px` };

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="photo-editor-modal"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        width: '100vw',
        height: '100dvh',
        overflow: 'hidden',
        backgroundColor: '#0F0C18',
        color: '#FFFFFF',
      }}
      className="fixed inset-0 z-[9999] flex h-dvh w-screen flex-col overflow-hidden bg-[#0F0C18] text-white"
    >
      {/* Top Bar */}
      <header
        style={{ backgroundColor: '#151122', borderBottom: '1px solid rgba(255,255,255,0.1)' }}
        className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#151122] px-3 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-5"
      >
        <button
          type="button"
          onClick={() => {
            stopAllMusicPreviews();
            onCancel();
          }}
          aria-label="Cancel photo editing"
          className="inline-flex h-10 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white"
        >
          <X className="h-5 w-5" aria-hidden="true" />
          <span className="hidden sm:inline">Cancel</span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <span className="font-display text-sm font-semibold sm:text-base">{title}</span>
          {hasColorEdits && (
            <button
              type="button"
              onPointerDown={() => setShowOriginal(true)}
              onPointerUp={() => setShowOriginal(false)}
              onPointerLeave={() => setShowOriginal(false)}
              onPointerCancel={() => setShowOriginal(false)}
              title="Hold to compare with original"
              aria-label="Hold to compare with original photo"
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-semibold transition-colors select-none ${
                showOriginal
                  ? 'border-[#2DD4BF] bg-[#2DD4BF]/25 text-[#A7F3D0]'
                  : 'border-white/15 bg-white/5 text-white/80 hover:bg-white/15'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{showOriginal ? 'Original' : 'Compare'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEdit(DEFAULT_PHOTO_EDIT_STATE);
              setAiSummary(null);
              setAiCaption(null);
              setSelectedStickerId(null);
              setShowOriginal(false);
              stopAllMusicPreviews();
              setSelectedExternalSong(null);
              playTapSound();
            }}
            title="Reset all edits"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 text-xs font-medium text-white/75 hover:bg-white/15"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        </div>

        {!shareBar ? (
          <button
            type="button"
            disabled={applying}
            onClick={() => void handleDone()}
            data-testid="photo-editor-done"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#6C4CF1] px-4 text-sm font-bold text-white hover:bg-[#5738DB] disabled:opacity-60"
          >
            {applying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {applying ? 'Saving…' : applyLabel}
          </button>
        ) : (
          <span className="w-10" aria-hidden="true" />
        )}
      </header>

      {/* Main Live Preview Canvas */}
      <div
        ref={stageRef}
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3 sm:p-5"
      >
        <div
          ref={previewBoxRef}
          style={boxStyle}
          onPointerDown={(e) => {
            if (tab === 'stickers') setSelectedStickerId(null);
            handlePreviewPointerDown(e);
          }}
          className={`relative shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl ${
            tab === 'text' && edit.overlayText.trim() ? 'cursor-crosshair touch-none' : ''
          }`}
        >
          {/* Image: Full oriented image during Crop tab, exact cropped slice in all other tabs */}
          {orientedSrc ? (
            <img
              src={orientedSrc}
              alt="Edited preview"
              draggable={false}
              style={
                tab === 'crop' || !hasCustomCrop
                  ? {
                      filter: showOriginal ? 'none' : cssFilter,
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                    }
                  : {
                      filter: showOriginal ? 'none' : cssFilter,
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

          {/* Beauty live preview: soft Clear Skin smoothing + radiant Skin Glow + Rosy Blush */}
          {!showOriginal && orientedSrc && (edit.beautySmooth ?? 0) > 0 && (
            <img
              src={orientedSrc}
              alt=""
              aria-hidden="true"
              draggable={false}
              style={
                tab === 'crop' || !hasCustomCrop
                  ? {
                      filter: `${cssFilter === 'none' ? '' : `${cssFilter} `}blur(${((edit.beautySmooth ?? 0) * 0.055).toFixed(1)}px)`,
                      opacity: Math.min(0.46, (edit.beautySmooth ?? 0) / 185),
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                    }
                  : {
                      filter: `${cssFilter === 'none' ? '' : `${cssFilter} `}blur(${((edit.beautySmooth ?? 0) * 0.055).toFixed(1)}px)`,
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
          {!showOriginal && (edit.beautyGlow ?? 0) > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at 50% 36%, rgba(255,240,224,${(((edit.beautyGlow ?? 0) / 100) * 0.44).toFixed(3)}) 0%, rgba(255,210,185,${(((edit.beautyGlow ?? 0) / 100) * 0.18).toFixed(3)}) 58%, rgba(255,210,185,0) 100%)`,
                mixBlendMode: 'soft-light',
              }}
            />
          )}
          {!showOriginal && (edit.beautyRosy ?? 0) > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundColor: `rgba(255,148,174,${(((edit.beautyRosy ?? 0) / 100) * 0.28).toFixed(3)})`,
                mixBlendMode: 'soft-light',
              }}
            />
          )}

          {/* Original badge while holding Compare */}
          {showOriginal && (
            <div className="pointer-events-none absolute right-3 top-3 z-20 rounded-full border border-white/25 bg-black/70 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-md">
              Original
            </div>
          )}

          {/* Filter tint layer */}
          {!showOriginal && activeFilterPreset?.tintColor && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ backgroundColor: activeFilterPreset.tintColor }}
            />
          )}

          {/* HD/4K cinematic gradient overlay */}
          {!showOriginal && activeFilterPreset?.overlayGradient && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: activeFilterPreset.overlayGradient,
                mixBlendMode: activeFilterPreset.overlayBlend ?? 'soft-light',
              }}
            />
          )}

          {/* Warmth tint layer */}
          {!showOriginal && edit.warmth !== 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundColor:
                  edit.warmth > 0
                    ? `rgba(255, 168, 76, ${Math.min(0.28, Math.abs(edit.warmth) / 120)})`
                    : `rgba(76, 165, 255, ${Math.min(0.28, Math.abs(edit.warmth) / 120)})`,
              }}
            />
          )}

          {/* Vignette overlay */}
          {!showOriginal && Math.max(edit.vignette, activeFilterPreset?.vignetteHint ?? 0) > 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle, transparent 48%, rgba(12,8,24,${Math.min(0.72, Math.max(edit.vignette, activeFilterPreset?.vignetteHint ?? 0) / 85)}) 100%)`,
              }}
            />
          )}

          {/* Freehand Drawing Canvas (hidden while cropping) */}
          {tab !== 'crop' && (
            <canvas
              ref={drawCanvasRef}
              width={600}
              height={600}
              onPointerDown={handleDrawDown}
              onPointerMove={handleDrawMove}
              onPointerUp={handleDrawUp}
              onPointerCancel={handleDrawUp}
              className={`absolute inset-0 h-full w-full ${tab === 'draw' ? 'cursor-crosshair touch-none' : 'pointer-events-none'}`}
            />
          )}

          {/* Placed Stickers (Emoji + FB-style graphic badges — draggable & selectable) */}
          {tab !== 'crop' &&
            edit.stickers.map((s) => {
              const isSelected = selectedStickerId === s.id && tab === 'stickers';
              const isBadge = s.kind === 'badge' && Boolean(s.label);
              const tokens = isBadge ? getBadgeVisualTokens(s.badgeStyle) : null;
              return (
                <div
                  key={s.id}
                  role="application"
                  aria-label={isBadge ? `${s.label} sticker` : `${s.emoji} sticker`}
                  onPointerDown={(e) =>
                    handleStickerPointerDown(e, s.id, s.x, s.y, s.size, s.rotation ?? 0)
                  }
                  onPointerMove={handleStickerPointerMove}
                  onPointerUp={handleStickerPointerUp}
                  onPointerCancel={handleStickerPointerUp}
                  style={{
                    left: `${s.x * 100}%`,
                    top: `${s.y * 100}%`,
                    transform: `translate(-50%, -50%) rotate(${s.rotation ?? 0}deg)`,
                  }}
                  className={`absolute select-none ${
                    tab === 'draw'
                      ? 'pointer-events-none'
                      : 'pointer-events-auto cursor-grab touch-none active:cursor-grabbing'
                  } ${
                    isSelected
                      ? 'rounded-2xl ring-2 ring-[#2DD4BF] ring-offset-2 ring-offset-transparent'
                      : ''
                  }`}
                >
                  {isBadge && tokens ? (
                    <span
                      style={{
                        background: tokens.cssBackground,
                        color: tokens.textColor,
                        borderColor: tokens.borderColor,
                        fontSize: `${s.size}px`,
                        padding: `${Math.round(s.size * 0.4)}px ${Math.round(s.size * 0.72)}px`,
                      }}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-extrabold tracking-wide shadow-lg backdrop-blur-sm"
                    >
                      {s.emoji && <span>{s.emoji}</span>}
                      <span>{s.label}</span>
                    </span>
                  ) : (
                    <span
                      className="block leading-none drop-shadow-md"
                      style={{ fontSize: `${s.size}px` }}
                    >
                      {s.emoji}
                    </span>
                  )}

                  {/* Corner drag handle to resize emoji/sticker with 1 finger or mouse */}
                  {isSelected && (
                    <div
                      role="slider"
                      aria-label="Drag to resize sticker"
                      aria-valuemin={s.kind === 'badge' ? 12 : 24}
                      aria-valuemax={s.kind === 'badge' ? 46 : 140}
                      aria-valuenow={s.size}
                      onPointerDown={(e) =>
                        handleStickerResizeHandleDown(e, s.id, s.x, s.y, s.size)
                      }
                      onPointerMove={handleStickerResizeHandleMove}
                      onPointerUp={handleStickerResizeHandleUp}
                      onPointerCancel={handleStickerResizeHandleUp}
                      className="keep-light-surface absolute -bottom-3 -right-3 flex h-7 w-7 cursor-nwse-resize items-center justify-center rounded-full bg-white text-[#16121F] shadow-lg ring-2 ring-[#2DD4BF] touch-none"
                    >
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                  )}
                </div>
              );
            })}

          {/* Draggable Overlay Text (supports modern gradients & clean/glass/solid/neon/outline styles) */}
          {tab !== 'crop' && edit.overlayText.trim() && (() => {
            const styleMode = edit.textStyle || (edit.textBg ? 'glass' : 'clean');
            const glowColor = activeTextGradient
              ? activeTextGradient.accentColor
              : textIsDark
                ? '#8B5CF6'
                : edit.textColor;

            const outerBg =
              styleMode === 'glass'
                ? textIsDark
                  ? 'rgba(255, 255, 255, 0.72)'
                  : 'rgba(18, 13, 30, 0.54)'
                : styleMode === 'solid'
                  ? activeTextGradient
                    ? 'rgba(18, 13, 30, 0.92)'
                    : textIsDark
                      ? 'rgba(255, 250, 242, 0.96)'
                      : 'rgba(18, 13, 30, 0.92)'
                  : 'transparent';

            const outerBorder =
              styleMode === 'glass'
                ? textIsDark
                  ? '1px solid rgba(22, 18, 31, 0.16)'
                  : '1px solid rgba(255, 255, 255, 0.34)'
                : 'none';

            return (
              <div
                role="application"
                aria-label="Drag to reposition text on photo"
                data-testid="photo-editor-text-overlay"
                onPointerDown={handleTextPointerDown}
                onPointerMove={handleTextPointerMove}
                onPointerUp={handleTextPointerUp}
                onPointerCancel={handleTextPointerUp}
                style={{
                  left: `${edit.textX * 100}%`,
                  top: `${edit.textY * 100}%`,
                  transform: 'translate(-50%, -50%)',
                  backgroundColor: outerBg,
                  border: outerBorder,
                  backdropFilter: styleMode === 'glass' ? 'blur(12px)' : undefined,
                  WebkitBackdropFilter: styleMode === 'glass' ? 'blur(12px)' : undefined,
                  padding: styleMode === 'glass' || styleMode === 'solid' ? '6px 16px' : '4px 10px',
                }}
                className={`absolute max-w-[88%] whitespace-nowrap rounded-2xl text-center select-none ${
                  styleMode === 'glass' || styleMode === 'solid' ? 'shadow-lg' : ''
                } ${
                  tab === 'draw'
                    ? 'pointer-events-none'
                    : 'pointer-events-auto cursor-grab touch-none active:cursor-grabbing'
                } ${
                  tab === 'text'
                    ? isDraggingText
                      ? 'ring-2 ring-[#2DD4BF]'
                      : 'ring-1 ring-dashed ring-white/60'
                    : ''
                }`}
              >
                <span
                  style={{
                    fontFamily: activeTextFont.cssFamily,
                    fontWeight: activeTextFont.weight,
                    fontStyle: activeTextFont.italic ? 'italic' : 'normal',
                    fontSize: `${edit.textSize}px`,
                    lineHeight: 1.15,
                    color: activeTextGradient ? 'transparent' : edit.textColor,
                    backgroundImage: activeTextGradient ? activeTextGradient.cssGradient : undefined,
                    WebkitBackgroundClip: activeTextGradient ? 'text' : undefined,
                    backgroundClip: activeTextGradient ? 'text' : undefined,
                    WebkitTextStroke:
                      styleMode === 'outline'
                        ? `${Math.max(2, Math.round(edit.textSize * 0.08))}px ${textIsDark ? '#FFFFFF' : '#120E1D'}`
                        : undefined,
                    paintOrder: styleMode === 'outline' ? 'stroke fill' : undefined,
                    textShadow:
                      styleMode === 'neon'
                        ? `0 0 10px ${glowColor}, 0 0 22px ${glowColor}`
                        : styleMode === 'clean' && !activeTextGradient
                          ? '0 2px 10px rgba(0,0,0,0.62)'
                          : 'none',
                    filter:
                      styleMode === 'clean' && activeTextGradient
                        ? 'drop-shadow(0 2px 8px rgba(0,0,0,0.55))'
                        : styleMode === 'neon' && activeTextGradient
                          ? `drop-shadow(0 0 12px ${glowColor})`
                          : undefined,
                  }}
                >
                  {edit.overlayText}
                </span>

                {/* Corner drag handle to resize text with 1 finger or mouse */}
                {tab === 'text' && (
                  <div
                    role="slider"
                    aria-label="Drag to resize text"
                    aria-valuemin={14}
                    aria-valuemax={72}
                    aria-valuenow={edit.textSize}
                    onPointerDown={handleTextResizeHandleDown}
                    onPointerMove={handleTextResizeHandleMove}
                    onPointerUp={handleTextResizeHandleUp}
                    onPointerCancel={handleTextResizeHandleUp}
                    className="keep-light-surface absolute -bottom-3 -right-3 flex h-7 w-7 cursor-nwse-resize items-center justify-center rounded-full bg-white text-[#16121F] shadow-lg ring-2 ring-[#2DD4BF] touch-none"
                  >
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                )}
              </div>
            );
          })()}

          {/* Interactive Freehand Crop Overlay */}
          {tab === 'crop' && (
            <div
              data-testid="photo-editor-crop-box"
              onPointerDown={(e) => handleCropPointerDown(e, 'move')}
              onPointerMove={handleCropPointerMove}
              onPointerUp={handleCropPointerUp}
              onPointerCancel={handleCropPointerUp}
              style={{
                left: `${activeCrop.x * 100}%`,
                top: `${activeCrop.y * 100}%`,
                width: `${activeCrop.w * 100}%`,
                height: `${activeCrop.h * 100}%`,
                boxShadow: '0 0 0 9999px rgba(10, 8, 18, 0.68)',
              }}
              className="absolute cursor-move border-2 border-white touch-none"
            >
              {/* Rule of thirds grid */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }).map((_, idx) => (
                  <div key={idx} className="border border-white/25" />
                ))}
              </div>

              {/* 4 Corner L-Handles (large mobile touch targets) */}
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

          {/* Attached Music Pill Preview (FB-style removable pill) */}
          {(selectedExternalSong || attachedTrack) && (
            <div className="absolute left-1/2 top-3 z-20 flex max-w-[90%] -translate-x-1/2 items-center gap-1 rounded-full border border-white/25 bg-black/75 py-1 pl-1.5 pr-1 text-white shadow-lg backdrop-blur-md">
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  if (selectedExternalSong) {
                    handleToggleExternalSongPreview(selectedExternalSong);
                  } else if (attachedTrack) {
                    handleToggleMusicPreview(attachedTrack.id);
                  }
                }}
                className="inline-flex min-w-0 items-center gap-2 pr-1 text-left text-xs font-semibold text-white"
              >
                {selectedExternalSong?.artworkUrl ? (
                  <img
                    src={selectedExternalSong.artworkUrl}
                    alt=""
                    className="h-6 w-6 shrink-0 rounded-full object-cover ring-1 ring-white/30"
                  />
                ) : (
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#6C4CF1]">
                    <Music className="h-3 w-3 text-white" />
                  </span>
                )}
                {(selectedExternalSong
                  ? playingExternalId === selectedExternalSong.id
                  : playingMusicId === attachedTrack?.id) ? (
                  <Pause className="h-3.5 w-3.5 shrink-0 text-[#22C7B8]" />
                ) : (
                  <Play className="h-3.5 w-3.5 shrink-0 text-[#22C7B8]" />
                )}
                <span className="truncate">
                  {selectedExternalSong
                    ? formatSongBadgeLabel(selectedExternalSong.title, selectedExternalSong.artist)
                    : attachedTrack?.title}
                </span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  stopAllMusicPreviews();
                  setSelectedExternalSong(null);
                  setEdit((prev) => ({ ...prev, musicId: null, musicLabel: null }));
                }}
                aria-label="Remove attached song"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/30"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Active Tool Panel */}
      <div
        style={{ backgroundColor: '#151122', borderTop: '1px solid rgba(255,255,255,0.1)' }}
        className="shrink-0 border-t border-white/10 bg-[#151122] px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5 space-y-3"
      >
        <div className="min-h-[116px] max-h-[30dvh] overflow-y-auto">
          {tab === 'beauty' && (
            <BeautyPanel
              edit={edit}
              previewSrc={sourceImage.previewDataUrl}
              onChange={(patch) => setEdit((prev) => ({ ...prev, ...patch }))}
              onTap={playTapSound}
            />
          )}

          {tab === 'filters' && (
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
                    className={`flex shrink-0 flex-col items-center gap-1.5 rounded-xl border p-1 transition-colors ${
                      active
                        ? 'border-[#6C4CF1] bg-[#6C4CF1]/20'
                        : 'border-white/10 bg-white/5 hover:border-white/25'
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

          {tab === 'ai' && (
            <div className="space-y-2.5">
              {/* Smart Prompt Input + CTA */}
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  maxLength={140}
                  placeholder="Describe your vibe (e.g. warm sunset film, crisp portrait)…"
                  className="min-h-[40px] flex-1 rounded-xl border border-white/15 bg-white/[0.08] px-3 text-sm text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-[#2DD4BF]"
                />
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void handleRunAiEnhance()}
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#6C4CF1] to-[#2DD4BF] px-4 text-sm font-bold text-white shadow-lg shadow-[#6C4CF1]/25 transition-opacity hover:opacity-95 disabled:opacity-60"
                >
                  {aiLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Wand2 className="h-4 w-4" />
                  )}
                  {aiLoading ? 'Styling…' : 'AI Enhance'}
                </button>
              </div>

              {/* One-tap Mood Prompt Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {AI_PROMPT_SUGGESTIONS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => {
                      setAiPrompt(chip);
                      playTapSound();
                    }}
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      aiPrompt === chip
                        ? 'border-[#2DD4BF] bg-[#2DD4BF]/20 text-[#A7F3D0]'
                        : 'border-white/10 bg-white/5 text-white/75 hover:bg-white/15'
                    }`}
                  >
                    ✦ {chip}
                  </button>
                ))}
              </div>

              {aiError && (
                <p className="rounded-xl border border-[#FF7A85]/40 bg-[#FF7A85]/15 px-3 py-2 text-xs text-[#FFC4C9]">
                  {aiError}
                </p>
              )}

              {aiSummary && (
                <div className="rounded-xl border border-[#2DD4BF]/35 bg-gradient-to-r from-[#8B5CF6]/15 to-[#2DD4BF]/15 px-3 py-2 text-xs text-[#CCFBF1] space-y-0.5">
                  <p className="font-semibold">✨ {aiSummary}</p>
                  {aiCaption && <p className="text-white/85">Caption idea: “{aiCaption}”</p>}
                </div>
              )}

              {/* Live Thumbnail AI Style Cards */}
              <div className="flex gap-2 overflow-x-auto pb-1">
                {QUICK_LOOK_PRESETS.map((p) => {
                  const active =
                    edit.filterId === p.patch.filterId &&
                    edit.brightness === p.patch.brightness &&
                    edit.contrast === p.patch.contrast;
                  const thumbFilter = buildCssFilterString({
                    filterId: p.patch.filterId || 'original',
                    brightness: p.patch.brightness ?? 100,
                    contrast: p.patch.contrast ?? 100,
                    saturation: p.patch.saturation ?? 100,
                  });
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setEdit((prev) => ({ ...prev, ...p.patch }));
                        setAiSummary(`Applied ${p.label} — ${p.tagline.toLowerCase()}.`);
                        playPopSound();
                      }}
                      className={`group flex w-[84px] shrink-0 flex-col overflow-hidden rounded-xl border text-left transition-all ${
                        active
                          ? 'border-[#2DD4BF] bg-[#2DD4BF]/15 ring-1 ring-[#2DD4BF]/60'
                          : 'border-white/10 bg-white/5 hover:border-white/30'
                      }`}
                    >
                      <div className="relative h-14 w-full overflow-hidden bg-black">
                        {sourceImage.previewDataUrl ? (
                          <img
                            src={sourceImage.previewDataUrl}
                            alt={p.label}
                            style={{ filter: thumbFilter }}
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-white/50">
                            <ImageIcon className="h-4 w-4" aria-hidden="true" />
                          </div>
                        )}
                        <span className="absolute right-1 top-1 text-[11px] drop-shadow">
                          {p.emoji}
                        </span>
                      </div>
                      <div className="px-1.5 py-1">
                        <p className="truncate text-[11px] font-bold text-white">{p.label}</p>
                        <p className="truncate text-[9px] text-white/55">{p.tagline}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'music' && (
            <ViralMusicPicker
              selectedMusicId={edit.musicId}
              selectedExternalSong={selectedExternalSong}
              playingKey={playingExternalId || playingMusicId}
              onSelectBuiltIn={(musicId) => {
                setSelectedExternalSong(null);
                setEdit((prev) => ({ ...prev, musicId, musicLabel: null }));
                if (!musicId) {
                  stopAllMusicPreviews();
                } else {
                  stopExternalSongPreview();
                  setPlayingExternalId(null);
                  playPopSound();
                }
              }}
              onToggleBuiltInPreview={handleToggleMusicPreview}
              onSelectExternal={(track) => {
                if (!track) {
                  setSelectedExternalSong(null);
                  setEdit((prev) => ({ ...prev, musicLabel: null }));
                  stopExternalSongPreview();
                  setPlayingExternalId(null);
                  return;
                }
                stopAmbientMusic();
                setPlayingMusicId(null);
                const label = formatSongBadgeLabel(track.title, track.artist);
                cacheResolvedSongPreview(label, track);
                setSelectedExternalSong(track);
                setEdit((prev) => ({
                  ...prev,
                  musicId: null,
                  musicLabel: label,
                }));
                playPopSound();
              }}
              onToggleExternalPreview={handleToggleExternalSongPreview}
              onClearAll={() => {
                stopAllMusicPreviews();
                setSelectedExternalSong(null);
                setEdit((prev) => ({ ...prev, musicId: null, musicLabel: null }));
              }}
            />
          )}

          {tab === 'adjust' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-x-5 gap-y-2 sm:grid-cols-2">
                {[
                  { key: 'brightness', label: 'Brightness', min: 60, max: 145 },
                  { key: 'contrast', label: 'Contrast', min: 60, max: 150 },
                  { key: 'saturation', label: 'Saturation', min: 0, max: 180 },
                  { key: 'warmth', label: 'Warmth', min: -35, max: 45 },
                  { key: 'vignette', label: 'Vignette', min: 0, max: 70 },
                ].map((ctrl) => (
                  <label key={ctrl.key} className="flex items-center gap-3 text-xs">
                    <span className="w-20 font-semibold text-white/80">{ctrl.label}</span>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      value={edit[ctrl.key as keyof PhotoEditState] as number}
                      onChange={(e) =>
                        setEdit((prev) => ({
                          ...prev,
                          [ctrl.key]: Number(e.target.value),
                        }))
                      }
                      className="h-2 flex-1 accent-[#6C4CF1]"
                    />
                    <span className="w-8 text-right tabular-nums text-white/60">
                      {edit[ctrl.key as keyof PhotoEditState] as number}
                    </span>
                  </label>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEdit((prev) => ({ ...prev, rotationDeg: (prev.rotationDeg + 90) % 360 }))
                  }
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold hover:bg-white/20"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  Rotate 90°
                </button>
                <button
                  type="button"
                  onClick={() => setEdit((prev) => ({ ...prev, flipX: !prev.flipX }))}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold hover:bg-white/20"
                >
                  <FlipHorizontal2 className="h-3.5 w-3.5" />
                  Flip
                </button>
              </div>
            </div>
          )}

          {tab === 'text' && (
            <div className="space-y-2.5">
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={edit.overlayText}
                  onChange={(e) => setEdit((prev) => ({ ...prev, overlayText: e.target.value }))}
                  maxLength={48}
                  placeholder="Write text, then drag or tap photo to place it…"
                  className="min-h-[40px] flex-1 rounded-xl border border-white/15 bg-white/10 px-3 text-sm text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-[#6C4CF1]"
                />
                {edit.overlayText.trim() && (
                  <p className="text-[11px] font-medium text-[#A3F5ED] sm:hidden">
                    Tap anywhere on the photo or drag the text to move it.
                  </p>
                )}
              </div>

              {/* Font Style Picker */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {PHOTO_TEXT_FONTS.map((font) => {
                  const selected = edit.textFont === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() => {
                        setEdit((prev) => ({ ...prev, textFont: font.id }));
                        playTapSound();
                      }}
                      style={{
                        fontFamily: font.cssFamily,
                        fontWeight: font.weight,
                        fontStyle: font.italic ? 'italic' : 'normal',
                      }}
                      className={`shrink-0 rounded-xl border px-3 py-1.5 text-sm leading-tight transition-colors ${
                        selected
                          ? 'border-[#22C7B8] bg-[#6C4CF1] text-white'
                          : 'border-white/15 bg-white/10 text-white/85 hover:bg-white/20'
                      }`}
                    >
                      {font.label}
                    </button>
                  );
                })}
              </div>

              {/* Modern Text Style Mode (resize & position directly on photo with fingers) */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {TEXT_STYLE_MODES.map((m) => {
                    const active = edit.textStyle === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setEdit((prev) => ({
                            ...prev,
                            textStyle: m.id,
                            textBg: m.id === 'glass' || m.id === 'solid',
                          }));
                          playTapSound();
                        }}
                        className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#2DD4BF] bg-[#2DD4BF]/20 text-[#A7F3D0]'
                            : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/15'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
                {edit.overlayText.trim() && (
                  <span className="hidden shrink-0 text-[11px] font-medium text-[#A7F3D0] sm:inline">
                    Pinch or pull corner to resize
                  </span>
                )}
              </div>

              {/* Modern Gradient & Solid Color Swatches + Custom Color Picker */}
              <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                {TEXT_GRADIENTS.map((grad) => {
                  const selected = edit.textGradient === grad.id;
                  return (
                    <button
                      key={grad.id}
                      type="button"
                      title={`${grad.label} gradient`}
                      aria-label={`${grad.label} gradient text color`}
                      onClick={() => {
                        setEdit((prev) => ({
                          ...prev,
                          textGradient: grad.id,
                          textColor: '#FFFFFF',
                        }));
                        playTapSound();
                      }}
                      style={{ backgroundImage: grad.cssGradient }}
                      className={`flex h-7 shrink-0 items-center rounded-full border-2 px-2.5 text-[10px] font-bold text-white shadow ${
                        selected ? 'border-white scale-105 ring-2 ring-[#2DD4BF]' : 'border-white/25'
                      }`}
                    >
                      {grad.label}
                    </button>
                  );
                })}

                <div className="mx-0.5 h-5 w-px shrink-0 bg-white/15" />

                {TEXT_COLOR_SWATCHES.map((color) => {
                  const selected = !edit.textGradient && edit.textColor.toUpperCase() === color.toUpperCase();
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() =>
                        setEdit((prev) => ({
                          ...prev,
                          textGradient: null,
                          textColor: color,
                        }))
                      }
                      aria-label={`Text color ${color}`}
                      style={{ backgroundColor: color }}
                      className={`h-7 w-7 shrink-0 rounded-full border-2 transition-transform ${
                        selected ? 'border-[#2DD4BF] scale-110' : 'border-white/30'
                      }`}
                    />
                  );
                })}

                <label
                  title="Pick any custom color"
                  className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-white/40"
                  style={{
                    background:
                      'conic-gradient(#FF7A85, #FBBF24, #A3E635, #2DD4BF, #38BDF8, #8B5CF6, #F472B6, #FF7A85)',
                  }}
                >
                  <input
                    type="color"
                    aria-label="Custom text color"
                    value={edit.textColor}
                    onChange={(e) =>
                      setEdit((prev) => ({
                        ...prev,
                        textGradient: null,
                        textColor: e.target.value,
                      }))
                    }
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'stickers' && (
            <div className="space-y-2.5">
              {/* Sticker Category Tabs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {STICKER_CATEGORY_TABS.map((cat) => {
                  const active = stickerCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setStickerCategory(cat.id);
                        playTapSound();
                      }}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[#22C7B8] bg-[#6C4CF1] text-white'
                          : 'border-white/10 bg-white/5 text-white/75 hover:bg-white/15'
                      }`}
                    >
                      <span>{cat.emoji}</span>
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Selected Sticker Controls (resize directly on photo with pinch or corner handle) */}
              {selectedSticker && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2DD4BF]/40 bg-[#2DD4BF]/10 px-2.5 py-1.5">
                  <span className="text-[11px] font-medium text-[#A7F3D0]">
                    Pinch or pull corner to resize
                  </span>
                  <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setEdit((prev) => ({
                        ...prev,
                        stickers: prev.stickers.map((s) =>
                          s.id === selectedSticker.id
                            ? { ...s, rotation: (s.rotation ?? 0) - 15 }
                            : s,
                        ),
                      }))
                    }
                    className="rounded-lg bg-white/15 px-2 py-1 text-[11px] font-bold text-white hover:bg-white/25"
                  >
                    ↺ 15°
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEdit((prev) => ({
                        ...prev,
                        stickers: prev.stickers.map((s) =>
                          s.id === selectedSticker.id
                            ? { ...s, rotation: (s.rotation ?? 0) + 15 }
                            : s,
                        ),
                      }))
                    }
                    className="rounded-lg bg-white/15 px-2 py-1 text-[11px] font-bold text-white hover:bg-white/25"
                  >
                    ↻ 15°
                  </button>
                  <button
                    type="button"
                    aria-label="Remove selected sticker"
                    onClick={() => {
                      setEdit((prev) => ({
                        ...prev,
                        stickers: prev.stickers.filter((s) => s.id !== selectedSticker.id),
                      }));
                      setSelectedStickerId(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FF6B70]/25 px-2 py-1 text-[11px] font-semibold text-[#FFB5B8]"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                  </div>
                </div>
              )}

              {/* Sticker Picker Grid */}
              {stickerCategory === 'featured' ? (
                <div className="flex flex-wrap gap-2">
                  {FEATURED_BADGE_STICKERS.map((preset) => {
                    const tokens = getBadgeVisualTokens(preset.style);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleAddBadgeSticker(preset)}
                        style={{
                          background: tokens.cssBackground,
                          color: tokens.textColor,
                          borderColor: tokens.borderColor,
                        }}
                        className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-extrabold tracking-wide shadow transition-transform hover:scale-105"
                      >
                        {preset.emoji && <span>{preset.emoji}</span>}
                        <span>{formatStickerBadgeLabel(preset)}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {STICKER_EMOJI_CATEGORIES[stickerCategory].map((emoji, idx) => (
                    <button
                      key={`${stickerCategory}-${idx}-${emoji}`}
                      type="button"
                      onClick={() => handleAddSticker(emoji)}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-2xl transition-transform hover:scale-110 hover:bg-white/15"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}

              {edit.stickers.length > 0 && (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] text-white/55">
                    Tap or drag any sticker on the photo
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEdit((prev) => ({ ...prev, stickers: prev.stickers.slice(0, -1) }));
                        setSelectedStickerId(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-semibold hover:bg-white/20"
                    >
                      <Undo2 className="h-3 w-3" />
                      Undo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEdit((prev) => ({ ...prev, stickers: [] }));
                        setSelectedStickerId(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#FF6B70]/20 px-2.5 py-1 text-xs font-semibold text-[#FF9A9E]"
                    >
                      <Trash2 className="h-3 w-3" />
                      Clear
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'draw' && (
            <div className="space-y-3">
              <p className="text-xs text-white/70">Draw directly on the photo above with your finger or mouse.</p>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {DRAW_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setDrawColor(color)}
                      aria-label={`Brush color ${color}`}
                      style={{ backgroundColor: color }}
                      className={`h-8 w-8 rounded-full border-2 ${
                        drawColor === color ? 'border-[#22C7B8] scale-110' : 'border-white/30'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={2}
                    max={18}
                    value={drawSize}
                    onChange={(e) => setDrawSize(Number(e.target.value))}
                    className="w-20 accent-[#6C4CF1]"
                  />
                  <button
                    type="button"
                    disabled={edit.strokes.length === 0}
                    onClick={() =>
                      setEdit((prev) => ({ ...prev, strokes: prev.strokes.slice(0, -1) }))
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold disabled:opacity-40"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    Undo
                  </button>
                  <button
                    type="button"
                    disabled={edit.strokes.length === 0}
                    onClick={() => setEdit((prev) => ({ ...prev, strokes: [] }))}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#FF6B70]/20 px-2.5 py-1.5 text-xs font-semibold text-[#FF9A9E] disabled:opacity-40"
                  >
                    Clear
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'crop' && (
            <div className="space-y-2.5 py-1">
              <div className="flex items-center justify-between text-[11px] text-white/70">
                <span>Drag corners, edges, or inside box to crop freely</span>
                <span className="tabular-nums font-semibold text-[#A3F5ED]">
                  {Math.round(activeCrop.w * 100)}% × {Math.round(activeCrop.h * 100)}%
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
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
                              : computeAspectCropRect(
                                  orientedSize.width,
                                  orientedSize.height,
                                  opt.id,
                                ),
                        }));
                        playTapSound();
                      }}
                      className={`min-h-[38px] min-w-[64px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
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
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold hover:bg-white/20"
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
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold hover:bg-white/20"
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
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold hover:bg-white/20 disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset crop
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Tool Selector Tabs (FB-style circular icons in shareBar mode) */}
        <nav
          aria-label="Photo editing tools"
          className="flex gap-2 overflow-x-auto border-t border-white/10 pt-2.5 pb-0.5"
        >
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            if (shareBar) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    playTapSound();
                  }}
                  aria-pressed={active}
                  className="flex min-w-[58px] shrink-0 flex-col items-center gap-1 text-[11px] font-semibold transition-transform active:scale-95"
                >
                  <span
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors ${
                      active
                        ? 'border-[#22C7B8] bg-[#6C4CF1] text-white shadow-md'
                        : 'border-white/15 bg-white/12 text-white/90 hover:bg-white/20'
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className={active ? 'text-white' : 'text-white/75'}>{item.label}</span>
                </button>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  playTapSound();
                }}
                aria-pressed={active}
                className={`flex min-w-[64px] shrink-0 flex-col items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#6C4CF1] text-white'
                    : 'text-white/70 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* FB-style bottom Share bar when creating a Story directly */}
        {shareBar && (
          <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shareBar.onChangeVisibility('public')}
                aria-pressed={shareBar.visibility === 'public'}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  shareBar.visibility === 'public'
                    ? 'border-white/40 bg-white/20 text-white'
                    : 'border-white/15 bg-white/5 text-white/70 hover:bg-white/10'
                }`}
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                Public
              </button>
              <button
                type="button"
                onClick={() => shareBar.onChangeVisibility('friends')}
                aria-pressed={shareBar.visibility === 'friends'}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  shareBar.visibility === 'friends'
                    ? 'border-white/40 bg-white/20 text-white'
                    : 'border-white/15 bg-white/5 text-white/70 hover:bg-white/10'
                }`}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                Friends
              </button>
            </div>
            <button
              type="button"
              disabled={applying}
              onClick={() => void handleDone()}
              data-testid="photo-editor-done"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#1877F2] px-6 text-sm font-bold text-white shadow-lg hover:bg-[#1567D3] disabled:opacity-60 whitespace-nowrap"
            >
              {applying ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {applying ? 'Sharing…' : shareBar.shareLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ImagePlus,
  Layers,
  Loader2,
  Minus,
  Move,
  Palette,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  compressImageFileToBlob,
  type ProcessedImageResult,
} from '../../services/storageMediaService';
import {
  MEDIA_LIMITS,
  validateImageFileCandidate,
} from '../../utils/mediaUploadLogic';
import {
  COLLAGE_BACKGROUNDS,
  COLLAGE_CANVAS_HEIGHT,
  COLLAGE_CANVAS_WIDTH,
  DEFAULT_SLOT_TRANSFORM,
  MAX_STORY_COLLAGE_PHOTOS,
  clampFreeformTransform,
  clampSlotTransform,
  computeFreeformCanvasRect,
  computeSlotImageDrawRect,
  getDefaultFreeformTransform,
  getLayoutsForPhotoCount,
  type CollageBackgroundOption,
  type CollageSlotTransform,
  type FreeformPhotoTransform,
} from '../../utils/storyCollageLogic';

interface StoryCollageModalProps {
  initialImages: ProcessedImageResult[];
  onDone: (result: ProcessedImageResult) => void;
  onCancel: () => void;
}

const FREEFORM_LAYOUT_ID = 'freeform';

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode one of the selected photos.'));
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function paintCanvasBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  bg: CollageBackgroundOption,
) {
  if (bg.kind === 'gradient' && bg.colors.length >= 2) {
    const grad = ctx.createLinearGradient(0, 0, w * 0.65, h);
    if (bg.colors.length === 2) {
      grad.addColorStop(0, bg.colors[0]);
      grad.addColorStop(1, bg.colors[1]);
    } else {
      bg.colors.forEach((col, i) => {
        grad.addColorStop(i / (bg.colors.length - 1), col);
      });
    }
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = bg.colors[0] ?? '#0B0914';
  }
  ctx.fillRect(0, 0, w, h);
}

export const StoryCollageModal: React.FC<StoryCollageModalProps> = ({
  initialImages,
  onDone,
  onCancel,
}) => {
  const [images, setImages] = useState<ProcessedImageResult[]>(() =>
    initialImages.slice(0, MAX_STORY_COLLAGE_PHOTOS),
  );
  const [transforms, setTransforms] = useState<CollageSlotTransform[]>(() =>
    initialImages.slice(0, MAX_STORY_COLLAGE_PHOTOS).map(() => ({ ...DEFAULT_SLOT_TRANSFORM })),
  );
  const [freeformTransforms, setFreeformTransforms] = useState<FreeformPhotoTransform[]>(() => {
    const list = initialImages.slice(0, MAX_STORY_COLLAGE_PHOTOS);
    return list.map((_, idx) => getDefaultFreeformTransform(idx, list.length));
  });
  const [naturalSizes, setNaturalSizes] = useState<Record<number, { w: number; h: number }>>({});
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [layoutId, setLayoutId] = useState<string>(FREEFORM_LAYOUT_ID);
  const [gapPx, setGapPx] = useState<number>(4);
  const [selectedBg, setSelectedBg] = useState<CollageBackgroundOption>(COLLAGE_BACKGROUNDS[0]);
  const [customHex, setCustomHex] = useState<string>('#6C4CF1');
  const [showBgPicker, setShowBgPicker] = useState<boolean>(true);
  const [addingMore, setAddingMore] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const colorInputRef = useRef<HTMLInputElement | null>(null);

  const pointerMapRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gridGestureRef = useRef<{
    slotIndex: number;
    startX: number;
    startY: number;
    startDist: number;
    startTransform: CollageSlotTransform;
    slotW: number;
    slotH: number;
  } | null>(null);

  const freeGestureRef = useRef<{
    photoIndex: number;
    startX: number;
    startY: number;
    startDist: number;
    startAngle: number;
    startTransform: FreeformPhotoTransform;
    canvasW: number;
    canvasH: number;
  } | null>(null);

  const isFreeform = layoutId === FREEFORM_LAYOUT_ID;

  const availableLayouts = useMemo(
    () => getLayoutsForPhotoCount(images.length),
    [images.length],
  );

  const activeLayout = useMemo(
    () => availableLayouts.find((l) => l.id === layoutId) ?? availableLayouts[0],
    [availableLayouts, layoutId],
  );

  useEffect(() => {
    if (layoutId !== FREEFORM_LAYOUT_ID && !availableLayouts.some((l) => l.id === layoutId)) {
      setLayoutId(availableLayouts[0].id);
    }
  }, [availableLayouts, layoutId]);

  useEffect(() => {
    if (selectedIndex >= images.length && images.length > 0) {
      setSelectedIndex(images.length - 1);
    }
  }, [selectedIndex, images.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exporting) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exporting, onCancel]);

  if (typeof document === 'undefined' || images.length === 0) return null;

  const activeGridTransform = transforms[selectedIndex] ?? DEFAULT_SLOT_TRANSFORM;
  const activeFreeTransform =
    freeformTransforms[selectedIndex] ?? getDefaultFreeformTransform(selectedIndex, images.length);

  const updateSlotTransform = (
    idx: number,
    updater: (prev: CollageSlotTransform) => CollageSlotTransform,
  ) => {
    setTransforms((prev) =>
      prev.map((item, i) => (i === idx ? clampSlotTransform(updater(item)) : item)),
    );
  };

  const updateFreeTransform = (
    idx: number,
    updater: (prev: FreeformPhotoTransform) => FreeformPhotoTransform,
  ) => {
    setFreeformTransforms((prev) =>
      prev.map((item, i) => (i === idx ? clampFreeformTransform(updater(item)) : item)),
    );
  };

  const bringPhotoToFront = (idx: number) => {
    setFreeformTransforms((prev) => {
      const maxZ = prev.reduce((acc, item) => Math.max(acc, item.zIndex), 1);
      const current = prev[idx];
      if (!current || current.zIndex === maxZ) return prev;
      return prev.map((item, i) => (i === idx ? { ...item, zIndex: maxZ + 1 } : item));
    });
  };

  // --- Grid slot gestures ---
  const handleSlotPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    slotIndex: number,
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setSelectedIndex(slotIndex);

    const rect = e.currentTarget.getBoundingClientRect();
    pointerMapRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const points = Array.from(pointerMapRef.current.values());
    const startTransform = transforms[slotIndex] ?? DEFAULT_SLOT_TRANSFORM;
    if (points.length === 1) {
      gridGestureRef.current = {
        slotIndex,
        startX: points[0].x,
        startY: points[0].y,
        startDist: 0,
        startTransform: { ...startTransform },
        slotW: Math.max(1, rect.width),
        slotH: Math.max(1, rect.height),
      };
    } else if (points.length >= 2) {
      const dist = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
      const midX = (points[0].x + points[1].x) / 2;
      const midY = (points[0].y + points[1].y) / 2;
      gridGestureRef.current = {
        slotIndex,
        startX: midX,
        startY: midY,
        startDist: Math.max(12, dist),
        startTransform: { ...startTransform },
        slotW: Math.max(1, rect.width),
        slotH: Math.max(1, rect.height),
      };
    }
  };

  const handleSlotPointerMove = (
    e: React.PointerEvent<HTMLDivElement>,
    slotIndex: number,
  ) => {
    if (!pointerMapRef.current.has(e.pointerId)) return;
    pointerMapRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gesture = gridGestureRef.current;
    if (!gesture || gesture.slotIndex !== slotIndex) return;

    const points = Array.from(pointerMapRef.current.values());
    if (points.length === 1) {
      const dx = (points[0].x - gesture.startX) / gesture.slotW;
      const dy = (points[0].y - gesture.startY) / gesture.slotH;
      updateSlotTransform(slotIndex, () => ({
        scale: gesture.startTransform.scale,
        offsetX: gesture.startTransform.offsetX + dx,
        offsetY: gesture.startTransform.offsetY + dy,
      }));
    } else if (points.length >= 2) {
      const dist = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
      const midX = (points[0].x + points[1].x) / 2;
      const midY = (points[0].y + points[1].y) / 2;
      const scaleFactor = gesture.startDist > 0 ? dist / gesture.startDist : 1;
      const dx = (midX - gesture.startX) / gesture.slotW;
      const dy = (midY - gesture.startY) / gesture.slotH;
      updateSlotTransform(slotIndex, () => ({
        scale: gesture.startTransform.scale * scaleFactor,
        offsetX: gesture.startTransform.offsetX + dx,
        offsetY: gesture.startTransform.offsetY + dy,
      }));
    }
  };

  const handleSlotPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerMapRef.current.delete(e.pointerId);
    if (pointerMapRef.current.size === 0) {
      gridGestureRef.current = null;
    } else if (pointerMapRef.current.size === 1 && gridGestureRef.current) {
      const remaining = Array.from(pointerMapRef.current.values())[0];
      const idx = gridGestureRef.current.slotIndex;
      gridGestureRef.current = {
        ...gridGestureRef.current,
        startX: remaining.x,
        startY: remaining.y,
        startDist: 0,
        startTransform: { ...(transforms[idx] ?? DEFAULT_SLOT_TRANSFORM) },
      };
    }
  };

  // --- Freeform photo gestures (drag anywhere, 2-finger pinch + rotate) ---
  const handleFreePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    photoIndex: number,
  ) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setSelectedIndex(photoIndex);
    bringPhotoToFront(photoIndex);

    const canvasRect = canvasRef.current?.getBoundingClientRect();
    const canvasW = Math.max(1, canvasRect?.width ?? 300);
    const canvasH = Math.max(1, canvasRect?.height ?? 533);

    pointerMapRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const points = Array.from(pointerMapRef.current.values());
    const startTransform =
      freeformTransforms[photoIndex] ?? getDefaultFreeformTransform(photoIndex, images.length);

    if (points.length === 1) {
      freeGestureRef.current = {
        photoIndex,
        startX: points[0].x,
        startY: points[0].y,
        startDist: 0,
        startAngle: 0,
        startTransform: { ...startTransform },
        canvasW,
        canvasH,
      };
    } else if (points.length >= 2) {
      const dist = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
      const angle = (Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x) * 180) / Math.PI;
      const midX = (points[0].x + points[1].x) / 2;
      const midY = (points[0].y + points[1].y) / 2;
      freeGestureRef.current = {
        photoIndex,
        startX: midX,
        startY: midY,
        startDist: Math.max(12, dist),
        startAngle: angle,
        startTransform: { ...startTransform },
        canvasW,
        canvasH,
      };
    }
  };

  const handleFreePointerMove = (
    e: React.PointerEvent<HTMLDivElement>,
    photoIndex: number,
  ) => {
    if (!pointerMapRef.current.has(e.pointerId)) return;
    pointerMapRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gesture = freeGestureRef.current;
    if (!gesture || gesture.photoIndex !== photoIndex) return;

    const points = Array.from(pointerMapRef.current.values());
    if (points.length === 1) {
      const dx = (points[0].x - gesture.startX) / gesture.canvasW;
      const dy = (points[0].y - gesture.startY) / gesture.canvasH;
      updateFreeTransform(photoIndex, (prev) => ({
        ...prev,
        x: gesture.startTransform.x + dx,
        y: gesture.startTransform.y + dy,
        scale: gesture.startTransform.scale,
        rotation: gesture.startTransform.rotation,
      }));
    } else if (points.length >= 2) {
      const dist = Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
      const angle = (Math.atan2(points[1].y - points[0].y, points[1].x - points[0].x) * 180) / Math.PI;
      const midX = (points[0].x + points[1].x) / 2;
      const midY = (points[0].y + points[1].y) / 2;
      const scaleFactor = gesture.startDist > 0 ? dist / gesture.startDist : 1;
      const dAngle = angle - gesture.startAngle;
      const dx = (midX - gesture.startX) / gesture.canvasW;
      const dy = (midY - gesture.startY) / gesture.canvasH;
      updateFreeTransform(photoIndex, (prev) => ({
        ...prev,
        x: gesture.startTransform.x + dx,
        y: gesture.startTransform.y + dy,
        scale: gesture.startTransform.scale * scaleFactor,
        rotation: gesture.startTransform.rotation + dAngle,
      }));
    }
  };

  const handleFreePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerMapRef.current.delete(e.pointerId);
    if (pointerMapRef.current.size === 0) {
      freeGestureRef.current = null;
    } else if (pointerMapRef.current.size === 1 && freeGestureRef.current) {
      const remaining = Array.from(pointerMapRef.current.values())[0];
      const idx = freeGestureRef.current.photoIndex;
      freeGestureRef.current = {
        ...freeGestureRef.current,
        startX: remaining.x,
        startY: remaining.y,
        startDist: 0,
        startAngle: 0,
        startTransform: {
          ...(freeformTransforms[idx] ?? getDefaultFreeformTransform(idx, images.length)),
        },
      };
    }
  };

  const handleAddPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (files.length === 0) return;
    const remaining = MAX_STORY_COLLAGE_PHOTOS - images.length;
    if (remaining <= 0) return;

    setError(null);
    setAddingMore(true);
    try {
      const nextImgs: ProcessedImageResult[] = [];
      for (const file of files) {
        if (nextImgs.length >= remaining) break;
        const check = validateImageFileCandidate(file);
        if (!check.valid) continue;
        try {
          const compressed = await compressImageFileToBlob(file, MEDIA_LIMITS.STATUS_MAX_DIM);
          nextImgs.push(compressed);
        } catch {
          // Skip unreadable file
        }
      }
      if (nextImgs.length > 0) {
        const startCount = images.length;
        const totalAfter = Math.min(MAX_STORY_COLLAGE_PHOTOS, startCount + nextImgs.length);
        setImages((prev) => [...prev, ...nextImgs].slice(0, MAX_STORY_COLLAGE_PHOTOS));
        setTransforms((prev) =>
          [...prev, ...nextImgs.map(() => ({ ...DEFAULT_SLOT_TRANSFORM }))].slice(
            0,
            MAX_STORY_COLLAGE_PHOTOS,
          ),
        );
        setFreeformTransforms((prev) => {
          const maxZ = prev.reduce((acc, item) => Math.max(acc, item.zIndex), 1);
          const added = nextImgs.map((_, i) => ({
            ...getDefaultFreeformTransform(startCount + i, totalAfter),
            x: 0.5 + (i % 2 === 0 ? -0.08 : 0.08),
            y: 0.5 + (i % 2 === 0 ? -0.05 : 0.06),
            zIndex: maxZ + i + 1,
          }));
          return [...prev, ...added].slice(0, MAX_STORY_COLLAGE_PHOTOS);
        });
        setSelectedIndex(Math.min(MAX_STORY_COLLAGE_PHOTOS - 1, totalAfter - 1));
      }
    } finally {
      setAddingMore(false);
    }
  };

  const handleRemovePhoto = (idx: number) => {
    if (images.length <= 2) {
      const remaining = images.filter((_, i) => i !== idx);
      if (remaining[0]) {
        onDone(remaining[0]);
      } else {
        onCancel();
      }
      return;
    }
    setImages((prev) => prev.filter((_, i) => i !== idx));
    setTransforms((prev) => prev.filter((_, i) => i !== idx));
    setFreeformTransforms((prev) => prev.filter((_, i) => i !== idx));
    setNaturalSizes((prev) => {
      const next: Record<number, { w: number; h: number }> = {};
      Object.entries(prev).forEach(([k, val]) => {
        const n = Number(k);
        if (n < idx) next[n] = val;
        else if (n > idx) next[n - 1] = val;
      });
      return next;
    });
  };

  const handleSelectCustomColor = (hex: string) => {
    setCustomHex(hex);
    setSelectedBg({
      id: 'custom',
      label: 'Custom',
      kind: 'solid',
      css: hex,
      colors: [hex],
    });
  };

  const handleExport = async () => {
    if (exporting) return;
    setError(null);
    setExporting(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = COLLAGE_CANVAS_WIDTH;
      canvas.height = COLLAGE_CANVAS_HEIGHT;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is not available in this browser.');

      paintCanvasBackground(ctx, COLLAGE_CANVAS_WIDTH, COLLAGE_CANVAS_HEIGHT, selectedBg);

      if (isFreeform) {
        // Sort by zIndex so overlapping order matches screen exactly
        const ordered = images
          .map((imgItem, idx) => ({
            imgItem,
            idx,
            transform: clampFreeformTransform(
              freeformTransforms[idx] ?? getDefaultFreeformTransform(idx, images.length),
            ),
          }))
          .sort((a, b) => a.transform.zIndex - b.transform.zIndex);

        const borderPx = gapPx === 0 ? 0 : gapPx === 4 ? 10 : 20;
        const cornerRadius = gapPx === 0 ? 22 : 28;

        for (const item of ordered) {
          if (!item.imgItem?.previewDataUrl) continue;
          const imgEl = await loadImageElement(item.imgItem.previewDataUrl);
          const { cx, cy, w, h } = computeFreeformCanvasRect({
            canvasW: COLLAGE_CANVAS_WIDTH,
            canvasH: COLLAGE_CANVAS_HEIGHT,
            naturalW: imgEl.naturalWidth || item.imgItem.width || 1000,
            naturalH: imgEl.naturalHeight || item.imgItem.height || 1000,
            transform: item.transform,
          });

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate((item.transform.rotation * Math.PI) / 180);

          // Subtle shadow for depth
          ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
          ctx.shadowBlur = 32;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 12;

          if (borderPx > 0) {
            ctx.fillStyle = '#FFFFFF';
            drawRoundedRectPath(
              ctx,
              -w / 2 - borderPx,
              -h / 2 - borderPx,
              w + borderPx * 2,
              h + borderPx * 2,
              cornerRadius + borderPx * 0.4,
            );
            ctx.fill();
            ctx.shadowColor = 'transparent';
          }

          drawRoundedRectPath(ctx, -w / 2, -h / 2, w, h, cornerRadius);
          ctx.clip();
          ctx.shadowColor = 'transparent';
          ctx.drawImage(imgEl, -w / 2, -h / 2, w, h);
          ctx.restore();
        }
      } else {
        const scaledGap = gapPx * 4;
        const cornerRadius = gapPx > 0 ? gapPx * 4.5 : 0;

        for (let i = 0; i < activeLayout.slots.length; i += 1) {
          const slot = activeLayout.slots[i];
          const imgItem = images[i];
          if (!imgItem?.previewDataUrl) continue;

          const sx = slot.x * COLLAGE_CANVAS_WIDTH + scaledGap / 2;
          const sy = slot.y * COLLAGE_CANVAS_HEIGHT + scaledGap / 2;
          const sw = Math.max(10, slot.w * COLLAGE_CANVAS_WIDTH - scaledGap);
          const sh = Math.max(10, slot.h * COLLAGE_CANVAS_HEIGHT - scaledGap);

          const imgEl = await loadImageElement(imgItem.previewDataUrl);
          const drawRect = computeSlotImageDrawRect({
            slotW: sw,
            slotH: sh,
            naturalW: imgEl.naturalWidth || imgItem.width || sw,
            naturalH: imgEl.naturalHeight || imgItem.height || sh,
            transform: transforms[i] ?? DEFAULT_SLOT_TRANSFORM,
          });

          ctx.save();
          drawRoundedRectPath(ctx, sx, sy, sw, sh, cornerRadius);
          ctx.clip();
          ctx.fillStyle = '#141020';
          ctx.fillRect(sx, sy, sw, sh);
          ctx.drawImage(
            imgEl,
            sx + drawRect.dx,
            sy + drawRect.dy,
            drawRect.dw,
            drawRect.dh,
          );
          ctx.restore();
        }
      }

      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Could not export collage image.'))),
          'image/jpeg',
          0.88,
        );
      });

      onDone({
        blob,
        previewDataUrl: dataUrl,
        width: COLLAGE_CANVAS_WIDTH,
        height: COLLAGE_CANVAS_HEIGHT,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create story collage.');
      setExporting(false);
    }
  };

  const freeBorderCssPx = gapPx === 0 ? 0 : gapPx === 4 ? 3 : 6;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create story collage frame"
      data-testid="story-collage-modal"
      className="fixed inset-0 z-[110] flex flex-col bg-[#08060F] text-white"
    >
      {/* Top bar */}
      <div className="flex shrink-0 items-center justify-between px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={exporting}
          aria-label="Close collage editor"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-50"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="text-center">
          <p className="text-sm font-bold leading-tight">
            {isFreeform ? 'Freestyle Story' : 'Story Frame'}
          </p>
          <p className="text-[11px] text-white/60">
            {isFreeform ? 'Drag, pinch & rotate anywhere' : 'Drag or pinch any photo to fit'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleExport()}
          disabled={exporting || addingMore}
          data-testid="story-collage-next-button"
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#6C4CF1] px-4 text-xs font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60"
        >
          {exporting ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Saving…
            </>
          ) : (
            'Next'
          )}
        </button>
      </div>

      {/* 9:16 Interactive Collage Canvas */}
      <div className="flex min-h-0 flex-1 items-center justify-center px-3 py-1">
        <div
          ref={canvasRef}
          style={{ background: selectedBg.css }}
          className="relative aspect-[9/16] h-full max-h-full max-w-full overflow-hidden rounded-2xl shadow-2xl"
          data-testid="story-collage-canvas"
        >
          {isFreeform
            ? images.map((imgItem, idx) => {
                const isSelected = idx === selectedIndex;
                const t = clampFreeformTransform(
                  freeformTransforms[idx] ?? getDefaultFreeformTransform(idx, images.length),
                );
                const nat = naturalSizes[idx];
                const natW = nat?.w || imgItem?.width || 1000;
                const natH = nat?.h || imgItem?.height || 1000;
                const { w, h } = computeFreeformCanvasRect({
                  canvasW: COLLAGE_CANVAS_WIDTH,
                  canvasH: COLLAGE_CANVAS_HEIGHT,
                  naturalW: natW,
                  naturalH: natH,
                  transform: t,
                });
                const widthPct = (w / COLLAGE_CANVAS_WIDTH) * 100;
                const aspectRatio = `${Math.max(1, w)} / ${Math.max(1, h)}`;

                return (
                  <div
                    key={`free-${idx}`}
                    onPointerDown={(e) => handleFreePointerDown(e, idx)}
                    onPointerMove={(e) => handleFreePointerMove(e, idx)}
                    onPointerUp={handleFreePointerUp}
                    onPointerCancel={handleFreePointerUp}
                    onWheel={(e) => {
                      e.preventDefault();
                      setSelectedIndex(idx);
                      const delta = e.deltaY < 0 ? 0.06 : -0.06;
                      updateFreeTransform(idx, (prev) => ({
                        ...prev,
                        scale: prev.scale + delta,
                      }));
                    }}
                    style={{
                      left: `${t.x * 100}%`,
                      top: `${t.y * 100}%`,
                      width: `${widthPct}%`,
                      aspectRatio,
                      zIndex: t.zIndex,
                      transform: `translate(-50%, -50%) rotate(${t.rotation}deg)`,
                      padding: freeBorderCssPx > 0 ? `${freeBorderCssPx}px` : undefined,
                      backgroundColor: freeBorderCssPx > 0 ? '#FFFFFF' : undefined,
                    }}
                    className={`absolute touch-none select-none cursor-grab active:cursor-grabbing rounded-xl shadow-[0_8px_22px_rgba(0,0,0,0.38)] transition-shadow ${
                      isSelected ? 'ring-2 ring-[#6C4CF1] ring-offset-1 ring-offset-transparent' : ''
                    }`}
                  >
                    <div className="relative h-full w-full overflow-hidden rounded-[9px] bg-[#141020]">
                      {imgItem?.previewDataUrl ? (
                        <img
                          src={imgItem.previewDataUrl}
                          alt=""
                          draggable={false}
                          onLoad={(e) => {
                            const el = e.currentTarget;
                            if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                              setNaturalSizes((prev) => ({
                                ...prev,
                                [idx]: { w: el.naturalWidth, h: el.naturalHeight },
                              }));
                            }
                          }}
                          className="pointer-events-none h-full w-full select-none object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-white/40">
                          <ImagePlus className="h-6 w-6" aria-hidden="true" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            : activeLayout.slots.map((slot, idx) => {
                const imgItem = images[idx];
                const isSelected = idx === selectedIndex;
                const transform = clampSlotTransform(transforms[idx] ?? DEFAULT_SLOT_TRANSFORM);
                const nat = naturalSizes[idx];
                const natW = nat?.w || imgItem?.width || 100;
                const natH = nat?.h || imgItem?.height || 100;
                const slotRatio = (slot.w * 9) / (slot.h * 16);
                const imgRatio = natW / natH;
                const coverWidthPct = imgRatio > slotRatio ? (imgRatio / slotRatio) * 100 : 100;
                const coverHeightPct = imgRatio > slotRatio ? 100 : (slotRatio / imgRatio) * 100;

                return (
                  <div
                    key={`${idx}-${activeLayout.id}`}
                    onPointerDown={(e) => handleSlotPointerDown(e, idx)}
                    onPointerMove={(e) => handleSlotPointerMove(e, idx)}
                    onPointerUp={handleSlotPointerUp}
                    onPointerCancel={handleSlotPointerUp}
                    onWheel={(e) => {
                      e.preventDefault();
                      setSelectedIndex(idx);
                      const delta = e.deltaY < 0 ? 0.1 : -0.1;
                      updateSlotTransform(idx, (prev) => ({
                        ...prev,
                        scale: prev.scale + delta,
                      }));
                    }}
                    style={{
                      left: `${slot.x * 100}%`,
                      top: `${slot.y * 100}%`,
                      width: `${slot.w * 100}%`,
                      height: `${slot.h * 100}%`,
                      padding: `${gapPx}px`,
                    }}
                    className="absolute touch-none select-none cursor-grab active:cursor-grabbing"
                  >
                    <div
                      className={`relative h-full w-full overflow-hidden bg-[#141020] ${
                        gapPx > 0 ? 'rounded-xl' : ''
                      } ${isSelected ? 'ring-2 ring-[#6C4CF1] ring-inset' : ''}`}
                    >
                      {imgItem?.previewDataUrl ? (
                        <div
                          style={{
                            position: 'absolute',
                            inset: 0,
                            transform: `translate(${transform.offsetX * 100}%, ${transform.offsetY * 100}%)`,
                          }}
                          className="pointer-events-none"
                        >
                          <img
                            src={imgItem.previewDataUrl}
                            alt=""
                            draggable={false}
                            onLoad={(e) => {
                              const el = e.currentTarget;
                              if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                                setNaturalSizes((prev) => ({
                                  ...prev,
                                  [idx]: { w: el.naturalWidth, h: el.naturalHeight },
                                }));
                              }
                            }}
                            style={{
                              position: 'absolute',
                              left: '50%',
                              top: '50%',
                              width: `${coverWidthPct}%`,
                              height: `${coverHeightPct}%`,
                              maxWidth: 'none',
                              maxHeight: 'none',
                              transform: `translate(-50%, -50%) scale(${transform.scale})`,
                              transformOrigin: 'center center',
                            }}
                            className="pointer-events-none select-none"
                          />
                        </div>
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-white/40">
                          <ImagePlus className="h-6 w-6" aria-hidden="true" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="shrink-0 space-y-2 border-t border-white/10 bg-[#110D1C] px-3 pt-2 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
        {error && (
          <p role="alert" className="rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs text-rose-200">
            {error}
          </p>
        )}

        {/* Selected photo size + rotate + layer + reset + remove */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              if (isFreeform) {
                updateFreeTransform(selectedIndex, (p) => ({ ...p, scale: p.scale - 0.08 }));
              } else {
                updateSlotTransform(selectedIndex, (p) => ({ ...p, scale: p.scale - 0.15 }));
              }
            }}
            aria-label="Make selected photo smaller"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <input
            type="range"
            min={isFreeform ? 0.24 : 0.6}
            max={isFreeform ? 1.2 : 3.5}
            step={0.02}
            value={
              isFreeform
                ? Math.min(1.2, Math.max(0.24, activeFreeTransform.scale))
                : Math.min(3.5, Math.max(0.6, activeGridTransform.scale))
            }
            onChange={(e) => {
              const val = Number(e.target.value);
              if (isFreeform) {
                updateFreeTransform(selectedIndex, (p) => ({ ...p, scale: val }));
              } else {
                updateSlotTransform(selectedIndex, (p) => ({ ...p, scale: val }));
              }
            }}
            aria-label="Resize selected photo"
            className="h-1.5 flex-1 accent-[#6C4CF1]"
          />
          <button
            type="button"
            onClick={() => {
              if (isFreeform) {
                updateFreeTransform(selectedIndex, (p) => ({ ...p, scale: p.scale + 0.08 }));
              } else {
                updateSlotTransform(selectedIndex, (p) => ({ ...p, scale: p.scale + 0.15 }));
              }
            }}
            aria-label="Make selected photo bigger"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>

          {isFreeform && (
            <>
              <button
                type="button"
                onClick={() =>
                  updateFreeTransform(selectedIndex, (p) => ({
                    ...p,
                    rotation: p.rotation - 15,
                  }))
                }
                aria-label="Rotate left"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateFreeTransform(selectedIndex, (p) => ({
                    ...p,
                    rotation: p.rotation + 15,
                  }))
                }
                aria-label="Rotate right"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => bringPhotoToFront(selectedIndex)}
                aria-label="Bring photo to front"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/90 hover:bg-white/20"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          )}

          {!isFreeform && (
            <button
              type="button"
              onClick={() =>
                updateSlotTransform(selectedIndex, () => ({ ...DEFAULT_SLOT_TRANSFORM }))
              }
              aria-label="Reset selected photo position"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/85 hover:bg-white/20"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => handleRemovePhoto(selectedIndex)}
            aria-label="Remove selected photo"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-rose-300 hover:bg-rose-500/25"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Layout mode strip: Free + Grid frames + Add */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setLayoutId(FREEFORM_LAYOUT_ID)}
            data-testid="story-collage-freeform-btn"
            className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
              isFreeform
                ? 'border-[#6C4CF1] bg-[#6C4CF1]/25 text-white'
                : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
            }`}
          >
            <Move className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Free</span>
          </button>

          {availableLayouts.map((layout) => {
            const active = layout.id === layoutId;
            return (
              <button
                key={layout.id}
                type="button"
                onClick={() => setLayoutId(layout.id)}
                className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                  active
                    ? 'border-[#6C4CF1] bg-[#6C4CF1]/25 text-white'
                    : 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
                }`}
              >
                <svg viewBox="0 0 18 28" className="h-5 w-3.5 shrink-0" aria-hidden="true">
                  {layout.slots.map((s, si) => (
                    <rect
                      key={si}
                      x={s.x * 18 + 0.7}
                      y={s.y * 28 + 0.7}
                      width={Math.max(1, s.w * 18 - 1.4)}
                      height={Math.max(1, s.h * 28 - 1.4)}
                      rx={1.5}
                      fill="currentColor"
                      opacity={active ? 1 : 0.7}
                    />
                  ))}
                </svg>
                <span>{layout.label}</span>
              </button>
            );
          })}

          {images.length < MAX_STORY_COLLAGE_PHOTOS && (
            <>
              <button
                type="button"
                onClick={() => addInputRef.current?.click()}
                disabled={addingMore}
                className="flex shrink-0 items-center gap-1 rounded-xl border border-dashed border-white/30 bg-white/5 px-2.5 py-1.5 text-[11px] font-semibold text-white/90 hover:bg-white/15 disabled:opacity-50"
              >
                {addingMore ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Add
              </button>
              <input
                ref={addInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => void handleAddPhotos(e)}
              />
            </>
          )}
        </div>

        {/* Rich Background Color & Gradient picker */}
        {showBgPicker && (
          <div className="flex items-center gap-2 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {/* Custom color wheel picker */}
            <button
              type="button"
              onClick={() => colorInputRef.current?.click()}
              aria-label="Pick custom background color"
              title="Custom color"
              style={{
                background:
                  selectedBg.id === 'custom'
                    ? selectedBg.css
                    : 'conic-gradient(#FF4D79, #FFB800, #1EC99E, #259BFF, #6C4CF1, #FF4D79)',
              }}
              className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition ${
                selectedBg.id === 'custom' ? 'border-white scale-110' : 'border-white/40'
              }`}
            >
              <Palette className="h-3.5 w-3.5 text-white drop-shadow" aria-hidden="true" />
            </button>
            <input
              ref={colorInputRef}
              type="color"
              value={customHex}
              onChange={(e) => handleSelectCustomColor(e.target.value)}
              className="sr-only"
              aria-label="Custom background color picker"
            />

            {COLLAGE_BACKGROUNDS.map((opt) => {
              const active = selectedBg.id === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedBg(opt)}
                  aria-label={`Background ${opt.label}`}
                  title={opt.label}
                  style={{ background: opt.css }}
                  className={`h-7 w-7 shrink-0 rounded-full border-2 transition ${
                    active ? 'border-white ring-2 ring-[#6C4CF1] scale-110' : 'border-white/30'
                  }`}
                />
              );
            })}
          </div>
        )}

        {/* Border/Gap + BG toggle + Arrange Reset */}
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1">
            {[0, 4, 8].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGapPx(g)}
                className={`rounded-full px-2.5 py-1 font-semibold transition ${
                  gapPx === g ? 'bg-white text-[#120E1D]' : 'bg-white/10 text-white/75'
                }`}
              >
                {isFreeform
                  ? g === 0
                    ? 'No border'
                    : g === 4
                      ? 'Thin'
                      : 'Frame'
                  : g === 0
                    ? 'No gap'
                    : g === 4
                      ? 'Thin'
                      : 'Wide'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {isFreeform && (
              <button
                type="button"
                onClick={() =>
                  setFreeformTransforms(
                    images.map((_, idx) => getDefaultFreeformTransform(idx, images.length)),
                  )
                }
                className="rounded-full bg-white/10 px-2.5 py-1 font-semibold text-white/80 hover:bg-white/20"
              >
                Reset all
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowBgPicker((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold transition ${
                showBgPicker ? 'bg-[#6C4CF1]/30 text-white' : 'bg-white/10 text-white/75'
              }`}
            >
              <span
                className="h-3 w-3 rounded-full border border-white/60"
                style={{ background: selectedBg.css }}
                aria-hidden="true"
              />
              BG Color
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};

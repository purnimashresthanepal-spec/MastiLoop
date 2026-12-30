import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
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
  COLLAGE_CANVAS_HEIGHT,
  COLLAGE_CANVAS_WIDTH,
  DEFAULT_SLOT_TRANSFORM,
  MAX_STORY_COLLAGE_PHOTOS,
  clampSlotTransform,
  computeSlotImageDrawRect,
  getLayoutsForPhotoCount,
  type CollageSlotTransform,
} from '../../utils/storyCollageLogic';

interface StoryCollageModalProps {
  initialImages: ProcessedImageResult[];
  onDone: (result: ProcessedImageResult) => void;
  onCancel: () => void;
}

const FRAME_BG_OPTIONS = [
  { id: 'black', label: 'Dark', value: '#0B0914' },
  { id: 'white', label: 'White', value: '#FFFFFF' },
  { id: 'lavender', label: 'Soft', value: '#EAE4FF' },
] as const;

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
  const [naturalSizes, setNaturalSizes] = useState<Record<number, { w: number; h: number }>>({});
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [layoutId, setLayoutId] = useState<string>(() => {
    const first = getLayoutsForPhotoCount(initialImages.length)[0];
    return first.id;
  });
  const [gapPx, setGapPx] = useState<number>(4);
  const [bgColor, setBgColor] = useState<string>('#0B0914');
  const [addingMore, setAddingMore] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addInputRef = useRef<HTMLInputElement | null>(null);
  const pointerMapRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    slotIndex: number;
    startX: number;
    startY: number;
    startDist: number;
    startTransform: CollageSlotTransform;
    slotW: number;
    slotH: number;
  } | null>(null);

  const availableLayouts = useMemo(
    () => getLayoutsForPhotoCount(images.length),
    [images.length],
  );

  const activeLayout = useMemo(
    () => availableLayouts.find((l) => l.id === layoutId) ?? availableLayouts[0],
    [availableLayouts, layoutId],
  );

  useEffect(() => {
    if (!availableLayouts.some((l) => l.id === layoutId)) {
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

  const activeTransform = transforms[selectedIndex] ?? DEFAULT_SLOT_TRANSFORM;

  const updateSlotTransform = (
    idx: number,
    updater: (prev: CollageSlotTransform) => CollageSlotTransform,
  ) => {
    setTransforms((prev) =>
      prev.map((item, i) => (i === idx ? clampSlotTransform(updater(item)) : item)),
    );
  };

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
      gestureRef.current = {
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
      gestureRef.current = {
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
    const gesture = gestureRef.current;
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
      gestureRef.current = null;
    } else if (pointerMapRef.current.size === 1 && gestureRef.current) {
      const remaining = Array.from(pointerMapRef.current.values())[0];
      const idx = gestureRef.current.slotIndex;
      gestureRef.current = {
        ...gestureRef.current,
        startX: remaining.x,
        startY: remaining.y,
        startDist: 0,
        startTransform: { ...(transforms[idx] ?? DEFAULT_SLOT_TRANSFORM) },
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
        setImages((prev) => [...prev, ...nextImgs].slice(0, MAX_STORY_COLLAGE_PHOTOS));
        setTransforms((prev) =>
          [...prev, ...nextImgs.map(() => ({ ...DEFAULT_SLOT_TRANSFORM }))].slice(
            0,
            MAX_STORY_COLLAGE_PHOTOS,
          ),
        );
      }
    } finally {
      setAddingMore(false);
    }
  };

  const handleRemoveSlot = (idx: number) => {
    if (images.length <= 2) {
      // Fall back to single-image editor cleanly if only 1 photo remains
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

      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, COLLAGE_CANVAS_WIDTH, COLLAGE_CANVAS_HEIGHT);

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
          <p className="text-sm font-bold leading-tight">Story Frame</p>
          <p className="text-[11px] text-white/60">Drag or pinch any photo to fit</p>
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
          style={{ backgroundColor: bgColor }}
          className="relative aspect-[9/16] h-full max-h-full max-w-full overflow-hidden rounded-2xl shadow-2xl"
          data-testid="story-collage-canvas"
        >
          {activeLayout.slots.map((slot, idx) => {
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

      {/* Bottom Controls: Zoom/Reset for selected slot + Layout Picker + Gap/Bg */}
      <div className="shrink-0 space-y-2.5 bg-[#110D1C] px-3 pt-2.5 pb-[max(0.85rem,env(safe-area-inset-bottom))] border-t border-white/10">
        {error && (
          <p role="alert" className="rounded-xl bg-rose-500/20 px-3 py-1.5 text-xs text-rose-200">
            {error}
          </p>
        )}

        {/* Selected photo zoom & quick actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              updateSlotTransform(selectedIndex, (p) => ({ ...p, scale: p.scale - 0.15 }))
            }
            aria-label="Zoom out selected photo"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <input
            type="range"
            min={0.6}
            max={3.5}
            step={0.02}
            value={Math.min(3.5, Math.max(0.6, activeTransform.scale))}
            onChange={(e) =>
              updateSlotTransform(selectedIndex, (p) => ({
                ...p,
                scale: Number(e.target.value),
              }))
            }
            aria-label="Resize selected photo"
            className="h-1.5 flex-1 accent-[#6C4CF1]"
          />
          <button
            type="button"
            onClick={() =>
              updateSlotTransform(selectedIndex, (p) => ({ ...p, scale: p.scale + 0.15 }))
            }
            aria-label="Zoom in selected photo"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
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
          <button
            type="button"
            onClick={() => handleRemoveSlot(selectedIndex)}
            aria-label="Remove selected photo"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-rose-300 hover:bg-rose-500/25"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Layout frames + add photo */}
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {availableLayouts.map((layout) => {
            const active = layout.id === activeLayout.id;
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
                <svg
                  viewBox="0 0 18 28"
                  className="h-5 w-3.5 shrink-0"
                  aria-hidden="true"
                >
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

        {/* Border gap & frame background */}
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
                {g === 0 ? 'No gap' : g === 4 ? 'Thin' : 'Wide'}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {FRAME_BG_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBgColor(opt.value)}
                aria-label={`Frame background ${opt.label}`}
                style={{ backgroundColor: opt.value }}
                className={`h-6 w-6 rounded-full border-2 transition ${
                  bgColor === opt.value ? 'border-[#6C4CF1] scale-110' : 'border-white/30'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { Move, RotateCcw, X, ZoomIn } from 'lucide-react';
import {
  compressImageFileToBlob,
  cropImageFileToBlob,
  loadImageElementFromFile,
  type ProcessedImageResult,
} from '../services/storageMediaService';
import {
  computeCropSourceRect,
  MEDIA_LIMITS,
  validateImageFileCandidate,
  type CropPreset,
} from '../utils/mediaUploadLogic';

interface ImageCropModalProps {
  file: File;
  preset: CropPreset;
  onCancel: () => void;
  onConfirm: (result: ProcessedImageResult) => Promise<void> | void;
}

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  file,
  preset,
  onCancel,
  onConfirm,
}) => {
  const isAvatar = preset === 'avatar';
  const aspectWidth = isAvatar ? 1 : 3;
  const aspectHeight = isAvatar ? 1 : 1;
  const outputWidth = isAvatar ? MEDIA_LIMITS.AVATAR_SIZE : MEDIA_LIMITS.COVER_WIDTH;
  const outputHeight = isAvatar ? MEDIA_LIMITS.AVATAR_SIZE : MEDIA_LIMITS.COVER_HEIGHT;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImageRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);

  const [ready, setReady] = useState(false);
  const [directFallback, setDirectFallback] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    let urlToRevoke = '';
    setReady(false);
    setDirectFallback(false);
    setLoadError(null);

    void loadImageElementFromFile(file)
      .then(({ image, objectUrl }) => {
        if (!active) {
          if (objectUrl) URL.revokeObjectURL(objectUrl);
          return;
        }
        urlToRevoke = objectUrl;
        loadedImageRef.current = image;
        setReady(true);
      })
      .catch((error) => {
        if (!active) return;
        if (validateImageFileCandidate(file).valid) {
          setDirectFallback(true);
          setReady(true);
          return;
        }
        setLoadError(error instanceof Error ? error.message : 'Unable to open image.');
      });

    return () => {
      active = false;
      loadedImageRef.current = null;
      if (urlToRevoke) {
        URL.revokeObjectURL(urlToRevoke);
      }
    };
  }, [file]);

  useEffect(() => {
    const img = loadedImageRef.current;
    const canvas = canvasRef.current;
    if (!ready || !img || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const previewW = isAvatar ? 288 : 540;
    const previewH = isAvatar ? 288 : 180;
    canvas.width = previewW;
    canvas.height = previewH;

    const rect = computeCropSourceRect({
      naturalWidth: img.naturalWidth || img.width,
      naturalHeight: img.naturalHeight || img.height,
      aspectWidth,
      aspectHeight,
      zoom,
      offsetXPercent: offsetX,
      offsetYPercent: offsetY,
    });

    ctx.fillStyle = '#F3F0FF';
    ctx.fillRect(0, 0, previewW, previewH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      img,
      rect.sx,
      rect.sy,
      rect.sWidth,
      rect.sHeight,
      0,
      0,
      previewW,
      previewH,
    );
  }, [aspectHeight, aspectWidth, isAvatar, offsetX, offsetY, ready, zoom]);

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStartRef.current = {
      x: event.clientX,
      y: event.clientY,
      startX: offsetX,
      startY: offsetY,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current) return;
    const dx = event.clientX - dragStartRef.current.x;
    const dy = event.clientY - dragStartRef.current.y;
    const nextX = Math.max(-50, Math.min(50, Math.round(dragStartRef.current.startX + dx * 0.4)));
    const nextY = Math.max(-50, Math.min(50, Math.round(dragStartRef.current.startY + dy * 0.4)));
    setOffsetX(nextX);
    setOffsetY(nextY);
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  const handleApply = async () => {
    setBusy(true);
    setLoadError(null);
    try {
      const result = directFallback
        ? await compressImageFileToBlob(file, Math.max(outputWidth, outputHeight))
        : await cropImageFileToBlob({
            file,
            aspectWidth,
            aspectHeight,
            outputWidth,
            outputHeight,
            zoom,
            offsetXPercent: offsetX,
            offsetYPercent: offsetY,
          });
      await onConfirm(result);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to save cropped photo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#201C2B]/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crop-modal-title"
    >
      <div className="w-full max-w-lg rounded-[24px] border border-[#E7E3F3] bg-white p-5 shadow-2xl sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 id="crop-modal-title" className="font-display text-lg font-semibold text-[#201C2B]">
              {isAvatar ? 'Adjust profile photo' : 'Adjust cover photo'}
            </h2>
            <p className="text-xs text-[#716D7D]">
              Drag to reposition or zoom in before saving. Images are compressed automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close crop dialog"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loadError ? (
          <div className="rounded-2xl border border-[#F5C5C7] bg-[#FFF4F4] p-4 text-sm text-[#9E262B]" role="alert">
            {loadError}
          </div>
        ) : directFallback ? (
          <div className="rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC] p-5 text-center text-sm text-[#524E5E]">
            Preview isn&apos;t supported for this image format in your browser, but it can still be uploaded and auto-converted cleanly.
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <div
              className={`relative overflow-hidden border-2 border-[#6C4CF1]/40 bg-[#F3F0FF] shadow-inner ${
                isAvatar ? 'h-56 w-56 rounded-full' : 'aspect-[3/1] w-full rounded-2xl'
              }`}
            >
              {!ready && (
                <div className="absolute inset-0 animate-pulse bg-[#E7E3F3]" />
              )}
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
                aria-label={isAvatar ? 'Circular avatar crop preview' : 'Wide cover crop preview'}
              />
            </div>

            <div className="w-full space-y-3 rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC] p-4">
              <div className="flex items-center gap-3">
                <ZoomIn className="h-4 w-4 shrink-0 text-[#6C4CF1]" aria-hidden="true" />
                <label htmlFor="crop-zoom" className="w-20 text-xs font-semibold text-[#201C2B]">
                  Zoom
                </label>
                <input
                  id="crop-zoom"
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="flex-1 accent-[#6C4CF1]"
                />
                <span className="w-10 text-right text-xs font-medium text-[#716D7D] tabular-nums">
                  {zoom.toFixed(1)}x
                </span>
              </div>

              <div className="flex items-center gap-3">
                <Move className="h-4 w-4 shrink-0 text-[#6C4CF1]" aria-hidden="true" />
                <label htmlFor="crop-offset-y" className="w-20 text-xs font-semibold text-[#201C2B]">
                  Vertical
                </label>
                <input
                  id="crop-offset-y"
                  type="range"
                  min={-50}
                  max={50}
                  step={1}
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                  className="flex-1 accent-[#6C4CF1]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setOffsetX(0);
                    setOffsetY(0);
                  }}
                  aria-label="Reset crop position"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#DDD7EE] bg-white px-2 text-xs font-semibold text-[#524E5E] hover:bg-[#F3F0FF]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 border-t border-[#EFEBF9] pt-4">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="min-h-[44px] rounded-xl border border-[#DDD7EE] bg-white px-4 text-sm font-semibold text-[#201C2B] hover:bg-[#F8F7FC]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleApply()}
            disabled={!ready || busy || Boolean(loadError)}
            data-testid="crop-modal-confirm"
            className="min-h-[44px] rounded-xl bg-[#6C4CF1] px-5 text-sm font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60"
          >
            {busy ? 'Saving photo…' : 'Use this photo'}
          </button>
        </div>
      </div>
    </div>
  );
};

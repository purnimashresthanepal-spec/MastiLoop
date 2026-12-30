import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Globe, ImagePlus, Loader2, Users, X } from 'lucide-react';
import type { PostVisibility } from '../../types';
import type { ProcessedImageResult } from '../../services/storageMediaService';
import { SOCIAL_LIMITS } from '../../utils/socialFeedLogic';

interface MultiPhotoComposerModalProps {
  images: ProcessedImageResult[];
  initialCaption: string;
  initialVisibility: PostVisibility;
  onAddMoreFiles: (files: File[]) => Promise<void>;
  onRemoveAt: (index: number) => void;
  onPublish: (params: { caption: string; visibility: PostVisibility }) => Promise<void>;
  onCancel: () => void;
}

export const MultiPhotoComposerModal: React.FC<MultiPhotoComposerModalProps> = ({
  images,
  initialCaption,
  initialVisibility,
  onAddMoreFiles,
  onRemoveAt,
  onPublish,
  onCancel,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedPreviewMap, setFailedPreviewMap] = useState<Record<number, boolean>>({});
  const [caption, setCaption] = useState(initialCaption);
  const [visibility, setVisibility] = useState<PostVisibility>(initialVisibility);
  const [submitting, setSubmitting] = useState(false);
  const [addingMore, setAddingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addMoreInputRef = useRef<HTMLInputElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ active: boolean; startX: number; startScrollLeft: number }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
  });

  useEffect(() => {
    if (activeIndex >= images.length && images.length > 0) {
      setActiveIndex(images.length - 1);
    }
  }, [activeIndex, images.length]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel, submitting]);

  if (typeof document === 'undefined' || images.length === 0) return null;

  const canAddMore = images.length < SOCIAL_LIMITS.MAX_POST_PHOTOS;

  const scrollToSlide = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(images.length - 1, nextIdx));
    setActiveIndex(clamped);
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
  };

  const handleScrollerScroll = () => {
    const el = scrollerRef.current;
    if (!el || el.clientWidth <= 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeIndex && idx >= 0 && idx < images.length) {
      setActiveIndex(idx);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !scrollerRef.current) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: scrollerRef.current.scrollLeft,
    };
    scrollerRef.current.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || !scrollerRef.current) return;
    const dx = e.clientX - dragStateRef.current.startX;
    scrollerRef.current.scrollLeft = dragStateRef.current.startScrollLeft - dx;
  };

  const handlePointerEnd = () => {
    dragStateRef.current.active = false;
  };

  const handleAddFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (files.length === 0) return;
    setError(null);
    setAddingMore(true);
    try {
      await onAddMoreFiles(files);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add selected photos.');
    } finally {
      setAddingMore(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || images.length === 0) return;
    setError(null);
    setSubmitting(true);
    try {
      await onPublish({
        caption: caption.trim().slice(0, SOCIAL_LIMITS.POST_CAPTION_MAX),
        visibility,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish post. Please try again.');
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create multi-photo post"
      data-testid="multi-photo-composer-modal"
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onCancel();
      }}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-[#EFEBF9] px-4 py-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            aria-label="Close multi-photo composer"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#524E5E] hover:bg-[#F3F0FF] disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="text-sm font-bold text-[#201C2B]">
            {images.length} {images.length === 1 ? 'photo' : 'photos'}
          </span>
          <button
            type="submit"
            disabled={submitting || addingMore}
            data-testid="multi-photo-submit-button"
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#6C4CF1] px-4 text-xs font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Posting…
              </>
            ) : (
              'Post'
            )}
          </button>
        </div>

        <div className="overflow-y-auto p-3 sm:p-4 space-y-3">
          {/* Swipeable photo preview (no arrows) */}
          <div className="relative overflow-hidden rounded-2xl bg-[#120E1D]">
            <div
              ref={scrollerRef}
              onScroll={handleScrollerScroll}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              onPointerLeave={handlePointerEnd}
              className="flex w-full snap-x snap-mandatory overflow-x-auto scroll-smooth touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden cursor-grab active:cursor-grabbing"
              data-testid="multi-photo-swipe-track"
            >
              {images.map((img, idx) => {
                const canRender = Boolean(img.previewDataUrl) && !failedPreviewMap[idx];
                return (
                  <div
                    key={`${img.previewDataUrl.slice(-20)}-${idx}`}
                    className="flex aspect-[4/3] w-full shrink-0 snap-center items-center justify-center bg-[#120E1D]"
                  >
                    {canRender ? (
                      <img
                        src={img.previewDataUrl}
                        alt=""
                        draggable={false}
                        onError={() =>
                          setFailedPreviewMap((prev) => ({ ...prev, [idx]: true }))
                        }
                        className="h-full w-full object-contain select-none"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-white/70 px-4 text-center">
                        <ImagePlus className="h-8 w-8" aria-hidden="true" />
                        <span className="text-xs font-medium">
                          Ready to upload
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full bg-black/60 px-2.5 py-0.5 text-[11px] font-semibold text-white tabular-nums backdrop-blur-xs">
              {activeIndex + 1} / {images.length}
            </span>

            {images.length > 1 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/35 px-2 py-1 backdrop-blur-xs"
              >
                {images.map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === activeIndex ? 'w-3.5 bg-white' : 'w-1.5 bg-white/55'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Thumbnail strip + Add More button */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {images.map((img, idx) => {
              const canRender = Boolean(img.previewDataUrl) && !failedPreviewMap[idx];
              return (
                <div
                  key={`${img.previewDataUrl.slice(-20)}-${idx}`}
                  className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                    idx === activeIndex ? 'border-[#6C4CF1]' : 'border-transparent'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => scrollToSlide(idx)}
                    aria-label={`Preview photo ${idx + 1}`}
                    className="h-full w-full"
                  >
                    {canRender ? (
                      <img
                        src={img.previewDataUrl}
                        alt=""
                        onError={() =>
                          setFailedPreviewMap((prev) => ({ ...prev, [idx]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[#201C2B] text-white/60">
                        <ImagePlus className="h-4 w-4" aria-hidden="true" />
                      </div>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFailedPreviewMap({});
                      onRemoveAt(idx);
                    }}
                    disabled={submitting}
                    aria-label={`Remove photo ${idx + 1}`}
                    className="absolute right-0.5 top-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-white hover:bg-black"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
            {canAddMore && (
              <>
                <button
                  type="button"
                  onClick={() => addMoreInputRef.current?.click()}
                  disabled={submitting || addingMore}
                  aria-label="Add more photos"
                  data-testid="multi-photo-add-more"
                  className="flex h-14 w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-dashed border-[#C9C1F6] bg-[#F8F7FC] text-[#6C4CF1] hover:bg-[#F3F0FF] disabled:opacity-50"
                >
                  {addingMore ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <>
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                      <span className="text-[10px] font-semibold">Add</span>
                    </>
                  )}
                </button>
                <input
                  ref={addMoreInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleAddFiles(e)}
                />
              </>
            )}
          </div>

          <textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={SOCIAL_LIMITS.POST_CAPTION_MAX}
            rows={2}
            placeholder="Write a caption for these photos…"
            data-testid="multi-photo-caption-input"
            className="w-full resize-none rounded-2xl border border-[#E7E3F3] bg-[#F8F7FC] px-3.5 py-2.5 text-sm text-[#201C2B] placeholder:text-[#716D7D] focus:border-[#6C4CF1] focus:bg-white focus:outline-none"
          />

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVisibility('public')}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition ${
                  visibility === 'public'
                    ? 'border-[#6C4CF1] bg-[#F3F0FF] text-[#6C4CF1]'
                    : 'border-[#E7E3F3] bg-white text-[#524E5E]'
                }`}
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                Public
              </button>
              <button
                type="button"
                onClick={() => setVisibility('friends')}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition ${
                  visibility === 'friends'
                    ? 'border-[#6C4CF1] bg-[#F3F0FF] text-[#6C4CF1]'
                    : 'border-[#E7E3F3] bg-white text-[#524E5E]'
                }`}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                Friends
              </button>
            </div>
            <span className="text-[11px] text-[#716D7D] tabular-nums">
              {caption.length}/{SOCIAL_LIMITS.POST_CAPTION_MAX}
            </span>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-[#F5C5C7] bg-[#FFF4F4] px-3 py-2 text-xs font-medium text-[#9E262B]"
            >
              {error}
            </p>
          )}
        </div>
      </form>
    </div>,
    document.body,
  );
};

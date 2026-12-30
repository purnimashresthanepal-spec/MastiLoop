import React, { useRef, useState } from 'react';
import { Heart, ImageOff } from 'lucide-react';
import { PostMusicPill } from './PostMusicPill';

interface PostMediaCarouselProps {
  postId: string;
  imageUrls: string[];
  alt: string;
  onDoubleTap: () => void;
  onTap: () => void;
  showHeartBurst: boolean;
  heartBurstKey?: number;
  musicLabel?: string | null;
  hideMusicDetails?: boolean;
  musicAutoPlay?: boolean;
  musicVolume?: number;
  musicMuted?: boolean;
}

export const PostMediaCarousel: React.FC<PostMediaCarouselProps> = ({
  postId,
  imageUrls,
  alt,
  onDoubleTap,
  onTap,
  showHeartBurst,
  heartBurstKey,
  musicLabel,
  hideMusicDetails = false,
  musicAutoPlay = false,
  musicVolume = 1,
  musicMuted = false,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [loadedMap, setLoadedMap] = useState<Record<number, boolean>>({});
  const [failedMap, setFailedMap] = useState<Record<number, boolean>>({});
  const dragStateRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startScrollLeft: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startScrollLeft: 0,
  });

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || el.clientWidth <= 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeIndex && idx >= 0 && idx < imageUrls.length) {
      setActiveIndex(idx);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !scrollerRef.current) return;
    dragStateRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startScrollLeft: scrollerRef.current.scrollLeft,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active || !scrollerRef.current) return;
    const dx = e.clientX - dragStateRef.current.startX;
    if (Math.abs(dx) > 6) {
      dragStateRef.current.moved = true;
    }
    scrollerRef.current.scrollLeft = dragStateRef.current.startScrollLeft - dx;
  };

  const handlePointerEnd = () => {
    dragStateRef.current.active = false;
  };

  const handleSlideClick = () => {
    if (dragStateRef.current.moved) {
      dragStateRef.current.moved = false;
      return;
    }
    onTap();
  };

  return (
    <div
      className="relative select-none bg-[#120E1D] overflow-hidden"
      data-testid={`post-carousel-${postId}`}
    >
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
        className="flex w-full snap-x snap-mandatory overflow-x-auto scroll-smooth touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden cursor-grab active:cursor-grabbing"
      >
        {imageUrls.map((url, idx) => {
          const validUrl = url?.trim();
          const failed = Boolean(failedMap[idx]);
          return (
            <div
              key={`${url}-${idx}`}
              onDoubleClick={onDoubleTap}
              onClick={handleSlideClick}
              className="relative flex w-full shrink-0 snap-center items-center justify-center bg-[#120E1D] cursor-pointer"
            >
              {!loadedMap[idx] && !failed && (
                <div className="aspect-[4/3] w-full animate-pulse bg-[#E7E3F3]" />
              )}
              {validUrl && !failed ? (
                <img
                  src={validUrl}
                  alt={`${alt} (${idx + 1} of ${imageUrls.length})`}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  onLoad={() => setLoadedMap((prev) => ({ ...prev, [idx]: true }))}
                  onError={() => setFailedMap((prev) => ({ ...prev, [idx]: true }))}
                  className={`h-auto max-h-[640px] w-full object-contain transition-opacity duration-200 select-none ${
                    loadedMap[idx] ? 'opacity-100' : 'opacity-0 absolute inset-0'
                  }`}
                />
              ) : (
                <div className="flex aspect-[4/3] w-full items-center justify-center text-white/50">
                  <ImageOff className="h-8 w-8" aria-hidden="true" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Count pill */}
      <span className="pointer-events-none absolute right-2.5 top-2.5 z-10 rounded-full bg-black/60 px-2.5 py-0.5 text-[11px] font-semibold text-white tabular-nums backdrop-blur-xs">
        {activeIndex + 1} / {imageUrls.length}
      </span>

      {/* Dot indicators */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/30 px-2 py-1 backdrop-blur-xs"
      >
        {imageUrls.map((_, idx) => (
          <span
            key={idx}
            className={`h-1.5 rounded-full transition-all ${
              idx === activeIndex ? 'w-3.5 bg-white' : 'w-1.5 bg-white/55'
            }`}
          />
        ))}
      </div>

      {showHeartBurst && (
        <span
          key={heartBurstKey}
          aria-hidden="true"
          className="ig-heart-burst pointer-events-none absolute left-1/2 top-1/2 z-20"
        >
          <Heart className="h-24 w-24 fill-[#FF3040] text-white drop-shadow-[0_6px_18px_rgba(0,0,0,0.45)]" />
        </span>
      )}

      {musicLabel && (
        <div
          onClick={(e) => e.stopPropagation()}
          className={`absolute bottom-8 left-3 right-3 z-10 flex ${
            hideMusicDetails ? 'justify-end' : 'justify-start'
          }`}
        >
          <PostMusicPill
            label={musicLabel}
            autoPlay={musicAutoPlay}
            volume={musicVolume}
            muted={musicMuted}
            compactHidden={hideMusicDetails}
          />
        </div>
      )}
    </div>
  );
};

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Camera, ImagePlus, X } from 'lucide-react';

interface MediaSourceSheetProps {
  title?: string;
  cameraLabel?: string;
  galleryLabel?: string;
  onSelectCamera: () => void;
  onSelectGallery: () => void;
  onClose: () => void;
}

export const MediaSourceSheet: React.FC<MediaSourceSheetProps> = ({
  title = 'Add photo or video',
  cameraLabel = 'Camera',
  galleryLabel = 'Gallery',
  onSelectCamera,
  onSelectGallery,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="media-source-sheet"
      onClick={onClose}
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[300px] rounded-2xl border border-[#E7E3F3] bg-white p-3.5 shadow-2xl space-y-2.5"
      >
        <div className="flex items-center justify-between px-1">
          <h3 className="font-display text-sm font-semibold text-[#201C2B]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#716D7D] hover:bg-[#F3F0FF] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="media-source-camera"
            onClick={() => {
              onClose();
              onSelectCamera();
            }}
            className="flex flex-col items-center justify-center gap-1.5 rounded-xl bg-[#F8F7FC] py-3.5 px-2 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF] active:scale-95 transition cursor-pointer"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#6C4CF1] text-white">
              <Camera className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>{cameraLabel}</span>
          </button>
          <button
            type="button"
            data-testid="media-source-gallery"
            onClick={() => {
              onClose();
              onSelectGallery();
            }}
            className="flex flex-col items-center justify-center gap-1.5 rounded-xl bg-[#F8F7FC] py-3.5 px-2 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF] active:scale-95 transition cursor-pointer"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#EDE8FF] text-[#6C4CF1]">
              <ImagePlus className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>{galleryLabel}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};

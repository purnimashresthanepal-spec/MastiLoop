import React from 'react';
import type { CommentStickerItem } from '../../utils/commentStickers';

interface CommentStickerArtProps {
  sticker: CommentStickerItem;
  size?: 'sm' | 'lg';
}

export const CommentStickerArt: React.FC<CommentStickerArtProps> = ({
  sticker,
  size = 'lg',
}) => {
  const boxClass = size === 'lg' ? 'h-24 w-24' : 'h-12 w-12';
  const emojiClass = size === 'lg' ? 'text-[52px] leading-none' : 'text-[26px] leading-none';

  return (
    <div
      style={{
        background: `radial-gradient(circle at 30% 25%, #FFFFFF 0%, ${sticker.bg} 58%, ${sticker.accent}33 100%)`,
        borderColor: `${sticker.accent}44`,
      }}
      className={`relative inline-flex ${boxClass} shrink-0 flex-col items-center justify-center rounded-[28px] border-2 shadow-sm select-none`}
      role="img"
      aria-label={`${sticker.label} sticker`}
    >
      {/* Glossy top highlight */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 right-2.5 top-1.5 h-3 rounded-full bg-white/60 blur-[1px]"
      />
      <span className={`${emojiClass} relative drop-shadow-sm`}>{sticker.emoji}</span>
      {size === 'lg' && (
        <span
          style={{ backgroundColor: sticker.accent }}
          className="relative mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-xs"
        >
          {sticker.label}
        </span>
      )}
    </div>
  );
};

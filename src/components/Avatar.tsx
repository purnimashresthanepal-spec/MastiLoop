import React, { useState } from 'react';

interface AvatarProps {
  initials: string;
  color: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  alt?: string;
  photoUrl?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-16 w-16 text-lg',
};

export const Avatar: React.FC<AvatarProps> = ({
  initials,
  color,
  size = 'md',
  alt = '',
  photoUrl,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (photoUrl && !imgFailed) {
    return (
      <img
        src={photoUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`inline-block shrink-0 rounded-2xl object-cover select-none ${SIZE_CLASSES[size]}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-2xl font-display font-semibold text-white select-none ${SIZE_CLASSES[size]}`}
      style={{ backgroundColor: color }}
    >
      {initials.slice(0, 2).toUpperCase()}
    </span>
  );
};

import React, { useEffect, useRef, useState } from 'react';

interface AvatarProps {
  initials: string;
  color: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'rounded' | 'circle';
  alt?: string;
  photoUrl?: string;
  className?: string;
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
  shape = 'rounded',
  alt = '',
  photoUrl,
  className = '',
}) => {
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (photoUrl && img && img.complete && img.naturalWidth > 0) {
      setLoadedUrl(photoUrl);
    }
  }, [photoUrl]);

  const radiusClass = shape === 'circle' ? 'rounded-full' : 'rounded-2xl';
  const imgLoaded = Boolean(photoUrl && loadedUrl === photoUrl);
  const imgFailed = Boolean(photoUrl && failedUrl === photoUrl);

  if (photoUrl && !imgFailed) {
    return (
      <span
        className={`relative inline-flex shrink-0 overflow-hidden select-none bg-[#EFEBF9] ${radiusClass} ${SIZE_CLASSES[size]} ${className}`}
      >
        {!imgLoaded && (
          <span
            aria-hidden="true"
            className="absolute inset-0 animate-pulse bg-[#E7E3F3]"
          />
        )}
        <img
          ref={imgRef}
          src={photoUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          onLoad={() => setLoadedUrl(photoUrl)}
          onError={() => setFailedUrl(photoUrl)}
          className={`h-full w-full object-cover transition-opacity duration-200 ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center font-display font-semibold text-white select-none ${radiusClass} ${SIZE_CLASSES[size]} ${className}`}
      style={{ backgroundColor: color }}
    >
      {initials.slice(0, 2).toUpperCase()}
    </span>
  );
};

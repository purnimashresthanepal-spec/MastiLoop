import React from 'react';

interface OrbitLogoProps {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const OrbitLogo: React.FC<OrbitLogoProps> = ({
  compact = false,
  size = 'md',
}) => {
  const tileClass =
    size === 'sm'
      ? 'h-7 w-7'
      : size === 'lg'
        ? 'h-10 w-10'
        : 'h-8 w-8';
  const textClass =
    size === 'sm'
      ? 'text-[18px]'
      : size === 'lg'
        ? 'text-[24px]'
        : 'text-[21px]';

  return (
    <span className="inline-flex items-center gap-2 select-none whitespace-nowrap shrink-0">
      <span
        className={`brand-logo-tile inline-flex shrink-0 items-center justify-center ${tileClass}`}
      >
        <img
          src="/brand-logo-mark.png"
          alt="MastiLoop"
          className="h-full w-full object-contain"
        />
      </span>
      {!compact && (
        <span className={`brand-wordmark inline-flex items-baseline ${textClass}`}>
          <span className="brand-wordmark-masti">Masti</span>
          <span className="brand-wordmark-loop">Loop</span>
        </span>
      )}
    </span>
  );
};

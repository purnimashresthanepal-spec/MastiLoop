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
      ? 'h-8 w-8 rounded-[10px] p-1'
      : size === 'lg'
        ? 'h-11 w-11 rounded-[14px] p-1.5'
        : 'h-9 w-9 rounded-[11px] p-1';
  const textClass =
    size === 'sm'
      ? 'text-[18px]'
      : size === 'lg'
        ? 'text-[24px]'
        : 'text-[21px]';

  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <span
        className={`brand-logo-tile keep-light-surface inline-flex shrink-0 items-center justify-center overflow-hidden ${tileClass}`}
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

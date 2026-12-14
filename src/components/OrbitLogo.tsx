import React from 'react';

interface OrbitLogoProps {
  compact?: boolean;
}

export const OrbitLogo: React.FC<OrbitLogoProps> = ({ compact = false }) => {
  return (
    <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0">
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="11" fill="#6C4CF1" />
        <ellipse
          cx="18"
          cy="18"
          rx="11.5"
          ry="6"
          transform="rotate(-24 18 18)"
          stroke="#FFC857"
          strokeWidth="2.4"
        />
        <circle cx="18" cy="18" r="5" fill="#FFFFFF" />
        <circle cx="26.5" cy="12" r="2.6" fill="#FF6B70" />
        <circle cx="10" cy="23.5" r="2.2" fill="#22C7B8" />
      </svg>
      {!compact && (
        <span className="font-display text-[19px] font-semibold tracking-tight text-[#201C2B]">
          MastiLoop
        </span>
      )}
    </span>
  );
};

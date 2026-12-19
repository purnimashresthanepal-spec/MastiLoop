import React from 'react';

const PIP_COORDS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 26],
    [72, 26],
    [28, 50],
    [72, 50],
    [28, 74],
    [72, 74],
  ],
};

interface RealisticDieProps {
  value: number;
  rolling?: boolean;
  idSuffix: string | number;
}

export const RealisticDie: React.FC<RealisticDieProps> = ({
  value,
  rolling = false,
  idSuffix,
}) => {
  const safeVal = Math.max(1, Math.min(6, Math.round(value)));
  const pips = PIP_COORDS[safeVal] ?? PIP_COORDS[1];
  const isOne = safeVal === 1;
  const bodyGradId = `die-body-${idSuffix}`;
  const faceGradId = `die-face-${idSuffix}`;
  const pipGradId = `die-pip-${idSuffix}`;
  const redPipGradId = `die-red-pip-${idSuffix}`;

  return (
    <div
      role="img"
      aria-label={`Die showing ${safeVal}`}
      className={`select-none ${rolling ? 'fun-dice-tumble' : ''}`}
    >
      <svg
        viewBox="0 0 100 100"
        className="h-20 w-20 drop-shadow-[0_10px_16px_rgba(20,16,35,0.28)]"
      >
        <defs>
          <linearGradient id={bodyGradId} x1="15%" y1="5%" x2="85%" y2="95%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#F3EFE6" />
            <stop offset="100%" stopColor="#D6CFC2" />
          </linearGradient>
          <radialGradient id={faceGradId} cx="35%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="72%" stopColor="#F7F4EE" />
            <stop offset="100%" stopColor="#E6E0D4" />
          </radialGradient>
          <radialGradient id={pipGradId} cx="38%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#524E63" />
            <stop offset="52%" stopColor="#231F30" />
            <stop offset="100%" stopColor="#0E0C14" />
          </radialGradient>
          <radialGradient id={redPipGradId} cx="38%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#FF7A7E" />
            <stop offset="48%" stopColor="#DC2626" />
            <stop offset="100%" stopColor="#8A1116" />
          </radialGradient>
        </defs>

        {/* Outer bevelled ivory cube */}
        <rect
          x="5"
          y="5"
          width="90"
          height="90"
          rx="18"
          fill={`url(#${bodyGradId})`}
          stroke="#CFC7B8"
          strokeWidth="1.5"
        />
        {/* Bottom-right subtle depth lip */}
        <rect
          x="7"
          y="7"
          width="86"
          height="86"
          rx="16"
          fill="none"
          stroke="rgba(255,255,255,0.85)"
          strokeWidth="1.5"
        />
        {/* Concave inner face */}
        <rect
          x="12"
          y="12"
          width="76"
          height="76"
          rx="14"
          fill={`url(#${faceGradId})`}
          stroke="rgba(180,170,152,0.35)"
          strokeWidth="1"
        />

        {/* Glossy corner specular arc */}
        <path
          d="M 20 15 Q 50 10 78 18"
          fill="none"
          stroke="rgba(255,255,255,0.9)"
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Recessed pips */}
        {pips.map(([cx, cy], idx) => {
          const radius = isOne ? 10.5 : 8.2;
          return (
            <g key={idx}>
              {/* Outer recessed bevel shadow */}
              <circle cx={cx} cy={cy + 1} r={radius + 0.8} fill="rgba(255,255,255,0.8)" />
              <circle cx={cx} cy={cy - 0.6} r={radius + 0.6} fill="rgba(120,110,95,0.35)" />
              {/* Main glossy pip */}
              <circle
                cx={cx}
                cy={cy}
                r={radius}
                fill={`url(#${isOne ? redPipGradId : pipGradId})`}
              />
              {/* Specular reflection highlight */}
              <ellipse
                cx={cx - radius * 0.28}
                cy={cy - radius * 0.28}
                rx={radius * 0.28}
                ry={radius * 0.18}
                transform={`rotate(-25 ${cx - radius * 0.28} ${cy - radius * 0.28})`}
                fill="rgba(255,255,255,0.48)"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

interface RealisticCoinProps {
  side: 'Heads' | 'Tails';
  flipping?: boolean;
}

const RIM_TICKS = Array.from({ length: 48 }, (_, i) => i * (360 / 48));
const BEAD_DOTS = Array.from({ length: 24 }, (_, i) => {
  const angle = (i * Math.PI * 2) / 24;
  return [60 + Math.cos(angle) * 41.5, 60 + Math.sin(angle) * 41.5] as const;
});

export const RealisticCoin: React.FC<RealisticCoinProps> = ({ side, flipping = false }) => {
  const isHeads = side === 'Heads';
  const outerRimId = isHeads ? 'coin-gold-rim' : 'coin-silver-rim';
  const faceGradId = isHeads ? 'coin-gold-face' : 'coin-silver-face';
  const embossDark = isHeads ? '#7C4A03' : '#334155';
  const embossMid = isHeads ? '#B4690E' : '#64748B';
  const embossLight = isHeads ? '#FEF3C7' : '#F8FAFC';

  return (
    <div
      role="img"
      aria-label={`Coin showing ${side}`}
      className={`select-none ${flipping ? 'fun-coin-flip' : ''}`}
    >
      <svg
        viewBox="0 0 120 120"
        className="h-28 w-28 drop-shadow-[0_12px_18px_rgba(20,16,35,0.32)]"
      >
        <defs>
          <linearGradient id="coin-gold-rim" x1="12%" y1="8%" x2="88%" y2="92%">
            <stop offset="0%" stopColor="#FFF5B8" />
            <stop offset="28%" stopColor="#F5B72F" />
            <stop offset="56%" stopColor="#B87308" />
            <stop offset="82%" stopColor="#F8C84A" />
            <stop offset="100%" stopColor="#8A5202" />
          </linearGradient>
          <radialGradient id="coin-gold-face" cx="34%" cy="26%" r="74%">
            <stop offset="0%" stopColor="#FFF9C8" />
            <stop offset="35%" stopColor="#FAD35E" />
            <stop offset="72%" stopColor="#D99012" />
            <stop offset="100%" stopColor="#9C6005" />
          </radialGradient>

          <linearGradient id="coin-silver-rim" x1="12%" y1="8%" x2="88%" y2="92%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="30%" stopColor="#CBD5E1" />
            <stop offset="58%" stopColor="#64748B" />
            <stop offset="82%" stopColor="#E2E8F0" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <radialGradient id="coin-silver-face" cx="34%" cy="26%" r="74%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="35%" stopColor="#E2E8F0" />
            <stop offset="72%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#475569" />
          </radialGradient>

          <linearGradient id="coin-sheen-band" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0)" />
            <stop offset="40%" stopColor="rgba(255,255,255,0.42)" />
            <stop offset="55%" stopColor="rgba(255,255,255,0.12)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>

          <clipPath id="coin-face-clip">
            <circle cx="60" cy="60" r="46" />
          </clipPath>
          <path id="coin-arc-top" d="M 21 60 A 39 39 0 0 1 99 60" />
        </defs>

        {/* Outer metallic edge with reeded ridges */}
        <circle cx="60" cy="60" r="55" fill={`url(#${outerRimId})`} stroke={embossDark} strokeWidth="1.2" />
        <g opacity="0.55">
          {RIM_TICKS.map((deg) => (
            <line
              key={deg}
              x1="60"
              y1="6.5"
              x2="60"
              y2="11"
              stroke={deg % 15 === 0 ? embossDark : embossLight}
              strokeWidth={deg % 15 === 0 ? '1.3' : '0.8'}
              transform={`rotate(${deg} 60 60)`}
            />
          ))}
        </g>

        {/* Inner brushed coin face */}
        <circle cx="60" cy="60" r="46" fill={`url(#${faceGradId})`} stroke={embossDark} strokeWidth="1.2" />

        {/* Beaded mint ring */}
        {BEAD_DOTS.map(([bx, by], idx) => (
          <circle
            key={idx}
            cx={bx}
            cy={by}
            r="1.35"
            fill={idx % 2 === 0 ? embossLight : embossDark}
            opacity="0.7"
          />
        ))}

        {/* Inner embossed ring */}
        <circle
          cx="60"
          cy="60"
          r="35.5"
          fill="none"
          stroke={embossDark}
          strokeWidth="1"
          opacity="0.45"
        />

        {/* Curved mint engraving */}
        <text
          fill={embossDark}
          fontSize="6.4"
          fontWeight="800"
          letterSpacing="1.8"
          opacity="0.78"
        >
          <textPath href="#coin-arc-top" startOffset="50%" textAnchor="middle">
            {isHeads ? 'MASTILOOP · LUCKY' : 'PLAY · DECIDE'}
          </textPath>
        </text>

        {/* Center embossed emblem */}
        {isHeads ? (
          <g transform="translate(60, 56)">
            {/* Shadow under crown */}
            <path
              d="M -20 12 L -23 -8 L -11 1 L 0 -14 L 11 1 L 23 -8 L 20 12 Z"
              fill={embossDark}
              opacity="0.45"
              transform="translate(0.8, 1.4)"
            />
            {/* Royal embossed crown */}
            <path
              d="M -20 12 L -23 -8 L -11 1 L 0 -14 L 11 1 L 23 -8 L 20 12 Z"
              fill={embossLight}
              stroke={embossDark}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            {/* Crown jewels */}
            <circle cx="-11" cy="6" r="2" fill={embossMid} />
            <circle cx="0" cy="4.5" r="2.6" fill="#E11D48" stroke={embossDark} strokeWidth="0.6" />
            <circle cx="11" cy="6" r="2" fill={embossMid} />
            {/* Crown base band */}
            <rect x="-20" y="12" width="40" height="4.5" rx="2" fill={embossMid} stroke={embossDark} strokeWidth="1" />
          </g>
        ) : (
          <g transform="translate(60, 57)">
            {/* Shadow under compass star */}
            <path
              d="M 0 -20 L 5.5 -5.5 L 20 0 L 5.5 5.5 L 0 20 L -5.5 5.5 L -20 0 L -5.5 -5.5 Z"
              fill={embossDark}
              opacity="0.42"
              transform="translate(0.8, 1.5)"
            />
            {/* 4-point compass diamond star */}
            <path
              d="M 0 -20 L 5.5 -5.5 L 20 0 L 5.5 5.5 L 0 20 L -5.5 5.5 L -20 0 L -5.5 -5.5 Z"
              fill={embossLight}
              stroke={embossDark}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            {/* Diagonal secondary points */}
            <path
              d="M 0 -12 L 3 -3 L 12 0 L 3 3 L 0 12 L -3 3 L -12 0 L -3 -3 Z"
              transform="rotate(45)"
              fill={embossMid}
              stroke={embossDark}
              strokeWidth="0.8"
            />
            <circle cx="0" cy="0" r="4" fill={embossLight} stroke={embossDark} strokeWidth="1.1" />
          </g>
        )}

        {/* Crisp stamped label */}
        <text
          x="60"
          y="91"
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="900"
          letterSpacing="1.6"
          fill={embossLight}
          opacity="0.55"
          transform="translate(0.4, 0.7)"
        >
          {side.toUpperCase()}
        </text>
        <text
          x="60"
          y="91"
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="900"
          letterSpacing="1.6"
          fill={embossDark}
        >
          {side.toUpperCase()}
        </text>

        {/* Diagonal metallic sheen overlay */}
        <rect
          x="10"
          y="10"
          width="100"
          height="100"
          fill="url(#coin-sheen-band)"
          clipPath="url(#coin-face-clip)"
          pointerEvents="none"
        />
      </svg>
    </div>
  );
};

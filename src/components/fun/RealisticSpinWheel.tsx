import React, { useMemo } from 'react';
import { WHEEL_SEGMENT_COLORS } from '../../utils/entertainmentLogic';

interface RealisticSpinWheelProps {
  items: string[];
  rotationDeg: number;
  flapperKickDeg: number;
  isSpinning: boolean;
  lightPhase: number;
  onSpinClick: () => void;
}

const SLICE_HIGHLIGHT_MAP: Record<string, { light: string; deep: string }> = {
  '#6C4CF1': { light: '#8A6CFF', deep: '#4D2FD1' },
  '#22C7B8': { light: '#47DFD1', deep: '#0E9B8E' },
  '#FF6B70': { light: '#FF8E92', deep: '#D94348' },
  '#F59E0B': { light: '#FBBF24', deep: '#C27403' },
  '#8B5CF6': { light: '#A78BFA', deep: '#6432D4' },
  '#0EA5E9': { light: '#38BDF8', deep: '#0369A1' },
  '#EC4899': { light: '#F472B6', deep: '#BE185D' },
  '#10B981': { light: '#34D399', deep: '#047857' },
};

export const RealisticSpinWheel: React.FC<RealisticSpinWheelProps> = ({
  items,
  rotationDeg,
  flapperKickDeg,
  isSpinning,
  lightPhase,
  onSpinClick,
}) => {
  const count = items.length;
  const cx = 180;
  const cy = 180;
  const sliceRadius = 140;

  const slices = useMemo(() => {
    return items.map((label, idx) => {
      const startDeg = (idx * 360) / count - 90;
      const endDeg = ((idx + 1) * 360) / count - 90;
      const startRad = (startDeg * Math.PI) / 180;
      const endRad = (endDeg * Math.PI) / 180;
      const x1 = cx + sliceRadius * Math.cos(startRad);
      const y1 = cy + sliceRadius * Math.sin(startRad);
      const x2 = cx + sliceRadius * Math.cos(endRad);
      const y2 = cy + sliceRadius * Math.sin(endRad);
      const largeArc = 360 / count > 180 ? 1 : 0;
      const path = `M ${cx} ${cy} L ${x1} ${y1} A ${sliceRadius} ${sliceRadius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
      const midDeg = (startDeg + endDeg) / 2;
      const baseColor = WHEEL_SEGMENT_COLORS[idx % WHEEL_SEGMENT_COLORS.length];
      const palette = SLICE_HIGHLIGHT_MAP[baseColor] ?? { light: baseColor, deep: baseColor };
      const pegAngleRad = startRad;
      const pegX = cx + (sliceRadius + 2) * Math.cos(pegAngleRad);
      const pegY = cy + (sliceRadius + 2) * Math.sin(pegAngleRad);
      const shortLabel = label.length > 15 ? `${label.slice(0, 14)}…` : label;
      return {
        label,
        shortLabel,
        path,
        palette,
        gradId: `wheel-slice-${idx}`,
        midDeg,
        pegX,
        pegY,
      };
    });
  }, [items, count]);

  const marqueeBulbs = useMemo(() => {
    const bulbCount = 16;
    const radius = 156;
    return Array.from({ length: bulbCount }, (_, i) => {
      const angle = (i * Math.PI * 2) / bulbCount - Math.PI / 2;
      return {
        i,
        x: cx + radius * Math.cos(angle),
        y: cy + radius * Math.sin(angle),
      };
    });
  }, []);

  const hubRivets = useMemo(() => {
    return Array.from({ length: 6 }, (_, i) => {
      const angle = (i * Math.PI * 2) / 6;
      return {
        x: cx + 22.5 * Math.cos(angle),
        y: cy + 22.5 * Math.sin(angle),
      };
    });
  }, []);

  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      {/* Main wheel assembly */}
      <div className="relative flex items-center justify-center">
        {/* Stand / soft floor shadow */}
        <div
          aria-hidden="true"
          className="absolute -bottom-3 h-7 w-52 rounded-full bg-[#19132E]/25 blur-md"
        />

        {/* Spring-loaded game-show flipper flapper pointer at 12 o'clock */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-2.5 z-30 origin-[50%_10px]"
          style={{
            transform: `rotate(${flapperKickDeg}deg)`,
            transition: isSpinning ? 'transform 55ms ease-out' : 'transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
        >
          <svg viewBox="0 0 44 52" className="h-12 w-10 drop-shadow-[0_5px_6px_rgba(0,0,0,0.4)]">
            <defs>
              <linearGradient id="flapper-metal" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFF2B2" />
                <stop offset="45%" stopColor="#E6A82E" />
                <stop offset="100%" stopColor="#8C5306" />
              </linearGradient>
              <linearGradient id="flapper-red" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FF7A7E" />
                <stop offset="55%" stopColor="#DC2626" />
                <stop offset="100%" stopColor="#7F1D1D" />
              </linearGradient>
            </defs>
            {/* Outer red leather/enamel pointer blade */}
            <path
              d="M 22 48 L 6 16 C 3 9 11 2 22 2 C 33 2 41 9 38 16 Z"
              fill="url(#flapper-red)"
              stroke="#FFF2B2"
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            {/* Highlight ridge */}
            <path
              d="M 22 41 L 12 16"
              stroke="rgba(255,255,255,0.42)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            {/* Brass pivot bolt */}
            <circle cx="22" cy="14" r="6.5" fill="url(#flapper-metal)" stroke="#5C3403" strokeWidth="1.2" />
            <circle cx="20.5" cy="12.5" r="2" fill="rgba(255,255,255,0.7)" />
          </svg>
        </div>

        {/* Fixed outer wooden-and-brass bezel + marquee bulbs */}
        <div className="relative h-[310px] w-[310px] sm:h-[360px] sm:w-[360px]">
          <svg
            viewBox="0 0 360 360"
            className="h-full w-full drop-shadow-[0_18px_28px_rgba(20,16,38,0.34)]"
          >
            <defs>
              <radialGradient id="wheel-bezel-grad" cx="35%" cy="25%" r="80%">
                <stop offset="0%" stopColor="#433863" />
                <stop offset="55%" stopColor="#241D38" />
                <stop offset="100%" stopColor="#120E20" />
              </radialGradient>
              <linearGradient id="wheel-brass-ring" x1="10%" y1="5%" x2="90%" y2="95%">
                <stop offset="0%" stopColor="#FFF4B8" />
                <stop offset="28%" stopColor="#EBB036" />
                <stop offset="58%" stopColor="#9A5F09" />
                <stop offset="82%" stopColor="#F5C453" />
                <stop offset="100%" stopColor="#7C4704" />
              </linearGradient>
              <radialGradient id="wheel-inner-shadow" cx="50%" cy="50%" r="50%">
                <stop offset="84%" stopColor="rgba(0,0,0,0)" />
                <stop offset="96%" stopColor="rgba(0,0,0,0.22)" />
                <stop offset="100%" stopColor="rgba(0,0,0,0.45)" />
              </radialGradient>
              <radialGradient id="wheel-hub-grad" cx="35%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="38%" stopColor="#FDE68A" />
                <stop offset="78%" stopColor="#D99012" />
                <stop offset="100%" stopColor="#854D0E" />
              </radialGradient>
              {slices.map((slice) => (
                <radialGradient
                  key={slice.gradId}
                  id={slice.gradId}
                  cx="50%"
                  cy="50%"
                  r="60%"
                >
                  <stop offset="0%" stopColor={slice.palette.light} />
                  <stop offset="68%" stopColor={slice.palette.deep} />
                  <stop offset="100%" stopColor={slice.palette.deep} />
                </radialGradient>
              ))}
              <radialGradient id="wheel-peg-grad" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="45%" stopColor="#FDE047" />
                <stop offset="100%" stopColor="#92400E" />
              </radialGradient>
            </defs>

            {/* Outer brass trim */}
            <circle cx={cx} cy={cy} r="172" fill="url(#wheel-brass-ring)" />
            {/* Deep carnival cabinet rim */}
            <circle cx={cx} cy={cy} r="167" fill="url(#wheel-bezel-grad)" stroke="#0D0917" strokeWidth="1.5" />
            {/* Inner brass ring holding wheel disc */}
            <circle cx={cx} cy={cy} r="145" fill="url(#wheel-brass-ring)" />

            {/* Chasing marquee bulbs around the bezel */}
            {marqueeBulbs.map(({ i, x, y }) => {
              const lit = isSpinning
                ? (i + lightPhase) % 3 === 0
                : (i + lightPhase) % 2 === 0;
              return (
                <g key={i}>
                  <circle cx={x} cy={y} r="5.6" fill="#0E0A18" stroke="#6F5B9E" strokeWidth="0.8" />
                  <circle
                    cx={x}
                    cy={y}
                    r={lit ? 4.2 : 3.2}
                    fill={lit ? '#FFF7B8' : '#786238'}
                    opacity={lit ? 1 : 0.72}
                  />
                  {lit && (
                    <circle cx={x} cy={y} r="6.8" fill="#FDE047" opacity="0.22" />
                  )}
                </g>
              );
            })}

            {/* Rotating prize wheel disc */}
            <g
              style={{
                transform: `rotate(${rotationDeg}deg)`,
                transformOrigin: `${cx}px ${cy}px`,
              }}
            >
              {slices.map((slice, idx) => (
                <g key={`${slice.label}-${idx}`}>
                  <path
                    d={slice.path}
                    fill={`url(#${slice.gradId})`}
                    stroke="rgba(255,255,255,0.88)"
                    strokeWidth="2"
                  />
                  <text
                    x={cx}
                    y={cy}
                    fill="#FFFFFF"
                    fontSize="10.2"
                    fontWeight="800"
                    textAnchor="end"
                    dominantBaseline="middle"
                    style={{ textShadow: '0 1px 2px rgba(0,0,0,0.45)' }}
                    transform={`rotate(${slice.midDeg} ${cx} ${cy}) translate(126 0)`}
                  >
                    {slice.shortLabel}
                  </text>
                </g>
              ))}

              {/* Realistic recessed inner edge vignette on disc */}
              <circle cx={cx} cy={cy} r={sliceRadius} fill="url(#wheel-inner-shadow)" pointerEvents="none" />

              {/* Raised metallic brass peg pins between slices */}
              {slices.map((slice, idx) => (
                <g key={`peg-${idx}`}>
                  <circle cx={slice.pegX} cy={slice.pegY + 1.2} r="4.6" fill="rgba(0,0,0,0.38)" />
                  <circle
                    cx={slice.pegX}
                    cy={slice.pegY}
                    r="4.2"
                    fill="url(#wheel-peg-grad)"
                    stroke="#78350F"
                    strokeWidth="0.9"
                  />
                </g>
              ))}
            </g>

            {/* Fixed center hub with brass bevel & rivets */}
            <circle cx={cx} cy={cy + 2} r="31" fill="rgba(0,0,0,0.35)" />
            <circle cx={cx} cy={cy} r="30" fill="url(#wheel-hub-grad)" stroke="#78350F" strokeWidth="1.5" />
            <circle cx={cx} cy={cy} r="20" fill="#201C2B" stroke="#FDE68A" strokeWidth="1.5" />
            {hubRivets.map((r, i) => (
              <circle key={i} cx={r.x} cy={r.y} r="1.6" fill="#78350F" opacity="0.68" />
            ))}
          </svg>

          {/* Interactive center SPIN button */}
          <button
            type="button"
            onClick={onSpinClick}
            disabled={isSpinning}
            aria-label="Spin the wheel"
            className="absolute top-1/2 left-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[11px] font-black tracking-wider text-[#FFF7D6] transition-transform hover:scale-105 active:scale-95 disabled:opacity-75"
          >
            {isSpinning ? '···' : 'SPIN'}
          </button>
        </div>
      </div>
    </div>
  );
};

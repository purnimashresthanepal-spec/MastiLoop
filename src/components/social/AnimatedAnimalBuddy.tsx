import React from 'react';

interface AnimatedAnimalBuddyProps {
  id: string;
  label: string;
  className?: string;
}

function DetailedEyes({
  y = 24,
  leftX = 24.5,
  rightX = 35.5,
  r = 2.6,
  irisColor = '#231D2B',
}: {
  y?: number;
  leftX?: number;
  rightX?: number;
  r?: number;
  irisColor?: string;
}) {
  return (
    <g className="animal-blink">
      <circle cx={leftX} cy={y} r={r} fill={irisColor} />
      <circle cx={leftX - r * 0.34} cy={y - r * 0.34} r={r * 0.4} fill="#FFFFFF" />
      <circle cx={leftX + r * 0.28} cy={y + r * 0.32} r={r * 0.18} fill="#FFFFFF" opacity="0.85" />
      <circle cx={rightX} cy={y} r={r} fill={irisColor} />
      <circle cx={rightX - r * 0.34} cy={y - r * 0.34} r={r * 0.4} fill="#FFFFFF" />
      <circle cx={rightX + r * 0.28} cy={y + r * 0.32} r={r * 0.18} fill="#FFFFFF" opacity="0.85" />
    </g>
  );
}

function Cheeks({
  y = 28.5,
  leftX = 20.5,
  rightX = 39.5,
  fill = '#FF99AF',
  mode = 'static',
}: {
  y?: number;
  leftX?: number;
  rightX?: number;
  fill?: string;
  mode?: 'static' | 'roam' | 'hop';
}) {
  const cls = mode === 'roam' ? 'animal-chew-cheek' : mode === 'hop' ? 'animal-chew-cheek-hop' : '';
  return (
    <g className={cls} opacity="0.62">
      <ellipse cx={leftX} cy={y} rx="3.2" ry="1.8" fill={fill} />
      <ellipse cx={rightX} cy={y} rx="3.2" ry="1.8" fill={fill} />
    </g>
  );
}

function ChewMouth({
  x = 30,
  y = 29.8,
  hop = false,
  fill = '#8F2D45',
}: {
  x?: number;
  y?: number;
  hop?: boolean;
  fill?: string;
}) {
  return (
    <g className={hop ? 'animal-chew-mouth-hop' : 'animal-chew-mouth'}>
      <ellipse cx={x} cy={y} rx="2.7" ry="2" fill={fill} />
      <ellipse cx={x} cy={y + 0.9} rx="1.6" ry="0.9" fill="#FF7B9C" />
    </g>
  );
}

function TinyHeart({ x = 58, y = 17, className = 'animal-heart-pop' }: { x?: number; y?: number; className?: string }) {
  return (
    <path
      className={className}
      d={`M${x} ${y + 3.4} C${x - 4.6} ${y} ${x - 4.4} ${y - 4.4} ${x} ${y - 1.5} C${x + 4.4} ${y - 4.4} ${x + 4.6} ${y} ${x} ${y + 3.4} Z`}
      fill="#FF5C8A"
    />
  );
}

function YumSparkles({ x = 68, y = 30, hop = false }: { x?: number; y?: number; hop?: boolean }) {
  const cls = hop ? 'animal-sparkle-pop-hop' : 'animal-sparkle-pop';
  return (
    <g fill="#FFC857" className={cls}>
      <path d={`M${x} ${y - 3.2} L${x + 0.9} ${y - 0.9} L${x + 3.2} ${y} L${x + 0.9} ${y + 0.9} L${x} ${y + 3.2} L${x - 0.9} ${y + 0.9} L${x - 3.2} ${y} L${x - 0.9} ${y - 0.9} Z`} />
      <path
        transform={`translate(${x + 11}, ${y + 5}) scale(0.65)`}
        d="M0 -3.2 L0.9 -0.9 L3.2 0 L0.9 0.9 L0 3.2 L-0.9 0.9 L-3.2 0 L-0.9 -0.9 Z"
        fill="#FFE291"
      />
    </g>
  );
}

function SteamWisps({ x = 69, y = 35, color = '#FFFFFF' }: { x?: number; y?: number; color?: string }) {
  return (
    <g fill="none" stroke={color} strokeWidth="1.25" strokeLinecap="round" opacity="0.72">
      <path
        className="food-steam"
        d={`M${x - 4} ${y} Q${x - 6.2} ${y - 3.5} ${x - 3.6} ${y - 7}`}
      />
      <path
        className="food-steam-delay"
        d={`M${x + 3.2} ${y - 0.8} Q${x + 5.2} ${y - 4.2} ${x + 2.8} ${y - 7.8}`}
      />
    </g>
  );
}

function CrunchCrumbs({
  x = 69,
  y = 38,
  colors = ['#FBBF24', '#F97316', '#FDE68A'],
  hop = false,
}: {
  x?: number;
  y?: number;
  colors?: [string, string, string];
  hop?: boolean;
}) {
  const c1 = hop ? 'food-crumb-a-hop' : 'food-crumb-a';
  const c2 = hop ? 'food-crumb-b-hop' : 'food-crumb-b';
  const c3 = hop ? 'food-crumb-c-hop' : 'food-crumb-c';
  return (
    <g>
      <circle className={c1} cx={x - 1} cy={y} r="1.45" fill={colors[0]} />
      <rect className={c2} x={x + 1} y={y - 1} width="2.4" height="2" rx="0.7" transform={`rotate(24 ${x + 2} ${y})`} fill={colors[1]} />
      <circle className={c3} cx={x} cy={y - 1.5} r="1.15" fill={colors[2]} />
    </g>
  );
}

function RoarWaves({ x = 52, y = 24 }: { x?: number; y?: number }) {
  return (
    <g fill="none" strokeLinecap="round">
      <path
        className="animal-roar-wave"
        d={`M${x} ${y - 6} Q${x + 5.5} ${y} ${x} ${y + 6}`}
        stroke="#FF9F1C"
        strokeWidth="2.3"
      />
      <path
        className="animal-roar-wave-2"
        d={`M${x + 6} ${y - 10} Q${x + 14} ${y} ${x + 6} ${y + 10}`}
        stroke="#FF6B35"
        strokeWidth="2"
      />
      <path
        className="animal-roar-wave-2"
        d={`M${x + 12} ${y - 13} Q${x + 22} ${y} ${x + 12} ${y + 13}`}
        stroke="#FFC857"
        strokeWidth="1.6"
      />
    </g>
  );
}

function GroundShadow({ cx = 30, rx = 14 }: { cx?: number; rx?: number }) {
  return <ellipse cx={cx} cy="46.2" rx={rx} ry="2.2" fill="#201C2B" opacity="0.11" />;
}

function DetailedFishSnack({ x = 69, y = 39 }: { x?: number; y?: number }) {
  return (
    <g>
      {/* Tail fin (bite 2) */}
      <g className="food-bite-2">
        <path d={`M${x + 4.8} ${y} L${x + 10} ${y - 3.6} L${x + 8.9} ${y} L${x + 10} ${y + 3.6} Z`} fill="#0284C7" stroke="#0369A1" strokeWidth="0.45" />
        <path d={`M${x + 5.8} ${y} L${x + 9.2} ${y - 2} M${x + 5.8} ${y} L${x + 9.2} ${y + 2}`} stroke="#BAE6FD" strokeWidth="0.5" strokeLinecap="round" />
      </g>
      {/* Back/body middle with scales (bite 3) */}
      <g className="food-bite-3">
        <ellipse cx={x - 0.5} cy={y} rx="6.4" ry="3.2" fill="url(#ml-snack-fish)" stroke="#0369A1" strokeWidth="0.5" />
        {/* Soft white belly */}
        <path d={`M${x - 4.8} ${y + 0.8} Q${x} ${y + 3.2} ${x + 4.2} ${y + 0.6}`} fill="#E0F2FE" opacity="0.7" />
        {/* Scales arcs */}
        <path
          d={`M${x - 1} ${y - 1.2} Q${x + 0.4} ${y} ${x - 1} ${y + 1.2} M${x + 1.4} ${y - 1.3} Q${x + 2.8} ${y} ${x + 1.4} ${y + 1.3} M${x + 3.4} ${y - 1} Q${x + 4.4} ${y} ${x + 3.4} ${y + 1}`}
          fill="none"
          stroke="#0C4A6E"
          strokeWidth="0.55"
          opacity="0.55"
        />
        {/* Tiny dorsal fin */}
        <path d={`M${x - 2} ${y - 3} Q${x + 0.4} ${y - 5.2} ${x + 2.6} ${y - 2.8} Z`} fill="#0EA5E9" />
      </g>
      {/* Head + gills + eye (bite 1) */}
      <g className="food-bite-1">
        <path d={`M${x - 3.1} ${y - 2.6} C${x - 7.6} ${y - 2.2} ${x - 7.6} ${y + 2.2} ${x - 3.1} ${y + 2.6}`} fill="#38BDF8" stroke="#0369A1" strokeWidth="0.45" />
        <path d={`M${x - 3} ${y - 1.9} Q${x - 1.8} ${y} ${x - 3} ${y + 1.9}`} fill="none" stroke="#0C4A6E" strokeWidth="0.6" />
        <circle cx={x - 4.7} cy={y - 0.7} r="0.85" fill="#0F172A" />
        <circle cx={x - 4.9} cy={y - 0.9} r="0.32" fill="#FFFFFF" />
      </g>
    </g>
  );
}

function DetailedFoodBowl({
  x = 69,
  y = 43.2,
  food = 'kibble',
}: {
  x?: number;
  y?: number;
  food?: 'kibble' | 'fish' | 'honey';
}) {
  if (food === 'honey') {
    return (
      <g>
        <ellipse cx={x} cy={y + 2.8} rx="10.2" ry="2.3" fill="#201C2B" opacity="0.12" />
        <SteamWisps x={x} y={y - 9} color="#FFE291" />
        <CrunchCrumbs x={x} y={y - 5.5} colors={['#FFB703', '#FB8500', '#FFF3B0']} />
        {/* Wooden honey dipper sticking out (bite 1) */}
        <g className="food-bite-1">
          <line x1={x + 2.5} y1={y - 7.5} x2={x + 9.2} y2={y - 14.5} stroke="#9C6644" strokeWidth="1.9" strokeLinecap="round" />
          <ellipse cx={x + 2.3} cy={y - 7.3} rx="3.1" ry="2" transform={`rotate(-45 ${x + 2.3} ${y - 7.3})`} fill="#D4A373" stroke="#7F4F24" strokeWidth="0.5" />
          <path d={`M${x + 0.8} ${y - 8.6} L${x + 3.8} ${y - 5.6} M${x + 1.8} ${y - 9.2} L${x + 4.4} ${y - 6.6}`} stroke="#7F4F24" strokeWidth="0.55" />
        </g>
        {/* Hexagonal honeycomb chunk (bite 2) */}
        <g className="food-bite-2">
          <polygon points={`${x - 6.5},${y - 8.6} ${x - 2.4},${y - 10.6} ${x + 1},${y - 8.6} ${x + 1},${y - 5.2} ${x - 2.4},${y - 3.6} ${x - 6.5},${y - 5.2}`} fill="#F59E0B" stroke="#B45309" strokeWidth="0.55" />
          <circle cx={x - 3.8} cy={y - 7.4} r="0.9" fill="#B45309" opacity="0.45" />
          <circle cx={x - 1.2} cy={y - 7.1} r="0.8" fill="#B45309" opacity="0.45" />
          <circle cx={x - 2.6} cy={y - 5.5} r="0.75" fill="#B45309" opacity="0.45" />
        </g>
        {/* Thick overflowing golden honey */}
        <g className="food-bite-3">
          <ellipse cx={x} cy={y - 5.8} rx="7.6" ry="2.7" fill="#FFC300" stroke="#D97706" strokeWidth="0.45" />
          <path
            d={`M${x - 6.2} ${y - 4.8} Q${x - 5.2} ${y - 0.5} ${x - 3.4} ${y - 3.6} Q${x - 1.2} ${y + 0.9} ${x + 1.2} ${y - 3.4} Q${x + 3.4} ${y - 0.2} ${x + 4.8} ${y - 3.4} Q${x + 6} ${y - 1.8} ${x + 6.4} ${y - 4.8}`}
            fill="url(#ml-honey-drip)"
          />
          <ellipse cx={x - 2.5} cy={y - 6.6} rx="2.5" ry="0.8" fill="#FFF7CC" opacity="0.85" />
        </g>
        {/* Terracotta honey pot body */}
        <path
          d={`M${x - 8.6} ${y - 4.8} C${x - 10.6} ${y - 0.2} ${x - 9.2} ${y + 2.8} ${x - 5.8} ${y + 3.2} L${x + 5.8} ${y + 3.2} C${x + 9.2} ${y + 2.8} ${x + 10.6} ${y - 0.2} ${x + 8.6} ${y - 4.8} Z`}
          fill="url(#ml-honey-pot)"
          stroke="#7C2D12"
          strokeWidth="0.55"
        />
        {/* Rim & twine band */}
        <ellipse cx={x} cy={y - 4.8} rx="8.6" ry="2.2" fill="#D97706" stroke="#92400E" strokeWidth="0.55" />
        <ellipse cx={x} cy={y - 5.1} rx="7.2" ry="1.5" fill="#78350F" opacity="0.35" />
        <path d={`M${x - 8.8} ${y - 1} Q${x} ${y + 0.8} ${x + 8.8} ${y - 1}`} fill="none" stroke="#FDE68A" strokeWidth="0.9" opacity="0.8" />
        <text x={x} y={y + 1.9} textAnchor="middle" fontSize="3.4" fontWeight="700" fill="#FFF7ED" opacity="0.92">H</text>
      </g>
    );
  }

  return (
    <g>
      <ellipse cx={x} cy={y + 2.7} rx="10.8" ry="2.3" fill="#201C2B" opacity="0.12" />
      <SteamWisps x={x} y={y - 7.5} color={food === 'fish' ? '#CFFAFE' : '#FEF3C7'} />
      <CrunchCrumbs
        x={x}
        y={y - 5.2}
        colors={food === 'fish' ? ['#38BDF8', '#E0F2FE', '#FBBF24'] : ['#A06B3A', '#FFF5E1', '#D97706']}
      />
      {food === 'kibble' && (
        <g>
          {/* Base mound of shaded kibble (bite 3) */}
          <g className="food-bite-3">
            <ellipse cx={x - 4.8} cy={y - 3} rx="2.3" ry="1.9" fill="#6F4320" />
            <ellipse cx={x - 1.2} cy={y - 2.4} rx="2.4" ry="1.9" fill="#8B5A2B" />
            <ellipse cx={x + 2.8} cy={y - 2.7} rx="2.3" ry="1.9" fill="#7A4B23" />
            <ellipse cx={x + 5.6} cy={y - 3.2} rx="2" ry="1.7" fill="#6F4320" />
            <circle cx={x - 1.6} cy={y - 3} r="0.6" fill="#C68E58" />
          </g>
          {/* Upper kibble pile (bite 2) */}
          <g className="food-bite-2">
            <ellipse cx={x - 3.2} cy={y - 4.9} rx="2.3" ry="1.9" fill="#9E6837" />
            <ellipse cx={x + 0.4} cy={y - 5.3} rx="2.5" ry="2" fill="#865328" />
            <ellipse cx={x + 3.8} cy={y - 4.6} rx="2.2" ry="1.8" fill="#A9713D" />
            <circle cx={x - 3.6} cy={y - 5.5} r="0.55" fill="#E3B382" />
            <circle cx={x + 0.1} cy={y - 6} r="0.6" fill="#D9A06C" />
            <circle cx={x + 3.4} cy={y - 5.2} r="0.55" fill="#E8BE96" />
          </g>
          {/* Crunchy dog bone biscuit on top (bite 1) */}
          <g className="food-bite-1">
            <g transform={`rotate(-14 ${x} ${y - 7.8})`}>
              <rect x={x - 4.6} y={y - 9} width="9.2" height="2.4" rx="1" fill="#FFF7EB" stroke="#D4B895" strokeWidth="0.5" />
              <circle cx={x - 4.8} cy={y - 8.9} r="1.3" fill="#FFF7EB" stroke="#D4B895" strokeWidth="0.45" />
              <circle cx={x - 4.8} cy={y - 6.7} r="1.3" fill="#FFF7EB" stroke="#D4B895" strokeWidth="0.45" />
              <circle cx={x + 4.8} cy={y - 8.9} r="1.3" fill="#FFF7EB" stroke="#D4B895" strokeWidth="0.45" />
              <circle cx={x + 4.8} cy={y - 6.7} r="1.3" fill="#FFF7EB" stroke="#D4B895" strokeWidth="0.45" />
              <rect x={x - 4.2} y={y - 8.7} width="8.4" height="1.8" rx="0.6" fill="#FFFBF5" />
            </g>
          </g>
        </g>
      )}
      {food === 'fish' && (
        <g>
          <DetailedFishSnack x={x} y={y - 5.2} />
          {/* Cute tiny shrimp nib on side (bite 1) */}
          <g className="food-bite-1">
            <path d={`M${x - 6.5} ${y - 3.6} C${x - 8.8} ${y - 4.2} ${x - 8.8} ${y - 6.4} ${x - 6.2} ${y - 6.5}`} fill="none" stroke="#FB7185" strokeWidth="1.9" strokeLinecap="round" />
            <circle cx={x - 6.2} cy={y - 6.5} r="0.9" fill="#FDA4AF" />
          </g>
        </g>
      )}
      {/* Ceramic bowl base */}
      <path
        d={`M${x - 10.6} ${y - 2.6} L${x + 10.6} ${y - 2.6} L${x + 8.4} ${y + 2.9} Q${x} ${y + 3.8} ${x - 8.4} ${y + 2.9} Z`}
        fill={food === 'fish' ? 'url(#ml-bowl-teal)' : 'url(#ml-bowl-purple)'}
        stroke={food === 'fish' ? '#0F766E' : '#4C1D95'}
        strokeWidth="0.5"
      />
      <ellipse cx={x} cy={y - 2.6} rx="10.6" ry="2.2" fill={food === 'fish' ? '#5EEAD4' : '#A78BFA'} stroke={food === 'fish' ? '#0D9488' : '#5B21B6'} strokeWidth="0.45" />
      <ellipse cx={x} cy={y - 2.6} rx="9" ry="1.4" fill={food === 'fish' ? '#115E59' : '#3B0764'} opacity="0.28" />
      {/* Glossy bowl streak */}
      <path d={`M${x - 6.5} ${y - 0.8} L${x - 5} ${y + 2}`} stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round" opacity="0.35" />
      {/* Cute emblem on front of bowl */}
      {food === 'fish' ? (
        <g fill="#FFFFFF" opacity="0.88">
          <circle cx={x} cy={y + 1.1} r="1.1" />
          <circle cx={x - 1.5} cy={y - 0.1} r="0.55" />
          <circle cx={x} cy={y - 0.6} r="0.55" />
          <circle cx={x + 1.5} cy={y - 0.1} r="0.55" />
        </g>
      ) : (
        <g fill="#FFFFFF" opacity="0.88">
          <rect x={x - 2.6} y={y - 0.1} width="5.2" height="1.4" rx="0.6" />
          <circle cx={x - 2.8} cy={y - 0.2} r="0.85" />
          <circle cx={x - 2.8} cy={y + 1.2} r="0.85" />
          <circle cx={x + 2.8} cy={y - 0.2} r="0.85" />
          <circle cx={x + 2.8} cy={y + 1.2} r="0.85" />
        </g>
      )}
    </g>
  );
}

function SavannahBone({ x = 72, y = 44 }: { x?: number; y?: number }) {
  return (
    <g>
      <ellipse cx={x} cy={y + 2.2} rx="9.5" ry="1.8" fill="#201C2B" opacity="0.1" />
      {/* Grass tufts */}
      <path d={`M${x - 9} ${y + 1.5} L${x - 11} ${y - 3.5} M${x - 7.5} ${y + 1.5} L${x - 7} ${y - 4.5} M${x + 8} ${y + 1.5} L${x + 10} ${y - 3.5}`} stroke="#65A30D" strokeWidth="1.3" strokeLinecap="round" />
      {/* Juicy meat-on-bone */}
      <rect x={x - 5.2} y={y - 2} width="10.8" height="2.4" rx="1" fill="#FFF7EB" stroke="#D6CCC2" strokeWidth="0.45" />
      <circle cx={x + 5.8} cy={y - 1.9} r="1.25" fill="#FFF7EB" stroke="#D6CCC2" strokeWidth="0.45" />
      <circle cx={x + 5.8} cy={y + 0.3} r="1.25" fill="#FFF7EB" stroke="#D6CCC2" strokeWidth="0.45" />
      <ellipse cx={x - 2} cy={y - 0.8} rx="5.2" ry="3.3" fill="#DC2626" stroke="#991B1B" strokeWidth="0.55" />
      <ellipse cx={x - 1} cy={y - 0.8} rx="3.4" ry="2.1" fill="#EF4444" />
      <circle cx={x - 2.6} cy={y - 1.6} r="0.85" fill="#FEE2E2" opacity="0.7" />
    </g>
  );
}

function renderDetailedAnimalScene(id: string) {
  switch (id) {
    case 'cat':
      return (
        <>
          <DetailedFoodBowl x={70} y={43} food="fish" />
          <YumSparkles x={64} y={28} />
          <TinyHeart x={56} y={16} />
          <g className="animal-roam-eat">
            <GroundShadow cx={30} rx={12.5} />
            {/* Striped curly tail */}
            <g className="animal-tail-slow">
              <path
                d="M17.5 38 C10 35 8 27 13.5 23.5"
                fill="none"
                stroke="#E68A3E"
                strokeWidth="4.4"
                strokeLinecap="round"
              />
              <path
                d="M11.6 31.2 L14.5 29.8 M10.6 27.6 L13.6 26.8"
                stroke="#B45E1C"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </g>
            {/* Body with soft shading */}
            <ellipse cx="30" cy="37.2" rx="11" ry="7.6" fill="url(#ml-cat-fur)" />
            <ellipse cx="30" cy="38.2" rx="6.2" ry="4.9" fill="#FFF3E0" />
            {/* Little collar bell */}
            <path d="M23.2 31.8 Q30 34.8 36.8 31.8" fill="none" stroke="#6C4CF1" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="30" cy="34.2" r="2.1" fill="#FFD166" stroke="#B7791F" strokeWidth="0.6" />
            {/* Paws stepping */}
            <ellipse className="animal-step-l" cx="24" cy="43.5" rx="3.7" ry="2.2" fill="#FFF3E0" stroke="#E0B88C" strokeWidth="0.6" />
            <ellipse className="animal-step-r" cx="36" cy="43.5" rx="3.7" ry="2.2" fill="#FFF3E0" stroke="#E0B88C" strokeWidth="0.6" />
            {/* Ears */}
            <g className="animal-ear-l">
              <path d="M18.2 21 L16.2 7.5 L28 14.5 Z" fill="#F4A259" stroke="#C9732B" strokeWidth="1" strokeLinejoin="round" />
              <path d="M19.8 18.8 L18.5 11.2 L25.2 15.2 Z" fill="#FFC2CE" />
            </g>
            <g className="animal-ear-r">
              <path d="M41.8 21 L43.8 7.5 L32 14.5 Z" fill="#F4A259" stroke="#C9732B" strokeWidth="1" strokeLinejoin="round" />
              <path d="M40.2 18.8 L41.5 11.2 L34.8 15.2 Z" fill="#FFC2CE" />
            </g>
            {/* Detailed Head */}
            <ellipse cx="30" cy="23.8" rx="13.8" ry="11.4" fill="url(#ml-cat-head)" stroke="#D98B45" strokeWidth="0.8" />
            <path d="M17.2 24.5 L14.5 25.5 L17.6 27.6 M42.8 24.5 L45.5 25.5 L42.4 27.6" fill="#F9B872" />
            <path d="M26.8 13.6 L27.4 17.5 M30 12.8 L30 17.2 M33.2 13.6 L32.6 17.5" stroke="#B8621E" strokeWidth="1.7" strokeLinecap="round" />
            <DetailedEyes y={23.2} leftX={24.2} rightX={35.8} r={2.6} irisColor="#231D2B" />
            <Cheeks y={27.5} leftX={20.2} rightX={39.8} mode="roam" />
            <path d="M28.2 26.4 L31.8 26.4 L30 28.4 Z" fill="#FF7B9C" />
            <path d="M30 28.4 Q28 30.8 25.6 29.2 M30 28.4 Q32 30.8 34.4 29.2" fill="none" stroke="#5E3A24" strokeWidth="1.3" strokeLinecap="round" />
            <ChewMouth x={30} y={30.4} />
            <path d="M18.6 26.2 L12.8 25.2 M18.6 28.2 L13.2 29.4 M41.4 26.2 L47.2 25.2 M41.4 28.2 L46.8 29.4" stroke="#8C5A34" strokeWidth="1" strokeLinecap="round" />
          </g>
        </>
      );

    case 'dog':
      return (
        <>
          <DetailedFoodBowl x={70} y={43} food="kibble" />
          <YumSparkles x={63} y={27} />
          <TinyHeart x={56} y={15} />
          <g className="animal-roam-eat">
            <GroundShadow cx={30} rx={12.8} />
            <path
              className="animal-tail"
              d="M18 36 C11 30 9 23 13 20"
              fill="none"
              stroke="#B57A4A"
              strokeWidth="4.4"
              strokeLinecap="round"
            />
            <ellipse cx="30" cy="37.2" rx="10.8" ry="7.4" fill="url(#ml-dog-fur)" />
            <ellipse cx="30" cy="38.2" rx="6" ry="4.8" fill="#FFF3E4" />
            <path d="M22.5 31.8 Q30 35.6 37.5 31.8 L30 38.2 Z" fill="#6C4CF1" />
            <circle cx="30" cy="34.2" r="2.2" fill="#FFD166" />
            <ellipse className="animal-step-l" cx="24" cy="43.5" rx="3.8" ry="2.2" fill="#FFF3E4" stroke="#CFA178" strokeWidth="0.6" />
            <ellipse className="animal-step-r" cx="36" cy="43.5" rx="3.8" ry="2.2" fill="#FFF3E4" stroke="#CFA178" strokeWidth="0.6" />
            <g className="animal-ear-l">
              <ellipse cx="16.5" cy="24" rx="5.3" ry="9.4" transform="rotate(14 16.5 24)" fill="#7E4E32" />
              <ellipse cx="17" cy="24.5" rx="3" ry="6.2" transform="rotate(14 17 24.5)" fill="#966142" opacity="0.55" />
            </g>
            <g className="animal-ear-r">
              <ellipse cx="43.5" cy="24" rx="5.3" ry="9.4" transform="rotate(-14 43.5 24)" fill="#7E4E32" />
              <ellipse cx="43" cy="24.5" rx="3" ry="6.2" transform="rotate(-14 43 24.5)" fill="#966142" opacity="0.55" />
            </g>
            <ellipse cx="30" cy="23" rx="13" ry="11.2" fill="url(#ml-dog-head)" stroke="#C68B59" strokeWidth="0.8" />
            <ellipse cx="24.8" cy="17.2" rx="2.6" ry="1.3" fill="#FFF3E4" opacity="0.85" />
            <ellipse cx="35.2" cy="17.2" rx="2.6" ry="1.3" fill="#FFF3E4" opacity="0.85" />
            <ellipse cx="30" cy="27.2" rx="6.8" ry="5" fill="#FFF6EC" />
            <DetailedEyes y={21.2} leftX={24.5} rightX={35.5} r={2.6} />
            <Cheeks y={26} leftX={20.5} rightX={39.5} mode="roam" />
            <ellipse className="animal-tongue" cx="30" cy="31" rx="2.5" ry="3.3" fill="#FF6B8A" />
            <ellipse cx="30" cy="25.6" rx="3.3" ry="2.3" fill="#2E2018" />
            <ellipse cx="29" cy="24.8" rx="1" ry="0.55" fill="#FFFFFF" opacity="0.65" />
            <path d="M30 27.6 Q27.5 30 25.2 28.5 M30 27.6 Q32.5 30 34.8 28.5" fill="none" stroke="#4D3324" strokeWidth="1.25" strokeLinecap="round" />
            <ChewMouth x={30} y={29.6} />
          </g>
        </>
      );

    case 'penguin':
      return (
        <>
          {/* Detailed faceted ice platter with fish + salmon nigiri */}
          <g>
            <ellipse cx="71" cy="45.8" rx="12.2" ry="2.4" fill="#201C2B" opacity="0.1" />
            <ellipse cx="71" cy="43.8" rx="12" ry="3.2" fill="url(#ml-ice-plate)" stroke="#38BDF8" strokeWidth="0.7" />
            <path d="M62 43.2 L67 44.5 M75 42.4 L80 43.8" stroke="#FFFFFF" strokeWidth="0.9" strokeLinecap="round" opacity="0.8" />
            <CrunchCrumbs x={70} y={38.5} colors={['#7DD3FC', '#FFFFFF', '#FB923C']} hop />
            {/* Salmon nigiri side piece (bite 1) */}
            <g className="food-bite-1-hop">
              <rect x="61.5" y="39.8" width="6.2" height="3.2" rx="1.4" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.45" />
              <path d="M61.2 40.4 Q64.6 37.8 68 40.4 L67.6 41.2 Q64.6 39.2 61.6 41.2 Z" fill="#FB923C" />
              <path d="M62.6 39.8 L63.2 41 M64.8 39.4 L65.2 40.6" stroke="#FED7AA" strokeWidth="0.6" strokeLinecap="round" />
            </g>
            {/* Detailed blue fish on ice platter */}
            <g transform="translate(3.5, 2.2)">
              <DetailedFishSnack x={71} y={39.4} />
            </g>
          </g>
          <YumSparkles x={63} y={28} hop />
          <TinyHeart x={56} y={15} className="animal-heart-pop-hop" />
          <g className="animal-hop-eat">
            <GroundShadow cx={30} rx={12} />
            <ellipse className="animal-step-l" cx="24.5" cy="43.5" rx="4.8" ry="2.4" fill="#FFA41B" />
            <ellipse className="animal-step-r" cx="35.5" cy="43.5" rx="4.8" ry="2.4" fill="#FFA41B" />
            <g className="animal-wing-l">
              <ellipse cx="16.5" cy="30" rx="4.3" ry="9.4" transform="rotate(24 16.5 30)" fill="#243044" />
            </g>
            <g className="animal-wing-r">
              <ellipse cx="43.5" cy="30" rx="4.3" ry="9.4" transform="rotate(-24 43.5 30)" fill="#243044" />
            </g>
            <ellipse cx="30" cy="27.2" rx="13.8" ry="15.8" fill="#2B3445" />
            <ellipse cx="25" cy="16" rx="4.5" ry="2" transform="rotate(-22 25 16)" fill="#FFFFFF" opacity="0.16" />
            <path
              d="M20 24 C20 16.2 25.2 15.2 30 19.2 C34.8 15.2 40 16.2 40 24 C41.6 30.8 39.6 40.8 30 40.8 C20.4 40.8 18.4 30.8 20 24 Z"
              fill="#F8FAFC"
            />
            <DetailedEyes y={21.8} leftX={24.8} rightX={35.2} r={2.4} />
            <Cheeks y={26} leftX={21.2} rightX={38.8} fill="#FF97B7" mode="hop" />
            <path d="M26.2 24.8 Q30 23 33.8 24.8 Q30 30 26.2 24.8 Z" fill="#FFB703" stroke="#E08E00" strokeWidth="0.6" />
            <ChewMouth x={30} y={27.2} hop fill="#B45309" />
            <path d="M19 31.8 Q30 35.2 41 31.8" fill="none" stroke="#22C7B8" strokeWidth="3.5" strokeLinecap="round" />
            <rect x="33.2" y="32" width="4" height="7" rx="1.6" fill="#22C7B8" />
          </g>
        </>
      );

    case 'rabbit':
      return (
        <>
          {/* Detailed garden carrot + ripe strawberry */}
          <g>
            <ellipse cx="72" cy="45.8" rx="11.5" ry="2" fill="#201C2B" opacity="0.1" />
            <CrunchCrumbs x={69} y={39.5} colors={['#FF7A21', '#FB7185', '#4ADE80']} hop />
            {/* Tiny fresh strawberry (bite 1) */}
            <g className="food-bite-1-hop">
              <path d="M62.5 40.2 C60 40.2 59.5 43.4 62.5 45.2 C65.5 43.4 65 40.2 62.5 40.2 Z" fill="#EF4444" stroke="#B91C1C" strokeWidth="0.45" />
              <path d="M60.8 40.2 L62.5 38.8 L64.2 40.2 L62.5 40.6 Z" fill="#22C55E" />
              <circle cx="61.5" cy="41.8" r="0.38" fill="#FDE047" />
              <circle cx="63.3" cy="42.1" r="0.38" fill="#FDE047" />
              <circle cx="62.4" cy="43.5" r="0.38" fill="#FDE047" />
            </g>
            {/* Shaded carrot body + feathery green leaves */}
            <g className="food-bite-2-hop">
              <path d="M65.8 43.4 L71 40.2 L71.4 43.6 Z" fill="#FF8C3B" stroke="#D95D0C" strokeWidth="0.5" />
            </g>
            <g className="food-bite-3-hop">
              <path d="M69.2 41.2 L78.8 36.2 Q81.4 40.6 77.6 43.8 L69.8 43.8 Z" fill="url(#ml-carrot)" stroke="#C2410C" strokeWidth="0.6" />
              <path d="M72.2 39.8 L73.2 41.6 M75.2 38.4 L76.2 40.8 M77.2 41 L77.6 42.6" stroke="#9A3412" strokeWidth="0.7" strokeLinecap="round" opacity="0.65" />
              <path d="M71.8 38.8 L76.8 36.6" stroke="#FED7AA" strokeWidth="0.9" strokeLinecap="round" opacity="0.75" />
              {/* Feathery leafy carrot top */}
              <path d="M78.6 37 C80.5 31.2 83.2 31.8 80.2 36.6" fill="none" stroke="#16A34A" strokeWidth="1.9" strokeLinecap="round" />
              <path d="M79.2 37.8 C83 33.4 85.8 35.4 81 38.4" fill="none" stroke="#22C55E" strokeWidth="2" strokeLinecap="round" />
              <path d="M79.5 39 C84.2 37.8 85.5 40.6 80.8 40.5" fill="none" stroke="#4ADE80" strokeWidth="1.7" strokeLinecap="round" />
            </g>
          </g>
          <YumSparkles x={64} y={29} hop />
          <TinyHeart x={56} y={15} className="animal-heart-pop-hop" />
          <g className="animal-hop-eat">
            <GroundShadow cx={30} rx={12} />
            <circle cx="19" cy="39" r="3.9" fill="#FFFFFF" stroke="#E4D7E4" strokeWidth="1" />
            <g className="animal-ear-l">
              <ellipse cx="23" cy="11.8" rx="4.4" ry="10.2" transform="rotate(-12 23 11.8)" fill="#FFF8FA" stroke="#E2D5E2" strokeWidth="1" />
              <ellipse cx="23" cy="12.2" rx="2.2" ry="7.2" transform="rotate(-12 23 12.2)" fill="#FFB3CB" />
            </g>
            <g className="animal-ear-r">
              <ellipse cx="37" cy="11.8" rx="4.4" ry="10.2" transform="rotate(12 37 11.8)" fill="#FFF8FA" stroke="#E2D5E2" strokeWidth="1" />
              <ellipse cx="37" cy="12.2" rx="2.2" ry="7.2" transform="rotate(12 37 12.2)" fill="#FFB3CB" />
            </g>
            <ellipse cx="30" cy="37.4" rx="10" ry="7" fill="#FFF8FA" stroke="#E2D5E2" strokeWidth="1" />
            <ellipse cx="30" cy="25.8" rx="12.8" ry="10.4" fill="#FFFFFF" stroke="#E2D5E2" strokeWidth="1" />
            <DetailedEyes y={25.2} leftX={24.5} rightX={35.5} r={2.45} />
            <Cheeks y={29.2} leftX={20.2} rightX={39.8} fill="#FFA6C1" mode="hop" />
            <ellipse cx="30" cy="28" rx="2.1" ry="1.5" fill="#FF7EA5" />
            <path d="M30 29.5 L30 30.8 M30 30.8 Q28.2 32.2 26.5 31 M30 30.8 Q31.8 32.2 33.5 31" fill="none" stroke="#6E5966" strokeWidth="1.2" strokeLinecap="round" />
            <ChewMouth x={30} y={31.2} hop />
            <ellipse className="animal-step-l" cx="24" cy="43.5" rx="4.1" ry="2.2" fill="#FFF8FA" stroke="#E2D5E2" strokeWidth="0.9" />
            <ellipse className="animal-step-r" cx="36" cy="43.5" rx="4.1" ry="2.2" fill="#FFF8FA" stroke="#E2D5E2" strokeWidth="0.9" />
          </g>
        </>
      );

    case 'fish':
      return (
        <>
          {/* Staggered golden flakes + spirulina pellets */}
          <g className="animal-flake-drop">
            <ellipse cx="66" cy="18" rx="3.1" ry="1.5" transform="rotate(-18 66 18)" fill="#FBBF24" stroke="#D97706" strokeWidth="0.4" />
            <circle cx="62" cy="23.5" r="1.6" fill="#22C55E" />
            <ellipse cx="70" cy="26" rx="2.4" ry="1.1" transform="rotate(24 70 26)" fill="#F59E0B" />
          </g>
          <g className="animal-flake-drop-2">
            <ellipse cx="72" cy="17" rx="2.8" ry="1.3" transform="rotate(14 72 17)" fill="#FDE047" stroke="#CA8A04" strokeWidth="0.35" />
            <circle cx="65" cy="25" r="1.45" fill="#F97316" />
          </g>
          <CrunchCrumbs x={66} y={24} colors={['#7DE2FC', '#FFFFFF', '#FDE047']} />
          {/* Rising water bubbles */}
          <circle cx="77" cy="14" r="2.5" fill="#7DE2FC" opacity="0.72" stroke="#FFFFFF" strokeWidth="0.5" />
          <circle cx="71" cy="9.2" r="1.6" fill="#B5EEFF" opacity="0.88" />
          <circle cx="79" cy="22" r="1.2" fill="#E0F2FE" opacity="0.8" />
          <YumSparkles x={64} y={20} />
          <TinyHeart x={56} y={13} />
          <g className="animal-swim-eat">
            <path
              className="animal-fin"
              d="M17.5 26 L6 16.5 C4.2 22 4.2 30 6 35.5 Z"
              fill="#FF771D"
              stroke="#D95700"
              strokeWidth="0.7"
            />
            <path d="M23 16.2 C27.5 8 36.5 9.2 39.5 17.5 Z" fill="#FF9234" stroke="#D95700" strokeWidth="0.6" />
            <path d="M24 35.5 C27 41.8 34.5 41 36.5 34.8 Z" fill="#FF9234" stroke="#D95700" strokeWidth="0.6" />
            <ellipse cx="30" cy="26" rx="15.8" ry="11.2" fill="url(#ml-fish-body)" stroke="#D95700" strokeWidth="0.7" />
            <path d="M28 15 Q30 26 28 37 Q24.8 37.2 22.8 36.4 Q24.8 26 22.8 15.6 Z" fill="#FFFFFF" stroke="#2B211E" strokeWidth="0.45" opacity="0.96" />
            <path d="M38.5 16.5 Q40.2 26 38.5 35.5 Q36.2 36.2 34.5 36.6 Q36 26 34.5 15.4 Z" fill="#FFFFFF" stroke="#2B211E" strokeWidth="0.45" opacity="0.96" />
            <ellipse className="animal-wing-r" cx="27" cy="28.5" rx="3.8" ry="2.4" transform="rotate(16 27 28.5)" fill="#FFB347" stroke="#D95700" strokeWidth="0.8" />
            <ellipse cx="34" cy="19.5" rx="6" ry="2" transform="rotate(10 34 19.5)" fill="#FFFFFF" opacity="0.28" />
            <g className="animal-blink">
              <circle cx="40" cy="23.5" r="3.2" fill="#231D2B" />
              <circle cx="41" cy="22.4" r="1.1" fill="#FFFFFF" />
            </g>
            <ellipse className="animal-chew-cheek" cx="40.5" cy="28.4" rx="2.4" ry="1.3" fill="#FFD1DC" opacity="0.7" />
            <path d="M44.2 27.6 Q42.5 30 41 28.5" fill="none" stroke="#8E3B10" strokeWidth="1.25" strokeLinecap="round" />
            <ChewMouth x={44.6} y={27.8} fill="#7C2D12" />
          </g>
        </>
      );

    case 'lion':
      return (
        <>
          <SavannahBone x={74} y={44.2} />
          <RoarWaves x={52} y={24} />
          <g className="animal-prowl-roar">
            <GroundShadow cx={30} rx={15} />
            <path
              className="animal-tail"
              d="M16 36 C7.5 32 6 23 11 19"
              fill="none"
              stroke="#E6A13C"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle cx="10.8" cy="18.8" r="2.8" fill="#B85312" />
            <ellipse className="animal-step-l" cx="23.5" cy="43.5" rx="4.4" ry="2.6" fill="#FCD072" stroke="#D4952E" strokeWidth="0.6" />
            <ellipse className="animal-step-r" cx="36.5" cy="43.5" rx="4.4" ry="2.6" fill="#FCD072" stroke="#D4952E" strokeWidth="0.6" />
            <g className="animal-mane-puff">
              <circle cx="30" cy="23.5" r="17.2" fill="url(#ml-lion-mane)" />
              <circle cx="15.8" cy="17.2" r="5.2" fill="#BD5914" />
              <circle cx="44.2" cy="17.2" r="5.2" fill="#BD5914" />
              <circle cx="15.2" cy="28.2" r="5.2" fill="#B04F10" />
              <circle cx="44.8" cy="28.2" r="5.2" fill="#B04F10" />
              <circle cx="22.5" cy="10.2" r="5.2" fill="#C9641B" />
              <circle cx="37.5" cy="10.2" r="5.2" fill="#C9641B" />
              <circle cx="30" cy="8.8" r="5.6" fill="#D97724" />
            </g>
            <g className="animal-ear-l">
              <circle cx="20.2" cy="14" r="4.4" fill="#F9C05E" />
              <circle cx="20.2" cy="14" r="2.3" fill="#FFD6E0" />
            </g>
            <g className="animal-ear-r">
              <circle cx="39.8" cy="14" r="4.4" fill="#F9C05E" />
              <circle cx="39.8" cy="14" r="2.3" fill="#FFD6E0" />
            </g>
            <ellipse cx="30" cy="24.2" rx="12" ry="10.6" fill="url(#ml-lion-face)" />
            <ellipse cx="30" cy="28.2" rx="6.2" ry="4.6" fill="#FFF4D8" />
            <path d="M21.8 18.8 L26.2 20.1 M38.2 18.8 L33.8 20.1" stroke="#7C3F14" strokeWidth="1.4" strokeLinecap="round" />
            <DetailedEyes y={22.2} leftX={24.5} rightX={35.5} r={2.35} />
            <Cheeks y={26.8} leftX={20.8} rightX={39.2} fill="#FF9E9E" />
            <path d="M27.6 25.8 Q30 24.8 32.4 25.8 Q30 28.4 27.6 25.8 Z" fill="#5C3218" />
            <path className="animal-quiet-mouth" d="M30 28.2 Q28 30.6 25.8 29.2 M30 28.2 Q32 30.6 34.2 29.2" fill="none" stroke="#5C3218" strokeWidth="1.25" strokeLinecap="round" />
            <g className="animal-roar-mouth">
              <ellipse cx="30" cy="31" rx="5.2" ry="4.5" fill="#7F1D1D" stroke="#450A0A" strokeWidth="0.9" />
              <ellipse cx="30" cy="33.4" rx="3.4" ry="1.9" fill="#FF6B8A" />
              <path d="M26.2 27.6 L27.6 29.8 L29 27.4 M31 27.4 L32.4 29.8 L33.8 27.6" fill="#FFFFFF" />
              <path d="M27.2 34.2 L28.2 32.8 L29.2 34.4 M30.8 34.4 L31.8 32.8 L32.8 34.2" fill="#FFFFFF" />
            </g>
          </g>
        </>
      );

    case 'tiger':
      return (
        <>
          <SavannahBone x={74} y={44.2} />
          <RoarWaves x={52} y={24} />
          <g className="animal-prowl-roar">
            <GroundShadow cx={30} rx={13} />
            <path
              className="animal-tail"
              d="M17.5 37 C9.5 33 8 25 13 21"
              fill="none"
              stroke="#FF922B"
              strokeWidth="4.1"
              strokeLinecap="round"
            />
            <ellipse cx="30" cy="37" rx="10.4" ry="7.1" fill="#FF922B" />
            <ellipse cx="30" cy="38" rx="5.6" ry="4.7" fill="#FFF4E6" />
            <ellipse className="animal-step-l" cx="24" cy="43.5" rx="3.6" ry="2.2" fill="#FFF4E6" />
            <ellipse className="animal-step-r" cx="36" cy="43.5" rx="3.6" ry="2.2" fill="#FFF4E6" />
            <g className="animal-ear-l">
              <circle cx="19" cy="13.5" r="4.9" fill="#FF922B" />
              <circle cx="19" cy="13.5" r="2.7" fill="#FFE0B5" />
            </g>
            <g className="animal-ear-r">
              <circle cx="41" cy="13.5" r="4.9" fill="#FF922B" />
              <circle cx="41" cy="13.5" r="2.7" fill="#FFE0B5" />
            </g>
            <ellipse cx="30" cy="23.8" rx="13.8" ry="11.4" fill="url(#ml-tiger-face)" />
            <path d="M26.8 13.4 L27.6 17.5 M30 12.6 L30 17.2 M33.2 13.4 L32.4 17.5" stroke="#3B2618" strokeWidth="2" strokeLinecap="round" />
            <path d="M16.5 22 L20.8 22.8 M17 25.6 L21.2 25.8 M43.5 22 L39.2 22.8 M43 25.6 L38.8 25.8" stroke="#3B2618" strokeWidth="1.9" strokeLinecap="round" />
            <ellipse cx="30" cy="28" rx="6.5" ry="4.4" fill="#FFF4E6" />
            <DetailedEyes y={22.2} leftX={24.4} rightX={35.6} r={2.4} />
            <Cheeks y={26.8} leftX={20.2} rightX={39.8} />
            <path d="M28.2 26.2 L31.8 26.2 L30 28.4 Z" fill="#FF758F" />
            <path className="animal-quiet-mouth" d="M30 28.4 Q28.2 30.8 26.2 29.5 M30 28.4 Q31.8 30.8 33.8 29.5" fill="none" stroke="#3B2618" strokeWidth="1.25" strokeLinecap="round" />
            <g className="animal-roar-mouth">
              <ellipse cx="30" cy="31.2" rx="4.8" ry="4.1" fill="#7F1D1D" stroke="#3B2618" strokeWidth="0.8" />
              <ellipse cx="30" cy="33.4" rx="3" ry="1.6" fill="#FF6B8A" />
              <path d="M26.8 28.2 L28 30.2 L29.2 28.1 M30.8 28.1 L32 30.2 L33.2 28.2" fill="#FFFFFF" />
            </g>
          </g>
        </>
      );

    case 'panda':
      return (
        <>
          {/* Detailed multi-node bamboo stalk + fresh shoot */}
          <g>
            <ellipse cx="70" cy="45.8" rx="9" ry="2" fill="#201C2B" opacity="0.1" />
            <CrunchCrumbs x={68} y={32} colors={['#52B788', '#95D5B2', '#2D6A4F']} />
            {/* Main stalk */}
            <rect x="67.5" y="16" width="5" height="29.5" rx="2.2" fill="url(#ml-bamboo)" stroke="#1B4332" strokeWidth="0.55" />
            <rect x="68.8" y="17.5" width="1.1" height="26.5" rx="0.5" fill="#B7E4C7" opacity="0.65" />
            <path d="M67.2 24.5 L72.8 24.5 M67.2 33.2 L72.8 33.2 M67.2 40.5 L72.8 40.5" stroke="#1B4332" strokeWidth="1.1" strokeLinecap="round" />
            {/* Left juicy leaf (bite 1) */}
            <g className="food-bite-1">
              <path d="M67.8 29 Q59 23.5 57.5 29.5 Q62.5 32.8 67.8 30.6 Z" fill="#52B788" stroke="#1B4332" strokeWidth="0.45" />
              <path d="M67 29.6 L59.6 28.5" stroke="#B7E4C7" strokeWidth="0.55" strokeLinecap="round" />
            </g>
            {/* Upper right leaf (bite 2) */}
            <g className="food-bite-2">
              <path d="M72.2 21.5 Q80 15.5 82 21.5 Q77 25 72.2 23 Z" fill="#40916C" stroke="#1B4332" strokeWidth="0.45" />
              <path d="M73 22 L79.8 20.5" stroke="#95D5B2" strokeWidth="0.55" strokeLinecap="round" />
            </g>
            {/* Baby bamboo shoot at base (bite 3) */}
            <g className="food-bite-3">
              <path d="M72.8 45 L75.8 34.5 L79.5 45 Z" fill="#95D5B2" stroke="#2D6A4F" strokeWidth="0.5" />
              <path d="M74 41.2 L77.5 41.2 M74.6 38.2 L76.8 38.2" stroke="#40916C" strokeWidth="0.7" />
            </g>
          </g>
          <YumSparkles x={63} y={24} />
          <TinyHeart x={55} y={14} />
          <g className="animal-roam-eat">
            <GroundShadow cx={30} rx={12.5} />
            <g className="animal-ear-l"><circle cx="19" cy="13.2" r="5.1" fill="#2A2633" /></g>
            <g className="animal-ear-r"><circle cx="41" cy="13.2" r="5.1" fill="#2A2633" /></g>
            <ellipse cx="30" cy="37.2" rx="10.8" ry="7.1" fill="#FFFFFF" stroke="#DFDBEA" strokeWidth="1" />
            <ellipse cx="20.6" cy="35.8" rx="3.5" ry="5.6" transform="rotate(28 20.6 35.8)" fill="#2A2633" />
            <ellipse cx="39.4" cy="35.8" rx="3.5" ry="5.6" transform="rotate(-28 39.4 35.8)" fill="#2A2633" />
            <ellipse cx="30" cy="23.8" rx="13.8" ry="11.4" fill="#FFFFFF" stroke="#DFDBEA" strokeWidth="1.1" />
            <ellipse cx="23.6" cy="23.8" rx="4.5" ry="3.8" transform="rotate(-16 23.6 23.8)" fill="#2A2633" />
            <ellipse cx="36.4" cy="23.8" rx="4.5" ry="3.8" transform="rotate(16 36.4 23.8)" fill="#2A2633" />
            <g className="animal-blink">
              <circle cx="24.2" cy="23.6" r="1.9" fill="#FFFFFF" />
              <circle cx="24.2" cy="23.6" r="1.1" fill="#17141F" />
              <circle cx="23.8" cy="23" r="0.45" fill="#FFFFFF" />
              <circle cx="35.8" cy="23.6" r="1.9" fill="#FFFFFF" />
              <circle cx="35.8" cy="23.6" r="1.1" fill="#17141F" />
              <circle cx="35.4" cy="23" r="0.45" fill="#FFFFFF" />
            </g>
            <Cheeks y={28.2} leftX={20.2} rightX={39.8} mode="roam" />
            <ellipse cx="30" cy="27.4" rx="2.7" ry="1.9" fill="#2A2633" />
            <path d="M30 29.3 Q28.2 31.4 26.2 30 M30 29.3 Q31.8 31.4 33.8 30" fill="none" stroke="#2A2633" strokeWidth="1.25" strokeLinecap="round" />
            <ChewMouth x={30} y={30.4} />
            <ellipse className="animal-step-l" cx="24" cy="43.5" rx="3.9" ry="2.4" fill="#2A2633" />
            <ellipse className="animal-step-r" cx="36" cy="43.5" rx="3.9" ry="2.4" fill="#2A2633" />
          </g>
        </>
      );

    case 'fox':
      return (
        <>
          {/* Detailed woodland berry cluster with leaves & shine */}
          <g>
            <ellipse cx="71" cy="45.8" rx="10" ry="2" fill="#201C2B" opacity="0.1" />
            <CrunchCrumbs x={70} y={39} colors={['#EF4444', '#818CF8', '#4ADE80']} />
            {/* Leaf base */}
            <path d="M60 44 Q64 36 70 43.2 Z" fill="#22C55E" stroke="#15803D" strokeWidth="0.45" />
            <path d="M71 43.5 Q77 35.5 82 43.8 Z" fill="#16A34A" stroke="#14532D" strokeWidth="0.45" />
            <path d="M62 43 Q71 33 79 42.5" fill="none" stroke="#14532D" strokeWidth="1.3" strokeLinecap="round" />
            {/* Blueberry (bite 1) */}
            <g className="food-bite-1">
              <circle cx="64.2" cy="41.8" r="3.1" fill="#4F46E5" stroke="#312E81" strokeWidth="0.45" />
              <circle cx="63.3" cy="40.6" r="0.9" fill="#C7D2FE" opacity="0.8" />
            </g>
            {/* Big red berry (bite 2) */}
            <g className="food-bite-2">
              <circle cx="70.8" cy="39.2" r="3.6" fill="#EF4444" stroke="#991B1B" strokeWidth="0.5" />
              <circle cx="69.7" cy="37.8" r="1.05" fill="#FEE2E2" opacity="0.85" />
            </g>
            {/* Right crimson berry (bite 3) */}
            <g className="food-bite-3">
              <circle cx="76.2" cy="42" r="3.2" fill="#DC2626" stroke="#7F1D1D" strokeWidth="0.5" />
              <circle cx="75.2" cy="40.8" r="0.9" fill="#FECACA" opacity="0.82" />
            </g>
          </g>
          <YumSparkles x={64} y={29} />
          <TinyHeart x={56} y={16} />
          <g className="animal-roam-eat">
            <GroundShadow cx={30} rx={12.5} />
            <g className="animal-tail-slow">
              <path d="M18.5 38 C9 34 7 24 13 20 C17 24 19 31 18.5 38 Z" fill="#F16E32" />
              <path d="M13 20 C10.6 22 9.8 25 10.6 27.6 C13 26.5 14.5 25.4 15.2 23.8 Z" fill="#FFF7EF" />
            </g>
            <g className="animal-ear-l">
              <path d="M18 20.5 L14 6.5 L27.5 13.8 Z" fill="#F16E32" />
              <path d="M19 18.6 L16.5 10 L24.5 14.6 Z" fill="#2A212C" />
            </g>
            <g className="animal-ear-r">
              <path d="M42 20.5 L46 6.5 L32.5 13.8 Z" fill="#F16E32" />
              <path d="M41 18.6 L43.5 10 L35.5 14.6 Z" fill="#2A212C" />
            </g>
            <ellipse cx="30" cy="37" rx="9.8" ry="7" fill="#F16E32" />
            <ellipse cx="30" cy="38" rx="5.5" ry="4.7" fill="#FFF7EF" />
            <ellipse cx="30" cy="24.2" rx="13.8" ry="10.4" fill="#F16E32" />
            <path d="M16.5 25.4 Q24 23.2 30 31.4 Q36 23.2 43.5 25.4 Q40.5 34.8 30 34.8 Q19.5 34.8 16.5 25.4 Z" fill="#FFF7EF" />
            <DetailedEyes y={23} leftX={24.5} rightX={35.5} r={2.35} />
            <Cheeks y={27.4} leftX={20.5} rightX={39.5} mode="roam" />
            <ellipse cx="30" cy="29.6" rx="2.6" ry="1.9" fill="#2A212C" />
            <path d="M30 31.5 Q28.5 32.8 27 32 M30 31.5 Q31.5 32.8 33 32" fill="none" stroke="#2A212C" strokeWidth="1.2" strokeLinecap="round" />
            <ChewMouth x={30} y={32} />
            <ellipse className="animal-step-l" cx="24" cy="43.5" rx="3.5" ry="2.2" fill="#2A212C" />
            <ellipse className="animal-step-r" cx="36" cy="43.5" rx="3.5" ry="2.2" fill="#2A212C" />
          </g>
        </>
      );

    case 'koala':
      return (
        <>
          {/* Detailed eucalyptus branch with blossoms */}
          <g>
            <ellipse cx="71" cy="45.8" rx="8.5" ry="1.8" fill="#201C2B" opacity="0.1" />
            <CrunchCrumbs x={66} y={31} colors={['#74C69D', '#B7E4C7', '#FEF08A']} />
            <path d="M72 45.2 Q67 34 71 20" fill="none" stroke="#6B705C" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M69 34 Q63 31 60 28" fill="none" stroke="#6B705C" strokeWidth="1.5" strokeLinecap="round" />
            <g className="food-bite-1">
              <ellipse cx="62" cy="29.5" rx="5.5" ry="3.3" transform="rotate(-24 62 29.5)" fill="#74C69D" stroke="#2D6A4F" strokeWidth="0.5" />
              <line x1="57.5" y1="31.5" x2="66.5" y2="27.5" stroke="#D8F3DC" strokeWidth="0.65" />
            </g>
            <g className="food-bite-2">
              <ellipse cx="75.5" cy="25.5" rx="5.4" ry="3.2" transform="rotate(28 75.5 25.5)" fill="#52B788" stroke="#1B4332" strokeWidth="0.5" />
              <line x1="71.2" y1="23.2" x2="79.5" y2="27.8" stroke="#B7E4C7" strokeWidth="0.65" />
            </g>
            <g className="food-bite-3">
              <ellipse cx="72" cy="18.2" rx="4.2" ry="2.7" transform="rotate(-12 72 18.2)" fill="#95D5B2" stroke="#2D6A4F" strokeWidth="0.5" />
              {/* Tiny cream blossom bud */}
              <circle cx="67.5" cy="22.5" r="2.1" fill="#FEF9C3" stroke="#CA8A04" strokeWidth="0.35" />
              <circle cx="67.5" cy="22.5" r="0.8" fill="#FACC15" />
            </g>
          </g>
          <YumSparkles x={64} y={24} />
          <TinyHeart x={56} y={14} />
          <g className="animal-roam-eat">
            <GroundShadow cx={30} rx={12} />
            <g className="animal-ear-l">
              <circle cx="16" cy="18" r="7" fill="#9FA6B2" />
              <circle cx="16.4" cy="18.2" r="4.2" fill="#F5D7E3" />
            </g>
            <g className="animal-ear-r">
              <circle cx="44" cy="18" r="7" fill="#9FA6B2" />
              <circle cx="43.6" cy="18.2" r="4.2" fill="#F5D7E3" />
            </g>
            <ellipse cx="30" cy="37" rx="10" ry="7" fill="#A7AEBA" />
            <ellipse cx="30" cy="38" rx="5.5" ry="4.6" fill="#F3F4F6" />
            <ellipse cx="30" cy="23.8" rx="12.8" ry="11" fill="#B6BDC9" />
            <DetailedEyes y={22.2} leftX={23.6} rightX={36.4} r={2.3} />
            <Cheeks y={27.2} leftX={20.5} rightX={39.5} mode="roam" />
            <ellipse cx="30" cy="26.4" rx="3.8" ry="5" fill="#3D404B" />
            <ellipse cx="28.8" cy="24.2" rx="1.1" ry="1.7" fill="#FFFFFF" opacity="0.45" />
            <ChewMouth x={30} y={32.2} />
            <ellipse className="animal-step-l" cx="24" cy="43.5" rx="3.5" ry="2.2" fill="#9FA6B2" />
            <ellipse className="animal-step-r" cx="36" cy="43.5" rx="3.5" ry="2.2" fill="#9FA6B2" />
          </g>
        </>
      );

    case 'bear':
      return (
        <>
          <DetailedFoodBowl x={70} y={43} food="honey" />
          <YumSparkles x={64} y={24} />
          <TinyHeart x={56} y={14} />
          <g className="animal-roam-eat">
            <GroundShadow cx={30} rx={12.5} />
            <g className="animal-ear-l">
              <circle cx="19" cy="13.2" r="5" fill="#9D6B4A" />
              <circle cx="19" cy="13.2" r="2.7" fill="#E3C1A3" />
            </g>
            <g className="animal-ear-r">
              <circle cx="41" cy="13.2" r="5" fill="#9D6B4A" />
              <circle cx="41" cy="13.2" r="2.7" fill="#E3C1A3" />
            </g>
            <ellipse cx="30" cy="37" rx="10.4" ry="7.1" fill="#A97451" />
            <ellipse cx="30" cy="38" rx="5.8" ry="4.7" fill="#F0D4B9" />
            <ellipse cx="30" cy="23.8" rx="13.2" ry="11.4" fill="url(#ml-bear-face)" />
            <ellipse cx="30" cy="28" rx="6" ry="4.5" fill="#F3D8BE" />
            <DetailedEyes y={22.2} leftX={24.5} rightX={35.5} r={2.4} />
            <Cheeks y={27} leftX={20.5} rightX={39.5} mode="roam" />
            <ellipse cx="30" cy="26.6" rx="2.9" ry="2.1" fill="#3B251A" />
            <path d="M30 28.6 Q28.2 31 26.2 29.7 M30 28.6 Q31.8 31 33.8 29.7" fill="none" stroke="#3B251A" strokeWidth="1.25" strokeLinecap="round" />
            <ChewMouth x={30} y={30.4} fill="#78350F" />
            <ellipse className="animal-step-l" cx="24" cy="43.5" rx="3.9" ry="2.3" fill="#9D6B4A" />
            <ellipse className="animal-step-r" cx="36" cy="43.5" rx="3.9" ry="2.3" fill="#9D6B4A" />
          </g>
        </>
      );

    case 'frog':
    default:
      return (
        <>
          {/* Water lily pad with pink lotus bud */}
          <g>
            <ellipse cx="73" cy="44.8" rx="11.5" ry="2.8" fill="#16A34A" stroke="#14532D" strokeWidth="0.5" />
            <path d="M73 44.8 L83.5 43.2 L81 46 Z" fill="#0F172A" opacity="0.14" />
            <path d="M75.5 43 C73.5 39 75.5 36.8 77.5 38.6 C79.5 36.8 81.5 39 79.5 43 Z" fill="#F9A8D4" stroke="#DB2777" strokeWidth="0.45" />
            <path d="M77.5 43 L77.5 37.2" stroke="#FCE7F3" strokeWidth="0.6" />
          </g>
          {/* Detailed buzzing fly snack with flapping translucent wings */}
          <g className="animal-fly-buzz">
            <g className="animal-fly-wing">
              <ellipse cx="69.5" cy="21" rx="2.7" ry="1.4" transform="rotate(-26 69.5 21)" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.3" opacity="0.92" />
              <ellipse cx="73" cy="21" rx="2.7" ry="1.4" transform="rotate(26 73 21)" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.3" opacity="0.92" />
            </g>
            <ellipse cx="71.2" cy="24" rx="3.1" ry="2.1" fill="#1E293B" />
            <path d="M70 22.3 L70 25.8 M72 22.3 L72 25.8" stroke="#64748B" strokeWidth="0.5" />
            <circle cx="68.5" cy="23.4" r="1.15" fill="#EF4444" />
            <circle cx="68.2" cy="23" r="0.35" fill="#FFFFFF" />
          </g>
          <YumSparkles x={67} y={24} hop />
          <TinyHeart x={56} y={14} className="animal-heart-pop-hop" />
          <g className="animal-hop-eat">
            <GroundShadow cx={30} rx={12.5} />
            <path
              className="animal-tongue-zap"
              d="M36 28.5 L70 24"
              stroke="#FF6B8A"
              strokeWidth="2.9"
              strokeLinecap="round"
            />
            <circle cx="21" cy="15.5" r="6.2" fill="#5CC975" />
            <circle cx="39" cy="15.5" r="6.2" fill="#5CC975" />
            <ellipse cx="30" cy="37" rx="10.4" ry="6.7" fill="#5CC975" />
            <ellipse cx="30" cy="38" rx="6.4" ry="4.5" fill="#DDF7C8" />
            <ellipse className="animal-step-l" cx="22.8" cy="43.5" rx="4.4" ry="2.2" fill="#46B05F" />
            <ellipse className="animal-step-r" cx="37.2" cy="43.5" rx="4.4" ry="2.2" fill="#46B05F" />
            <ellipse cx="30" cy="25.5" rx="14.4" ry="10.4" fill="#6ED684" />
            <g className="animal-blink">
              <circle cx="21" cy="15.5" r="3.8" fill="#FFFFFF" />
              <circle cx="21" cy="15.5" r="2.3" fill="#1F2933" />
              <circle cx="20.1" cy="14.6" r="0.9" fill="#FFFFFF" />
              <circle cx="39" cy="15.5" r="3.8" fill="#FFFFFF" />
              <circle cx="39" cy="15.5" r="2.3" fill="#1F2933" />
              <circle cx="38.1" cy="14.6" r="0.9" fill="#FFFFFF" />
            </g>
            <Cheeks y={27.8} leftX={20.2} rightX={39.8} fill="#FF9EB5" mode="hop" />
            <circle cx="27.8" cy="24.4" r="1" fill="#2E7D47" />
            <circle cx="32.2" cy="24.4" r="1" fill="#2E7D47" />
            <path d="M24 28.8 Q30 33.4 36 28.8" fill="none" stroke="#246338" strokeWidth="1.5" strokeLinecap="round" />
            <ChewMouth x={30} y={30.4} hop fill="#14532D" />
          </g>
        </>
      );
  }
}

export const AnimatedAnimalBuddy: React.FC<AnimatedAnimalBuddyProps> = ({
  id,
  label,
  className = 'h-[50px] w-[92px]',
}) => {
  return (
    <svg
      viewBox="0 0 92 51"
      role="img"
      aria-label={label}
      className={`overflow-visible drop-shadow-[0_2px_6px_rgba(32,28,43,0.16)] transition-transform duration-200 group-hover:scale-105 group-active:scale-95 ${className}`}
    >
      <defs>
        <radialGradient id="ml-cat-head" cx="42%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#FFD296" />
          <stop offset="100%" stopColor="#F29E52" />
        </radialGradient>
        <linearGradient id="ml-cat-fur" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F9B872" />
          <stop offset="100%" stopColor="#E0863B" />
        </linearGradient>
        <radialGradient id="ml-dog-head" cx="42%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#F5CFA4" />
          <stop offset="100%" stopColor="#D69966" />
        </radialGradient>
        <linearGradient id="ml-dog-fur" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#E3AE7E" />
          <stop offset="100%" stopColor="#BD8252" />
        </linearGradient>
        <radialGradient id="ml-lion-mane" cx="45%" cy="38%" r="62%">
          <stop offset="0%" stopColor="#EB8A2C" />
          <stop offset="100%" stopColor="#A9480C" />
        </radialGradient>
        <radialGradient id="ml-lion-face" cx="42%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#FFE196" />
          <stop offset="100%" stopColor="#F5BC56" />
        </radialGradient>
        <radialGradient id="ml-tiger-face" cx="42%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#FFC278" />
          <stop offset="100%" stopColor="#F58529" />
        </radialGradient>
        <radialGradient id="ml-bear-face" cx="42%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#CC956E" />
          <stop offset="100%" stopColor="#996441" />
        </radialGradient>
        <linearGradient id="ml-fish-body" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFA947" />
          <stop offset="100%" stopColor="#F06A12" />
        </linearGradient>
        <linearGradient id="ml-snack-fish" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="55%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
        <linearGradient id="ml-bowl-teal" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#2DD4BF" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>
        <linearGradient id="ml-bowl-purple" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#5B21B6" />
        </linearGradient>
        <linearGradient id="ml-honey-pot" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#9A3412" />
        </linearGradient>
        <linearGradient id="ml-honey-drip" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id="ml-ice-plate" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#7DD3FC" />
        </linearGradient>
        <linearGradient id="ml-carrot" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FB923C" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id="ml-bamboo" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#40916C" />
          <stop offset="50%" stopColor="#74C69D" />
          <stop offset="100%" stopColor="#2D6A4F" />
        </linearGradient>
      </defs>
      {renderDetailedAnimalScene(id)}
    </svg>
  );
};

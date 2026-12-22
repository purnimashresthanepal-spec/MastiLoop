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

function Cheeks({ y = 28.5, leftX = 20.5, rightX = 39.5, fill = '#FF99AF' }: { y?: number; leftX?: number; rightX?: number; fill?: string }) {
  return (
    <g opacity="0.62">
      <ellipse cx={leftX} cy={y} rx="3.2" ry="1.8" fill={fill} />
      <ellipse cx={rightX} cy={y} rx="3.2" ry="1.8" fill={fill} />
    </g>
  );
}

function TinyHeart({ x = 56, y = 21, className = 'animal-heart-pop' }: { x?: number; y?: number; className?: string }) {
  return (
    <path
      className={className}
      d={`M${x} ${y + 3.2} C${x - 4.4} ${y} ${x - 4.2} ${y - 4.2} ${x} ${y - 1.4} C${x + 4.2} ${y - 4.2} ${x + 4.4} ${y} ${x} ${y + 3.2} Z`}
      fill="#FF5C8A"
    />
  );
}

function RoarWaves({ x = 48, y = 26 }: { x?: number; y?: number }) {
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

function FoodBowl({
  x = 64,
  y = 43,
  bowlColor = '#6C4CF1',
  rimColor = '#9379FF',
  food = 'kibble',
}: {
  x?: number;
  y?: number;
  bowlColor?: string;
  rimColor?: string;
  food?: 'kibble' | 'fish' | 'honey';
}) {
  return (
    <g>
      <ellipse cx={x} cy={y + 2.5} rx="9.5" ry="2.2" fill="#201C2B" opacity="0.1" />
      <g className="animal-snack-nibble">
        {food === 'kibble' && (
          <g>
            <circle cx={x - 3.5} cy={y - 3.2} r="2.2" fill="#8B5A2B" />
            <circle cx={x + 0.5} cy={y - 4.2} r="2.4" fill="#A06B3A" />
            <circle cx={x + 4} cy={y - 3} r="2.1" fill="#7A4B23" />
            <circle cx={x - 1.5} cy={y - 2.2} r="1.8" fill="#B57B45" />
          </g>
        )}
        {food === 'fish' && (
          <g>
            <ellipse cx={x - 0.5} cy={y - 3.5} rx="5.5" ry="2.8" fill="#38BDF8" />
            <path d={`M${x + 4} ${y - 3.5} L${x + 8} ${y - 6} L${x + 8} ${y - 1} Z`} fill="#0284C7" />
            <circle cx={x - 3.2} cy={y - 4} r="0.8" fill="#FFFFFF" />
          </g>
        )}
        {food === 'honey' && (
          <g>
            <ellipse cx={x} cy={y - 5.2} rx="6.2" ry="2.4" fill="#FFB703" />
            <path
              d={`M${x - 4.5} ${y - 4.2} Q${x - 3.5} ${y - 0.5} ${x - 2} ${y - 3.5} Q${x} ${y + 0.6} ${x + 2} ${y - 3.2} Q${x + 4} ${y - 0.8} ${x + 5} ${y - 4.4}`}
              fill="#FB8500"
            />
          </g>
        )}
      </g>
      <path d={`M${x - 9.2} ${y - 2.2} L${x + 9.2} ${y - 2.2} L${x + 7.2} ${y + 2.8} L${x - 7.2} ${y + 2.8} Z`} fill={bowlColor} />
      <ellipse cx={x} cy={y - 2.2} rx="9.2" ry="2.1" fill={rimColor} />
      <rect x={x - 4.5} y={y - 0.2} width="9" height="1.2" rx="0.6" fill="#FFFFFF" opacity="0.45" />
    </g>
  );
}

function GroundShadow({ cx = 30, rx = 14 }: { cx?: number; rx?: number }) {
  return <ellipse cx={cx} cy="45.2" rx={rx} ry="2.2" fill="#201C2B" opacity="0.1" />;
}

function renderDetailedAnimalScene(id: string) {
  switch (id) {
    case 'cat':
      return (
        <>
          <FoodBowl x={65} y={42.5} bowlColor="#22C7B8" rimColor="#63E5D8" food="fish" />
          <TinyHeart x={54} y={18} />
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
            <ellipse className="animal-step-l" cx="24" cy="43.2" rx="3.7" ry="2.2" fill="#FFF3E0" stroke="#E0B88C" strokeWidth="0.6" />
            <ellipse className="animal-step-r" cx="36" cy="43.2" rx="3.7" ry="2.2" fill="#FFF3E0" stroke="#E0B88C" strokeWidth="0.6" />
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
            {/* Cheek fur tufts */}
            <path d="M17.2 24.5 L14.5 25.5 L17.6 27.6 M42.8 24.5 L45.5 25.5 L42.4 27.6" fill="#F9B872" />
            {/* Tabby stripes */}
            <path d="M26.8 13.6 L27.4 17.5 M30 12.8 L30 17.2 M33.2 13.6 L32.6 17.5" stroke="#B8621E" strokeWidth="1.7" strokeLinecap="round" />
            <DetailedEyes y={23.2} leftX={24.2} rightX={35.8} r={2.6} irisColor="#231D2B" />
            <Cheeks y={27.5} leftX={20.2} rightX={39.8} />
            <path d="M28.2 26.4 L31.8 26.4 L30 28.4 Z" fill="#FF7B9C" />
            <path d="M30 28.4 Q28 30.8 25.6 29.2 M30 28.4 Q32 30.8 34.4 29.2" fill="none" stroke="#5E3A24" strokeWidth="1.3" strokeLinecap="round" />
            <path d="M18.6 26.2 L12.8 25.2 M18.6 28.2 L13.2 29.4 M41.4 26.2 L47.2 25.2 M41.4 28.2 L46.8 29.4" stroke="#8C5A34" strokeWidth="1" strokeLinecap="round" />
          </g>
        </>
      );

    case 'dog':
      return (
        <>
          <FoodBowl x={65} y={42.5} bowlColor="#6C4CF1" rimColor="#967DFF" food="kibble" />
          <TinyHeart x={55} y={17} />
          <g className="animal-roam-eat">
            <GroundShadow cx={30} rx={12.8} />
            {/* Rapid wagging tail */}
            <path
              className="animal-tail"
              d="M18 36 C11 30 9 23 13 20"
              fill="none"
              stroke="#B57A4A"
              strokeWidth="4.4"
              strokeLinecap="round"
            />
            {/* Body */}
            <ellipse cx="30" cy="37.2" rx="10.8" ry="7.4" fill="url(#ml-dog-fur)" />
            <ellipse cx="30" cy="38.2" rx="6" ry="4.8" fill="#FFF3E4" />
            {/* Bandana/collar */}
            <path d="M22.5 31.8 Q30 35.6 37.5 31.8 L30 38.2 Z" fill="#6C4CF1" />
            <circle cx="30" cy="34.2" r="2.2" fill="#FFD166" />
            {/* Stepping paws */}
            <ellipse className="animal-step-l" cx="24" cy="43.2" rx="3.8" ry="2.2" fill="#FFF3E4" stroke="#CFA178" strokeWidth="0.6" />
            <ellipse className="animal-step-r" cx="36" cy="43.2" rx="3.8" ry="2.2" fill="#FFF3E4" stroke="#CFA178" strokeWidth="0.6" />
            {/* Floppy ears */}
            <g className="animal-ear-l">
              <ellipse cx="16.5" cy="24" rx="5.3" ry="9.4" transform="rotate(14 16.5 24)" fill="#7E4E32" />
              <ellipse cx="17" cy="24.5" rx="3" ry="6.2" transform="rotate(14 17 24.5)" fill="#966142" opacity="0.55" />
            </g>
            <g className="animal-ear-r">
              <ellipse cx="43.5" cy="24" rx="5.3" ry="9.4" transform="rotate(-14 43.5 24)" fill="#7E4E32" />
              <ellipse cx="43" cy="24.5" rx="3" ry="6.2" transform="rotate(-14 43 24.5)" fill="#966142" opacity="0.55" />
            </g>
            {/* Head */}
            <ellipse cx="30" cy="23" rx="13" ry="11.2" fill="url(#ml-dog-head)" stroke="#C68B59" strokeWidth="0.8" />
            {/* Cute eyebrow spots */}
            <ellipse cx="24.8" cy="17.2" rx="2.6" ry="1.3" fill="#FFF3E4" opacity="0.85" />
            <ellipse cx="35.2" cy="17.2" rx="2.6" ry="1.3" fill="#FFF3E4" opacity="0.85" />
            {/* Snout */}
            <ellipse cx="30" cy="27.2" rx="6.8" ry="5" fill="#FFF6EC" />
            <DetailedEyes y={21.2} leftX={24.5} rightX={35.5} r={2.6} />
            <Cheeks y={26} leftX={20.5} rightX={39.5} />
            <ellipse className="animal-tongue" cx="30" cy="31" rx="2.5" ry="3.3" fill="#FF6B8A" />
            <ellipse cx="30" cy="25.6" rx="3.3" ry="2.3" fill="#2E2018" />
            <ellipse cx="29" cy="24.8" rx="1" ry="0.55" fill="#FFFFFF" opacity="0.65" />
            <path d="M30 27.6 Q27.5 30 25.2 28.5 M30 27.6 Q32.5 30 34.8 28.5" fill="none" stroke="#4D3324" strokeWidth="1.25" strokeLinecap="round" />
          </g>
        </>
      );

    case 'penguin':
      return (
        <>
          {/* Sparkling fish snack on little ice plate */}
          <g>
            <ellipse cx="66" cy="44" rx="10" ry="2.8" fill="#BAE6FD" stroke="#7DD3FC" strokeWidth="0.8" />
            <g className="animal-snack-nibble-hop">
              <ellipse cx="65" cy="41.4" rx="5.6" ry="2.6" fill="#38BDF8" />
              <path d="M69.5 41.4 L74.2 38.6 L74.2 44.2 Z" fill="#0284C7" />
              <circle cx="62.2" cy="40.8" r="0.8" fill="#FFFFFF" />
            </g>
          </g>
          <TinyHeart x={54} y={16} className="animal-heart-pop-hop" />
          <g className="animal-hop-eat">
            <GroundShadow cx={30} rx={12} />
            <ellipse className="animal-step-l" cx="24.5" cy="43.2" rx="4.8" ry="2.4" fill="#FFA41B" />
            <ellipse className="animal-step-r" cx="35.5" cy="43.2" rx="4.8" ry="2.4" fill="#FFA41B" />
            <g className="animal-wing-l">
              <ellipse cx="16.5" cy="30" rx="4.3" ry="9.4" transform="rotate(24 16.5 30)" fill="#243044" />
            </g>
            <g className="animal-wing-r">
              <ellipse cx="43.5" cy="30" rx="4.3" ry="9.4" transform="rotate(-24 43.5 30)" fill="#243044" />
            </g>
            <ellipse cx="30" cy="27.2" rx="13.8" ry="15.8" fill="#2B3445" />
            {/* Glossy head shine */}
            <ellipse cx="25" cy="16" rx="4.5" ry="2" transform="rotate(-22 25 16)" fill="#FFFFFF" opacity="0.16" />
            <path
              d="M20 24 C20 16.2 25.2 15.2 30 19.2 C34.8 15.2 40 16.2 40 24 C41.6 30.8 39.6 40.8 30 40.8 C20.4 40.8 18.4 30.8 20 24 Z"
              fill="#F8FAFC"
            />
            <DetailedEyes y={21.8} leftX={24.8} rightX={35.2} r={2.4} />
            <Cheeks y={26} leftX={21.2} rightX={38.8} fill="#FF97B7" />
            <path d="M26.2 24.8 Q30 23 33.8 24.8 Q30 30 26.2 24.8 Z" fill="#FFB703" stroke="#E08E00" strokeWidth="0.6" />
            <path d="M19 31.8 Q30 35.2 41 31.8" fill="none" stroke="#22C7B8" strokeWidth="3.5" strokeLinecap="round" />
            <rect x="33.2" y="32" width="4" height="7" rx="1.6" fill="#22C7B8" />
          </g>
        </>
      );

    case 'rabbit':
      return (
        <>
          {/* Bright orange carrot with green leaves */}
          <g className="animal-snack-nibble-hop">
            <path d="M62 43.2 L74 37.5 Q75.5 41.2 72.5 43.2 Z" fill="#FF7A21" stroke="#D95D0C" strokeWidth="0.7" />
            <path d="M66.2 41.4 L67 42.6 M69.5 39.8 L70.2 41.4" stroke="#B84B06" strokeWidth="0.8" strokeLinecap="round" />
            <path d="M73.5 38.2 C75.5 33.5 78.2 33.8 75.5 37.8 M74 39.2 C77.8 36 80 37.8 75.8 39.8" fill="none" stroke="#22C55E" strokeWidth="1.9" strokeLinecap="round" />
          </g>
          <TinyHeart x={54} y={16} className="animal-heart-pop-hop" />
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
            <Cheeks y={29.2} leftX={20.2} rightX={39.8} fill="#FFA6C1" />
            <ellipse cx="30" cy="28" rx="2.1" ry="1.5" fill="#FF7EA5" />
            <path d="M30 29.5 L30 30.8 M30 30.8 Q28.2 32.2 26.5 31 M30 30.8 Q31.8 32.2 33.5 31" fill="none" stroke="#6E5966" strokeWidth="1.2" strokeLinecap="round" />
            <ellipse className="animal-step-l" cx="24" cy="43.2" rx="4.1" ry="2.2" fill="#FFF8FA" stroke="#E2D5E2" strokeWidth="0.9" />
            <ellipse className="animal-step-r" cx="36" cy="43.2" rx="4.1" ry="2.2" fill="#FFF8FA" stroke="#E2D5E2" strokeWidth="0.9" />
          </g>
        </>
      );

    case 'fish':
      return (
        <>
          {/* Falling fish food flakes */}
          <g className="animal-flake-drop">
            <ellipse cx="64" cy="18" rx="2.6" ry="1.3" transform="rotate(-18 64 18)" fill="#FBBF24" />
            <ellipse cx="69" cy="22" rx="2.2" ry="1.1" transform="rotate(24 69 22)" fill="#F59E0B" />
            <circle cx="61" cy="24" r="1.4" fill="#FDE68A" />
          </g>
          {/* Floating water bubbles */}
          <circle cx="72" cy="13" r="2.2" fill="#7DE2FC" opacity="0.8" />
          <circle cx="66" cy="9.5" r="1.4" fill="#B5EEFF" opacity="0.9" />
          <TinyHeart x={54} y={14} />
          <g className="animal-swim-eat">
            {/* Tail fin */}
            <path
              className="animal-fin"
              d="M17.5 26 L6 16.5 C4.2 22 4.2 30 6 35.5 Z"
              fill="#FF771D"
              stroke="#D95700"
              strokeWidth="0.7"
            />
            {/* Dorsal & bottom fins */}
            <path d="M23 16.2 C27.5 8 36.5 9.2 39.5 17.5 Z" fill="#FF9234" stroke="#D95700" strokeWidth="0.6" />
            <path d="M24 35.5 C27 41.8 34.5 41 36.5 34.8 Z" fill="#FF9234" stroke="#D95700" strokeWidth="0.6" />
            {/* Body */}
            <ellipse cx="30" cy="26" rx="15.8" ry="11.2" fill="url(#ml-fish-body)" stroke="#D95700" strokeWidth="0.7" />
            {/* Clownfish white bands */}
            <path d="M28 15 Q30 26 28 37 Q24.8 37.2 22.8 36.4 Q24.8 26 22.8 15.6 Z" fill="#FFFFFF" stroke="#2B211E" strokeWidth="0.45" opacity="0.96" />
            <path d="M38.5 16.5 Q40.2 26 38.5 35.5 Q36.2 36.2 34.5 36.6 Q36 26 34.5 15.4 Z" fill="#FFFFFF" stroke="#2B211E" strokeWidth="0.45" opacity="0.96" />
            <ellipse className="animal-wing-r" cx="27" cy="28.5" rx="3.8" ry="2.4" transform="rotate(16 27 28.5)" fill="#FFB347" stroke="#D95700" strokeWidth="0.8" />
            {/* Gloss */}
            <ellipse cx="34" cy="19.5" rx="6" ry="2" transform="rotate(10 34 19.5)" fill="#FFFFFF" opacity="0.28" />
            {/* Eye facing right toward flakes */}
            <g className="animal-blink">
              <circle cx="40" cy="23.5" r="3.2" fill="#231D2B" />
              <circle cx="41" cy="22.4" r="1.1" fill="#FFFFFF" />
            </g>
            <ellipse cx="40.5" cy="28.4" rx="2.4" ry="1.3" fill="#FFD1DC" opacity="0.7" />
            <path d="M44.2 27.6 Q42.5 30 41 28.5" fill="none" stroke="#8E3B10" strokeWidth="1.25" strokeLinecap="round" />
          </g>
        </>
      );

    case 'lion':
      return (
        <>
          {/* Dramatic animated roaring sound waves */}
          <RoarWaves x={52} y={24} />
          <g className="animal-prowl-roar">
            <GroundShadow cx={30} rx={15} />
            {/* Sweeping tufted tail */}
            <path
              className="animal-tail"
              d="M16 36 C7.5 32 6 23 11 19"
              fill="none"
              stroke="#E6A13C"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle cx="10.8" cy="18.8" r="2.8" fill="#B85312" />
            {/* Paws */}
            <ellipse className="animal-step-l" cx="23.5" cy="43" rx="4.4" ry="2.6" fill="#FCD072" stroke="#D4952E" strokeWidth="0.6" />
            <ellipse className="animal-step-r" cx="36.5" cy="43" rx="4.4" ry="2.6" fill="#FCD072" stroke="#D4952E" strokeWidth="0.6" />
            {/* Lush multi-layer puffing mane */}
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
            {/* Ears */}
            <g className="animal-ear-l">
              <circle cx="20.2" cy="14" r="4.4" fill="#F9C05E" />
              <circle cx="20.2" cy="14" r="2.3" fill="#FFD6E0" />
            </g>
            <g className="animal-ear-r">
              <circle cx="39.8" cy="14" r="4.4" fill="#F9C05E" />
              <circle cx="39.8" cy="14" r="2.3" fill="#FFD6E0" />
            </g>
            {/* Face */}
            <ellipse cx="30" cy="24.2" rx="12" ry="10.6" fill="url(#ml-lion-face)" />
            <ellipse cx="30" cy="28.2" rx="6.2" ry="4.6" fill="#FFF4D8" />
            {/* Fierce-cute eyebrows */}
            <path d="M21.8 18.8 L26.2 20.1 M38.2 18.8 L33.8 20.1" stroke="#7C3F14" strokeWidth="1.4" strokeLinecap="round" />
            <DetailedEyes y={22.2} leftX={24.5} rightX={35.5} r={2.35} />
            <Cheeks y={26.8} leftX={20.8} rightX={39.2} fill="#FF9E9E" />
            {/* Nose */}
            <path d="M27.6 25.8 Q30 24.8 32.4 25.8 Q30 28.4 27.6 25.8 Z" fill="#5C3218" />
            {/* Calm closed smile */}
            <path className="animal-quiet-mouth" d="M30 28.2 Q28 30.6 25.8 29.2 M30 28.2 Q32 30.6 34.2 29.2" fill="none" stroke="#5C3218" strokeWidth="1.25" strokeLinecap="round" />
            {/* WIDE ROARING MOUTH with teeth & tongue */}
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
            <ellipse className="animal-step-l" cx="24" cy="43" rx="3.6" ry="2.2" fill="#FFF4E6" />
            <ellipse className="animal-step-r" cx="36" cy="43" rx="3.6" ry="2.2" fill="#FFF4E6" />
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
          {/* Fresh bamboo stalk */}
          <g className="animal-snack-nibble">
            <rect x="64" y="18" width="4.2" height="26.5" rx="2" fill="#52B788" stroke="#2D6A4F" strokeWidth="0.6" />
            <path d="M64 26 L68.2 26 M64 34 L68.2 34" stroke="#2D6A4F" strokeWidth="0.9" />
            <path d="M68 23 Q75 18 76 23 Q72 26 68 24 Z" fill="#40916C" />
            <path d="M64 29 Q57 25 56 30 Q60 32.5 64 30.5 Z" fill="#74C69D" />
          </g>
          <TinyHeart x={54} y={16} />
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
            <Cheeks y={28.2} leftX={20.2} rightX={39.8} />
            <ellipse cx="30" cy="27.4" rx="2.7" ry="1.9" fill="#2A2633" />
            <path d="M30 29.3 Q28.2 31.4 26.2 30 M30 29.3 Q31.8 31.4 33.8 30" fill="none" stroke="#2A2633" strokeWidth="1.25" strokeLinecap="round" />
            <ellipse className="animal-step-l" cx="24" cy="43" rx="3.9" ry="2.4" fill="#2A2633" />
            <ellipse className="animal-step-r" cx="36" cy="43" rx="3.9" ry="2.4" fill="#2A2633" />
          </g>
        </>
      );

    case 'fox':
      return (
        <>
          {/* Sweet red berries */}
          <g className="animal-snack-nibble">
            <path d="M61 42 Q66 36 72 42" fill="none" stroke="#2D6A4F" strokeWidth="1.5" />
            <circle cx="63" cy="41.5" r="2.8" fill="#EF4444" />
            <circle cx="67" cy="39.5" r="3" fill="#DC2626" />
            <circle cx="71" cy="41.8" r="2.6" fill="#EF4444" />
            <circle cx="66.2" cy="38.5" r="0.8" fill="#FFFFFF" opacity="0.7" />
          </g>
          <TinyHeart x={54} y={17} />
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
            <Cheeks y={27.4} leftX={20.5} rightX={39.5} />
            <ellipse cx="30" cy="29.6" rx="2.6" ry="1.9" fill="#2A212C" />
            <path d="M30 31.5 Q28.5 32.8 27 32 M30 31.5 Q31.5 32.8 33 32" fill="none" stroke="#2A212C" strokeWidth="1.2" strokeLinecap="round" />
            <ellipse className="animal-step-l" cx="24" cy="43" rx="3.5" ry="2.2" fill="#2A212C" />
            <ellipse className="animal-step-r" cx="36" cy="43" rx="3.5" ry="2.2" fill="#2A212C" />
          </g>
        </>
      );

    case 'koala':
      return (
        <>
          {/* Eucalyptus snack branch */}
          <g className="animal-snack-nibble">
            <path d="M68 44 Q64 33 67 22" fill="none" stroke="#6B705C" strokeWidth="2.2" strokeLinecap="round" />
            <ellipse cx="62" cy="30" rx="5.2" ry="3.2" transform="rotate(-24 62 30)" fill="#74C69D" />
            <ellipse cx="72" cy="26" rx="5" ry="3" transform="rotate(28 72 26)" fill="#52B788" />
          </g>
          <TinyHeart x={54} y={16} />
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
            <Cheeks y={27.2} leftX={20.5} rightX={39.5} />
            <ellipse cx="30" cy="26.4" rx="3.8" ry="5" fill="#3D404B" />
            <ellipse cx="28.8" cy="24.2" rx="1.1" ry="1.7" fill="#FFFFFF" opacity="0.45" />
            <ellipse className="animal-step-l" cx="24" cy="43" rx="3.5" ry="2.2" fill="#9FA6B2" />
            <ellipse className="animal-step-r" cx="36" cy="43" rx="3.5" ry="2.2" fill="#9FA6B2" />
          </g>
        </>
      );

    case 'bear':
      return (
        <>
          <FoodBowl x={65} y={42.5} bowlColor="#B45309" rimColor="#F59E0B" food="honey" />
          <TinyHeart x={54} y={17} />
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
            <Cheeks y={27} leftX={20.5} rightX={39.5} />
            <ellipse cx="30" cy="26.6" rx="2.9" ry="2.1" fill="#3B251A" />
            <path d="M30 28.6 Q28.2 31 26.2 29.7 M30 28.6 Q31.8 31 33.8 29.7" fill="none" stroke="#3B251A" strokeWidth="1.25" strokeLinecap="round" />
            <ellipse className="animal-step-l" cx="24" cy="43" rx="3.9" ry="2.3" fill="#9D6B4A" />
            <ellipse className="animal-step-r" cx="36" cy="43" rx="3.9" ry="2.3" fill="#9D6B4A" />
          </g>
        </>
      );

    case 'frog':
    default:
      return (
        <>
          {/* Buzzing fly snack */}
          <g className="animal-fly-buzz">
            <ellipse cx="67" cy="24" rx="2.6" ry="1.8" fill="#334155" />
            <ellipse cx="65.8" cy="21.6" rx="2.3" ry="1.3" transform="rotate(-24 65.8 21.6)" fill="#E2E8F0" opacity="0.9" />
            <ellipse cx="68.5" cy="21.6" rx="2.3" ry="1.3" transform="rotate(24 68.5 21.6)" fill="#E2E8F0" opacity="0.9" />
          </g>
          <TinyHeart x={54} y={15} className="animal-heart-pop-hop" />
          <g className="animal-hop-eat">
            <GroundShadow cx={30} rx={12.5} />
            {/* Quick tongue zap! */}
            <path
              className="animal-tongue-zap"
              d="M36 28.5 L66 24.5"
              stroke="#FF6B8A"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <circle cx="21" cy="15.5" r="6.2" fill="#5CC975" />
            <circle cx="39" cy="15.5" r="6.2" fill="#5CC975" />
            <ellipse cx="30" cy="37" rx="10.4" ry="6.7" fill="#5CC975" />
            <ellipse cx="30" cy="38" rx="6.4" ry="4.5" fill="#DDF7C8" />
            <ellipse className="animal-step-l" cx="22.8" cy="43" rx="4.4" ry="2.2" fill="#46B05F" />
            <ellipse className="animal-step-r" cx="37.2" cy="43" rx="4.4" ry="2.2" fill="#46B05F" />
            <ellipse cx="30" cy="25.5" rx="14.4" ry="10.4" fill="#6ED684" />
            <g className="animal-blink">
              <circle cx="21" cy="15.5" r="3.8" fill="#FFFFFF" />
              <circle cx="21" cy="15.5" r="2.3" fill="#1F2933" />
              <circle cx="20.1" cy="14.6" r="0.9" fill="#FFFFFF" />
              <circle cx="39" cy="15.5" r="3.8" fill="#FFFFFF" />
              <circle cx="39" cy="15.5" r="2.3" fill="#1F2933" />
              <circle cx="38.1" cy="14.6" r="0.9" fill="#FFFFFF" />
            </g>
            <Cheeks y={27.8} leftX={20.2} rightX={39.8} fill="#FF9EB5" />
            <circle cx="27.8" cy="24.4" r="1" fill="#2E7D47" />
            <circle cx="32.2" cy="24.4" r="1" fill="#2E7D47" />
            <path d="M24 28.8 Q30 33.4 36 28.8" fill="none" stroke="#246338" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        </>
      );
  }
}

export const AnimatedAnimalBuddy: React.FC<AnimatedAnimalBuddyProps> = ({
  id,
  label,
  className = 'h-[48px] w-[82px]',
}) => {
  return (
    <svg
      viewBox="0 0 84 49"
      role="img"
      aria-label={label}
      className={`overflow-visible drop-shadow-[0_2px_5px_rgba(32,28,43,0.14)] transition-transform duration-200 group-hover:scale-105 group-active:scale-95 ${className}`}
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
      </defs>
      {renderDetailedAnimalScene(id)}
    </svg>
  );
};

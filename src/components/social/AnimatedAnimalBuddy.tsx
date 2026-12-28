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
  className = 'animal-blink',
}: {
  y?: number;
  leftX?: number;
  rightX?: number;
  r?: number;
  irisColor?: string;
  className?: string;
}) {
  return (
    <g className={className}>
      <circle cx={leftX} cy={y} r={r} fill={irisColor} />
      <circle cx={leftX - r * 0.34} cy={y - r * 0.34} r={r * 0.4} fill="#FFFFFF" />
      <circle cx={leftX + r * 0.28} cy={y + r * 0.32} r={r * 0.18} fill="#FFFFFF" opacity="0.85" />
      <circle cx={rightX} cy={y} r={r} fill={irisColor} />
      <circle cx={rightX - r * 0.34} cy={y - r * 0.34} r={r * 0.4} fill="#FFFFFF" />
      <circle cx={rightX + r * 0.28} cy={y + r * 0.32} r={r * 0.18} fill="#FFFFFF" opacity="0.85" />
    </g>
  );
}

function SleepyEyes({
  y = 24,
  leftX = 24.5,
  rightX = 35.5,
  color = '#3F2718',
  className = 'cat-sleep-eyes',
}: {
  y?: number;
  leftX?: number;
  rightX?: number;
  color?: string;
  className?: string;
}) {
  return (
    <g className={className} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round">
      <path d={`M${leftX - 3} ${y} Q${leftX} ${y + 2.8} ${leftX + 3} ${y}`} />
      <path d={`M${rightX - 3} ${y} Q${rightX} ${y + 2.8} ${rightX + 3} ${y}`} />
    </g>
  );
}

function Cheeks({
  y = 28.5,
  leftX = 20.5,
  rightX = 39.5,
  fill = '#FF99AF',
  opacity = 0.6,
}: {
  y?: number;
  leftX?: number;
  rightX?: number;
  fill?: string;
  opacity?: number;
}) {
  return (
    <g opacity={opacity}>
      <ellipse cx={leftX} cy={y} rx="3.1" ry="1.7" fill={fill} />
      <ellipse cx={rightX} cy={y} rx="3.1" ry="1.7" fill={fill} />
    </g>
  );
}

function GroundShadow({ cx = 46, cy = 46.2, rx = 14, className }: { cx?: number; cy?: number; rx?: number; className?: string }) {
  return <ellipse className={className} cx={cx} cy={cy} rx={rx} ry="2.2" fill="#201C2B" opacity="0.13" />;
}

function SleepZzz({ x = 58, y = 16, classPrefix = 'cat-zzz' }: { x?: number; y?: number; classPrefix?: string }) {
  return (
    <g fill="#7C5CFF" fontWeight="800" fontFamily="system-ui, sans-serif">
      <text className={`${classPrefix}-1`} x={x} y={y} fontSize="7.2" opacity="0">
        z
      </text>
      <text className={`${classPrefix}-2`} x={x + 6.5} y={y - 5} fontSize="8.8" opacity="0">
        Z
      </text>
    </g>
  );
}

function MusicNotes({ x = 66, y = 18 }: { x?: number; y?: number }) {
  return (
    <g fill="#22C7B8">
      <g className="penguin-note-1">
        <path d={`M${x} ${y} L${x} ${y - 7.5} L${x + 4.5} ${y - 8.8} L${x + 4.5} ${y - 6.8} L${x + 1.2} ${y - 5.8} L${x + 1.2} ${y}`} />
        <ellipse cx={x - 0.5} cy={y + 0.5} rx="2" ry="1.4" transform={`rotate(-18 ${x - 0.5} ${y + 0.5})`} />
      </g>
      <g className="penguin-note-2" fill="#FF6B8A">
        <path d={`M${x - 42} ${y + 3} L${x - 42} ${y - 4.5} L${x - 35.5} ${y - 6.2} L${x - 35.5} ${y + 1.2} L${x - 36.8} ${y + 1.2} L${x - 36.8} ${y - 4.2} L${x - 40.7} ${y - 3.2} L${x - 40.7} ${y + 3}`} />
        <ellipse cx={x - 42.5} cy={y + 3.4} rx="1.9" ry="1.3" transform={`rotate(-18 ${x - 42.5} ${y + 3.4})`} />
        <ellipse cx={x - 37.3} cy={y + 1.8} rx="1.9" ry="1.3" transform={`rotate(-18 ${x - 37.3} ${y + 1.8})`} />
      </g>
    </g>
  );
}

function RoarWaves({ x = 58, y = 24, classPrefix = 'lion-wave' }: { x?: number; y?: number; classPrefix?: string }) {
  return (
    <g fill="none" strokeLinecap="round">
      <path
        className={`${classPrefix}-1`}
        d={`M${x} ${y - 5.5} Q${x + 5.5} ${y} ${x} ${y + 5.5}`}
        stroke="#FF9F1C"
        strokeWidth="2.4"
      />
      <path
        className={`${classPrefix}-2`}
        d={`M${x + 6} ${y - 9.5} Q${x + 14} ${y} ${x + 6} ${y + 9.5}`}
        stroke="#FF6B35"
        strokeWidth="2.1"
      />
      <path
        className={`${classPrefix}-3`}
        d={`M${x + 12} ${y - 13} Q${x + 22} ${y} ${x + 12} ${y + 13}`}
        stroke="#FFC857"
        strokeWidth="1.7"
      />
    </g>
  );
}

function ScratchMotionLines({ x = 58, y = 18 }: { x?: number; y?: number }) {
  return (
    <g className="dog-scratch-lines" fill="none" stroke="#B57A4A" strokeWidth="1.3" strokeLinecap="round">
      <path d={`M${x} ${y - 3} Q${x + 3.5} ${y} ${x + 1} ${y + 4}`} />
      <path d={`M${x + 4} ${y - 1.5} Q${x + 7.2} ${y + 1.5} ${x + 4.8} ${y + 5.5}`} />
    </g>
  );
}

function renderNaturalAnimalScene(id: string) {
  switch (id) {
    case 'cat':
      return (
        <>
          {/* Cozy soft sleeping cushion / mat */}
          <ellipse cx="52" cy="45.8" rx="19" ry="3.6" fill="#E8DEF8" opacity="0.92" />
          <ellipse cx="52" cy="45" rx="16" ry="2.6" fill="#F5F0FF" opacity="0.95" />
          <ellipse cx="52" cy="45" rx="13" ry="1.8" fill="#DDD2F5" opacity="0.45" />

          {/* Floating Zzz while sleeping */}
          <SleepZzz x={62} y={22} classPrefix="cat-zzz" />

          {/* Whole cat walks naturally from left -> settles & curls on cushion -> sleeps -> wakes & strolls right */}
          <g className="cat-life-cycle">
            <GroundShadow cx={44} cy={46} rx={13.5} />

            {/* Tail (upright sway while walking, curled snugly around body while sleeping) */}
            <g className="cat-tail-group">
              <path
                d="M32 37 C23 35 21 26 26.5 22.5"
                fill="none"
                stroke="#E68A3E"
                strokeWidth="4.2"
                strokeLinecap="round"
              />
              <path
                d="M24.2 31.2 L27.2 29.8 M23.4 27.6 L26.4 26.6"
                stroke="#B45E1C"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </g>

            {/* Body (breathes slowly while curled up asleep) */}
            <g className="cat-body-group">
              {/* Soft back & belly */}
              <ellipse cx="44" cy="36.8" rx="12" ry="7.6" fill="url(#ml-cat-fur)" />
              <ellipse cx="44.8" cy="38.2" rx="6.6" ry="4.4" fill="#FFF3E0" />
              {/* Tabby back stripes */}
              <path
                d="M38.5 31.2 Q40 34 39.2 36.2 M43.5 30.2 Q44.8 33 44 35.4 M48.2 31 Q49.2 33.4 48.6 35.2"
                fill="none"
                stroke="#B8621E"
                strokeWidth="1.6"
                strokeLinecap="round"
                opacity="0.7"
              />
              {/* Little collar bell */}
              <path d="M38.2 31.4 Q44 34.4 50.8 31.4" fill="none" stroke="#6C4CF1" strokeWidth="2.1" strokeLinecap="round" />
              <circle cx="44.8" cy="33.8" r="1.9" fill="#FFD166" stroke="#B7791F" strokeWidth="0.55" />
            </g>

            {/* Walking/tucking paws (4-step natural cat gait -> tucked neatly underneath while napping) */}
            <ellipse className="cat-paw-bl" cx="35.5" cy="43.5" rx="3.1" ry="2.1" fill="#FFF3E0" stroke="#D9A472" strokeWidth="0.55" />
            <ellipse className="cat-paw-br" cx="40.5" cy="44" rx="3.1" ry="2.1" fill="#F4C79B" stroke="#C98A55" strokeWidth="0.55" />
            <ellipse className="cat-paw-fl" cx="48.5" cy="44" rx="3.1" ry="2.1" fill="#FFF3E0" stroke="#D9A472" strokeWidth="0.55" />
            <ellipse className="cat-paw-fr" cx="53.5" cy="43.5" rx="3.1" ry="2.1" fill="#F4C79B" stroke="#C98A55" strokeWidth="0.55" />

            {/* Head (lowers onto cushion gently while sleeping) */}
            <g className="cat-head-group">
              <g className="cat-ear-l">
                <path d="M36.2 21.5 L34.2 8.2 L45.2 15.2 Z" fill="#F4A259" stroke="#C9732B" strokeWidth="0.9" strokeLinejoin="round" />
                <path d="M37.8 19.2 L36.6 11.8 L42.8 15.8 Z" fill="#FFC2CE" />
              </g>
              <g className="cat-ear-r">
                <path d="M56.8 21.5 L58.8 8.2 L47.8 15.2 Z" fill="#F4A259" stroke="#C9732B" strokeWidth="0.9" strokeLinejoin="round" />
                <path d="M55.2 19.2 L56.4 11.8 L50.2 15.8 Z" fill="#FFC2CE" />
              </g>
              <ellipse cx="46.5" cy="24.2" rx="13" ry="10.6" fill="url(#ml-cat-head)" stroke="#D98B45" strokeWidth="0.75" />
              <path d="M43.5 14.5 L44.1 18.2 M46.5 13.7 L46.5 18 M49.5 14.5 L48.9 18.2" stroke="#B8621E" strokeWidth="1.6" strokeLinecap="round" />
              {/* Awake eyes (fade out when cat curls up to sleep) */}
              <DetailedEyes y={23.6} leftX={41.2} rightX={51.8} r={2.45} className="cat-awake-eyes" />
              {/* Sleepy closed curved eyes */}
              <SleepyEyes y={24} leftX={41.2} rightX={51.8} color="#4B2B14" className="cat-sleep-eyes" />
              <Cheeks y={27.6} leftX={37.6} rightX={55.4} />
              <path d="M44.9 26.5 L48.1 26.5 L46.5 28.4 Z" fill="#FF7B9C" />
              <path d="M46.5 28.4 Q44.6 30.5 42.5 29 M46.5 28.4 Q48.4 30.5 50.5 29" fill="none" stroke="#5E3A24" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M35.6 26.4 L30.2 25.4 M35.6 28.3 L30.6 29.4 M57.4 26.4 L62.8 25.4 M57.4 28.3 L62.4 29.4" stroke="#8C5A34" strokeWidth="0.95" strokeLinecap="round" />
            </g>
          </g>
        </>
      );

    case 'dog':
      return (
        <>
          {/* Soft floor shadow */}
          <GroundShadow cx={46} cy={46.2} rx={15} />
          {/* Little scratch motion arcs next to right ear */}
          <ScratchMotionLines x={61} y={19} />

          <g className="dog-life-body">
            {/* Wagging tail */}
            <path
              className="dog-tail-wag"
              d="M32 36.5 C24 31 22 24 25.5 20.5"
              fill="none"
              stroke="#B57A4A"
              strokeWidth="4.3"
              strokeLinecap="round"
            />

            {/* Sitting torso */}
            <ellipse cx="45" cy="36.6" rx="11.2" ry="8.4" fill="url(#ml-dog-fur)" />
            <ellipse cx="45.8" cy="37.8" rx="6.2" ry="5.1" fill="#FFF3E4" />
            {/* Collar & bandana */}
            <path d="M37.5 31.4 Q45 35.4 52.5 31.4 L45 37.8 Z" fill="#6C4CF1" />
            <circle cx="45" cy="33.8" r="2.1" fill="#FFD166" stroke="#B7791F" strokeWidth="0.5" />

            {/* Planted front paws */}
            <ellipse cx="39.5" cy="43.8" rx="3.7" ry="2.2" fill="#FFF3E4" stroke="#CFA178" strokeWidth="0.6" />
            <ellipse cx="49" cy="43.8" rx="3.7" ry="2.2" fill="#FFF3E4" stroke="#CFA178" strokeWidth="0.6" />

            {/* Left resting hind leg */}
            <ellipse cx="35.2" cy="42.5" rx="3.8" ry="2.6" fill="#C68B59" />

            {/* Head group tilts naturally into the ear scratch, then shakes off */}
            <g className="dog-head-tilt">
              {/* Left floppy ear */}
              <g className="dog-ear-left">
                <ellipse cx="31.5" cy="24" rx="5.1" ry="9.2" transform="rotate(14 31.5 24)" fill="#7E4E32" />
                <ellipse cx="32" cy="24.5" rx="2.9" ry="6" transform="rotate(14 32 24.5)" fill="#966142" opacity="0.55" />
              </g>
              {/* Right floppy ear (bounces & flips fast while being scratched!) */}
              <g className="dog-ear-right">
                <ellipse cx="58.5" cy="24" rx="5.1" ry="9.2" transform="rotate(-14 58.5 24)" fill="#7E4E32" />
                <ellipse cx="58" cy="24.5" rx="2.9" ry="6" transform="rotate(-14 58 24.5)" fill="#966142" opacity="0.55" />
              </g>

              {/* Head */}
              <ellipse cx="45" cy="23.2" rx="12.8" ry="11" fill="url(#ml-dog-head)" stroke="#C68B59" strokeWidth="0.8" />
              <ellipse cx="39.8" cy="17.2" rx="2.5" ry="1.3" fill="#FFF3E4" opacity="0.85" />
              <ellipse cx="50.2" cy="17.2" rx="2.5" ry="1.3" fill="#FFF3E4" opacity="0.85" />
              <ellipse cx="45" cy="27.2" rx="6.6" ry="4.9" fill="#FFF6EC" />

              {/* Open blinking eyes */}
              <DetailedEyes y={21.5} leftX={39.6} rightX={50.4} r={2.5} className="dog-open-eyes" />
              {/* Happy squinted eyes during satisfying ear scratch */}
              <g className="dog-squint-eyes" fill="none" stroke="#3D2618" strokeWidth="1.7" strokeLinecap="round">
                <path d="M36.8 21.6 Q39.6 18.8 42.4 21.6" />
                <path d="M47.8 20.6 L52.4 21.9 L47.8 23.2" />
              </g>

              <Cheeks y={26.2} leftX={35.8} rightX={54.2} />
              <ellipse className="animal-tongue" cx="45" cy="31.2" rx="2.3" ry="3.1" fill="#FF6B8A" />
              <ellipse cx="45" cy="25.6" rx="3.2" ry="2.2" fill="#2E2018" />
              <ellipse cx="44" cy="24.9" rx="0.95" ry="0.52" fill="#FFFFFF" opacity="0.65" />
              <path d="M45 27.6 Q42.5 30 40.3 28.5 M45 27.6 Q47.5 30 49.7 28.5" fill="none" stroke="#4D3324" strokeWidth="1.25" strokeLinecap="round" />
            </g>

            {/* Right HIND PAW that lifts up behind ear & rapidly scratches! */}
            <g className="dog-scratch-paw">
              <ellipse cx="55.8" cy="40.8" rx="4.2" ry="2.7" transform="rotate(-18 55.8 40.8)" fill="#D69966" stroke="#9C653D" strokeWidth="0.6" />
              <ellipse cx="58.4" cy="38.2" rx="3" ry="2.2" fill="#FFF3E4" stroke="#CFA178" strokeWidth="0.55" />
              <circle cx="57.8" cy="36.9" r="0.6" fill="#C68B59" />
              <circle cx="59.4" cy="36.9" r="0.6" fill="#C68B59" />
            </g>
          </g>
        </>
      );

    case 'penguin':
      return (
        <>
          {/* Snowy ice patch */}
          <ellipse cx="46" cy="46.2" rx="18" ry="3.2" fill="#E0F2FE" stroke="#7DD3FC" strokeWidth="0.6" opacity="0.92" />
          <path d="M35 45.6 L41 46.6 M52 45.4 L58 46.5" stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round" opacity="0.85" />

          {/* Floating dance music notes */}
          <MusicNotes x={66} y={18} />

          <g className="penguin-dance-body">
            <GroundShadow cx={46} cy={45.5} rx={12} />

            {/* Happy tapping webbed feet */}
            <ellipse className="penguin-foot-l" cx="40.2" cy="43.5" rx="5.1" ry="2.4" fill="#FFA41B" stroke="#D97706" strokeWidth="0.5" />
            <ellipse className="penguin-foot-r" cx="51.8" cy="43.5" rx="5.1" ry="2.4" fill="#FFA41B" stroke="#D97706" strokeWidth="0.5" />

            {/* Flapping dance flippers */}
            <g className="penguin-flipper-l">
              <ellipse cx="32.2" cy="29.8" rx="4.2" ry="9.5" transform="rotate(28 32.2 29.8)" fill="#243044" />
            </g>
            <g className="penguin-flipper-r">
              <ellipse cx="59.8" cy="29.8" rx="4.2" ry="9.5" transform="rotate(-28 59.8 29.8)" fill="#243044" />
            </g>

            {/* Plump penguin body */}
            <ellipse cx="46" cy="27.2" rx="13.6" ry="15.8" fill="#2B3445" />
            <ellipse cx="41.2" cy="16.2" rx="4.5" ry="2" transform="rotate(-22 41.2 16.2)" fill="#FFFFFF" opacity="0.16" />
            <path
              d="M36 24 C36 16.2 41.2 15.2 46 19.2 C50.8 15.2 56 16.2 56 24 C57.6 30.8 55.6 40.8 46 40.8 C36.4 40.8 34.4 30.8 36 24 Z"
              fill="#F8FAFC"
            />

            {/* Scarf bouncing with the beat */}
            <g className="penguin-scarf">
              <path d="M35.2 31.8 Q46 35.2 56.8 31.8" fill="none" stroke="#22C7B8" strokeWidth="3.4" strokeLinecap="round" />
              <rect x="49.2" y="32" width="3.9" height="6.8" rx="1.6" fill="#22C7B8" />
            </g>

            {/* Head features */}
            <DetailedEyes y={21.8} leftX={40.8} rightX={51.2} r={2.45} />
            <Cheeks y={26} leftX={37.2} rightX={54.8} fill="#FF97B7" opacity={0.75} />
            <path d="M42.2 24.8 Q46 22.8 49.8 24.8 Q46 30.2 42.2 24.8 Z" fill="#FFB703" stroke="#E08E00" strokeWidth="0.6" />
          </g>
        </>
      );

    case 'lion':
      return (
        <>
          {/* Savannah grass ground tufts */}
          <ellipse cx="42" cy="46.2" rx="20" ry="2.6" fill="#D9F99D" opacity="0.45" />
          <path d="M22 45.8 L20 40.8 M24 45.8 L24.5 40 M60 45.8 L62.5 41.2" stroke="#65A30D" strokeWidth="1.25" strokeLinecap="round" opacity="0.7" />

          {/* Roar sound waves blasting outward */}
          <RoarWaves x={58} y={24} classPrefix="lion-wave" />

          <g className="lion-life-body">
            <GroundShadow cx={40} cy={46} rx={15.5} />

            {/* Tufted tail swishing behind */}
            <g className="lion-tail-swish">
              <path
                d="M26 36.2 C16 32.5 14 23 19.5 19"
                fill="none"
                stroke="#E6A13C"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <circle cx="19.2" cy="18.8" r="2.9" fill="#B85312" />
            </g>

            {/* Body & powerful haunches */}
            <ellipse cx="38.5" cy="36.8" rx="12.2" ry="7.2" fill="#F2B84B" stroke="#C98A28" strokeWidth="0.6" />
            <ellipse cx="39.5" cy="38.4" rx="7.2" ry="4.4" fill="#FFF3D2" />

            {/* Natural stalking/planting paws */}
            <ellipse className="lion-paw-l" cx="31.5" cy="43.5" rx="4.2" ry="2.5" fill="#FCD072" stroke="#C98A28" strokeWidth="0.6" />
            <ellipse className="lion-paw-r" cx="46.5" cy="43.5" rx="4.2" ry="2.5" fill="#FCD072" stroke="#C98A28" strokeWidth="0.6" />

            {/* Head + mane group lifts, shakes, and roars naturally */}
            <g className="lion-head-roar">
              {/* Full fluffy mane */}
              <g className="lion-mane-shake">
                <circle cx="42" cy="23.5" r="16.8" fill="url(#ml-lion-mane)" />
                <circle cx="28" cy="17.2" r="5.1" fill="#BD5914" />
                <circle cx="56" cy="17.2" r="5.1" fill="#BD5914" />
                <circle cx="27.2" cy="28" r="5" fill="#B04F10" />
                <circle cx="56.8" cy="28" r="5" fill="#B04F10" />
                <circle cx="34.5" cy="10.4" r="5.1" fill="#C9641B" />
                <circle cx="49.5" cy="10.4" r="5.1" fill="#C9641B" />
                <circle cx="42" cy="8.9" r="5.5" fill="#D97724" />
              </g>

              <g className="animal-ear-l">
                <circle cx="32.4" cy="14" r="4.2" fill="#F9C05E" />
                <circle cx="32.4" cy="14" r="2.2" fill="#FFD6E0" />
              </g>
              <g className="animal-ear-r">
                <circle cx="51.6" cy="14" r="4.2" fill="#F9C05E" />
                <circle cx="51.6" cy="14" r="2.2" fill="#FFD6E0" />
              </g>

              {/* Face */}
              <ellipse cx="42" cy="24.2" rx="11.8" ry="10.4" fill="url(#ml-lion-face)" />
              <ellipse cx="42" cy="28.2" rx="6.2" ry="4.5" fill="#FFF4D8" />
              {/* Fierce brows furrow during roar */}
              <path className="lion-brows" d="M33.6 18.8 L38.2 20.1 M50.4 18.8 L45.8 20.1" stroke="#7C3F14" strokeWidth="1.5" strokeLinecap="round" />

              {/* Eyes */}
              <DetailedEyes y={22.2} leftX={36.6} rightX={47.4} r={2.3} className="lion-eyes" />
              <path d="M39.6 25.6 Q42 24.6 44.4 25.6 Q42 28.2 39.6 25.6 Z" fill="#5C3218" />

              {/* Calm closed mouth */}
              <path className="lion-quiet-mouth" d="M42 28 Q40 30.4 37.8 29 M42 28 Q44 30.4 46.2 29" fill="none" stroke="#5C3218" strokeWidth="1.3" strokeLinecap="round" />

              {/* Mighty wide open roaring jaw with fangs */}
              <g className="lion-roar-mouth">
                <ellipse cx="42" cy="31.2" rx="5.5" ry="4.8" fill="#7F1D1D" stroke="#450A0A" strokeWidth="0.9" />
                <ellipse cx="42" cy="33.8" rx="3.6" ry="2" fill="#FF6B8A" />
                <path d="M37.9 27.6 L39.4 30.2 L40.9 27.4 M43.1 27.4 L44.6 30.2 L46.1 27.6" fill="#FFFFFF" />
                <path d="M39.2 34.8 L40.2 33.1 L41.2 34.9 M42.8 34.9 L43.8 33.1 L44.8 34.8" fill="#FFFFFF" />
              </g>
            </g>
          </g>
        </>
      );

    case 'tiger':
      return (
        <>
          <ellipse cx="42" cy="46.2" rx="19" ry="2.4" fill="#A7F3D0" opacity="0.4" />
          <RoarWaves x={58} y={24} classPrefix="lion-wave" />
          <g className="tiger-stalk-roar">
            <GroundShadow cx={41} cy={46} rx={14} />
            <path
              className="lion-tail-swish"
              d="M27.5 37 C18.5 33 17 25 22 21"
              fill="none"
              stroke="#FF922B"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <ellipse cx="40.5" cy="37" rx="11.5" ry="7" fill="#FF922B" />
            <ellipse cx="40.5" cy="38.2" rx="6" ry="4.4" fill="#FFF4E6" />
            <ellipse className="lion-paw-l" cx="33.5" cy="43.5" rx="3.7" ry="2.2" fill="#FFF4E6" />
            <ellipse className="lion-paw-r" cx="47.5" cy="43.5" rx="3.7" ry="2.2" fill="#FFF4E6" />
            <g className="lion-head-roar">
              <g className="animal-ear-l">
                <circle cx="31" cy="13.8" r="4.7" fill="#FF922B" />
                <circle cx="31" cy="13.8" r="2.6" fill="#FFE0B5" />
              </g>
              <g className="animal-ear-r">
                <circle cx="53" cy="13.8" r="4.7" fill="#FF922B" />
                <circle cx="53" cy="13.8" r="2.6" fill="#FFE0B5" />
              </g>
              <ellipse cx="42" cy="23.8" rx="13.5" ry="11.2" fill="url(#ml-tiger-face)" />
              <path d="M38.8 13.6 L39.6 17.5 M42 12.8 L42 17.2 M45.2 13.6 L44.4 17.5" stroke="#3B2618" strokeWidth="1.9" strokeLinecap="round" />
              <path d="M28.8 22 L33 22.8 M29.2 25.6 L33.4 25.8 M55.2 22 L51 22.8 M54.8 25.6 L50.6 25.8" stroke="#3B2618" strokeWidth="1.8" strokeLinecap="round" />
              <ellipse cx="42" cy="28" rx="6.4" ry="4.4" fill="#FFF4E6" />
              <DetailedEyes y={22.2} leftX={36.4} rightX={47.6} r={2.35} className="lion-eyes" />
              <path d="M40.2 26.2 L43.8 26.2 L42 28.4 Z" fill="#FF758F" />
              <path className="lion-quiet-mouth" d="M42 28.4 Q40.2 30.8 38.2 29.5 M42 28.4 Q43.8 30.8 45.8 29.5" fill="none" stroke="#3B2618" strokeWidth="1.25" strokeLinecap="round" />
              <g className="lion-roar-mouth">
                <ellipse cx="42" cy="31.2" rx="4.9" ry="4.2" fill="#7F1D1D" stroke="#3B2618" strokeWidth="0.8" />
                <ellipse cx="42" cy="33.4" rx="3" ry="1.6" fill="#FF6B8A" />
                <path d="M38.8 28.2 L40 30.2 L41.2 28.1 M42.8 28.1 L44 30.2 L45.2 28.2" fill="#FFFFFF" />
              </g>
            </g>
          </g>
        </>
      );

    case 'rabbit':
      return (
        <>
          <ellipse cx="46" cy="46.2" rx="20" ry="2.4" fill="#DCFCE7" opacity="0.6" />
          <g className="rabbit-hop-sniff">
            <GroundShadow cx={45} cy={45.8} rx={12} />
            <circle className="rabbit-tail-wig" cx="34" cy="38.8" r="3.9" fill="#FFFFFF" stroke="#E4D7E4" strokeWidth="0.9" />
            <g className="rabbit-ear-l">
              <ellipse cx="38" cy="11.8" rx="4.3" ry="10.2" transform="rotate(-10 38 11.8)" fill="#FFF8FA" stroke="#E2D5E2" strokeWidth="0.95" />
              <ellipse cx="38" cy="12.2" rx="2.1" ry="7.2" transform="rotate(-10 38 12.2)" fill="#FFB3CB" />
            </g>
            <g className="rabbit-ear-r">
              <ellipse cx="52" cy="11.8" rx="4.3" ry="10.2" transform="rotate(10 52 11.8)" fill="#FFF8FA" stroke="#E2D5E2" strokeWidth="0.95" />
              <ellipse cx="52" cy="12.2" rx="2.1" ry="7.2" transform="rotate(10 52 12.2)" fill="#FFB3CB" />
            </g>
            <ellipse cx="45" cy="37.4" rx="10" ry="7" fill="#FFF8FA" stroke="#E2D5E2" strokeWidth="0.95" />
            <ellipse cx="45" cy="25.8" rx="12.6" ry="10.2" fill="#FFFFFF" stroke="#E2D5E2" strokeWidth="0.95" />
            <DetailedEyes y={25.2} leftX={39.5} rightX={50.5} r={2.4} />
            <Cheeks y={29.2} leftX={35.4} rightX={54.6} fill="#FFA6C1" />
            {/* Rapid twitching bunny nose */}
            <ellipse className="rabbit-nose-twitch" cx="45" cy="28" rx="2.1" ry="1.5" fill="#FF7EA5" />
            <path d="M45 29.5 L45 30.8 M45 30.8 Q43.2 32.2 41.5 31 M45 30.8 Q46.8 32.2 48.5 31" fill="none" stroke="#6E5966" strokeWidth="1.2" strokeLinecap="round" />
            <ellipse className="rabbit-foot-l" cx="39.2" cy="43.5" rx="4.2" ry="2.2" fill="#FFF8FA" stroke="#E2D5E2" strokeWidth="0.9" />
            <ellipse className="rabbit-foot-r" cx="50.8" cy="43.5" rx="4.2" ry="2.2" fill="#FFF8FA" stroke="#E2D5E2" strokeWidth="0.9" />
          </g>
        </>
      );

    case 'fish':
      return (
        <>
          {/* Rising water bubbles */}
          <circle className="fish-bubble-1" cx="68" cy="24" r="2.2" fill="#BAE6FD" opacity="0.82" stroke="#FFFFFF" strokeWidth="0.5" />
          <circle className="fish-bubble-2" cx="73" cy="18" r="1.5" fill="#E0F2FE" opacity="0.88" />
          <circle className="fish-bubble-3" cx="22" cy="16" r="1.3" fill="#7DE2FC" opacity="0.72" />
          <g className="fish-swim-natural">
            <path
              className="animal-fin"
              d="M31.5 26 L19.5 16.5 C17.6 22 17.6 30 19.5 35.5 Z"
              fill="#FF771D"
              stroke="#D95700"
              strokeWidth="0.7"
            />
            <path d="M37 16.2 C41.5 8 50.5 9.2 53.5 17.5 Z" fill="#FF9234" stroke="#D95700" strokeWidth="0.6" />
            <path d="M38 35.5 C41 41.8 48.5 41 50.5 34.8 Z" fill="#FF9234" stroke="#D95700" strokeWidth="0.6" />
            <ellipse cx="44" cy="26" rx="15.8" ry="11.2" fill="url(#ml-fish-body)" stroke="#D95700" strokeWidth="0.7" />
            <path d="M42 15 Q44 26 42 37 Q38.8 37.2 36.8 36.4 Q38.8 26 36.8 15.6 Z" fill="#FFFFFF" stroke="#2B211E" strokeWidth="0.45" opacity="0.96" />
            <path d="M52.5 16.5 Q54.2 26 52.5 35.5 Q50.2 36.2 48.5 36.6 Q50 26 48.5 15.4 Z" fill="#FFFFFF" stroke="#2B211E" strokeWidth="0.45" opacity="0.96" />
            <ellipse className="animal-wing-r" cx="41" cy="28.5" rx="3.8" ry="2.4" transform="rotate(16 41 28.5)" fill="#FFB347" stroke="#D95700" strokeWidth="0.8" />
            <ellipse cx="48" cy="19.5" rx="6" ry="2" transform="rotate(10 48 19.5)" fill="#FFFFFF" opacity="0.28" />
            <g className="animal-blink">
              <circle cx="54" cy="23.5" r="3.2" fill="#231D2B" />
              <circle cx="55" cy="22.4" r="1.1" fill="#FFFFFF" />
            </g>
            <ellipse className="fish-mouth-gulp" cx="59.4" cy="27.6" rx="1.9" ry="1.6" fill="#7C2D12" />
          </g>
        </>
      );

    case 'panda':
      return (
        <>
          <g className="panda-lazy-rock">
            <GroundShadow cx={44} cy={46} rx={13} />
            {/* Bamboo stalk behind shoulder */}
            <rect x="61.5" y="13" width="4.6" height="32.5" rx="2.1" fill="url(#ml-bamboo)" stroke="#1B4332" strokeWidth="0.5" />
            <path d="M62 20 Q70 14 72 20 Q67 23.2 62 21.2 Z" fill="#52B788" />
            <g className="animal-ear-l"><circle cx="33" cy="13.2" r="5.1" fill="#2A2633" /></g>
            <g className="animal-ear-r"><circle cx="55" cy="13.2" r="5.1" fill="#2A2633" /></g>
            <ellipse cx="44" cy="37.2" rx="11.2" ry="7.4" fill="#FFFFFF" stroke="#DFDBEA" strokeWidth="1" />
            {/* Arm holding green bamboo shoot up to mouth */}
            <g className="panda-bamboo-arm">
              <ellipse cx="53.6" cy="34.2" rx="3.5" ry="5.6" transform="rotate(-38 53.6 34.2)" fill="#2A2633" />
              <rect x="52" y="25.5" width="3.2" height="11" rx="1.5" transform="rotate(24 53.6 31)" fill="#52B788" stroke="#1B4332" strokeWidth="0.45" />
              <path d="M51 28 Q47 25 46 29 Z" fill="#74C69D" />
            </g>
            <ellipse cx="34.6" cy="35.8" rx="3.5" ry="5.6" transform="rotate(28 34.6 35.8)" fill="#2A2633" />
            <ellipse cx="44" cy="23.8" rx="13.6" ry="11.2" fill="#FFFFFF" stroke="#DFDBEA" strokeWidth="1.05" />
            <ellipse cx="37.6" cy="23.8" rx="4.5" ry="3.8" transform="rotate(-16 37.6 23.8)" fill="#2A2633" />
            <ellipse cx="50.4" cy="23.8" rx="4.5" ry="3.8" transform="rotate(16 50.4 23.8)" fill="#2A2633" />
            <g className="animal-blink">
              <circle cx="38.2" cy="23.6" r="1.9" fill="#FFFFFF" />
              <circle cx="38.2" cy="23.6" r="1.1" fill="#17141F" />
              <circle cx="37.8" cy="23" r="0.45" fill="#FFFFFF" />
              <circle cx="49.8" cy="23.6" r="1.9" fill="#FFFFFF" />
              <circle cx="49.8" cy="23.6" r="1.1" fill="#17141F" />
              <circle cx="49.4" cy="23" r="0.45" fill="#FFFFFF" />
            </g>
            <Cheeks y={28.2} leftX={34.4} rightX={53.6} />
            <ellipse cx="44" cy="27.4" rx="2.7" ry="1.9" fill="#2A2633" />
            <path className="panda-munch-mouth" d="M44 29.3 Q42.2 31.4 40.2 30 M44 29.3 Q45.8 31.4 47.8 30" fill="none" stroke="#2A2633" strokeWidth="1.25" strokeLinecap="round" />
            <ellipse cx="38" cy="43.5" rx="3.9" ry="2.4" fill="#2A2633" />
            <ellipse cx="50" cy="43.5" rx="3.9" ry="2.4" fill="#2A2633" />
          </g>
        </>
      );

    case 'fox':
      return (
        <>
          <g className="fox-curious-pounce">
            <GroundShadow cx={45} cy={46} rx={12.8} />
            <g className="fox-tail-sweep">
              <path d="M33.5 38 C23.5 34 21.5 24 27.5 20 C31.5 24 33.5 31 33.5 38 Z" fill="#F16E32" />
              <path d="M27.5 20 C25.1 22 24.3 25 25.1 27.6 C27.5 26.5 29 25.4 29.7 23.8 Z" fill="#FFF7EF" />
            </g>
            <ellipse cx="45" cy="37" rx="10" ry="7.1" fill="#F16E32" />
            <ellipse cx="45" cy="38" rx="5.5" ry="4.7" fill="#FFF7EF" />
            <ellipse cx="39" cy="43.5" rx="3.5" ry="2.2" fill="#2A212C" />
            <ellipse cx="51" cy="43.5" rx="3.5" ry="2.2" fill="#2A212C" />
            <g className="fox-head-tilt">
              <g className="animal-ear-l">
                <path d="M33 20.5 L29 6.5 L42.5 13.8 Z" fill="#F16E32" />
                <path d="M34 18.6 L31.5 10 L39.5 14.6 Z" fill="#2A212C" />
              </g>
              <g className="animal-ear-r">
                <path d="M57 20.5 L61 6.5 L47.5 13.8 Z" fill="#F16E32" />
                <path d="M56 18.6 L58.5 10 L50.5 14.6 Z" fill="#2A212C" />
              </g>
              <ellipse cx="45" cy="24.2" rx="13.6" ry="10.4" fill="#F16E32" />
              <path d="M31.5 25.4 Q39 23.2 45 31.4 Q51 23.2 58.5 25.4 Q55.5 34.8 45 34.8 Q34.5 34.8 31.5 25.4 Z" fill="#FFF7EF" />
              <DetailedEyes y={23} leftX={39.5} rightX={50.5} r={2.35} />
              <Cheeks y={27.4} leftX={35.5} rightX={54.5} />
              <ellipse cx="45" cy="29.6" rx="2.6" ry="1.9" fill="#2A212C" />
              <path d="M45 31.5 Q43.5 32.8 42 32 M45 31.5 Q46.5 32.8 48 32" fill="none" stroke="#2A212C" strokeWidth="1.2" strokeLinecap="round" />
            </g>
          </g>
        </>
      );

    case 'koala':
      return (
        <>
          <SleepZzz x={61} y={18} classPrefix="koala-zzz" />
          {/* Eucalyptus branch */}
          <path d="M18 43 Q46 39 74 36" fill="none" stroke="#6B705C" strokeWidth="3.8" strokeLinecap="round" />
          <ellipse cx="70" cy="31" rx="5" ry="2.8" transform="rotate(-24 70 31)" fill="#74C69D" stroke="#2D6A4F" strokeWidth="0.45" />
          <g className="koala-drowsy-sway">
            <g className="animal-ear-l">
              <circle cx="31" cy="18.5" r="6.8" fill="#9FA6B2" />
              <circle cx="31.4" cy="18.7" r="4" fill="#F5D7E3" />
            </g>
            <g className="animal-ear-r">
              <circle cx="59" cy="18.5" r="6.8" fill="#9FA6B2" />
              <circle cx="58.6" cy="18.7" r="4" fill="#F5D7E3" />
            </g>
            <ellipse cx="45" cy="36.2" rx="10" ry="6.8" fill="#A7AEBA" />
            <ellipse cx="45" cy="37.2" rx="5.5" ry="4.5" fill="#F3F4F6" />
            <ellipse cx="45" cy="23.8" rx="12.6" ry="10.8" fill="#B6BDC9" />
            <DetailedEyes y={22.2} leftX={38.8} rightX={51.2} r={2.2} className="koala-awake-eyes" />
            <SleepyEyes y={22.6} leftX={38.8} rightX={51.2} color="#3D404B" className="koala-sleep-eyes" />
            <Cheeks y={27.2} leftX={35.5} rightX={54.5} />
            <ellipse cx="45" cy="26.4" rx="3.7" ry="4.8" fill="#3D404B" />
            <ellipse cx="43.8" cy="24.2" rx="1" ry="1.6" fill="#FFFFFF" opacity="0.45" />
            <ellipse cx="38.8" cy="40.5" rx="3.4" ry="2.2" fill="#9FA6B2" />
            <ellipse cx="51.2" cy="40.5" rx="3.4" ry="2.2" fill="#9FA6B2" />
          </g>
        </>
      );

    case 'bear':
      return (
        <>
          <g className="bear-cozy-sway">
            <GroundShadow cx={45} cy={46} rx={13} />
            <g className="animal-ear-l">
              <circle cx="34" cy="13.2" r="5" fill="#9D6B4A" />
              <circle cx="34" cy="13.2" r="2.7" fill="#E3C1A3" />
            </g>
            <g className="animal-ear-r">
              <circle cx="56" cy="13.2" r="5" fill="#9D6B4A" />
              <circle cx="56" cy="13.2" r="2.7" fill="#E3C1A3" />
            </g>
            {/* Friendly waving arm */}
            <g className="bear-wave-arm">
              <ellipse cx="57.8" cy="31.5" rx="3.8" ry="6.2" transform="rotate(-38 57.8 31.5)" fill="#9D6B4A" />
              <circle cx="60.4" cy="26.8" r="2.2" fill="#E3C1A3" />
            </g>
            <ellipse cx="45" cy="37" rx="10.6" ry="7.2" fill="#A97451" />
            <ellipse cx="45" cy="38" rx="5.8" ry="4.7" fill="#F0D4B9" />
            <ellipse cx="45" cy="23.8" rx="13.2" ry="11.4" fill="url(#ml-bear-face)" />
            <ellipse cx="45" cy="28" rx="6" ry="4.5" fill="#F3D8BE" />
            <DetailedEyes y={22.2} leftX={39.5} rightX={50.5} r={2.4} />
            <Cheeks y={27} leftX={35.5} rightX={54.5} />
            <ellipse cx="45" cy="26.6" rx="2.9" ry="2.1" fill="#3B251A" />
            <path d="M45 28.6 Q43.2 31 41.2 29.7 M45 28.6 Q46.8 31 48.8 29.7" fill="none" stroke="#3B251A" strokeWidth="1.25" strokeLinecap="round" />
            <ellipse cx="39" cy="43.5" rx="3.9" ry="2.3" fill="#9D6B4A" />
            <ellipse cx="51" cy="43.5" rx="3.9" ry="2.3" fill="#9D6B4A" />
          </g>
        </>
      );

    case 'frog':
    default:
      return (
        <>
          {/* Water lily pad with pink lotus */}
          <g>
            <ellipse cx="46" cy="45.2" rx="20" ry="3.2" fill="#16A34A" stroke="#14532D" strokeWidth="0.55" />
            <path d="M46 45.2 L62 43.2 L59 46.8 Z" fill="#0F172A" opacity="0.14" />
            <path d="M28.5 44 C26.5 39.8 28.5 37.5 30.5 39.3 C32.5 37.5 34.5 39.8 32.5 44 Z" fill="#F9A8D4" stroke="#DB2777" strokeWidth="0.45" />
          </g>
          {/* Buzzing fly */}
          <g className="animal-fly-buzz">
            <g className="animal-fly-wing">
              <ellipse cx="70.5" cy="20" rx="2.7" ry="1.4" transform="rotate(-26 70.5 20)" fill="#E2E8F0" opacity="0.92" />
              <ellipse cx="74" cy="20" rx="2.7" ry="1.4" transform="rotate(26 74 20)" fill="#E2E8F0" opacity="0.92" />
            </g>
            <ellipse cx="72.2" cy="23" rx="3" ry="2" fill="#1E293B" />
            <circle cx="69.5" cy="22.4" r="1.1" fill="#EF4444" />
          </g>
          <g className="frog-ribbit-zap">
            <GroundShadow cx={45} cy={44.5} rx={12} />
            <path
              className="frog-tongue-zap"
              d="M52 28.5 L72 23"
              stroke="#FF6B8A"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <circle cx="36" cy="15.5" r="6.2" fill="#5CC975" />
            <circle cx="54" cy="15.5" r="6.2" fill="#5CC975" />
            <ellipse cx="45" cy="37" rx="10.4" ry="6.7" fill="#5CC975" />
            {/* Puffing throat sac during ribbit */}
            <ellipse className="frog-throat-puff" cx="45" cy="34.2" rx="7.6" ry="4.4" fill="#DDF7C8" stroke="#46B05F" strokeWidth="0.5" />
            <ellipse cx="37.8" cy="43.2" rx="4.4" ry="2.2" fill="#46B05F" />
            <ellipse cx="52.2" cy="43.2" rx="4.4" ry="2.2" fill="#46B05F" />
            <ellipse cx="45" cy="25.5" rx="14.4" ry="10.4" fill="#6ED684" />
            <g className="animal-blink">
              <circle cx="36" cy="15.5" r="3.8" fill="#FFFFFF" />
              <circle cx="36" cy="15.5" r="2.3" fill="#1F2933" />
              <circle cx="35.1" cy="14.6" r="0.9" fill="#FFFFFF" />
              <circle cx="54" cy="15.5" r="3.8" fill="#FFFFFF" />
              <circle cx="54" cy="15.5" r="2.3" fill="#1F2933" />
              <circle cx="53.1" cy="14.6" r="0.9" fill="#FFFFFF" />
            </g>
            <Cheeks y={27.8} leftX={35.2} rightX={54.8} fill="#FF9EB5" />
            <circle cx="42.8" cy="24.4" r="1" fill="#2E7D47" />
            <circle cx="47.2" cy="24.4" r="1" fill="#2E7D47" />
            <path d="M39 28.8 Q45 33 51 28.8" fill="none" stroke="#246338" strokeWidth="1.5" strokeLinecap="round" />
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
        <linearGradient id="ml-bamboo" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#40916C" />
          <stop offset="50%" stopColor="#74C69D" />
          <stop offset="100%" stopColor="#2D6A4F" />
        </linearGradient>
      </defs>
      {renderNaturalAnimalScene(id)}
    </svg>
  );
};

import React, { useMemo } from 'react';

export type SuspectMood = 'neutral' | 'suspicious' | 'cleared' | 'imposter' | 'wrong';

interface AnimatedSuspectAvatarProps {
  seed: string;
  name?: string;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  mood?: SuspectMood;
  className?: string;
}

const SKIN_TONES = ['#FAD5B8', '#F2BE96', '#D99E76', '#B97A56', '#8D5838'] as const;
const HAIR_COLORS = ['#2A1E2E', '#4E3124', '#1E2436', '#7A3E1D', '#5E2B57', '#333A4A'] as const;
const HAT_ACCENTS = ['#FF6B70', '#22C7B8', '#FFC857', '#6C4CF1', '#38BDF8', '#F472B6'] as const;

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const SIZE_CLASSES: Record<NonNullable<AnimatedSuspectAvatarProps['size']>, string> = {
  xs: 'h-7 w-7',
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
};

export const AnimatedSuspectAvatar: React.FC<AnimatedSuspectAvatarProps> = ({
  seed,
  name,
  color,
  size = 'md',
  mood = 'neutral',
  className = '',
}) => {
  const traits = useMemo(() => {
    const h = hashSeed(seed || name || 'suspect');
    const skin = SKIN_TONES[h % SKIN_TONES.length];
    const hair = HAIR_COLORS[(h >> 3) % HAIR_COLORS.length];
    const hatColor = color || HAT_ACCENTS[(h >> 5) % HAT_ACCENTS.length];
    const hatStyle = (h >> 7) % 6; // 0 fedora, 1 beanie, 2 chef, 3 cap, 4 curly+bow, 5 spiky+glasses
    const hasGlasses = hatStyle === 5 || (h >> 10) % 4 === 0;
    const delaySec = ((h % 9) * 0.28).toFixed(2);
    return { skin, hair, hatColor, hatStyle, hasGlasses, delaySec };
  }, [seed, name, color]);

  const bgGrad =
    mood === 'imposter'
      ? 'from-[#FF6B70]/45 to-[#3D1422]'
      : mood === 'cleared'
        ? 'from-[#2BAE7B]/35 to-[#122D28]'
        : mood === 'suspicious'
          ? 'from-[#FFC857]/35 to-[#2B2040]'
          : mood === 'wrong'
            ? 'from-[#FF9A9E]/30 to-[#291B3A]'
            : 'from-white/15 to-black/25';

  const ringClass =
    mood === 'imposter'
      ? 'ring-2 ring-[#FF6B70]'
      : mood === 'suspicious'
        ? 'ring-2 ring-[#5CE6D9]'
        : mood === 'cleared'
          ? 'ring-1 ring-[#5BE3AB]/60'
          : 'ring-1 ring-white/20';

  const bobClass = mood === 'imposter' ? 'cartoon-wiggle' : 'cartoon-bob';
  const eyeMotion =
    mood === 'suspicious' || mood === 'imposter'
      ? 'cartoon-glance'
      : mood === 'cleared'
        ? ''
        : 'cartoon-glance-soft';

  return (
    <span
      role="img"
      aria-label={name ? `${name} animated character` : 'Animated suspect character'}
      style={{ animationDelay: `${traits.delaySec}s` }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br ${bgGrad} ${ringClass} ${SIZE_CLASSES[size]} ${className}`}
    >
      <svg
        viewBox="0 0 64 64"
        className={`h-full w-full ${bobClass}`}
        style={{ animationDelay: `${traits.delaySec}s` }}
        aria-hidden="true"
      >
        {/* Shoulders / coat */}
        <path
          d="M12 64 C12 49, 20 44, 32 44 C44 44, 52 49, 52 64 Z"
          fill={mood === 'imposter' ? '#C93A43' : traits.hatColor}
        />
        {/* Collar V */}
        <path d="M25 45 L32 56 L39 45 Z" fill="#F8F7FC" fillOpacity="0.88" />
        {traits.hatStyle === 0 && (
          <path d="M28 45 L32 51 L36 45 Z" fill="#201C2B" fillOpacity="0.6" />
        )}

        {/* Ears */}
        <circle cx="17" cy="33" r="4.2" fill={traits.skin} />
        <circle cx="47" cy="33" r="4.2" fill={traits.skin} />

        {/* Head */}
        <ellipse cx="32" cy="31" rx="14.5" ry="15" fill={traits.skin} />

        {/* Rosy cheeks */}
        <ellipse cx="22.5" cy="35.5" rx="3" ry="1.8" fill="#FF6B70" fillOpacity="0.34" />
        <ellipse cx="41.5" cy="35.5" rx="3" ry="1.8" fill="#FF6B70" fillOpacity="0.34" />

        {/* Back hair base */}
        {traits.hatStyle === 4 && (
          <>
            <circle cx="18" cy="22" r="7" fill={traits.hair} />
            <circle cx="46" cy="22" r="7" fill={traits.hair} />
            <circle cx="25" cy="17" r="7.5" fill={traits.hair} />
            <circle cx="39" cy="17" r="7.5" fill={traits.hair} />
          </>
        )}
        {traits.hatStyle === 5 && (
          <path
            d="M17 26 L20 14 L26 20 L31 11 L36 19 L43 13 L47 26 Z"
            fill={traits.hair}
          />
        )}

        {/* Eyes group */}
        <g
          className="cartoon-blink"
          style={{ animationDelay: `${traits.delaySec}s` }}
        >
          {mood === 'cleared' ? (
            <>
              <path
                d="M23 31 Q26 27 29 31"
                fill="none"
                stroke="#201C2B"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M35 31 Q38 27 41 31"
                fill="none"
                stroke="#201C2B"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </>
          ) : (
            <g className={eyeMotion} style={{ animationDelay: `${traits.delaySec}s` }}>
              <circle cx="26" cy="30.5" r="2.7" fill="#201C2B" />
              <circle cx="25.1" cy="29.6" r="0.9" fill="#FFFFFF" />
              <circle cx="38" cy="30.5" r="2.7" fill="#201C2B" />
              <circle cx="37.1" cy="29.6" r="0.9" fill="#FFFFFF" />
            </g>
          )}
        </g>

        {/* Expressive eyebrows */}
        {mood === 'imposter' ? (
          <>
            <path d="M22 25.5 L29.5 27.8" stroke="#201C2B" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M42 25.5 L34.5 27.8" stroke="#201C2B" strokeWidth="2.2" strokeLinecap="round" />
          </>
        ) : mood === 'suspicious' ? (
          <>
            <path d="M22.5 26.2 L29 25.2" stroke="#201C2B" strokeWidth="2" strokeLinecap="round" />
            <path d="M35 26.8 L41.5 24.4" stroke="#201C2B" strokeWidth="2" strokeLinecap="round" />
          </>
        ) : mood === 'wrong' ? (
          <>
            <path d="M22.5 24.8 Q26 22.8 29 25" fill="none" stroke="#201C2B" strokeWidth="1.9" strokeLinecap="round" />
            <path d="M35 25 Q38 22.8 41.5 24.8" fill="none" stroke="#201C2B" strokeWidth="1.9" strokeLinecap="round" />
          </>
        ) : null}

        {/* Glasses */}
        {traits.hasGlasses && mood !== 'cleared' && (
          <g fill="none" stroke="#201C2B" strokeWidth="1.7" opacity="0.85">
            <rect x="21" y="27.2" width="9.5" height="6.8" rx="2.5" />
            <rect x="33.5" y="27.2" width="9.5" height="6.8" rx="2.5" />
            <line x1="30.5" y1="30.5" x2="33.5" y2="30.5" />
          </g>
        )}

        {/* Mouth by mood */}
        {mood === 'imposter' ? (
          <path
            d="M27 38.5 Q33 41.8 39 36.5"
            fill="none"
            stroke="#201C2B"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        ) : mood === 'cleared' ? (
          <path
            d="M26 37.5 Q32 43.2 38 37.5 Z"
            fill="#FFFFFF"
            stroke="#201C2B"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
        ) : mood === 'wrong' ? (
          <ellipse cx="32" cy="39" rx="3.2" ry="3.6" fill="#5A2030" stroke="#201C2B" strokeWidth="1.8" />
        ) : mood === 'suspicious' ? (
          <path
            d="M27.5 39 L36.5 37.6"
            fill="none"
            stroke="#201C2B"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M27.5 37.8 Q32 41 36.5 37.8"
            fill="none"
            stroke="#201C2B"
            strokeWidth="2"
            strokeLinecap="round"
          />
        )}

        {/* Imposter sweat drop / sneaky accent */}
        {mood === 'imposter' && (
          <path
            d="M46 21 C46 21 50 26.5 50 28.5 A4 4 0 1 1 42 28.5 C42 26.5 46 21 46 21 Z"
            fill="#5CE6D9"
            className="cartoon-drop"
          />
        )}

        {/* Hat variations */}
        {traits.hatStyle === 0 && (
          /* Detective Fedora */
          <g>
            <ellipse cx="32" cy="21" rx="18" ry="4" fill="#231D30" />
            <path d="M20 21 C20 11, 26 9, 32 10 C38 9, 44 11, 44 21 Z" fill="#2D2540" />
            <rect x="20.5" y="17.5" width="23" height="2.8" rx="1" fill={traits.hatColor} />
          </g>
        )}
        {traits.hatStyle === 1 && (
          /* Knit Beanie */
          <g>
            <path d="M17 24 C17 12, 47 12, 47 24 Z" fill={traits.hatColor} />
            <rect x="16" y="20.5" width="32" height="5" rx="2.5" fill="#1E182B" fillOpacity="0.32" />
            <circle cx="32" cy="11" r="4" fill="#FFC857" />
          </g>
        )}
        {traits.hatStyle === 2 && (
          /* Chef Toque */
          <g>
            <circle cx="24" cy="15" r="6" fill="#FFFFFF" />
            <circle cx="32" cy="12" r="6.8" fill="#FFFFFF" />
            <circle cx="40" cy="15" r="6" fill="#FFFFFF" />
            <rect x="20" y="16" width="24" height="7" rx="2" fill="#ECE8F6" />
          </g>
        )}
        {traits.hatStyle === 3 && (
          /* Cap */
          <g>
            <path d="M17 23 C17 13, 47 13, 47 23 Z" fill={traits.hatColor} />
            <path d="M31 20 L51 22 C49 25, 36 25, 29 23 Z" fill="#1B1528" fillOpacity="0.45" />
          </g>
        )}
        {traits.hatStyle === 4 && (
          /* Cute bow / pin */
          <g>
            <circle cx="42" cy="17" r="3" fill="#FFC857" />
            <path d="M42 17 L36 13 L37 21 Z" fill={traits.hatColor} />
            <path d="M42 17 L48 13 L47 21 Z" fill={traits.hatColor} />
          </g>
        )}
      </svg>
    </span>
  );
};

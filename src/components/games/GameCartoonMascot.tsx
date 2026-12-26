import React from 'react';
import type { GameMascotKey } from '../../data/gameArtImages';

interface GameCartoonMascotProps {
  gameKey: GameMascotKey;
  className?: string;
}

export const GameCartoonMascot: React.FC<GameCartoonMascotProps> = ({
  gameKey,
  className = 'h-16 w-16',
}) => {
  switch (gameKey) {
    case 'imposter':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <g className="cartoon-bob">
            {/* Trenchcoat */}
            <path d="M18 76 C18 54, 28 48, 40 48 C52 48, 62 54, 62 76 Z" fill="#3D2C56" />
            <path d="M32 49 L40 62 L48 49 Z" fill="#FFC857" />
            {/* Fox ears */}
            <path d="M22 28 L20 10 L34 22 Z" fill="#FF7E5F" />
            <path d="M24 25 L23 15 L31 22 Z" fill="#FFE0C2" />
            <path d="M58 28 L60 10 L46 22 Z" fill="#FF7E5F" />
            <path d="M56 25 L57 15 L49 22 Z" fill="#FFE0C2" />
            {/* Head */}
            <ellipse cx="40" cy="36" rx="18" ry="15" fill="#FF8C69" />
            <path d="M24 40 Q40 53 56 40 Q48 35 40 40 Q32 35 24 40 Z" fill="#FFF1E6" />
            {/* Shifty eyes */}
            <g className="cartoon-blink">
              <g className="cartoon-glance">
                <circle cx="33" cy="34" r="3" fill="#201C2B" />
                <circle cx="32" cy="33" r="1" fill="#FFFFFF" />
                <circle cx="47" cy="34" r="3" fill="#201C2B" />
                <circle cx="46" cy="33" r="1" fill="#FFFFFF" />
              </g>
            </g>
            <ellipse cx="40" cy="40" rx="3" ry="2.2" fill="#201C2B" />
            {/* Detective fedora */}
            <ellipse cx="40" cy="23" rx="22" ry="4.5" fill="#231932" />
            <path d="M26 23 C26 11, 33 8, 40 10 C47 8, 54 11, 54 23 Z" fill="#322349" />
            <rect x="26.5" y="19" width="27" height="3.2" rx="1.5" fill="#FF6B70" />
            {/* Swinging magnifying glass */}
            <g className="cartoon-tool-swing">
              <line x1="60" y1="49" x2="70" y2="62" stroke="#FFD982" strokeWidth="4" strokeLinecap="round" />
              <circle cx="56" cy="44" r="9.5" fill="#5CE6D9" fillOpacity="0.35" stroke="#FFD982" strokeWidth="3.5" />
              <path d="M51 40 Q53 38 56 38" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" fill="none" />
            </g>
          </g>
        </svg>
      );

    case 'world-quiz':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <g className="cartoon-bob">
            {/* Owl body */}
            <ellipse cx="40" cy="48" rx="21" ry="24" fill="#6C4CF1" />
            <ellipse cx="40" cy="54" rx="13" ry="15" fill="#EDE8FF" />
            {/* Wings */}
            <ellipse cx="19" cy="50" rx="6" ry="13" fill="#5738DB" className="animal-wing-l" />
            <ellipse cx="61" cy="50" rx="6" ry="13" fill="#5738DB" className="animal-wing-r" />
            {/* Big eyes */}
            <circle cx="32" cy="36" r="8.5" fill="#FFFFFF" />
            <circle cx="48" cy="36" r="8.5" fill="#FFFFFF" />
            <g className="cartoon-blink">
              <circle cx="32" cy="36" r="4" fill="#201C2B" />
              <circle cx="31" cy="34.5" r="1.4" fill="#FFFFFF" />
              <circle cx="48" cy="36" r="4" fill="#201C2B" />
              <circle cx="47" cy="34.5" r="1.4" fill="#FFFFFF" />
            </g>
            {/* Beak */}
            <path d="M36 42 L44 42 L40 49 Z" fill="#FFC857" />
            {/* Explorer graduation cap */}
            <polygon points="40,8 62,17 40,26 18,17" fill="#201C2B" />
            <rect x="29" y="19" width="22" height="6" rx="2" fill="#2F2842" />
            <line x1="60" y1="18" x2="64" y2="29" stroke="#FFC857" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="64" cy="30" r="3" fill="#FFC857" />
            {/* Glowing idea spark */}
            <g className="cartoon-spark">
              <circle cx="15" cy="18" r="5" fill="#FFC857" />
              <path d="M15 9 V12 M15 24 V27 M6 18 H9 M21 18 H24" stroke="#FFD982" strokeWidth="2" strokeLinecap="round" />
            </g>
          </g>
        </svg>
      );

    case 'draw-guess':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <g className="cartoon-bob">
            {/* Cat body */}
            <path d="M20 75 C20 53, 60 53, 60 75 Z" fill="#22C7B8" />
            {/* Cat ears */}
            <path d="M22 30 L21 14 L34 24 Z" fill="#FFE0B5" />
            <path d="M24 27 L24 19 L31 24 Z" fill="#FF9A9E" />
            <path d="M58 30 L59 14 L46 24 Z" fill="#FFE0B5" />
            <path d="M56 27 L56 19 L49 24 Z" fill="#FF9A9E" />
            {/* Head */}
            <ellipse cx="40" cy="38" rx="18" ry="16" fill="#FFE0B5" />
            {/* Beret */}
            <ellipse cx="38" cy="21" rx="16" ry="6.5" fill="#FF6B70" transform="rotate(-12 38 21)" />
            <circle cx="36" cy="14" r="2.6" fill="#FF6B70" />
            {/* Face */}
            <g className="cartoon-blink">
              <circle cx="33" cy="37" r="3" fill="#201C2B" />
              <circle cx="47" cy="37" r="3" fill="#201C2B" />
            </g>
            <path d="M35 44 Q40 48 45 44" stroke="#201C2B" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            <circle cx="27" cy="42" r="2.8" fill="#FF6B70" fillOpacity="0.4" />
            <circle cx="53" cy="42" r="2.8" fill="#FF6B70" fillOpacity="0.4" />
            {/* Swinging paint brush */}
            <g className="cartoon-tool-swing">
              <line x1="56" y1="64" x2="69" y2="28" stroke="#FFC857" strokeWidth="4.5" strokeLinecap="round" />
              <path d="M67 26 Q73 16 74 22 Q75 30 69 30 Z" fill="#FF6B70" />
            </g>
            {/* Paint dots */}
            <circle cx="14" cy="28" r="4" fill="#FFC857" className="cartoon-spark" />
            <circle cx="11" cy="42" r="3" fill="#6C4CF1" className="cartoon-drop" />
          </g>
        </svg>
      );

    case 'two-truths':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <g className="cartoon-bob">
            {/* Happy truth mask */}
            <g transform="translate(-8, 4) rotate(-8 32 38)">
              <rect x="14" y="20" width="32" height="36" rx="16" fill="#5CE6D9" stroke="#FFFFFF" strokeWidth="2.5" />
              <path d="M22 33 Q26 29 30 33" fill="none" stroke="#112A27" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M34 33 Q38 29 42 33" fill="none" stroke="#112A27" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M23 42 Q30 49 37 42" fill="none" stroke="#112A27" strokeWidth="2.6" strokeLinecap="round" />
            </g>
            {/* Sneaky lie mask */}
            <g transform="translate(10, -2) rotate(10 48 40)" className="cartoon-wiggle">
              <rect x="34" y="24" width="32" height="36" rx="16" fill="#FF6B70" stroke="#FFFFFF" strokeWidth="2.5" />
              <g className="cartoon-glance">
                <circle cx="44" cy="38" r="2.8" fill="#201C2B" />
                <circle cx="56" cy="38" r="2.8" fill="#201C2B" />
              </g>
              <path d="M40 32 L47 35" stroke="#201C2B" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M60 32 L53 35" stroke="#201C2B" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M44 49 Q52 51 57 45" fill="none" stroke="#201C2B" strokeWidth="2.4" strokeLinecap="round" />
            </g>
            {/* Sparkle halo */}
            <ellipse cx="26" cy="14" rx="10" ry="3.2" fill="none" stroke="#FFC857" strokeWidth="2.8" className="cartoon-spark" />
          </g>
        </svg>
      );

    case 'word-scramble':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <g className="cartoon-bob">
            {/* Floating letter blocks */}
            <g className="cartoon-drop">
              <rect x="8" y="14" width="18" height="18" rx="5" fill="#FFC857" transform="rotate(-12 17 23)" />
              <text x="17" y="27" textAnchor="middle" fontSize="11" fontWeight="900" fill="#201C2B">A</text>
            </g>
            <g className="cartoon-spark">
              <rect x="54" y="12" width="18" height="18" rx="5" fill="#5CE6D9" transform="rotate(12 63 21)" />
              <text x="63" y="25" textAnchor="middle" fontSize="11" fontWeight="900" fill="#112A27">Z</text>
            </g>
            {/* Cute Robot Head */}
            <line x1="40" y1="18" x2="40" y2="27" stroke="#FFD982" strokeWidth="3" strokeLinecap="round" />
            <circle cx="40" cy="16" r="4" fill="#FF6B70" />
            <rect x="20" y="27" width="40" height="32" rx="11" fill="#6C4CF1" stroke="#B9A7FF" strokeWidth="2.5" />
            <rect x="26" y="34" width="28" height="14" rx="6" fill="#151126" />
            <g className="cartoon-blink">
              <circle cx="34" cy="41" r="3.2" fill="#5CE6D9" />
              <circle cx="46" cy="41" r="3.2" fill="#5CE6D9" />
            </g>
            <path d="M35 53 Q40 56 45 53" stroke="#FFD982" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            {/* Body */}
            <rect x="27" y="61" width="26" height="14" rx="6" fill="#5738DB" />
          </g>
        </svg>
      );

    case 'emoji-decode':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <g className="cartoon-bob">
            {/* Bunny ears */}
            <ellipse cx="29" cy="20" rx="6.5" ry="15" fill="#F8F7FC" transform="rotate(-10 29 20)" className="animal-ear-l" />
            <ellipse cx="29" cy="21" rx="3.2" ry="10" fill="#FF9A9E" transform="rotate(-10 29 21)" className="animal-ear-l" />
            <ellipse cx="51" cy="20" rx="6.5" ry="15" fill="#F8F7FC" transform="rotate(10 51 20)" className="animal-ear-r" />
            <ellipse cx="51" cy="21" rx="3.2" ry="10" fill="#FF9A9E" transform="rotate(10 51 21)" className="animal-ear-r" />
            {/* Head */}
            <ellipse cx="40" cy="46" rx="20" ry="18" fill="#FFFFFF" />
            {/* Cool sunglasses */}
            <rect x="23" y="38" width="15" height="10" rx="4" fill="#201C2B" />
            <rect x="42" y="38" width="15" height="10" rx="4" fill="#201C2B" />
            <line x1="38" y1="42" x2="42" y2="42" stroke="#201C2B" strokeWidth="3" />
            <line x1="26" y1="41" x2="31" y2="45" stroke="#5CE6D9" strokeWidth="2" strokeLinecap="round" />
            <line x1="45" y1="41" x2="50" y2="45" stroke="#FFC857" strokeWidth="2" strokeLinecap="round" />
            {/* Grin */}
            <path d="M34 54 Q40 59 46 54" stroke="#201C2B" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            {/* Twinkle stars */}
            <path d="M12 36 L14 40 L18 42 L14 44 L12 48 L10 44 L6 42 L10 40 Z" fill="#FFC857" className="cartoon-spark" />
            <path d="M68 28 L69.5 31 L73 32.5 L69.5 34 L68 37 L66.5 34 L63 32.5 L66.5 31 Z" fill="#5CE6D9" className="cartoon-drop" />
          </g>
        </svg>
      );

    case 'memory-match':
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <g className="cartoon-bob">
            {/* Floating magic cards */}
            <g className="cartoon-drop">
              <rect x="6" y="24" width="15" height="21" rx="4" fill="#FFC857" stroke="#FFFFFF" strokeWidth="1.8" transform="rotate(-14 13 34)" />
              <text x="13" y="38" textAnchor="middle" fontSize="11" fill="#201C2B">★</text>
            </g>
            <g className="cartoon-spark">
              <rect x="59" y="22" width="15" height="21" rx="4" fill="#5CE6D9" stroke="#FFFFFF" strokeWidth="1.8" transform="rotate(14 66 32)" />
              <text x="66" y="36" textAnchor="middle" fontSize="11" fill="#112A27">★</text>
            </g>
            {/* Panda ears */}
            <circle cx="25" cy="28" r="7" fill="#201C2B" />
            <circle cx="55" cy="28" r="7" fill="#201C2B" />
            {/* Panda head */}
            <ellipse cx="40" cy="45" rx="19" ry="17" fill="#FFFFFF" />
            {/* Wizard hat */}
            <path d="M26 30 L40 6 L54 30 Z" fill="#6C4CF1" />
            <ellipse cx="40" cy="30" rx="18" ry="4" fill="#5738DB" />
            <text x="40" y="23" textAnchor="middle" fontSize="9" fill="#FFC857">✦</text>
            {/* Eye patches */}
            <ellipse cx="32" cy="44" rx="5.5" ry="4.5" fill="#201C2B" />
            <ellipse cx="48" cy="44" rx="5.5" ry="4.5" fill="#201C2B" />
            <g className="cartoon-blink">
              <circle cx="32" cy="44" r="2.2" fill="#FFFFFF" />
              <circle cx="48" cy="44" r="2.2" fill="#FFFFFF" />
            </g>
            <ellipse cx="40" cy="51" rx="2.8" ry="2" fill="#201C2B" />
          </g>
        </svg>
      );

    case 'would-you-rather':
    default:
      return (
        <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
          <g className="cartoon-bob">
            {/* Choice bubbles */}
            <g className="cartoon-spark">
              <circle cx="14" cy="22" r="9" fill="#FF6B70" />
              <text x="14" y="26" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FFFFFF">A</text>
            </g>
            <g className="cartoon-drop">
              <circle cx="66" cy="22" r="9" fill="#22C7B8" />
              <text x="66" y="26" textAnchor="middle" fontSize="10" fontWeight="900" fill="#112A27">B</text>
            </g>
            {/* Cute bear ears */}
            <circle cx="24" cy="30" r="7.5" fill="#C47D4B" />
            <circle cx="56" cy="30" r="7.5" fill="#C47D4B" />
            {/* Head */}
            <ellipse cx="40" cy="46" rx="19" ry="17" fill="#D99460" />
            <ellipse cx="40" cy="52" rx="9" ry="6.5" fill="#FBE4CC" />
            <g className="cartoon-blink">
              <g className="cartoon-glance">
                <circle cx="33" cy="43" r="3" fill="#201C2B" />
                <circle cx="47" cy="43" r="3" fill="#201C2B" />
              </g>
            </g>
            <ellipse cx="40" cy="49" rx="3" ry="2.2" fill="#3D2618" />
            <path d="M36 55 Q40 53 44 55" stroke="#3D2618" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          </g>
        </svg>
      );
  }
};

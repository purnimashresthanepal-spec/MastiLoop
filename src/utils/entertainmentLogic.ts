export type WheelDeckId = 'dares' | 'truths' | 'questions' | 'challenges';

export interface WheelDeck {
  id: WheelDeckId;
  label: string;
  description: string;
  items: string[];
}

export const WHEEL_SEGMENT_COLORS = [
  '#6C4CF1',
  '#22C7B8',
  '#FF6B70',
  '#F59E0B',
  '#8B5CF6',
  '#0EA5E9',
  '#EC4899',
  '#10B981',
] as const;

export const MAX_WHEEL_ITEMS = 12;

export const WHEEL_DECKS: readonly WheelDeck[] = [
  {
    id: 'dares',
    label: 'Party Dares',
    description: 'Lighthearted dares safe for voice calls & group chats',
    items: [
      'Sing 1 line of your favorite song',
      'Speak like a news anchor for 20s',
      'Share your funniest recent photo',
      'Do your best movie villain laugh',
      'Compliment everyone in the chat',
      'Talk without using the letter E',
      'Show what is closest to your left hand',
      'Invent a 5-second dance move',
    ],
  },
  {
    id: 'truths',
    label: 'Fun Truths',
    description: 'Warm, funny conversation starters with friends',
    items: [
      'Most replayed song this week?',
      'Strangest food combo you love?',
      'Last thing that made you laugh hard?',
      'Dream trip if tickets were free?',
      'Childhood cartoon you still miss?',
      'Hidden talent nobody expects?',
      'App you open most every day?',
      'One skill you want to learn fast?',
    ],
  },
  {
    id: 'questions',
    label: 'Icebreakers',
    description: 'Keep rooms and late-night hangouts lively',
    items: [
      'Momo or pizza for a whole week?',
      'Mountains sunrise or beach sunset?',
      'Time travel: past or future?',
      'Superpower: flying or invisibility?',
      'Coffee date or midnight street food?',
      'Movie night or live concert?',
      'Rainy reading or sunny road trip?',
      'Texting or surprise voice call?',
    ],
  },
  {
    id: 'challenges',
    label: 'Quick Games',
    description: 'Decide the next mini-match for your group',
    items: [
      'Play World Quiz together',
      'Start Draw & Guess round',
      'Try Two Truths & a Lie',
      'Race in Word Scramble',
      'Solve Emoji Decode',
      'Flip cards in Memory Match',
      'Pick Would You Rather',
      'Host a 2-minute voice chat',
    ],
  },
] as const;

export function normalizeDegrees(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * Given the final CSS rotation of a clockwise-drawn SVG wheel where segment 0
 * starts at 12 o'clock (top pointer), returns the index under the top pointer.
 */
export function resolveWheelWinnerIndex(rotationDeg: number, segmentCount: number): number {
  if (segmentCount <= 0) return 0;
  const slice = 360 / segmentCount;
  const normalized = normalizeDegrees(rotationDeg);
  const pointerAngle = normalizeDegrees(360 - normalized);
  return Math.floor(pointerAngle / slice) % segmentCount;
}

export function computeWheelTargetRotation(
  currentRotationDeg: number,
  winnerIndex: number,
  segmentCount: number,
  extraTurns = 5,
): number {
  const safeCount = Math.max(1, segmentCount);
  const safeWinner = ((winnerIndex % safeCount) + safeCount) % safeCount;
  const slice = 360 / safeCount;
  const targetCenter = safeWinner * slice + slice / 2;
  const desiredNormalized = normalizeDegrees(360 - targetCenter);
  const currentNormalized = normalizeDegrees(currentRotationDeg);
  const delta = normalizeDegrees(desiredNormalized - currentNormalized);
  return currentRotationDeg + Math.max(3, extraTurns) * 360 + delta;
}

export function parseCustomWheelEntry(raw: string): string | null {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  return clean.slice(0, 48);
}

export type PartySoundId =
  | 'drumroll'
  | 'airhorn'
  | 'rimshot'
  | 'fanfare'
  | 'fail'
  | 'applause'
  | 'zap'
  | 'boing'
  | 'coin'
  | 'mystery'
  | 'countdown'
  | 'sparkle';

export interface PartySoundPad {
  id: PartySoundId;
  label: string;
  hint: string;
  accent: string;
  tint: string;
}

export const PARTY_SOUNDS: readonly PartySoundPad[] = [
  { id: 'fanfare', label: 'Fanfare', hint: 'Winner moment', accent: '#6C4CF1', tint: '#F1ECFF' },
  { id: 'airhorn', label: 'Airhorn', hint: 'Hype drop', accent: '#E11D48', tint: '#FFF1F2' },
  { id: 'drumroll', label: 'Drumroll', hint: 'Big reveal', accent: '#D97706', tint: '#FFFBEB' },
  { id: 'rimshot', label: 'Ba-dum-tss', hint: 'Joke punchline', accent: '#0D9488', tint: '#F0FDFA' },
  { id: 'applause', label: 'Applause', hint: 'Crowd cheer', accent: '#2563EB', tint: '#EFF6FF' },
  { id: 'fail', label: 'Sad Horn', hint: 'Playful oops', accent: '#DC2626', tint: '#FEF2F2' },
  { id: 'coin', label: 'Cash Ching', hint: 'Bonus point', accent: '#059669', tint: '#ECFDF5' },
  { id: 'boing', label: 'Boing', hint: 'Funny bounce', accent: '#9333EA', tint: '#FAF5FF' },
  { id: 'zap', label: 'Laser Zap', hint: 'Sci-fi sting', accent: '#0284C7', tint: '#F0F9FF' },
  { id: 'countdown', label: 'Countdown', hint: '3-2-1 start', accent: '#EA580C', tint: '#FFF7ED' },
  { id: 'mystery', label: 'Mystery', hint: 'Plot twist', accent: '#4F46E5', tint: '#EEF2FF' },
  { id: 'sparkle', label: 'Sparkle', hint: 'Sweet glow', accent: '#DB2777', tint: '#FDF2F8' },
] as const;

export type VibeTrackId = 'lofi-sunset' | 'kathmandu-night' | 'neon-drive' | 'calm-rain';

export interface VibeTrack {
  id: VibeTrackId;
  title: string;
  mood: string;
  bpm: number;
  gradient: string;
}

export const VIBE_TRACKS: readonly VibeTrack[] = [
  {
    id: 'lofi-sunset',
    title: 'Lo-Fi Sunset',
    mood: 'Warm chords · Cozy chat',
    bpm: 78,
    gradient: 'from-[#6C4CF1] to-[#A78BFA]',
  },
  {
    id: 'kathmandu-night',
    title: 'Kathmandu Night',
    mood: 'Himalayan chill · Soft pluck',
    bpm: 86,
    gradient: 'from-[#0D9488] to-[#22C7B8]',
  },
  {
    id: 'neon-drive',
    title: 'Neon Drive',
    mood: 'Retro pulse · Game energy',
    bpm: 108,
    gradient: 'from-[#E11D48] to-[#F59E0B]',
  },
  {
    id: 'calm-rain',
    title: 'Calm Rain',
    mood: 'Soft rainfall · Focus room',
    bpm: 64,
    gradient: 'from-[#334155] to-[#0EA5E9]',
  },
] as const;

export interface DailyVibeFortune {
  dateKey: string;
  title: string;
  message: string;
  luckyColorName: string;
  luckyColorHex: string;
  luckyNumber: number;
  mission: string;
  energyScore: number;
}

const FORTUNE_POOL = [
  {
    title: 'Magnetic Energy',
    message: 'An unexpected laugh in chat could turn into your favorite memory of the week.',
    luckyColorName: 'Iris Violet',
    luckyColorHex: '#6C4CF1',
    mission: 'Send a voice note or fun dare to a friend.',
  },
  {
    title: 'Golden Timing',
    message: 'Good vibes are stacked in your favor today—take the lead and start a quick game.',
    luckyColorName: 'Sunburst Gold',
    luckyColorHex: '#F59E0B',
    mission: 'Challenge two friends to World Quiz or Draw & Guess.',
  },
  {
    title: 'Calm & Bright',
    message: 'Slow moments recharge your spark. Pair a chill track with a thoughtful check-in.',
    luckyColorName: 'Fresh Aqua',
    luckyColorHex: '#22C7B8',
    mission: 'Listen to 5 minutes of Vibe Lounge and react to a friend’s story.',
  },
  {
    title: 'Bold Plot Twist',
    message: 'Something playful you try today gets a better response than you expect.',
    luckyColorName: 'Play Coral',
    luckyColorHex: '#FF6B70',
    mission: 'Post a creative photo edit or spin the Party Dares wheel.',
  },
  {
    title: 'Spark Connector',
    message: 'Someone in your circle would love to hear a genuine compliment from you.',
    luckyColorName: 'Emerald Mint',
    luckyColorHex: '#2BAE7B',
    mission: 'Reply to someone’s daily note with a warm message.',
  },
  {
    title: 'Creative Flow',
    message: 'Your imagination is sharp right now—great day for doodles, captions, and wild ideas.',
    luckyColorName: 'Sky Azure',
    luckyColorHex: '#0EA5E9',
    mission: 'Add one custom prompt to your Spin Wheel deck.',
  },
] as const;

export function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getDailyVibeFortune(dateKey: string, userSeed = 'guest'): DailyVibeFortune {
  const hash = hashSeed(`${dateKey}:${userSeed.toLowerCase()}`);
  const picked = FORTUNE_POOL[hash % FORTUNE_POOL.length];
  return {
    dateKey,
    title: picked.title,
    message: picked.message,
    luckyColorName: picked.luckyColorName,
    luckyColorHex: picked.luckyColorHex,
    luckyNumber: (hash % 9) + 1,
    mission: picked.mission,
    energyScore: 76 + (hash % 23),
  };
}

export function rollDiceValues(count: 1 | 2, rng: () => number = Math.random): number[] {
  return Array.from({ length: count }, () => Math.max(1, Math.min(6, Math.floor(rng() * 6) + 1)));
}

export function flipCoinResult(rng: () => number = Math.random): 'Heads' | 'Tails' {
  return rng() < 0.5 ? 'Heads' : 'Tails';
}

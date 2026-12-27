import {
  formatAudioMixTag,
  HIDE_SONG_DETAILS_TOKEN,
  formatLyricsOverlayTag,
  type SongLyricsOverlay,
} from './musicSearch';

export type PhotoFilterId =
  | 'original'
  | 'clarendon'
  | 'golden'
  | 'vivid'
  | 'vintage'
  | 'cool'
  | 'bw'
  | 'fade'
  | 'sunset'
  | 'dreamy';

export type AspectRatioId = 'free' | 'original' | '1:1' | '4:5' | '4:3' | '16:9' | '9:16';

export interface CropRect {
  /** Normalized 0..1 coordinates in rotated/flipped image space */
  x: number;
  y: number;
  w: number;
  h: number;
}

export const FULL_CROP_RECT: CropRect = { x: 0, y: 0, w: 1, h: 1 };

export type PhotoMusicId =
  | 'himalayan-sunrise'
  | 'lofi-chill'
  | 'happy-acoustic'
  | 'midnight-vibes'
  | 'party-bounce'
  | 'dreamy-piano'
  | 'road-trip'
  | 'peaceful-flute';

export interface PhotoFilterPreset {
  id: PhotoFilterId;
  label: string;
  cssFilter: string;
  tintColor?: string;
}

export interface PhotoMusicTrack {
  id: PhotoMusicId;
  title: string;
  mood: string;
  emoji: string;
  bpm: number;
  notes: number[];
  wave: OscillatorType;
}

export type StickerKind = 'emoji' | 'badge';

export type StickerBadgeStyle =
  | 'gradient-purple'
  | 'gradient-sunset'
  | 'gradient-teal'
  | 'neon-dark'
  | 'clean-white'
  | 'glass-pill'
  | 'tag-pink'
  | 'stamp-gold';

export interface StickerBadgePreset {
  id: string;
  label: string;
  emoji?: string;
  style: StickerBadgeStyle;
  defaultRotation?: number;
}

export type StickerCategoryId = 'featured' | 'mood' | 'fun' | 'food' | 'travel';

export interface PlacedSticker {
  id: string;
  emoji: string;
  kind?: StickerKind;
  label?: string;
  badgeStyle?: StickerBadgeStyle;
  /** Normalized 0..1 position */
  x: number;
  y: number;
  /** Display size (emoji px or badge font scale base) */
  size: number;
  /** Rotation in degrees */
  rotation?: number;
}

export interface EditorStroke {
  color: string;
  size: number;
  points: { x: number; y: number }[];
}

export type PhotoTextFontId =
  | 'modern'
  | 'playful'
  | 'handwriting'
  | 'script'
  | 'serif'
  | 'mono';

export interface PhotoTextFontPreset {
  id: PhotoTextFontId;
  label: string;
  cssFamily: string;
  weight: string;
  italic?: boolean;
}

export type TextStyleMode = 'clean' | 'glass' | 'solid' | 'neon' | 'outline';

export interface TextGradientPreset {
  id: string;
  label: string;
  cssGradient: string;
  stops: [string, string];
  accentColor: string;
}

export interface PhotoEditState {
  filterId: PhotoFilterId;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  vignette: number;
  rotationDeg: number;
  flipX: boolean;
  aspectRatio: AspectRatioId;
  cropRect: CropRect;
  overlayText: string;
  textColor: string;
  textGradient: string | null;
  textStyle: TextStyleMode;
  textPosition: 'top' | 'center' | 'bottom';
  textFont: PhotoTextFontId;
  textSize: number;
  /** Normalized 0..1 coordinates on photo */
  textX: number;
  textY: number;
  textBg: boolean;
  stickers: PlacedSticker[];
  strokes: EditorStroke[];
  musicId: PhotoMusicId | null;
  musicLabel?: string | null;
  showMusicDetails?: boolean;
  lyrics?: SongLyricsOverlay | null;
  mediaZoom?: number;
  mediaPanX?: number;
  mediaPanY?: number;
}

export const DEFAULT_PHOTO_EDIT_STATE: PhotoEditState = {
  filterId: 'original',
  brightness: 100,
  contrast: 100,
  saturation: 100,
  warmth: 0,
  vignette: 0,
  rotationDeg: 0,
  flipX: false,
  aspectRatio: 'original',
  cropRect: FULL_CROP_RECT,
  overlayText: '',
  textColor: '#FFFFFF',
  textGradient: null,
  textStyle: 'clean',
  textPosition: 'bottom',
  textFont: 'modern',
  textSize: 28,
  textX: 0.5,
  textY: 0.84,
  textBg: false,
  stickers: [],
  strokes: [],
  musicId: null,
  showMusicDetails: true,
  lyrics: null,
  mediaZoom: 1,
  mediaPanX: 0,
  mediaPanY: 0,
};

export const PHOTO_FILTERS: PhotoFilterPreset[] = [
  { id: 'original', label: 'Original', cssFilter: '' },
  {
    id: 'clarendon',
    label: 'Clarendon',
    cssFilter: 'contrast(1.16) saturate(1.22) brightness(1.04)',
  },
  {
    id: 'golden',
    label: 'Golden',
    cssFilter: 'sepia(0.24) saturate(1.26) brightness(1.08)',
    tintColor: 'rgba(255, 196, 87, 0.10)',
  },
  {
    id: 'vivid',
    label: 'Vivid',
    cssFilter: 'contrast(1.18) saturate(1.42)',
  },
  {
    id: 'vintage',
    label: 'Vintage',
    cssFilter: 'sepia(0.36) contrast(0.95) brightness(1.02) saturate(0.88)',
    tintColor: 'rgba(180, 120, 70, 0.12)',
  },
  {
    id: 'cool',
    label: 'Cool',
    cssFilter: 'contrast(1.08) saturate(1.08) hue-rotate(-10deg)',
    tintColor: 'rgba(66, 153, 225, 0.10)',
  },
  {
    id: 'bw',
    label: 'B&W',
    cssFilter: 'grayscale(1) contrast(1.2) brightness(1.03)',
  },
  {
    id: 'fade',
    label: 'Fade',
    cssFilter: 'contrast(0.86) brightness(1.1) saturate(0.82)',
    tintColor: 'rgba(235, 228, 255, 0.12)',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    cssFilter: 'sepia(0.2) contrast(1.12) saturate(1.34) hue-rotate(-8deg)',
    tintColor: 'rgba(255, 107, 112, 0.14)',
  },
  {
    id: 'dreamy',
    label: 'Dreamy',
    cssFilter: 'brightness(1.1) contrast(0.94) saturate(1.14)',
    tintColor: 'rgba(140, 110, 245, 0.12)',
  },
];

export interface QuickLookPreset {
  id: string;
  label: string;
  tagline: string;
  emoji: string;
  patch: Partial<PhotoEditState>;
}

export const AI_PROMPT_SUGGESTIONS: string[] = [
  'Warm sunset film',
  'Soft dreamy glow',
  'Moody cinematic',
  'Crisp portrait',
  'Editorial B&W',
  'Cozy coffee mood',
];

export const QUICK_LOOK_PRESETS: QuickLookPreset[] = [
  {
    id: 'auto-enhance',
    label: 'Auto Pop',
    tagline: 'Balanced & crisp',
    emoji: '✨',
    patch: { filterId: 'clarendon', brightness: 107, contrast: 112, saturation: 114, warmth: 5, vignette: 6 },
  },
  {
    id: 'golden-hour',
    label: 'Golden',
    tagline: 'Warm sunlit glow',
    emoji: '🌅',
    patch: { filterId: 'golden', brightness: 106, contrast: 108, saturation: 120, warmth: 22, vignette: 12 },
  },
  {
    id: 'cinematic-teal',
    label: 'Cinema',
    tagline: 'Cool moody film',
    emoji: '🎬',
    patch: { filterId: 'cool', brightness: 96, contrast: 122, saturation: 108, warmth: -10, vignette: 26 },
  },
  {
    id: 'seoul-soft',
    label: 'Seoul Soft',
    tagline: 'Airy pastel vibe',
    emoji: '☁️',
    patch: { filterId: 'dreamy', brightness: 113, contrast: 94, saturation: 106, warmth: 8, vignette: 4 },
  },
  {
    id: 'vintage-35mm',
    label: '35mm Film',
    tagline: 'Nostalgic analog',
    emoji: '🎞️',
    patch: { filterId: 'vintage', brightness: 96, contrast: 112, saturation: 86, warmth: 12, vignette: 30 },
  },
  {
    id: 'editorial-bw',
    label: 'Noir B&W',
    tagline: 'High-contrast mono',
    emoji: '🖤',
    patch: { filterId: 'bw', brightness: 102, contrast: 128, saturation: 0, warmth: 0, vignette: 24 },
  },
  {
    id: 'cyber-night',
    label: 'Night Pop',
    tagline: 'Vibrant dusk tone',
    emoji: '🌆',
    patch: { filterId: 'vivid', brightness: 102, contrast: 120, saturation: 132, warmth: -12, vignette: 18 },
  },
  {
    id: 'warm-coffee',
    label: 'Latte',
    tagline: 'Cozy café tones',
    emoji: '☕',
    patch: { filterId: 'fade', brightness: 104, contrast: 100, saturation: 90, warmth: 18, vignette: 14 },
  },
];

export const PHOTO_MUSIC_TRACKS: PhotoMusicTrack[] = [
  {
    id: 'himalayan-sunrise',
    title: 'Himalayan Sunrise',
    mood: 'Calm & bright',
    emoji: '🏔️',
    bpm: 84,
    notes: [261.63, 329.63, 392.0, 523.25, 440.0, 392.0],
    wave: 'sine',
  },
  {
    id: 'lofi-chill',
    title: 'Lo-Fi Chill',
    mood: 'Cozy hangout',
    emoji: '🎧',
    bpm: 78,
    notes: [220.0, 261.63, 329.63, 392.0, 349.23, 293.66],
    wave: 'triangle',
  },
  {
    id: 'happy-acoustic',
    title: 'Happy Acoustic',
    mood: 'Feel-good',
    emoji: '🎸',
    bpm: 106,
    notes: [293.66, 369.99, 440.0, 587.33, 493.88, 440.0],
    wave: 'triangle',
  },
  {
    id: 'midnight-vibes',
    title: 'Midnight Vibes',
    mood: 'Late-night aesthetic',
    emoji: '🌙',
    bpm: 72,
    notes: [196.0, 246.94, 293.66, 369.99, 329.63, 246.94],
    wave: 'sine',
  },
  {
    id: 'party-bounce',
    title: 'Party Bounce',
    mood: 'Upbeat energy',
    emoji: '🎉',
    bpm: 122,
    notes: [329.63, 392.0, 493.88, 523.25, 659.25, 523.25],
    wave: 'triangle',
  },
  {
    id: 'dreamy-piano',
    title: 'Dreamy Piano',
    mood: 'Soft & warm',
    emoji: '🎹',
    bpm: 76,
    notes: [261.63, 293.66, 329.63, 493.88, 440.0, 392.0],
    wave: 'sine',
  },
  {
    id: 'road-trip',
    title: 'Road Trip',
    mood: 'Open highway',
    emoji: '🚗',
    bpm: 112,
    notes: [246.94, 329.63, 392.0, 493.88, 440.0, 392.0],
    wave: 'triangle',
  },
  {
    id: 'peaceful-flute',
    title: 'Peaceful Flute',
    mood: 'Gentle breeze',
    emoji: '🍃',
    bpm: 68,
    notes: [392.0, 440.0, 523.25, 587.33, 523.25, 440.0],
    wave: 'sine',
  },
];

export const FEATURED_BADGE_STICKERS: StickerBadgePreset[] = [
  { id: 'golden-hour', label: 'golden hour', emoji: '✦', style: 'gradient-sunset', defaultRotation: -3 },
  { id: 'soft-life', label: 'soft life', emoji: '☁️', style: 'clean-white', defaultRotation: 2 },
  { id: 'pov', label: 'pov: good times', emoji: '🎬', style: 'glass-pill', defaultRotation: 0 },
  { id: 'main-char', label: 'main character', emoji: '✨', style: 'gradient-purple', defaultRotation: -4 },
  { id: 'chai-chill', label: 'chai & chill', emoji: '☕', style: 'clean-white', defaultRotation: 3 },
  { id: 'weekend-mood', label: 'weekend mood', emoji: '🌿', style: 'glass-pill', defaultRotation: -2 },
  { id: 'live-now', label: 'LIVE', emoji: '●', style: 'neon-dark', defaultRotation: 0 },
  { id: 'nepal-vibes', label: 'nepal vibes', emoji: '📍', style: 'gradient-sunset', defaultRotation: -3 },
  { id: 'on-repeat', label: 'on repeat', emoji: '♪', style: 'gradient-purple', defaultRotation: 2 },
  { id: 'core-memory', label: 'core memory', emoji: '🤍', style: 'clean-white', defaultRotation: -2 },
  { id: 'aesthetic', label: 'aesthetic', emoji: '✧', style: 'tag-pink', defaultRotation: 4 },
  { id: 'night-out', label: 'night out', emoji: '🌙', style: 'neon-dark', defaultRotation: -3 },
  { id: 'shot-phone', label: 'shot on phone', emoji: '◉', style: 'glass-pill', defaultRotation: 0 },
  { id: 'bestie-era', label: 'bestie era', emoji: '🫶', style: 'tag-pink', defaultRotation: -4 },
  { id: 'real-one', label: '100% real', emoji: '⚡', style: 'stamp-gold', defaultRotation: 5 },
  { id: 'little-joys', label: 'little joys', emoji: '🌸', style: 'clean-white', defaultRotation: -3 },
  { id: 'just-vibes', label: 'just vibes', emoji: '🎧', style: 'gradient-teal', defaultRotation: 3 },
  { id: 'date-today', label: 'TODAY', emoji: '📅', style: 'glass-pill', defaultRotation: 0 },
];

export const STICKER_EMOJI_CATEGORIES: Record<Exclude<StickerCategoryId, 'featured'>, string[]> = {
  mood: ['😍', '🥰', '😂', '🤣', '🥹', '😭', '😎', '🤩', '🫶', '❤️', '💖', '💕', '😘', '🤗', '😇', '🥺', '😌', '🫠'],
  fun: ['🔥', '💯', '🎉', '🎊', '🥳', '✨', '💫', '⭐', '💥', '👑', '💎', '🦋', '🎧', '🎶', '📸', '🫶', '🙌', '✌️'],
  food: ['🥟', '🍜', '☕', '🧋', '🍕', '🍔', '🍟', '🍰', '🧁', '🍩', '🍦', '🍓', '🥭', '🥑', '🍿', '🍫', '🍹', '🍵'],
  travel: ['🏔️', '🌅', '🌄', '🌈', '🌸', '🌺', '🍀', '🌿', '🌙', '☀️', '🌊', '🏖️', '✈️', '🚗', '🏍️', '🏕️', '🗺️', '📍'],
};

export const STICKER_CATEGORY_TABS: { id: StickerCategoryId; label: string; emoji: string }[] = [
  { id: 'featured', label: 'New', emoji: '✨' },
  { id: 'mood', label: 'Mood', emoji: '😍' },
  { id: 'fun', label: 'Fun', emoji: '🎉' },
  { id: 'food', label: 'Food', emoji: '🥟' },
  { id: 'travel', label: 'Travel', emoji: '🏔️' },
];

export const STICKER_PALETTE = [
  ...STICKER_EMOJI_CATEGORIES.mood.slice(0, 10),
  ...STICKER_EMOJI_CATEGORIES.fun.slice(0, 10),
];

export interface BadgeVisualTokens {
  cssBackground: string;
  textColor: string;
  borderColor: string;
  canvasStops: [string, string];
}

export function getBadgeVisualTokens(style: StickerBadgeStyle = 'gradient-purple'): BadgeVisualTokens {
  switch (style) {
    case 'gradient-sunset':
      return {
        cssBackground: 'linear-gradient(135deg, #FF7A85 0%, #FFB347 100%)',
        textColor: '#FFFFFF',
        borderColor: 'rgba(255,255,255,0.42)',
        canvasStops: ['#FF7A85', '#FFB347'],
      };
    case 'gradient-teal':
      return {
        cssBackground: 'linear-gradient(135deg, #2DD4BF 0%, #38BDF8 100%)',
        textColor: '#0E1726',
        borderColor: 'rgba(255,255,255,0.55)',
        canvasStops: ['#2DD4BF', '#38BDF8'],
      };
    case 'tag-pink':
      return {
        cssBackground: 'linear-gradient(135deg, #F472B6 0%, #FB7185 100%)',
        textColor: '#FFFFFF',
        borderColor: 'rgba(255,255,255,0.42)',
        canvasStops: ['#F472B6', '#FB7185'],
      };
    case 'stamp-gold':
      return {
        cssBackground: 'linear-gradient(135deg, #BEF264 0%, #A3E635 100%)',
        textColor: '#14111E',
        borderColor: 'rgba(20,17,30,0.18)',
        canvasStops: ['#BEF264', '#A3E635'],
      };
    case 'neon-dark':
      return {
        cssBackground: 'linear-gradient(135deg, rgba(17,13,28,0.92), rgba(34,26,58,0.92))',
        textColor: '#F8FAFC',
        borderColor: 'rgba(45, 212, 191, 0.85)',
        canvasStops: ['#110D1C', '#221A3A'],
      };
    case 'clean-white':
      return {
        cssBackground: 'rgba(255, 250, 242, 0.94)',
        textColor: '#1C1626',
        borderColor: 'rgba(28,22,38,0.1)',
        canvasStops: ['#FFFAF2', '#F5EFE6'],
      };
    case 'glass-pill':
      return {
        cssBackground: 'rgba(18, 13, 30, 0.52)',
        textColor: '#FFFFFF',
        borderColor: 'rgba(255,255,255,0.38)',
        canvasStops: ['rgba(18,13,30,0.65)', 'rgba(42,32,72,0.65)'],
      };
    case 'gradient-purple':
    default:
      return {
        cssBackground: 'linear-gradient(135deg, #8B5CF6 0%, #2DD4BF 100%)',
        textColor: '#FFFFFF',
        borderColor: 'rgba(255,255,255,0.38)',
        canvasStops: ['#8B5CF6', '#2DD4BF'],
      };
  }
}

export function formatStickerBadgeLabel(preset: StickerBadgePreset): string {
  if (preset.id === 'date-today') {
    const now = new Date();
    const month = now.toLocaleString('en-US', { month: 'short' }).toUpperCase();
    return `${month} ${now.getDate()}`;
  }
  return preset.label;
}

export function clampCropRect(rect: CropRect, minSize = 0.16): CropRect {
  const safeW = Math.max(minSize, Math.min(1, Number.isFinite(rect.w) ? rect.w : 1));
  const safeH = Math.max(minSize, Math.min(1, Number.isFinite(rect.h) ? rect.h : 1));
  const safeX = Math.max(0, Math.min(1 - safeW, Number.isFinite(rect.x) ? rect.x : 0));
  const safeY = Math.max(0, Math.min(1 - safeH, Number.isFinite(rect.y) ? rect.y : 0));
  return {
    x: Number(safeX.toFixed(4)),
    y: Number(safeY.toFixed(4)),
    w: Number(safeW.toFixed(4)),
    h: Number(safeH.toFixed(4)),
  };
}

export function computeAspectCropRect(
  naturalW: number,
  naturalH: number,
  ratioId: AspectRatioId,
): CropRect {
  if (ratioId === 'original' || ratioId === 'free' || naturalW <= 0 || naturalH <= 0) {
    return FULL_CROP_RECT;
  }
  const targetRatio =
    ratioId === '1:1'
      ? 1
      : ratioId === '4:5'
        ? 4 / 5
        : ratioId === '4:3'
          ? 4 / 3
          : ratioId === '16:9'
            ? 16 / 9
            : ratioId === '9:16'
              ? 9 / 16
              : naturalW / naturalH;
  const currentRatio = naturalW / naturalH;
  if (currentRatio > targetRatio) {
    const w = targetRatio / currentRatio;
    return clampCropRect({ x: (1 - w) / 2, y: 0, w, h: 1 });
  }
  const h = currentRatio / targetRatio;
  return clampCropRect({ x: 0, y: (1 - h) / 2, w: 1, h });
}

export function isCropModified(rect: CropRect): boolean {
  return rect.x > 0.005 || rect.y > 0.005 || rect.w < 0.995 || rect.h < 0.995;
}

export const TEXT_COLOR_SWATCHES = [
  '#FFFFFF',
  '#FFF6E5',
  '#16121F',
  '#C4B5FD',
  '#8B5CF6',
  '#2DD4BF',
  '#38BDF8',
  '#FF7A85',
  '#FB7185',
  '#FBBF24',
  '#FDBA74',
  '#A3E635',
];

export const TEXT_GRADIENTS: TextGradientPreset[] = [
  {
    id: 'aurora',
    label: 'Aura',
    cssGradient: 'linear-gradient(135deg, #A78BFA 0%, #2DD4BF 100%)',
    stops: ['#A78BFA', '#2DD4BF'],
    accentColor: '#A78BFA',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    cssGradient: 'linear-gradient(135deg, #FF7A85 0%, #FBBF24 100%)',
    stops: ['#FF7A85', '#FBBF24'],
    accentColor: '#FF7A85',
  },
  {
    id: 'peach',
    label: 'Peach',
    cssGradient: 'linear-gradient(135deg, #FB7185 0%, #FDBA74 100%)',
    stops: ['#FB7185', '#FDBA74'],
    accentColor: '#FB7185',
  },
  {
    id: 'ocean',
    label: 'Ocean',
    cssGradient: 'linear-gradient(135deg, #38BDF8 0%, #818CF8 100%)',
    stops: ['#38BDF8', '#818CF8'],
    accentColor: '#38BDF8',
  },
  {
    id: 'berry',
    label: 'Berry',
    cssGradient: 'linear-gradient(135deg, #F472B6 0%, #A855F7 100%)',
    stops: ['#F472B6', '#A855F7'],
    accentColor: '#F472B6',
  },
];

export const TEXT_STYLE_MODES: { id: TextStyleMode; label: string }[] = [
  { id: 'clean', label: 'Clean' },
  { id: 'glass', label: 'Glass' },
  { id: 'solid', label: 'Pill' },
  { id: 'neon', label: 'Neon' },
  { id: 'outline', label: 'Outline' },
];

export function getTextGradientById(id: string | null | undefined): TextGradientPreset | null {
  if (!id) return null;
  return TEXT_GRADIENTS.find((g) => g.id === id) || null;
}

export function isDarkHexColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 95;
}

export const ASPECT_RATIO_OPTIONS: { id: AspectRatioId; label: string }[] = [
  { id: 'free', label: 'Free' },
  { id: 'original', label: 'Original' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
  { id: '4:3', label: '4:3' },
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16' },
];

export const PHOTO_TEXT_FONTS: PhotoTextFontPreset[] = [
  {
    id: 'modern',
    label: 'Modern',
    cssFamily: '"Poppins", "Plus Jakarta Sans", sans-serif',
    weight: '700',
  },
  {
    id: 'playful',
    label: 'Playful',
    cssFamily: '"Fredoka", "Poppins", sans-serif',
    weight: '700',
  },
  {
    id: 'handwriting',
    label: 'Hand',
    cssFamily: '"Caveat", cursive',
    weight: '700',
  },
  {
    id: 'script',
    label: 'Script',
    cssFamily: '"Pacifico", cursive',
    weight: '400',
  },
  {
    id: 'serif',
    label: 'Serif',
    cssFamily: '"Playfair Display", Georgia, serif',
    weight: '700',
    italic: true,
  },
  {
    id: 'mono',
    label: 'Mono',
    cssFamily: '"Space Mono", monospace',
    weight: '700',
  },
];

export function getTextFontById(id: PhotoTextFontId | null | undefined): PhotoTextFontPreset {
  return PHOTO_TEXT_FONTS.find((f) => f.id === id) || PHOTO_TEXT_FONTS[0];
}

export function clampTextPosition(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.max(0.06, Math.min(0.94, Number.isFinite(x) ? x : 0.5)),
    y: Math.max(0.08, Math.min(0.92, Number.isFinite(y) ? y : 0.84)),
  };
}

export const TEXT_SIZE_MIN = 12;
export const TEXT_SIZE_MAX = 96;
export const STICKER_SIZE_MIN = 16;
export const STICKER_SIZE_MAX = 140;

export function getPointerDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function isTapGesture(dx: number, dy: number, thresholdPx = 8): boolean {
  return Math.hypot(dx, dy) <= thresholdPx;
}

export function clampPinchSize(
  initialSize: number,
  initialDistance: number,
  currentDistance: number,
  min = TEXT_SIZE_MIN,
  max = TEXT_SIZE_MAX,
): number {
  if (!Number.isFinite(initialSize) || !Number.isFinite(initialDistance) || initialDistance <= 0) {
    return Math.max(min, Math.min(max, Math.round(Number.isFinite(initialSize) ? initialSize : min)));
  }
  if (!Number.isFinite(currentDistance) || currentDistance <= 0) {
    return Math.max(min, Math.min(max, Math.round(initialSize)));
  }
  const scaled = Math.round(initialSize * (currentDistance / initialDistance));
  return Math.max(min, Math.min(max, scaled));
}

export function getMusicTrackById(id: PhotoMusicId | null | undefined): PhotoMusicTrack | null {
  if (!id) return null;
  return PHOTO_MUSIC_TRACKS.find((t) => t.id === id) || null;
}

export function buildCssFilterString(state: Pick<PhotoEditState, 'filterId' | 'brightness' | 'contrast' | 'saturation'>): string {
  const preset = PHOTO_FILTERS.find((f) => f.id === state.filterId);
  const parts: string[] = [];
  if (preset?.cssFilter) {
    parts.push(preset.cssFilter);
  }
  if (state.brightness !== 100) {
    parts.push(`brightness(${(state.brightness / 100).toFixed(2)})`);
  }
  if (state.contrast !== 100) {
    parts.push(`contrast(${(state.contrast / 100).toFixed(2)})`);
  }
  if (state.saturation !== 100) {
    parts.push(`saturate(${(state.saturation / 100).toFixed(2)})`);
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

export function appendMusicTagToCaption(caption: string, musicId: PhotoMusicId | null): string {
  const track = getMusicTrackById(musicId);
  const trimmed = caption.trim();
  if (!track) return trimmed;
  const tag = `♪ ${track.title}`;
  if (trimmed.includes(tag)) return trimmed;
  return trimmed ? `${trimmed} · ${tag}` : tag;
}

export function appendCustomMusicTagToCaption(
  caption: string,
  musicId: PhotoMusicId | null | undefined,
  musicLabel?: string | null,
  options?: {
    showMusicDetails?: boolean;
    lyrics?: SongLyricsOverlay | null;
    videoVolume?: number;
    musicVolume?: number;
    maxLength?: number;
  },
): string {
  const cleanLabel = (musicLabel || '').trim();
  const track = cleanLabel ? null : getMusicTrackById(musicId ?? null);
  const effectiveLabel = cleanLabel || track?.title || '';
  const maxLen = options?.maxLength ?? 500;
  let result = caption.trim();

  const audioMixTag = formatAudioMixTag(
    options?.videoVolume,
    effectiveLabel ? options?.musicVolume : 100,
  );

  if (!effectiveLabel) {
    if (audioMixTag && result.length + (result ? 1 : 0) + audioMixTag.length <= maxLen) {
      return result ? `${result} ${audioMixTag}` : audioMixTag;
    }
    return result;
  }

  const tag = `♪ ${effectiveLabel}`;
  if (!result.includes(tag)) {
    result = result ? `${result} · ${tag}` : tag;
  }

  const metaParts: string[] = [];
  if (options?.showMusicDetails === false) {
    metaParts.push(HIDE_SONG_DETAILS_TOKEN);
  }
  if (audioMixTag) {
    metaParts.push(audioMixTag);
  }
  const lyricsTag = formatLyricsOverlayTag(options?.lyrics);
  if (lyricsTag) {
    metaParts.push(lyricsTag);
  }

  if (metaParts.length > 0) {
    const suffix = metaParts.join(' ');
    if (result.length + 1 + suffix.length <= maxLen) {
      result = `${result} ${suffix}`;
    } else {
      for (const part of metaParts) {
        if (result.length + 1 + part.length <= maxLen) {
          result = `${result} ${part}`;
        }
      }
    }
  }

  return result;
}

export async function renderEditedPhotoToResult(params: {
  sourceDataUrl: string;
  editState: PhotoEditState;
  maxDimension?: number;
}): Promise<{ blob: Blob; previewDataUrl: string; width: number; height: number }> {
  const maxDim = params.maxDimension ?? 1280;
  const { editState } = params;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load photo for editing.'));
    el.src = params.sourceDataUrl;
  });

  const rotated90 = Math.abs(editState.rotationDeg % 180) === 90;
  const fullW = rotated90 ? img.naturalHeight : img.naturalWidth;
  const fullH = rotated90 ? img.naturalWidth : img.naturalHeight;

  // Step 1: Render rotated/flipped FULL source image onto an offscreen canvas
  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = fullW;
  fullCanvas.height = fullH;
  const fCtx = fullCanvas.getContext('2d');
  if (!fCtx) throw new Error('Canvas unavailable.');

  fCtx.save();
  fCtx.translate(fullW / 2, fullH / 2);
  if (editState.flipX) fCtx.scale(-1, 1);
  fCtx.rotate((editState.rotationDeg * Math.PI) / 180);
  fCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2, img.naturalWidth, img.naturalHeight);
  fCtx.restore();

  // Determine exact crop rectangle in rotated/flipped coordinate space
  const safeCrop = isCropModified(editState.cropRect)
    ? clampCropRect(editState.cropRect)
    : computeAspectCropRect(fullW, fullH, editState.aspectRatio);

  const srcX = Math.round(safeCrop.x * fullW);
  const srcY = Math.round(safeCrop.y * fullH);
  const srcW = Math.max(1, Math.round(safeCrop.w * fullW));
  const srcH = Math.max(1, Math.round(safeCrop.h * fullH));

  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  // Step 2: Slice cropped area onto baseCanvas
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = outW;
  baseCanvas.height = outH;
  const bCtx = baseCanvas.getContext('2d');
  if (!bCtx) throw new Error('Canvas unavailable.');
  bCtx.drawImage(fullCanvas, srcX, srcY, srcW, srcH, 0, 0, outW, outH);

  // Step 2: Apply filter + adjustments + tint + vignette + doodles + stickers + text
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');

  const zoom = Math.max(0.6, Math.min(4, Number.isFinite(editState.mediaZoom) ? (editState.mediaZoom as number) : 1));
  const panX = Number.isFinite(editState.mediaPanX) ? (editState.mediaPanX as number) : 0;
  const panY = Number.isFinite(editState.mediaPanY) ? (editState.mediaPanY as number) : 0;

  const cssFilter = buildCssFilterString(editState);
  ctx.filter = cssFilter;
  if (Math.abs(zoom - 1) > 0.01 || Math.abs(panX) > 0.002 || Math.abs(panY) > 0.002) {
    ctx.save();
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, outW, outH);
    ctx.translate(outW / 2 + panX * outW, outH / 2 + panY * outH);
    ctx.scale(zoom, zoom);
    ctx.drawImage(baseCanvas, -outW / 2, -outH / 2, outW, outH);
    ctx.restore();
  } else {
    ctx.drawImage(baseCanvas, 0, 0);
  }
  ctx.filter = 'none';

  const preset = PHOTO_FILTERS.find((f) => f.id === editState.filterId);
  if (preset?.tintColor) {
    ctx.fillStyle = preset.tintColor;
    ctx.fillRect(0, 0, outW, outH);
  }

  if (editState.warmth !== 0) {
    const alpha = Math.min(0.28, Math.abs(editState.warmth) / 120);
    ctx.fillStyle =
      editState.warmth > 0
        ? `rgba(255, 168, 76, ${alpha})`
        : `rgba(76, 165, 255, ${alpha})`;
    ctx.fillRect(0, 0, outW, outH);
  }

  if (editState.vignette > 0) {
    const grad = ctx.createRadialGradient(
      outW / 2,
      outH / 2,
      Math.min(outW, outH) * 0.3,
      outW / 2,
      outH / 2,
      Math.max(outW, outH) * 0.72,
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(12,8,24,${Math.min(0.72, editState.vignette / 85)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outW, outH);
  }

  // Freehand doodle strokes
  for (const stroke of editState.strokes) {
    if (stroke.points.length < 2) continue;
    ctx.save();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = Math.max(2, stroke.size * (outW / 400));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    stroke.points.forEach((pt, idx) => {
      const px = pt.x * outW;
      const py = pt.y * outH;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();
  }

  // Stickers (Emoji + FB-style graphic badges with rotation & scale)
  for (const sticker of editState.stickers) {
    ctx.save();
    const px = sticker.x * outW;
    const py = sticker.y * outH;
    ctx.translate(px, py);
    if (sticker.rotation) {
      ctx.rotate((sticker.rotation * Math.PI) / 180);
    }

    if (sticker.kind === 'badge' && sticker.label) {
      const tokens = getBadgeVisualTokens(sticker.badgeStyle);
      const fontSize = Math.max(14, Math.round((sticker.size / 360) * outW));
      ctx.font = `800 ${fontSize}px "Poppins", "Plus Jakarta Sans", sans-serif`;
      const text = sticker.emoji ? `${sticker.emoji}  ${sticker.label}` : sticker.label;
      const textW = ctx.measureText(text).width;
      const padX = Math.round(fontSize * 0.72);
      const padY = Math.round(fontSize * 0.42);
      const boxW = textW + padX * 2;
      const boxH = fontSize + padY * 2;
      const radius = Math.round(boxH * 0.42);

      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = Math.max(6, fontSize * 0.35);
      ctx.shadowOffsetY = Math.max(2, fontSize * 0.08);

      const grad = ctx.createLinearGradient(-boxW / 2, -boxH / 2, boxW / 2, boxH / 2);
      grad.addColorStop(0, tokens.canvasStops[0]);
      grad.addColorStop(1, tokens.canvasStops[1]);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, radius);
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = tokens.borderColor;
      ctx.lineWidth = Math.max(1.5, fontSize * 0.08);
      ctx.stroke();

      ctx.fillStyle = tokens.textColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 0, 1);
    } else {
      const fontSize = Math.round(sticker.size * (outW / 360));
      ctx.font = `${fontSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sticker.emoji, 0, 0);
    }
    ctx.restore();
  }

  // Overlay text (supports solid colors, gradients, and modern styles: clean/glass/solid/neon/outline)
  const cleanText = editState.overlayText.trim().slice(0, 48);
  if (cleanText) {
    ctx.save();
    const fontPreset = getTextFontById(editState.textFont);
    const fontSize = Math.max(16, Math.round((editState.textSize / 380) * outW));
    const fontStyle = fontPreset.italic ? 'italic ' : '';
    ctx.font = `${fontStyle}${fontPreset.weight} ${fontSize}px ${fontPreset.cssFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pos = clampTextPosition(editState.textX, editState.textY);
    const xPos = pos.x * outW;
    const yPos = pos.y * outH;
    const maxTextW = outW * 0.88;
    const measured = Math.min(maxTextW, ctx.measureText(cleanText).width);
    const styleMode: TextStyleMode = editState.textStyle || (editState.textBg ? 'glass' : 'clean');
    const gradientPreset = getTextGradientById(editState.textGradient);
    const darkFg = isDarkHexColor(editState.textColor);

    if (styleMode === 'glass' || styleMode === 'solid') {
      const padX = Math.round(fontSize * 0.52);
      const padY = Math.round(fontSize * 0.3);
      const boxW = measured + padX * 2;
      const boxH = fontSize + padY * 2;
      const radius = Math.round(fontSize * 0.42);
      if (styleMode === 'solid') {
        ctx.fillStyle = gradientPreset
          ? 'rgba(18, 13, 30, 0.92)'
          : darkFg
            ? 'rgba(255, 250, 242, 0.96)'
            : 'rgba(18, 13, 30, 0.92)';
      } else {
        ctx.fillStyle = darkFg ? 'rgba(255, 255, 255, 0.72)' : 'rgba(18, 13, 30, 0.54)';
      }
      ctx.beginPath();
      ctx.roundRect(xPos - boxW / 2, yPos - boxH / 2, boxW, boxH, radius);
      ctx.fill();
      if (styleMode === 'glass') {
        ctx.strokeStyle = darkFg ? 'rgba(22, 18, 31, 0.16)' : 'rgba(255, 255, 255, 0.34)';
        ctx.lineWidth = Math.max(1.5, fontSize * 0.045);
        ctx.stroke();
      }
    } else if (styleMode === 'neon') {
      const glowColor = gradientPreset ? gradientPreset.accentColor : darkFg ? '#8B5CF6' : editState.textColor;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = Math.max(12, fontSize * 0.55);
    } else if (styleMode === 'outline') {
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3, fontSize * 0.16);
      ctx.strokeStyle = darkFg ? '#FFFFFF' : '#120E1D';
      ctx.strokeText(cleanText, xPos, yPos, maxTextW);
    } else {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
      ctx.shadowBlur = Math.max(4, fontSize * 0.28);
      ctx.shadowOffsetY = Math.max(1, fontSize * 0.05);
    }

    if (gradientPreset) {
      const textGrad = ctx.createLinearGradient(xPos - measured / 2, yPos - fontSize / 2, xPos + measured / 2, yPos + fontSize / 2);
      textGrad.addColorStop(0, gradientPreset.stops[0]);
      textGrad.addColorStop(1, gradientPreset.stops[1]);
      ctx.fillStyle = textGrad;
    } else {
      ctx.fillStyle = editState.textColor;
    }
    ctx.fillText(cleanText, xPos, yPos, maxTextW);
    ctx.restore();
  }

  // Song lyrics overlay baked onto photo when enabled
  if (editState.lyrics?.text?.trim()) {
    const lyr = editState.lyrics;
    const lines = lyr.text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 4);
    if (lines.length > 0) {
      ctx.save();
      const fontSize = Math.max(14, Math.round((lyr.size / 380) * outW));
      ctx.font = `700 ${fontSize}px "Poppins", "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const lineH = Math.round(fontSize * 1.32);
      const pos = clampTextPosition(lyr.x, lyr.y);
      const cx = pos.x * outW;
      const cy = pos.y * outH;
      const maxLineW = Math.min(outW * 0.86, Math.max(...lines.map((l) => ctx.measureText(l).width)));
      const boxW = maxLineW + Math.round(fontSize * 1.1);
      const boxH = lines.length * lineH + Math.round(fontSize * 0.65);

      if (lyr.style === 'glass' || lyr.style === 'pill') {
        ctx.fillStyle = lyr.style === 'pill' ? 'rgba(18, 13, 30, 0.9)' : 'rgba(18, 13, 30, 0.56)';
        ctx.beginPath();
        ctx.roundRect(cx - boxW / 2, cy - boxH / 2, boxW, boxH, Math.round(fontSize * 0.6));
        ctx.fill();
        if (lyr.style === 'glass') {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
          ctx.lineWidth = Math.max(1, fontSize * 0.05);
          ctx.stroke();
        }
      } else if (lyr.style === 'outline') {
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(3, fontSize * 0.18);
        ctx.strokeStyle = '#120E1D';
      } else {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = Math.max(5, fontSize * 0.3);
        ctx.shadowOffsetY = Math.max(1, fontSize * 0.06);
      }

      ctx.fillStyle = '#FFFFFF';
      const startY = cy - ((lines.length - 1) * lineH) / 2;
      lines.forEach((line, i) => {
        const yPos = startY + i * lineH;
        if (lyr.style === 'outline') {
          ctx.strokeText(line, cx, yPos, outW * 0.86);
        }
        ctx.fillText(line, cx, yPos, outW * 0.86);
      });
      ctx.restore();
    }
  }

  // Subtle music badge baked cleanly onto top-left corner when music attached & details visible
  const track = getMusicTrackById(editState.musicId);
  const badgeTitle = (editState.musicLabel || '').trim() || track?.title || '';
  if (badgeTitle && editState.showMusicDetails !== false) {
    ctx.save();
    const pillH = Math.max(28, Math.round(outH * 0.055));
    const fontSize = Math.max(12, Math.round(pillH * 0.46));
    ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
    const rawLabel = `♪ ${badgeTitle}`;
    const maxBadgeW = Math.round(outW * 0.78);
    const padX = Math.round(pillH * 0.48);
    let label = rawLabel;
    while (label.length > 6 && ctx.measureText(label).width + padX * 2 > maxBadgeW) {
      label = `${label.slice(0, -2)}…`;
    }
    const textW = ctx.measureText(label).width;
    const x = Math.round(outW * 0.04);
    const y = Math.round(outH * 0.04);
    const w = Math.min(maxBadgeW, textW + padX * 2);
    ctx.fillStyle = 'rgba(20, 15, 38, 0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, pillH, pillH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = Math.max(1, Math.round(pillH * 0.04));
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + padX, y + pillH / 2 + 0.5, maxBadgeW - padX * 2);
    ctx.restore();
  }

  const previewDataUrl = outCanvas.toDataURL('image/jpeg', 0.86);
  const commaIdx = previewDataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? previewDataUrl.slice(commaIdx + 1) : '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'image/jpeg' });
  return { blob, previewDataUrl, width: outW, height: outH };
}

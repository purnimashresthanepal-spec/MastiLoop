export interface CollageSlotRect {
  /** Normalized 0..1 coordinates inside the 9:16 story canvas */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CollageLayoutDef {
  id: string;
  label: string;
  minPhotos: number;
  maxPhotos: number;
  slots: CollageSlotRect[];
}

export interface CollageSlotTransform {
  /** Zoom multiplier (1 = fill frame tightly) */
  scale: number;
  /** Pan offset as fraction of slot width (-1..1 range clamped cleanly) */
  offsetX: number;
  /** Pan offset as fraction of slot height (-1..1 range clamped cleanly) */
  offsetY: number;
}

export const DEFAULT_SLOT_TRANSFORM: CollageSlotTransform = {
  scale: 1,
  offsetX: 0,
  offsetY: 0,
};

export const MAX_STORY_COLLAGE_PHOTOS = 6;
export const COLLAGE_CANVAS_WIDTH = 1080;
export const COLLAGE_CANVAS_HEIGHT = 1920;

export const COLLAGE_LAYOUTS: CollageLayoutDef[] = [
  // 2 photos
  {
    id: '2-stack',
    label: 'Top / Bottom',
    minPhotos: 2,
    maxPhotos: 2,
    slots: [
      { x: 0, y: 0, w: 1, h: 0.5 },
      { x: 0, y: 0.5, w: 1, h: 0.5 },
    ],
  },
  {
    id: '2-split',
    label: 'Side / Side',
    minPhotos: 2,
    maxPhotos: 2,
    slots: [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 },
    ],
  },
  // 3 photos
  {
    id: '3-top-hero',
    label: '1 + 2',
    minPhotos: 3,
    maxPhotos: 3,
    slots: [
      { x: 0, y: 0, w: 1, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ],
  },
  {
    id: '3-bottom-hero',
    label: '2 + 1',
    minPhotos: 3,
    maxPhotos: 3,
    slots: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 1, h: 0.5 },
    ],
  },
  {
    id: '3-rows',
    label: '3 Rows',
    minPhotos: 3,
    maxPhotos: 3,
    slots: [
      { x: 0, y: 0, w: 1, h: 1 / 3 },
      { x: 0, y: 1 / 3, w: 1, h: 1 / 3 },
      { x: 0, y: 2 / 3, w: 1, h: 1 / 3 },
    ],
  },
  // 4 photos
  {
    id: '4-grid',
    label: '2×2',
    minPhotos: 4,
    maxPhotos: 4,
    slots: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ],
  },
  {
    id: '4-hero',
    label: '1 + 3',
    minPhotos: 4,
    maxPhotos: 4,
    slots: [
      { x: 0, y: 0, w: 1, h: 0.56 },
      { x: 0, y: 0.56, w: 1 / 3, h: 0.44 },
      { x: 1 / 3, y: 0.56, w: 1 / 3, h: 0.44 },
      { x: 2 / 3, y: 0.56, w: 1 / 3, h: 0.44 },
    ],
  },
  // 5 photos
  {
    id: '5-grid',
    label: '2 + 3',
    minPhotos: 5,
    maxPhotos: 5,
    slots: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 1 / 3, h: 0.5 },
      { x: 1 / 3, y: 0.5, w: 1 / 3, h: 0.5 },
      { x: 2 / 3, y: 0.5, w: 1 / 3, h: 0.5 },
    ],
  },
  {
    id: '5-hero',
    label: '1 + 2×2',
    minPhotos: 5,
    maxPhotos: 5,
    slots: [
      { x: 0, y: 0, w: 1, h: 0.38 },
      { x: 0, y: 0.38, w: 0.5, h: 0.31 },
      { x: 0.5, y: 0.38, w: 0.5, h: 0.31 },
      { x: 0, y: 0.69, w: 0.5, h: 0.31 },
      { x: 0.5, y: 0.69, w: 0.5, h: 0.31 },
    ],
  },
  // 6 photos
  {
    id: '6-grid',
    label: '2×3',
    minPhotos: 6,
    maxPhotos: 6,
    slots: [
      { x: 0, y: 0, w: 0.5, h: 1 / 3 },
      { x: 0.5, y: 0, w: 0.5, h: 1 / 3 },
      { x: 0, y: 1 / 3, w: 0.5, h: 1 / 3 },
      { x: 0.5, y: 1 / 3, w: 0.5, h: 1 / 3 },
      { x: 0, y: 2 / 3, w: 0.5, h: 1 / 3 },
      { x: 0.5, y: 2 / 3, w: 0.5, h: 1 / 3 },
    ],
  },
];

export function getLayoutsForPhotoCount(count: number): CollageLayoutDef[] {
  const clamped = Math.max(2, Math.min(MAX_STORY_COLLAGE_PHOTOS, count));
  const matches = COLLAGE_LAYOUTS.filter(
    (layout) => clamped >= layout.minPhotos && clamped <= layout.maxPhotos,
  );
  return matches.length > 0 ? matches : [COLLAGE_LAYOUTS[0]];
}

export function clampSlotTransform(
  transform: CollageSlotTransform,
): CollageSlotTransform {
  const scale = Number.isFinite(transform.scale)
    ? Math.max(0.6, Math.min(4, transform.scale))
    : 1;
  // Allow generous pan inside the cell so finger dragging feels responsive at any zoom
  const maxOffset = Math.max(0.45, scale * 0.55);
  const offsetX = Number.isFinite(transform.offsetX)
    ? Math.max(-maxOffset, Math.min(maxOffset, transform.offsetX))
    : 0;
  const offsetY = Number.isFinite(transform.offsetY)
    ? Math.max(-maxOffset, Math.min(maxOffset, transform.offsetY))
    : 0;
  return { scale, offsetX, offsetY };
}

/**
 * Computes drawImage target rectangle inside a pixel cell so the image covers
 * the cell at scale=1 and responds smoothly to pan (offsetX/Y) and zoom (scale).
 */
export function computeSlotImageDrawRect(params: {
  slotW: number;
  slotH: number;
  naturalW: number;
  naturalH: number;
  transform: CollageSlotTransform;
}): { dx: number; dy: number; dw: number; dh: number } {
  const { slotW, slotH, naturalW, naturalH } = params;
  const t = clampSlotTransform(params.transform);
  const safeNatW = Math.max(1, naturalW);
  const safeNatH = Math.max(1, naturalH);
  const coverScale = Math.max(slotW / safeNatW, slotH / safeNatH);
  const dw = safeNatW * coverScale * t.scale;
  const dh = safeNatH * coverScale * t.scale;
  const dx = (slotW - dw) / 2 + t.offsetX * slotW;
  const dy = (slotH - dh) / 2 + t.offsetY * slotH;
  return { dx, dy, dw, dh };
}

export interface FreeformPhotoTransform {
  /** Normalized horizontal center inside the 9:16 canvas (0..1) */
  x: number;
  /** Normalized vertical center inside the 9:16 canvas (0..1) */
  y: number;
  /** Card width as fraction of canvas width (0.24..1.2) */
  scale: number;
  /** Rotation in degrees (-180..180) */
  rotation: number;
  /** Stacking layer order */
  zIndex: number;
}

export interface CollageBackgroundOption {
  id: string;
  label: string;
  kind: 'solid' | 'gradient';
  /** CSS background string */
  css: string;
  /** Hex color(s) used for canvas drawing */
  colors: string[];
}

export const COLLAGE_BACKGROUNDS: CollageBackgroundOption[] = [
  // Solids
  { id: 'dark', label: 'Dark', kind: 'solid', css: '#0B0914', colors: ['#0B0914'] },
  { id: 'white', label: 'White', kind: 'solid', css: '#FFFFFF', colors: ['#FFFFFF'] },
  { id: 'lavender', label: 'Soft Lavender', kind: 'solid', css: '#EAE4FF', colors: ['#EAE4FF'] },
  { id: 'purple', label: 'Masti Purple', kind: 'solid', css: '#6C4CF1', colors: ['#6C4CF1'] },
  { id: 'rose', label: 'Rose', kind: 'solid', css: '#FF4D79', colors: ['#FF4D79'] },
  { id: 'sunset', label: 'Peach', kind: 'solid', css: '#FF7A3D', colors: ['#FF7A3D'] },
  { id: 'amber', label: 'Gold', kind: 'solid', css: '#F5B700', colors: ['#F5B700'] },
  { id: 'mint', label: 'Mint', kind: 'solid', css: '#1EC99E', colors: ['#1EC99E'] },
  { id: 'sky', label: 'Sky', kind: 'solid', css: '#259BFF', colors: ['#259BFF'] },
  { id: 'blush', label: 'Blush', kind: 'solid', css: '#FFE1EA', colors: ['#FFE1EA'] },
  { id: 'sage', label: 'Sage', kind: 'solid', css: '#CFE3D7', colors: ['#CFE3D7'] },
  { id: 'espresso', label: 'Espresso', kind: 'solid', css: '#241914', colors: ['#241914'] },
  // Gradients
  {
    id: 'grad-masti',
    label: 'Masti Glow',
    kind: 'gradient',
    css: 'linear-gradient(155deg, #6C4CF1 0%, #EC4899 100%)',
    colors: ['#6C4CF1', '#EC4899'],
  },
  {
    id: 'grad-sunset',
    label: 'Sunset',
    kind: 'gradient',
    css: 'linear-gradient(155deg, #FF5E62 0%, #FF9966 100%)',
    colors: ['#FF5E62', '#FF9966'],
  },
  {
    id: 'grad-ocean',
    label: 'Ocean',
    kind: 'gradient',
    css: 'linear-gradient(155deg, #1E6FA8 0%, #45D4C8 100%)',
    colors: ['#1E6FA8', '#45D4C8'],
  },
  {
    id: 'grad-berry',
    label: 'Berry',
    kind: 'gradient',
    css: 'linear-gradient(155deg, #651FFF 0%, #E040FB 100%)',
    colors: ['#651FFF', '#E040FB'],
  },
  {
    id: 'grad-forest',
    label: 'Forest',
    kind: 'gradient',
    css: 'linear-gradient(155deg, #134E5E 0%, #71B280 100%)',
    colors: ['#134E5E', '#71B280'],
  },
  {
    id: 'grad-midnight',
    label: 'Midnight',
    kind: 'gradient',
    css: 'linear-gradient(160deg, #0F0C29 0%, #302B63 55%, #24243E 100%)',
    colors: ['#0F0C29', '#302B63', '#24243E'],
  },
];

export function clampFreeformTransform(
  t: FreeformPhotoTransform,
): FreeformPhotoTransform {
  const x = Number.isFinite(t.x) ? Math.max(0.05, Math.min(0.95, t.x)) : 0.5;
  const y = Number.isFinite(t.y) ? Math.max(0.05, Math.min(0.95, t.y)) : 0.5;
  const scale = Number.isFinite(t.scale) ? Math.max(0.24, Math.min(1.25, t.scale)) : 0.56;
  let rotation = Number.isFinite(t.rotation) ? t.rotation : 0;
  while (rotation > 180) rotation -= 360;
  while (rotation < -180) rotation += 360;
  const zIndex = Number.isFinite(t.zIndex) ? Math.max(1, Math.round(t.zIndex)) : 1;
  return { x, y, scale, rotation, zIndex };
}

export function getDefaultFreeformTransform(
  index: number,
  total: number,
): FreeformPhotoTransform {
  const presets: Record<number, Array<Omit<FreeformPhotoTransform, 'zIndex'>>> = {
    1: [{ x: 0.5, y: 0.5, scale: 0.72, rotation: 0 }],
    2: [
      { x: 0.37, y: 0.34, scale: 0.62, rotation: -5 },
      { x: 0.63, y: 0.64, scale: 0.62, rotation: 5 },
    ],
    3: [
      { x: 0.34, y: 0.27, scale: 0.54, rotation: -6 },
      { x: 0.66, y: 0.49, scale: 0.54, rotation: 6 },
      { x: 0.38, y: 0.73, scale: 0.54, rotation: -3 },
    ],
    4: [
      { x: 0.3, y: 0.28, scale: 0.48, rotation: -5 },
      { x: 0.7, y: 0.32, scale: 0.48, rotation: 5 },
      { x: 0.31, y: 0.69, scale: 0.48, rotation: 4 },
      { x: 0.69, y: 0.71, scale: 0.48, rotation: -4 },
    ],
    5: [
      { x: 0.3, y: 0.24, scale: 0.44, rotation: -6 },
      { x: 0.7, y: 0.25, scale: 0.44, rotation: 5 },
      { x: 0.5, y: 0.5, scale: 0.46, rotation: -2 },
      { x: 0.3, y: 0.75, scale: 0.44, rotation: 4 },
      { x: 0.7, y: 0.76, scale: 0.44, rotation: -5 },
    ],
    6: [
      { x: 0.3, y: 0.22, scale: 0.42, rotation: -5 },
      { x: 0.7, y: 0.24, scale: 0.42, rotation: 4 },
      { x: 0.29, y: 0.5, scale: 0.42, rotation: 3 },
      { x: 0.71, y: 0.51, scale: 0.42, rotation: -4 },
      { x: 0.31, y: 0.77, scale: 0.42, rotation: -3 },
      { x: 0.69, y: 0.78, scale: 0.42, rotation: 5 },
    ],
  };

  const countKey = Math.max(1, Math.min(6, total));
  const list = presets[countKey] ?? presets[4];
  const base = list[index % list.length];
  return clampFreeformTransform({
    ...base,
    zIndex: index + 1,
  });
}

/**
 * Computes centered pixel dimensions preserving natural aspect ratio for a
 * freeform photo card on the 9:16 story canvas.
 */
export function computeFreeformCanvasRect(params: {
  canvasW: number;
  canvasH: number;
  naturalW: number;
  naturalH: number;
  transform: FreeformPhotoTransform;
}): { cx: number; cy: number; w: number; h: number } {
  const { canvasW, canvasH } = params;
  const t = clampFreeformTransform(params.transform);
  const safeNatW = Math.max(1, params.naturalW);
  const safeNatH = Math.max(1, params.naturalH);
  const natAspect = safeNatW / safeNatH;

  let w = canvasW * t.scale;
  let h = w / natAspect;

  // Keep extreme portrait photos comfortably bounded while preserving aspect ratio
  const maxH = canvasH * 0.78;
  if (h > maxH) {
    h = maxH;
    w = h * natAspect;
  }

  return {
    cx: t.x * canvasW,
    cy: t.y * canvasH,
    w,
    h,
  };
}


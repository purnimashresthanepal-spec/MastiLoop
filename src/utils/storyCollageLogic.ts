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

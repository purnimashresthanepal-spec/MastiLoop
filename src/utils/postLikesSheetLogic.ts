export type LikesSheetSnap = 'half' | 'full' | 'closed';

export const LIKES_SHEET_HALF_VH = 54;
export const LIKES_SHEET_FULL_VH = 92;

/**
 * Resolves the next bottom-sheet snap state after a vertical drag release.
 * deltaY < 0 means dragged UP; deltaY > 0 means dragged DOWN.
 * velocityY is px/ms (positive = downward flick, negative = upward flick).
 */
export function resolveNextLikesSheetSnap(
  current: Exclude<LikesSheetSnap, 'closed'>,
  deltaY: number,
  velocityY = 0,
): LikesSheetSnap {
  const fastUp = velocityY < -0.45;
  const fastDown = velocityY > 0.45;

  if (current === 'half') {
    if (deltaY < -55 || fastUp) return 'full';
    if (deltaY > 75 || fastDown) return 'closed';
    return 'half';
  }

  // current === 'full'
  if (deltaY > 240 || (deltaY > 140 && velocityY > 0.85)) return 'closed';
  if (deltaY > 75 || fastDown) return 'half';
  return 'full';
}

/**
 * Clamps live drag height in pixels smoothly between 0 and maxHeightPx.
 */
export function computeDraggedSheetHeightPx(
  baseHeightPx: number,
  deltaY: number,
  maxHeightPx: number,
): number {
  const raw = baseHeightPx - deltaY;
  return Math.max(0, Math.min(maxHeightPx, raw));
}

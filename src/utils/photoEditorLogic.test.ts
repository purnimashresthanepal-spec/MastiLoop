import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_PROMPT_SUGGESTIONS,
  DEFAULT_PHOTO_EDIT_STATE,
  FEATURED_BADGE_STICKERS,
  FULL_CROP_RECT,
  PHOTO_FILTERS,
  PHOTO_MUSIC_TRACKS,
  PHOTO_TEXT_FONTS,
  QUICK_LOOK_PRESETS,
  STICKER_EMOJI_CATEGORIES,
  TEXT_GRADIENTS,
  TEXT_SIZE_MAX,
  TEXT_SIZE_MIN,
  TEXT_STYLE_MODES,
  appendMusicTagToCaption,
  buildCssFilterString,
  clampCropRect,
  clampPinchSize,
  clampTextPosition,
  computeAspectCropRect,
  getBadgeVisualTokens,
  getMusicTrackById,
  getPointerDistance,
  getTextFontById,
  getTextGradientById,
  isCropModified,
  isDarkHexColor,
  isTapGesture,
} from './photoEditorLogic';

test('buildCssFilterString combines preset filter and manual adjustments cleanly', () => {
  assert.equal(buildCssFilterString(DEFAULT_PHOTO_EDIT_STATE), 'none');
  const edited = buildCssFilterString({
    filterId: 'golden',
    brightness: 110,
    contrast: 120,
    saturation: 90,
  });
  assert.match(edited, /sepia\(/);
  assert.match(edited, /brightness\(1\.10\)/);
  assert.match(edited, /contrast\(1\.20\)/);
  assert.match(edited, /saturate\(0\.90\)/);
});

test('music tracks lookup and caption tag helper prevent duplicates', () => {
  assert.ok(PHOTO_FILTERS.length >= 10);
  assert.ok(PHOTO_MUSIC_TRACKS.length >= 8);
  const track = getMusicTrackById('himalayan-sunrise');
  assert.ok(track);
  const tagged = appendMusicTagToCaption('Morning chai', 'himalayan-sunrise');
  assert.equal(tagged, 'Morning chai · ♪ Himalayan Sunrise');
  assert.equal(
    appendMusicTagToCaption(tagged, 'himalayan-sunrise'),
    'Morning chai · ♪ Himalayan Sunrise',
  );
  assert.equal(appendMusicTagToCaption('', 'lofi-chill'), '♪ Lo-Fi Chill');
  assert.equal(appendMusicTagToCaption('Sunset view', null), 'Sunset view');
});

test('text font presets and free position clamping behave safely', () => {
  assert.ok(PHOTO_TEXT_FONTS.length >= 6);
  assert.equal(DEFAULT_PHOTO_EDIT_STATE.textFont, 'modern');
  assert.equal(DEFAULT_PHOTO_EDIT_STATE.textX, 0.5);
  assert.equal(DEFAULT_PHOTO_EDIT_STATE.textY, 0.84);
  assert.equal(getTextFontById('handwriting').id, 'handwriting');
  assert.equal(getTextFontById('serif').italic, true);
  assert.equal(getTextFontById(null).id, 'modern');
  assert.deepEqual(clampTextPosition(-0.2, 1.5), { x: 0.06, y: 0.92 });
  assert.deepEqual(clampTextPosition(0.35, 0.42), { x: 0.35, y: 0.42 });
});

test('badge stickers, emoji packs, and custom crop rect helpers work accurately', () => {
  assert.ok(FEATURED_BADGE_STICKERS.length >= 15);
  assert.ok(STICKER_EMOJI_CATEGORIES.food.includes('🥟'));
  const tokens = getBadgeVisualTokens('gradient-sunset');
  assert.equal(tokens.canvasStops.length, 2);

  assert.equal(isCropModified(FULL_CROP_RECT), false);
  const clamped = clampCropRect({ x: 0.9, y: -0.2, w: 0.5, h: 0.05 }, 0.16);
  assert.deepEqual(clamped, { x: 0.5, y: 0, w: 0.5, h: 0.16 });
  assert.equal(isCropModified(clamped), true);

  const squareFromWide = computeAspectCropRect(1600, 800, '1:1');
  assert.equal(squareFromWide.w, 0.5);
  assert.equal(squareFromWide.x, 0.25);
  assert.equal(squareFromWide.h, 1);

  const fourThreeFromSquare = computeAspectCropRect(1000, 1000, '4:3');
  assert.equal(fourThreeFromSquare.w, 1);
  assert.equal(fourThreeFromSquare.h, 0.75);

  const storyFromSquare = computeAspectCropRect(1600, 1600, '9:16');
  assert.equal(storyFromSquare.h, 1);
  assert.equal(storyFromSquare.w, 0.5625);

  assert.deepEqual(computeAspectCropRect(1000, 800, 'free'), FULL_CROP_RECT);
});

test('modern text gradients, style modes, and AI look presets are configured cleanly', () => {
  assert.ok(TEXT_GRADIENTS.length >= 5);
  assert.ok(TEXT_STYLE_MODES.length >= 5);
  assert.ok(QUICK_LOOK_PRESETS.length >= 8);
  assert.ok(AI_PROMPT_SUGGESTIONS.length >= 5);
  assert.equal(getTextGradientById('aurora')?.stops.length, 2);
  assert.equal(getTextGradientById('missing'), null);
  assert.equal(isDarkHexColor('#16121F'), true);
  assert.equal(isDarkHexColor('#FFFFFF'), false);
});

test('two-finger pinch resize and tap-vs-drag helpers clamp accurately', () => {
  assert.equal(getPointerDistance({ x: 0, y: 0 }, { x: 30, y: 40 }), 50);
  assert.equal(isTapGesture(3, 4), true);
  assert.equal(isTapGesture(10, 0), false);

  assert.equal(clampPinchSize(28, 100, 150), 42);
  assert.equal(clampPinchSize(28, 100, 50), 14);
  assert.equal(clampPinchSize(28, 100, 999), TEXT_SIZE_MAX);
  assert.equal(clampPinchSize(28, 100, 10), TEXT_SIZE_MIN);
  assert.equal(clampPinchSize(28, 0, 120), 28);
});


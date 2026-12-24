import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeDraggedSheetHeightPx,
  resolveNextLikesSheetSnap,
} from './postLikesSheetLogic';

test('resolveNextLikesSheetSnap opens full on drag up and closes on drag down from half', () => {
  assert.equal(resolveNextLikesSheetSnap('half', -90, 0), 'full');
  assert.equal(resolveNextLikesSheetSnap('half', -10, -0.7), 'full');
  assert.equal(resolveNextLikesSheetSnap('half', 100, 0), 'closed');
  assert.equal(resolveNextLikesSheetSnap('half', 15, 0.7), 'closed');
  assert.equal(resolveNextLikesSheetSnap('half', 10, 0.1), 'half');
});

test('resolveNextLikesSheetSnap shrinks from full to half or closes on big pull down', () => {
  assert.equal(resolveNextLikesSheetSnap('full', 100, 0), 'half');
  assert.equal(resolveNextLikesSheetSnap('full', 20, 0.65), 'half');
  assert.equal(resolveNextLikesSheetSnap('full', 270, 0), 'closed');
  assert.equal(resolveNextLikesSheetSnap('full', -40, 0), 'full');
});

test('computeDraggedSheetHeightPx clamps safely inside viewport bounds', () => {
  assert.equal(computeDraggedSheetHeightPx(430, -200, 740), 630);
  assert.equal(computeDraggedSheetHeightPx(430, -600, 740), 740);
  assert.equal(computeDraggedSheetHeightPx(430, 500, 740), 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_WHEEL_ITEMS,
  PARTY_SOUNDS,
  VIBE_TRACKS,
  WHEEL_DECKS,
  computeWheelTargetRotation,
  flipCoinResult,
  getDailyVibeFortune,
  parseCustomWheelEntry,
  resolveWheelWinnerIndex,
  rollDiceValues,
} from './entertainmentLogic';
import {
  formatIncomingCallBannerTitle,
  isCallAlertsEnabled,
  setCallAlertsEnabled,
  showIncomingCallNotification,
} from './callNotification';

test('wheel target rotation lands precisely on the selected winner segment', () => {
  for (const count of [4, 6, 8, MAX_WHEEL_ITEMS]) {
    for (let winner = 0; winner < count; winner += 1) {
      const target = computeWheelTargetRotation(127, winner, count, 5);
      assert.ok(target > 127 + 360 * 4);
      assert.equal(resolveWheelWinnerIndex(target, count), winner);
    }
  }
});

test('custom wheel entries are trimmed, capped, and reject blank input', () => {
  assert.equal(parseCustomWheelEntry('   '), null);
  assert.equal(parseCustomWheelEntry('  Sing   loudly  '), 'Sing loudly');
  assert.equal(parseCustomWheelEntry('x'.repeat(80))?.length, 48);
});

test('entertainment catalogs expose complete decks, soundboard pads, and vibe tracks', () => {
  assert.ok(WHEEL_DECKS.length >= 4);
  assert.ok(WHEEL_DECKS.every((deck) => deck.items.length >= 6));
  assert.equal(PARTY_SOUNDS.length, 12);
  assert.equal(VIBE_TRACKS.length, 4);
});

test('daily vibe fortune is deterministic per date and user seed', () => {
  const a = getDailyVibeFortune('2026-12-19', 'Aarav');
  const b = getDailyVibeFortune('2026-12-19', 'aarav');
  assert.deepEqual(a, b);
  assert.ok(a.luckyNumber >= 1 && a.luckyNumber <= 9);
  assert.ok(a.energyScore >= 76 && a.energyScore <= 98);
});

test('dice roller and coin flip return bounded valid outcomes', () => {
  const single = rollDiceValues(1, () => 0.99);
  assert.deepEqual(single, [6]);
  const pair = rollDiceValues(2, () => 0.0);
  assert.deepEqual(pair, [1, 1]);
  assert.equal(flipCoinResult(() => 0.1), 'Heads');
  assert.equal(flipCoinResult(() => 0.9), 'Tails');
});

test('call notification helpers format cleanly and toggle safely in Node', async () => {
  assert.equal(formatIncomingCallBannerTitle('Maya', 'video'), '📞 Maya (video call)…');
  assert.equal(formatIncomingCallBannerTitle('  ', 'voice'), '📞 Someone (voice call)…');

  setCallAlertsEnabled(false);
  assert.equal(isCallAlertsEnabled(), false);
  setCallAlertsEnabled(true);
  assert.equal(isCallAlertsEnabled(), true);

  const shown = await showIncomingCallNotification({
    mode: 'voice',
    callerName: 'Maya',
  });
  assert.equal(shown, false);
});

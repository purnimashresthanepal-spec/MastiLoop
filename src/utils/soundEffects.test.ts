import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSoundToneSpec,
  isSoundEffectsEnabled,
  playSoundEffect,
  setSoundEffectsEnabled,
  startRingtoneLoop,
} from './soundEffects';

test('getSoundToneSpec returns ascending subtle notes for tap, quiz-correct, confetti, and ringtones', () => {
  const tap = getSoundToneSpec('tap');
  assert.equal(tap.length, 1);
  assert.ok(tap[0].gain <= 0.05);
  assert.ok(tap[0].durationSeconds <= 0.06);

  const quiz = getSoundToneSpec('quiz-correct');
  assert.equal(quiz.length, 2);
  assert.ok(quiz[1].frequency > quiz[0].frequency);

  const confetti = getSoundToneSpec('confetti');
  assert.equal(confetti.length, 4);
  for (let i = 1; i < confetti.length; i += 1) {
    assert.ok(confetti[i].frequency > confetti[i - 1].frequency);
    assert.ok(confetti[i].delaySeconds > confetti[i - 1].delaySeconds);
  }

  const ringOut = getSoundToneSpec('ring-outgoing');
  assert.equal(ringOut.length, 2);
  assert.equal(ringOut[0].frequency, 440);
  assert.equal(ringOut[1].frequency, 480);

  const ringIn = getSoundToneSpec('ring-incoming');
  assert.equal(ringIn.length, 3);
  assert.ok(ringIn[2].frequency > ringIn[0].frequency);
});

test('sound preference can be toggled cleanly and playSoundEffect skips safely without AudioContext', () => {
  setSoundEffectsEnabled(false);
  assert.equal(isSoundEffectsEnabled(), false);
  assert.equal(playSoundEffect('tap'), false);

  setSoundEffectsEnabled(true);
  assert.equal(isSoundEffectsEnabled(), true);
  // Node test environment has no window.AudioContext, so it returns false safely without throwing
  assert.equal(playSoundEffect('confetti'), false);

  const stopLoop = startRingtoneLoop('ring-outgoing');
  stopLoop();
});

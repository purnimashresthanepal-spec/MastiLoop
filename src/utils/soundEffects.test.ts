import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRingtoneWavDataUrl,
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
  assert.ok(ringOut[0].gain >= 0.35);

  const ringIn = getSoundToneSpec('ring-incoming');
  assert.equal(ringIn.length, 3);
  assert.ok(ringIn[2].frequency > ringIn[0].frequency);
  assert.ok(ringIn[0].gain >= 0.6);
  assert.ok(ringIn[2].gain >= 0.7);

  assert.equal(getSoundToneSpec('quiz-wrong').length, 1);
  assert.equal(getSoundToneSpec('card-flip').length, 1);
  assert.equal(getSoundToneSpec('timer-tick').length, 1);
  assert.equal(getSoundToneSpec('match-found').length, 3);
  assert.equal(getSoundToneSpec('game-invite').length, 3);
  assert.equal(getSoundToneSpec('game-win').length, 4);
});

test('buildRingtoneWavDataUrl generates valid non-silent 16-bit PCM WAV data URLs', () => {
  for (const kind of ['ring-outgoing', 'ring-incoming'] as const) {
    const uri = buildRingtoneWavDataUrl(kind, 8000);
    assert.ok(uri.startsWith('data:audio/wav;base64,'));
    const bytes = Buffer.from(uri.slice('data:audio/wav;base64,'.length), 'base64');
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WAVE');
    assert.equal(bytes.toString('ascii', 12, 16), 'fmt ');
    assert.equal(bytes.toString('ascii', 36, 40), 'data');

    let peak = 0;
    for (let offset = 44; offset + 1 < bytes.length; offset += 2) {
      const sample = Math.abs(bytes.readInt16LE(offset));
      if (sample > peak) peak = sample;
    }
    assert.ok(peak > 5000, `expected audible PCM amplitude for ${kind}, got ${peak}`);
  }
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

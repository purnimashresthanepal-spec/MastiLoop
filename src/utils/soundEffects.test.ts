import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RINGTONE_OPTIONS,
  buildRingtoneWavDataUrl,
  getHapticPattern,
  getIncomingRingtoneToneSpec,
  getSelectedRingtoneId,
  getSoundToneSpec,
  isHapticsEnabled,
  isReactionSoundsEnabled,
  isSoundEffectsEnabled,
  playReactionFeedback,
  playSoundEffect,
  resolveReactionSoundKind,
  setHapticsEnabled,
  setReactionSoundsEnabled,
  setSelectedRingtoneId,
  setSoundEffectsEnabled,
  startRingtoneLoop,
  triggerHaptic,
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
  assert.equal(ringIn.length, 6);
  assert.ok(ringIn[2].frequency > ringIn[0].frequency);
  assert.ok(ringIn[0].gain >= 0.6);
  assert.ok(ringIn[2].gain >= 0.7);

  assert.equal(getSoundToneSpec('quiz-wrong').length, 1);
  assert.equal(getSoundToneSpec('card-flip').length, 1);
  assert.equal(getSoundToneSpec('timer-tick').length, 1);
  assert.equal(getSoundToneSpec('match-found').length, 3);
  assert.equal(getSoundToneSpec('game-invite').length, 3);
  assert.equal(getSoundToneSpec('game-win').length, 4);
  assert.equal(getSoundToneSpec('turn-chime').length, 2);
  assert.equal(getSoundToneSpec('reaction-love').length, 3);
  assert.equal(getSoundToneSpec('reaction-laugh').length, 3);
  assert.equal(getSoundToneSpec('reaction-pop').length, 2);
  assert.equal(getSoundToneSpec('reaction-sad').length, 2);
});

test('reaction emojis resolve to matching reaction sound kinds', () => {
  assert.equal(resolveReactionSoundKind('❤️'), 'reaction-love');
  assert.equal(resolveReactionSoundKind('🔥'), 'reaction-love');
  assert.equal(resolveReactionSoundKind('😂'), 'reaction-laugh');
  assert.equal(resolveReactionSoundKind('🎉'), 'reaction-laugh');
  assert.equal(resolveReactionSoundKind('😢'), 'reaction-sad');
  assert.equal(resolveReactionSoundKind('👍'), 'reaction-pop');
  assert.equal(resolveReactionSoundKind(undefined), 'reaction-pop');
});

test('getHapticPattern returns valid positive vibration durations and sequences', () => {
  for (const kind of [
    'light',
    'medium',
    'reaction',
    'turn',
    'success',
    'warning',
    'invite',
    'celebrate',
  ] as const) {
    const pattern = getHapticPattern(kind);
    if (Array.isArray(pattern)) {
      assert.ok(pattern.length >= 3);
      assert.ok(pattern.every((ms) => ms > 0 && ms <= 120));
    } else {
      assert.ok(pattern > 0 && pattern <= 60);
    }
  }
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

test('sound, reaction sound, and haptic preferences toggle cleanly and no-op safely in Node', () => {
  setSoundEffectsEnabled(false);
  assert.equal(isSoundEffectsEnabled(), false);
  assert.equal(playSoundEffect('tap'), false);

  setSoundEffectsEnabled(true);
  assert.equal(isSoundEffectsEnabled(), true);
  // Node test environment has no window.AudioContext, so it returns false safely without throwing
  assert.equal(playSoundEffect('confetti'), false);

  setReactionSoundsEnabled(false);
  assert.equal(isReactionSoundsEnabled(), false);
  assert.equal(playReactionFeedback('❤️'), false);

  setReactionSoundsEnabled(true);
  assert.equal(isReactionSoundsEnabled(), true);
  assert.equal(playReactionFeedback('😂'), false);

  setHapticsEnabled(false);
  assert.equal(isHapticsEnabled(), false);
  assert.equal(triggerHaptic('celebrate'), false);

  setHapticsEnabled(true);
  assert.equal(isHapticsEnabled(), true);
  assert.equal(triggerHaptic('reaction'), false);

  const stopLoop = startRingtoneLoop('ring-outgoing');
  stopLoop();
});

test('selectable ringtones persist and synthesize audible WAV audio', () => {
  assert.equal(RINGTONE_OPTIONS.length, 3);
  for (const opt of RINGTONE_OPTIONS) {
    setSelectedRingtoneId(opt.id);
    assert.equal(getSelectedRingtoneId(), opt.id);
    const spec = getIncomingRingtoneToneSpec(opt.id);
    assert.ok(spec.length >= 4);
    const wav = buildRingtoneWavDataUrl('ring-incoming', 8000, opt.id);
    assert.ok(wav.startsWith('data:audio/wav;base64,'));
  }
  setSelectedRingtoneId('messenger-bright');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFETTI_COLORS,
  createConfettiParticles,
  shouldCelebrateDailyPollVote,
  shouldCelebrateDailyReply,
  shouldCelebrateQuizCompletion,
  shouldCelebrateTwoTruths,
  stepConfettiParticles,
} from './confettiLogic';

function makeSeededRandom(seed = 42) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

test('createConfettiParticles produces Playful Orbit particles across viewport', () => {
  const particles = createConfettiParticles(1440, 900, 60, makeSeededRandom(7));
  assert.equal(particles.length, 60);
  for (const p of particles) {
    assert.ok(CONFETTI_COLORS.includes(p.color as (typeof CONFETTI_COLORS)[number]));
    assert.ok(p.x >= 0 && p.x <= 1440);
    assert.ok(p.maxAge > 2);
    assert.equal(p.opacity, 1);
  }
});

test('stepConfettiParticles advances motion, fades out, and expires cleanly', () => {
  let particles = createConfettiParticles(1200, 800, 24, makeSeededRandom(11));
  const initialY = particles[0].y;

  for (let i = 0; i < 30; i += 1) {
    particles = stepConfettiParticles(particles, 0.016, 800);
  }
  assert.ok(particles.length > 0);
  assert.notEqual(particles[0].y, initialY);

  // Advance well past maxAge
  for (let i = 0; i < 200; i += 1) {
    particles = stepConfettiParticles(particles, 0.03, 800);
  }
  assert.equal(particles.length, 0);
});

test('celebration triggers fire only on daily challenge completions and game wins', () => {
  assert.equal(shouldCelebrateDailyPollVote(null), true);
  assert.equal(shouldCelebrateDailyPollVote('opt-tea'), false);

  assert.equal(shouldCelebrateDailyReply(false), true);
  assert.equal(shouldCelebrateDailyReply(true), false);

  assert.equal(shouldCelebrateQuizCompletion(4, 4, true), true);
  assert.equal(shouldCelebrateQuizCompletion(3, 4, true), true);
  assert.equal(shouldCelebrateQuizCompletion(1, 4, true), false);
  assert.equal(shouldCelebrateQuizCompletion(1, 4, false), true);

  assert.equal(shouldCelebrateTwoTruths(true), true);
  assert.equal(shouldCelebrateTwoTruths(false), false);
});

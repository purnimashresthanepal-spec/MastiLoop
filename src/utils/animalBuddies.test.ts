import assert from 'node:assert/strict';
import test from 'node:test';
import { CUTE_ANIMAL_BUDDIES, pickCuteAnimalBuddy } from './animalBuddies';

test('pickCuteAnimalBuddy returns deterministic, varied cute animals per user seed', () => {
  assert.ok(CUTE_ANIMAL_BUDDIES.length >= 10);

  const ids = new Set(CUTE_ANIMAL_BUDDIES.map((a) => a.id));
  for (const required of ['cat', 'dog', 'penguin', 'rabbit', 'fish', 'lion', 'tiger']) {
    assert.ok(ids.has(required), `Missing required cute animal buddy: ${required}`);
  }

  const first = pickCuteAnimalBuddy('purnima_nepal');
  const second = pickCuteAnimalBuddy('PURNIMA_NEPAL');
  assert.deepEqual(first, second);

  const picks = new Set(
    ['aarav', 'sita', 'maya', 'rohan', 'nita', 'bikash', 'kiran', 'anisha', 'dipesh', 'pooja', 'suman', 'priya']
      .map((seed) => pickCuteAnimalBuddy(seed).id),
  );
  assert.ok(picks.size >= 4, 'Expected varied animal buddies across different users');

  assert.ok(pickCuteAnimalBuddy('').emoji.length > 0);
  assert.ok(pickCuteAnimalBuddy(null).emoji.length > 0);
});

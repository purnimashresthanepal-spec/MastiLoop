import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_GAME_IDS,
  GAME_SESSION_LIMITS,
  buildGameSessionId,
  canInviteFriendToGame,
  compactStrokeList,
  computeQuizScoreDelta,
  decodeDrawStroke,
  determineMatchWinner,
  encodeDrawStroke,
  getGameDisplayTitle,
  isGameSessionStale,
  isValidGameId,
} from './gameSessionLogic';

test('canInviteFriendToGame strictly allows only unblocked confirmed friends', () => {
  assert.deepEqual(
    canInviteFriendToGame({ personName: 'Maya', isFriend: true, isBlocked: false }),
    { allowed: true },
  );

  const nonFriend = canInviteFriendToGame({
    personName: 'Aarav',
    isFriend: false,
    isBlocked: false,
  });
  assert.equal(nonFriend.allowed, false);
  assert.match(nonFriend.reason ?? '', /friend/i);

  const blocked = canInviteFriendToGame({
    personName: 'Maya',
    isFriend: true,
    isBlocked: true,
  });
  assert.equal(blocked.allowed, false);
  assert.match(blocked.reason ?? '', /unblock/i);
});

test('computeQuizScoreDelta awards speed bonus and combo multipliers', () => {
  const miss = computeQuizScoreDelta({
    isCorrect: false,
    timeLeftSec: 12,
    totalSec: 15,
    currentStreak: 3,
  });
  assert.equal(miss.pointsEarned, 0);
  assert.equal(miss.nextStreak, 0);

  const first = computeQuizScoreDelta({
    isCorrect: true,
    timeLeftSec: 15,
    totalSec: 15,
    currentStreak: 0,
  });
  assert.equal(first.multiplier, 1);
  assert.equal(first.speedBonus, 50);
  assert.equal(first.pointsEarned, 150);
  assert.equal(first.nextStreak, 1);

  const second = computeQuizScoreDelta({
    isCorrect: true,
    timeLeftSec: 7.5,
    totalSec: 15,
    currentStreak: 1,
  });
  assert.equal(second.multiplier, 2);
  assert.equal(second.pointsEarned, (100 + 25) * 2);

  const third = computeQuizScoreDelta({
    isCorrect: true,
    timeLeftSec: 0,
    totalSec: 15,
    currentStreak: 2,
  });
  assert.equal(third.multiplier, 3);
  assert.equal(third.pointsEarned, 300);
});

test('determineMatchWinner reports host, guest, or tie cleanly', () => {
  assert.equal(
    determineMatchWinner({
      hostScore: 500,
      guestScore: 300,
      hostName: 'Alex',
      guestName: 'Maya',
    }).outcome,
    'host',
  );
  assert.equal(
    determineMatchWinner({
      hostScore: 200,
      guestScore: 450,
      hostName: 'Alex',
      guestName: 'Maya',
    }).outcome,
    'guest',
  );
  assert.equal(
    determineMatchWinner({
      hostScore: 300,
      guestScore: 300,
      hostName: 'Alex',
      guestName: 'Maya',
    }).outcome,
    'tie',
  );
});

test('encodeDrawStroke and decodeDrawStroke round-trip and stay within Firestore bounds', () => {
  const densePoints = Array.from({ length: 120 }, (_, i) => ({
    x: (i / 119) * 1000,
    y: Math.round(500 + Math.sin(i / 6) * 320),
  }));

  const encoded = encodeDrawStroke({
    color: '#6c4cf1',
    size: 8,
    points: densePoints,
  });
  assert.ok(encoded.length <= GAME_SESSION_LIMITS.MAX_STROKE_CHARS);

  const decoded = decodeDrawStroke(encoded);
  assert.ok(decoded);
  assert.equal(decoded.color, '#6C4CF1');
  assert.equal(decoded.size, 8);
  assert.ok(decoded.points.length >= 2);
  assert.equal(decoded.points[0].x, 0);
  assert.equal(decoded.points[decoded.points.length - 1].x, 1000);

  assert.equal(decodeDrawStroke('invalid'), null);
  assert.equal(decodeDrawStroke('#ZZZZZZ:5:10,20'), null);

  const list = compactStrokeList(
    Array.from({ length: 55 }, () => ({
      color: '#22C7B8',
      size: 6,
      points: [
        { x: 10, y: 20 },
        { x: 40, y: 80 },
      ],
    })),
  );
  assert.equal(list.length, GAME_SESSION_LIMITS.MAX_STROKES);
});

test('isGameSessionStale expires old invites and ended matches', () => {
  const now = 1_000_000;
  assert.equal(
    isGameSessionStale({ status: 'ended', createdAtMs: now, updatedAtMs: now }, now),
    true,
  );
  assert.equal(
    isGameSessionStale(
      { status: 'invited', createdAtMs: now - GAME_SESSION_LIMITS.STALE_INVITE_MS - 10, updatedAtMs: now },
      now,
    ),
    true,
  );
  assert.equal(
    isGameSessionStale({ status: 'invited', createdAtMs: now - 10_000, updatedAtMs: now - 10_000 }, now),
    false,
  );
  assert.equal(
    isGameSessionStale(
      { status: 'active', createdAtMs: now - 60_000, updatedAtMs: now - 30_000 },
      now,
    ),
    false,
  );

  const id = buildGameSessionId('world-quiz', 'user-1', now);
  assert.match(id, /^[a-zA-Z0-9_-]+$/);
  assert.ok(id.length <= GAME_SESSION_LIMITS.SESSION_ID_MAX);
});

test('all 7 games are recognized with readable display titles', () => {
  assert.equal(ALL_GAME_IDS.length, 7);
  for (const gameId of ALL_GAME_IDS) {
    assert.equal(isValidGameId(gameId), true);
    assert.ok(getGameDisplayTitle(gameId).length > 3);
  }
  assert.equal(isValidGameId('unknown-game'), false);
  assert.equal(getGameDisplayTitle('word-scramble'), 'Word Scramble');
  assert.equal(getGameDisplayTitle('emoji-decode'), 'Emoji Decode');
  assert.equal(getGameDisplayTitle('memory-match'), 'Memory Match');
  assert.equal(getGameDisplayTitle('would-you-rather'), 'Would You Rather');
});


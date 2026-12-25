import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_GAME_IDS,
  GAME_SESSION_LIMITS,
  areAllTrackedInvitesClosed,
  buildGameSessionId,
  canInviteFriendToGame,
  compactStrokeList,
  computeQuizScoreDelta,
  decodeDrawStroke,
  decodeGameEvent,
  determineMatchWinner,
  encodeDrawRoundGuess,
  encodeDrawStroke,
  encodeImposterVote,
  encodeTwoTruthsPick,
  encodeWouldYouRatherPick,
  getGameDisplayTitle,
  isGameSessionStale,
  isValidGameId,
  pickPreferredActiveSession,
  shuffleWithSeed,
  type GameSessionRecord,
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

test('all 8 games are recognized with readable display titles', () => {
  assert.equal(ALL_GAME_IDS.length, 8);
  for (const gameId of ALL_GAME_IDS) {
    assert.equal(isValidGameId(gameId), true);
    assert.ok(getGameDisplayTitle(gameId).length > 3);
  }
  assert.equal(isValidGameId('unknown-game'), false);
  assert.equal(getGameDisplayTitle('word-scramble'), 'Word Scramble');
  assert.equal(getGameDisplayTitle('emoji-decode'), 'Emoji Decode');
  assert.equal(getGameDisplayTitle('memory-match'), 'Memory Match');
  assert.equal(getGameDisplayTitle('would-you-rather'), 'Would You Rather');
  assert.equal(getGameDisplayTitle('imposter-game'), 'Imposter Mystery');
});

test('shuffleWithSeed produces identical decks for the same session seed and differs across seeds', () => {
  const source = Array.from({ length: 16 }, (_, i) => i);
  const firstRun = shuffleWithSeed(source, 'gs_memory-match_abc_123');
  const secondRun = shuffleWithSeed(source, 'gs_memory-match_abc_123');
  const otherSeed = shuffleWithSeed(source, 'gs_memory-match_xyz_999');

  assert.deepEqual(firstRun, secondRun);
  assert.notDeepEqual(firstRun, otherSeed);
  assert.deepEqual([...firstRun].sort((a, b) => a - b), source);
  // Original array is untouched
  assert.deepEqual(source, Array.from({ length: 16 }, (_, i) => i));
});

test('multiplayer game event codecs round-trip and respect Firestore text length limits', () => {
  const wyr = encodeWouldYouRatherPick(4, 'B');
  assert.ok(wyr.length <= GAME_SESSION_LIMITS.MAX_GUESSES_TEXT);
  assert.deepEqual(decodeGameEvent(wyr), { kind: 'wyr_pick', roundIndex: 4, side: 'B' });

  const ttHit = encodeTwoTruthsPick(2, 1, true);
  assert.ok(ttHit.length <= GAME_SESSION_LIMITS.MAX_GUESSES_TEXT);
  assert.deepEqual(decodeGameEvent(ttHit), {
    kind: 'tt_pick',
    cardIndex: 2,
    pickIndex: 1,
    isCorrect: true,
  });

  const ttMiss = encodeTwoTruthsPick(0, 2, false);
  assert.deepEqual(decodeGameEvent(ttMiss), {
    kind: 'tt_pick',
    cardIndex: 0,
    pickIndex: 2,
    isCorrect: false,
  });

  const longGuess = 'a'.repeat(250);
  const drw = encodeDrawRoundGuess(7, longGuess);
  assert.ok(drw.length <= GAME_SESSION_LIMITS.MAX_GUESSES_TEXT);
  const decodedDrw = decodeGameEvent(drw);
  assert.equal(decodedDrw.kind, 'draw_guess');
  if (decodedDrw.kind === 'draw_guess') {
    assert.equal(decodedDrw.roundIndex, 7);
    assert.ok(decodedDrw.text.length > 0 && decodedDrw.text.length < GAME_SESSION_LIMITS.MAX_GUESSES_TEXT);
  }

  assert.deepEqual(decodeGameEvent('Mount Everest!'), {
    kind: 'plain_guess',
    text: 'Mount Everest!',
  });

  const impCatch = encodeImposterVote(1, 's3', true);
  assert.ok(impCatch.length <= GAME_SESSION_LIMITS.MAX_GUESSES_TEXT);
  assert.deepEqual(decodeGameEvent(impCatch), {
    kind: 'imp_vote',
    roundIndex: 1,
    suspectId: 's3',
    isCorrect: true,
  });

  const impMiss = encodeImposterVote(2, 's5', false);
  assert.deepEqual(decodeGameEvent(impMiss), {
    kind: 'imp_vote',
    roundIndex: 2,
    suspectId: 's5',
    isCorrect: false,
  });
});

test('pickPreferredActiveSession and areAllTrackedInvitesClosed handle multi-friend invites', () => {
  const makeSession = (
    id: string,
    status: GameSessionRecord['status'],
    updatedAtMs: number,
  ): GameSessionRecord => ({
    id,
    gameId: 'world-quiz',
    hostUid: 'host',
    guestUid: `guest-${id}`,
    participants: ['host', `guest-${id}`],
    status,
    hostName: 'Host',
    hostInitials: 'HO',
    hostColor: '#6C4CF1',
    guestName: `Friend ${id}`,
    guestInitials: 'FR',
    guestColor: '#22C7B8',
    roundIndex: 0,
    hostScore: 0,
    guestScore: 0,
    hostProgress: 0,
    guestProgress: 0,
    drawPromptIndex: 0,
    drawerUid: 'host',
    drawStrokes: [],
    truthCardIndex: 0,
    turnUid: `guest-${id}`,
    createdAtMs: 1000,
    updatedAtMs,
  });

  const tracked = ['s1', 's2', 's3'];
  const allWaiting = [
    makeSession('s1', 'invited', 100),
    makeSession('s2', 'invited', 200),
  ];
  assert.equal(pickPreferredActiveSession(allWaiting, tracked), null);
  assert.equal(areAllTrackedInvitesClosed(allWaiting, tracked), false);

  const secondAccepted = [
    makeSession('s1', 'invited', 100),
    makeSession('s2', 'active', 250),
    makeSession('s3', 'declined', 300),
  ];
  assert.equal(pickPreferredActiveSession(secondAccepted, tracked)?.id, 's2');
  assert.equal(areAllTrackedInvitesClosed(secondAccepted, tracked), false);

  const allClosed = [
    makeSession('s1', 'declined', 100),
    makeSession('s2', 'ended', 200),
  ];
  assert.equal(pickPreferredActiveSession(allClosed, tracked), null);
  assert.equal(areAllTrackedInvitesClosed(allClosed, tracked), true);
});



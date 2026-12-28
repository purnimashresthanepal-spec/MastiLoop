import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_POLL_OPTIONS, INITIAL_APP_STATE, INITIAL_TWO_TRUTHS } from '../data/seedData';
import {
  COMMUNITY_LIMITS,
  formatRelativeTimestampMs,
  getCommunityMembershipDocId,
  getDailyPollVoteDocId,
  isValidCommunityId,
  isValidPollOptionId,
  isValidRoomId,
  mapFirestoreSafetyReports,
  mergeCommunityMemberCounts,
  mergeLiveDailyNotes,
  mergeLiveDailyPollVotes,
  mergeLiveRooms,
  mergeLiveTwoTruths,
  mergeRoomWithLiveMessages,
  sanitizeCreateRoomInput,
  sanitizeTwoTruthsStatements,
} from './communityLogic';

test('deterministic doc IDs and allowlist validators enforce blueprint boundaries', () => {
  assert.equal(getDailyPollVoteDocId('uid_123'), 'global_daily_table_uid_123');
  assert.equal(getCommunityMembershipDocId('com-nepal', 'uid_123'), 'com-nepal_uid_123');
  assert.equal(isValidPollOptionId('tea'), true);
  assert.equal(isValidPollOptionId('coffee_invalid'), false);
  assert.equal(isValidCommunityId('com-travel'), true);
  assert.equal(isValidCommunityId('com-unknown'), false);
  assert.equal(isValidRoomId('r-travel'), true);
  assert.equal(isValidRoomId('room_abc123_xy'), true);
  assert.equal(isValidRoomId('r-random'), false);
  assert.equal(COMMUNITY_LIMITS.DAILY_NOTE_MAX, 280);
  assert.equal(COMMUNITY_LIMITS.ROOM_MESSAGE_MAX, 1000);

  assert.equal(
    sanitizeCreateRoomInput({
      title: 'Hi',
      topic: '',
      category: 'Hangout',
      language: 'Nepali',
    }),
    null,
  );
  const created = sanitizeCreateRoomInput({
    title: '  Friday Chiya Adda  ',
    topic: '',
    category: 'Hangout',
    language: 'Nepali',
  });
  assert.equal(created?.title, 'Friday Chiya Adda');
  assert.ok(created && created.rules.length >= 1);

  const mergedRooms = mergeLiveRooms(INITIAL_APP_STATE.rooms, [
    {
      id: 'room_live_1',
      title: 'Night Music Room',
      topic: 'Chill songs and chat',
      description: 'Chill songs and chat',
      category: 'Hangout',
      language: 'Nepali',
      hostUid: 'u1',
      hostName: 'Purnima',
      hostInitials: 'PU',
      hostColor: '#6C4CF1',
      rules: ['Be kind.'],
      createdAtMs: 5000,
    },
  ]);
  assert.equal(mergedRooms[0].id, 'room_live_1');
  assert.equal(mergedRooms.length, INITIAL_APP_STATE.rooms.length + 1);
});

test('mergeLiveDailyPollVotes aggregates live Firestore votes and locates self vote', () => {
  const { options, selfVoteOptionId } = mergeLiveDailyPollVotes(
    DAILY_POLL_OPTIONS,
    [
      {
        id: 'global_daily_table_u1',
        topicId: 'global_daily_table',
        voterUid: 'u1',
        optionId: 'tea',
        createdAtMs: 1000,
      },
      {
        id: 'global_daily_table_u2',
        topicId: 'global_daily_table',
        voterUid: 'u2',
        optionId: 'tea',
        createdAtMs: 2000,
      },
      {
        id: 'global_daily_table_u3',
        topicId: 'global_daily_table',
        voterUid: 'u3',
        optionId: 'walk',
        createdAtMs: 3000,
      },
    ],
    'u2',
  );

  assert.equal(selfVoteOptionId, 'tea');
  assert.equal(options.find((o) => o.id === 'tea')?.votes, DAILY_POLL_OPTIONS[0].votes + 2);
  assert.equal(options.find((o) => o.id === 'walk')?.votes, DAILY_POLL_OPTIONS[1].votes + 1);
  assert.equal(options.find((o) => o.id === 'chat')?.votes, DAILY_POLL_OPTIONS[2].votes);
});

test('mergeLiveDailyNotes sorts live notes newest-first ahead of seed notes', () => {
  const now = 1_700_000_000_000;
  const merged = mergeLiveDailyNotes(
    [
      {
        id: 'note-old',
        topicId: 'global_daily_table',
        authorUid: 'u1',
        authorName: 'Sita',
        authorInitials: 'SI',
        avatarColor: '#6C4CF1',
        regionLabel: 'Nepal',
        text: 'First live note',
        createdAtMs: now - 120_000,
      },
      {
        id: 'note-new',
        topicId: 'global_daily_table',
        authorUid: 'u2',
        authorName: 'Ken',
        authorInitials: 'KE',
        avatarColor: '#22C7B8',
        regionLabel: 'Japan',
        text: 'Latest live note',
        createdAtMs: now - 10_000,
      },
    ],
    INITIAL_APP_STATE.dailyPromptReplies,
    now,
  );

  assert.equal(merged[0].id, 'note-new');
  assert.equal(merged[0].timestamp, 'Just now');
  assert.equal(merged[1].id, 'note-old');
  assert.equal(merged[1].timestamp, '2m ago');
  assert.equal(merged.length, 2 + INITIAL_APP_STATE.dailyPromptReplies.length);
});

test('mergeCommunityMemberCounts combines Firestore active memberships and user joined IDs', () => {
  const result = mergeCommunityMemberCounts(
    INITIAL_APP_STATE.communities,
    [
      { id: 'com-travel_u1', communityId: 'com-travel', uid: 'u1', active: true, createdAtMs: 1 },
      { id: 'com-travel_u2', communityId: 'com-travel', uid: 'u2', active: true, createdAtMs: 2 },
      { id: 'com-nepal_u1', communityId: 'com-nepal', uid: 'u1', active: true, createdAtMs: 3 },
    ],
    ['com-travel', 'com-nepal', 'com-invalid'],
  );

  assert.deepEqual(result.joinedIds, ['com-travel', 'com-nepal']);
  assert.equal(
    result.communities.find((c) => c.id === 'com-travel')?.memberCount,
    INITIAL_APP_STATE.communities[1].memberCount + 2,
  );
});

test('mergeRoomWithLiveMessages sorts live messages chronologically after starter room prompts', () => {
  const now = 1_700_000_000_000;
  const travelRoom = INITIAL_APP_STATE.rooms[0];
  const merged = mergeRoomWithLiveMessages(
    travelRoom,
    [
      {
        id: 'rm_live_2',
        roomId: 'r-travel',
        senderUid: 'u2',
        senderName: 'Bina',
        senderInitials: 'BI',
        avatarColor: '#2BAE7B',
        text: 'Second live msg',
        createdAtMs: now - 5_000,
      },
      {
        id: 'rm_live_1',
        roomId: 'r-travel',
        senderUid: 'u1',
        senderName: 'Arjun',
        senderInitials: 'AR',
        avatarColor: '#6C4CF1',
        text: 'First live msg',
        createdAtMs: now - 65_000,
      },
      {
        id: 'rm_other_room',
        roomId: 'r-tea',
        senderUid: 'u3',
        senderName: 'Other',
        senderInitials: 'OT',
        avatarColor: '#FF6B70',
        text: 'Wrong room',
        createdAtMs: now,
      },
    ],
    'u1',
    now,
  );

  assert.equal(merged.messages.length, travelRoom.messages.length + 2);
  const lastTwo = merged.messages.slice(-2);
  assert.equal(lastTwo[0].id, 'rm_live_1');
  assert.equal(lastTwo[0].isSelf, true);
  assert.equal(lastTwo[1].id, 'rm_live_2');
  assert.equal(lastTwo[1].isSelf, false);
});

test('mergeLiveTwoTruths, sanitizeTwoTruthsStatements, and mapFirestoreSafetyReports work cleanly', () => {
  assert.equal(sanitizeTwoTruthsStatements(['hi', 'Valid statement two', 'Valid statement three']), null);
  const validStmts = sanitizeTwoTruthsStatements([
    '  I climbed Poon Hill in spring.  ',
    'I bake cinnamon rolls every Sunday.',
    'I have three pet turtles named after planets.',
  ]);
  assert.ok(validStmts);

  const cards = mergeLiveTwoTruths(
    [
      {
        id: 'tt_1',
        status: 'published',
        authorUid: 'u1',
        authorName: 'Sita',
        authorInitials: 'SI',
        avatarColor: '#6C4CF1',
        regionLabel: 'Nepal',
        statements: validStmts!,
        lieIndex: 2,
        explanation: 'I actually have two cats instead!',
        createdAtMs: 5000,
      },
    ],
    INITIAL_TWO_TRUTHS,
  );
  assert.equal(cards[0].id, 'tt_1');
  assert.equal(cards.length, INITIAL_TWO_TRUTHS.length + 1);

  const now = 1_700_000_000_000;
  const reports = mapFirestoreSafetyReports(
    [
      {
        id: 'rep_1',
        reporterUid: 'u1',
        targetType: 'room',
        targetId: 'r-tea',
        targetName: 'Calm Tea & Music Corner',
        reason: 'Spam or suspicious link',
        details: 'Repeated link pasted in chat.',
        status: 'submitted',
        createdAtMs: now - 3 * 3600_000,
      },
    ],
    now,
  );
  assert.equal(reports.length, 1);
  assert.equal(reports[0].createdAt, '3h ago');
  assert.equal(formatRelativeTimestampMs(now - 500, now), 'Just now');
});

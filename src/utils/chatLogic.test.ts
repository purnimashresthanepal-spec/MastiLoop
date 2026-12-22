import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDraftConversationForPerson,
  buildParticipantMetadataForThread,
  clampChatText,
  encodeCallLogMessage,
  encodeQuotedReplyMessage,
  formatCallLogDurationLabel,
  formatCallLogSummary,
  formatChatPreviewText,
  getDirectThreadId,
  mapFirestoreMessagesToChatMessages,
  mergeFirestoreThreadsIntoConversations,
  MESSAGE_REACTIONS,
  MESSENGER_QUICK_REACTIONS,
  parseCallLogMessage,
  parseQuotedReplyMessage,
  type FirestoreDirectMessageDoc,
  type FirestoreDirectThreadDoc,
} from './chatLogic';
import type { Person, UserProfile } from '../types';

const sampleProfile: UserProfile = {
  uid: 'uid_b',
  username: 'maya_np',
  displayName: 'Maya',
  bio: 'Hello!',
  country: 'Nepal',
  language: 'English',
  interests: ['Games'],
  avatarColor: '#6C4CF1',
  avatarInitials: 'MA',
  ageConfirmed: true,
  privacy: {
    discoverableBy: 'everyone',
    messageRequests: 'requests',
    callsAllowedFrom: 'everyone',
    showActivityStatus: true,
  },
  badges: [],
  gamesPlayed: 0,
  dailyChallengeCompleted: false,
  streak: { current: 1, best: 1, lastActiveDate: null },
};

const samplePerson: Person = {
  id: 'uid_a',
  uid: 'uid_a',
  username: 'kenji_jp',
  name: 'Kenji',
  initials: 'KE',
  avatarColor: '#22C7B8',
  regionLabel: 'Japan',
  regionGroup: 'Worldwide',
  language: 'Japanese · English',
  interests: ['Games'],
  intro: 'Hey',
  isFriend: true,
  favoriteGame: 'world-quiz',
};

test('getDirectThreadId returns deterministic lexicographically sorted ID regardless of order', () => {
  assert.equal(getDirectThreadId('uid_b', 'uid_a'), 'uid_a_uid_b');
  assert.equal(getDirectThreadId('uid_a', 'uid_b'), 'uid_a_uid_b');
});

test('clampChatText trims whitespace and enforces 1000 character cap', () => {
  assert.equal(clampChatText('  Namaste!  '), 'Namaste!');
  assert.equal(clampChatText('x'.repeat(1200)).length, 1000);
});

test('buildParticipantMetadataForThread orders uidA and uidB consistently', () => {
  const meta = buildParticipantMetadataForThread({
    selfUid: 'uid_b',
    selfProfile: sampleProfile,
    peer: { ...samplePerson, uid: 'uid_a' },
  });
  assert.equal(meta.threadId, 'uid_a_uid_b');
  assert.equal(meta.uidA, 'uid_a');
  assert.equal(meta.uidB, 'uid_b');
  assert.deepEqual(meta.participants, ['uid_a', 'uid_b']);
  assert.equal(meta.uidAName, 'Kenji');
  assert.equal(meta.uidBName, 'Maya');
  assert.equal(meta.uidALanguage, 'Japanese');
});

test('mapFirestoreMessagesToChatMessages sorts chronologically and tags self vs other', () => {
  const now = 1_700_000_000_000;
  const msgs: FirestoreDirectMessageDoc[] = [
    {
      id: 'm2',
      threadId: 'uid_a_uid_b',
      senderUid: 'uid_a',
      targetUid: 'uid_b',
      text: 'Second',
      isVoiceNote: false,
      createdAtMs: now - 10_000,
    },
    {
      id: 'm1',
      threadId: 'uid_a_uid_b',
      senderUid: 'uid_b',
      targetUid: 'uid_a',
      text: 'First',
      isVoiceNote: false,
      createdAtMs: now - 120_000,
    },
  ];
  const mapped = mapFirestoreMessagesToChatMessages(msgs, 'uid_b', now);
  assert.equal(mapped.length, 2);
  assert.equal(mapped[0].id, 'm1');
  assert.equal(mapped[0].sender, 'self');
  assert.equal(mapped[1].id, 'm2');
  assert.equal(mapped[1].sender, 'other');
  assert.equal(mapped[1].timestamp, 'Now');
});

test('mergeFirestoreThreadsIntoConversations marks incoming request only for recipient and preserves sender in Chats', () => {
  const now = 1_700_000_000_000;
  const thread: FirestoreDirectThreadDoc = {
    id: 'uid_a_uid_b',
    uidA: 'uid_a',
    uidB: 'uid_b',
    participants: ['uid_a', 'uid_b'],
    status: 'request',
    requestedByUid: 'uid_a',
    uidAName: 'Kenji',
    uidAInitials: 'KE',
    uidAColor: '#22C7B8',
    uidARegion: 'Japan',
    uidALanguage: 'Japanese',
    uidBName: 'Maya',
    uidBInitials: 'MA',
    uidBColor: '#6C4CF1',
    uidBRegion: 'Nepal',
    uidBLanguage: 'English',
    lastMessageText: 'Hi Maya!',
    lastMessageSenderUid: 'uid_a',
    lastMessageAtMs: now - 30_000,
    unreadForA: 0,
    unreadForB: 1,
  };

  const recipientView = mergeFirestoreThreadsIntoConversations({
    threads: [thread],
    messagesByThreadId: {},
    draftConversations: [buildDraftConversationForPerson(samplePerson, 'uid_b')],
    people: [samplePerson],
    selfUid: 'uid_b',
    blockedIds: [],
    nowMs: now,
  });

  assert.equal(recipientView.length, 1);
  assert.equal(recipientView[0].isRequest, true);
  assert.equal(recipientView[0].unreadCount, 1);
  assert.equal(recipientView[0].lastMessagePreview, 'Hi Maya!');

  const senderView = mergeFirestoreThreadsIntoConversations({
    threads: [thread],
    messagesByThreadId: {},
    draftConversations: [],
    people: [],
    selfUid: 'uid_a',
    blockedIds: [],
    nowMs: now,
  });

  assert.equal(senderView.length, 1);
  assert.equal(senderView[0].isRequest, false);
  assert.equal(senderView[0].awaitingRequestAccept, true);
  assert.equal(senderView[0].personName, 'Maya');
});

test('mapFirestoreMessagesToChatMessages hides deletedForUids messages only for that user and maps isEdited', () => {
  const now = 1_700_000_000_000;
  const msgs: FirestoreDirectMessageDoc[] = [
    {
      id: 'm1',
      threadId: 'uid_a_uid_b',
      senderUid: 'uid_a',
      targetUid: 'uid_b',
      text: 'Edited text',
      isVoiceNote: false,
      editedAtMs: now - 5_000,
      deletedForUids: ['uid_b'],
      reaction: '😂',
      createdAtMs: now - 60_000,
    },
    {
      id: 'm2',
      threadId: 'uid_a_uid_b',
      senderUid: 'uid_b',
      targetUid: 'uid_a',
      text: 'Still visible',
      isVoiceNote: false,
      reaction: '',
      createdAtMs: now - 30_000,
    },
  ];

  const forB = mapFirestoreMessagesToChatMessages(msgs, 'uid_b', now);
  assert.equal(forB.length, 1);
  assert.equal(forB[0].id, 'm2');
  assert.equal(forB[0].reaction, undefined);

  const forA = mapFirestoreMessagesToChatMessages(msgs, 'uid_a', now);
  assert.equal(forA.length, 2);
  assert.equal(forA[0].isEdited, true);
  assert.equal(forA[0].reaction, '😂');
});

test('MESSAGE_REACTIONS includes Happy, Laugh, Sad, Cry, and Love emojis', () => {
  const labels = MESSAGE_REACTIONS.map((r) => r.label);
  assert.ok(labels.includes('Happy'));
  assert.ok(labels.includes('Laugh'));
  assert.ok(labels.includes('Sad'));
  assert.ok(labels.includes('Cry'));
  assert.ok(labels.includes('Love'));
  assert.ok(MESSENGER_QUICK_REACTIONS.length >= 6);
});

test('call log helpers encode, parse, and format missed and completed audio/video calls cleanly', () => {
  const missedAudio = encodeCallLogMessage({ mode: 'voice', status: 'missed', endedAtMs: 1_700_000_000_000 });
  const parsedMissed = parseCallLogMessage(missedAudio);
  assert.ok(parsedMissed);
  assert.equal(formatCallLogSummary(parsedMissed!), 'Missed audio call');
  assert.equal(formatChatPreviewText(missedAudio), 'Missed audio call');

  const missedVideo = encodeCallLogMessage({ mode: 'video', status: 'declined', endedAtMs: 1_700_000_000_000 });
  assert.equal(formatChatPreviewText(missedVideo), 'Missed video call');

  const completedVideo = encodeCallLogMessage({
    mode: 'video',
    status: 'ended',
    durationSec: 135,
    endedAtMs: 1_700_000_000_000,
  });
  assert.equal(formatCallLogDurationLabel(135), '2 min 15 sec');
  assert.equal(formatChatPreviewText(completedVideo), 'Video call · 2 min 15 sec');
  assert.equal(parseCallLogMessage('hello there'), null);
});

test('quoted reply helpers round-trip quote metadata and keep preview concise', () => {
  const encoded = encodeQuotedReplyMessage('Umesh [Friend]:', 'K gardai chau?', 'Movie herdai xu');
  const parsed = parseQuotedReplyMessage(encoded);
  assert.equal(parsed.quote?.name, 'Umesh Friend');
  assert.equal(parsed.quote?.snippet, 'K gardai chau?');
  assert.equal(parsed.text, 'Movie herdai xu');
  assert.equal(formatChatPreviewText(encoded), 'Movie herdai xu');
});

test('mapFirestoreMessagesToChatMessages tracks isSeen from peerLastReadAtMs and clears metadata on deleted tombstones', () => {
  const now = 1_700_000_000_000;
  const msgs: FirestoreDirectMessageDoc[] = [
    {
      id: 'm_seen',
      threadId: 'uid_a_uid_b',
      senderUid: 'uid_a',
      targetUid: 'uid_b',
      text: 'Already seen',
      isVoiceNote: false,
      createdAtMs: now - 60_000,
    },
    {
      id: 'm_unseen',
      threadId: 'uid_a_uid_b',
      senderUid: 'uid_a',
      targetUid: 'uid_b',
      text: 'Not yet seen',
      isVoiceNote: false,
      createdAtMs: now - 10_000,
    },
    {
      id: 'm_tombstone',
      threadId: 'uid_a_uid_b',
      senderUid: 'uid_a',
      targetUid: 'uid_b',
      text: '[deleted]',
      isVoiceNote: false,
      isDeletedForEveryone: true,
      reaction: '❤️',
      mediaType: 'image',
      mediaUrl: 'https://res.cloudinary.com/demo/image/upload/x.jpg',
      editedAtMs: now - 5_000,
      createdAtMs: now - 5_000,
    },
  ];

  const mapped = mapFirestoreMessagesToChatMessages(msgs, 'uid_a', now, now - 30_000);
  assert.equal(mapped[0].isSeen, true);
  assert.equal(mapped[1].isSeen, false);
  assert.equal(mapped[2].isDeletedForEveryone, true);
  assert.equal(mapped[2].reaction, undefined);
  assert.equal(mapped[2].mediaUrl, undefined);
  assert.equal(mapped[2].mediaType, undefined);
  assert.equal(mapped[2].isEdited, false);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDeterministicNotificationId,
  clampNotificationSnippet,
  countUnreadNotifications,
  extractMentionUsernames,
  formatNotificationCopy,
  parseTextWithMentions,
  resolveMentionedPeople,
  toggleMentionInCaption,
} from './notificationLogic';

test('extractMentionUsernames extracts unique lowercase @handles and ignores emails and metadata tags', () => {
  const input =
    'Chilling with @Alex_01 and @SITA_nepal! Email me@test.com [[thumb:https://example.com/@nope]] @alex_01';
  assert.deepEqual(extractMentionUsernames(input), ['alex_01', 'sita_nepal']);
  assert.deepEqual(extractMentionUsernames('no tags here'), []);
  assert.deepEqual(extractMentionUsernames('@ab too short'), []);
});

test('resolveMentionedPeople matches directory users and excludes self', () => {
  const people = [
    { id: 'u1', uid: 'u1', username: 'alex_k', name: 'Alex', isFriend: true },
    { id: 'u2', uid: 'u2', username: 'sita_r', name: 'Sita', isFriend: true },
    { id: 'me', uid: 'me', username: 'my_self', name: 'Me', isFriend: false },
  ];
  const matched = resolveMentionedPeople('Hi @alex_k and @my_self and @unknown', people, 'me');
  assert.deepEqual(
    matched.map((p) => p.uid),
    ['u1'],
  );
});

test('toggleMentionInCaption adds and removes mentions within maxLength', () => {
  const added = toggleMentionInCaption('Sunset vibes', 'alex_k', 160);
  assert.equal(added, 'Sunset vibes @alex_k');
  const removed = toggleMentionInCaption(added, 'alex_k', 160);
  assert.equal(removed, 'Sunset vibes');
  const capped = toggleMentionInCaption('12345', 'alex_k', 8);
  assert.equal(capped, '12345');
});

test('parseTextWithMentions splits text and @handles cleanly', () => {
  const parts = parseTextWithMentions('Hey @alex_k, check @sita_r!');
  assert.deepEqual(parts, [
    { type: 'text', value: 'Hey ' },
    { type: 'mention', value: '@alex_k', username: 'alex_k' },
    { type: 'text', value: ', check ' },
    { type: 'mention', value: '@sita_r', username: 'sita_r' },
    { type: 'text', value: '!' },
  ]);
});

test('clampNotificationSnippet strips hidden media metadata tags and truncates cleanly', () => {
  const raw = 'Great trip with @sita [[aud:80,90]] [[nomusbadge]] ♪ Song - Artist';
  assert.equal(clampNotificationSnippet(raw), 'Great trip with @sita');
  const long = 'a'.repeat(200);
  assert.equal(clampNotificationSnippet(long, 20).length, 20);
});

test('buildDeterministicNotificationId dedupes likes and friend requests with safe chars', () => {
  assert.equal(buildDeterministicNotificationId('post_like', 'post-1', 'uid-2'), 'like_post-1_uid-2');
  assert.equal(
    buildDeterministicNotificationId('friend_request', 'uid-9', 'uid-2'),
    'freq_uid-2_uid-9',
  );
  assert.equal(
    buildDeterministicNotificationId('friend_accept', 'uid-9', 'uid-2'),
    'facc_uid-2_uid-9',
  );
});

test('formatNotificationCopy and countUnreadNotifications produce clean Facebook-style copy', () => {
  assert.equal(
    formatNotificationCopy({ type: 'post_like', actorName: 'Alex', snippet: '' }).actionText,
    'liked your post.',
  );
  assert.equal(
    formatNotificationCopy({ type: 'post_mention', actorName: 'Sita', snippet: 'Fun day' }).actionText,
    'tagged you in a post.',
  );
  assert.equal(
    formatNotificationCopy({ type: 'story_mention', actorName: 'Sita', snippet: '' }).actionText,
    'mentioned you in their story.',
  );
  assert.equal(
    formatNotificationCopy({ type: 'room_invite', actorName: 'Sita', snippet: 'Chiya Talk' }).actionText,
    'invited you to a voice room.',
  );
  assert.match(
    buildDeterministicNotificationId('room_invite', 'room_abc123', 'uid-2'),
    /^rinv_room_abc123_uid-2_[a-z0-9]+$/,
  );
  assert.equal(
    countUnreadNotifications([{ read: false }, { read: true }, { read: false }]),
    2,
  );
});

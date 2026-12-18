import test from 'node:test';
import assert from 'node:assert/strict';
import type { ImageStatus, SocialPost } from '../types';
import {
  buildPostShareChatMessage,
  filterAndGroupActiveStatuses,
  filterAndSortPosts,
  formatRelativeTime,
  isStatusExpired,
  SOCIAL_LIMITS,
  validateCommentText,
  validatePostCaption,
  validateStatusCaption,
} from './socialFeedLogic';

test('post, status, and comment validators enforce blueprint lengths and required inputs', () => {
  assert.equal(validatePostCaption('', false).valid, false);
  assert.equal(validatePostCaption('Just text without photo', false).valid, false);
  assert.equal(validatePostCaption('', true).valid, true);
  assert.equal(validatePostCaption('Sunset hike!', true).valid, true);
  assert.equal(
    validatePostCaption('A'.repeat(SOCIAL_LIMITS.POST_CAPTION_MAX + 1), true).valid,
    false,
  );

  assert.equal(validateStatusCaption('Coffee break').valid, true);
  assert.equal(
    validateStatusCaption('S'.repeat(SOCIAL_LIMITS.STATUS_CAPTION_MAX + 1)).valid,
    false,
  );

  assert.equal(validateCommentText('   ').valid, false);
  assert.equal(validateCommentText('Love this view!').valid, true);
  assert.equal(
    validateCommentText('C'.repeat(SOCIAL_LIMITS.COMMENT_TEXT_MAX + 1)).valid,
    false,
  );
});

test('filterAndSortPosts respects blocked users, friend visibility, and reverse chronological order', () => {
  const posts: SocialPost[] = [
    {
      id: 'p1',
      authorUid: 'friend_1',
      authorName: 'Maya',
      authorInitials: 'MA',
      avatarColor: '#6C4CF1',
      regionLabel: 'Nepal',
      imageUrl: 'https://example.com/1.jpg',
      caption: 'Friend post',
      visibility: 'friends',
      likesCount: 2,
      commentsCount: 1,
      createdAtMs: 1000,
    },
    {
      id: 'p2',
      authorUid: 'stranger_1',
      authorName: 'Stranger',
      authorInitials: 'ST',
      avatarColor: '#22C7B8',
      regionLabel: 'Japan',
      imageUrl: 'https://example.com/2.jpg',
      caption: 'Friends-only stranger',
      visibility: 'friends',
      likesCount: 0,
      commentsCount: 0,
      createdAtMs: 2000,
    },
    {
      id: 'p3',
      authorUid: 'blocked_1',
      authorName: 'Blocked',
      authorInitials: 'BL',
      avatarColor: '#FF6B70',
      regionLabel: 'Spain',
      imageUrl: 'https://example.com/3.jpg',
      caption: 'Public blocked post',
      visibility: 'public',
      likesCount: 5,
      commentsCount: 0,
      createdAtMs: 3000,
    },
    {
      id: 'p4',
      authorUid: 'public_1',
      authorName: 'Kenji',
      authorInitials: 'KE',
      avatarColor: '#2BAE7B',
      regionLabel: 'Japan',
      imageUrl: 'https://example.com/4.jpg',
      caption: 'Public post',
      visibility: 'public',
      likesCount: 1,
      commentsCount: 0,
      createdAtMs: 2500,
    },
  ];

  const visible = filterAndSortPosts(posts, {
    selfUid: 'me',
    friendUids: ['friend_1'],
    blockedIds: ['blocked_1'],
  });

  assert.deepEqual(
    visible.map((p) => p.id),
    ['p4', 'p1'],
  );
});

test('filterAndGroupActiveStatuses hides expired statuses, enforces visibility, and puts self first', () => {
  const now = 10_000_000;
  const statuses: ImageStatus[] = [
    {
      id: 's_expired',
      authorUid: 'friend_1',
      authorName: 'Maya',
      authorInitials: 'MA',
      avatarColor: '#6C4CF1',
      imageUrl: 'https://example.com/exp.jpg',
      caption: 'Old',
      visibility: 'friends',
      viewsCount: 1,
      createdAtMs: now - 90_000_000,
      expiresAtMs: now - 1000,
    },
    {
      id: 's_friend',
      authorUid: 'friend_1',
      authorName: 'Maya',
      authorInitials: 'MA',
      avatarColor: '#6C4CF1',
      imageUrl: 'https://example.com/f.jpg',
      caption: 'Fresh tea',
      visibility: 'friends',
      viewsCount: 2,
      createdAtMs: now - 60_000,
      expiresAtMs: now + 3_600_000,
    },
    {
      id: 's_me',
      authorUid: 'me',
      authorName: 'Alex',
      authorInitials: 'AL',
      avatarColor: '#22C7B8',
      imageUrl: 'https://example.com/me.jpg',
      caption: 'My status',
      visibility: 'friends',
      viewsCount: 0,
      createdAtMs: now - 120_000,
      expiresAtMs: now + 3_600_000,
    },
  ];

  assert.equal(isStatusExpired(now - 1, now), true);
  assert.equal(isStatusExpired(now + 10_000, now), false);

  const grouped = filterAndGroupActiveStatuses(statuses, {
    selfUid: 'me',
    friendUids: ['friend_1'],
    blockedIds: [],
    nowMs: now,
  });

  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].authorUid, 'me');
  assert.equal(grouped[1].authorUid, 'friend_1');
  assert.equal(grouped[1].statuses.length, 1);
  assert.equal(grouped[1].hasUnviewed, true);
});

test('formatRelativeTime and buildPostShareChatMessage produce clean labels', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeTime(now - 10_000, now), 'Just now');
  assert.equal(formatRelativeTime(now - 120_000, now), '2 min ago');
  assert.equal(formatRelativeTime(now - 7_200_000, now), '2h ago');
  assert.match(
    buildPostShareChatMessage({ authorName: 'Maya', caption: 'Mountain sunrise!' }),
    /Maya.*Mountain sunrise/,
  );
});

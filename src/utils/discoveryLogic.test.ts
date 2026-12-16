import test from 'node:test';
import assert from 'node:assert/strict';
import type { FriendRequestItem, Person } from '../types';
import {
  filterDiscoverableUsers,
  getFriendRequestId,
  getOrderedFriendshipId,
  getRelationshipStatus,
  mapRemoteUserToPerson,
  mergeRemoteAndRequestPeople,
  searchPeopleDirectory,
  sortPeopleForDirectory,
  splitFriendRequestsForUser,
} from './discoveryLogic';

test('getOrderedFriendshipId produces sorted deterministic IDs regardless of argument order', () => {
  assert.equal(getOrderedFriendshipId('user_b', 'user_a'), 'user_a_user_b');
  assert.equal(getOrderedFriendshipId('user_a', 'user_b'), 'user_a_user_b');
  assert.equal(getFriendRequestId('sender_1', 'receiver_2'), 'sender_1_receiver_2');
});

test('mapRemoteUserToPerson respects showActivityStatus privacy and friendship status', () => {
  const personOnline = mapRemoteUserToPerson(
    {
      uid: 'u2',
      username: 'kenji_jp',
      displayName: 'Kenji',
      country: 'Japan',
      language: 'Japanese',
      interests: ['Music', 'Drawing'],
      bio: 'Sketching daily',
      isOnline: true,
      showActivityStatus: true,
    },
    new Set(['u2']),
    new Set(),
  );
  assert.equal(personOnline.isFriend, true);
  assert.equal(personOnline.isOnline, true);
  assert.equal(personOnline.activityStatus, 'Online now');
  assert.equal(personOnline.regionGroup, 'Worldwide');

  const personHiddenPresence = mapRemoteUserToPerson(
    {
      uid: 'u3',
      username: 'maya_np',
      displayName: 'Maya',
      country: 'Nepal',
      language: 'Nepali',
      interests: ['Travel'],
      isOnline: true,
      showActivityStatus: false,
    },
    new Set(),
    new Set(['u3']),
  );
  assert.equal(personHiddenPresence.isFriend, false);
  assert.equal(personHiddenPresence.friendRequestSent, true);
  assert.equal(personHiddenPresence.isOnline, false);
  assert.equal(personHiddenPresence.activityStatus, undefined);
  assert.equal(personHiddenPresence.regionGroup, 'Nepal');
});

test('filterDiscoverableUsers filters by country, language, interest, @username query, selfUid, and blocks', () => {
  const people: Person[] = [
    {
      id: 'self_1',
      uid: 'self_1',
      username: 'alex_orbit',
      name: 'Alex',
      initials: 'AL',
      avatarColor: '#6C4CF1',
      country: 'Nepal',
      regionLabel: 'Nepal',
      regionGroup: 'Nepal',
      language: 'English',
      interests: ['Games', 'Music'],
      intro: 'Self profile',
      isFriend: false,
      favoriteGame: 'world-quiz',
    },
    {
      id: 'u2',
      uid: 'u2',
      username: 'kenji_tokyo',
      name: 'Kenji',
      initials: 'KT',
      avatarColor: '#22C7B8',
      country: 'Japan',
      regionLabel: 'Japan',
      regionGroup: 'Worldwide',
      language: 'Japanese · English',
      interests: ['Drawing', 'Music'],
      intro: 'Coffee and sketches',
      isFriend: false,
      favoriteGame: 'draw-guess',
    },
    {
      id: 'u3',
      uid: 'u3',
      username: 'maya_np',
      name: 'Maya',
      initials: 'MS',
      avatarColor: '#6C4CF1',
      country: 'Nepal',
      regionLabel: 'Nepal',
      regionGroup: 'Nepal',
      language: 'Nepali · English',
      interests: ['Travel', 'Quiz'],
      intro: 'Mountain trails',
      isFriend: true,
      favoriteGame: 'world-quiz',
    },
    {
      id: 'u4',
      uid: 'u4',
      username: 'blocked_user',
      name: 'Blocked',
      initials: 'BL',
      avatarColor: '#FF6B70',
      country: 'Spain',
      regionLabel: 'Spain',
      regionGroup: 'Worldwide',
      language: 'Spanish',
      interests: ['Music'],
      intro: 'Should not appear',
      isFriend: false,
      favoriteGame: 'two-truths',
    },
  ];

  const allVisible = filterDiscoverableUsers(people, {
    query: '',
    region: 'Worldwide',
    country: 'All',
    language: 'All',
    interest: 'All',
    blockedIds: ['u4'],
    selfUid: 'self_1',
  });
  assert.deepEqual(allVisible.map((p) => p.id), ['u2', 'u3']);

  const byHandle = filterDiscoverableUsers(people, {
    query: '@kenji_tokyo',
    region: 'Worldwide',
    country: 'All',
    language: 'All',
    interest: 'All',
    blockedIds: ['u4'],
    selfUid: 'self_1',
  });
  assert.deepEqual(byHandle.map((p) => p.id), ['u2']);

  const byCountryAndLang = filterDiscoverableUsers(people, {
    query: '',
    region: 'Worldwide',
    country: 'Nepal',
    language: 'Nepali',
    interest: 'Quiz',
    blockedIds: [],
    selfUid: 'self_1',
  });
  assert.deepEqual(byCountryAndLang.map((p) => p.id), ['u3']);
});

test('getRelationshipStatus and splitFriendRequestsForUser map incoming/outgoing/friend states', () => {
  const requests: FriendRequestItem[] = [
    {
      id: 'u2_u1',
      fromUid: 'u2',
      toUid: 'u1',
      fromName: 'Kenji',
      fromUsername: 'kenji_tokyo',
      fromAvatarColor: '#22C7B8',
      fromInitials: 'KT',
      fromRegion: 'Japan',
      fromLanguage: 'Japanese',
      status: 'pending',
    },
    {
      id: 'u1_u3',
      fromUid: 'u1',
      toUid: 'u3',
      fromName: 'Alex',
      fromUsername: 'alex_orbit',
      fromAvatarColor: '#6C4CF1',
      fromInitials: 'AL',
      fromRegion: 'Nepal',
      fromLanguage: 'English',
      status: 'pending',
    },
    {
      id: 'u1_u4',
      fromUid: 'u1',
      toUid: 'u4',
      fromName: 'Alex',
      fromUsername: 'alex_orbit',
      fromAvatarColor: '#6C4CF1',
      fromInitials: 'AL',
      fromRegion: 'Nepal',
      fromLanguage: 'English',
      status: 'rejected',
    },
  ];

  const split = splitFriendRequestsForUser(requests, 'u1');
  assert.equal(split.incomingPending.length, 1);
  assert.equal(split.outgoingPending.length, 1);

  const incomingSet = new Set(split.incomingPending.map((r) => r.fromUid));
  const outgoingSet = new Set(split.outgoingPending.map((r) => r.toUid));
  const friendSet = new Set(['u5']);

  assert.equal(
    getRelationshipStatus({ id: 'u2', uid: 'u2', isFriend: false }, incomingSet, outgoingSet, friendSet),
    'incoming_pending',
  );
  assert.equal(
    getRelationshipStatus({ id: 'u3', uid: 'u3', isFriend: false }, incomingSet, outgoingSet, friendSet),
    'outgoing_pending',
  );
  assert.equal(
    getRelationshipStatus({ id: 'u5', uid: 'u5', isFriend: false }, incomingSet, outgoingSet, friendSet),
    'friend',
  );
  assert.equal(
    getRelationshipStatus({ id: 'u6', uid: 'u6', isFriend: false }, incomingSet, outgoingSet, friendSet),
    'none',
  );
});

test('searchPeopleDirectory, sortPeopleForDirectory, and mergeRemoteAndRequestPeople handle all logged-in users', () => {
  const merged = mergeRemoteAndRequestPeople(
    [
      { uid: 'u_self', displayName: 'Self User', username: 'self_u' },
      { uid: 'u_alpha', displayName: 'Zara', username: 'zara_np', country: 'Nepal', isOnline: true, showActivityStatus: true },
      { uid: 'u_friend', displayName: 'Bina', username: 'bina_ktm', country: 'Nepal', isOnline: false },
    ],
    [
      {
        id: 'u_hidden_u_self',
        fromUid: 'u_hidden',
        toUid: 'u_self',
        fromName: 'Aarav',
        fromUsername: 'aarav_ktm',
        fromAvatarColor: '#22C7B8',
        fromInitials: 'AA',
        fromRegion: 'Nepal',
        fromLanguage: 'Nepali',
        status: 'pending',
      },
    ],
    new Set(['u_friend']),
    new Set(),
    'u_self',
  );

  assert.equal(merged.length, 3);
  assert.ok(merged.every((p) => p.uid !== 'u_self'));
  assert.ok(merged.some((p) => p.uid === 'u_hidden' && p.name === 'Aarav'));

  const sorted = sortPeopleForDirectory(
    merged,
    new Set(['u_hidden']),
    new Set(),
    new Set(['u_friend']),
  );
  assert.deepEqual(
    sorted.map((p) => p.uid),
    ['u_hidden', 'u_friend', 'u_alpha'],
  );

  assert.deepEqual(
    searchPeopleDirectory(sorted, '@zara_np').map((p) => p.uid),
    ['u_alpha'],
  );
  assert.equal(searchPeopleDirectory(sorted, '').length, 3);
});


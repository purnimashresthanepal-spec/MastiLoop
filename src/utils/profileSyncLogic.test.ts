import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_APP_STATE } from '../data/seedData';
import {
  buildPrivateAccountPayload,
  mergeAuthAndFirestoreProfile,
  PROFILE_LIMITS,
  sanitizeUserProfileForFirestore,
} from './profileSyncLogic';

test('sanitizeUserProfileForFirestore enforces blueprint volumetric limits and omits PII', () => {
  const sanitized = sanitizeUserProfileForFirestore(
    {
      ...INITIAL_APP_STATE.profile,
      displayName: '   A very long international traveler name beyond twenty-eight chars   ',
      bio: 'B'.repeat(400),
      interests: ['Games', 'Music', 'Travel', 'Food', 'Culture', 'Movies'],
      avatarColor: 'not-a-hex',
    },
    {
      uid: 'uid_abc_123',
      displayName: 'Fallback Name',
      photoURL: 'https://example.com/avatar.jpg',
    },
  );

  assert.equal(sanitized.uid, 'uid_abc_123');
  assert.ok(sanitized.displayName.length <= PROFILE_LIMITS.DISPLAY_NAME_MAX);
  assert.ok(sanitized.bio.length <= PROFILE_LIMITS.BIO_MAX);
  assert.equal(sanitized.interests.length, PROFILE_LIMITS.INTERESTS_MAX);
  assert.equal(sanitized.avatarColor, '#6C4CF1');
  assert.equal(sanitized.photoURL, 'https://example.com/avatar.jpg');
  assert.equal('email' in sanitized, false);
});

test('buildPrivateAccountPayload isolates email PII for private/info doc', () => {
  const payload = buildPrivateAccountPayload({
    uid: 'uid_1',
    email: 'traveler@example.com',
    emailVerified: true,
    providerId: 'google.com',
  });

  assert.equal(payload.uid, 'uid_1');
  assert.equal(payload.email, 'traveler@example.com');
  assert.equal(payload.emailVerified, true);
  assert.equal(payload.ageConfirmed, true);
});

test('mergeAuthAndFirestoreProfile hydrates existing Firestore user data and falls back cleanly', () => {
  const mergedRemote = mergeAuthAndFirestoreProfile(
    INITIAL_APP_STATE.profile,
    { uid: 'uid_remote', displayName: 'Remote Google', photoURL: 'https://example.com/p.png' },
    {
      uid: 'uid_remote',
      displayName: 'Purnima',
      bio: 'Tea and world trivia',
      country: 'Nepal',
      language: 'Nepali',
      interests: ['Culture', 'Travel', 'Music'],
      avatarColor: '#22C7B8',
      avatarInitials: 'PU',
      streakCurrent: 6,
      streakBest: 9,
      streakLastActiveDate: '2026-12-15',
    },
  );

  assert.equal(mergedRemote.uid, 'uid_remote');
  assert.equal(mergedRemote.displayName, 'Purnima');
  assert.equal(mergedRemote.country, 'Nepal');
  assert.equal(mergedRemote.streak.current, 6);
  assert.equal(mergedRemote.streak.best, 9);

  const mergedNew = mergeAuthAndFirestoreProfile(
    INITIAL_APP_STATE.profile,
    { uid: 'uid_new', displayName: 'Sita Sharma', photoURL: null },
    null,
  );
  assert.equal(mergedNew.displayName, 'Sita Sharma');
  assert.equal(mergedNew.avatarInitials, 'SS');
});

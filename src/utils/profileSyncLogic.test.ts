import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_APP_STATE } from '../data/seedData';
import {
  buildPrivateAccountPayload,
  formatFirebaseErrorMessage,
  formatJoinDate,
  generateDefaultUsername,
  mergeAuthAndFirestoreProfile,
  needsStage2Migration,
  normalizeUsername,
  PROFILE_LIMITS,
  sanitizeUserProfileForFirestore,
  validateUsername,
} from './profileSyncLogic';

test('username helpers normalize, validate, and generate deterministic fallback handles', () => {
  assert.equal(normalizeUsername('  @Maya.Nepal! '), 'maya_nepal');
  assert.equal(validateUsername('maya_nepal').valid, true);
  assert.equal(validateUsername('ab').valid, false);
  assert.equal(validateUsername('Bad Handle').valid, false);

  const generated = generateDefaultUsername('Sita Sharma', 'qV8JszmIXV');
  assert.match(generated, PROFILE_LIMITS.USERNAME_PATTERN);
  assert.ok(generated.startsWith('sita_sharma_'));
});

test('sanitizeUserProfileForFirestore enforces blueprint volumetric limits, Stage 2 counters, and omits PII', () => {
  const sanitized = sanitizeUserProfileForFirestore(
    {
      ...INITIAL_APP_STATE.profile,
      username: '  @Traveler_99 ',
      displayName: '   A very long international traveler name beyond twenty-eight chars   ',
      bio: 'B'.repeat(400),
      interests: ['Games', 'Music', 'Travel', 'Food', 'Culture', 'Movies'],
      avatarColor: 'not-a-hex',
      friendsCount: 12,
      postsCount: 4,
    },
    {
      uid: 'uid_abc_123',
      displayName: 'Fallback Name',
      photoURL: 'https://example.com/avatar.jpg',
    },
  );

  assert.equal(sanitized.uid, 'uid_abc_123');
  assert.equal(sanitized.username, 'traveler_99');
  assert.ok(sanitized.displayName.length <= PROFILE_LIMITS.DISPLAY_NAME_MAX);
  assert.ok(sanitized.bio.length <= PROFILE_LIMITS.BIO_MAX);
  assert.equal(sanitized.interests.length, PROFILE_LIMITS.INTERESTS_MAX);
  assert.equal(sanitized.avatarColor, '#6C4CF1');
  assert.equal(sanitized.photoURL, 'https://example.com/avatar.jpg');
  assert.equal(sanitized.friendsCount, 12);
  assert.equal(sanitized.postsCount, 4);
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

test('mergeAuthAndFirestoreProfile hydrates Stage 2 fields and formats join dates', () => {
  assert.equal(formatJoinDate({ seconds: 1796083200 }), 'Joined Dec 2026');

  const mergedRemote = mergeAuthAndFirestoreProfile(
    INITIAL_APP_STATE.profile,
    { uid: 'uid_remote', displayName: 'Remote Google', photoURL: 'https://example.com/p.png' },
    {
      uid: 'uid_remote',
      username: 'purnima_np',
      displayName: 'Purnima',
      bio: 'Tea and world trivia',
      country: 'Nepal',
      language: 'Nepali',
      interests: ['Culture', 'Travel', 'Music'],
      avatarColor: '#22C7B8',
      avatarInitials: 'PU',
      friendsCount: 7,
      postsCount: 2,
      streakCurrent: 6,
      streakBest: 9,
      streakLastActiveDate: '2026-12-15',
      createdAt: { seconds: 1796083200 },
    },
  );

  assert.equal(mergedRemote.uid, 'uid_remote');
  assert.equal(mergedRemote.username, 'purnima_np');
  assert.equal(mergedRemote.displayName, 'Purnima');
  assert.equal(mergedRemote.country, 'Nepal');
  assert.equal(mergedRemote.friendsCount, 7);
  assert.equal(mergedRemote.postsCount, 2);
  assert.equal(mergedRemote.joinDate, 'Joined Dec 2026');
  assert.equal(mergedRemote.streak.current, 6);
  assert.equal(mergedRemote.streak.best, 9);

  const mergedNew = mergeAuthAndFirestoreProfile(
    INITIAL_APP_STATE.profile,
    { uid: 'uid_new', displayName: 'Sita Sharma', photoURL: null },
    null,
  );
  assert.equal(mergedNew.displayName, 'Sita Sharma');
  assert.equal(mergedNew.avatarInitials, 'SS');
  assert.match(mergedNew.username ?? '', PROFILE_LIMITS.USERNAME_PATTERN);
});

test('needsStage2Migration detects missing Stage 2 fields and formatFirebaseErrorMessage unwraps structured errors', () => {
  assert.equal(needsStage2Migration(null), false);
  assert.equal(needsStage2Migration({ displayName: 'Alex' }), true);
  assert.equal(
    needsStage2Migration({ username: 'alex_1', friendsCount: 0 }),
    true,
  );
  assert.equal(
    needsStage2Migration({ username: 'alex_1', friendsCount: 0, postsCount: 0 }),
    false,
  );

  const permErr = new Error(
    JSON.stringify({ error: 'Missing or insufficient permissions.', operationType: 'update' }),
  );
  assert.match(formatFirebaseErrorMessage(permErr, 'fallback'), /security rules/i);

  const quotaErr = new Error(JSON.stringify({ error: 'resource-exhausted: Quota exceeded' }));
  assert.match(formatFirebaseErrorMessage(quotaErr, 'fallback'), /quota/i);

  const takenErr = new Error('@alex_orbit is already taken.');
  assert.equal(formatFirebaseErrorMessage(takenErr, 'fallback'), '@alex_orbit is already taken.');
});

test('sanitizeUserProfileForFirestore handles coverPhotoURL, clamped coverPositionY, and explicit photo removal', () => {
  const withCover = sanitizeUserProfileForFirestore(
    {
      ...INITIAL_APP_STATE.profile,
      photoURL: '',
      coverPhotoURL: 'https://example.com/cover.jpg',
      coverPositionY: 140,
    },
    {
      uid: 'uid_cover',
      displayName: 'Alex',
      photoURL: 'https://example.com/google-old.jpg',
    },
  );
  assert.equal(withCover.photoURL, undefined);
  assert.equal(withCover.coverPhotoURL, 'https://example.com/cover.jpg');
  assert.equal(withCover.coverPositionY, 100);
});

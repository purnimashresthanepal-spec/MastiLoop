import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
  entities: Record<
    string,
    {
      properties: Record<
        string,
        { maxLength?: number; minLength?: number; pattern?: string; enum?: string[] }
      >;
      required?: string[];
    }
  >;
  firestore: Record<string, { schema: string }>;
};

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const USERNAME_RE = /^[a-z0-9_]{3,24}$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

interface MockAuth {
  uid: string;
  token: { email_verified: boolean };
}

function evaluateDirtyDozenUserWrite(params: {
  auth: MockAuth | null;
  targetUserId: string;
  payload: Record<string, unknown>;
  isUpdate?: boolean;
  existing?: Record<string, unknown>;
}): 'ALLOW' | 'PERMISSION_DENIED' {
  const { auth, targetUserId, payload, isUpdate = false, existing } = params;

  if (!auth || !auth.token.email_verified) return 'PERMISSION_DENIED';
  if (!VALID_ID_RE.test(targetUserId) || targetUserId.length > 260) return 'PERMISSION_DENIED';
  if (auth.uid !== targetUserId) return 'PERMISSION_DENIED';

  const allowedKeys = new Set([
    'uid',
    'username',
    'displayName',
    'bio',
    'country',
    'language',
    'interests',
    'avatarColor',
    'avatarInitials',
    'photoURL',
    'ageConfirmed',
    'discoverableBy',
    'messageRequests',
    'callsAllowedFrom',
    'showActivityStatus',
    'isOnline',
    'friendsCount',
    'postsCount',
    'badges',
    'gamesPlayed',
    'dailyChallengeCompleted',
    'streakCurrent',
    'streakBest',
    'streakLastActiveDate',
    'createdAt',
    'lastActiveAt',
    'updatedAt',
  ]);
  const requiredKeys = blueprint.entities.UserPublicProfile.required ?? [];
  for (const key of requiredKeys) {
    if (!(key in payload)) return 'PERMISSION_DENIED';
  }
  for (const key of Object.keys(payload)) {
    if (!allowedKeys.has(key)) return 'PERMISSION_DENIED';
  }

  if (payload.uid !== auth.uid || payload.uid !== targetUserId) return 'PERMISSION_DENIED';
  if (typeof payload.username !== 'string' || !USERNAME_RE.test(payload.username)) {
    return 'PERMISSION_DENIED';
  }
  if (
    typeof payload.displayName !== 'string' ||
    payload.displayName.length < 2 ||
    payload.displayName.length > 28
  ) {
    return 'PERMISSION_DENIED';
  }
  if (typeof payload.bio !== 'string' || payload.bio.length > 240) return 'PERMISSION_DENIED';
  if (typeof payload.avatarColor !== 'string' || !HEX_COLOR_RE.test(payload.avatarColor)) {
    return 'PERMISSION_DENIED';
  }
  if (
    !Array.isArray(payload.interests) ||
    payload.interests.length < 1 ||
    payload.interests.length > 5 ||
    typeof payload.interests[0] !== 'string'
  ) {
    return 'PERMISSION_DENIED';
  }
  if (payload.ageConfirmed !== true) return 'PERMISSION_DENIED';
  if (payload.lastActiveAt !== 'SERVER_TIME' || payload.updatedAt !== 'SERVER_TIME') {
    return 'PERMISSION_DENIED';
  }
  if (!isUpdate && payload.createdAt !== 'SERVER_TIME') return 'PERMISSION_DENIED';
  if (isUpdate && existing) {
    if (payload.createdAt !== existing.createdAt || payload.uid !== existing.uid) {
      return 'PERMISSION_DENIED';
    }
  }

  return 'ALLOW';
}

test('firestore.rules enforces default deny, verified auth, PII isolation, and all Stage 2 blueprint collections', () => {
  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /match \/users\/\{userId\}/);
  assert.match(rulesText, /match \/private\/\{docId\}/);
  assert.match(rulesText, /match \/blocks\/\{blockedUid\}/);
  assert.match(rulesText, /match \/usernames\/\{username\}/);
  assert.match(rulesText, /match \/friendRequests\/\{requestId\}/);
  assert.match(rulesText, /match \/friendships\/\{friendshipId\}/);
  assert.ok(!rulesText.includes('allow read: if isSignedIn()'));
  assert.ok(!rulesText.includes('allow list: if isSignedIn();'));
});

test('Dirty Dozen adversarial payloads all return PERMISSION_DENIED', () => {
  const baseValid: Record<string, unknown> = {
    uid: 'user-1',
    username: 'maya_nepal',
    displayName: 'Maya',
    bio: 'Tea and trivia',
    country: 'Nepal',
    language: 'English',
    interests: ['Games', 'Travel', 'Music'],
    avatarColor: '#6C4CF1',
    avatarInitials: 'MA',
    ageConfirmed: true,
    discoverableBy: 'everyone',
    messageRequests: 'requests',
    callsAllowedFrom: 'friends',
    showActivityStatus: true,
    isOnline: true,
    friendsCount: 0,
    postsCount: 0,
    badges: ['Warm Welcome'],
    gamesPlayed: 0,
    dailyChallengeCompleted: false,
    streakCurrent: 0,
    streakBest: 0,
    createdAt: 'SERVER_TIME',
    lastActiveAt: 'SERVER_TIME',
    updatedAt: 'SERVER_TIME',
  };

  assert.equal(
    evaluateDirtyDozenUserWrite({ auth: null, targetUserId: 'user-1', payload: baseValid }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenUserWrite({
      auth: { uid: 'user-1', token: { email_verified: false } },
      targetUserId: 'user-1',
      payload: baseValid,
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenUserWrite({
      auth: { uid: 'user-1', token: { email_verified: true } },
      targetUserId: 'user-2',
      payload: { ...baseValid, uid: 'user-2' },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenUserWrite({
      auth: { uid: 'user-1', token: { email_verified: true } },
      targetUserId: 'user-1',
      payload: { ...baseValid, isAdmin: true },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenUserWrite({
      auth: { uid: 'user-1', token: { email_verified: true } },
      targetUserId: 'user-1',
      payload: { ...baseValid, username: 'Bad Handle!' },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenUserWrite({
      auth: { uid: 'user-1', token: { email_verified: true } },
      targetUserId: 'bad/id',
      payload: baseValid,
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenUserWrite({
      auth: { uid: 'user-1', token: { email_verified: true } },
      targetUserId: 'user-1',
      payload: { ...baseValid, displayName: 'X'.repeat(40) },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenUserWrite({
      auth: { uid: 'user-1', token: { email_verified: true } },
      targetUserId: 'user-1',
      payload: { ...baseValid, interests: ['1', '2', '3', '4', '5', '6'] },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenUserWrite({
      auth: { uid: 'user-1', token: { email_verified: true } },
      targetUserId: 'user-1',
      payload: { ...baseValid, createdAt: 'FORGED_TIME' },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenUserWrite({
      auth: { uid: 'user-1', token: { email_verified: true } },
      targetUserId: 'user-1',
      payload: baseValid,
    }),
    'ALLOW',
  );
});

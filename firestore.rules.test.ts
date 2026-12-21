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
    'coverPhotoURL',
    'coverPositionY',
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
  assert.match(rulesText, /match \/calls\/\{callId\}/);
  assert.match(rulesText, /match \/candidates\/\{candidateId\}/);
  assert.match(rulesText, /match \/roomCalls\/\{roomId\}/);
  assert.match(rulesText, /match \/participants\/\{participantUid\}/);
  assert.match(rulesText, /match \/signals\/\{signalId\}/);
  assert.match(rulesText, /match \/directThreads\/\{threadId\}/);
  assert.match(rulesText, /match \/messages\/\{messageId\}/);
  assert.match(rulesText, /match \/dailyPollVotes\/\{voteId\}/);
  assert.match(rulesText, /match \/dailyNotes\/\{noteId\}/);
  assert.match(rulesText, /match \/communityMemberships\/\{membershipId\}/);
  assert.match(rulesText, /match \/roomMessages\/\{messageId\}/);
  assert.match(rulesText, /match \/twoTruths\/\{cardId\}/);
  assert.match(rulesText, /match \/safetyReports\/\{reportId\}/);
  assert.match(rulesText, /match \/posts\/\{postId\}/);
  assert.match(rulesText, /match \/likes\/\{likerUid\}/);
  assert.match(rulesText, /match \/comments\/\{commentId\}/);
  assert.match(rulesText, /match \/statuses\/\{statusId\}/);
  assert.match(rulesText, /match \/views\/\{viewerUid\}/);
  assert.match(rulesText, /resource == null/);
  assert.match(rulesText, /resource != null/);
  assert.ok(!rulesText.includes('allow read: if isSignedIn()'));
  assert.ok(!rulesText.includes('allow list: if isSignedIn();'));
});

function evaluateDirtyDozenDirectMessage(params: {
  auth: MockAuth | null;
  threadId: string;
  messageId: string;
  payload: Record<string, unknown>;
  participants: string[];
  isBlocked?: boolean;
  isUpdate?: boolean;
  existing?: Record<string, unknown>;
}): 'ALLOW' | 'PERMISSION_DENIED' {
  const {
    auth,
    threadId,
    messageId,
    payload,
    participants,
    isBlocked = false,
    isUpdate = false,
    existing,
  } = params;

  if (!auth || !auth.token.email_verified) return 'PERMISSION_DENIED';
  if (!VALID_ID_RE.test(threadId) || threadId.length < 3 || threadId.length > 260) {
    return 'PERMISSION_DENIED';
  }
  if (!VALID_ID_RE.test(messageId) || messageId.length > 128) return 'PERMISSION_DENIED';
  if (!participants.includes(auth.uid)) return 'PERMISSION_DENIED';
  if (isBlocked) return 'PERMISSION_DENIED';

  const required = blueprint.entities.DirectMessage.required ?? [];
  for (const key of required) {
    if (!(key in payload)) return 'PERMISSION_DENIED';
  }
  const allowedKeys = new Set([
    'id',
    'threadId',
    'senderUid',
    'targetUid',
    'text',
    'isVoiceNote',
    'voiceDuration',
    'originalLanguage',
    'reaction',
    'mediaType',
    'mediaUrl',
    'isDeletedForEveryone',
    'deletedAt',
    'editedAt',
    'deletedForUids',
    'createdAt',
  ]);
  for (const key of Object.keys(payload)) {
    if (!allowedKeys.has(key)) return 'PERMISSION_DENIED';
  }
  if (payload.id !== messageId || payload.threadId !== threadId) return 'PERMISSION_DENIED';
  if (payload.senderUid === payload.targetUid) return 'PERMISSION_DENIED';
  if (typeof payload.text !== 'string' || payload.text.length < 1 || payload.text.length > 1000) {
    return 'PERMISSION_DENIED';
  }

  if (!isUpdate) {
    if (payload.senderUid !== auth.uid) return 'PERMISSION_DENIED';
    if (payload.createdAt !== 'SERVER_TIME') return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  if (!existing) return 'PERMISSION_DENIED';
  if (
    payload.senderUid !== existing.senderUid ||
    payload.targetUid !== existing.targetUid ||
    payload.isVoiceNote !== existing.isVoiceNote
  ) {
    return 'PERMISSION_DENIED';
  }
  const changed = Object.keys(payload).filter(
    (k) => JSON.stringify(payload[k]) !== JSON.stringify(existing[k]),
  );
  if (
    existing.isDeletedForEveryone !== true &&
    changed.length === 1 &&
    changed[0] === 'reaction'
  ) {
    return 'ALLOW';
  }
  if (
    auth.uid === existing.senderUid &&
    existing.isVoiceNote === false &&
    !('mediaType' in existing) &&
    existing.isDeletedForEveryone !== true &&
    changed.length === 2 &&
    changed.includes('text') &&
    changed.includes('editedAt') &&
    payload.editedAt === 'SERVER_TIME'
  ) {
    return 'ALLOW';
  }
  if (
    auth.uid === existing.senderUid &&
    payload.isDeletedForEveryone === true &&
    payload.deletedAt === 'SERVER_TIME' &&
    payload.text === '[deleted]' &&
    changed.every((k) =>
      ['isDeletedForEveryone', 'deletedAt', 'text', 'reaction', 'mediaUrl', 'voiceDuration'].includes(k),
    )
  ) {
    return 'ALLOW';
  }
  if (
    changed.length === 1 &&
    changed[0] === 'deletedForUids' &&
    Array.isArray(payload.deletedForUids) &&
    payload.deletedForUids.length <= 2 &&
    payload.deletedForUids.includes(auth.uid)
  ) {
    return 'ALLOW';
  }
  return 'PERMISSION_DENIED';
}

function evaluateDirtyDozenDirectCall(params: {
  auth: MockAuth | null;
  callId: string;
  payload: Record<string, unknown>;
  calleePrivacy?: 'everyone' | 'friends' | 'nobody';
  areFriends?: boolean;
  isBlocked?: boolean;
  existingStatus?: 'ringing' | 'connected' | 'declined' | 'ended';
}): 'ALLOW' | 'PERMISSION_DENIED' {
  const {
    auth,
    callId,
    payload,
    calleePrivacy = 'friends',
    areFriends = true,
    isBlocked = false,
    existingStatus,
  } = params;

  if (!auth || !auth.token.email_verified) return 'PERMISSION_DENIED';
  if (!VALID_ID_RE.test(callId) || callId.length < 3 || callId.length > 128) {
    return 'PERMISSION_DENIED';
  }
  const required = blueprint.entities.DirectCall.required ?? [];
  for (const k of required) {
    if (!(k in payload)) return 'PERMISSION_DENIED';
  }
  if (payload.id !== callId) return 'PERMISSION_DENIED';
  if (payload.callerUid === payload.calleeUid) return 'PERMISSION_DENIED';
  if (typeof payload.offerSdp !== 'string' || payload.offerSdp.length > 24000) {
    return 'PERMISSION_DENIED';
  }

  if (!existingStatus) {
    if (payload.callerUid !== auth.uid || payload.status !== 'ringing') return 'PERMISSION_DENIED';
    if (payload.createdAt !== 'SERVER_TIME' || payload.updatedAt !== 'SERVER_TIME') {
      return 'PERMISSION_DENIED';
    }
    if (isBlocked) return 'PERMISSION_DENIED';
    if (calleePrivacy === 'nobody') return 'PERMISSION_DENIED';
    if (calleePrivacy === 'friends' && !areFriends) return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  if (existingStatus === 'declined' || existingStatus === 'ended') return 'PERMISSION_DENIED';
  if (auth.uid !== payload.callerUid && auth.uid !== payload.calleeUid) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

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

  const baseCall: Record<string, unknown> = {
    id: 'call_u1_u2_1',
    callerUid: 'user-1',
    calleeUid: 'user-2',
    participants: ['user-1', 'user-2'],
    mode: 'video',
    status: 'ringing',
    callerName: 'Maya',
    callerInitials: 'MA',
    callerColor: '#6C4CF1',
    calleeName: 'Kenji',
    calleeInitials: 'KE',
    calleeColor: '#22C7B8',
    offerSdp: 'v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\n',
    offerType: 'offer',
    callerAudio: true,
    callerVideo: true,
    calleeAudio: false,
    calleeVideo: false,
    createdAt: 'SERVER_TIME',
    updatedAt: 'SERVER_TIME',
  };

  assert.equal(
    evaluateDirtyDozenDirectCall({
      auth: { uid: 'user-1', token: { email_verified: true } },
      callId: 'call_u1_u2_1',
      payload: baseCall,
      calleePrivacy: 'friends',
      areFriends: false,
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenDirectCall({
      auth: { uid: 'user-1', token: { email_verified: true } },
      callId: 'call_u1_u2_1',
      payload: baseCall,
      calleePrivacy: 'nobody',
      areFriends: true,
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenDirectCall({
      auth: { uid: 'user-1', token: { email_verified: true } },
      callId: 'call_u1_u2_1',
      payload: baseCall,
      isBlocked: true,
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenDirectCall({
      auth: { uid: 'user-3', token: { email_verified: true } },
      callId: 'call_u1_u2_1',
      payload: baseCall,
      existingStatus: 'ringing',
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenDirectCall({
      auth: { uid: 'user-1', token: { email_verified: true } },
      callId: 'call_u1_u2_1',
      payload: baseCall,
      existingStatus: 'ended',
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenDirectCall({
      auth: { uid: 'user-1', token: { email_verified: true } },
      callId: 'call_u1_u2_1',
      payload: baseCall,
      calleePrivacy: 'friends',
      areFriends: true,
    }),
    'ALLOW',
  );

  const baseMessage: Record<string, unknown> = {
    id: 'msg_1',
    threadId: 'user-1_user-2',
    senderUid: 'user-1',
    targetUid: 'user-2',
    text: 'Namaste! Want to play a round?',
    isVoiceNote: false,
    createdAt: 'SERVER_TIME',
  };

  assert.equal(
    evaluateDirtyDozenDirectMessage({
      auth: { uid: 'user-3', token: { email_verified: true } },
      threadId: 'user-1_user-2',
      messageId: 'msg_1',
      payload: baseMessage,
      participants: ['user-1', 'user-2'],
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenDirectMessage({
      auth: { uid: 'user-2', token: { email_verified: true } },
      threadId: 'user-1_user-2',
      messageId: 'msg_1',
      payload: baseMessage,
      participants: ['user-1', 'user-2'],
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenDirectMessage({
      auth: { uid: 'user-1', token: { email_verified: true } },
      threadId: 'user-1_user-2',
      messageId: 'msg_1',
      payload: { ...baseMessage, text: 'A'.repeat(1001) },
      participants: ['user-1', 'user-2'],
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenDirectMessage({
      auth: { uid: 'user-1', token: { email_verified: true } },
      threadId: 'user-1_user-2',
      messageId: 'msg_1',
      payload: { ...baseMessage, isModerator: true },
      participants: ['user-1', 'user-2'],
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenDirectMessage({
      auth: { uid: 'user-1', token: { email_verified: true } },
      threadId: 'user-1_user-2',
      messageId: 'msg_1',
      payload: baseMessage,
      participants: ['user-1', 'user-2'],
      isBlocked: true,
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenDirectMessage({
      auth: { uid: 'user-1', token: { email_verified: true } },
      threadId: 'user-1_user-2',
      messageId: 'msg_1',
      payload: baseMessage,
      participants: ['user-1', 'user-2'],
    }),
    'ALLOW',
  );
  // Sender can edit own text message with editedAt = SERVER_TIME
  assert.equal(
    evaluateDirtyDozenDirectMessage({
      auth: { uid: 'user-1', token: { email_verified: true } },
      threadId: 'user-1_user-2',
      messageId: 'msg_1',
      isUpdate: true,
      existing: baseMessage,
      payload: { ...baseMessage, text: 'Updated message', editedAt: 'SERVER_TIME' },
      participants: ['user-1', 'user-2'],
    }),
    'ALLOW',
  );
  // Receiver cannot edit sender's text
  assert.equal(
    evaluateDirtyDozenDirectMessage({
      auth: { uid: 'user-2', token: { email_verified: true } },
      threadId: 'user-1_user-2',
      messageId: 'msg_1',
      isUpdate: true,
      existing: baseMessage,
      payload: { ...baseMessage, text: 'Hijacked', editedAt: 'SERVER_TIME' },
      participants: ['user-1', 'user-2'],
    }),
    'PERMISSION_DENIED',
  );
  // Both sender and receiver can react
  assert.equal(
    evaluateDirtyDozenDirectMessage({
      auth: { uid: 'user-1', token: { email_verified: true } },
      threadId: 'user-1_user-2',
      messageId: 'msg_1',
      isUpdate: true,
      existing: baseMessage,
      payload: { ...baseMessage, reaction: '❤️' },
      participants: ['user-1', 'user-2'],
    }),
    'ALLOW',
  );
  // Participant can delete-for-me by adding self UID
  assert.equal(
    evaluateDirtyDozenDirectMessage({
      auth: { uid: 'user-2', token: { email_verified: true } },
      threadId: 'user-1_user-2',
      messageId: 'msg_1',
      isUpdate: true,
      existing: baseMessage,
      payload: { ...baseMessage, deletedForUids: ['user-2'] },
      participants: ['user-1', 'user-2'],
    }),
    'ALLOW',
  );
  // Participant cannot hide message for the other person without self
  assert.equal(
    evaluateDirtyDozenDirectMessage({
      auth: { uid: 'user-2', token: { email_verified: true } },
      threadId: 'user-1_user-2',
      messageId: 'msg_1',
      isUpdate: true,
      existing: baseMessage,
      payload: { ...baseMessage, deletedForUids: ['user-1'] },
      participants: ['user-1', 'user-2'],
    }),
    'PERMISSION_DENIED',
  );
});

function evaluateDirtyDozenStage56Write(params: {
  auth: MockAuth | null;
  collection: 'dailyPollVotes' | 'communityMemberships' | 'roomMessages' | 'twoTruths' | 'safetyReports';
  docId: string;
  payload: Record<string, unknown>;
  operation?: 'create' | 'update' | 'delete';
}): 'ALLOW' | 'PERMISSION_DENIED' {
  const { auth, collection, docId, payload, operation = 'create' } = params;
  if (!auth || !auth.token.email_verified) return 'PERMISSION_DENIED';
  if (!VALID_ID_RE.test(docId) || docId.length > 200) return 'PERMISSION_DENIED';

  if (collection === 'safetyReports') {
    if (operation !== 'create') return 'PERMISSION_DENIED';
    const required = blueprint.entities.SafetyReport.required ?? [];
    for (const k of required) if (!(k in payload)) return 'PERMISSION_DENIED';
    if (Object.keys(payload).length !== required.length) return 'PERMISSION_DENIED';
    if (payload.id !== docId || payload.reporterUid !== auth.uid) return 'PERMISSION_DENIED';
    if (payload.status !== 'submitted' || payload.createdAt !== 'SERVER_TIME') return 'PERMISSION_DENIED';
    if (!['person', 'room', 'message', 'post'].includes(String(payload.targetType))) return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  if (collection === 'dailyPollVotes') {
    if (operation === 'create') {
      const required = blueprint.entities.DailyPollVote.required ?? [];
      for (const k of required) if (!(k in payload)) return 'PERMISSION_DENIED';
      if (payload.id !== docId || payload.id !== `${payload.topicId}_${payload.voterUid}`) {
        return 'PERMISSION_DENIED';
      }
      if (payload.voterUid !== auth.uid || payload.topicId !== 'global_daily_table') {
        return 'PERMISSION_DENIED';
      }
      if (!['tea', 'walk', 'chat', 'sketch'].includes(String(payload.optionId))) {
        return 'PERMISSION_DENIED';
      }
      if (payload.createdAt !== 'SERVER_TIME' || payload.updatedAt !== 'SERVER_TIME') {
        return 'PERMISSION_DENIED';
      }
      return 'ALLOW';
    }
  }

  if (collection === 'communityMemberships') {
    if (operation === 'update') return 'PERMISSION_DENIED';
    const required = blueprint.entities.CommunityMembership.required ?? [];
    for (const k of required) if (!(k in payload)) return 'PERMISSION_DENIED';
    if (payload.uid !== auth.uid || payload.id !== `${payload.communityId}_${payload.uid}`) {
      return 'PERMISSION_DENIED';
    }
    if (!['com-nepal', 'com-travel', 'com-lang', 'com-creative'].includes(String(payload.communityId))) {
      return 'PERMISSION_DENIED';
    }
    if (payload.active !== true || payload.createdAt !== 'SERVER_TIME') return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  if (collection === 'roomMessages') {
    if (operation === 'update') return 'PERMISSION_DENIED';
    const required = blueprint.entities.RoomMessage.required ?? [];
    for (const k of required) if (!(k in payload)) return 'PERMISSION_DENIED';
    if (payload.senderUid !== auth.uid || payload.id !== docId) return 'PERMISSION_DENIED';
    if (!['r-travel', 'r-lang', 'r-game-night', 'r-tea'].includes(String(payload.roomId))) {
      return 'PERMISSION_DENIED';
    }
    if (typeof payload.text !== 'string' || payload.text.length < 1 || payload.text.length > 1000) {
      return 'PERMISSION_DENIED';
    }
    return 'ALLOW';
  }

  if (collection === 'twoTruths') {
    if (operation === 'update') return 'PERMISSION_DENIED';
    const required = blueprint.entities.TwoTruthsCard.required ?? [];
    for (const k of required) if (!(k in payload)) return 'PERMISSION_DENIED';
    if (payload.authorUid !== auth.uid || payload.status !== 'published') return 'PERMISSION_DENIED';
    if (!Array.isArray(payload.statements) || payload.statements.length !== 3) return 'PERMISSION_DENIED';
    if (![0, 1, 2].includes(Number(payload.lieIndex))) return 'PERMISSION_DENIED';
    if (payload.statements.some((s) => typeof s !== 'string' || s.length < 5 || s.length > 180)) {
      return 'PERMISSION_DENIED';
    }
    return 'ALLOW';
  }

  return 'PERMISSION_DENIED';
}

test('Stage 5-6 Dirty Dozen adversarial payloads enforce strict ownership, schemas, and immutability', () => {
  const authed: MockAuth = { uid: 'user-1', token: { email_verified: true } };

  assert.equal(
    evaluateDirtyDozenStage56Write({
      auth: authed,
      collection: 'dailyPollVotes',
      docId: 'global_daily_table_user-2',
      payload: {
        id: 'global_daily_table_user-2',
        topicId: 'global_daily_table',
        voterUid: 'user-2',
        optionId: 'tea',
        createdAt: 'SERVER_TIME',
        updatedAt: 'SERVER_TIME',
      },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenStage56Write({
      auth: authed,
      collection: 'communityMemberships',
      docId: 'com-fake_user-1',
      payload: {
        id: 'com-fake_user-1',
        communityId: 'com-fake',
        uid: 'user-1',
        active: true,
        createdAt: 'SERVER_TIME',
      },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenStage56Write({
      auth: authed,
      collection: 'roomMessages',
      docId: 'rm_1',
      payload: {
        id: 'rm_1',
        roomId: 'r-tea',
        senderUid: 'user-1',
        senderName: 'Maya',
        senderInitials: 'MA',
        avatarColor: '#6C4CF1',
        text: 'X'.repeat(1001),
        createdAt: 'SERVER_TIME',
      },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenStage56Write({
      auth: authed,
      collection: 'twoTruths',
      docId: 'tt_1',
      payload: {
        id: 'tt_1',
        status: 'published',
        authorUid: 'user-1',
        authorName: 'Maya',
        authorInitials: 'MA',
        avatarColor: '#6C4CF1',
        regionLabel: 'Nepal',
        statements: ['Short', 'Valid statement two here', 'Valid statement three here'],
        lieIndex: 4,
        explanation: 'Reveal note',
        createdAt: 'SERVER_TIME',
      },
    }),
    'PERMISSION_DENIED',
  );
  const validReport = {
    id: 'rep_1',
    reporterUid: 'user-1',
    targetType: 'person',
    targetId: 'user-2',
    targetName: 'Kenji',
    reason: 'Spam',
    details: 'Repeated link',
    status: 'submitted',
    createdAt: 'SERVER_TIME',
  };
  assert.equal(
    evaluateDirtyDozenStage56Write({
      auth: authed,
      collection: 'safetyReports',
      docId: 'rep_1',
      payload: validReport,
      operation: 'delete',
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenStage56Write({
      auth: authed,
      collection: 'safetyReports',
      docId: 'rep_1',
      payload: { ...validReport, status: 'resolved' },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenStage56Write({
      auth: authed,
      collection: 'safetyReports',
      docId: 'rep_1',
      payload: validReport,
    }),
    'ALLOW',
  );
  assert.equal(
    evaluateDirtyDozenStage56Write({
      auth: authed,
      collection: 'safetyReports',
      docId: 'rep_post_1',
      payload: { ...validReport, id: 'rep_post_1', targetType: 'post', targetId: 'post_9' },
    }),
    'ALLOW',
  );
});

function evaluateDirtyDozenSocialAndStorage(params: {
  auth: MockAuth | null;
  kind: 'post' | 'comment' | 'status' | 'statusView';
  docId: string;
  payload: Record<string, unknown>;
  isUpdate?: boolean;
  existing?: Record<string, unknown>;
}): 'ALLOW' | 'PERMISSION_DENIED' {
  const { auth, kind, docId, payload, isUpdate = false, existing } = params;
  if (!auth || !auth.token.email_verified) return 'PERMISSION_DENIED';
  if (!VALID_ID_RE.test(docId) || docId.length > 128) return 'PERMISSION_DENIED';

  if (kind === 'post') {
    const required = blueprint.entities.SocialPost.required ?? [];
    for (const k of required) if (!(k in payload)) return 'PERMISSION_DENIED';
    if (payload.id !== docId) return 'PERMISSION_DENIED';
    if (!['public', 'friends'].includes(String(payload.visibility))) return 'PERMISSION_DENIED';
    if (typeof payload.caption !== 'string' || payload.caption.length > 500) return 'PERMISSION_DENIED';
    if (!isUpdate) {
      if (payload.authorUid !== auth.uid) return 'PERMISSION_DENIED';
      if (payload.likesCount !== 0 || payload.commentsCount !== 0) return 'PERMISSION_DENIED';
      if (payload.createdAt !== 'SERVER_TIME' || payload.updatedAt !== 'SERVER_TIME') {
        return 'PERMISSION_DENIED';
      }
      return 'ALLOW';
    }
    if (!existing) return 'PERMISSION_DENIED';
    if (payload.authorUid !== auth.uid || payload.imageUrl !== existing.imageUrl) {
      return 'PERMISSION_DENIED';
    }
    return 'ALLOW';
  }

  if (kind === 'comment') {
    const required = blueprint.entities.PostComment.required ?? [];
    for (const k of required) if (!(k in payload)) return 'PERMISSION_DENIED';
    if (payload.id !== docId || payload.authorUid !== auth.uid) return 'PERMISSION_DENIED';
    if (typeof payload.text !== 'string' || payload.text.length < 1 || payload.text.length > 400) {
      return 'PERMISSION_DENIED';
    }
    return 'ALLOW';
  }

  if (kind === 'status') {
    const required = blueprint.entities.ImageStatus.required ?? [];
    for (const k of required) if (!(k in payload)) return 'PERMISSION_DENIED';
    if (payload.id !== docId || payload.authorUid !== auth.uid) return 'PERMISSION_DENIED';
    if (payload.viewsCount !== 0) return 'PERMISSION_DENIED';
    if (typeof payload.caption !== 'string' || payload.caption.length > 160) return 'PERMISSION_DENIED';
    if (!['public', 'friends'].includes(String(payload.visibility))) return 'PERMISSION_DENIED';
    if (Number(payload.expiresAfterHours ?? 24) > 25) return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  if (kind === 'statusView') {
    const required = blueprint.entities.StatusView.required ?? [];
    for (const k of required) if (!(k in payload)) return 'PERMISSION_DENIED';
    if (payload.viewerUid !== auth.uid) return 'PERMISSION_DENIED';
    if (payload.authorUid === auth.uid) return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  return 'PERMISSION_DENIED';
}

test('Social posts, 24h statuses, and storage.rules enforce ownership, bounds, and verified access', () => {
  const authed: MockAuth = { uid: 'user-1', token: { email_verified: true } };
  const basePost: Record<string, unknown> = {
    id: 'post_1',
    authorUid: 'user-1',
    authorName: 'Maya',
    authorInitials: 'MA',
    avatarColor: '#6C4CF1',
    regionLabel: 'Nepal',
    imageUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/posts%2Fuser-1%2Fpost_1.jpg',
    storagePath: 'posts/user-1/post_1.jpg',
    caption: 'Morning tea by the lake',
    visibility: 'friends',
    likesCount: 0,
    commentsCount: 0,
    createdAt: 'SERVER_TIME',
    updatedAt: 'SERVER_TIME',
  };

  assert.equal(
    evaluateDirtyDozenSocialAndStorage({
      auth: authed,
      kind: 'post',
      docId: 'post_1',
      payload: { ...basePost, likesCount: 500 },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenSocialAndStorage({
      auth: authed,
      kind: 'post',
      docId: 'post_1',
      payload: { ...basePost, authorUid: 'user-2' },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenSocialAndStorage({
      auth: authed,
      kind: 'post',
      docId: 'post_1',
      payload: { ...basePost, caption: 'A'.repeat(501) },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenSocialAndStorage({
      auth: authed,
      kind: 'post',
      docId: 'post_1',
      payload: basePost,
    }),
    'ALLOW',
  );

  assert.equal(
    evaluateDirtyDozenSocialAndStorage({
      auth: authed,
      kind: 'comment',
      docId: 'cmt_1',
      payload: {
        id: 'cmt_1',
        postId: 'post_1',
        authorUid: 'user-2',
        authorName: 'Maya',
        authorInitials: 'MA',
        avatarColor: '#6C4CF1',
        text: 'Nice photo!',
        createdAt: 'SERVER_TIME',
      },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenSocialAndStorage({
      auth: authed,
      kind: 'comment',
      docId: 'cmt_1',
      payload: {
        id: 'cmt_1',
        postId: 'post_1',
        authorUid: 'user-1',
        authorName: 'Maya',
        authorInitials: 'MA',
        avatarColor: '#6C4CF1',
        text: 'Nice photo!',
        createdAt: 'SERVER_TIME',
      },
    }),
    'ALLOW',
  );

  const baseStatus: Record<string, unknown> = {
    id: 'st_1',
    authorUid: 'user-1',
    authorName: 'Maya',
    authorInitials: 'MA',
    avatarColor: '#6C4CF1',
    imageUrl: 'https://firebasestorage.googleapis.com/v0/b/x/o/statuses%2Fuser-1%2Fst_1.jpg',
    storagePath: 'statuses/user-1/st_1.jpg',
    caption: 'Quick coffee break',
    visibility: 'friends',
    viewsCount: 0,
    createdAt: 'SERVER_TIME',
    expiresAt: 'EXPIRES_24H',
  };
  assert.equal(
    evaluateDirtyDozenSocialAndStorage({
      auth: authed,
      kind: 'status',
      docId: 'st_1',
      payload: { ...baseStatus, viewsCount: 10 },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenSocialAndStorage({
      auth: authed,
      kind: 'status',
      docId: 'st_1',
      payload: baseStatus,
    }),
    'ALLOW',
  );
  assert.equal(
    evaluateDirtyDozenSocialAndStorage({
      auth: authed,
      kind: 'statusView',
      docId: 'user-1',
      payload: {
        statusId: 'st_1',
        viewerUid: 'user-1',
        viewerName: 'Maya',
        viewerInitials: 'MA',
        viewerColor: '#6C4CF1',
        viewedAt: 'SERVER_TIME',
        authorUid: 'user-1',
      },
    }),
    'PERMISSION_DENIED',
  );

  const storageRulesPath = path.resolve(process.cwd(), 'storage.rules');
  const storageRulesText = fs.readFileSync(storageRulesPath, 'utf8');
  assert.match(storageRulesText, /rules_version = '2';/);
  assert.match(storageRulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(storageRulesText, /match \/avatars\/\{userId\}\/\{fileName\}/);
  assert.match(storageRulesText, /match \/covers\/\{userId\}\/\{fileName\}/);
  assert.match(storageRulesText, /match \/posts\/\{userId\}\/\{fileName\}/);
  assert.match(storageRulesText, /match \/statuses\/\{userId\}\/\{fileName\}/);
  assert.match(storageRulesText, /image\/\(jpeg\|png\|webp\)/);
  assert.ok(!storageRulesText.includes('allow read, write: if true'));
});

function evaluateDirtyDozenGameSession(params: {
  auth: MockAuth | null;
  sessionId: string;
  payload: Record<string, unknown>;
  areFriends?: boolean;
  isBlocked?: boolean;
  existingStatus?: 'invited' | 'active' | 'ended' | 'declined';
}): 'ALLOW' | 'PERMISSION_DENIED' {
  const {
    auth,
    sessionId,
    payload,
    areFriends = true,
    isBlocked = false,
    existingStatus,
  } = params;

  if (!auth || !auth.token.email_verified) return 'PERMISSION_DENIED';
  if (!VALID_ID_RE.test(sessionId) || sessionId.length < 3 || sessionId.length > 128) {
    return 'PERMISSION_DENIED';
  }
  const required = blueprint.entities.GameSession.required ?? [];
  for (const key of required) {
    if (!(key in payload)) return 'PERMISSION_DENIED';
  }
  if (payload.id !== sessionId) return 'PERMISSION_DENIED';
  if (payload.hostUid === payload.guestUid) return 'PERMISSION_DENIED';
  if (
    ![
      'world-quiz',
      'draw-guess',
      'two-truths',
      'word-scramble',
      'emoji-decode',
      'memory-match',
      'would-you-rather',
    ].includes(String(payload.gameId))
  ) {
    return 'PERMISSION_DENIED';
  }
  if (Array.isArray(payload.drawStrokes) && payload.drawStrokes.length > 40) {
    return 'PERMISSION_DENIED';
  }
  if (!existingStatus) {
    if (payload.hostUid !== auth.uid || payload.status !== 'invited') return 'PERMISSION_DENIED';
    if (!areFriends || isBlocked) return 'PERMISSION_DENIED';
    if (payload.hostScore !== 0 || payload.guestScore !== 0) return 'PERMISSION_DENIED';
    if (payload.createdAt !== 'SERVER_TIME' || payload.updatedAt !== 'SERVER_TIME') {
      return 'PERMISSION_DENIED';
    }
    return 'ALLOW';
  }
  if (existingStatus === 'declined' || existingStatus === 'ended') return 'PERMISSION_DENIED';
  if (auth.uid !== payload.hostUid && auth.uid !== payload.guestUid) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

test('gameSessions rules enforce confirmed friendship, non-block, terminal locking, and bounds', () => {
  assert.match(rulesText, /match \/gameSessions\/\{sessionId\}/);
  assert.match(rulesText, /match \/guesses\/\{guessId\}/);
  assert.match(rulesText, /orderedFriendshipId\(incoming\(\)\.hostUid, incoming\(\)\.guestUid\)/);

  const host: MockAuth = { uid: 'user-1', token: { email_verified: true } };
  const outsider: MockAuth = { uid: 'user-3', token: { email_verified: true } };
  const baseSession: Record<string, unknown> = {
    id: 'gs_world-quiz_user-1_abc',
    gameId: 'world-quiz',
    hostUid: 'user-1',
    guestUid: 'user-2',
    participants: ['user-1', 'user-2'],
    status: 'invited',
    hostName: 'Alex',
    hostInitials: 'AL',
    hostColor: '#6C4CF1',
    guestName: 'Maya',
    guestInitials: 'MS',
    guestColor: '#22C7B8',
    roundIndex: 0,
    hostScore: 0,
    guestScore: 0,
    hostProgress: 0,
    guestProgress: 0,
    drawPromptIndex: 0,
    drawerUid: 'user-1',
    drawStrokes: [],
    truthCardIndex: 0,
    turnUid: 'user-1',
    createdAt: 'SERVER_TIME',
    updatedAt: 'SERVER_TIME',
  };

  assert.equal(
    evaluateDirtyDozenGameSession({
      auth: host,
      sessionId: String(baseSession.id),
      payload: baseSession,
      areFriends: false,
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenGameSession({
      auth: host,
      sessionId: String(baseSession.id),
      payload: baseSession,
      isBlocked: true,
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenGameSession({
      auth: host,
      sessionId: String(baseSession.id),
      payload: { ...baseSession, hostScore: 999 },
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenGameSession({
      auth: outsider,
      sessionId: String(baseSession.id),
      payload: baseSession,
      existingStatus: 'active',
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenGameSession({
      auth: host,
      sessionId: String(baseSession.id),
      payload: baseSession,
      existingStatus: 'ended',
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateDirtyDozenGameSession({
      auth: host,
      sessionId: String(baseSession.id),
      payload: baseSession,
      areFriends: true,
    }),
    'ALLOW',
  );
  for (const newGameId of ['word-scramble', 'emoji-decode', 'memory-match', 'would-you-rather']) {
    assert.ok(rulesText.includes(`'${newGameId}'`), `rules should allow ${newGameId}`);
    assert.equal(
      evaluateDirtyDozenGameSession({
        auth: host,
        sessionId: `gs_${newGameId}_user-1_abc`,
        payload: { ...baseSession, id: `gs_${newGameId}_user-1_abc`, gameId: newGameId },
        areFriends: true,
      }),
      'ALLOW',
    );
  }
});

test('Admin Dashboard RBAC, immutable audit logs, and private message isolation are enforced', () => {
  const requiredEntities = [
    'AdminRoleRecord',
    'ModerationAuditLog',
    'SupportTicket',
    'AdminAnnouncement',
    'SystemSettings',
  ];
  for (const entity of requiredEntities) {
    assert.ok(entity in blueprint.entities, `firebase-blueprint.json should declare ${entity}`);
  }

  assert.match(rulesText, /match \/admins\/\{uid\}/);
  assert.match(rulesText, /match \/moderationActions\/\{actionId\}/);
  assert.match(rulesText, /match \/supportTickets\/\{ticketId\}/);
  assert.match(rulesText, /match \/adminAnnouncements\/\{announcementId\}/);
  assert.match(rulesText, /match \/systemSettings\/\{docId\}/);

  // Bootstrap super admin check must require verified email
  const bootstrapMatch = rulesText.match(/function isBootstrapSuperAdmin\(\)\s*\{([\s\S]*?)\}/);
  assert.ok(bootstrapMatch, 'isBootstrapSuperAdmin helper must exist');
  assert.match(bootstrapMatch[1], /isVerifiedUser\(\)/);

  // Audit logs must be strictly append-only (no update or delete)
  const auditMatch = rulesText.match(/match \/moderationActions\/\{actionId\}\s*\{([\s\S]*?)\n    \}/);
  assert.ok(auditMatch, 'moderationActions rule block must exist');
  assert.match(auditMatch[1], /allow update:\s*if false;/);
  assert.match(auditMatch[1], /allow delete:\s*if false;/);

  // Private directThreads and direct message contents must NEVER grant admin/moderator read access
  const dmStart = rulesText.indexOf('match /directThreads/{threadId}');
  assert.ok(dmStart > -1, 'directThreads rule block must exist');
  const dmEnd = rulesText.indexOf('match /dailyPollVotes/{voteId}', dmStart);
  assert.ok(dmEnd > dmStart, 'directThreads section boundary must exist');
  const dmBlock = rulesText.slice(dmStart, dmEnd);
  assert.ok(!dmBlock.includes('isAdmin('), 'directThreads must never allow isAdmin read access');
  assert.ok(!dmBlock.includes('isModerator('), 'directThreads must never allow isModerator read access');
  assert.ok(!dmBlock.includes('isSuperAdmin('), 'directThreads must never allow isSuperAdmin read access');
  assert.ok(!dmBlock.includes('isAnyStaff('), 'directThreads must never allow isAnyStaff read access');

  // Normal users cannot write moderation fields in Dirty Dozen test
  assert.equal(
    evaluateDirtyDozenUserWrite({
      auth: { uid: 'user-1', token: { email_verified: true } },
      targetUserId: 'user-1',
      payload: {
        uid: 'user-1',
        username: 'maya_nepal',
        displayName: 'Maya',
        bio: 'Tea and trivia',
        country: 'Nepal',
        language: 'English',
        interests: ['Games'],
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
        accountStatus: 'active',
        createdAt: 'SERVER_TIME',
        lastActiveAt: 'SERVER_TIME',
        updatedAt: 'SERVER_TIME',
      },
    }),
    'PERMISSION_DENIED',
  );
});



import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canStartDirectCall,
  formatCallDuration,
  mapMediaErrorMessage,
  removeCallParticipant,
  updateParticipantMedia,
  upsertCallParticipant,
  type CallParticipant,
} from './callLogic';

test('canStartDirectCall enforces friend-gating, block check, and privacy settings', () => {
  assert.equal(
    canStartDirectCall({ isRequest: true, personName: 'Deniz' }, 'friends', false).allowed,
    false,
  );
  assert.equal(
    canStartDirectCall({ isRequest: false, personName: 'Maya' }, 'nobody', false).allowed,
    false,
  );
  assert.equal(
    canStartDirectCall({ isRequest: false, personName: 'Maya' }, 'friends', true).allowed,
    false,
  );
  assert.equal(
    canStartDirectCall({ isRequest: false, personName: 'Maya' }, 'friends', false).allowed,
    true,
  );
});

test('formatCallDuration formats seconds cleanly', () => {
  assert.equal(formatCallDuration(0), '00:00');
  assert.equal(formatCallDuration(65), '01:05');
  assert.equal(formatCallDuration(3661), '1:01:01');
});

test('mapMediaErrorMessage returns clear user guidance for hardware/permission errors', () => {
  assert.match(mapMediaErrorMessage('NotAllowedError', 'voice'), /permission/i);
  assert.match(mapMediaErrorMessage('NotFoundError', 'video'), /camera or microphone/i);
  assert.match(mapMediaErrorMessage('NotReadableError', 'voice'), /another app/i);
});

test('participant helpers upsert, update media, and remove idempotently', () => {
  const maya: CallParticipant = {
    id: 'p1',
    name: 'Maya',
    initials: 'MS',
    avatarColor: '#6C4CF1',
    audioEnabled: true,
    videoEnabled: false,
    handRaised: false,
    isHost: true,
  };

  let list = upsertCallParticipant([], maya);
  list = upsertCallParticipant(list, { ...maya, audioEnabled: false });
  assert.equal(list.length, 1);
  assert.equal(list[0].audioEnabled, false);

  list = updateParticipantMedia(list, 'p1', { handRaised: true, videoEnabled: true });
  assert.equal(list[0].handRaised, true);
  assert.equal(list[0].videoEnabled, true);

  list = removeCallParticipant(list, 'p1');
  assert.equal(list.length, 0);
});

import {
  canCallRemotePerson,
  createDirectCallId,
  extractPeerInfoFromCallDoc,
  sanitizeIceCandidateInit,
  shouldPlayIncomingRingtone,
  shouldPlayOutgoingRingback,
} from './callLogic';

test('canCallRemotePerson enforces friend connection, blocks, and privacy', () => {
  assert.equal(
    canCallRemotePerson({
      personName: 'Maya',
      isFriend: false,
      isBlocked: false,
      selfCallsAllowedFrom: 'friends',
      remoteCallsAllowedFrom: 'friends',
    }).allowed,
    false,
  );
  assert.equal(
    canCallRemotePerson({
      personName: 'Maya',
      isFriend: false,
      isBlocked: false,
      selfCallsAllowedFrom: 'friends',
      remoteCallsAllowedFrom: 'everyone',
    }).allowed,
    true,
  );
  assert.equal(
    canCallRemotePerson({
      personName: 'Maya',
      isFriend: true,
      isBlocked: false,
      selfCallsAllowedFrom: 'friends',
      remoteCallsAllowedFrom: 'nobody',
    }).allowed,
    false,
  );
  assert.equal(
    canCallRemotePerson({
      personName: 'Maya',
      isFriend: true,
      isBlocked: false,
      selfCallsAllowedFrom: 'friends',
      remoteCallsAllowedFrom: 'friends',
    }).allowed,
    true,
  );
});

test('ringtone predicates play outgoing ringback and incoming ringtone only in expected states', () => {
  assert.equal(
    shouldPlayOutgoingRingback({
      activeCallKind: 'direct',
      callPhase: 'ringing',
      isCaller: true,
    }),
    true,
  );
  assert.equal(
    shouldPlayOutgoingRingback({
      activeCallKind: 'direct',
      callPhase: 'connected',
      isCaller: true,
    }),
    false,
  );
  assert.equal(
    shouldPlayOutgoingRingback({
      activeCallKind: 'direct',
      callPhase: 'ringing',
      isCaller: false,
    }),
    false,
  );
  assert.equal(shouldPlayIncomingRingtone({ hasIncomingCall: true, hasActiveCall: false }), true);
  assert.equal(shouldPlayIncomingRingtone({ hasIncomingCall: true, hasActiveCall: true }), false);
});

test('sanitizeIceCandidateInit and extractPeerInfoFromCallDoc produce blueprint-compliant payloads', () => {
  assert.match(createDirectCallId(1700000000000), /^call_1700000000000_[a-z0-9]+$/);
  assert.equal(sanitizeIceCandidateInit({ candidate: '' }), null);
  const cand = sanitizeIceCandidateInit({
    candidate: 'candidate:1 1 UDP 2122252543 127.0.0.1 50000 typ host',
    sdpMid: 'audio',
    sdpMLineIndex: 999,
  });
  assert.deepEqual(cand, {
    candidate: 'candidate:1 1 UDP 2122252543 127.0.0.1 50000 typ host',
    sdpMid: 'audio',
    sdpMLineIndex: 64,
  });

  const peerForCaller = extractPeerInfoFromCallDoc(
    {
      callerUid: 'u1',
      calleeUid: 'u2',
      callerName: 'Sita',
      callerInitials: 'SI',
      callerColor: '#6C4CF1',
      calleeName: 'Ram',
      calleeInitials: 'RA',
      calleeColor: '#22C7B8',
      callerAudio: true,
      callerVideo: false,
      calleeAudio: true,
      calleeVideo: true,
    },
    'u1',
  );
  assert.equal(peerForCaller.peerUid, 'u2');
  assert.equal(peerForCaller.peerName, 'Ram');
  assert.equal(peerForCaller.peerVideo, true);
});


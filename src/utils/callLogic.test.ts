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

import {
  buildRtcConfiguration,
  createIceCandidateBuffer,
  deriveCallPhaseFromConnection,
  hasLiveTrackOfKind,
  resolveRemoteStreamForCall,
} from './callLogic';

test('buildRtcConfiguration provides multi-STUN defaults and optional TURN config', () => {
  const defaultCfg = buildRtcConfiguration({});
  assert.ok((defaultCfg.iceServers?.length ?? 0) >= 5);
  assert.equal(defaultCfg.iceCandidatePoolSize, 4);

  const turnCfg = buildRtcConfiguration({
    VITE_TURN_URLS: 'turn:relay.example.com:3478, turns:relay.example.com:5349',
    VITE_TURN_USERNAME: 'alice',
    VITE_TURN_CREDENTIAL: 'secret',
  });
  const turnServer = turnCfg.iceServers?.find((s) => s.username === 'alice');
  assert.ok(turnServer);
  assert.deepEqual(turnServer.urls, [
    'turn:relay.example.com:3478',
    'turns:relay.example.com:5349',
  ]);
  assert.equal(turnServer.credential, 'secret');
});

test('createIceCandidateBuffer queues caller candidates until call doc is ready and flushes in order', () => {
  const buffer = createIceCandidateBuffer(false);
  const sent: RTCIceCandidateInit[] = [];

  buffer.enqueueOrSend({ candidate: 'cand-1', sdpMid: '0', sdpMLineIndex: 0 }, (c) => sent.push(c));
  buffer.enqueueOrSend({ candidate: 'cand-2', sdpMid: '1', sdpMLineIndex: 1 }, (c) => sent.push(c));
  buffer.enqueueOrSend({ candidate: '' }, (c) => sent.push(c));

  assert.equal(sent.length, 0);
  assert.equal(buffer.pendingCount(), 2);

  const flushed = buffer.markReadyAndFlush((c) => sent.push(c));
  assert.equal(flushed, 2);
  assert.equal(buffer.isReady(), true);
  assert.equal(buffer.pendingCount(), 0);
  assert.deepEqual(
    sent.map((c) => c.candidate),
    ['cand-1', 'cand-2'],
  );

  buffer.enqueueOrSend({ candidate: 'cand-3', sdpMid: '0', sdpMLineIndex: 0 }, (c) => sent.push(c));
  assert.deepEqual(
    sent.map((c) => c.candidate),
    ['cand-1', 'cand-2', 'cand-3'],
  );
});

test('deriveCallPhaseFromConnection transitions accurately and handles ICE failures', () => {
  assert.equal(
    deriveCallPhaseFromConnection({
      currentPhase: 'connecting',
      iceConnectionState: 'checking',
    }),
    'connecting',
  );
  assert.equal(
    deriveCallPhaseFromConnection({
      currentPhase: 'connecting',
      iceConnectionState: 'connected',
    }),
    'connected',
  );
  assert.equal(
    deriveCallPhaseFromConnection({
      currentPhase: 'ringing',
      hasRemoteTrack: true,
    }),
    'connected',
  );
  assert.equal(
    deriveCallPhaseFromConnection({
      currentPhase: 'connected',
      iceConnectionState: 'failed',
    }),
    'connecting',
  );
});

test('resolveRemoteStreamForCall and hasLiveTrackOfKind handle fallback keys and ended tracks', () => {
  const fakeStreamA = {
    getAudioTracks: () => [{ enabled: true, readyState: 'live' } as MediaStreamTrack],
    getVideoTracks: () => [{ enabled: true, readyState: 'ended' } as MediaStreamTrack],
  } as unknown as MediaStream;
  const fakeStreamB = {
    getAudioTracks: () => [{ enabled: true, readyState: 'live' } as MediaStreamTrack],
    getVideoTracks: () => [{ enabled: true, readyState: 'live' } as MediaStreamTrack],
  } as unknown as MediaStream;

  assert.equal(hasLiveTrackOfKind(fakeStreamA, 'audio'), true);
  assert.equal(hasLiveTrackOfKind(fakeStreamA, 'video'), false);
  assert.equal(hasLiveTrackOfKind(fakeStreamB, 'video'), true);

  assert.equal(
    resolveRemoteStreamForCall({
      remoteStreams: { peer_2: fakeStreamB },
      peerUid: 'peer_2',
    }),
    fakeStreamB,
  );
  assert.equal(
    resolveRemoteStreamForCall({
      remoteStreams: { fallback_id: fakeStreamA },
      remoteParticipantId: 'missing',
      peerUid: 'missing2',
    }),
    fakeStreamA,
  );
});



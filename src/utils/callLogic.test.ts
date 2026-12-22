import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canStartDirectCall,
  evaluateEarLockFromSensors,
  formatCallDuration,
  getNextCameraFacing,
  mapMediaErrorMessage,
  pickAlternateVideoDeviceId,
  removeCallParticipant,
  shouldMirrorLocalVideo,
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
  createOrderedDirectCallId,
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
  const olderOrdered = createOrderedDirectCallId(1700000000000);
  const newerOrdered = createOrderedDirectCallId(1700000005000);
  const legacyId = createDirectCallId(1700000000000);
  assert.match(newerOrdered, /^call_0\d{13}_[a-z0-9]+$/);
  assert.ok(newerOrdered < olderOrdered);
  assert.ok(olderOrdered < legacyId);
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
  decodePcmBase64ToFloat32,
  deriveCallPhaseFromConnection,
  downsampleFloat32Buffer,
  encodePcmFloat32ToBase64,
  hasLiveTrackOfKind,
  hasTurnRelayServer,
  mergeRtcIceServers,
  resolveRemoteStreamForCall,
} from './callLogic';

test('buildRtcConfiguration provides multi-STUN defaults and merges TURN servers cleanly', () => {
  const defaultCfg = buildRtcConfiguration({});
  assert.ok((defaultCfg.iceServers?.length ?? 0) >= 6);
  assert.equal(defaultCfg.iceCandidatePoolSize, 6);
  assert.equal(hasTurnRelayServer(defaultCfg.iceServers), false);

  const turnCfg = buildRtcConfiguration({
    VITE_TURN_URLS: 'turn:relay.example.com:3478, turns:relay.example.com:5349',
    VITE_TURN_USERNAME: 'alice',
    VITE_TURN_CREDENTIAL: 'secret',
  });
  const turnServer = turnCfg.iceServers?.find((s) => s.username === 'alice');
  assert.ok(turnServer);
  assert.deepEqual(turnServer.urls, [
    'turn:relay.example.com:3478?transport=udp',
    'turn:relay.example.com:3478?transport=tcp',
    'turns:relay.example.com:5349?transport=tcp',
  ]);
  assert.equal(turnServer.credential, 'secret');
  assert.equal(hasTurnRelayServer(turnCfg.iceServers), true);

  const merged = mergeRtcIceServers(defaultCfg, [
    {
      urls: 'turns:global.relay.metered.ca:443?transport=tcp',
      username: 'u1',
      credential: 'p1',
    },
    { urls: 'stun:stun.l.google.com:19302' },
  ]);
  assert.equal(hasTurnRelayServer(merged.iceServers), true);
  assert.equal(
    merged.iceServers?.filter((s) => s.urls === 'stun:stun.l.google.com:19302').length,
    1,
  );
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

test('deriveCallPhaseFromConnection only marks connected when ICE/peer or relay actually connects', () => {
  assert.equal(
    deriveCallPhaseFromConnection({
      currentPhase: 'connecting',
      iceConnectionState: 'checking',
    }),
    'connecting',
  );
  assert.equal(
    deriveCallPhaseFromConnection({
      currentPhase: 'ringing',
      hasRemoteTrack: true,
    }),
    'connecting',
  );
  assert.equal(
    deriveCallPhaseFromConnection({
      currentPhase: 'connecting',
      hasRemoteTrack: true,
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
      currentPhase: 'connecting',
      relayFallbackActive: true,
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

test('PCM audio downsample and base64 Int16 roundtrip preserve bounded signal fidelity', () => {
  const input48k = new Float32Array([0.5, 0.5, 0.5, -0.5, -0.5, -0.5, 1.5, -1.5, 0]);
  const down16k = downsampleFloat32Buffer(input48k, 48000, 16000);
  assert.equal(down16k.length, 3);
  assert.ok(Math.abs(down16k[0] - 0.5) < 0.01);
  assert.ok(Math.abs(down16k[1] + 0.5) < 0.01);

  const encoded = encodePcmFloat32ToBase64(down16k);
  const decoded = decodePcmBase64ToFloat32(encoded);
  assert.equal(decoded.length, down16k.length);
  assert.ok(Math.abs(decoded[0] - 0.5) < 0.001);
  assert.ok(Math.abs(decoded[1] + 0.5) < 0.001);
  assert.ok(decoded[2] <= 1 && decoded[2] >= -1);
});

import {
  computeRelayVideoDimensions,
  isSafeRelayVideoFrame,
} from './callLogic';

test('isSafeRelayVideoFrame validates JPEG/WebP base64 frames and rejects oversized or unsafe payloads', () => {
  assert.equal(
    isSafeRelayVideoFrame('data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP'),
    true,
  );
  assert.equal(
    isSafeRelayVideoFrame('data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ'),
    true,
  );
  assert.equal(isSafeRelayVideoFrame(''), false);
  assert.equal(isSafeRelayVideoFrame('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(isSafeRelayVideoFrame('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(
    isSafeRelayVideoFrame(`data:image/jpeg;base64,${'A'.repeat(100000)}`),
    false,
  );
});

test('computeRelayVideoDimensions preserves aspect ratio and produces even dimensions', () => {
  assert.deepEqual(computeRelayVideoDimensions(1280, 720, 360), { width: 360, height: 202 });
  assert.deepEqual(computeRelayVideoDimensions(720, 1280, 360), { width: 202, height: 360 });
  assert.deepEqual(computeRelayVideoDimensions(240, 180, 360), { width: 240, height: 180 });
  assert.deepEqual(computeRelayVideoDimensions(0, 0, 360), { width: 320, height: 240 });
});

import {
  deriveRelayStatusNotice,
  resolveRelayChannelId,
  resolveSiblingRelayWsUrl,
} from './callLogic';

test('resolveRelayChannelId derives consistent relay channel IDs for direct, group, and WS calls', () => {
  assert.equal(
    resolveRelayChannelId({ callId: 'call_123_abc', channelId: 'call:call_123_abc', kind: 'direct' }),
    'call_123_abc',
  );
  assert.equal(
    resolveRelayChannelId({ channelId: 'call:call_123_abc', kind: 'direct' }),
    'call_123_abc',
  );
  assert.equal(
    resolveRelayChannelId({ channelId: 'room:r-tea', kind: 'group' }),
    'room:r-tea',
  );
  assert.equal(
    resolveRelayChannelId({ channelId: 'dm-1', kind: 'direct' }),
    'dm-1',
  );
  assert.equal(resolveRelayChannelId({}), null);
});

test('resolveSiblingRelayWsUrl maps ais-dev hosts to sibling ais-pre WSS endpoint and ignores localhost', () => {
  assert.equal(resolveSiblingRelayWsUrl('localhost'), null);
  assert.equal(resolveSiblingRelayWsUrl('127.0.0.1'), null);
  assert.equal(resolveSiblingRelayWsUrl('ais-pre-abc123.asia-southeast1.run.app'), null);
  assert.equal(
    resolveSiblingRelayWsUrl('ais-dev-abc123.asia-southeast1.run.app'),
    'wss://ais-pre-abc123.asia-southeast1.run.app/ws',
  );
});

test('deriveRelayStatusNotice reflects connection and peer readiness without dead-end errors', () => {
  assert.equal(
    deriveRelayStatusNotice({
      webrtcConnected: true,
      relayActive: true,
      relayWsOpen: true,
      relayPeerCount: 2,
    }),
    null,
  );
  assert.match(
    deriveRelayStatusNotice({
      webrtcConnected: false,
      relayActive: true,
      relayWsOpen: false,
      relayPeerCount: 0,
      relayReconnectAttempt: 2,
      relayMaxAttempts: 4,
    }) || '',
    /Reconnecting media relay \(2\/4\)/i,
  );
  assert.equal(
    deriveRelayStatusNotice({
      webrtcConnected: false,
      relayActive: true,
      relayWsOpen: false,
      relayPeerCount: 0,
      relayExhausted: true,
    }),
    null,
  );
  assert.match(
    deriveRelayStatusNotice({
      webrtcConnected: false,
      relayActive: true,
      relayWsOpen: true,
      relayPeerCount: 2,
    }) || '',
    /Connected via secure server relay/i,
  );
  assert.match(
    deriveRelayStatusNotice({
      webrtcConnected: false,
      relayActive: true,
      relayWsOpen: true,
      relayPeerCount: 1,
    }) || '',
    /waiting for peer/i,
  );
  assert.equal(
    buildRtcConfiguration({}).bundlePolicy,
    'max-bundle',
  );
});

test('camera facing helpers alternate front/back, mirror only front, and pick alternate devices', () => {
  assert.equal(getNextCameraFacing('user'), 'environment');
  assert.equal(getNextCameraFacing('environment'), 'user');
  assert.equal(shouldMirrorLocalVideo('user'), true);
  assert.equal(shouldMirrorLocalVideo('environment'), false);

  // Single camera returns undefined
  assert.equal(
    pickAlternateVideoDeviceId(
      [{ kind: 'videoinput', deviceId: 'cam-1', label: 'Front Camera' }],
      'cam-1',
      'environment',
    ),
    undefined,
  );

  // Label matching picks rear/front accurately
  const mobileCameras = [
    { kind: 'audioinput', deviceId: 'mic-1', label: 'Mic' },
    { kind: 'videoinput', deviceId: 'cam-front', label: 'camera2 1, facing front' },
    { kind: 'videoinput', deviceId: 'cam-back', label: 'camera2 0, facing back' },
  ];
  assert.equal(
    pickAlternateVideoDeviceId(mobileCameras, 'cam-front', 'environment'),
    'cam-back',
  );
  assert.equal(
    pickAlternateVideoDeviceId(mobileCameras, 'cam-back', 'user'),
    'cam-front',
  );

  // Generic labels cycle through available cameras
  const unlabeled = [
    { kind: 'videoinput', deviceId: 'v0', label: '' },
    { kind: 'videoinput', deviceId: 'v1', label: '' },
  ];
  assert.equal(pickAlternateVideoDeviceId(unlabeled, 'v0', 'environment'), 'v1');
  assert.equal(pickAlternateVideoDeviceId(unlabeled, 'v1', 'user'), 'v0');
});

test('evaluateEarLockFromSensors locks voice calls at ear and wakes with hysteresis', () => {
  // Never locks video calls
  assert.equal(
    evaluateEarLockFromSensors({
      mode: 'video',
      reading: { betaDeg: 85, lux: 2 },
      currentlyLocked: false,
    }),
    false,
  );

  // Upright ear posture locks unlocked voice call
  assert.equal(
    evaluateEarLockFromSensors({
      mode: 'voice',
      reading: { betaDeg: 84, lux: 200 },
      currentlyLocked: false,
    }),
    true,
  );

  // Dark ambient light locks unlocked voice call even if tilt unavailable
  assert.equal(
    evaluateEarLockFromSensors({
      mode: 'voice',
      reading: { betaDeg: null, lux: 4 },
      currentlyLocked: false,
    }),
    true,
  );

  // Hysteresis keeps lock when ambient light is still dim (< 20 lux) even if lowered slightly
  assert.equal(
    evaluateEarLockFromSensors({
      mode: 'voice',
      reading: { betaDeg: 30, lux: 15 },
      currentlyLocked: true,
    }),
    true,
  );

  // Wakes cleanly when lowered flat into viewing posture with light restored
  assert.equal(
    evaluateEarLockFromSensors({
      mode: 'voice',
      reading: { betaDeg: 28, lux: 120 },
      currentlyLocked: true,
    }),
    false,
  );
});

import { clampFloatingCallPosition, shouldLockOnAccidentalCallTouch } from './callLogic';

test('shouldLockOnAccidentalCallTouch dims voice call only on multi-touch or rapid repeated taps', () => {
  // Single tap on voice call does NOT lock
  assert.deepEqual(
    shouldLockOnAccidentalCallTouch({
      isVoiceCall: true,
      currentlyLocked: false,
      activeTouchCount: 1,
      recentTouchTimestamps: [1000],
      nowMs: 1000,
    }),
    { shouldLock: false, nextTimestamps: [1000] },
  );

  // Two simultaneous touches (cheek / palm / multi-touch) lock immediately
  assert.deepEqual(
    shouldLockOnAccidentalCallTouch({
      isVoiceCall: true,
      currentlyLocked: false,
      activeTouchCount: 2,
      recentTouchTimestamps: [1000],
      nowMs: 1000,
    }),
    { shouldLock: true, nextTimestamps: [] },
  );

  // Three rapid non-button taps inside the window lock
  assert.deepEqual(
    shouldLockOnAccidentalCallTouch({
      isVoiceCall: true,
      currentlyLocked: false,
      activeTouchCount: 1,
      recentTouchTimestamps: [1000, 1400, 1800],
      nowMs: 1800,
    }),
    { shouldLock: true, nextTimestamps: [] },
  );

  // Old taps outside window are pruned and do not lock
  assert.deepEqual(
    shouldLockOnAccidentalCallTouch({
      isVoiceCall: true,
      currentlyLocked: false,
      activeTouchCount: 1,
      recentTouchTimestamps: [1000, 1400, 4000],
      nowMs: 4000,
    }),
    { shouldLock: false, nextTimestamps: [4000] },
  );

  // Never locks video calls or during wake cooldown
  assert.equal(
    shouldLockOnAccidentalCallTouch({
      isVoiceCall: false,
      currentlyLocked: false,
      activeTouchCount: 3,
      recentTouchTimestamps: [1000, 1100, 1200],
      nowMs: 1200,
    }).shouldLock,
    false,
  );
  assert.deepEqual(
    shouldLockOnAccidentalCallTouch({
      isVoiceCall: true,
      currentlyLocked: false,
      activeTouchCount: 2,
      recentTouchTimestamps: [1000],
      nowMs: 1500,
      cooldownUntilMs: 2000,
    }),
    { shouldLock: false, nextTimestamps: [] },
  );
});

test('clampFloatingCallPosition keeps minimized call bubble inside safe screen margins', () => {
  assert.deepEqual(
    clampFloatingCallPosition({
      x: 999,
      y: 999,
      width: 140,
      height: 190,
      viewportWidth: 390,
      viewportHeight: 844,
    }),
    { x: 240, y: 570 },
  );
  assert.deepEqual(
    clampFloatingCallPosition({
      x: -50,
      y: -20,
      width: 140,
      height: 190,
      viewportWidth: 390,
      viewportHeight: 844,
    }),
    { x: 10, y: 64 },
  );
  assert.deepEqual(
    clampFloatingCallPosition({
      x: 120,
      y: 250,
      width: 140,
      height: 190,
      viewportWidth: 390,
      viewportHeight: 844,
    }),
    { x: 120, y: 250 },
  );
});


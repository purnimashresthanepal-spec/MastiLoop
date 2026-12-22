import type { Conversation, PrivacyLevel } from '../types';
import { normalizeTurnServerUrls } from './turnLogic';

export interface CallParticipant {
  id: string;
  name: string;
  initials: string;
  avatarColor: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  handRaised: boolean;
  isHost: boolean;
}

export interface CallEligibilityResult {
  allowed: boolean;
  reason?: string;
}

export function canStartDirectCall(
  conversation: Pick<Conversation, 'isRequest' | 'personName'>,
  callsAllowedFrom: PrivacyLevel,
  isBlocked: boolean,
): CallEligibilityResult {
  if (isBlocked) {
    return {
      allowed: false,
      reason: `Unblock ${conversation.personName} before starting a call.`,
    };
  }

  if (conversation.isRequest) {
    return {
      allowed: false,
      reason: `Accept ${conversation.personName}’s message request before starting a voice or video call.`,
    };
  }

  if (callsAllowedFrom === 'nobody') {
    return {
      allowed: false,
      reason: 'Calls are currently turned off in your Privacy settings.',
    };
  }

  return { allowed: true };
}

export function formatCallDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function mapMediaErrorMessage(errorName: string, mode: 'voice' | 'video'): string {
  switch (errorName) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return `Browser permission for ${mode === 'video' ? 'camera or microphone' : 'microphone'} was declined. You can stay in listen-only mode or allow access in your browser bar.`;
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return `No ${mode === 'video' ? 'camera or microphone' : 'microphone'} was detected on this device. Joined in listen-only mode.`;
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Your microphone or camera is currently in use by another app. Joined in listen-only mode.';
    default:
      return 'Could not access audio/video right now. Joined in listen-only mode so you stay connected.';
  }
}

export function upsertCallParticipant(
  list: CallParticipant[],
  incoming: CallParticipant,
): CallParticipant[] {
  const idx = list.findIndex((item) => item.id === incoming.id);
  if (idx === -1) {
    return [...list, incoming];
  }
  return list.map((item) => (item.id === incoming.id ? incoming : item));
}

export function removeCallParticipant(
  list: CallParticipant[],
  participantId: string,
): CallParticipant[] {
  return list.filter((item) => item.id !== participantId);
}

export function updateParticipantMedia(
  list: CallParticipant[],
  participantId: string,
  patch: Partial<Pick<CallParticipant, 'audioEnabled' | 'videoEnabled' | 'handRaised'>>,
): CallParticipant[] {
  return list.map((item) =>
    item.id === participantId ? { ...item, ...patch } : item,
  );
}

export type DirectCallStatus = 'ringing' | 'connected' | 'declined' | 'ended';
export type CallPhase = 'ringing' | 'connecting' | 'connected';

export interface FirestoreDirectCallDoc {
  id: string;
  callerUid: string;
  calleeUid: string;
  participants: [string, string];
  mode: 'voice' | 'video';
  status: DirectCallStatus;
  callerName: string;
  callerInitials: string;
  callerColor: string;
  callerPhotoURL?: string;
  calleeName: string;
  calleeInitials: string;
  calleeColor: string;
  calleePhotoURL?: string;
  offerSdp: string;
  offerType: 'offer';
  answerSdp?: string;
  answerType?: 'answer';
  callerAudio: boolean;
  callerVideo: boolean;
  calleeAudio: boolean;
  calleeVideo: boolean;
  endedByUid?: string;
}

export const CALL_LIMITS = {
  NAME_MAX: 28,
  INITIALS_MAX: 4,
  PHOTO_URL_MAX: 512,
  SDP_MAX: 24000,
  CANDIDATE_MAX: 4096,
  SDP_MID_MAX: 128,
  SDP_MLINE_MAX: 64,
  HEX_COLOR_RE: /^#[0-9a-fA-F]{6}$/,
  ID_RE: /^[a-zA-Z0-9_-]{3,128}$/,
} as const;

export function createDirectCallId(nowMs = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `call_${nowMs}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

/**
 * Generates a Firestore direct-call document ID prefixed with a reversed timestamp
 * starting with '0' so newer calls sort ahead of legacy `call_1...` IDs under
 * Firestore's default ascending `__name__` order with zero composite index required.
 */
export function createOrderedDirectCallId(nowMs = Date.now()): string {
  const maxMs = 9_999_999_999_999;
  const safeNow = Math.max(0, Math.min(maxMs, Math.floor(nowMs)));
  const inverted = String(maxMs - safeNow).padStart(13, '0');
  const rand = Math.random().toString(36).slice(2, 8);
  return `call_0${inverted}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

export function clampCallDisplayName(name: string | undefined): string {
  const trimmed = (name || 'Member').trim().slice(0, CALL_LIMITS.NAME_MAX);
  return trimmed || 'Member';
}

export function clampCallInitials(initials: string | undefined, fallbackName: string): string {
  const cleaned = (initials || fallbackName.slice(0, 2) || 'ML').trim().slice(0, CALL_LIMITS.INITIALS_MAX);
  return cleaned || 'ML';
}

export function clampHexColor(color: string | undefined, fallback = '#6C4CF1'): string {
  return color && CALL_LIMITS.HEX_COLOR_RE.test(color) ? color : fallback;
}

export function clampSdp(sdp: string | undefined): string {
  return (sdp || '').slice(0, CALL_LIMITS.SDP_MAX);
}

export function sanitizeIceCandidateInit(candidate: RTCIceCandidateInit): {
  candidate: string;
  sdpMid: string;
  sdpMLineIndex: number;
} | null {
  const raw = (candidate.candidate || '').slice(0, CALL_LIMITS.CANDIDATE_MAX);
  if (!raw) return null;
  const sdpMid = (candidate.sdpMid ?? '0').slice(0, CALL_LIMITS.SDP_MID_MAX);
  const rawIndex = typeof candidate.sdpMLineIndex === 'number' ? Math.floor(candidate.sdpMLineIndex) : 0;
  const sdpMLineIndex = Math.max(0, Math.min(CALL_LIMITS.SDP_MLINE_MAX, rawIndex));
  return { candidate: raw, sdpMid, sdpMLineIndex };
}

export function extractPeerInfoFromCallDoc(
  call: Pick<
    FirestoreDirectCallDoc,
    | 'callerUid'
    | 'calleeUid'
    | 'callerName'
    | 'callerInitials'
    | 'callerColor'
    | 'callerPhotoURL'
    | 'calleeName'
    | 'calleeInitials'
    | 'calleeColor'
    | 'calleePhotoURL'
    | 'callerAudio'
    | 'callerVideo'
    | 'calleeAudio'
    | 'calleeVideo'
  >,
  selfUid: string,
): {
  peerUid: string;
  peerName: string;
  peerInitials: string;
  peerColor: string;
  peerPhotoURL?: string;
  peerAudio: boolean;
  peerVideo: boolean;
} {
  const isCaller = call.callerUid === selfUid;
  if (isCaller) {
    return {
      peerUid: call.calleeUid,
      peerName: call.calleeName,
      peerInitials: call.calleeInitials,
      peerColor: call.calleeColor,
      peerPhotoURL: call.calleePhotoURL,
      peerAudio: call.calleeAudio,
      peerVideo: call.calleeVideo,
    };
  }
  return {
    peerUid: call.callerUid,
    peerName: call.callerName,
    peerInitials: call.callerInitials,
    peerColor: call.callerColor,
    peerPhotoURL: call.callerPhotoURL,
    peerAudio: call.callerAudio,
    peerVideo: call.callerVideo,
  };
}

export function canCallRemotePerson(params: {
  personName: string;
  isFriend: boolean;
  isBlocked: boolean;
  selfCallsAllowedFrom: PrivacyLevel;
  remoteCallsAllowedFrom?: PrivacyLevel;
}): CallEligibilityResult {
  if (params.isBlocked) {
    return {
      allowed: false,
      reason: `Unblock ${params.personName} before starting a call.`,
    };
  }
  if (params.selfCallsAllowedFrom === 'nobody') {
    return {
      allowed: false,
      reason: 'Calls are currently turned off in your Privacy settings.',
    };
  }
  if (params.remoteCallsAllowedFrom === 'nobody') {
    return {
      allowed: false,
      reason: `${params.personName} is not accepting calls right now.`,
    };
  }
  if (!params.isFriend && params.remoteCallsAllowedFrom !== 'everyone') {
    return {
      allowed: false,
      reason: `Connect with ${params.personName} as a friend first to place voice or video calls.`,
    };
  }
  return { allowed: true };
}

export function shouldPlayOutgoingRingback(params: {
  activeCallKind?: 'direct' | 'group';
  callPhase: CallPhase;
  isCaller: boolean;
}): boolean {
  return (
    params.activeCallKind === 'direct' &&
    params.isCaller &&
    params.callPhase === 'ringing'
  );
}

export function shouldPlayIncomingRingtone(params: {
  hasIncomingCall: boolean;
  hasActiveCall: boolean;
}): boolean {
  return params.hasIncomingCall && !params.hasActiveCall;
}

export interface TurnEnvInput {
  VITE_TURN_URLS?: string;
  VITE_TURN_USERNAME?: string;
  VITE_TURN_CREDENTIAL?: string;
}

export function buildRtcConfiguration(env?: TurnEnvInput): RTCConfiguration {
  const iceServers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];

  const rawUrls = (env?.VITE_TURN_URLS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (rawUrls.length > 0) {
    const { normalizedUrls } = normalizeTurnServerUrls(rawUrls, {
      includeTcpFallback: true,
    });
    const effectiveUrls = normalizedUrls.length > 0 ? normalizedUrls : rawUrls;
    const turnServer: RTCIceServer = {
      urls: effectiveUrls.length === 1 ? effectiveUrls[0] : effectiveUrls,
    };
    if (env?.VITE_TURN_USERNAME?.trim()) {
      turnServer.username = env.VITE_TURN_USERNAME.trim();
    }
    if (env?.VITE_TURN_CREDENTIAL?.trim()) {
      turnServer.credential = env.VITE_TURN_CREDENTIAL.trim();
    }
    iceServers.push(turnServer);
  }

  return {
    iceServers,
    iceCandidatePoolSize: 6,
    bundlePolicy: 'max-bundle',
    rtcpMuxPolicy: 'require',
  };
}

export function hasTurnRelayServer(servers?: RTCIceServer[]): boolean {
  if (!servers || servers.length === 0) return false;
  return servers.some((entry) => {
    const list = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
    return list.some(
      (u) => typeof u === 'string' && (u.startsWith('turn:') || u.startsWith('turns:')),
    );
  });
}

export function mergeRtcIceServers(
  base: RTCConfiguration,
  fetchedServers: RTCIceServer[],
): RTCConfiguration {
  if (!Array.isArray(fetchedServers) || fetchedServers.length === 0) {
    return base;
  }
  const merged: RTCIceServer[] = [];
  const seen = new Set<string>();
  for (const server of [...fetchedServers, ...(base.iceServers ?? [])]) {
    if (!server || !server.urls) continue;
    const key = `${JSON.stringify(server.urls)}|${server.username ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(server);
  }
  return {
    ...base,
    iceServers: merged,
    iceCandidatePoolSize: base.iceCandidatePoolSize ?? 6,
  };
}

export interface IceCandidateBuffer {
  enqueueOrSend: (
    candidate: RTCIceCandidateInit,
    sendFn: (candidate: RTCIceCandidateInit) => void,
  ) => void;
  markReadyAndFlush: (sendFn: (candidate: RTCIceCandidateInit) => void) => number;
  clear: () => void;
  pendingCount: () => number;
  isReady: () => boolean;
}

export function createIceCandidateBuffer(initiallyReady = false): IceCandidateBuffer {
  let ready = initiallyReady;
  let queue: RTCIceCandidateInit[] = [];

  return {
    enqueueOrSend(candidate, sendFn) {
      if (!candidate?.candidate) return;
      if (ready) {
        sendFn(candidate);
      } else {
        queue.push(candidate);
      }
    },
    markReadyAndFlush(sendFn) {
      ready = true;
      const items = queue;
      queue = [];
      for (const item of items) {
        sendFn(item);
      }
      return items.length;
    },
    clear() {
      ready = false;
      queue = [];
    },
    pendingCount() {
      return queue.length;
    },
    isReady() {
      return ready;
    },
  };
}

export function deriveCallPhaseFromConnection(params: {
  currentPhase: CallPhase;
  iceConnectionState?: RTCIceConnectionState;
  connectionState?: RTCPeerConnectionState;
  hasRemoteTrack?: boolean;
  relayFallbackActive?: boolean;
}): CallPhase {
  if (
    params.iceConnectionState === 'connected' ||
    params.iceConnectionState === 'completed' ||
    params.connectionState === 'connected' ||
    params.relayFallbackActive
  ) {
    return 'connected';
  }
  if (
    params.iceConnectionState === 'failed' ||
    params.connectionState === 'failed'
  ) {
    return params.currentPhase === 'ringing' ? 'ringing' : 'connecting';
  }
  if (params.hasRemoteTrack && params.currentPhase === 'ringing') {
    return 'connecting';
  }
  return params.currentPhase;
}

export function resolveRemoteStreamForCall(params: {
  remoteStreams: Record<string, MediaStream>;
  remoteParticipantId?: string;
  peerUid?: string;
}): MediaStream | undefined {
  if (params.remoteParticipantId && params.remoteStreams[params.remoteParticipantId]) {
    return params.remoteStreams[params.remoteParticipantId];
  }
  if (params.peerUid && params.remoteStreams[params.peerUid]) {
    return params.remoteStreams[params.peerUid];
  }
  const values = Object.values(params.remoteStreams);
  return values[0];
}

export function hasLiveTrackOfKind(
  stream: Pick<MediaStream, 'getAudioTracks' | 'getVideoTracks'> | null | undefined,
  kind: 'audio' | 'video',
): boolean {
  if (!stream) return false;
  const tracks = kind === 'video' ? stream.getVideoTracks() : stream.getAudioTracks();
  return tracks.some((track) => track.enabled && track.readyState !== 'ended');
}

export function downsampleFloat32Buffer(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate = 16000,
): Float32Array {
  if (!input.length || inputSampleRate <= targetSampleRate || targetSampleRate <= 0) {
    return input;
  }
  const ratio = inputSampleRate / targetSampleRate;
  const newLength = Math.max(1, Math.floor(input.length / ratio));
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < newLength) {
    const nextOffsetBuffer = Math.min(
      input.length,
      Math.round((offsetResult + 1) * ratio),
    );
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i += 1) {
      accum += input[i];
      count += 1;
    }
    result[offsetResult] = count > 0 ? accum / count : input[Math.min(offsetBuffer, input.length - 1)];
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

export function encodePcmFloat32ToBase64(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.length * 2);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    const int16 = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    bytes[i * 2] = int16 & 0xff;
    bytes[i * 2 + 1] = (int16 >> 8) & 0xff;
  }
  if (typeof Buffer !== 'undefined' && typeof btoa === 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodePcmBase64ToFloat32(base64: string): Float32Array {
  let bytes: Uint8Array;
  if (typeof Buffer !== 'undefined' && typeof atob === 'undefined') {
    bytes = new Uint8Array(Buffer.from(base64, 'base64'));
  } else {
    const binary = atob(base64);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
  }
  const sampleCount = Math.floor(bytes.length / 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i += 1) {
    const low = bytes[i * 2];
    const high = bytes[i * 2 + 1];
    let int16 = low | (high << 8);
    if (int16 >= 0x8000) int16 -= 0x10000;
    out[i] = int16 < 0 ? int16 / 32768 : int16 / 32767;
  }
  return out;
}

const MAX_RELAY_VIDEO_FRAME_BYTES = 98304;
const RELAY_IMAGE_PREFIX_RE = /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export function isSafeRelayVideoFrame(frame: unknown): frame is string {
  if (typeof frame !== 'string') return false;
  if (frame.length < 32 || frame.length > MAX_RELAY_VIDEO_FRAME_BYTES) return false;
  return RELAY_IMAGE_PREFIX_RE.test(frame);
}

export function computeRelayVideoDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxEdge = 360,
): { width: number; height: number } {
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth <= 0 || sourceHeight <= 0) {
    return { width: 320, height: 240 };
  }
  const safeMax = Math.max(64, Math.min(640, Math.round(maxEdge)));
  const scale = Math.min(1, safeMax / Math.max(sourceWidth, sourceHeight));
  const rawW = Math.max(2, Math.round(sourceWidth * scale));
  const rawH = Math.max(2, Math.round(sourceHeight * scale));
  return {
    width: rawW % 2 === 0 ? rawW : rawW - 1,
    height: rawH % 2 === 0 ? rawH : rawH - 1,
  };
}

export function resolveRelayChannelId(params: {
  channelId?: string | null;
  callId?: string | null;
  kind?: 'direct' | 'group';
}): string | null {
  if (params.callId && params.callId.trim()) {
    return params.callId.trim();
  }
  if (params.channelId && params.channelId.trim()) {
    const clean = params.channelId.trim();
    if (clean.startsWith('call:') && clean.length > 5) {
      return clean.slice(5);
    }
    return clean;
  }
  return null;
}

export function resolveSiblingRelayWsUrl(hostname: string | undefined | null): string | null {
  if (!hostname) return null;
  const trimmed = hostname.trim().toLowerCase();
  if (
    !trimmed ||
    trimmed === 'localhost' ||
    trimmed === '127.0.0.1' ||
    trimmed.startsWith('192.168.') ||
    trimmed.startsWith('10.')
  ) {
    return null;
  }
  if (trimmed.startsWith('ais-dev-')) {
    const sharedHost = `ais-pre-${trimmed.slice('ais-dev-'.length)}`;
    return `wss://${sharedHost}/ws`;
  }
  return null;
}

export function deriveRelayStatusNotice(params: {
  webrtcConnected: boolean;
  relayActive: boolean;
  relayWsOpen: boolean;
  relayPeerCount: number;
  relayReconnectAttempt?: number;
  relayMaxAttempts?: number;
  relayExhausted?: boolean;
}): string | null {
  if (params.webrtcConnected) {
    return null;
  }
  if (!params.relayActive) {
    return null;
  }
  if (params.relayExhausted) {
    return null;
  }
  if (!params.relayWsOpen) {
    if (
      typeof params.relayReconnectAttempt === 'number' &&
      params.relayReconnectAttempt > 0 &&
      typeof params.relayMaxAttempts === 'number'
    ) {
      return `Reconnecting media relay (${params.relayReconnectAttempt}/${params.relayMaxAttempts})…`;
    }
    return 'Connecting to secure media relay…';
  }
  if (params.relayPeerCount >= 2) {
    return 'Connected via secure server relay for your network.';
  }
  return 'Direct P2P restricted — waiting for peer on secure server relay…';
}

export type CameraFacingMode = 'user' | 'environment';

export function getNextCameraFacing(current: CameraFacingMode): CameraFacingMode {
  return current === 'user' ? 'environment' : 'user';
}

export function shouldMirrorLocalVideo(facing: CameraFacingMode): boolean {
  return facing === 'user';
}

export interface VideoInputCandidate {
  kind: string;
  deviceId: string;
  label?: string;
}

export function pickAlternateVideoDeviceId(
  devices: VideoInputCandidate[],
  currentDeviceId: string | undefined,
  targetFacing: CameraFacingMode,
): string | undefined {
  const videoInputs = devices.filter((d) => d.kind === 'videoinput' && d.deviceId);
  if (videoInputs.length <= 1) {
    return undefined;
  }

  const targetKeywords =
    targetFacing === 'environment'
      ? ['back', 'rear', 'environment', 'world', 'external']
      : ['front', 'user', 'facetime', 'selfie'];

  const labelMatch = videoInputs.find((d) => {
    if (d.deviceId === currentDeviceId) return false;
    const lower = (d.label || '').toLowerCase();
    return targetKeywords.some((kw) => lower.includes(kw));
  });
  if (labelMatch) {
    return labelMatch.deviceId;
  }

  const currentIdx = videoInputs.findIndex((d) => d.deviceId === currentDeviceId);
  if (currentIdx >= 0) {
    return videoInputs[(currentIdx + 1) % videoInputs.length].deviceId;
  }
  return videoInputs[videoInputs.length - 1].deviceId;
}

export interface EarProximityReading {
  betaDeg?: number | null;
  gammaDeg?: number | null;
  lux?: number | null;
}

/**
 * Evaluates whether the voice-call ear touch shield should engage or wake
 * using ambient light (dark/covered <= 10 lux) and vertical handset posture
 * (beta angle ~62..130 deg) with hysteresis to avoid flicker.
 */
export function evaluateEarLockFromSensors(params: {
  mode: 'voice' | 'video';
  reading: EarProximityReading;
  currentlyLocked: boolean;
}): boolean {
  if (params.mode !== 'voice') {
    return false;
  }

  const { betaDeg, lux } = params.reading;
  const hasLux = typeof lux === 'number' && Number.isFinite(lux);
  const hasBeta = typeof betaDeg === 'number' && Number.isFinite(betaDeg);

  if (hasLux && lux! <= 10) {
    return true;
  }

  const absBeta = hasBeta ? Math.abs(betaDeg!) : null;
  const uprightEarPosture = absBeta !== null && absBeta >= 62 && absBeta <= 130;
  const flatViewingPosture = absBeta !== null && absBeta <= 45;

  if (!params.currentlyLocked) {
    return uprightEarPosture;
  }

  // When already locked, require light restored (if known) AND lowered viewing posture to wake
  if (hasLux && lux! < 20) {
    return true;
  }
  if (hasBeta) {
    return !flatViewingPosture;
  }
  if (hasLux && lux! >= 25) {
    return false;
  }
  return params.currentlyLocked;
}

export interface CallMultiTouchCheckParams {
  isVoiceCall: boolean;
  currentlyLocked: boolean;
  activeTouchCount: number;
  recentTouchTimestamps: number[];
  nowMs: number;
  windowMs?: number;
  rapidTouchThreshold?: number;
  cooldownUntilMs?: number;
}

/**
 * Replaces unreliable upright-phone orientation locking: during voice calls,
 * dims the screen only on real simultaneous multi-touch (cheek/ear contact)
 * or rapid repeated non-button touches within a short window.
 */
export function shouldLockOnAccidentalCallTouch(params: CallMultiTouchCheckParams): {
  shouldLock: boolean;
  nextTimestamps: number[];
} {
  const windowMs = params.windowMs ?? 1800;
  const rapidTouchThreshold = params.rapidTouchThreshold ?? 3;
  const recent = params.recentTouchTimestamps.filter(
    (ts) => params.nowMs - ts <= windowMs && ts <= params.nowMs,
  );

  if (!params.isVoiceCall || params.currentlyLocked) {
    return { shouldLock: false, nextTimestamps: recent };
  }
  if (params.cooldownUntilMs && params.nowMs < params.cooldownUntilMs) {
    return { shouldLock: false, nextTimestamps: [] };
  }

  // 2+ simultaneous touches (e.g. cheek / ear / palm touching screen during voice call)
  if (params.activeTouchCount >= 2) {
    return { shouldLock: true, nextTimestamps: [] };
  }

  // Rapid repeated non-button taps
  if (recent.length >= rapidTouchThreshold) {
    return { shouldLock: true, nextTimestamps: [] };
  }

  return { shouldLock: false, nextTimestamps: recent };
}

export function clampFloatingCallPosition(params: {
  x: number;
  y: number;
  width: number;
  height: number;
  viewportWidth: number;
  viewportHeight: number;
  marginX?: number;
  marginTop?: number;
  marginBottom?: number;
}): { x: number; y: number } {
  const marginX = params.marginX ?? 10;
  const marginTop = params.marginTop ?? 64;
  const marginBottom = params.marginBottom ?? 84;
  const maxX = Math.max(marginX, params.viewportWidth - params.width - marginX);
  const maxY = Math.max(marginTop, params.viewportHeight - params.height - marginBottom);
  return {
    x: Math.round(Math.max(marginX, Math.min(maxX, Number.isFinite(params.x) ? params.x : maxX))),
    y: Math.round(Math.max(marginTop, Math.min(maxY, Number.isFinite(params.y) ? params.y : maxY))),
  };
}



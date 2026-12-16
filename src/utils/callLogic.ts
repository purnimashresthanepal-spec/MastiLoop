import type { Conversation, PrivacyLevel } from '../types';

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
  ];

  const rawUrls = (env?.VITE_TURN_URLS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (rawUrls.length > 0) {
    const turnServer: RTCIceServer = {
      urls: rawUrls.length === 1 ? rawUrls[0] : rawUrls,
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
    iceCandidatePoolSize: 4,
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
}): CallPhase {
  if (
    params.iceConnectionState === 'failed' ||
    params.connectionState === 'failed'
  ) {
    return params.currentPhase === 'ringing' ? 'ringing' : 'connecting';
  }
  if (
    params.hasRemoteTrack ||
    params.iceConnectionState === 'connected' ||
    params.iceConnectionState === 'completed' ||
    params.connectionState === 'connected'
  ) {
    return 'connected';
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



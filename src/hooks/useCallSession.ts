import { useCallback, useEffect, useRef, useState } from 'react';
import type { UserProfile } from '../types';
import {
  answerDirectCall,
  createDirectCallOffer,
  declineDirectCall,
  endDirectCall,
  joinFirestoreRoomCall,
  leaveFirestoreRoomCall,
  muteFirestoreRoomParticipant,
  sendCallCandidate,
  sendFirestoreRoomSignal,
  subscribeToCallCandidates,
  subscribeToDirectCallDoc,
  subscribeToFirestoreRoomCall,
  subscribeToFirestoreRoomParticipants,
  subscribeToFirestoreRoomSignals,
  subscribeToUserCalls,
  toggleFirestoreRoomPause,
  updateDirectCallAnswerSdp,
  updateDirectCallMedia,
  updateDirectCallOfferSdp,
  updateFirestoreRoomCallMedia,
  type LiveDirectCallRecord,
} from '../services/callSignalingService';
import { sendServerWebPush } from '../services/pushService';
import { logDirectCallEventInFirestore } from '../services/chatService';
import {
  buildRtcConfiguration,
  computeRelayVideoDimensions,
  createOrderedDirectCallId,
  createIceCandidateBuffer,
  decodePcmBase64ToFloat32,
  deriveCallPhaseFromConnection,
  deriveRelayStatusNotice,
  downsampleFloat32Buffer,
  encodePcmFloat32ToBase64,
  extractPeerInfoFromCallDoc,
  getNextCameraFacing,
  hasTurnRelayServer,
  isSafeRelayVideoFrame,
  mapMediaErrorMessage,
  mergeRtcIceServers,
  pickAlternateVideoDeviceId,
  removeCallParticipant,
  resolveRelayChannelId,
  resolveSiblingRelayWsUrl,
  shouldPlayIncomingRingtone,
  shouldPlayOutgoingRingback,
  updateParticipantMedia,
  upsertCallParticipant,
  type CallParticipant,
  type CallPhase,
  type CameraFacingMode,
} from '../utils/callLogic';
import {
  ICE_RETRY_LIMITS,
  canRetryConnection as canRetryWithLimit,
  classifyIceCandidateError,
  computeReconnectBackoffMs,
  formatTurnAndRelayErrorMessage,
  isIceConfigExpiringSoon,
  validateTurnEntry,
  type IceCandidateErrorRecord,
  type TurnDiagnosticsReport,
} from '../utils/turnLogic';
import { startRingtoneLoop, unlockCallAudioContext } from '../utils/soundEffects';

export type CallMode = 'voice' | 'video';

export interface ActiveCallSession {
  channelId: string;
  callId?: string;
  title: string;
  peerUid?: string;
  peerName: string;
  peerInitials: string;
  peerColor: string;
  peerPhotoURL?: string;
  mode: CallMode;
  kind: 'direct' | 'group';
  isHost: boolean;
  isCaller: boolean;
  phase: CallPhase;
  transport: 'firestore' | 'ws';
  startedAt: number;
}

export interface IncomingCallAlert {
  channelId: string;
  callId?: string;
  transport: 'firestore' | 'ws';
  mode: CallMode;
  callerUid?: string;
  callerName: string;
  callerInitials: string;
  callerColor: string;
  callerPhotoURL?: string;
  offerSdp?: string;
}

const RTC_CONFIG: RTCConfiguration = buildRtcConfiguration(
  import.meta.env as {
    VITE_TURN_URLS?: string;
    VITE_TURN_USERNAME?: string;
    VITE_TURN_CREDENTIAL?: string;
  },
);

let cachedRuntimeIce: {
  config: RTCConfiguration;
  hasTurn: boolean;
  wsSupported: boolean;
  expiresAt?: number;
  turnReport: TurnDiagnosticsReport | null;
  fetchedAt: number;
} | null = null;

async function fetchRuntimeRtcConfiguration(forceRefresh = false): Promise<{
  config: RTCConfiguration;
  hasTurn: boolean;
  wsSupported: boolean;
  expiresAt?: number;
  turnReport: TurnDiagnosticsReport | null;
}> {
  const now = Date.now();
  if (
    !forceRefresh &&
    cachedRuntimeIce &&
    now - cachedRuntimeIce.fetchedAt < 5 * 60 * 1000 &&
    !isIceConfigExpiringSoon(
      cachedRuntimeIce.expiresAt,
      now,
      ICE_RETRY_LIMITS.TURN_CREDENTIAL_EXPIRY_BUFFER_MS,
    )
  ) {
    return {
      config: cachedRuntimeIce.config,
      hasTurn: cachedRuntimeIce.hasTurn,
      wsSupported: cachedRuntimeIce.wsSupported,
      expiresAt: cachedRuntimeIce.expiresAt,
      turnReport: cachedRuntimeIce.turnReport,
    };
  }
  const baseHasTurn = hasTurnRelayServer(RTC_CONFIG.iceServers);
  const fallbackWsSupported = cachedRuntimeIce?.wsSupported ?? true;
  if (typeof fetch !== 'function' || typeof window === 'undefined') {
    return {
      config: RTC_CONFIG,
      hasTurn: baseHasTurn,
      wsSupported: fallbackWsSupported,
      turnReport: null,
    };
  }
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const endpoint = forceRefresh ? '/api/ice-servers?refresh=1&verify=1' : '/api/ice-servers';
    const res = await fetch(endpoint, {
      cache: 'no-store',
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      return {
        config: RTC_CONFIG,
        hasTurn: baseHasTurn,
        wsSupported: fallbackWsSupported,
        turnReport: null,
      };
    }
    const data = (await res.json()) as {
      iceServers?: RTCIceServer[];
      hasTurn?: boolean;
      wsSupported?: boolean;
      expiresAt?: number;
      diagnostics?: TurnDiagnosticsReport;
    };
    const rawServers = Array.isArray(data.iceServers) ? data.iceServers : [];
    const validatedServers = rawServers.filter((entry) => {
      if (!entry || !entry.urls) return false;
      const list = Array.isArray(entry.urls) ? entry.urls : [entry.urls];
      const isTurn = list.some((u) => typeof u === 'string' && /^turns?:/i.test(u));
      if (!isTurn) return true;
      return validateTurnEntry({
        urls: entry.urls,
        username: entry.username,
        credential: entry.credential,
        expiresAt: data.expiresAt,
      }).valid;
    });
    const merged = mergeRtcIceServers(RTC_CONFIG, validatedServers);
    const hasTurn = hasTurnRelayServer(merged.iceServers);
    const wsSupported = data.wsSupported !== false;
    const turnReport = data.diagnostics ?? null;
    cachedRuntimeIce = {
      config: merged,
      hasTurn,
      wsSupported,
      expiresAt: data.expiresAt,
      turnReport,
      fetchedAt: Date.now(),
    };
    return {
      config: merged,
      hasTurn,
      wsSupported,
      expiresAt: data.expiresAt,
      turnReport,
    };
  } catch {
    return {
      config: RTC_CONFIG,
      hasTurn: baseHasTurn,
      wsSupported: fallbackWsSupported,
      turnReport: null,
    };
  }
}

function attachTracksForOfferer(
  pc: RTCPeerConnection,
  stream: MediaStream | null,
  includeVideo: boolean,
) {
  const audioTracks = stream?.getAudioTracks() ?? [];
  const videoTracks = stream?.getVideoTracks() ?? [];

  if (audioTracks.length > 0 && stream) {
    audioTracks.forEach((track) => pc.addTrack(track, stream));
  } else {
    try {
      pc.addTransceiver('audio', { direction: 'sendrecv' });
    } catch {
      // Ignore in browsers without transceiver support
    }
  }

  if (videoTracks.length > 0 && stream) {
    videoTracks.forEach((track) => pc.addTrack(track, stream));
  } else if (includeVideo) {
    try {
      pc.addTransceiver('video', { direction: 'sendrecv' });
    } catch {
      // Ignore
    }
  }
}

async function attachTracksForAnswerer(
  pc: RTCPeerConnection,
  stream: MediaStream | null,
) {
  if (!stream) return;
  const usedTransceivers = new Set<RTCRtpTransceiver>();
  for (const track of stream.getTracks()) {
    const matching = pc
      .getTransceivers()
      .find(
        (t) =>
          !usedTransceivers.has(t) &&
          (t.receiver.track?.kind === track.kind || t.sender.track?.kind === track.kind),
      );
    if (matching) {
      usedTransceivers.add(matching);
      try {
        matching.direction = 'sendrecv';
      } catch {
        // Ignore if transceiver direction cannot be updated
      }
      await matching.sender.replaceTrack(track);
      try {
        (matching.sender as RTCRtpSender & { setStreams?: (...streams: MediaStream[]) => void })
          .setStreams?.(stream);
      } catch {
        // Optional browser method
      }
    } else {
      pc.addTrack(track, stream);
    }
  }
}

async function replaceOrAttachLocalTrack(
  pc: RTCPeerConnection,
  track: MediaStreamTrack,
  stream: MediaStream,
) {
  const transceiver = pc
    .getTransceivers()
    .find(
      (t) => t.sender.track?.kind === track.kind || t.receiver.track?.kind === track.kind,
    );
  if (transceiver) {
    try {
      transceiver.direction = 'sendrecv';
    } catch {
      // Ignore readonly direction edge case
    }
    await transceiver.sender.replaceTrack(track);
  } else {
    pc.addTrack(track, stream);
  }
}

export function useCallSession(
  profile: UserProfile,
  authUid: string | null,
  onToast: (message: string, tone?: 'success' | 'info' | 'warning') => void,
) {
  const [wsConnected, setWsConnected] = useState(false);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [participants, setParticipants] = useState<CallParticipant[]>([]);
  const [paused, setPaused] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [cameraFacing, setCameraFacing] = useState<CameraFacingMode>('user');
  const [switchingCamera, setSwitchingCamera] = useState(false);
  const [ringtoneBlocked, setRingtoneBlocked] = useState(false);
  const [ringtoneRetryCount, setRingtoneRetryCount] = useState(0);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [remoteRelayVideoFrames, setRemoteRelayVideoFrames] = useState<Record<string, string>>({});
  const [relayAudioBlocked, setRelayAudioBlocked] = useState(false);
  const [canRetryConnection, setCanRetryConnection] = useState(false);
  const [incomingCall, setIncomingCall] = useState<IncomingCallAlert | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const siblingRelayWsRef = useRef<WebSocket | null>(null);
  const siblingConnectTimerRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const wsConnectTimeoutRef = useRef<number | null>(null);
  const connectWsRef = useRef<(() => void) | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const trackedRemoteMediaRef = useRef<WeakSet<MediaStreamTrack>>(new WeakSet());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const iceRestartCountsRef = useRef<Map<string, number>>(new Map());
  const iceRetryTimersRef = useRef<Map<string, number>>(new Map());
  const iceCheckingTimersRef = useRef<Map<string, number>>(new Map());
  const iceDisconnectedTimersRef = useRef<Map<string, number>>(new Map());
  const iceRestartHandlersRef = useRef<Map<string, () => Promise<void>>>(new Map());
  const iceAttemptsExhaustedRef = useRef(false);
  const iceCandidateErrorsRef = useRef<IceCandidateErrorRecord[]>([]);
  const activeCallRef = useRef<ActiveCallSession | null>(null);
  const selfIdRef = useRef<string | null>(null);
  const authUidRef = useRef<string | null>(null);
  const audioEnabledRef = useRef(false);
  const videoEnabledRef = useRef(false);
  const cameraFacingRef = useRef<CameraFacingMode>('user');
  const handRaisedRef = useRef(false);
  const onToastRef = useRef(onToast);
  const directUnsubsRef = useRef<(() => void)[]>([]);
  const roomUnsubsRef = useRef<(() => void)[]>([]);
  const dismissedIncomingCallIdsRef = useRef<Set<string>>(new Set());
  const directCallConnectedAtRef = useRef<number | null>(null);
  const loggedCallIdsRef = useRef<Set<string>>(new Set());
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const sessionMountedAtRef = useRef<number>(Date.now());

  const runtimeRtcConfigRef = useRef<RTCConfiguration>(RTC_CONFIG);
  const runtimeHasTurnRef = useRef<boolean>(hasTurnRelayServer(RTC_CONFIG.iceServers));
  const runtimeTurnReportRef = useRef<TurnDiagnosticsReport | null>(null);
  const wsSupportedRef = useRef<boolean>(true);
  const wsEverOpenedRef = useRef<boolean>(false);
  const webrtcConnectedRef = useRef(false);
  const relayChannelIdRef = useRef<string | null>(null);
  const relayActiveRef = useRef(false);
  const relayDesiredActiveRef = useRef(false);
  const relayReconnectAttemptRef = useRef(0);
  const wsIdleReconnectAttemptsRef = useRef(0);
  const relayExhaustedRef = useRef(false);
  const primaryRelayPeerCountRef = useRef(0);
  const siblingRelayPeerCountRef = useRef(0);
  const relayFallbackTimerRef = useRef<number | null>(null);
  const relayAudioCtxRef = useRef<AudioContext | null>(null);
  const relaySourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const relayProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const relayMuteGainRef = useRef<GainNode | null>(null);
  const relayMicCloneRef = useRef<MediaStream | null>(null);
  const relayNextPlayTimeRef = useRef<number>(0);
  const relayVideoTimerRef = useRef<number | null>(null);
  const relayVideoElRef = useRef<HTMLVideoElement | null>(null);
  const relayCanvasElRef = useRef<HTMLCanvasElement | null>(null);
  const relayVideoTrackIdRef = useRef<string>('');
  const speakerOnRef = useRef(true);

  activeCallRef.current = activeCall;
  authUidRef.current = authUid;
  selfIdRef.current = authUid || selfId;
  audioEnabledRef.current = audioEnabled;
  videoEnabledRef.current = videoEnabled;
  handRaisedRef.current = handRaised;
  speakerOnRef.current = speakerOn;
  onToastRef.current = onToast;

  const effectiveSelfId = authUid || selfId;

  const cleanupFirestoreDirectListeners = useCallback(() => {
    directUnsubsRef.current.forEach((unsub) => unsub());
    directUnsubsRef.current = [];
  }, []);

  const cleanupFirestoreRoomListeners = useCallback(() => {
    roomUnsubsRef.current.forEach((unsub) => unsub());
    roomUnsubsRef.current = [];
  }, []);

  const closeSiblingRelay = useCallback(() => {
    if (siblingConnectTimerRef.current !== null) {
      window.clearTimeout(siblingConnectTimerRef.current);
      siblingConnectTimerRef.current = null;
    }
    siblingRelayPeerCountRef.current = 0;
    const sibling = siblingRelayWsRef.current;
    siblingRelayWsRef.current = null;
    if (sibling) {
      try {
        if (sibling.readyState === WebSocket.OPEN) {
          sibling.send(JSON.stringify({ type: 'call:relay-leave' }));
        }
        sibling.close();
      } catch {
        // Ignore close errors
      }
    }
  }, []);

  const stopVideoRelayCapture = useCallback(() => {
    if (relayVideoTimerRef.current !== null) {
      window.clearInterval(relayVideoTimerRef.current);
      relayVideoTimerRef.current = null;
    }
    if (relayVideoElRef.current) {
      try {
        relayVideoElRef.current.pause();
        relayVideoElRef.current.srcObject = null;
        relayVideoElRef.current.remove();
      } catch {
        // Ignore cleanup errors
      }
      relayVideoElRef.current = null;
    }
    relayCanvasElRef.current = null;
    relayVideoTrackIdRef.current = '';
  }, []);

  const stopAudioRelay = useCallback(() => {
    if (relayFallbackTimerRef.current !== null) {
      window.clearTimeout(relayFallbackTimerRef.current);
      relayFallbackTimerRef.current = null;
    }
    relayActiveRef.current = false;
    relayDesiredActiveRef.current = false;
    relayReconnectAttemptRef.current = 0;
    relayExhaustedRef.current = false;
    webrtcConnectedRef.current = false;
    primaryRelayPeerCountRef.current = 0;
    setRelayAudioBlocked(false);
    setCanRetryConnection(false);
    stopVideoRelayCapture();
    closeSiblingRelay();
    setRemoteRelayVideoFrames({});
    if (relayProcessorRef.current) {
      try {
        relayProcessorRef.current.onaudioprocess = null;
        relayProcessorRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      relayProcessorRef.current = null;
    }
    if (relaySourceRef.current) {
      try {
        relaySourceRef.current.disconnect();
      } catch {
        // Ignore
      }
      relaySourceRef.current = null;
    }
    if (relayMuteGainRef.current) {
      try {
        relayMuteGainRef.current.disconnect();
      } catch {
        // Ignore
      }
      relayMuteGainRef.current = null;
    }
    if (relayMicCloneRef.current) {
      relayMicCloneRef.current.getTracks().forEach((t) => t.stop());
      relayMicCloneRef.current = null;
    }
    if (relayAudioCtxRef.current) {
      try {
        void relayAudioCtxRef.current.close();
      } catch {
        // Ignore
      }
      relayAudioCtxRef.current = null;
    }
    relayNextPlayTimeRef.current = 0;

    if (relayChannelIdRef.current) {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'call:relay-leave' }));
      }
      relayChannelIdRef.current = null;
    }
  }, [closeSiblingRelay, stopVideoRelayCapture]);

  const stopLocalMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    cameraFacingRef.current = 'user';
    setCameraFacing('user');
    setSwitchingCamera(false);
    setLocalStream(null);
  }, []);

  const clearPeerTimers = useCallback((remoteId?: string) => {
    const clearMap = (map: Map<string, number>) => {
      if (remoteId) {
        const timerId = map.get(remoteId);
        if (timerId !== undefined) {
          window.clearTimeout(timerId);
          map.delete(remoteId);
        }
      } else {
        map.forEach((timerId) => window.clearTimeout(timerId));
        map.clear();
      }
    };
    clearMap(iceRetryTimersRef.current);
    clearMap(iceCheckingTimersRef.current);
    clearMap(iceDisconnectedTimersRef.current);
  }, []);

  const closeAllPeerConnections = useCallback(() => {
    clearPeerTimers();
    peersRef.current.forEach((pc) => {
      try {
        pc.close();
      } catch {
        // Ignore close errors.
      }
    });
    peersRef.current.clear();
    remoteStreamsRef.current.clear();
    pendingCandidatesRef.current.clear();
    iceRestartCountsRef.current.clear();
    iceRestartHandlersRef.current.clear();
    iceAttemptsExhaustedRef.current = false;
    iceCandidateErrorsRef.current = [];
    setRemoteStreams({});
  }, [clearPeerTimers]);

  const publishRemoteTrack = useCallback((remoteId: string, event: RTCTrackEvent) => {
    const acc = remoteStreamsRef.current.get(remoteId) || new MediaStream();

    const addTrackIfNeeded = (track: MediaStreamTrack) => {
      for (const existing of acc.getTracks()) {
        if (existing.kind === track.kind && existing.readyState === 'ended' && existing.id !== track.id) {
          acc.removeTrack(existing);
        }
      }
      if (!acc.getTracks().some((t) => t.id === track.id)) {
        acc.addTrack(track);
      }
      if (!trackedRemoteMediaRef.current.has(track)) {
        trackedRemoteMediaRef.current.add(track);
        const refreshSnapshot = () => {
          const current = remoteStreamsRef.current.get(remoteId);
          if (!current) return;
          setRemoteStreams((prev) => ({
            ...prev,
            [remoteId]: new MediaStream(current.getTracks()),
          }));
        };
        track.onunmute = refreshSnapshot;
        track.onmute = refreshSnapshot;
        track.onended = refreshSnapshot;
      }
    };

    addTrackIfNeeded(event.track);
    if (event.streams[0]) {
      event.streams[0].getTracks().forEach(addTrackIfNeeded);
    }

    remoteStreamsRef.current.set(remoteId, acc);
    setRemoteStreams((prev) => ({
      ...prev,
      [remoteId]: new MediaStream(acc.getTracks()),
    }));
    setActiveCall((prev) =>
      prev
        ? {
            ...prev,
            phase: deriveCallPhaseFromConnection({
              currentPhase: prev.phase,
              hasRemoteTrack: true,
            }),
          }
        : prev,
    );
  }, []);

  const sendWs = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const ensureRelayAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!relayAudioCtxRef.current || relayAudioCtxRef.current.state === 'closed') {
      relayAudioCtxRef.current = new Ctx();
      relayNextPlayTimeRef.current = 0;
    }
    if (relayAudioCtxRef.current.state === 'suspended') {
      void relayAudioCtxRef.current
        .resume()
        .then(() => {
          if (relayAudioCtxRef.current?.state === 'running') {
            setRelayAudioBlocked(false);
          }
        })
        .catch(() => {});
    }
    return relayAudioCtxRef.current;
  }, []);

  const unlockAudioOutput = useCallback(() => {
    const ctx = ensureRelayAudioContext();
    if (!ctx) return;
    if (ctx.state === 'running') {
      setRelayAudioBlocked(false);
      return;
    }
    void ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') {
          setRelayAudioBlocked(false);
        }
      })
      .catch(() => {});
  }, [ensureRelayAudioContext]);

  const sendRelayPayload = useCallback((payload: unknown) => {
    const encoded = JSON.stringify(payload);
    const sibling = siblingRelayWsRef.current;
    const primary = wsRef.current;
    const siblingOpen = Boolean(sibling && sibling.readyState === WebSocket.OPEN);
    const primaryOpen = Boolean(primary && primary.readyState === WebSocket.OPEN);

    if (
      siblingOpen &&
      (siblingRelayPeerCountRef.current >= 2 ||
        !primaryOpen ||
        primaryRelayPeerCountRef.current < 2)
    ) {
      sibling!.send(encoded);
      if (primaryOpen && primaryRelayPeerCountRef.current >= 2) {
        primary!.send(encoded);
      }
      return true;
    }
    if (primaryOpen) {
      primary!.send(encoded);
      return true;
    }
    return false;
  }, []);

  const getRelayTransportStatus = useCallback(() => {
    const primaryOpen = wsRef.current?.readyState === WebSocket.OPEN;
    const siblingOpen = siblingRelayWsRef.current?.readyState === WebSocket.OPEN;
    const relayWsOpen = Boolean(primaryOpen || siblingOpen);
    const relayPeerCount = Math.max(
      primaryOpen ? primaryRelayPeerCountRef.current : 0,
      siblingOpen ? siblingRelayPeerCountRef.current : 0,
    );
    return { relayWsOpen, relayPeerCount };
  }, []);

  const refreshRelayStatusNotice = useCallback(() => {
    if (webrtcConnectedRef.current) return;
    if (relayExhaustedRef.current) {
      const { relayWsOpen } = getRelayTransportStatus();
      setCanRetryConnection(true);
      setMediaNotice(
        formatTurnAndRelayErrorMessage({
          turnReport: runtimeTurnReportRef.current,
          candidateErrors: iceCandidateErrorsRef.current,
          iceAttemptsExhausted: iceAttemptsExhaustedRef.current,
          relayExhausted: true,
          relayWsOpen,
          wsSupported: wsSupportedRef.current,
        }),
      );
      return;
    }
    if (!wsSupportedRef.current) return;
    if (!relayActiveRef.current && !relayDesiredActiveRef.current) return;
    const { relayWsOpen, relayPeerCount } = getRelayTransportStatus();
    const notice = deriveRelayStatusNotice({
      webrtcConnected: false,
      relayActive: true,
      relayWsOpen,
      relayPeerCount,
      relayReconnectAttempt: relayReconnectAttemptRef.current,
      relayMaxAttempts: ICE_RETRY_LIMITS.MAX_RELAY_RECONNECT_ATTEMPTS,
      relayExhausted: relayExhaustedRef.current,
    });
    setMediaNotice((prev) => {
      if (prev && /camera|microphone|permission/i.test(prev)) {
        return prev;
      }
      return notice;
    });
  }, [getRelayTransportStatus]);

  const playIncomingRelayFrame = useCallback(
    (sampleRate: number, pcmBase64: string) => {
      if (!speakerOnRef.current || webrtcConnectedRef.current) return;
      const ctx = ensureRelayAudioContext();
      if (!ctx || ctx.state !== 'running') {
        setRelayAudioBlocked(true);
        return;
      }
      setRelayAudioBlocked(false);
      try {
        const samples = decodePcmBase64ToFloat32(pcmBase64);
        if (samples.length === 0) return;
        const buf = ctx.createBuffer(1, samples.length, sampleRate);
        buf.getChannelData(0).set(samples);
        const source = ctx.createBufferSource();
        source.buffer = buf;
        source.connect(ctx.destination);
        const now = ctx.currentTime;
        if (
          relayNextPlayTimeRef.current < now ||
          relayNextPlayTimeRef.current > now + 0.35
        ) {
          relayNextPlayTimeRef.current = now + 0.03;
        }
        source.start(relayNextPlayTimeRef.current);
        relayNextPlayTimeRef.current += buf.duration;
      } catch {
        // Ignore malformed PCM frame
      }
    },
    [ensureRelayAudioContext],
  );

  const startAudioRelayCapture = useCallback(
    (channelId: string) => {
      if (relayProcessorRef.current) return;
      const stream = localStreamRef.current;
      const audioTracks = stream?.getAudioTracks() ?? [];
      if (audioTracks.length === 0) return;
      const ctx = ensureRelayAudioContext();
      if (!ctx) return;

      try {
        const clonedTracks = audioTracks.map((t) => t.clone());
        const clonedStream = new MediaStream(clonedTracks);
        relayMicCloneRef.current = clonedStream;
        const source = ctx.createMediaStreamSource(clonedStream);
        const processor = ctx.createScriptProcessor(2048, 1, 1);
        const muteGain = ctx.createGain();
        muteGain.gain.value = 0;

        processor.onaudioprocess = (ev) => {
          if (
            !relayActiveRef.current ||
            webrtcConnectedRef.current ||
            !audioEnabledRef.current
          ) {
            return;
          }
          const input = ev.inputBuffer.getChannelData(0);
          const down = downsampleFloat32Buffer(input, ctx.sampleRate, 16000);
          const pcm = encodePcmFloat32ToBase64(down);
          sendRelayPayload({
            type: 'call:audio-frame',
            channelId,
            fromId: selfIdRef.current || 'peer',
            sampleRate: 16000,
            pcm,
          });
        };

        source.connect(processor);
        processor.connect(muteGain);
        muteGain.connect(ctx.destination);
        relaySourceRef.current = source;
        relayProcessorRef.current = processor;
        relayMuteGainRef.current = muteGain;
      } catch {
        // Ignore Web Audio capture restriction if mic stream unavailable
      }
    },
    [ensureRelayAudioContext, sendRelayPayload],
  );

  const startVideoRelayCapture = useCallback(
    (channelId: string) => {
      if (typeof document === 'undefined' || relayVideoTimerRef.current !== null) return;
      const videoEl = document.createElement('video');
      videoEl.muted = true;
      videoEl.playsInline = true;
      videoEl.autoplay = true;
      videoEl.setAttribute('aria-hidden', 'true');
      videoEl.style.position = 'fixed';
      videoEl.style.left = '-9999px';
      videoEl.style.top = '-9999px';
      videoEl.style.width = '16px';
      videoEl.style.height = '16px';
      videoEl.style.opacity = '0';
      videoEl.style.pointerEvents = 'none';
      document.body?.appendChild(videoEl);
      const canvas = document.createElement('canvas');
      relayVideoElRef.current = videoEl;
      relayCanvasElRef.current = canvas;
      relayVideoTrackIdRef.current = '';

      relayVideoTimerRef.current = window.setInterval(() => {
        if (
          !relayActiveRef.current ||
          webrtcConnectedRef.current ||
          !videoEnabledRef.current
        ) {
          return;
        }
        if (document.visibilityState === 'hidden') return;
        const primary = wsRef.current;
        const sibling = siblingRelayWsRef.current;
        const primaryReady =
          primary && primary.readyState === WebSocket.OPEN && primary.bufferedAmount <= 256 * 1024;
        const siblingReady =
          sibling && sibling.readyState === WebSocket.OPEN && sibling.bufferedAmount <= 256 * 1024;
        if (!primaryReady && !siblingReady) {
          return;
        }
        const liveTrack = localStreamRef.current
          ?.getVideoTracks()
          .find((t) => t.enabled && t.readyState !== 'ended');
        if (!liveTrack) return;

        if (relayVideoTrackIdRef.current !== liveTrack.id) {
          relayVideoTrackIdRef.current = liveTrack.id;
          videoEl.srcObject = new MediaStream([liveTrack]);
          void videoEl.play().catch(() => {});
        }

        if (videoEl.readyState < 2 || videoEl.videoWidth <= 0 || videoEl.videoHeight <= 0) {
          return;
        }

        const dims = computeRelayVideoDimensions(videoEl.videoWidth, videoEl.videoHeight, 360);
        if (canvas.width !== dims.width) canvas.width = dims.width;
        if (canvas.height !== dims.height) canvas.height = dims.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(videoEl, 0, 0, dims.width, dims.height);
        try {
          const frame = canvas.toDataURL('image/jpeg', 0.52);
          if (isSafeRelayVideoFrame(frame)) {
            sendRelayPayload({
              type: 'call:video-frame',
              channelId,
              fromId: selfIdRef.current || 'peer',
              frame,
            });
          }
        } catch {
          // Ignore transient canvas encode errors
        }
      }, 110);
    },
    [sendRelayPayload],
  );

  const ensureSiblingRelayJoined = useCallback(
    (channelId: string) => {
      if (typeof window === 'undefined') return;
      const siblingUrl = resolveSiblingRelayWsUrl(window.location.hostname);
      if (!siblingUrl) return;
      const existing = siblingRelayWsRef.current;
      if (existing && (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING)) {
        if (existing.readyState === WebSocket.OPEN) {
          existing.send(JSON.stringify({ type: 'call:relay-join', channelId }));
        }
        return;
      }
      try {
        const siblingWs = new WebSocket(siblingUrl);
        siblingRelayWsRef.current = siblingWs;
        siblingWs.onopen = () => {
          if (relayChannelIdRef.current === channelId) {
            siblingWs.send(JSON.stringify({ type: 'call:relay-join', channelId }));
          }
          refreshRelayStatusNotice();
        };
        siblingWs.onmessage = (ev) => {
          let msg: Record<string, unknown>;
          try {
            msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
          } catch {
            return;
          }
          const type = msg.type;
          if (type === 'call:relay-peers' && msg.channelId === relayChannelIdRef.current) {
            siblingRelayPeerCountRef.current =
              typeof msg.count === 'number' ? msg.count : 0;
            refreshRelayStatusNotice();
            return;
          }
          if (
            type === 'call:audio-frame' &&
            typeof msg.pcm === 'string' &&
            msg.pcm &&
            msg.channelId === relayChannelIdRef.current &&
            !webrtcConnectedRef.current
          ) {
            if (!relayActiveRef.current) {
              relayActiveRef.current = true;
              startAudioRelayCapture(String(msg.channelId));
              startVideoRelayCapture(String(msg.channelId));
              setActiveCall((prev) =>
                prev
                  ? {
                      ...prev,
                      phase: deriveCallPhaseFromConnection({
                        currentPhase: prev.phase,
                        relayFallbackActive: true,
                      }),
                    }
                  : prev,
              );
            }
            const rate = typeof msg.sampleRate === 'number' ? msg.sampleRate : 16000;
            playIncomingRelayFrame(rate, msg.pcm);
            return;
          }
          if (
            type === 'call:video-frame' &&
            msg.channelId === relayChannelIdRef.current &&
            !webrtcConnectedRef.current
          ) {
            const fromId = String(msg.fromId || '');
            const frame = msg.frame;
            if (frame === '' && fromId) {
              setRemoteRelayVideoFrames((prev) => {
                if (!(fromId in prev)) return prev;
                const next = { ...prev };
                delete next[fromId];
                return next;
              });
              return;
            }
            if (isSafeRelayVideoFrame(frame) && fromId) {
              if (!relayActiveRef.current) {
                relayActiveRef.current = true;
                startAudioRelayCapture(String(msg.channelId));
                startVideoRelayCapture(String(msg.channelId));
                setActiveCall((prev) =>
                  prev
                    ? {
                        ...prev,
                        phase: deriveCallPhaseFromConnection({
                          currentPhase: prev.phase,
                          relayFallbackActive: true,
                        }),
                      }
                    : prev,
                );
              }
              setRemoteRelayVideoFrames((prev) => ({
                ...prev,
                [fromId]: frame,
              }));
            }
          }
        };
        siblingWs.onclose = () => {
          if (siblingRelayWsRef.current === siblingWs) {
            siblingRelayWsRef.current = null;
          }
          siblingRelayPeerCountRef.current = 0;
          refreshRelayStatusNotice();
        };
        siblingWs.onerror = () => {
          // Non-fatal if sibling preview is unavailable
        };
      } catch {
        // Ignore malformed sibling socket URL
      }
    },
    [playIncomingRelayFrame, refreshRelayStatusNotice, startAudioRelayCapture, startVideoRelayCapture],
  );

  const joinRelayChannel = useCallback(
    (channelId: string) => {
      if (!wsSupportedRef.current) return;
      if (relayChannelIdRef.current !== channelId) {
        relayChannelIdRef.current = channelId;
        primaryRelayPeerCountRef.current = 0;
        siblingRelayPeerCountRef.current = 0;
      }
      sendWs({ type: 'call:relay-join', channelId });
      if (typeof window !== 'undefined' && resolveSiblingRelayWsUrl(window.location.hostname)) {
        if (siblingConnectTimerRef.current !== null) {
          window.clearTimeout(siblingConnectTimerRef.current);
        }
        siblingConnectTimerRef.current = window.setTimeout(() => {
          siblingConnectTimerRef.current = null;
          if (
            relayChannelIdRef.current === channelId &&
            !webrtcConnectedRef.current &&
            primaryRelayPeerCountRef.current < 2
          ) {
            ensureSiblingRelayJoined(channelId);
          }
        }, 1200);
      }
    },
    [ensureSiblingRelayJoined, sendWs],
  );

  const activateAudioRelayFallback = useCallback(
    (channelId: string) => {
      if (!wsSupportedRef.current || webrtcConnectedRef.current || relayExhaustedRef.current) {
        return;
      }
      relayDesiredActiveRef.current = true;
      joinRelayChannel(channelId);

      const { relayWsOpen } = getRelayTransportStatus();
      if (!relayWsOpen) {
        const wsState = wsRef.current?.readyState;
        if (wsState !== WebSocket.CONNECTING && wsState !== WebSocket.OPEN && connectWsRef.current) {
          connectWsRef.current();
        }
        refreshRelayStatusNotice();
        return;
      }

      relayActiveRef.current = true;
      setCanRetryConnection(false);
      startAudioRelayCapture(channelId);
      startVideoRelayCapture(channelId);

      setActiveCall((prev) =>
        prev
          ? {
              ...prev,
              phase: deriveCallPhaseFromConnection({
                currentPhase: prev.phase,
                relayFallbackActive: true,
              }),
            }
          : prev,
      );
      refreshRelayStatusNotice();
    },
    [
      getRelayTransportStatus,
      joinRelayChannel,
      refreshRelayStatusNotice,
      startAudioRelayCapture,
      startVideoRelayCapture,
    ],
  );

  const scheduleRelayFallback = useCallback(
    (channelId: string) => {
      if (!wsSupportedRef.current || webrtcConnectedRef.current || relayExhaustedRef.current) {
        return;
      }
      joinRelayChannel(channelId);
      if (relayFallbackTimerRef.current !== null) return;
      const delayMs = runtimeHasTurnRef.current ? 6500 : 3500;
      relayFallbackTimerRef.current = window.setTimeout(() => {
        relayFallbackTimerRef.current = null;
        if (
          wsSupportedRef.current &&
          !webrtcConnectedRef.current &&
          !relayExhaustedRef.current &&
          activeCallRef.current
        ) {
          activateAudioRelayFallback(channelId);
        }
      }, delayMs);
    },
    [activateAudioRelayFallback, joinRelayChannel],
  );

  const attachConnectionMonitors = useCallback(
    (
      pc: RTCPeerConnection,
      remoteId: string,
      canAttemptIceRestart: boolean,
      onIceRestartOffer?: (offerSdp: string) => void | Promise<void>,
      relayChannelId?: string,
    ) => {
      const executeIceRestart = async () => {
        if (!activeCallRef.current || pc.connectionState === 'closed') return;
        const attemptCount = iceRestartCountsRef.current.get(remoteId) ?? 0;
        if (!canAttemptIceRestart || !canRetryWithLimit(attemptCount, ICE_RETRY_LIMITS.MAX_ICE_RECONNECT_ATTEMPTS)) {
          iceAttemptsExhaustedRef.current = true;
          if (!relayActiveRef.current && (relayExhaustedRef.current || !wsSupportedRef.current)) {
            setCanRetryConnection(true);
            setMediaNotice(
              formatTurnAndRelayErrorMessage({
                turnReport: runtimeTurnReportRef.current,
                candidateErrors: iceCandidateErrorsRef.current,
                iceAttemptsExhausted: true,
                relayExhausted: relayExhaustedRef.current,
                relayWsOpen: getRelayTransportStatus().relayWsOpen,
                wsSupported: wsSupportedRef.current,
              }),
            );
          }
          return;
        }

        const nextAttempt = attemptCount + 1;
        iceRestartCountsRef.current.set(remoteId, nextAttempt);

        try {
          const needsRefresh =
            isIceConfigExpiringSoon(cachedRuntimeIce?.expiresAt) ||
            iceCandidateErrorsRef.current.some(
              (e) =>
                e.category === 'expired_credentials' ||
                e.category === 'invalid_credentials' ||
                e.category === 'unreachable',
            );
          if (needsRefresh) {
            const refreshed = await fetchRuntimeRtcConfiguration(true);
            runtimeRtcConfigRef.current = refreshed.config;
            runtimeHasTurnRef.current = refreshed.hasTurn;
            runtimeTurnReportRef.current = refreshed.turnReport;
            wsSupportedRef.current = refreshed.wsSupported;
            if (typeof pc.setConfiguration === 'function') {
              try {
                pc.setConfiguration(refreshed.config);
              } catch {
                // Ignore if browser disallows setConfiguration in current state
              }
            }
          }

          if (!relayActiveRef.current && !relayExhaustedRef.current) {
            setMediaNotice(
              `Network connection interrupted — reconnecting (${nextAttempt}/${ICE_RETRY_LIMITS.MAX_ICE_RECONNECT_ATTEMPTS})…`,
            );
          }

          if (typeof pc.restartIce === 'function') {
            pc.restartIce();
          }
          const offer = await pc.createOffer({
            iceRestart: true,
            offerToReceiveAudio: true,
            offerToReceiveVideo: true,
          });
          await pc.setLocalDescription(offer);
          if (pc.localDescription?.sdp && onIceRestartOffer) {
            await onIceRestartOffer(pc.localDescription.sdp);
          }
        } catch {
          // Ignore ICE restart race
        }
      };

      iceRestartHandlersRef.current.set(remoteId, executeIceRestart);

      const scheduleIceRestart = (immediate = false) => {
        if (!activeCallRef.current || pc.connectionState === 'closed') return;
        if (iceRetryTimersRef.current.has(remoteId)) return;
        const attemptCount = iceRestartCountsRef.current.get(remoteId) ?? 0;
        if (!canAttemptIceRestart || !canRetryWithLimit(attemptCount, ICE_RETRY_LIMITS.MAX_ICE_RECONNECT_ATTEMPTS)) {
          iceAttemptsExhaustedRef.current = true;
          if (!relayActiveRef.current) {
            setCanRetryConnection(true);
            setMediaNotice(
              formatTurnAndRelayErrorMessage({
                turnReport: runtimeTurnReportRef.current,
                candidateErrors: iceCandidateErrorsRef.current,
                iceAttemptsExhausted: true,
                relayExhausted: relayExhaustedRef.current,
                relayWsOpen: getRelayTransportStatus().relayWsOpen,
                wsSupported: wsSupportedRef.current,
              }),
            );
          }
          return;
        }
        const delayMs = immediate
          ? 0
          : computeReconnectBackoffMs(
              attemptCount + 1,
              ICE_RETRY_LIMITS.ICE_RECONNECT_BASE_DELAY_MS,
              ICE_RETRY_LIMITS.ICE_RECONNECT_MAX_DELAY_MS,
            );
        const timerId = window.setTimeout(() => {
          iceRetryTimersRef.current.delete(remoteId);
          void executeIceRestart();
        }, delayMs);
        iceRetryTimersRef.current.set(remoteId, timerId);
      };

      pc.onicecandidateerror = (rawEvent) => {
        const ev = rawEvent as Event & { url?: string; errorCode?: number; errorText?: string };
        const classified = classifyIceCandidateError({
          url: ev.url,
          errorCode: ev.errorCode,
          errorText: ev.errorText,
        });
        iceCandidateErrorsRef.current = [...iceCandidateErrorsRef.current.slice(-9), classified];
        if (
          classified.category === 'expired_credentials' ||
          classified.category === 'invalid_credentials'
        ) {
          cachedRuntimeIce = null;
        }
      };

      const updateFromStates = () => {
        const iceState = pc.iceConnectionState;
        const connState = pc.connectionState;

        if (
          iceState === 'connected' ||
          iceState === 'completed' ||
          connState === 'connected'
        ) {
          webrtcConnectedRef.current = true;
          iceAttemptsExhaustedRef.current = false;
          iceRestartCountsRef.current.set(remoteId, 0);
          clearPeerTimers(remoteId);
          setCanRetryConnection(false);
          if (relayFallbackTimerRef.current !== null) {
            window.clearTimeout(relayFallbackTimerRef.current);
            relayFallbackTimerRef.current = null;
          }
          if (relayActiveRef.current || relayDesiredActiveRef.current) {
            relayActiveRef.current = false;
            relayDesiredActiveRef.current = false;
            stopVideoRelayCapture();
            setRemoteRelayVideoFrames({});
            setRelayAudioBlocked(false);
          }
          setMediaNotice((prev) =>
            prev &&
            /secure (server|media) relay|Direct P2P restricted|reconnecting|connection interrupted|TURN|Media connection failed/i.test(
              prev,
            )
              ? null
              : prev,
          );
          setActiveCall((prev) =>
            prev
              ? {
                  ...prev,
                  phase: deriveCallPhaseFromConnection({
                    currentPhase: prev.phase,
                    iceConnectionState: iceState,
                    connectionState: connState,
                  }),
                }
              : prev,
          );
          return;
        }

        const resolvedRelayId =
          relayChannelId ||
          resolveRelayChannelId({
            callId: activeCallRef.current?.callId,
            channelId: activeCallRef.current?.channelId,
            kind: activeCallRef.current?.kind,
          });

        if (iceState === 'checking') {
          if (!iceCheckingTimersRef.current.has(remoteId)) {
            const checkingTimer = window.setTimeout(() => {
              iceCheckingTimersRef.current.delete(remoteId);
              if (
                activeCallRef.current &&
                pc.connectionState !== 'closed' &&
                (pc.iceConnectionState === 'checking' || pc.iceConnectionState === 'new')
              ) {
                scheduleIceRestart(true);
                if (resolvedRelayId && !relayExhaustedRef.current) {
                  activateAudioRelayFallback(resolvedRelayId);
                }
              }
            }, ICE_RETRY_LIMITS.ICE_CHECKING_TIMEOUT_MS);
            iceCheckingTimersRef.current.set(remoteId, checkingTimer);
          }
          return;
        }

        if (iceState === 'failed' || connState === 'failed') {
          webrtcConnectedRef.current = false;
          clearPeerTimers(remoteId);
          scheduleIceRestart(false);
          if (resolvedRelayId && !relayExhaustedRef.current) {
            activateAudioRelayFallback(resolvedRelayId);
          }
        } else if (iceState === 'disconnected') {
          webrtcConnectedRef.current = false;
          if (!iceDisconnectedTimersRef.current.has(remoteId)) {
            const disconnTimer = window.setTimeout(() => {
              iceDisconnectedTimersRef.current.delete(remoteId);
              if (
                activeCallRef.current &&
                pc.connectionState !== 'closed' &&
                (pc.iceConnectionState === 'disconnected' ||
                  pc.iceConnectionState === 'failed')
              ) {
                scheduleIceRestart(true);
                if (resolvedRelayId && !relayExhaustedRef.current) {
                  activateAudioRelayFallback(resolvedRelayId);
                }
              }
            }, ICE_RETRY_LIMITS.ICE_DISCONNECTED_GRACE_MS);
            iceDisconnectedTimersRef.current.set(remoteId, disconnTimer);
          }
        }
      };

      pc.oniceconnectionstatechange = updateFromStates;
      pc.onconnectionstatechange = () => {
        updateFromStates();
        if (pc.connectionState === 'closed') {
          clearPeerTimers(remoteId);
          iceRestartHandlersRef.current.delete(remoteId);
          peersRef.current.delete(remoteId);
          remoteStreamsRef.current.delete(remoteId);
          setRemoteStreams((prev) => {
            const next = { ...prev };
            delete next[remoteId];
            return next;
          });
        }
      };
    },
    [
      activateAudioRelayFallback,
      clearPeerTimers,
      getRelayTransportStatus,
      stopVideoRelayCapture,
    ],
  );

  const flushPendingCandidates = useCallback(async (remoteId: string, pc: RTCPeerConnection) => {
    const queue = pendingCandidatesRef.current.get(remoteId);
    if (!queue || queue.length === 0) return;
    pendingCandidatesRef.current.delete(remoteId);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore late/incompatible ICE candidate.
      }
    }
  }, []);

  const addIceCandidateSafely = useCallback(
    async (remoteId: string, pc: RTCPeerConnection, candidate: RTCIceCandidateInit) => {
      if (!pc.remoteDescription) {
        const current = pendingCandidatesRef.current.get(remoteId) ?? [];
        current.push(candidate);
        pendingCandidatesRef.current.set(remoteId, current);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore transient candidate failures.
      }
    },
    [],
  );

  const createWsPeerConnection = useCallback(
    (remoteId: string, channelId: string, initiator: boolean) => {
      const existing = peersRef.current.get(remoteId);
      if (existing) return existing;
      if (typeof RTCPeerConnection === 'undefined') return null;

      const pc = new RTCPeerConnection(runtimeRtcConfigRef.current);
      peersRef.current.set(remoteId, pc);

      if (initiator) {
        attachTracksForOfferer(pc, localStreamRef.current, true);
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'call:signal',
            channelId,
            targetId: remoteId,
            signal: { candidate: event.candidate },
          });
        }
      };

      pc.ontrack = (event) => {
        publishRemoteTrack(remoteId, event);
      };

      attachConnectionMonitors(
        pc,
        remoteId,
        initiator,
        (offerSdp) => {
          sendWs({
            type: 'call:signal',
            channelId,
            targetId: remoteId,
            signal: { sdp: { type: 'offer', sdp: offerSdp } },
          });
        },
        channelId,
      );

      if (initiator) {
        pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true })
          .then((offer) => pc.setLocalDescription(offer))
          .then(() => {
            if (pc.localDescription) {
              sendWs({
                type: 'call:signal',
                channelId,
                targetId: remoteId,
                signal: { sdp: pc.localDescription },
              });
            }
          })
          .catch(() => {
            // Peer negotiation errors are non-fatal in single-client previews.
          });
      }

      return pc;
    },
    [attachConnectionMonitors, publishRemoteTrack, sendWs],
  );

  const endCall = useCallback(
    (silent = false) => {
      const current = activeCallRef.current;
      const uid = authUidRef.current;
      const connectedAt = directCallConnectedAtRef.current;
      directCallConnectedAtRef.current = null;

      cleanupFirestoreDirectListeners();
      cleanupFirestoreRoomListeners();

      if (current) {
        if (current.transport === 'firestore' && uid) {
          if (current.kind === 'direct' && current.callId) {
            if (current.peerUid && !loggedCallIdsRef.current.has(current.callId)) {
              const durationSec = connectedAt
                ? Math.max(1, Math.floor((Date.now() - connectedAt) / 1000))
                : 0;
              if (connectedAt) {
                loggedCallIdsRef.current.add(current.callId);
                void logDirectCallEventInFirestore({
                  callId: current.callId,
                  selfUid: uid,
                  selfProfile: profileRef.current,
                  peer: {
                    uid: current.peerUid,
                    name: current.peerName,
                    initials: current.peerInitials,
                    avatarColor: current.peerColor,
                    photoURL: current.peerPhotoURL,
                  },
                  mode: current.mode,
                  status: 'ended',
                  durationSec,
                  endedAtMs: Date.now(),
                });
              } else if (current.isCaller) {
                loggedCallIdsRef.current.add(current.callId);
                void sendServerWebPush(current.peerUid, {
                  type: 'call-cancelled',
                  callId: current.callId,
                  mode: current.mode,
                  callerName: profileRef.current.displayName || 'Someone',
                  callerPhotoURL: profileRef.current.photoURL,
                });
                void logDirectCallEventInFirestore({
                  callId: current.callId,
                  selfUid: uid,
                  selfProfile: profileRef.current,
                  peer: {
                    uid: current.peerUid,
                    name: current.peerName,
                    initials: current.peerInitials,
                    avatarColor: current.peerColor,
                    photoURL: current.peerPhotoURL,
                  },
                  mode: current.mode,
                  status: 'missed',
                  durationSec: 0,
                  endedAtMs: Date.now(),
                });
              }
            }
            void endDirectCall(current.callId, uid);
          } else if (current.kind === 'group') {
            const roomId = current.channelId.replace(/^room:/, '');
            void leaveFirestoreRoomCall(roomId, uid);
          }
        } else {
          sendWs({ type: 'call:leave', channelId: current.channelId });
        }
      }

      stopAudioRelay();
      stopLocalMedia();
      closeAllPeerConnections();
      setActiveCall(null);
      setParticipants([]);
      setPaused(false);
      setAudioEnabled(false);
      setVideoEnabled(false);
      setHandRaised(false);
      setMediaNotice(null);
      setElapsedSeconds(0);
      if (!silent && current) {
        onToastRef.current('Call ended.', 'info');
      }
    },
    [
      cleanupFirestoreDirectListeners,
      cleanupFirestoreRoomListeners,
      closeAllPeerConnections,
      sendWs,
      stopLocalMedia,
    ],
  );

  // Outgoing ringback tone loop while caller waits on ringing call
  useEffect(() => {
    if (
      !shouldPlayOutgoingRingback({
        activeCallKind: activeCall?.kind,
        callPhase: activeCall?.phase ?? 'connected',
        isCaller: Boolean(activeCall?.isCaller),
      })
    ) {
      return;
    }
    setRingtoneBlocked(false);
    return startRingtoneLoop('ring-outgoing', {
      onAutoplayBlocked: (blocked) => setRingtoneBlocked(blocked),
    });
  }, [activeCall?.kind, activeCall?.phase, activeCall?.isCaller, ringtoneRetryCount]);

  // Incoming ringtone loop while incoming call alert is visible
  useEffect(() => {
    if (
      !shouldPlayIncomingRingtone({
        hasIncomingCall: Boolean(incomingCall),
        hasActiveCall: Boolean(activeCall),
      })
    ) {
      return;
    }
    setRingtoneBlocked(false);
    return startRingtoneLoop('ring-incoming', {
      onAutoplayBlocked: (blocked) => setRingtoneBlocked(blocked),
    });
  }, [incomingCall, activeCall, ringtoneRetryCount]);

  // Subscribe to Firestore incoming direct calls when signed in
  useEffect(() => {
    if (!authUid) return;
    sessionMountedAtRef.current = Date.now();

    const unsub = subscribeToUserCalls(authUid, (calls: LiveDirectCallRecord[]) => {
      const activeIds = new Set(calls.filter((c) => c.status === 'ringing').map((c) => c.id));
      setIncomingCall((prev) => {
        if (prev?.transport === 'firestore' && prev.callId && !activeIds.has(prev.callId)) {
          return null;
        }
        return prev;
      });

      if (activeCallRef.current) return;

      const freshIncoming = calls.find(
        (c) =>
          c.calleeUid === authUid &&
          c.status === 'ringing' &&
          !dismissedIncomingCallIdsRef.current.has(c.id) &&
          Date.now() - c.createdAtMs < 3 * 60 * 1000 &&
          c.createdAtMs >= sessionMountedAtRef.current - 2 * 60 * 1000,
      );

      if (freshIncoming) {
        setIncomingCall((prev) => {
          if (
            prev &&
            prev.transport === 'firestore' &&
            prev.callId === freshIncoming.id &&
            prev.mode === freshIncoming.mode &&
            prev.callerName === freshIncoming.callerName &&
            prev.callerPhotoURL === freshIncoming.callerPhotoURL &&
            prev.offerSdp === freshIncoming.offerSdp
          ) {
            return prev;
          }
          return {
            channelId: `call:${freshIncoming.id}`,
            callId: freshIncoming.id,
            transport: 'firestore',
            mode: freshIncoming.mode,
            callerUid: freshIncoming.callerUid,
            callerName: freshIncoming.callerName,
            callerInitials: freshIncoming.callerInitials,
            callerColor: freshIncoming.callerColor,
            callerPhotoURL: freshIncoming.callerPhotoURL,
            offerSdp: freshIncoming.offerSdp,
          };
        });
      }
    });

    return () => {
      unsub();
    };
  }, [authUid]);

  // WebSocket signaling for guest/local ?autostart=1 previews
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let disposed = false;

    const connect = () => {
      if (disposed || !wsSupportedRef.current) return;
      const existingWs = wsRef.current;
      if (
        existingWs &&
        (existingWs.readyState === WebSocket.OPEN ||
          existingWs.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }
      if (wsConnectTimeoutRef.current !== null) {
        window.clearTimeout(wsConnectTimeoutRef.current);
        wsConnectTimeoutRef.current = null;
      }
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      wsConnectTimeoutRef.current = window.setTimeout(() => {
        wsConnectTimeoutRef.current = null;
        if (!disposed && ws.readyState === WebSocket.CONNECTING) {
          try {
            ws.close();
          } catch {
            // Ignore timeout close failure
          }
        }
      }, ICE_RETRY_LIMITS.RELAY_CONNECT_TIMEOUT_MS);

      ws.onopen = () => {
        if (disposed) return;
        if (wsConnectTimeoutRef.current !== null) {
          window.clearTimeout(wsConnectTimeoutRef.current);
          wsConnectTimeoutRef.current = null;
        }
        wsEverOpenedRef.current = true;
        wsSupportedRef.current = true;
        relayReconnectAttemptRef.current = 0;
        wsIdleReconnectAttemptsRef.current = 0;
        relayExhaustedRef.current = false;
        setCanRetryConnection(false);
        setWsConnected(true);
        const activeRelay = relayChannelIdRef.current;
        if (activeRelay) {
          ws.send(JSON.stringify({ type: 'call:relay-join', channelId: activeRelay }));
          if (relayDesiredActiveRef.current && !webrtcConnectedRef.current) {
            activateAudioRelayFallback(activeRelay);
          } else {
            refreshRelayStatusNotice();
          }
        }
      };

      ws.onmessage = async (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = msg.type;
        if (type === 'session:ready' && typeof msg.clientId === 'string') {
          setSelfId(msg.clientId);
          return;
        }

        if (type === 'call:error' && typeof msg.message === 'string') {
          onToastRef.current(msg.message, 'warning');
          return;
        }

        if (type === 'call:incoming') {
          const channelId = String(msg.channelId || '');
          if (activeCallRef.current?.channelId === channelId) return;
          setIncomingCall({
            channelId,
            transport: 'ws',
            mode: msg.mode === 'video' ? 'video' : 'voice',
            callerName: String(msg.callerName || 'Friend'),
            callerInitials: String(msg.callerInitials || 'FR'),
            callerColor: String(msg.callerColor || '#6C4CF1'),
          });
          return;
        }

        if (type === 'call:declined') {
          if (activeCallRef.current?.channelId === msg.channelId) {
            onToastRef.current(`${String(msg.byName || 'Your friend')} declined the call.`, 'info');
            endCall(true);
          }
          return;
        }

        if (type === 'call:audio-frame') {
          const channelId = String(msg.channelId || '');
          const pcm = typeof msg.pcm === 'string' ? msg.pcm : '';
          const sampleRate = typeof msg.sampleRate === 'number' ? msg.sampleRate : 16000;
          if (
            pcm &&
            relayChannelIdRef.current === channelId &&
            !webrtcConnectedRef.current
          ) {
            if (!relayActiveRef.current) {
              relayActiveRef.current = true;
              startAudioRelayCapture(channelId);
              startVideoRelayCapture(channelId);
              setActiveCall((prev) =>
                prev
                  ? {
                      ...prev,
                      phase: deriveCallPhaseFromConnection({
                        currentPhase: prev.phase,
                        relayFallbackActive: true,
                      }),
                    }
                  : prev,
              );
            }
            playIncomingRelayFrame(sampleRate, pcm);
          }
          return;
        }

        if (type === 'call:video-frame') {
          const channelId = String(msg.channelId || '');
          const fromId = String(msg.fromId || '');
          const frame = msg.frame;
          if (relayChannelIdRef.current !== channelId || webrtcConnectedRef.current) {
            return;
          }
          if (frame === '') {
            if (fromId) {
              setRemoteRelayVideoFrames((prev) => {
                if (!(fromId in prev)) return prev;
                const next = { ...prev };
                delete next[fromId];
                return next;
              });
            }
            return;
          }
          if (isSafeRelayVideoFrame(frame) && fromId) {
            if (!relayActiveRef.current) {
              relayActiveRef.current = true;
              startAudioRelayCapture(channelId);
              startVideoRelayCapture(channelId);
              setActiveCall((prev) =>
                prev
                  ? {
                      ...prev,
                      phase: deriveCallPhaseFromConnection({
                        currentPhase: prev.phase,
                        relayFallbackActive: true,
                      }),
                    }
                  : prev,
              );
            }
            setRemoteRelayVideoFrames((prev) => ({
              ...prev,
              [fromId]: frame,
            }));
          }
          return;
        }

        if (type === 'call:relay-peers') {
          if (msg.channelId === relayChannelIdRef.current) {
            primaryRelayPeerCountRef.current =
              typeof msg.count === 'number' ? msg.count : 0;
            refreshRelayStatusNotice();
          }
          return;
        }

        if (type === 'call:state') {
          const channelId = String(msg.channelId || '');
          if (activeCallRef.current?.transport === 'firestore') return;
          const list = Array.isArray(msg.participants)
            ? (msg.participants as CallParticipant[])
            : [];
          const myId = typeof msg.selfId === 'string' ? msg.selfId : selfIdRef.current;
          setParticipants(list);
          setPaused(Boolean(msg.paused));

          const hasRemote = list.some((p) => myId && p.id !== myId);
          if (hasRemote) {
            setActiveCall((prev) =>
              prev && prev.phase === 'ringing' ? { ...prev, phase: 'connecting' } : prev,
            );
          }

          list.forEach((p) => {
            if (myId && p.id !== myId) {
              createWsPeerConnection(p.id, channelId, true);
            }
          });
          if (hasRemote) {
            scheduleRelayFallback(channelId);
          }
          return;
        }

        if (type === 'call:joined') {
          const channelId = String(msg.channelId || '');
          const participant = msg.participant as CallParticipant | undefined;
          if (
            !participant ||
            activeCallRef.current?.channelId !== channelId ||
            activeCallRef.current?.transport === 'firestore'
          ) {
            return;
          }
          setParticipants((prev) => upsertCallParticipant(prev, participant));
          setActiveCall((prev) =>
            prev && prev.phase === 'ringing' ? { ...prev, phase: 'connecting' } : prev,
          );
          scheduleRelayFallback(channelId);
          return;
        }

        if (type === 'call:left') {
          const channelId = String(msg.channelId || '');
          const participantId = String(msg.participantId || '');
          if (
            activeCallRef.current?.channelId !== channelId ||
            activeCallRef.current?.transport === 'firestore'
          ) {
            return;
          }
          setParticipants((prev) => removeCallParticipant(prev, participantId));
          const pc = peersRef.current.get(participantId);
          if (pc) {
            pc.close();
            peersRef.current.delete(participantId);
          }
          remoteStreamsRef.current.delete(participantId);
          setRemoteStreams((prev) => {
            const next = { ...prev };
            delete next[participantId];
            return next;
          });
          setRemoteRelayVideoFrames((prev) => {
            if (!(participantId in prev)) return prev;
            const next = { ...prev };
            delete next[participantId];
            return next;
          });
          return;
        }

        if (type === 'call:media') {
          const channelId = String(msg.channelId || '');
          const participantId = String(msg.participantId || '');
          if (
            activeCallRef.current?.channelId !== channelId ||
            activeCallRef.current?.transport === 'firestore'
          ) {
            return;
          }
          const remoteVideoOn = Boolean(msg.videoEnabled);
          setParticipants((prev) =>
            updateParticipantMedia(prev, participantId, {
              audioEnabled: Boolean(msg.audioEnabled),
              videoEnabled: remoteVideoOn,
              handRaised: Boolean(msg.handRaised),
            }),
          );
          if (!remoteVideoOn) {
            setRemoteRelayVideoFrames((prev) => {
              if (!(participantId in prev)) return prev;
              const next = { ...prev };
              delete next[participantId];
              return next;
            });
          }
          return;
        }

        if (type === 'call:moderated') {
          const channelId = String(msg.channelId || '');
          if (activeCallRef.current?.channelId !== channelId) return;
          if (msg.action === 'toggle-pause') {
            const nextPaused = Boolean(msg.paused);
            setPaused(nextPaused);
            onToastRef.current(
              nextPaused
                ? 'Host paused new entries to this call.'
                : 'Room call is open for new entries again.',
              'info',
            );
          } else if (msg.action === 'mute-participant' && msg.targetId === selfIdRef.current) {
            if (localStreamRef.current) {
              localStreamRef.current.getAudioTracks().forEach((t) => {
                t.enabled = false;
              });
            }
            setAudioEnabled(false);
            setHandRaised(false);
            onToastRef.current('A room host muted your microphone.', 'warning');
          } else if (msg.action === 'remove-participant' && msg.targetId === selfIdRef.current) {
            onToastRef.current('You were removed from the room call by the host.', 'warning');
            endCall(true);
          }
          return;
        }

        if (type === 'call:signal') {
          const channelId = String(msg.channelId || '');
          const fromId = String(msg.fromId || '');
          const signal = msg.signal as {
            sdp?: RTCSessionDescriptionInit;
            candidate?: RTCIceCandidateInit;
          };
          if (
            !signal ||
            activeCallRef.current?.channelId !== channelId ||
            activeCallRef.current?.transport === 'firestore'
          ) {
            return;
          }

          const pc = createWsPeerConnection(fromId, channelId, false);
          if (!pc) return;

          try {
            if (signal.sdp) {
              await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
              if (signal.sdp.type === 'offer') {
                await attachTracksForAnswerer(pc, localStreamRef.current);
                await flushPendingCandidates(fromId, pc);
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                if (pc.localDescription) {
                  sendWs({
                    type: 'call:signal',
                    channelId,
                    targetId: fromId,
                    signal: { sdp: pc.localDescription },
                  });
                }
              } else {
                await flushPendingCandidates(fromId, pc);
              }
              setActiveCall((prev) =>
                prev && prev.phase === 'ringing' ? { ...prev, phase: 'connecting' } : prev,
              );
            } else if (signal.candidate) {
              await addIceCandidateSafely(fromId, pc, signal.candidate);
            }
          } catch {
            // Ignore transient ICE/SDP races.
          }
        }
      };

      ws.onclose = () => {
        if (wsConnectTimeoutRef.current !== null) {
          window.clearTimeout(wsConnectTimeoutRef.current);
          wsConnectTimeoutRef.current = null;
        }
        if (disposed) return;
        setWsConnected(false);
        primaryRelayPeerCountRef.current = 0;
        if (!wsSupportedRef.current) {
          return;
        }

        const hasActiveCall = Boolean(activeCallRef.current);
        const needsRelay = Boolean(
          hasActiveCall &&
            !webrtcConnectedRef.current &&
            (relayActiveRef.current ||
              relayDesiredActiveRef.current ||
              relayChannelIdRef.current),
        );

        if (needsRelay) {
          if (
            canRetryWithLimit(
              relayReconnectAttemptRef.current,
              ICE_RETRY_LIMITS.MAX_RELAY_RECONNECT_ATTEMPTS,
            )
          ) {
            relayReconnectAttemptRef.current += 1;
            const delayMs = computeReconnectBackoffMs(
              relayReconnectAttemptRef.current,
              ICE_RETRY_LIMITS.RELAY_RECONNECT_BASE_DELAY_MS,
              ICE_RETRY_LIMITS.RELAY_RECONNECT_MAX_DELAY_MS,
            );
            refreshRelayStatusNotice();
            reconnectTimerRef.current = window.setTimeout(connect, delayMs);
          } else {
            relayExhaustedRef.current = true;
            relayActiveRef.current = false;
            relayDesiredActiveRef.current = false;
            stopVideoRelayCapture();
            setCanRetryConnection(true);
            setMediaNotice(
              formatTurnAndRelayErrorMessage({
                turnReport: runtimeTurnReportRef.current,
                candidateErrors: iceCandidateErrorsRef.current,
                iceAttemptsExhausted: iceAttemptsExhaustedRef.current,
                relayExhausted: true,
                relayWsOpen: false,
                wsSupported: wsSupportedRef.current,
              }),
            );
          }
          return;
        }

        if (!wsEverOpenedRef.current && wsIdleReconnectAttemptsRef.current === 0) {
          wsIdleReconnectAttemptsRef.current = 1;
          void fetchRuntimeRtcConfiguration(false).then((info) => {
            if (disposed) return;
            wsSupportedRef.current = info.wsSupported;
            runtimeRtcConfigRef.current = info.config;
            runtimeHasTurnRef.current = info.hasTurn;
            runtimeTurnReportRef.current = info.turnReport;
            if (info.wsSupported && !wsEverOpenedRef.current && !activeCallRef.current) {
              reconnectTimerRef.current = window.setTimeout(connect, 3000);
            }
          });
          return;
        }

        if (wsIdleReconnectAttemptsRef.current < 5) {
          wsIdleReconnectAttemptsRef.current += 1;
          const idleDelayMs = computeReconnectBackoffMs(
            wsIdleReconnectAttemptsRef.current,
            3000,
            30000,
          );
          reconnectTimerRef.current = window.setTimeout(connect, idleDelayMs);
        }
      };
    };

    connectWsRef.current = connect;
    connect();
    const keepaliveTimer = window.setInterval(() => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN && (activeCallRef.current || relayChannelIdRef.current)) {
        ws.send(JSON.stringify({ type: 'call:ping' }));
      }
      const sibling = siblingRelayWsRef.current;
      if (sibling && sibling.readyState === WebSocket.OPEN && relayChannelIdRef.current) {
        sibling.send(JSON.stringify({ type: 'call:ping' }));
      }
    }, 25000);

    return () => {
      disposed = true;
      connectWsRef.current = null;
      window.clearInterval(keepaliveTimer);
      if (wsConnectTimeoutRef.current !== null) {
        window.clearTimeout(wsConnectTimeoutRef.current);
      }
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
      cleanupFirestoreDirectListeners();
      cleanupFirestoreRoomListeners();
      stopAudioRelay();
      stopLocalMedia();
      closeAllPeerConnections();
    };
  }, [
    activateAudioRelayFallback,
    addIceCandidateSafely,
    cleanupFirestoreDirectListeners,
    cleanupFirestoreRoomListeners,
    closeAllPeerConnections,
    createWsPeerConnection,
    endCall,
    flushPendingCandidates,
    playIncomingRelayFrame,
    refreshRelayStatusNotice,
    scheduleRelayFallback,
    sendWs,
    startAudioRelayCapture,
    startVideoRelayCapture,
    stopAudioRelay,
    stopLocalMedia,
  ]);

  useEffect(() => {
    if (!activeCall) {
      directCallConnectedAtRef.current = null;
      return;
    }
    if (activeCall.phase === 'connected' && directCallConnectedAtRef.current === null) {
      directCallConnectedAtRef.current = Date.now();
    }
    const interval = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - activeCall.startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeCall]);

  // Auto-end unanswered outgoing direct calls after 35 seconds so both users see a Missed call card
  useEffect(() => {
    if (
      !activeCall ||
      activeCall.kind !== 'direct' ||
      !activeCall.isCaller ||
      activeCall.phase !== 'ringing' ||
      activeCall.transport !== 'firestore'
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (
        activeCallRef.current?.callId === activeCall.callId &&
        activeCallRef.current?.phase === 'ringing'
      ) {
        onToastRef.current(`${activeCall.peerName} didn't answer.`, 'info');
        endCall(true);
      }
    }, 35_000);
    return () => window.clearTimeout(timer);
  }, [activeCall, endCall]);

  const acquireUserMedia = useCallback(
    async (mode: CallMode, startMuted?: boolean) => {
      let acquiredStream: MediaStream | null = null;
      let notice: string | null = null;
      let audioOn = !startMuted;
      let videoOn = mode === 'video';

      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };

      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        try {
          acquiredStream = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraints,
            video: mode === 'video' ? { facingMode: 'user' } : false,
          });
          acquiredStream.getAudioTracks().forEach((track) => {
            track.enabled = audioOn;
          });
          acquiredStream.getVideoTracks().forEach((track) => {
            track.enabled = videoOn;
          });
        } catch (err) {
          const errorName = err instanceof Error ? err.name : 'UnknownError';
          if (mode === 'video') {
            try {
              acquiredStream = await navigator.mediaDevices.getUserMedia({
                audio: audioConstraints,
                video: false,
              });
              acquiredStream.getAudioTracks().forEach((track) => {
                track.enabled = audioOn;
              });
              videoOn = false;
              notice =
                'Camera was unavailable, so you joined with microphone audio only.';
            } catch {
              notice = mapMediaErrorMessage(errorName, mode);
              audioOn = false;
              videoOn = false;
            }
          } else {
            notice = mapMediaErrorMessage(errorName, mode);
            audioOn = false;
            videoOn = false;
          }
        }
      } else {
        notice = 'Audio/video hardware is unavailable in this browser. Joined in listen-only mode.';
        audioOn = false;
        videoOn = false;
      }

      return { acquiredStream, notice, audioOn, videoOn };
    },
    [],
  );

  const createFirestoreRoomPeerConnection = useCallback(
    (roomId: string, myUid: string, remoteUid: string, initiator: boolean) => {
      const existing = peersRef.current.get(remoteUid);
      if (existing) return existing;
      if (typeof RTCPeerConnection === 'undefined') return null;

      const pc = new RTCPeerConnection(runtimeRtcConfigRef.current);
      peersRef.current.set(remoteUid, pc);

      if (initiator) {
        attachTracksForOfferer(pc, localStreamRef.current, true);
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendFirestoreRoomSignal({
            roomId,
            senderUid: myUid,
            targetUid: remoteUid,
            kind: 'candidate',
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        publishRemoteTrack(remoteUid, event);
      };

      attachConnectionMonitors(
        pc,
        remoteUid,
        initiator,
        async (offerSdp) => {
          await sendFirestoreRoomSignal({
            roomId,
            senderUid: myUid,
            targetUid: remoteUid,
            kind: 'offer',
            sdp: offerSdp,
          });
        },
        `room:${roomId}`,
      );

      if (initiator) {
        pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true })
          .then((offer) => pc.setLocalDescription(offer))
          .then(() => {
            if (pc.localDescription?.sdp) {
              return sendFirestoreRoomSignal({
                roomId,
                senderUid: myUid,
                targetUid: remoteUid,
                kind: 'offer',
                sdp: pc.localDescription.sdp,
              });
            }
          })
          .catch(() => {});
      }

      return pc;
    },
    [attachConnectionMonitors, publishRemoteTrack],
  );

  const startCall = useCallback(
    async (options: {
      channelId: string;
      callId?: string;
      title: string;
      mode: CallMode;
      kind: 'direct' | 'group';
      targetUid?: string;
      targetName?: string;
      targetInitials?: string;
      targetColor?: string;
      targetPhotoURL?: string;
      offerSdp?: string;
      isHost?: boolean;
      startMuted?: boolean;
      ringPeer?: boolean;
    }) => {
      cleanupFirestoreDirectListeners();
      cleanupFirestoreRoomListeners();
      stopAudioRelay();
      stopLocalMedia();
      closeAllPeerConnections();
      ensureRelayAudioContext();
      unlockCallAudioContext();

      const [{ acquiredStream, notice, audioOn, videoOn }, runtimeIce] = await Promise.all([
        acquireUserMedia(options.mode, options.startMuted),
        fetchRuntimeRtcConfiguration(false),
      ]);

      runtimeRtcConfigRef.current = runtimeIce.config;
      runtimeHasTurnRef.current = runtimeIce.hasTurn;
      runtimeTurnReportRef.current = runtimeIce.turnReport;
      wsSupportedRef.current = runtimeIce.wsSupported;
      if (
        !notice &&
        runtimeIce.turnReport &&
        (runtimeIce.turnReport.status === 'invalid_credentials' ||
          runtimeIce.turnReport.status === 'expired' ||
          runtimeIce.turnReport.status === 'unreachable')
      ) {
        setMediaNotice(
          formatTurnAndRelayErrorMessage({
            turnReport: runtimeIce.turnReport,
            wsSupported: runtimeIce.wsSupported,
          }),
        );
      } else {
        setMediaNotice(notice);
      }

      if (!runtimeIce.wsSupported) {
        if (reconnectTimerRef.current !== null) {
          window.clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = null;
        }
        const staleWs = wsRef.current;
        if (staleWs && staleWs.readyState !== WebSocket.CLOSED) {
          try {
            staleWs.close();
          } catch {
            // Ignore close error
          }
        }
      } else if (
        connectWsRef.current &&
        (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED)
      ) {
        wsIdleReconnectAttemptsRef.current = 0;
        relayReconnectAttemptRef.current = 0;
        relayExhaustedRef.current = false;
        connectWsRef.current();
      }

      localStreamRef.current = acquiredStream;
      setLocalStream(acquiredStream);
      setAudioEnabled(audioOn);
      setVideoEnabled(videoOn);
      setHandRaised(false);
      setSpeakerOn(true);
      setElapsedSeconds(0);
      setIncomingCall(null);

      const uid = authUidRef.current;
      const peerName = options.targetName || options.title;
      const peerInitials =
        options.targetInitials || peerName.trim().slice(0, 2).toUpperCase() || 'FR';
      const peerColor = options.targetColor || '#22C7B8';

      // --- CROSS-SERVER FIRESTORE DIRECT 1-TO-1 CALL ---
      if (uid && options.kind === 'direct' && (options.targetUid || options.callId)) {
        const isAnswering = Boolean(options.callId && options.offerSdp);
        const callId = options.callId || createOrderedDirectCallId();
        const remoteUid = options.targetUid || 'remote-peer';

        if (typeof RTCPeerConnection === 'undefined') {
          onToastRef.current('WebRTC is unavailable in this browser.', 'warning');
          stopLocalMedia();
          return;
        }

        const pc = new RTCPeerConnection(runtimeRtcConfigRef.current);
        peersRef.current.set(remoteUid, pc);
        if (!isAnswering) {
          attachTracksForOfferer(pc, acquiredStream, true);
        }

        const outgoingIceBuffer = createIceCandidateBuffer(isAnswering);

        const session: ActiveCallSession = {
          channelId: `call:${callId}`,
          callId,
          title: peerName,
          peerUid: remoteUid,
          peerName,
          peerInitials,
          peerColor,
          peerPhotoURL: options.targetPhotoURL,
          mode: options.mode,
          kind: 'direct',
          isHost: !isAnswering,
          isCaller: !isAnswering,
          phase: isAnswering ? 'connecting' : 'ringing',
          transport: 'firestore',
          startedAt: Date.now(),
        };
        setActiveCall(session);

        const selfParticipant: CallParticipant = {
          id: uid,
          name: profile.displayName,
          initials: profile.avatarInitials,
          avatarColor: profile.avatarColor,
          audioEnabled: audioOn,
          videoEnabled: videoOn,
          handRaised: false,
          isHost: !isAnswering,
        };
        const initialRemoteParticipant: CallParticipant = {
          id: remoteUid,
          name: peerName,
          initials: peerInitials,
          avatarColor: peerColor,
          audioEnabled: true,
          videoEnabled: options.mode === 'video',
          handRaised: false,
          isHost: isAnswering,
        };
        setParticipants(
          isAnswering ? [selfParticipant, initialRemoteParticipant] : [selfParticipant],
        );

        const dispatchDirectCandidate = (cand: RTCIceCandidateInit) => {
          void sendCallCandidate({
            callId,
            senderUid: uid,
            targetUid: remoteUid,
            candidate: cand,
          });
        };

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            outgoingIceBuffer.enqueueOrSend(event.candidate.toJSON(), dispatchDirectCandidate);
          }
        };

        pc.ontrack = (event) => {
          publishRemoteTrack(remoteUid, event);
        };

        attachConnectionMonitors(
          pc,
          remoteUid,
          !isAnswering,
          (offerSdp) => updateDirectCallOfferSdp(callId, offerSdp),
          callId,
        );

        const scheduleRelayFallbackIfNotConnected = () => {
          scheduleRelayFallback(callId);
        };

        let lastAppliedOfferSdp = options.offerSdp || '';
        let lastAppliedAnswerSdp = '';

        try {
          if (isAnswering && options.offerSdp) {
            await pc.setRemoteDescription({ type: 'offer', sdp: options.offerSdp });
            await attachTracksForAnswerer(pc, acquiredStream);
            await flushPendingCandidates(remoteUid, pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            const answerSdp = pc.localDescription?.sdp || answer.sdp || '';
            lastAppliedAnswerSdp = answerSdp;
            await answerDirectCall({
              callId,
              answerSdp,
              calleeAudio: audioOn,
              calleeVideo: videoOn,
            });
            setActiveCall((prev) =>
              prev && prev.phase === 'ringing' ? { ...prev, phase: 'connecting' } : prev,
            );
            scheduleRelayFallbackIfNotConnected();
          } else {
            const offer = await pc.createOffer({
              offerToReceiveAudio: true,
              offerToReceiveVideo: true,
            });
            await pc.setLocalDescription(offer);
            const offerSdp = pc.localDescription?.sdp || offer.sdp || '';
            lastAppliedOfferSdp = offerSdp;
            await createDirectCallOffer({
              callId,
              callerUid: uid,
              calleeUid: remoteUid,
              mode: options.mode,
              callerName: profile.displayName,
              callerInitials: profile.avatarInitials,
              callerColor: profile.avatarColor,
              callerPhotoURL: profile.photoURL,
              calleeName: peerName,
              calleeInitials: peerInitials,
              calleeColor: peerColor,
              calleePhotoURL: options.targetPhotoURL,
              offerSdp,
              callerAudio: audioOn,
              callerVideo: videoOn,
            });
            void sendServerWebPush(remoteUid, {
              type: 'incoming-call',
              callId,
              channelId: options.channelId,
              mode: options.mode,
              callerName: profile.displayName || 'Someone',
              callerPhotoURL: profile.photoURL,
            });
            outgoingIceBuffer.markReadyAndFlush(dispatchDirectCandidate);
            joinRelayChannel(callId);
          }
        } catch (err) {
          outgoingIceBuffer.clear();
          const raw = err instanceof Error ? err.message : 'Unable to start Firestore call.';
          onToastRef.current(
            raw.includes('permission') || raw.includes('PERMISSION_DENIED')
              ? `${peerName} only accepts calls from connected friends (or has blocked/disabled calls).`
              : raw,
            'warning',
          );
          endCall(true);
          return;
        }

        const unsubDoc = subscribeToDirectCallDoc(callId, async (callDoc) => {
          if (!callDoc) {
            endCall(true);
            return;
          }

          if (callDoc.status === 'declined') {
            onToastRef.current(`${peerName} declined the call.`, 'info');
            endCall(true);
            return;
          }

          if (callDoc.status === 'ended') {
            onToastRef.current('Call ended.', 'info');
            endCall(true);
            return;
          }

          const peerMeta = extractPeerInfoFromCallDoc(callDoc, uid);
          const remoteParticipant: CallParticipant = {
            id: peerMeta.peerUid,
            name: peerMeta.peerName,
            initials: peerMeta.peerInitials,
            avatarColor: peerMeta.peerColor,
            audioEnabled: peerMeta.peerAudio,
            videoEnabled: peerMeta.peerVideo,
            handRaised: false,
            isHost: isAnswering,
          };

          if (callDoc.status === 'connected') {
            scheduleRelayFallbackIfNotConnected();
            setParticipants([
              {
                id: uid,
                name: profile.displayName,
                initials: profile.avatarInitials,
                avatarColor: profile.avatarColor,
                audioEnabled: audioEnabledRef.current,
                videoEnabled: videoEnabledRef.current,
                handRaised: false,
                isHost: !isAnswering,
              },
              remoteParticipant,
            ]);
          }

          if (
            !isAnswering &&
            callDoc.answerSdp &&
            callDoc.answerSdp !== lastAppliedAnswerSdp
          ) {
            lastAppliedAnswerSdp = callDoc.answerSdp;
            try {
              setActiveCall((prev) =>
                prev && prev.phase === 'ringing' ? { ...prev, phase: 'connecting' } : prev,
              );
              await pc.setRemoteDescription({ type: 'answer', sdp: callDoc.answerSdp });
              await flushPendingCandidates(remoteUid, pc);
            } catch {
              // Ignore race if description already applied
            }
          }

          if (
            isAnswering &&
            callDoc.status === 'connected' &&
            callDoc.offerSdp &&
            callDoc.offerSdp !== lastAppliedOfferSdp
          ) {
            lastAppliedOfferSdp = callDoc.offerSdp;
            try {
              await pc.setRemoteDescription({ type: 'offer', sdp: callDoc.offerSdp });
              await attachTracksForAnswerer(pc, localStreamRef.current);
              await flushPendingCandidates(remoteUid, pc);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              if (pc.localDescription?.sdp) {
                await updateDirectCallAnswerSdp(callId, pc.localDescription.sdp);
              }
            } catch {
              // Ignore transient ICE restart renegotiation race
            }
          }
        });

        const unsubCands = subscribeToCallCandidates(callId, uid, (rec) => {
          void addIceCandidateSafely(remoteUid, pc, rec.candidate);
        });

        directUnsubsRef.current = [unsubDoc, unsubCands];
        return;
      }

      // --- CROSS-SERVER FIRESTORE GROUP ROOM CALL ---
      if (uid && options.kind === 'group') {
        const roomId = options.channelId.replace(/^room:/, '');
        const selfParticipant: CallParticipant = {
          id: uid,
          name: profile.displayName,
          initials: profile.avatarInitials,
          avatarColor: profile.avatarColor,
          audioEnabled: audioOn,
          videoEnabled: videoOn,
          handRaised: false,
          isHost: Boolean(options.isHost),
        };

        try {
          const roomMeta = await joinFirestoreRoomCall({ roomId, participant: selfParticipant });
          setPaused(roomMeta.paused);
        } catch (err) {
          onToastRef.current(
            err instanceof Error ? err.message : 'Could not join room call right now.',
            'warning',
          );
          stopLocalMedia();
          return;
        }

        const session: ActiveCallSession = {
          channelId: options.channelId,
          title: options.title,
          peerName: options.title,
          peerInitials: options.title.slice(0, 2).toUpperCase(),
          peerColor: '#6C4CF1',
          mode: options.mode,
          kind: 'group',
          isHost: Boolean(options.isHost),
          isCaller: false,
          phase: 'connected',
          transport: 'firestore',
          startedAt: Date.now(),
        };
        setActiveCall(session);
        setParticipants([selfParticipant]);

        const unsubRoom = subscribeToFirestoreRoomCall(roomId, (roomState) => {
          if (!roomState) return;
          setPaused(roomState.paused);
        });

        const unsubParts = subscribeToFirestoreRoomParticipants(roomId, (list) => {
          setParticipants(list);
          const selfRow = list.find((p) => p.id === uid);
          if (!selfRow && activeCallRef.current?.channelId === options.channelId) {
            onToastRef.current('You were removed from the room call.', 'warning');
            endCall(true);
            return;
          }
          if (selfRow && !selfRow.audioEnabled && audioEnabledRef.current) {
            localStreamRef.current?.getAudioTracks().forEach((t) => {
              t.enabled = false;
            });
            setAudioEnabled(false);
            setHandRaised(false);
            onToastRef.current('A room host muted your microphone.', 'warning');
          }

          let hasRemoteGroupMember = false;
          list.forEach((p) => {
            if (p.id !== uid) {
              hasRemoteGroupMember = true;
              const shouldInitiate = uid < p.id;
              createFirestoreRoomPeerConnection(roomId, uid, p.id, shouldInitiate);
            }
          });
          if (hasRemoteGroupMember) {
            scheduleRelayFallback(options.channelId);
          }
        });

        const unsubSigs = subscribeToFirestoreRoomSignals(roomId, uid, async (sig) => {
          const pc = createFirestoreRoomPeerConnection(roomId, uid, sig.senderUid, false);
          if (!pc) return;
          try {
            if (sig.kind === 'offer' && sig.sdp) {
              await pc.setRemoteDescription({ type: 'offer', sdp: sig.sdp });
              await attachTracksForAnswerer(pc, localStreamRef.current);
              await flushPendingCandidates(sig.senderUid, pc);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              if (pc.localDescription?.sdp) {
                await sendFirestoreRoomSignal({
                  roomId,
                  senderUid: uid,
                  targetUid: sig.senderUid,
                  kind: 'answer',
                  sdp: pc.localDescription.sdp,
                });
              }
            } else if (sig.kind === 'answer' && sig.sdp) {
              await pc.setRemoteDescription({ type: 'answer', sdp: sig.sdp });
              await flushPendingCandidates(sig.senderUid, pc);
            } else if (sig.kind === 'candidate' && sig.candidate) {
              await addIceCandidateSafely(sig.senderUid, pc, {
                candidate: sig.candidate,
                sdpMid: sig.sdpMid ?? '0',
                sdpMLineIndex: sig.sdpMLineIndex ?? 0,
              });
            }
          } catch {
            // Ignore race
          }
        });

        roomUnsubsRef.current = [unsubRoom, unsubParts, unsubSigs];
        return;
      }

      // --- LOCAL / GUEST WEBSOCKET FALLBACK ---
      const session: ActiveCallSession = {
        channelId: options.channelId,
        title: options.title,
        peerUid: options.targetUid,
        peerName,
        peerInitials,
        peerColor,
        peerPhotoURL: options.targetPhotoURL,
        mode: options.mode,
        kind: options.kind,
        isHost: Boolean(options.isHost),
        isCaller: options.kind === 'direct' && Boolean(options.ringPeer),
        phase: options.kind === 'direct' && options.ringPeer ? 'ringing' : 'connecting',
        transport: 'ws',
        startedAt: Date.now(),
      };
      setActiveCall(session);

      const selfParticipant: CallParticipant = {
        id: selfIdRef.current || 'self-local',
        name: profile.displayName,
        initials: profile.avatarInitials,
        avatarColor: profile.avatarColor,
        audioEnabled: audioOn,
        videoEnabled: videoOn,
        handRaised: false,
        isHost: Boolean(options.isHost),
      };
      setParticipants([selfParticipant]);

      sendWs({
        type: 'call:join',
        channelId: options.channelId,
        participant: selfParticipant,
      });

      if (options.ringPeer) {
        sendWs({
          type: 'call:ring',
          channelId: options.channelId,
          mode: options.mode,
          callerName: profile.displayName,
          callerInitials: profile.avatarInitials,
          callerColor: profile.avatarColor,
        });
      }
    },
    [
      acquireUserMedia,
      addIceCandidateSafely,
      cleanupFirestoreDirectListeners,
      cleanupFirestoreRoomListeners,
      closeAllPeerConnections,
      createFirestoreRoomPeerConnection,
      endCall,
      ensureRelayAudioContext,
      flushPendingCandidates,
      joinRelayChannel,
      profile.avatarColor,
      profile.avatarInitials,
      profile.displayName,
      profile.photoURL,
      scheduleRelayFallback,
      sendWs,
      stopAudioRelay,
      stopLocalMedia,
    ],
  );

  const toggleAudio = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current) return;
    const nextAudio = !audioEnabledRef.current;

    if (nextAudio) {
      ensureRelayAudioContext();
      const existingAudio = localStreamRef.current?.getAudioTracks() ?? [];
      if (existingAudio.length === 0 && navigator.mediaDevices?.getUserMedia) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          const micTrack = micStream.getAudioTracks()[0];
          if (micTrack) {
            if (!localStreamRef.current) {
              localStreamRef.current = micStream;
              setLocalStream(micStream);
            } else {
              localStreamRef.current.addTrack(micTrack);
              setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
            }
            const activeLocal = localStreamRef.current;
            for (const pc of peersRef.current.values()) {
              await replaceOrAttachLocalTrack(pc, micTrack, activeLocal);
            }
            if (relayActiveRef.current && relayChannelIdRef.current) {
              startAudioRelayCapture(relayChannelIdRef.current);
            }
            setMediaNotice(null);
          }
        } catch (err) {
          const errorName = err instanceof Error ? err.name : 'UnknownError';
          const message = mapMediaErrorMessage(errorName, 'voice');
          setMediaNotice(message);
          onToastRef.current(message, 'warning');
          return;
        }
      } else {
        existingAudio.forEach((t) => {
          t.enabled = true;
        });
        if (relayActiveRef.current && relayChannelIdRef.current) {
          startAudioRelayCapture(relayChannelIdRef.current);
        }
      }
    } else {
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    }

    setAudioEnabled(nextAudio);
    const uid = authUidRef.current;
    const participantId = uid || selfIdRef.current;
    if (participantId) {
      setParticipants((prev) =>
        updateParticipantMedia(prev, participantId, { audioEnabled: nextAudio }),
      );
    }

    if (current.transport === 'firestore' && uid) {
      if (current.kind === 'direct' && current.callId) {
        void updateDirectCallMedia({
          callId: current.callId,
          role: current.isCaller ? 'caller' : 'callee',
          audioEnabled: nextAudio,
          videoEnabled: videoEnabledRef.current,
        });
      } else if (current.kind === 'group') {
        void updateFirestoreRoomCallMedia({
          roomId: current.channelId.replace(/^room:/, ''),
          uid,
          audioEnabled: nextAudio,
          videoEnabled: videoEnabledRef.current,
          handRaised: handRaisedRef.current,
        });
      }
    } else {
      sendWs({
        type: 'call:media',
        channelId: current.channelId,
        audioEnabled: nextAudio,
        videoEnabled: videoEnabledRef.current,
        handRaised: handRaisedRef.current,
      });
    }
  }, [ensureRelayAudioContext, sendWs, startAudioRelayCapture]);

  const toggleVideo = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current) return;
    const nextVideo = !videoEnabledRef.current;

    if (nextVideo) {
      const existingVideo = localStreamRef.current?.getVideoTracks() ?? [];
      if (existingVideo.length === 0 && navigator.mediaDevices?.getUserMedia) {
        try {
          const camStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: cameraFacingRef.current },
          });
          const camTrack = camStream.getVideoTracks()[0];
          if (camTrack) {
            if (!localStreamRef.current) {
              localStreamRef.current = camStream;
              setLocalStream(camStream);
            } else {
              localStreamRef.current.addTrack(camTrack);
              setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
            }
            const activeLocal = localStreamRef.current;
            for (const [remoteId, pc] of peersRef.current.entries()) {
              await replaceOrAttachLocalTrack(pc, camTrack, activeLocal);
              if (pc.signalingState === 'stable') {
                try {
                  const offer = await pc.createOffer();
                  await pc.setLocalDescription(offer);
                  const sdp = pc.localDescription?.sdp;
                  if (sdp) {
                    if (current.transport === 'firestore' && current.kind === 'direct' && current.callId && current.isCaller) {
                      void updateDirectCallOfferSdp(current.callId, sdp);
                    } else if (current.transport === 'ws') {
                      sendWs({
                        type: 'call:signal',
                        channelId: current.channelId,
                        targetId: remoteId,
                        signal: { sdp: pc.localDescription },
                      });
                    }
                  }
                } catch {
                  // Ignore renegotiation race
                }
              }
            }
            setMediaNotice(null);
          }
        } catch (err) {
          const errorName = err instanceof Error ? err.name : 'UnknownError';
          const message = mapMediaErrorMessage(errorName, 'video');
          setMediaNotice(message);
          onToastRef.current(message, 'warning');
          return;
        }
      } else {
        existingVideo.forEach((t) => {
          t.enabled = true;
        });
      }
      if (relayActiveRef.current && relayChannelIdRef.current) {
        startVideoRelayCapture(relayChannelIdRef.current);
      }
    } else {
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = false;
      });
      if (relayActiveRef.current && relayChannelIdRef.current) {
        sendRelayPayload({
          type: 'call:video-frame',
          channelId: relayChannelIdRef.current,
          fromId: selfIdRef.current || 'peer',
          frame: '',
        });
      }
    }

    setVideoEnabled(nextVideo);
    const uid = authUidRef.current;
    const participantId = uid || selfIdRef.current;
    if (participantId) {
      setParticipants((prev) =>
        updateParticipantMedia(prev, participantId, { videoEnabled: nextVideo }),
      );
    }

    if (current.transport === 'firestore' && uid) {
      if (current.kind === 'direct' && current.callId) {
        void updateDirectCallMedia({
          callId: current.callId,
          role: current.isCaller ? 'caller' : 'callee',
          audioEnabled: audioEnabledRef.current,
          videoEnabled: nextVideo,
        });
      } else if (current.kind === 'group') {
        void updateFirestoreRoomCallMedia({
          roomId: current.channelId.replace(/^room:/, ''),
          uid,
          audioEnabled: audioEnabledRef.current,
          videoEnabled: nextVideo,
          handRaised: handRaisedRef.current,
        });
      }
    } else {
      sendWs({
        type: 'call:media',
        channelId: current.channelId,
        audioEnabled: audioEnabledRef.current,
        videoEnabled: nextVideo,
        handRaised: handRaisedRef.current,
      });
    }
  }, [sendRelayPayload, sendWs, startVideoRelayCapture]);

  const switchCamera = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current || switchingCamera) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      onToastRef.current('Camera switching is not supported in this browser.', 'warning');
      return;
    }

    const previousFacing = cameraFacingRef.current;
    const targetFacing = getNextCameraFacing(previousFacing);
    const oldVideoTracks = localStreamRef.current?.getVideoTracks() ?? [];
    const currentDeviceId = oldVideoTracks[0]?.getSettings?.().deviceId;

    setSwitchingCamera(true);
    try {
      let alternateDeviceId: string | undefined;
      if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          alternateDeviceId = pickAlternateVideoDeviceId(
            devices,
            currentDeviceId,
            targetFacing,
          );
        } catch {
          // Proceed with facingMode constraints
        }
      }

      // Release current camera before opening opposite lens (required on many Android browsers)
      oldVideoTracks.forEach((track) => {
        track.stop();
        localStreamRef.current?.removeTrack(track);
      });

      let newCamStream: MediaStream | null = null;
      const attempts: MediaTrackConstraints[] = [
        { facingMode: { exact: targetFacing } },
        ...(alternateDeviceId ? [{ deviceId: { exact: alternateDeviceId } }] : []),
        { facingMode: targetFacing },
      ];

      let lastError: unknown = null;
      for (const videoConstraint of attempts) {
        try {
          newCamStream = await navigator.mediaDevices.getUserMedia({ video: videoConstraint });
          if (newCamStream.getVideoTracks().length > 0) break;
        } catch (err) {
          lastError = err;
        }
      }

      const newTrack = newCamStream?.getVideoTracks()[0];
      if (!newTrack) {
        // Restore previous camera cleanly if device has only 1 camera
        try {
          const fallbackStream = await navigator.mediaDevices.getUserMedia({
            video: currentDeviceId ? { deviceId: { exact: currentDeviceId } } : { facingMode: previousFacing },
          });
          const fallbackTrack = fallbackStream.getVideoTracks()[0];
          if (fallbackTrack) {
            if (!localStreamRef.current) {
              localStreamRef.current = fallbackStream;
            } else {
              localStreamRef.current.addTrack(fallbackTrack);
            }
            for (const pc of peersRef.current.values()) {
              await replaceOrAttachLocalTrack(pc, fallbackTrack, localStreamRef.current);
            }
            setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
          }
        } catch {
          // Ignore fallback re-open failure
        }
        const errName = lastError instanceof Error ? lastError.name : '';
        const msg =
          errName === 'OverconstrainedError' || errName === 'NotFoundError'
            ? 'No alternate back/front camera was found on this device.'
            : 'Could not switch camera on this device.';
        onToastRef.current(msg, 'warning');
        return;
      }

      newTrack.enabled = videoEnabledRef.current;
      if (!localStreamRef.current) {
        localStreamRef.current = new MediaStream([newTrack]);
      } else {
        localStreamRef.current.addTrack(newTrack);
      }

      const activeLocal = localStreamRef.current;
      for (const pc of peersRef.current.values()) {
        await replaceOrAttachLocalTrack(pc, newTrack, activeLocal);
      }

      cameraFacingRef.current = targetFacing;
      setCameraFacing(targetFacing);
      setLocalStream(new MediaStream(activeLocal.getTracks()));

      if (relayActiveRef.current && relayChannelIdRef.current && videoEnabledRef.current) {
        startVideoRelayCapture(relayChannelIdRef.current);
      }
    } finally {
      setSwitchingCamera(false);
    }
  }, [startVideoRelayCapture, switchingCamera]);

  const unlockRingtoneAudio = useCallback(() => {
    unlockCallAudioContext();
    setRingtoneBlocked(false);
    setRingtoneRetryCount((c) => c + 1);
  }, []);

  const toggleHandRaised = useCallback(() => {
    const current = activeCallRef.current;
    if (!current) return;
    const nextHand = !handRaisedRef.current;
    setHandRaised(nextHand);
    const uid = authUidRef.current;
    const participantId = uid || selfIdRef.current;
    if (participantId) {
      setParticipants((prev) =>
        updateParticipantMedia(prev, participantId, { handRaised: nextHand }),
      );
    }
    if (current.transport === 'firestore' && uid && current.kind === 'group') {
      void updateFirestoreRoomCallMedia({
        roomId: current.channelId.replace(/^room:/, ''),
        uid,
        audioEnabled: audioEnabledRef.current,
        videoEnabled: videoEnabledRef.current,
        handRaised: nextHand,
      });
    } else {
      sendWs({
        type: 'call:media',
        channelId: current.channelId,
        audioEnabled: audioEnabledRef.current,
        videoEnabled: videoEnabledRef.current,
        handRaised: nextHand,
      });
    }
  }, [sendWs]);

  const toggleSpeaker = useCallback(() => {
    ensureRelayAudioContext();
    unlockCallAudioContext();
    setSpeakerOn((prev) => !prev);
  }, [ensureRelayAudioContext]);

  const moderateParticipant = useCallback(
    (action: 'mute-participant' | 'remove-participant' | 'toggle-pause', targetId?: string) => {
      const current = activeCallRef.current;
      if (!current) return;
      if (current.transport === 'firestore' && current.kind === 'group') {
        const roomId = current.channelId.replace(/^room:/, '');
        if (action === 'toggle-pause') {
          void toggleFirestoreRoomPause(roomId, !paused).catch(() => {});
        } else if (action === 'mute-participant' && targetId) {
          void muteFirestoreRoomParticipant(roomId, targetId).catch(() => {});
        } else if (action === 'remove-participant' && targetId) {
          void leaveFirestoreRoomCall(roomId, targetId).catch(() => {});
        }
        return;
      }
      sendWs({
        type: 'call:moderate',
        channelId: current.channelId,
        action,
        targetId,
      });
    },
    [paused, sendWs],
  );

  const declineIncomingCall = useCallback(() => {
    if (!incomingCall) return;
    const uid = authUidRef.current;
    if (incomingCall.transport === 'firestore' && incomingCall.callId && uid) {
      dismissedIncomingCallIdsRef.current.add(incomingCall.callId);
      if (incomingCall.callerUid && !loggedCallIdsRef.current.has(incomingCall.callId)) {
        loggedCallIdsRef.current.add(incomingCall.callId);
        void logDirectCallEventInFirestore({
          callId: incomingCall.callId,
          selfUid: uid,
          selfProfile: profileRef.current,
          peer: {
            uid: incomingCall.callerUid,
            name: incomingCall.callerName,
            initials: incomingCall.callerInitials,
            avatarColor: incomingCall.callerColor,
            photoURL: incomingCall.callerPhotoURL,
          },
          mode: incomingCall.mode,
          status: 'declined',
          durationSec: 0,
          endedAtMs: Date.now(),
        });
      }
      void declineDirectCall(incomingCall.callId, uid);
    } else {
      sendWs({
        type: 'call:decline',
        channelId: incomingCall.channelId,
        byName: profile.displayName,
      });
    }
    setIncomingCall(null);
  }, [incomingCall, profile.displayName, sendWs]);

  const retryCallConnection = useCallback(async () => {
    if (!activeCallRef.current) return;
    relayReconnectAttemptRef.current = 0;
    relayExhaustedRef.current = false;
    iceAttemptsExhaustedRef.current = false;
    iceCandidateErrorsRef.current = [];
    iceRestartCountsRef.current.clear();
    setCanRetryConnection(false);
    setMediaNotice('Checking TURN & media relay connection…');

    const refreshed = await fetchRuntimeRtcConfiguration(true);
    runtimeRtcConfigRef.current = refreshed.config;
    runtimeHasTurnRef.current = refreshed.hasTurn;
    runtimeTurnReportRef.current = refreshed.turnReport;
    wsSupportedRef.current = refreshed.wsSupported;

    for (const [remoteId, pc] of peersRef.current.entries()) {
      if (pc.connectionState !== 'closed') {
        if (typeof pc.setConfiguration === 'function') {
          try {
            pc.setConfiguration(refreshed.config);
          } catch {
            // Ignore setConfiguration constraint if not supported mid-call
          }
        }
        const restartFn = iceRestartHandlersRef.current.get(remoteId);
        if (restartFn) {
          void restartFn();
        }
      }
    }

    if (refreshed.wsSupported) {
      if (connectWsRef.current) {
        connectWsRef.current();
      }

      const relayId = resolveRelayChannelId({
        callId: activeCallRef.current.callId,
        channelId: activeCallRef.current.channelId,
        kind: activeCallRef.current.kind,
      });
      if (relayId && !webrtcConnectedRef.current) {
        activateAudioRelayFallback(relayId);
      }
    } else if (
      !refreshed.hasTurn ||
      refreshed.turnReport?.status === 'invalid_credentials' ||
      refreshed.turnReport?.status === 'expired' ||
      refreshed.turnReport?.status === 'unreachable'
    ) {
      setCanRetryConnection(true);
      setMediaNotice(
        formatTurnAndRelayErrorMessage({
          turnReport: refreshed.turnReport,
          wsSupported: false,
        }),
      );
    } else {
      setMediaNotice('Refreshing TURN relay and reconnecting media…');
    }
  }, [activateAudioRelayFallback]);

  return {
    wsConnected,
    selfId: effectiveSelfId,
    activeCall,
    participants,
    paused,
    audioEnabled,
    videoEnabled,
    handRaised,
    speakerOn,
    cameraFacing,
    switchingCamera,
    ringtoneBlocked,
    mediaNotice,
    canRetryConnection,
    elapsedSeconds,
    localStream,
    remoteStreams,
    remoteRelayVideoFrames,
    relayAudioBlocked,
    incomingCall,
    startCall,
    endCall,
    retryCallConnection,
    toggleAudio,
    toggleVideo,
    switchCamera,
    toggleHandRaised,
    toggleSpeaker,
    unlockAudioOutput,
    unlockRingtoneAudio,
    moderateParticipant,
    declineIncomingCall,
    clearIncomingCall: () => {
      if (incomingCall?.callId) {
        dismissedIncomingCallIdsRef.current.add(incomingCall.callId);
      }
      setIncomingCall(null);
    },
  };
}

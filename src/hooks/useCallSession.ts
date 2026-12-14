import { useCallback, useEffect, useRef, useState } from 'react';
import type { UserProfile } from '../types';
import {
  mapMediaErrorMessage,
  removeCallParticipant,
  updateParticipantMedia,
  upsertCallParticipant,
  type CallParticipant,
} from '../utils/callLogic';

export type CallMode = 'voice' | 'video';

export interface ActiveCallSession {
  channelId: string;
  title: string;
  mode: CallMode;
  kind: 'direct' | 'group';
  isHost: boolean;
  startedAt: number;
}

export interface IncomingCallAlert {
  channelId: string;
  mode: CallMode;
  callerName: string;
  callerInitials: string;
  callerColor: string;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export function useCallSession(
  profile: UserProfile,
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
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [incomingCall, setIncomingCall] = useState<IncomingCallAlert | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const activeCallRef = useRef<ActiveCallSession | null>(null);
  const selfIdRef = useRef<string | null>(null);
  const audioEnabledRef = useRef(false);
  const videoEnabledRef = useRef(false);
  const handRaisedRef = useRef(false);
  const onToastRef = useRef(onToast);

  activeCallRef.current = activeCall;
  selfIdRef.current = selfId;
  audioEnabledRef.current = audioEnabled;
  videoEnabledRef.current = videoEnabled;
  handRaisedRef.current = handRaised;
  onToastRef.current = onToast;

  const stopLocalMedia = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
  }, []);

  const closeAllPeerConnections = useCallback(() => {
    peersRef.current.forEach((pc) => {
      try {
        pc.close();
      } catch {
        // Ignore close errors.
      }
    });
    peersRef.current.clear();
    setRemoteStreams({});
  }, []);

  const sendWs = useCallback((payload: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const createPeerConnection = useCallback(
    (remoteId: string, channelId: string, initiator: boolean) => {
      const existing = peersRef.current.get(remoteId);
      if (existing) return existing;

      if (typeof RTCPeerConnection === 'undefined') {
        return null;
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peersRef.current.set(remoteId, pc);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          if (localStreamRef.current) {
            pc.addTrack(track, localStreamRef.current);
          }
        });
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
        const [stream] = event.streams;
        if (stream) {
          setRemoteStreams((prev) => ({ ...prev, [remoteId]: stream }));
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          peersRef.current.delete(remoteId);
          setRemoteStreams((prev) => {
            const next = { ...prev };
            delete next[remoteId];
            return next;
          });
        }
      };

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
    [sendWs],
  );

  const endCall = useCallback(
    (silent = false) => {
      const current = activeCallRef.current;
      if (current) {
        sendWs({ type: 'call:leave', channelId: current.channelId });
      }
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
    [closeAllPeerConnections, sendWs, stopLocalMedia],
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        setWsConnected(true);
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

        if (type === 'call:state') {
          const channelId = String(msg.channelId || '');
          const list = Array.isArray(msg.participants)
            ? (msg.participants as CallParticipant[])
            : [];
          const myId = typeof msg.selfId === 'string' ? msg.selfId : selfIdRef.current;
          setParticipants(list);
          setPaused(Boolean(msg.paused));

          list.forEach((p) => {
            if (myId && p.id !== myId) {
              createPeerConnection(p.id, channelId, true);
            }
          });
          return;
        }

        if (type === 'call:joined') {
          const channelId = String(msg.channelId || '');
          const participant = msg.participant as CallParticipant | undefined;
          if (!participant || activeCallRef.current?.channelId !== channelId) return;
          setParticipants((prev) => upsertCallParticipant(prev, participant));
          return;
        }

        if (type === 'call:left') {
          const channelId = String(msg.channelId || '');
          const participantId = String(msg.participantId || '');
          if (activeCallRef.current?.channelId !== channelId) return;
          setParticipants((prev) => removeCallParticipant(prev, participantId));
          const pc = peersRef.current.get(participantId);
          if (pc) {
            pc.close();
            peersRef.current.delete(participantId);
          }
          setRemoteStreams((prev) => {
            const next = { ...prev };
            delete next[participantId];
            return next;
          });
          return;
        }

        if (type === 'call:media') {
          const channelId = String(msg.channelId || '');
          const participantId = String(msg.participantId || '');
          if (activeCallRef.current?.channelId !== channelId) return;
          setParticipants((prev) =>
            updateParticipantMedia(prev, participantId, {
              audioEnabled: Boolean(msg.audioEnabled),
              videoEnabled: Boolean(msg.videoEnabled),
              handRaised: Boolean(msg.handRaised),
            }),
          );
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
          } else if (
            msg.action === 'mute-participant' &&
            msg.targetId === selfIdRef.current
          ) {
            if (localStreamRef.current) {
              localStreamRef.current.getAudioTracks().forEach((t) => {
                t.enabled = false;
              });
            }
            setAudioEnabled(false);
            setHandRaised(false);
            onToastRef.current('A room host muted your microphone.', 'warning');
          } else if (
            msg.action === 'remove-participant' &&
            msg.targetId === selfIdRef.current
          ) {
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
          if (!signal || activeCallRef.current?.channelId !== channelId) return;

          const pc = createPeerConnection(fromId, channelId, false);
          if (!pc) return;

          try {
            if (signal.sdp) {
              await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
              if (signal.sdp.type === 'offer') {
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
              }
            } else if (signal.candidate) {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
            }
          } catch {
            // Ignore transient ICE/SDP races.
          }
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setWsConnected(false);
        reconnectTimerRef.current = window.setTimeout(connect, 2000);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
      stopLocalMedia();
      closeAllPeerConnections();
    };
  }, [closeAllPeerConnections, createPeerConnection, endCall, sendWs, stopLocalMedia]);

  useEffect(() => {
    if (!activeCall) return;
    const interval = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - activeCall.startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeCall]);

  const startCall = useCallback(
    async (options: {
      channelId: string;
      title: string;
      mode: CallMode;
      kind: 'direct' | 'group';
      isHost?: boolean;
      startMuted?: boolean;
      ringPeer?: boolean;
    }) => {
      stopLocalMedia();
      closeAllPeerConnections();

      let acquiredStream: MediaStream | null = null;
      let notice: string | null = null;
      let audioOn = !options.startMuted;
      let videoOn = options.mode === 'video';

      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        try {
          acquiredStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: options.mode === 'video',
          });
          acquiredStream.getAudioTracks().forEach((track) => {
            track.enabled = audioOn;
          });
          acquiredStream.getVideoTracks().forEach((track) => {
            track.enabled = videoOn;
          });
        } catch (err) {
          const errorName = err instanceof Error ? err.name : 'UnknownError';
          notice = mapMediaErrorMessage(errorName, options.mode);
          audioOn = false;
          videoOn = false;
        }
      } else {
        notice = 'Audio/video hardware is unavailable in this browser. Joined in listen-only mode.';
        audioOn = false;
        videoOn = false;
      }

      localStreamRef.current = acquiredStream;
      setLocalStream(acquiredStream);
      setMediaNotice(notice);
      setAudioEnabled(audioOn);
      setVideoEnabled(videoOn);
      setHandRaised(false);
      setSpeakerOn(true);
      setElapsedSeconds(0);
      setIncomingCall(null);

      const session: ActiveCallSession = {
        channelId: options.channelId,
        title: options.title,
        mode: options.mode,
        kind: options.kind,
        isHost: Boolean(options.isHost),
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
      closeAllPeerConnections,
      profile.avatarColor,
      profile.avatarInitials,
      profile.displayName,
      sendWs,
      stopLocalMedia,
    ],
  );

  const toggleAudio = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current) return;
    const nextAudio = !audioEnabledRef.current;

    if (nextAudio) {
      const existingAudio = localStreamRef.current?.getAudioTracks() ?? [];
      if (existingAudio.length === 0 && navigator.mediaDevices?.getUserMedia) {
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const micTrack = micStream.getAudioTracks()[0];
          if (micTrack) {
            if (!localStreamRef.current) {
              localStreamRef.current = micStream;
              setLocalStream(micStream);
            } else {
              localStreamRef.current.addTrack(micTrack);
            }
            peersRef.current.forEach((pc) => {
              if (localStreamRef.current) {
                pc.addTrack(micTrack, localStreamRef.current);
              }
            });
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
      }
    } else {
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    }

    setAudioEnabled(nextAudio);
    if (selfIdRef.current) {
      setParticipants((prev) =>
        updateParticipantMedia(prev, selfIdRef.current!, { audioEnabled: nextAudio }),
      );
    }
    sendWs({
      type: 'call:media',
      channelId: current.channelId,
      audioEnabled: nextAudio,
      videoEnabled: videoEnabledRef.current,
      handRaised: handRaisedRef.current,
    });
  }, [sendWs]);

  const toggleVideo = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current) return;
    const nextVideo = !videoEnabledRef.current;

    if (nextVideo) {
      const existingVideo = localStreamRef.current?.getVideoTracks() ?? [];
      if (existingVideo.length === 0 && navigator.mediaDevices?.getUserMedia) {
        try {
          const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
          const camTrack = camStream.getVideoTracks()[0];
          if (camTrack) {
            if (!localStreamRef.current) {
              localStreamRef.current = camStream;
              setLocalStream(camStream);
            } else {
              localStreamRef.current.addTrack(camTrack);
              setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
            }
            peersRef.current.forEach((pc) => {
              if (localStreamRef.current) {
                pc.addTrack(camTrack, localStreamRef.current);
              }
            });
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
    } else {
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = false;
      });
    }

    setVideoEnabled(nextVideo);
    if (selfIdRef.current) {
      setParticipants((prev) =>
        updateParticipantMedia(prev, selfIdRef.current!, { videoEnabled: nextVideo }),
      );
    }
    sendWs({
      type: 'call:media',
      channelId: current.channelId,
      audioEnabled: audioEnabledRef.current,
      videoEnabled: nextVideo,
      handRaised: handRaisedRef.current,
    });
  }, [sendWs]);

  const toggleHandRaised = useCallback(() => {
    const current = activeCallRef.current;
    if (!current) return;
    const nextHand = !handRaisedRef.current;
    setHandRaised(nextHand);
    if (selfIdRef.current) {
      setParticipants((prev) =>
        updateParticipantMedia(prev, selfIdRef.current!, { handRaised: nextHand }),
      );
    }
    sendWs({
      type: 'call:media',
      channelId: current.channelId,
      audioEnabled: audioEnabledRef.current,
      videoEnabled: videoEnabledRef.current,
      handRaised: nextHand,
    });
  }, [sendWs]);

  const toggleSpeaker = useCallback(() => {
    setSpeakerOn((prev) => !prev);
  }, []);

  const moderateParticipant = useCallback(
    (action: 'mute-participant' | 'remove-participant' | 'toggle-pause', targetId?: string) => {
      const current = activeCallRef.current;
      if (!current) return;
      sendWs({
        type: 'call:moderate',
        channelId: current.channelId,
        action,
        targetId,
      });
    },
    [sendWs],
  );

  const declineIncomingCall = useCallback(() => {
    if (!incomingCall) return;
    sendWs({
      type: 'call:decline',
      channelId: incomingCall.channelId,
      byName: profile.displayName,
    });
    setIncomingCall(null);
  }, [incomingCall, profile.displayName, sendWs]);

  return {
    wsConnected,
    selfId,
    activeCall,
    participants,
    paused,
    audioEnabled,
    videoEnabled,
    handRaised,
    speakerOn,
    mediaNotice,
    elapsedSeconds,
    localStream,
    remoteStreams,
    incomingCall,
    startCall,
    endCall,
    toggleAudio,
    toggleVideo,
    toggleHandRaised,
    toggleSpeaker,
    moderateParticipant,
    declineIncomingCall,
    clearIncomingCall: () => setIncomingCall(null),
  };
}

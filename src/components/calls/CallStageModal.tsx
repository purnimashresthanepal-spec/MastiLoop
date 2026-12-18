import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Copy,
  Lock,
  Mic,
  MicOff,
  PhoneOff,
  ShieldAlert,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ActiveCallSession } from '../../hooks/useCallSession';
import type { CallParticipant, CameraFacingMode } from '../../utils/callLogic';
import {
  evaluateEarLockFromSensors,
  formatCallDuration,
  hasLiveTrackOfKind,
  resolveRemoteStreamForCall,
  shouldMirrorLocalVideo,
} from '../../utils/callLogic';
import { Avatar } from '../Avatar';

interface CallStageModalProps {
  session: ActiveCallSession;
  peerName: string;
  peerInitials: string;
  peerColor: string;
  peerPhotoURL?: string;
  participants: CallParticipant[];
  selfId: string | null;
  audioEnabled: boolean;
  videoEnabled: boolean;
  speakerOn: boolean;
  cameraFacing?: CameraFacingMode;
  switchingCamera?: boolean;
  ringtoneBlocked?: boolean;
  elapsedSeconds: number;
  mediaNotice: string | null;
  canRetryConnection?: boolean;
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  remoteRelayVideoFrames?: Record<string, string>;
  relayAudioBlocked?: boolean;
  onUnlockAudio?: () => void;
  onUnlockRingtone?: () => void;
  onRetryConnection?: () => void;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onSwitchCamera?: () => void;
  onToggleSpeaker: () => void;
  onEndCall: () => void;
  onReportAndEnd: () => void;
  onCopyInvite: (link: string) => void;
}

const RemoteStreamView: React.FC<{
  stream: MediaStream;
  speakerOn: boolean;
  showVideo: boolean;
  unlockSignal: number;
  onAudioAutoplayBlocked: (blocked: boolean) => void;
  onVideoFrameReady: (ready: boolean) => void;
}> = ({
  stream,
  speakerOn,
  showVideo,
  unlockSignal,
  onAudioAutoplayBlocked,
  onVideoFrameReady,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoTrackKeyRef = useRef<string>('');
  const audioTrackKeyRef = useRef<string>('');

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    const videoTracks = stream.getVideoTracks().filter((t) => t.readyState !== 'ended');
    const nextKey = showVideo ? videoTracks.map((t) => t.id).sort().join(',') : '';
    if (videoTracks.length > 0 && showVideo) {
      if (videoTrackKeyRef.current !== nextKey || !videoEl.srcObject) {
        videoTrackKeyRef.current = nextKey;
        videoEl.srcObject = new MediaStream(videoTracks);
      }
      videoEl.muted = true;
      void videoEl.play().catch(() => {});
      if (videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
        onVideoFrameReady(true);
      } else {
        onVideoFrameReady(false);
      }
    } else {
      if (videoTrackKeyRef.current !== '' || videoEl.srcObject) {
        videoTrackKeyRef.current = '';
        videoEl.srcObject = null;
      }
      onVideoFrameReady(false);
    }
  }, [stream, showVideo, onVideoFrameReady]);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    const audioTracks = stream.getAudioTracks().filter((t) => t.readyState !== 'ended');
    if (audioTracks.length === 0) {
      if (audioTrackKeyRef.current !== '' || audioEl.srcObject) {
        audioTrackKeyRef.current = '';
        audioEl.srcObject = null;
      }
      onAudioAutoplayBlocked(false);
      return;
    }

    const nextAudioKey = audioTracks.map((t) => t.id).sort().join(',');
    if (audioTrackKeyRef.current !== nextAudioKey || !audioEl.srcObject) {
      audioTrackKeyRef.current = nextAudioKey;
      audioEl.srcObject = new MediaStream(audioTracks);
    }
    audioEl.muted = !speakerOn;
    audioEl.volume = 1;

    if (!speakerOn) {
      onAudioAutoplayBlocked(false);
      return;
    }

    let cancelled = false;
    const tryPlay = () => {
      void audioEl
        .play()
        .then(() => {
          if (!cancelled) onAudioAutoplayBlocked(false);
        })
        .catch(() => {
          if (!cancelled) onAudioAutoplayBlocked(true);
        });
    };

    tryPlay();
    audioTracks.forEach((t) => t.addEventListener('unmute', tryPlay));

    return () => {
      cancelled = true;
      audioTracks.forEach((t) => t.removeEventListener('unmute', tryPlay));
    };
  }, [stream, speakerOn, unlockSignal, onAudioAutoplayBlocked]);

  return (
    <>
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        onLoadedMetadata={(e) => {
          if (e.currentTarget.videoWidth > 0) onVideoFrameReady(true);
        }}
        onLoadedData={(e) => {
          if (e.currentTarget.videoWidth > 0) onVideoFrameReady(true);
        }}
        onPlaying={(e) => {
          if (e.currentTarget.videoWidth > 0) onVideoFrameReady(true);
        }}
        onResize={(e) => {
          if (e.currentTarget.videoWidth > 0) onVideoFrameReady(true);
        }}
        className={showVideo ? 'h-full w-full object-cover' : 'sr-only'}
      />
      <audio ref={audioRef} autoPlay playsInline className="sr-only" />
    </>
  );
};

export const CallStageModal: React.FC<CallStageModalProps> = ({
  session,
  peerName,
  peerInitials,
  peerColor,
  peerPhotoURL,
  participants,
  selfId,
  audioEnabled,
  videoEnabled,
  speakerOn,
  cameraFacing = 'user',
  switchingCamera = false,
  ringtoneBlocked = false,
  elapsedSeconds,
  mediaNotice,
  canRetryConnection = false,
  localStream,
  remoteStreams,
  remoteRelayVideoFrames,
  relayAudioBlocked = false,
  onUnlockAudio,
  onUnlockRingtone,
  onRetryConnection,
  onToggleAudio,
  onToggleVideo,
  onSwitchCamera,
  onToggleSpeaker,
  onEndCall,
  onReportAndEnd,
  onCopyInvite,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const [audioAutoplayBlocked, setAudioAutoplayBlocked] = useState(false);
  const [remoteVideoFrameReady, setRemoteVideoFrameReady] = useState(false);
  const [unlockSignal, setUnlockSignal] = useState(0);

  // Voice-call Ear Proximity / Screen Off Shield
  const isVoiceCall = session.mode === 'voice' && !videoEnabled;
  const [earLocked, setEarLocked] = useState(false);
  const [manualEarHold, setManualEarHold] = useState(false);
  const earLockedRef = useRef(false);
  earLockedRef.current = earLocked;
  const manualEarHoldRef = useRef(false);
  manualEarHoldRef.current = manualEarHold;
  const sensorReadingRef = useRef<{ betaDeg: number | null; gammaDeg: number | null; lux: number | null }>({
    betaDeg: null,
    gammaDeg: null,
    lux: null,
  });
  const sensorTimerRef = useRef<number | null>(null);
  const lastShieldTapRef = useRef<number>(0);

  const handleUnlockAudio = useCallback(() => {
    setUnlockSignal((n) => n + 1);
    onUnlockAudio?.();
  }, [onUnlockAudio]);

  // Clear ear lock if video gets turned on
  useEffect(() => {
    if (!isVoiceCall) {
      setEarLocked(false);
      setManualEarHold(false);
    }
  }, [isVoiceCall]);

  // Auto ear-proximity detection via DeviceOrientation + AmbientLightSensor during voice calls
  useEffect(() => {
    if (!isVoiceCall || typeof window === 'undefined') return;

    const evaluateWithDebounce = () => {
      if (manualEarHoldRef.current) return;
      const shouldLock = evaluateEarLockFromSensors({
        mode: session.mode,
        reading: sensorReadingRef.current,
        currentlyLocked: earLockedRef.current,
      });
      if (shouldLock === earLockedRef.current) {
        if (sensorTimerRef.current !== null) {
          window.clearTimeout(sensorTimerRef.current);
          sensorTimerRef.current = null;
        }
        return;
      }
      if (sensorTimerRef.current !== null) return;
      sensorTimerRef.current = window.setTimeout(() => {
        sensorTimerRef.current = null;
        if (!manualEarHoldRef.current) {
          setEarLocked(
            evaluateEarLockFromSensors({
              mode: session.mode,
              reading: sensorReadingRef.current,
              currentlyLocked: earLockedRef.current,
            }),
          );
        }
      }, shouldLock ? 380 : 280);
    };

    const handleOrientation = (event: DeviceOrientationEvent) => {
      sensorReadingRef.current.betaDeg = event.beta ?? null;
      sensorReadingRef.current.gammaDeg = event.gamma ?? null;
      evaluateWithDebounce();
    };

    window.addEventListener('deviceorientation', handleOrientation);

    let lightSensor: { start: () => void; stop: () => void; illuminance?: number; onreading?: (() => void) | null } | null = null;
    try {
      const AmbientLightSensorCtor = (
        window as unknown as {
          AmbientLightSensor?: new () => {
            start: () => void;
            stop: () => void;
            illuminance?: number;
            onreading: (() => void) | null;
            onerror: (() => void) | null;
          };
        }
      ).AmbientLightSensor;
      if (AmbientLightSensorCtor) {
        const sensor = new AmbientLightSensorCtor();
        sensor.onreading = () => {
          sensorReadingRef.current.lux =
            typeof sensor.illuminance === 'number' ? sensor.illuminance : null;
          evaluateWithDebounce();
        };
        sensor.onerror = () => {};
        sensor.start();
        lightSensor = sensor;
      }
    } catch {
      lightSensor = null;
    }

    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
      if (sensorTimerRef.current !== null) {
        window.clearTimeout(sensorTimerRef.current);
        sensorTimerRef.current = null;
      }
      if (lightSensor) {
        try {
          lightSensor.stop();
        } catch {
          // Ignore sensor cleanup failure
        }
      }
    };
  }, [isVoiceCall, session.mode]);

  const handleEnableEarLock = useCallback(async () => {
    const devOrientation = typeof DeviceOrientationEvent !== 'undefined'
      ? (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> })
      : undefined;
    if (devOrientation && typeof devOrientation.requestPermission === 'function') {
      try {
        await devOrientation.requestPermission();
      } catch {
        // User declined iOS motion permission; manual ear shield still protects screen
      }
    }
    setManualEarHold(true);
    setEarLocked(true);
  }, []);

  const handleShieldTap = useCallback(() => {
    const now = Date.now();
    if (now - lastShieldTapRef.current <= 420) {
      lastShieldTapRef.current = 0;
      setManualEarHold(false);
      setEarLocked(false);
    } else {
      lastShieldTapRef.current = now;
    }
  }, []);

  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (localStream && videoEnabled) {
      el.srcObject = localStream;
      el.muted = true;
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [localStream, videoEnabled]);

  const remoteParticipant = participants.find((p) => p.id !== selfId);
  const remoteStreamEntry = resolveRemoteStreamForCall({
    remoteStreams,
    remoteParticipantId: remoteParticipant?.id,
    peerUid: session.peerUid,
  });

  const hasRemoteVideoTrack = hasLiveTrackOfKind(remoteStreamEntry, 'video');
  const remoteCameraOff = remoteParticipant ? !remoteParticipant.videoEnabled : false;
  const shouldShowRemoteVideo = Boolean(
    remoteStreamEntry && hasRemoteVideoTrack && !remoteCameraOff,
  );
  const rawRelayFrame =
    (remoteParticipant?.id && remoteRelayVideoFrames?.[remoteParticipant.id]) ||
    (session.peerUid && remoteRelayVideoFrames?.[session.peerUid]) ||
    Object.values(remoteRelayVideoFrames ?? {})[0];
  const activeRelayFrame = !remoteCameraOff ? rawRelayFrame : undefined;
  const showNativeVideo = Boolean(shouldShowRemoteVideo && remoteVideoFrameReady);
  const showRelayVideo = Boolean(!showNativeVideo && activeRelayFrame);
  const mirrorSelfVideo = shouldMirrorLocalVideo(cameraFacing);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?autostart=1&call=${encodeURIComponent(session.channelId)}`
      : '';

  const phaseLabel =
    session.phase === 'connected'
      ? 'Connected'
      : session.phase === 'connecting'
        ? 'Connecting media…'
        : 'Ringing…';

  const statusTone =
    session.phase === 'connected' ? 'text-[#34D399]' : 'text-[#FFC857]';

  return (
    <div
      className="fixed inset-0 z-50 flex h-dvh w-screen flex-col overflow-hidden bg-gradient-to-br from-[#1C1630] via-[#241B42] to-[#13292D] text-white"
      role="dialog"
      aria-modal="true"
      aria-labelledby="active-call-title"
      onPointerDown={() => {
        if ((audioAutoplayBlocked || relayAudioBlocked) && speakerOn) {
          handleUnlockAudio();
        }
        if (session.phase === 'ringing' && ringtoneBlocked) {
          onUnlockRingtone?.();
        }
      }}
    >
      {/* Top Call Bar */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 pt-[max(1rem,env(safe-area-inset-top))] pb-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-8 sm:py-5 bg-gradient-to-b from-[#120E1F]/80 to-transparent">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar
            initials={peerInitials}
            color={peerColor}
            photoUrl={peerPhotoURL}
            size="sm"
            alt={peerName}
          />
          <div className="min-w-0">
            <p className={`text-xs font-semibold tabular-nums flex items-center gap-1.5 ${statusTone}`}>
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  session.phase === 'connected'
                    ? 'bg-[#34D399]'
                    : 'bg-[#FFC857] animate-pulse'
                }`}
              />
              {phaseLabel} · {session.mode === 'video' ? 'Video call' : 'Voice call'} ·{' '}
              {formatCallDuration(elapsedSeconds)}
            </p>
            <h2 id="active-call-title" className="truncate font-display text-lg sm:text-xl font-semibold text-white">
              {peerName}
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {session.transport === 'ws' && (
            <button
              type="button"
              onClick={() => onCopyInvite(shareUrl)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20 backdrop-blur-xs"
            >
              <Copy className="h-3.5 w-3.5 text-[#22C7B8]" aria-hidden="true" />
              Copy call link
            </button>
          )}
          <button
            type="button"
            onClick={onReportAndEnd}
            aria-label={`Report ${peerName} and end call`}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-[#FF8C90] hover:bg-[#D93D43]/25"
          >
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main Full-Screen Stage */}
      <div className="relative flex-1 flex items-center justify-center overflow-hidden">
        {remoteStreamEntry && (
          <div className="absolute inset-0 z-0">
            <RemoteStreamView
              stream={remoteStreamEntry}
              speakerOn={speakerOn}
              showVideo={shouldShowRemoteVideo}
              unlockSignal={unlockSignal}
              onAudioAutoplayBlocked={setAudioAutoplayBlocked}
              onVideoFrameReady={setRemoteVideoFrameReady}
            />
          </div>
        )}

        {showRelayVideo && activeRelayFrame && (
          <div className="absolute inset-0 z-[1]">
            <img
              src={activeRelayFrame}
              alt={`${peerName} live video`}
              className="h-full w-full object-cover"
            />
          </div>
        )}

        {!showNativeVideo && !showRelayVideo && (
          <div className="relative z-10 flex flex-col items-center justify-center px-6 text-center space-y-5">
            <div className="relative flex items-center justify-center">
              <span
                aria-hidden="true"
                className="absolute h-44 w-44 rounded-full border border-[#6C4CF1]/35 animate-ping"
                style={{ animationDuration: '2.6s' }}
              />
              <span
                aria-hidden="true"
                className="absolute h-36 w-36 rounded-full border border-[#22C7B8]/40"
              />
              <div className="relative flex h-28 w-28 items-center justify-center overflow-hidden rounded-[28px] border-2 border-white/25 shadow-2xl">
                {peerPhotoURL ? (
                  <img
                    src={peerPhotoURL}
                    alt={peerName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span
                    className="flex h-full w-full items-center justify-center font-display text-3xl font-bold text-white"
                    style={{ backgroundColor: peerColor }}
                  >
                    {peerInitials.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="font-display text-2xl sm:text-3xl font-semibold text-white">
                {peerName}
              </p>
              <p className="text-sm sm:text-base font-medium text-white/80">
                {session.phase === 'connected'
                  ? remoteParticipant && !remoteParticipant.audioEnabled
                    ? 'Microphone muted'
                    : shouldShowRemoteVideo
                      ? 'Loading video feed…'
                      : session.mode === 'video'
                        ? 'Camera off · Microphone active'
                        : 'Voice connected · Microphone active'
                  : session.phase === 'connecting'
                    ? 'Connecting audio & video…'
                    : session.isCaller
                      ? `Ringing ${peerName}…`
                      : 'Connecting audio & video…'}
              </p>
            </div>
          </div>
        )}

        {(audioAutoplayBlocked || relayAudioBlocked) && speakerOn && (
          <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30">
            <button
              type="button"
              onClick={handleUnlockAudio}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-[#22C7B8]/60 bg-[#141022]/90 px-4 py-2 text-xs sm:text-sm font-semibold text-[#22C7B8] shadow-xl hover:bg-[#1E1833]"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Tap to hear {peerName}
            </button>
          </div>
        )}

        {session.phase === 'ringing' && ringtoneBlocked && onUnlockRingtone && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30">
            <button
              type="button"
              onClick={onUnlockRingtone}
              data-testid="unlock-ringback-button"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#FFC857]/60 bg-[#141022]/90 px-4 py-1.5 text-xs font-semibold text-[#FFC857] shadow-xl hover:bg-[#1E1833]"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              Tap to hear ringtone
            </button>
          </div>
        )}

        {/* Local Camera Picture-in-Picture */}
        {(videoEnabled || session.mode === 'video') && (
          <div className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 z-20 overflow-hidden rounded-2xl border-2 border-white/30 bg-[#141022] shadow-2xl w-28 h-40 sm:w-36 sm:h-48 flex items-center justify-center">
            {videoEnabled && localStream ? (
              <>
                <video
                  ref={localVideoRef}
                  muted
                  autoPlay
                  playsInline
                  className={`h-full w-full object-cover ${mirrorSelfVideo ? 'scale-x-[-1]' : ''}`}
                />
                {onSwitchCamera && (
                  <button
                    type="button"
                    onClick={onSwitchCamera}
                    disabled={switchingCamera}
                    aria-label={
                      cameraFacing === 'user'
                        ? 'Switch to back camera'
                        : 'Switch to front camera'
                    }
                    className="absolute top-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs hover:bg-black/80 disabled:opacity-50"
                  >
                    <SwitchCamera className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </>
            ) : (
              <span className="px-2 text-center text-xs font-semibold text-white/75">
                You · Cam off
              </span>
            )}
          </div>
        )}
      </div>

      {/* Media Notice Banner if permissions declined or connection/TURN diagnostics */}
      {mediaNotice && (
        <div className="relative z-20 mx-auto mb-2 max-w-xl px-4">
          <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-[#FFC857]/40 bg-[#2C2414]/90 px-4 py-2 text-center text-xs sm:text-sm text-[#FFE29D]">
            <p className="flex-1 min-w-[200px]">{mediaNotice}</p>
            {canRetryConnection && onRetryConnection && (
              <button
                type="button"
                onClick={onRetryConnection}
                className="inline-flex min-h-[34px] shrink-0 items-center rounded-lg border border-[#FFC857]/60 bg-[#FFC857] px-3 py-1 text-xs font-semibold text-[#201C2B] hover:bg-[#FFD77A]"
              >
                Retry connection
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bottom Safe-Area Call Controls */}
      <footer className="relative z-20 px-4 pb-6 pt-3 sm:pb-8 bg-gradient-to-t from-[#120E1F]/90 to-transparent">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-center gap-2.5 sm:gap-3.5">
          <button
            type="button"
            onClick={onToggleAudio}
            aria-pressed={audioEnabled}
            aria-label={audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
            className={`inline-flex min-h-[52px] items-center gap-2 rounded-2xl border px-4 sm:px-5 text-sm font-semibold transition-colors ${
              audioEnabled
                ? 'border-white/20 bg-white/15 text-white hover:bg-white/25'
                : 'border-[#FFC857] bg-[#FFC857] text-[#201C2B]'
            }`}
          >
            {audioEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
            {audioEnabled ? 'Mute' : 'Muted'}
          </button>

          <button
            type="button"
            onClick={onToggleVideo}
            aria-pressed={videoEnabled}
            aria-label={videoEnabled ? 'Turn camera off' : 'Turn camera on'}
            className={`inline-flex min-h-[52px] items-center gap-2 rounded-2xl border px-4 sm:px-5 text-sm font-semibold transition-colors ${
              videoEnabled
                ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white hover:bg-[#5738DB]'
                : 'border-white/20 bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            {videoEnabled ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
            {videoEnabled ? 'Camera on' : 'Camera off'}
          </button>

          {videoEnabled && onSwitchCamera && (
            <button
              type="button"
              onClick={onSwitchCamera}
              disabled={switchingCamera}
              data-testid="switch-camera-button"
              aria-label={
                cameraFacing === 'user'
                  ? 'Switch to back camera'
                  : 'Switch to front camera'
              }
              className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-white/20 bg-white/15 px-4 text-sm font-semibold text-white hover:bg-white/25 disabled:opacity-50"
            >
              <SwitchCamera className="h-5 w-5" aria-hidden="true" />
              {switchingCamera
                ? 'Switching…'
                : cameraFacing === 'user'
                  ? 'Back cam'
                  : 'Front cam'}
            </button>
          )}

          {isVoiceCall && (
            <button
              type="button"
              onClick={() => void handleEnableEarLock()}
              data-testid="ear-lock-button"
              aria-label="Lock screen for ear during voice call"
              className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl border border-white/20 bg-white/15 px-4 text-sm font-semibold text-white hover:bg-white/25"
            >
              <Lock className="h-5 w-5" aria-hidden="true" />
              Ear lock
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSpeaker}
            aria-pressed={speakerOn}
            aria-label={speakerOn ? 'Mute speaker output' : 'Enable speaker output'}
            className={`inline-flex h-[52px] w-[52px] items-center justify-center rounded-2xl border transition-colors ${
              speakerOn
                ? 'border-[#22C7B8]/60 bg-[#22C7B8]/20 text-[#22C7B8]'
                : 'border-white/20 bg-white/10 text-white/60'
            }`}
          >
            {speakerOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={onEndCall}
            aria-label="End call"
            className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-[#D93D43] px-6 text-sm font-semibold text-white shadow-lg hover:bg-[#BF3036]"
          >
            <PhoneOff className="h-5 w-5" aria-hidden="true" />
            End call
          </button>
        </div>
      </footer>

      {/* Pure-Black Ear Proximity Touch Lock Shield */}
      {earLocked && (
        <div
          onClick={handleShieldTap}
          onKeyDown={(e) => {
            if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
              setManualEarHold(false);
              setEarLocked(false);
            }
          }}
          role="button"
          tabIndex={0}
          aria-label="Screen locked for ear. Double-tap anywhere or move phone from ear to wake."
          data-testid="ear-shield-overlay"
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center bg-black px-6 text-center select-none touch-none"
        >
          <Lock className="h-8 w-8 text-white/25 mb-3" aria-hidden="true" />
          <p className="text-sm font-semibold text-white/40">
            Screen off · {peerName}
          </p>
          <p className="mt-1.5 text-xs text-white/30 max-w-xs">
            Prevents accidental ear touches. Lower phone or double-tap screen to wake.
          </p>
        </div>
      )}
    </div>
  );
};

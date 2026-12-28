import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Hand,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  PhoneOff,
  ShieldAlert,
  SwitchCamera,
  Unlock,
  UserPlus,
  UserX,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ActiveCallSession, CallMode } from '../../hooks/useCallSession';
import type { CallParticipant, CameraFacingMode } from '../../utils/callLogic';
import {
  formatCallDuration,
  hasLiveTrackOfKind,
  shouldMirrorLocalVideo,
} from '../../utils/callLogic';
import { Avatar } from '../Avatar';

interface GroupCallPanelProps {
  roomId: string;
  roomTitle: string;
  activeCall: ActiveCallSession | null;
  participants: CallParticipant[];
  selfId: string | null;
  paused: boolean;
  audioEnabled: boolean;
  videoEnabled: boolean;
  handRaised: boolean;
  speakerOn: boolean;
  cameraFacing?: CameraFacingMode;
  switchingCamera?: boolean;
  elapsedSeconds: number;
  mediaNotice: string | null;
  canRetryConnection?: boolean;
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  remoteRelayVideoFrames?: Record<string, string>;
  relayAudioBlocked?: boolean;
  onUnlockAudio?: () => void;
  onRetryConnection?: () => void;
  onRequestJoinCall: (mode: CallMode) => void;
  onLeaveCall: () => void;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onSwitchCamera?: () => void;
  onToggleHand: () => void;
  onToggleSpeaker: () => void;
  onModerate: (action: 'mute-participant' | 'remove-participant' | 'toggle-pause', targetId?: string) => void;
  onCopyInvite: (link: string) => void;
  onOpenInvite?: () => void;
  onReportRoom: () => void;
}

const ParticipantVideoTile: React.FC<{
  participant: CallParticipant;
  isSelf: boolean;
  mirrorSelf?: boolean;
  stream?: MediaStream;
  relayFrame?: string;
  speakerOn: boolean;
  unlockSignal: number;
  canModerate: boolean;
  darkSurface?: boolean;
  onAudioBlockedChange: (participantId: string, blocked: boolean) => void;
  onMuteParticipant: () => void;
  onRemoveParticipant: () => void;
}> = ({
  participant,
  isSelf,
  mirrorSelf = true,
  stream,
  relayFrame,
  speakerOn,
  unlockSignal,
  canModerate,
  darkSurface = false,
  onAudioBlockedChange,
  onMuteParticipant,
  onRemoveParticipant,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoTrackKeyRef = useRef<string>('');
  const audioTrackKeyRef = useRef<string>('');

  const showVideo = Boolean(
    participant.videoEnabled && hasLiveTrackOfKind(stream, 'video'),
  );

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (!stream || !showVideo) {
      if (videoTrackKeyRef.current !== '' || videoEl.srcObject) {
        videoTrackKeyRef.current = '';
        videoEl.srcObject = null;
      }
      return;
    }
    const videoTracks = stream.getVideoTracks().filter((t) => t.readyState !== 'ended');
    const nextKey = videoTracks.map((t) => t.id).sort().join(',');
    if (videoTracks.length > 0) {
      if (videoTrackKeyRef.current !== nextKey || !videoEl.srcObject) {
        videoTrackKeyRef.current = nextKey;
        videoEl.srcObject = new MediaStream(videoTracks);
      }
      videoEl.muted = true;
      void videoEl.play().catch(() => {});
    } else if (videoTrackKeyRef.current !== '' || videoEl.srcObject) {
      videoTrackKeyRef.current = '';
      videoEl.srcObject = null;
    }
  }, [stream, showVideo]);

  useEffect(() => {
    if (isSelf) {
      onAudioBlockedChange(participant.id, false);
      return;
    }
    const audioEl = audioRef.current;
    if (!audioEl || !stream) {
      onAudioBlockedChange(participant.id, false);
      return;
    }
    const audioTracks = stream.getAudioTracks().filter((t) => t.readyState !== 'ended');
    if (audioTracks.length === 0) {
      if (audioTrackKeyRef.current !== '' || audioEl.srcObject) {
        audioTrackKeyRef.current = '';
        audioEl.srcObject = null;
      }
      onAudioBlockedChange(participant.id, false);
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
      onAudioBlockedChange(participant.id, false);
      return;
    }
    let cancelled = false;
    const tryPlay = () => {
      void audioEl
        .play()
        .then(() => {
          if (!cancelled) onAudioBlockedChange(participant.id, false);
        })
        .catch(() => {
          if (!cancelled) onAudioBlockedChange(participant.id, true);
        });
    };
    tryPlay();
    audioTracks.forEach((t) => t.addEventListener('unmute', tryPlay));
    return () => {
      cancelled = true;
      audioTracks.forEach((t) => t.removeEventListener('unmute', tryPlay));
    };
  }, [stream, isSelf, speakerOn, unlockSignal, participant.id, onAudioBlockedChange]);

  const showRelayFrame = Boolean(!isSelf && participant.videoEnabled && !showVideo && relayFrame);
  const hasAnyVideo = showVideo || showRelayFrame;

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border p-3.5 ${
        darkSurface
          ? 'min-h-[220px] border-white/15 bg-[#241B42]/90 text-white'
          : 'min-h-[150px] border-[#E7E3F3] bg-[#F8F7FC]'
      }`}
    >
      {stream && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={
            showVideo
              ? `absolute inset-0 h-full w-full object-cover ${isSelf && mirrorSelf ? 'scale-x-[-1]' : ''}`
              : 'sr-only'
          }
        />
      )}
      {showRelayFrame && relayFrame && (
        <img
          src={relayFrame}
          alt={`${participant.name} live video`}
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      {!isSelf && stream && (
        <audio ref={audioRef} autoPlay playsInline className="sr-only" />
      )}

      {!hasAnyVideo && (
        <div className="flex flex-1 items-center justify-center py-4">
          <Avatar initials={participant.initials} color={participant.avatarColor} size="xl" />
        </div>
      )}

      <div
        className={`relative z-10 flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 ${
          hasAnyVideo || darkSurface
            ? 'bg-[#141022]/80 text-white'
            : 'bg-white text-[#201C2B] border border-[#EFEBF9]'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="truncate text-xs font-semibold">
            {participant.name}
            {isSelf ? ' (You)' : ''}
          </span>
          {participant.handRaised && (
            <Hand className="h-3.5 w-3.5 shrink-0 text-[#FFC857]" aria-label="Hand raised" />
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {participant.audioEnabled ? (
            <Mic className="h-3.5 w-3.5 text-[#2BAE7B]" aria-label="Mic on" />
          ) : (
            <MicOff className="h-3.5 w-3.5 text-[#9B95AC]" aria-label="Mic muted" />
          )}

          {canModerate && !isSelf && (
            <>
              <button
                type="button"
                onClick={onMuteParticipant}
                aria-label={`Mute ${participant.name}`}
                className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-lg hover:bg-white/15 text-[#9B95AC] hover:text-white"
              >
                <MicOff className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onRemoveParticipant}
                aria-label={`Remove ${participant.name}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg hover:bg-[#D93D43]/25 text-[#FF8C90]"
              >
                <UserX className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const GroupCallPanel: React.FC<GroupCallPanelProps> = ({
  roomId,
  roomTitle,
  activeCall,
  participants,
  selfId,
  paused,
  audioEnabled,
  videoEnabled,
  handRaised,
  speakerOn,
  cameraFacing = 'user',
  switchingCamera = false,
  elapsedSeconds,
  mediaNotice,
  canRetryConnection = false,
  localStream,
  remoteStreams,
  remoteRelayVideoFrames,
  relayAudioBlocked = false,
  onUnlockAudio,
  onRetryConnection,
  onRequestJoinCall,
  onLeaveCall,
  onToggleAudio,
  onToggleVideo,
  onSwitchCamera,
  onToggleHand,
  onToggleSpeaker,
  onModerate,
  onCopyInvite,
  onOpenInvite,
  onReportRoom,
}) => {
  const channelId = `room:${roomId}`;
  const inThisCall = activeCall?.channelId === channelId;
  const [isFullscreen, setIsFullscreen] = useState(true);
  const [unlockSignal, setUnlockSignal] = useState(0);
  const [blockedAudioPeers, setBlockedAudioPeers] = useState<Record<string, boolean>>({});
  const wasInCallRef = useRef(false);

  const handleAudioBlockedChange = React.useCallback((participantId: string, blocked: boolean) => {
    setBlockedAudioPeers((prev) => {
      if (Boolean(prev[participantId]) === blocked) return prev;
      return { ...prev, [participantId]: blocked };
    });
  }, []);

  const hasBlockedAudio =
    speakerOn && (relayAudioBlocked || Object.values(blockedAudioPeers).some(Boolean));

  useEffect(() => {
    if (inThisCall && !wasInCallRef.current) {
      setIsFullscreen(true);
    }
    wasInCallRef.current = inThisCall;
  }, [inThisCall]);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?autostart=1&call=${encodeURIComponent(channelId)}`
      : '';

  if (!inThisCall) {
    return (
      <div className="rounded-[18px] border border-[#E4DDF8] bg-[#F3F0FF]/80 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[#6C4CF1]">
            Group voice & video call · Optional
          </p>
          <p className="mt-0.5 text-sm text-[#524E5E]">
            Prefer to talk or share video? You’ll join muted so you can settle in safely.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onRequestJoinCall('voice')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[14px] bg-[#6C4CF1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#5738DB]"
          >
            <Mic className="h-4 w-4" aria-hidden="true" />
            Join voice call
          </button>
          <button
            type="button"
            onClick={() => onRequestJoinCall('video')}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-4 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#FAF9FE]"
          >
            <Video className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
            Join video call
          </button>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label={`Live group call in ${roomTitle}`}
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex h-dvh w-screen flex-col overflow-hidden bg-gradient-to-br from-[#1C1630] via-[#241B42] to-[#13292D] p-4 sm:p-6 text-white'
          : 'rounded-[20px] border border-[#D8CEF6] bg-white p-5 space-y-4'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p
            className={`text-xs font-semibold tabular-nums ${
              isFullscreen ? 'text-[#34D399]' : 'text-[#2BAE7B]'
            }`}
          >
            Live group call · {participants.length} connected · {formatCallDuration(elapsedSeconds)}
            {paused ? ' · Entry paused' : ''}
          </p>
          <h2
            className={`font-display text-lg sm:text-xl font-semibold ${
              isFullscreen ? 'text-white' : 'text-[#201C2B]'
            }`}
          >
            {roomTitle} Call Stage
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsFullscreen((prev) => !prev)}
            aria-label={isFullscreen ? 'Minimize call stage' : 'Expand call stage full screen'}
            className={
              isFullscreen
                ? 'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20'
                : 'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DDD7EE] px-3 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF]'
            }
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="h-3.5 w-3.5 text-[#22C7B8]" aria-hidden="true" />
                Minimize
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5 text-[#6C4CF1]" aria-hidden="true" />
                Full screen
              </>
            )}
          </button>

          {onOpenInvite && (
            <button
              type="button"
              onClick={onOpenInvite}
              data-testid="call-invite-friends-button"
              className={
                isFullscreen
                  ? 'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#22C7B8]/50 bg-[#22C7B8]/20 px-3 text-xs font-semibold text-white hover:bg-[#22C7B8]/30'
                  : 'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#6C4CF1]/40 bg-[#F3F0FF] px-3 text-xs font-semibold text-[#5738DB] hover:bg-[#E7E0FF]'
              }
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Invite friends
            </button>
          )}
          {activeCall?.transport === 'ws' && (
            <button
              type="button"
              onClick={() => onCopyInvite(shareUrl)}
              className={
                isFullscreen
                  ? 'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20'
                  : 'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DDD7EE] px-3 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF]'
              }
            >
              <Copy className="h-3.5 w-3.5 text-[#6C4CF1]" aria-hidden="true" />
              Copy invite link
            </button>
          )}
          <button
            type="button"
            onClick={() => onModerate('toggle-pause')}
            className={
              isFullscreen
                ? 'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20'
                : 'inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DDD7EE] px-3 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF]'
            }
          >
            {paused ? (
              <>
                <Unlock className="h-3.5 w-3.5 text-[#2BAE7B]" aria-hidden="true" />
                Resume entry
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5 text-[#E99A36]" aria-hidden="true" />
                Pause entry
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onReportRoom}
            aria-label="Report room call"
            className={
              isFullscreen
                ? 'inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-[#FF8C90] hover:bg-[#D93D43]/25'
                : 'inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#D93D43] hover:bg-[#FFF0F0]'
            }
          >
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {mediaNotice && (
        <div
          className={
            isFullscreen
              ? 'mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FFC857]/40 bg-[#2C2414]/90 px-3.5 py-2 text-sm text-[#FFE29D]'
              : 'flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F2D5A7] bg-[#FFF8EB] px-3.5 py-2 text-sm text-[#82520B]'
          }
        >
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
      )}

      {hasBlockedAudio && (
        <div className="mt-2 flex justify-center">
          <button
            type="button"
            onClick={() => {
              setUnlockSignal((n) => n + 1);
              onUnlockAudio?.();
            }}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#22C7B8]/60 bg-[#141022]/90 px-4 py-1.5 text-xs font-semibold text-[#22C7B8] shadow-md hover:bg-[#1E1833]"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            Tap to enable room sound
          </button>
        </div>
      )}

      <div
        className={`grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 ${
          isFullscreen ? 'my-4 flex-1 auto-rows-fr overflow-y-auto' : ''
        }`}
      >
        {participants.map((p) => {
          const isSelf = p.id === selfId || p.id === 'self-local';
          return (
            <ParticipantVideoTile
              key={p.id}
              participant={p}
              isSelf={isSelf}
              mirrorSelf={shouldMirrorLocalVideo(cameraFacing)}
              stream={isSelf ? localStream ?? undefined : remoteStreams[p.id]}
              relayFrame={isSelf ? undefined : remoteRelayVideoFrames?.[p.id]}
              speakerOn={speakerOn}
              unlockSignal={unlockSignal}
              canModerate
              darkSurface={isFullscreen}
              onAudioBlockedChange={handleAudioBlockedChange}
              onMuteParticipant={() => onModerate('mute-participant', p.id)}
              onRemoveParticipant={() => onModerate('remove-participant', p.id)}
            />
          );
        })}
      </div>

      <div
        className={`flex flex-wrap items-center justify-center gap-2.5 pt-3.5 sm:justify-between ${
          isFullscreen ? 'border-t border-white/15' : 'border-t border-[#F1EEF8]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={onToggleAudio}
            aria-pressed={audioEnabled}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-[14px] border px-4 text-sm font-semibold transition-colors ${
              audioEnabled
                ? 'bg-[#22C7B8] border-[#22C7B8] text-[#112A27]'
                : isFullscreen
                  ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                  : 'border-[#DDD7EE] bg-white text-[#201C2B] hover:bg-[#F8F7FC]'
            }`}
          >
            {audioEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            {audioEnabled ? 'Mic on' : 'Mic muted'}
          </button>

          <button
            type="button"
            onClick={onToggleVideo}
            aria-pressed={videoEnabled}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-[14px] border px-4 text-sm font-semibold transition-colors ${
              videoEnabled
                ? 'bg-[#6C4CF1] border-[#6C4CF1] text-white'
                : isFullscreen
                  ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                  : 'border-[#DDD7EE] bg-white text-[#201C2B] hover:bg-[#F8F7FC]'
            }`}
          >
            {videoEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
            {videoEnabled ? 'Camera on' : 'Camera off'}
          </button>

          {videoEnabled && onSwitchCamera && (
            <button
              type="button"
              onClick={onSwitchCamera}
              disabled={switchingCamera}
              aria-label={
                cameraFacing === 'user'
                  ? 'Switch to back camera'
                  : 'Switch to front camera'
              }
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-[14px] border px-3.5 text-sm font-semibold transition-colors disabled:opacity-50 ${
                isFullscreen
                  ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                  : 'border-[#DDD7EE] bg-white text-[#201C2B] hover:bg-[#F8F7FC]'
              }`}
            >
              <SwitchCamera className="h-4 w-4" aria-hidden="true" />
              {cameraFacing === 'user' ? 'Back cam' : 'Front cam'}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleHand}
            aria-pressed={handRaised}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-[14px] border px-4 text-sm font-semibold transition-colors ${
              handRaised
                ? 'bg-[#FFC857] border-[#FFC857] text-[#201C2B]'
                : isFullscreen
                  ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                  : 'border-[#DDD7EE] bg-white text-[#201C2B] hover:bg-[#F8F7FC]'
            }`}
          >
            <Hand className="h-4 w-4" aria-hidden="true" />
            {handRaised ? 'Hand raised' : 'Raise hand'}
          </button>

          <button
            type="button"
            onClick={onToggleSpeaker}
            aria-pressed={speakerOn}
            aria-label={speakerOn ? 'Mute room audio' : 'Unmute room audio'}
            className={
              isFullscreen
                ? 'inline-flex h-[44px] w-[44px] items-center justify-center rounded-[14px] border border-white/20 bg-white/10 text-white hover:bg-white/20'
                : 'inline-flex h-[44px] w-[44px] items-center justify-center rounded-[14px] border border-[#DDD7EE] bg-white text-[#201C2B] hover:bg-[#F3F0FF]'
            }
          >
            {speakerOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </div>

        <button
          type="button"
          onClick={onLeaveCall}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[14px] bg-[#D93D43] px-4 text-sm font-semibold text-white hover:bg-[#BF3036]"
        >
          <PhoneOff className="h-4 w-4" aria-hidden="true" />
          Leave call
        </button>
      </div>
    </section>
  );
};

import React, { useEffect, useRef } from 'react';
import {
  Copy,
  Mic,
  MicOff,
  PhoneOff,
  ShieldAlert,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ActiveCallSession } from '../../hooks/useCallSession';
import type { CallParticipant } from '../../utils/callLogic';
import { formatCallDuration } from '../../utils/callLogic';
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
  elapsedSeconds: number;
  mediaNotice: string | null;
  localStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onToggleSpeaker: () => void;
  onEndCall: () => void;
  onReportAndEnd: () => void;
  onCopyInvite: (link: string) => void;
}

const RemoteStreamView: React.FC<{ stream: MediaStream; speakerOn: boolean }> = ({
  stream,
  speakerOn,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = stream;
    el.muted = !speakerOn;
    void el.play().catch(() => {});
  }, [stream, speakerOn]);

  const hasVideo = stream.getVideoTracks().some((t) => t.enabled);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      className={hasVideo ? 'h-full w-full object-cover' : 'sr-only'}
    />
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
  elapsedSeconds,
  mediaNotice,
  localStream,
  remoteStreams,
  onToggleAudio,
  onToggleVideo,
  onToggleSpeaker,
  onEndCall,
  onReportAndEnd,
  onCopyInvite,
}) => {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = localVideoRef.current;
    if (!el) return;
    el.srcObject = localStream;
    void el.play().catch(() => {});
  }, [localStream, videoEnabled]);

  const remoteParticipant = participants.find((p) => p.id !== selfId);
  const remoteStreamEntry = remoteParticipant ? remoteStreams[remoteParticipant.id] : undefined;
  const hasRemoteVideo = Boolean(
    remoteStreamEntry && remoteStreamEntry.getVideoTracks().some((t) => t.enabled),
  );

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?autostart=1&call=${encodeURIComponent(session.channelId)}`
      : '';

  const phaseLabel =
    session.phase === 'connected' || remoteParticipant
      ? 'Connected'
      : session.phase === 'connecting'
        ? 'Connecting…'
        : 'Ringing…';

  const statusTone =
    session.phase === 'connected' || remoteParticipant
      ? 'text-[#34D399]'
      : 'text-[#FFC857]';

  return (
    <div
      className="fixed inset-0 z-50 flex h-dvh w-screen flex-col overflow-hidden bg-gradient-to-br from-[#1C1630] via-[#241B42] to-[#13292D] text-white"
      role="dialog"
      aria-modal="true"
      aria-labelledby="active-call-title"
    >
      {/* Top Call Bar */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8 sm:py-5 bg-gradient-to-b from-[#120E1F]/80 to-transparent">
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
                  session.phase === 'connected' || remoteParticipant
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
          <div className="absolute inset-0">
            <RemoteStreamView stream={remoteStreamEntry} speakerOn={speakerOn} />
          </div>
        )}

        {!hasRemoteVideo && (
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
                {remoteParticipant
                  ? remoteParticipant.audioEnabled
                    ? session.mode === 'video'
                      ? 'Camera off · Microphone active'
                      : 'Voice connected · Microphone active'
                    : 'Microphone muted'
                  : session.isCaller
                    ? `Ringing ${peerName}…`
                    : 'Connecting audio & video…'}
              </p>
            </div>
          </div>
        )}

        {/* Local Camera Picture-in-Picture */}
        {(videoEnabled || session.mode === 'video') && (
          <div className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 z-20 overflow-hidden rounded-2xl border-2 border-white/30 bg-[#141022] shadow-2xl w-28 h-40 sm:w-36 sm:h-48 flex items-center justify-center">
            {videoEnabled && localStream ? (
              <video
                ref={localVideoRef}
                muted
                autoPlay
                playsInline
                className="h-full w-full object-cover scale-x-[-1]"
              />
            ) : (
              <span className="px-2 text-center text-xs font-semibold text-white/75">
                You · Cam off
              </span>
            )}
          </div>
        )}
      </div>

      {/* Media Notice Banner if permissions declined */}
      {mediaNotice && (
        <div className="relative z-20 mx-auto mb-2 max-w-xl px-4">
          <p className="rounded-xl border border-[#FFC857]/40 bg-[#2C2414]/90 px-4 py-2 text-center text-xs sm:text-sm text-[#FFE29D]">
            {mediaNotice}
          </p>
        </div>
      )}

      {/* Bottom Safe-Area Call Controls */}
      <footer className="relative z-20 px-4 pb-6 pt-3 sm:pb-8 bg-gradient-to-t from-[#120E1F]/90 to-transparent">
        <div className="mx-auto flex max-w-lg flex-wrap items-center justify-center gap-3 sm:gap-4">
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
    </div>
  );
};

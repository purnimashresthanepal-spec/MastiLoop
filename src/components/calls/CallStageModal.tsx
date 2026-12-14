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
  }, [stream, speakerOn]);

  const hasVideo = stream.getVideoTracks().some((t) => t.enabled);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      className={hasVideo ? 'h-full w-full rounded-2xl object-cover' : 'sr-only'}
    />
  );
};

export const CallStageModal: React.FC<CallStageModalProps> = ({
  session,
  peerName,
  peerInitials,
  peerColor,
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#201C2B]/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="active-call-title"
    >
      <div className="w-full max-w-lg rounded-[24px] border border-[#E7E3F3] bg-white p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#2BAE7B] tabular-nums">
              {remoteParticipant ? 'Connected' : 'Waiting for friend to join'} ·{' '}
              {formatCallDuration(elapsedSeconds)}
            </p>
            <h2 id="active-call-title" className="font-display text-xl font-semibold text-[#201C2B]">
              {peerName}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onCopyInvite(shareUrl)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DDD7EE] bg-white px-3 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
            >
              <Copy className="h-3.5 w-3.5 text-[#6C4CF1]" aria-hidden="true" />
              Copy call link
            </button>
            <button
              type="button"
              onClick={onReportAndEnd}
              aria-label={`Report ${peerName} and end call`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#D93D43] hover:bg-[#FFF0F0]"
            >
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Video / Avatar Stage */}
        <div className="relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden rounded-[20px] border border-[#E7E3F3] bg-[#F3F0FF]">
          {remoteStreamEntry && (
            <RemoteStreamView stream={remoteStreamEntry} speakerOn={speakerOn} />
          )}

          {!hasRemoteVideo && (
            <div className="flex flex-col items-center gap-2 text-center px-6 pb-14">
              <Avatar initials={peerInitials} color={peerColor} size="xl" />
              <p className="font-display text-base font-semibold text-[#201C2B]">
                {remoteParticipant ? `${peerName} (camera off)` : `Calling ${peerName}…`}
              </p>
              <p className="max-w-xs text-xs leading-relaxed text-[#716D7D]">
                {remoteParticipant
                  ? remoteParticipant.audioEnabled
                    ? 'Microphone active'
                    : 'Microphone muted'
                  : 'Share the call link above or open another tab to join live.'}
              </p>
            </div>
          )}

          {/* Local Camera Picture-in-Picture */}
          <div className="absolute bottom-3 right-3 overflow-hidden rounded-2xl border-2 border-white bg-[#201C2B] shadow-md w-28 h-20 flex items-center justify-center">
            {videoEnabled && localStream ? (
              <video
                ref={localVideoRef}
                muted
                autoPlay
                playsInline
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-xs font-semibold text-white">You · Cam off</span>
            )}
          </div>
        </div>

        {mediaNotice && (
          <p className="rounded-xl border border-[#F2D5A7] bg-[#FFF8EB] px-3.5 py-2.5 text-sm text-[#82520B]">
            {mediaNotice}
          </p>
        )}

        {/* Safe Call Controls */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onToggleAudio}
            aria-pressed={audioEnabled}
            aria-label={audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
            className={`inline-flex min-h-[48px] items-center gap-2 rounded-2xl border px-4 text-sm font-semibold transition-colors ${
              audioEnabled
                ? 'border-[#DDD7EE] bg-white text-[#201C2B] hover:bg-[#F3F0FF]'
                : 'border-[#201C2B] bg-[#201C2B] text-white'
            }`}
          >
            {audioEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            {audioEnabled ? 'Mute' : 'Muted'}
          </button>

          <button
            type="button"
            onClick={onToggleVideo}
            aria-pressed={videoEnabled}
            aria-label={videoEnabled ? 'Turn camera off' : 'Turn camera on'}
            className={`inline-flex min-h-[48px] items-center gap-2 rounded-2xl border px-4 text-sm font-semibold transition-colors ${
              videoEnabled
                ? 'border-[#DDD7EE] bg-white text-[#201C2B] hover:bg-[#F3F0FF]'
                : 'border-[#201C2B] bg-[#201C2B] text-white'
            }`}
          >
            {videoEnabled ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
            {videoEnabled ? 'Camera on' : 'Camera off'}
          </button>

          <button
            type="button"
            onClick={onToggleSpeaker}
            aria-pressed={speakerOn}
            aria-label={speakerOn ? 'Mute speaker output' : 'Enable speaker output'}
            className={`inline-flex h-[48px] w-[48px] items-center justify-center rounded-2xl border transition-colors ${
              speakerOn
                ? 'border-[#6C4CF1] bg-[#F3F0FF] text-[#6C4CF1]'
                : 'border-[#DDD7EE] bg-white text-[#716D7D]'
            }`}
          >
            {speakerOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={onEndCall}
            aria-label="End call"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[#D93D43] px-5 text-sm font-semibold text-white hover:bg-[#BF3036]"
          >
            <PhoneOff className="h-4 w-4" aria-hidden="true" />
            End call
          </button>
        </div>
      </div>
    </div>
  );
};

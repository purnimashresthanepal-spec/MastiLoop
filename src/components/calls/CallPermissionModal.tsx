import React from 'react';
import { Mic, ShieldCheck, Video } from 'lucide-react';
import type { CallMode } from '../../hooks/useCallSession';

interface CallPermissionModalProps {
  mode: CallMode;
  targetName: string;
  isGroup?: boolean;
  onCancel: () => void;
  onAllow: () => void;
}

export const CallPermissionModal: React.FC<CallPermissionModalProps> = ({
  mode,
  targetName,
  isGroup = false,
  onCancel,
  onAllow,
}) => {
  const isVideo = mode === 'video';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#201C2B]/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="call-permission-title"
    >
      <div className="w-full max-w-md rounded-[22px] border border-[#E7E3F3] bg-white p-6 shadow-2xl space-y-5">
        <div className="flex items-start gap-3.5">
          <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F3F0FF] text-[#6C4CF1]">
            {isVideo ? (
              <Video className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Mic className="h-6 w-6" aria-hidden="true" />
            )}
          </span>
          <div>
            <h2 id="call-permission-title" className="font-display text-xl font-semibold text-[#201C2B]">
              {isGroup
                ? `Join ${targetName} ${isVideo ? 'video' : 'voice'} call?`
                : `Start ${isVideo ? 'video' : 'voice'} call with ${targetName}?`}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#716D7D]">
              {isVideo
                ? 'MastiLoop needs camera and microphone access so you can see and hear each other.'
                : 'MastiLoop needs microphone access so people can hear you in this call.'}
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F1FBF6] border border-[#CBEEDA] p-4 flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 shrink-0 text-[#2BAE7B] mt-0.5" aria-hidden="true" />
          <div className="text-sm text-[#175B40] space-y-1">
            <p className="font-semibold">Safe call controls</p>
            <p>
              {isGroup
                ? 'You will join muted by default. You can unmute, turn off video, report, or leave anytime.'
                : 'Only accepted friends can call you. You can mute, turn off your camera, or end the call in one tap.'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[46px] rounded-[14px] border border-[#DDD7EE] bg-white px-5 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onAllow}
            className="min-h-[46px] rounded-[14px] bg-[#6C4CF1] px-5 text-sm font-semibold text-white hover:bg-[#5738DB]"
          >
            Allow & {isGroup ? 'join' : 'call'}
          </button>
        </div>
      </div>
    </div>
  );
};

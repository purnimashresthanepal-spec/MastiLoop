import React from 'react';
import { Phone, PhoneOff, Video } from 'lucide-react';
import type { IncomingCallAlert } from '../../hooks/useCallSession';
import { Avatar } from '../Avatar';

interface IncomingCallBannerProps {
  incoming: IncomingCallAlert;
  onAccept: () => void;
  onDecline: () => void;
}

export const IncomingCallBanner: React.FC<IncomingCallBannerProps> = ({
  incoming,
  onAccept,
  onDecline,
}) => {
  return (
    <div
      className="fixed top-4 right-4 z-50 w-[calc(100%-2rem)] max-w-sm rounded-[22px] border border-[#6C4CF1]/40 bg-white p-4 shadow-2xl"
      role="dialog"
      aria-label={`Incoming ${incoming.mode} call from ${incoming.callerName}`}
    >
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <Avatar
            initials={incoming.callerInitials}
            color={incoming.callerColor}
            photoUrl={incoming.callerPhotoURL}
            size="md"
            alt={incoming.callerName}
          />
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-[#2BAE7B] ring-2 ring-white animate-pulse"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[#6C4CF1]">
            Incoming {incoming.mode} call · Ringing…
          </p>
          <p className="truncate font-display text-base font-semibold text-[#201C2B]">
            {incoming.callerName}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onDecline}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#F5C5C7] bg-[#FFF4F4] px-3.5 text-sm font-semibold text-[#D93D43] hover:bg-[#FFE6E7]"
        >
          <PhoneOff className="h-4 w-4" aria-hidden="true" />
          Decline
        </button>
        <button
          type="button"
          onClick={onAccept}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#2BAE7B] px-4 text-sm font-semibold text-white hover:bg-[#239367]"
        >
          {incoming.mode === 'video' ? (
            <Video className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Phone className="h-4 w-4" aria-hidden="true" />
          )}
          Answer
        </button>
      </div>
    </div>
  );
};

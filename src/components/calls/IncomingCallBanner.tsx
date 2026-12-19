import React, { useState } from 'react';
import { Bell, Phone, PhoneOff, Video, Volume2 } from 'lucide-react';
import type { IncomingCallAlert } from '../../hooks/useCallSession';
import {
  getCallNotificationPermission,
  requestCallNotificationPermission,
} from '../../utils/callNotification';
import { Avatar } from '../Avatar';

interface IncomingCallBannerProps {
  incoming: IncomingCallAlert;
  ringtoneBlocked?: boolean;
  onUnlockRingtone?: () => void;
  onAccept: () => void;
  onDecline: () => void;
}

export const IncomingCallBanner: React.FC<IncomingCallBannerProps> = ({
  incoming,
  ringtoneBlocked = false,
  onUnlockRingtone,
  onAccept,
  onDecline,
}) => {
  const [notifPermission, setNotifPermission] = useState(() =>
    getCallNotificationPermission(),
  );

  const handleEnableAlerts = async () => {
    const next = await requestCallNotificationPermission();
    setNotifPermission(next);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex flex-col items-center justify-between bg-gradient-to-b from-[#17112B] via-[#261B4D] to-[#0E2429] px-6 py-10 text-white pt-[calc(2.5rem+env(safe-area-inset-top))] pb-[calc(2.75rem+env(safe-area-inset-bottom))]"
      role="dialog"
      aria-modal="true"
      aria-label={`Incoming ${incoming.mode} call from ${incoming.callerName}`}
    >
      {/* Ambient background glow */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="call-ring-ambient absolute top-1/3 left-1/2 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#6C4CF1]/25 blur-3xl" />
        <div className="call-ring-ambient-slow absolute bottom-1/4 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-[#22C7B8]/20 blur-3xl" />
      </div>

      {/* Top label */}
      <div className="relative z-10 flex flex-col items-center gap-2 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">
          MastiLoop · Incoming {incoming.mode} call
        </p>
        {notifPermission === 'default' && (
          <button
            type="button"
            onClick={() => void handleEnableAlerts()}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 text-xs font-medium text-white/90 backdrop-blur-sm transition-colors hover:bg-white/20"
          >
            <Bell className="h-3.5 w-3.5" aria-hidden="true" />
            Allow background call alerts
          </button>
        )}
      </div>

      {/* Center pulsing avatar */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="relative flex h-48 w-48 items-center justify-center">
          <span
            aria-hidden="true"
            className="call-radar-ring absolute inset-0 rounded-full border border-[#6C4CF1]/60 bg-[#6C4CF1]/15"
          />
          <span
            aria-hidden="true"
            className="call-radar-ring call-radar-ring-delay absolute inset-0 rounded-full border border-[#22C7B8]/50 bg-[#22C7B8]/10"
          />
          <div className="relative z-10 rounded-full p-1.5 ring-4 ring-white/20 shadow-2xl">
            <Avatar
              initials={incoming.callerInitials}
              color={incoming.callerColor}
              photoUrl={incoming.callerPhotoURL}
              size="xl"
              alt={incoming.callerName}
            />
          </div>
        </div>

        <h2 className="mt-6 max-w-xs truncate font-display text-3xl font-bold tracking-tight text-white">
          {incoming.callerName}
        </h2>
        <p className="mt-1.5 text-sm font-medium text-[#B9A7FF]">
          Ringing…
        </p>

        {ringtoneBlocked && onUnlockRingtone && (
          <button
            type="button"
            onClick={onUnlockRingtone}
            data-testid="unlock-ringtone-button"
            className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/15 px-5 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/25"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
            Tap to hear ringtone
          </button>
        )}
      </div>

      {/* Bottom Messenger-style Answer / Decline circles */}
      <div className="relative z-10 flex w-full max-w-xs items-center justify-around">
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={onDecline}
            aria-label="Decline call"
            className="inline-flex h-[70px] w-[70px] items-center justify-center rounded-full bg-[#E5484D] text-white shadow-xl shadow-black/30 transition-transform active:scale-95 hover:bg-[#D13A3F]"
          >
            <PhoneOff className="h-7 w-7" aria-hidden="true" />
          </button>
          <span className="text-sm font-semibold text-white/90">Decline</span>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={onAccept}
            aria-label={`Answer ${incoming.mode} call`}
            className="call-answer-bounce inline-flex h-[70px] w-[70px] items-center justify-center rounded-full bg-[#2BAE7B] text-white shadow-xl shadow-[#2BAE7B]/35 transition-transform active:scale-95 hover:bg-[#239367]"
          >
            {incoming.mode === 'video' ? (
              <Video className="h-7 w-7" aria-hidden="true" />
            ) : (
              <Phone className="h-7 w-7" aria-hidden="true" />
            )}
          </button>
          <span className="text-sm font-semibold text-white/90">Answer</span>
        </div>
      </div>
    </div>
  );
};

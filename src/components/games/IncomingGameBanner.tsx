import React, { useEffect } from 'react';
import { Gamepad2, X } from 'lucide-react';
import { getGameDisplayTitle, type GameSessionRecord } from '../../utils/gameSessionLogic';
import { playGameInviteSound } from '../../utils/soundEffects';
import { Avatar } from '../Avatar';

interface IncomingGameBannerProps {
  session: GameSessionRecord;
  onAccept: (session: GameSessionRecord) => void;
  onDecline: (session: GameSessionRecord) => void;
}

export const IncomingGameBanner: React.FC<IncomingGameBannerProps> = ({
  session,
  onAccept,
  onDecline,
}) => {
  useEffect(() => {
    playGameInviteSound();
  }, [session.id]);

  const gameTitle = getGameDisplayTitle(session.gameId);

  return (
    <div
      data-testid="incoming-game-banner"
      role="dialog"
      aria-label={`Game invite from ${session.hostName} for ${gameTitle}`}
      className="game-pop-in fixed top-4 right-4 z-[85] w-[calc(100%-2rem)] max-w-sm rounded-[22px] border border-[#6C4CF1]/40 bg-gradient-to-br from-[#20183D] to-[#172830] p-4 text-white shadow-2xl"
    >
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <Avatar
            initials={session.hostInitials}
            color={session.hostColor}
            photoUrl={session.hostPhotoURL}
            size="md"
            alt={session.hostName}
          />
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -bottom-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FFC857] text-[#201C2B] ring-2 ring-[#20183D]"
          >
            <Gamepad2 className="h-3 w-3" aria-hidden="true" />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[#5CE6D9]">Friend game invite</p>
          <p className="truncate font-display text-base font-semibold text-white">
            {session.hostName} · {gameTitle}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => onDecline(session)}
          className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-white/20 bg-white/10 px-3.5 text-sm font-semibold text-white hover:bg-white/20"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          Decline
        </button>
        <button
          type="button"
          onClick={() => onAccept(session)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#22C7B8] px-4 text-sm font-semibold text-[#112A27] hover:bg-[#3AD8C9]"
        >
          <Gamepad2 className="h-4 w-4" aria-hidden="true" />
          Accept &amp; play
        </button>
      </div>
    </div>
  );
};

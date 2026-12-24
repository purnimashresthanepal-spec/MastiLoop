import React from 'react';
import { Crown, Loader2 } from 'lucide-react';
import { Avatar } from '../Avatar';

interface HeadToHeadVictoryCardProps {
  selfName: string;
  selfInitials: string;
  selfColor: string;
  selfPhotoURL?: string;
  selfScore: number;
  opponentName: string;
  opponentInitials: string;
  opponentColor: string;
  opponentPhotoURL?: string;
  opponentScore: number;
  opponentFinished: boolean;
  extraNote?: string | null;
}

/**
 * Side-by-side live head-to-head scoreboard displayed on the victory screen of
 * multiplayer matches. Automatically updates while the friend finishes their last round.
 */
export const HeadToHeadVictoryCard: React.FC<HeadToHeadVictoryCardProps> = ({
  selfName,
  selfInitials,
  selfColor,
  selfPhotoURL,
  selfScore,
  opponentName,
  opponentInitials,
  opponentColor,
  opponentPhotoURL,
  opponentScore,
  opponentFinished,
  extraNote,
}) => {
  const selfWon = opponentFinished && selfScore > opponentScore;
  const oppWon = opponentFinished && opponentScore > selfScore;

  return (
    <div className="rounded-2xl border border-white/15 bg-[#140F26]/70 p-4 space-y-3">
      {!opponentFinished && (
        <p className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FFC857]/15 px-3 py-1 text-xs font-semibold text-[#FFD982]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          Waiting for {opponentName} to finish…
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div
          className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 ${
            selfWon
              ? 'border-[#FFC857]/60 bg-[#FFC857]/15'
              : 'border-white/10 bg-white/[0.05]'
          }`}
        >
          <div className="relative">
            <Avatar
              initials={selfInitials}
              color={selfColor}
              photoUrl={selfPhotoURL}
              size="md"
              alt={selfName}
            />
            {selfWon && (
              <Crown
                className="absolute -top-2.5 -right-2 h-5 w-5 text-[#FFC857] fill-[#FFC857]"
                aria-hidden="true"
              />
            )}
          </div>
          <p className="max-w-full truncate text-xs font-semibold text-white/85">You</p>
          <p className="font-display text-2xl font-bold text-[#FFD982] tabular-nums">
            {selfScore}
          </p>
        </div>

        <div
          className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 ${
            oppWon
              ? 'border-[#5CE6D9]/60 bg-[#22C7B8]/15'
              : 'border-white/10 bg-white/[0.05]'
          }`}
        >
          <div className="relative">
            <Avatar
              initials={opponentInitials}
              color={opponentColor}
              photoUrl={opponentPhotoURL}
              size="md"
              alt={opponentName}
            />
            {oppWon && (
              <Crown
                className="absolute -top-2.5 -right-2 h-5 w-5 text-[#5CE6D9] fill-[#5CE6D9]"
                aria-hidden="true"
              />
            )}
          </div>
          <p className="max-w-full truncate text-xs font-semibold text-[#5CE6D9]">
            {opponentName}
          </p>
          <p className="font-display text-2xl font-bold text-[#5CE6D9] tabular-nums">
            {opponentScore}
          </p>
        </div>
      </div>

      {extraNote && <p className="text-xs font-medium text-white/75">{extraNote}</p>}
    </div>
  );
};

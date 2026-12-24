import React from 'react';
import { Check, Loader2, RotateCcw, Users, XCircle } from 'lucide-react';
import {
  getGameDisplayTitle,
  type GameSessionRecord,
} from '../../utils/gameSessionLogic';
import { Avatar } from '../Avatar';

interface MultiplayerLobbyOverlayProps {
  session: GameSessionRecord;
  selfUid: string;
  invitedSessions?: GameSessionRecord[];
  onCancel: () => void;
  onRematch?: () => void;
  onPlaySolo?: () => void;
}

/**
 * Full-stage waiting/closed screen shown inside GameArenaShell whenever a live
 * multiplayer session is waiting for acceptance ('invited'), declined ('declined'),
 * or ended by the opponent ('ended'). Ensures players never start playing solo
 * before Firestore rules allow live score/move writes.
 */
export const MultiplayerLobbyOverlay: React.FC<MultiplayerLobbyOverlayProps> = ({
  session,
  selfUid,
  invitedSessions = [],
  onCancel,
  onRematch,
  onPlaySolo,
}) => {
  const isHost = session.hostUid === selfUid;
  const opponentName = isHost ? session.guestName : session.hostName;
  const opponentInitials = isHost ? session.guestInitials : session.hostInitials;
  const opponentColor = isHost ? session.guestColor : session.hostColor;
  const opponentPhotoURL = isHost ? session.guestPhotoURL : session.hostPhotoURL;
  const selfScore = isHost ? session.hostScore : session.guestScore;
  const opponentScore = isHost ? session.guestScore : session.hostScore;
  const gameTitle = getGameDisplayTitle(session.gameId);

  const uniqueInvites =
    invitedSessions.length > 1
      ? invitedSessions.filter((s) => s.status === 'invited' || s.status === 'declined')
      : [session];

  if (session.status === 'invited') {
    return (
      <div
        data-testid="multiplayer-waiting-lobby"
        className="game-pop-in mx-auto w-full max-w-lg rounded-[28px] border border-white/15 bg-white/[0.08] p-6 text-center text-white backdrop-blur-xl sm:p-8 space-y-6 shadow-2xl"
      >
        <div className="flex items-center justify-center gap-4">
          <div className="flex flex-col items-center gap-1.5">
            <Avatar
              initials={session.hostInitials}
              color={session.hostColor}
              photoUrl={session.hostPhotoURL}
              size="lg"
              alt={session.hostName}
            />
            <span className="max-w-[96px] truncate text-xs font-semibold text-white/85">
              You
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#6C4CF1]/30 text-[#5CE6D9] ring-4 ring-[#6C4CF1]/15">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-white/50">
              vs
            </span>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <div className="relative">
              <Avatar
                initials={opponentInitials}
                color={opponentColor}
                photoUrl={opponentPhotoURL}
                size="lg"
                alt={opponentName}
              />
              <span
                aria-hidden="true"
                className="absolute -right-0.5 -bottom-0.5 h-4 w-4 rounded-full border-2 border-[#20183D] bg-[#FFC857] animate-pulse"
              />
            </div>
            <span className="max-w-[96px] truncate text-xs font-semibold text-[#5CE6D9]">
              {uniqueInvites.length > 1 ? `${uniqueInvites.length} friends` : opponentName}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-[#5CE6D9]/30 bg-[#22C7B8]/15 px-3 py-1 text-xs font-semibold text-[#5CE6D9]">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            Live multiplayer · {gameTitle}
          </p>
          <h2 className="font-display text-2xl font-bold sm:text-[26px]">
            {uniqueInvites.length > 1
              ? 'Waiting for a friend to join…'
              : `Waiting for ${opponentName}…`}
          </h2>
          <p className="mx-auto max-w-sm text-sm leading-relaxed text-white/75">
            {uniqueInvites.length > 1
              ? 'The first friend who taps Accept & play launches the live match right away.'
              : `As soon as ${opponentName} taps Accept & play, both screens start together in real time.`}
          </p>
        </div>

        {uniqueInvites.length > 1 && (
          <div className="space-y-2 text-left">
            {uniqueInvites.map((inv) => {
              const declined = inv.status === 'declined';
              return (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar
                      initials={inv.guestInitials}
                      color={inv.guestColor}
                      photoUrl={inv.guestPhotoURL}
                      size="sm"
                      alt={inv.guestName}
                    />
                    <span className="truncate text-sm font-semibold text-white">
                      {inv.guestName}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      declined
                        ? 'bg-[#FF6B70]/20 text-[#FF9A9E]'
                        : 'bg-[#FFC857]/20 text-[#FFD982]'
                    }`}
                  >
                    {declined ? 'Declined' : 'Invited…'}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[46px] rounded-2xl border border-white/20 bg-white/10 px-6 text-sm font-semibold text-white hover:bg-white/20 cursor-pointer"
          >
            Cancel invite
          </button>
          {onPlaySolo && (
            <button
              type="button"
              onClick={onPlaySolo}
              className="min-h-[46px] rounded-2xl bg-white/95 px-6 text-sm font-bold text-[#201C2B] hover:bg-white cursor-pointer"
            >
              Play solo instead
            </button>
          )}
        </div>
      </div>
    );
  }

  const isDeclined = session.status === 'declined';
  const endedBySelf = session.endedByUid === selfUid;

  return (
    <div
      data-testid="multiplayer-ended-lobby"
      className="game-pop-in mx-auto w-full max-w-lg rounded-[28px] border border-white/15 bg-white/[0.08] p-6 text-center text-white backdrop-blur-xl sm:p-8 space-y-5 shadow-2xl"
    >
      <span className="mx-auto inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FF6B70]/20 text-[#FF9A9E]">
        {isDeclined ? (
          <XCircle className="h-8 w-8" aria-hidden="true" />
        ) : (
          <Check className="h-8 w-8 text-[#5CE6D9]" aria-hidden="true" />
        )}
      </span>

      <div className="space-y-1.5">
        <h2 className="font-display text-2xl font-bold">
          {isDeclined
            ? `${opponentName} declined`
            : endedBySelf
              ? 'Match ended'
              : `${opponentName} left the match`}
        </h2>
        <p className="text-sm text-white/75">
          {isDeclined
            ? `No worries — invite another friend or jump into ${gameTitle} solo.`
            : 'Here are the final synced scores from your match.'}
        </p>
      </div>

      {!isDeclined && (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
            <p className="text-xs text-white/60">You</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#FFD982] tabular-nums">
              {selfScore}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
            <p className="truncate text-xs text-white/60">{opponentName}</p>
            <p className="mt-1 font-display text-2xl font-bold text-[#5CE6D9] tabular-nums">
              {opponentScore}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
        {onRematch && !isDeclined && (
          <button
            type="button"
            onClick={onRematch}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#22C7B8] px-6 text-sm font-bold text-[#112A27] hover:bg-[#3AD8C9] cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Rematch {opponentName}
          </button>
        )}
        {onPlaySolo && isDeclined && (
          <button
            type="button"
            onClick={onPlaySolo}
            className="min-h-[46px] rounded-2xl bg-[#22C7B8] px-6 text-sm font-bold text-[#112A27] hover:bg-[#3AD8C9] cursor-pointer"
          >
            Play solo
          </button>
        )}
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[46px] rounded-2xl border border-white/20 bg-white/10 px-6 text-sm font-semibold text-white hover:bg-white/20 cursor-pointer"
        >
          Back to Play
        </button>
      </div>
    </div>
  );
};

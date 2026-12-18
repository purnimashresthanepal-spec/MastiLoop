import React, { useMemo, useState } from 'react';
import { Gamepad2, Lock, Sparkles, UserCheck, Users, X } from 'lucide-react';
import { GAME_CATALOG } from '../data/seedData';
import type { GameId, Person, TwoTruthsItem, UserProfile } from '../types';
import { getGameDisplayTitle, type GameSessionRecord } from '../utils/gameSessionLogic';
import { Avatar } from './Avatar';
import { WorldQuizGame } from './games/WorldQuizGame';
import { DrawGuessGame } from './games/DrawGuessGame';
import { TwoTruthsGame } from './games/TwoTruthsGame';

interface PlayViewProps {
  activeGame: GameId | null;
  profile: UserProfile;
  people: Person[];
  friendUids: string[];
  blockedIds: string[];
  twoTruthsItems: TwoTruthsItem[];
  activeGameSession?: GameSessionRecord | null;
  pendingGameInvites?: GameSessionRecord[];
  activeFriendOpponent?: Person | null;
  selfUid?: string;
  onSelectGame: (gameId: GameId | null) => void;
  onInviteFriendToGame: (person: Person, gameId: GameId) => void;
  onAcceptGameInvite?: (session: GameSessionRecord) => void;
  onDeclineGameInvite?: (session: GameSessionRecord) => void;
  onExitGameArena: () => void;
  onQuizComplete: (badgeTitle: string, correctCount: number, total: number) => void;
  onDrawShared: (word: string) => void;
  onDrawGuessMatch?: (word: string) => void;
  onAddTwoTruths: (item: TwoTruthsItem) => void;
  onTwoTruthsGuess: (isCorrect: boolean) => void;
  onFindPlayers: () => void;
}

const CATEGORIES = ['All', 'Quiz', 'Word & Drawing', 'Party Games'] as const;

export const PlayView: React.FC<PlayViewProps> = ({
  activeGame,
  profile,
  people,
  friendUids,
  blockedIds,
  twoTruthsItems,
  activeGameSession = null,
  pendingGameInvites = [],
  activeFriendOpponent = null,
  selfUid,
  onSelectGame,
  onInviteFriendToGame,
  onAcceptGameInvite,
  onDeclineGameInvite,
  onExitGameArena,
  onQuizComplete,
  onDrawShared,
  onDrawGuessMatch,
  onAddTwoTruths,
  onTwoTruthsGuess,
  onFindPlayers,
}) => {
  const [category, setCategory] = useState<string>('All');
  const [pickerGameId, setPickerGameId] = useState<GameId | null>(null);

  const connectedFriends = useMemo(() => {
    const friendSet = new Set(friendUids);
    const blockedSet = new Set(blockedIds);
    return people
      .filter((person) => {
        const key = person.uid || person.id;
        return (person.isFriend || friendSet.has(key)) && !blockedSet.has(key);
      })
      .sort((a, b) => Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline)));
  }, [people, friendUids, blockedIds]);

  const effectiveActiveGame = activeGameSession?.gameId || activeGame;

  if (effectiveActiveGame === 'world-quiz') {
    return (
      <WorldQuizGame
        profile={profile}
        activeSession={activeGameSession}
        selfUid={selfUid}
        friendOpponent={activeFriendOpponent}
        onBack={onExitGameArena}
        onComplete={onQuizComplete}
      />
    );
  }

  if (effectiveActiveGame === 'draw-guess') {
    return (
      <DrawGuessGame
        profile={profile}
        activeSession={activeGameSession}
        selfUid={selfUid}
        friendOpponent={activeFriendOpponent}
        onBack={onExitGameArena}
        onShareSuccess={onDrawShared}
        onGuessMatch={onDrawGuessMatch}
      />
    );
  }

  if (effectiveActiveGame === 'two-truths') {
    return (
      <TwoTruthsGame
        items={twoTruthsItems}
        profile={profile}
        activeSession={activeGameSession}
        selfUid={selfUid}
        friendOpponent={activeFriendOpponent}
        onBack={onExitGameArena}
        onAddCustom={onAddTwoTruths}
        onGuessComplete={onTwoTruthsGuess}
      />
    );
  }

  const visibleGames =
    category === 'All'
      ? GAME_CATALOG
      : GAME_CATALOG.filter((g) => g.category === category);

  const pickerTitle = pickerGameId ? getGameDisplayTitle(pickerGameId) : '';

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#201C2B] sm:text-[28px]">
            Social icebreakers
          </h1>
          <p className="mt-1 text-[15px] text-[#716D7D]">
            Play full-screen animated games with your connected friends — or warm up solo anytime.
          </p>
        </div>
        <button
          type="button"
          onClick={onFindPlayers}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-4 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] whitespace-nowrap shrink-0"
        >
          <Users className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
          Find friends
        </button>
      </header>

      {/* Pending Friend Invites Banner */}
      {pendingGameInvites.length > 0 && (
        <section
          aria-label="Pending game invites"
          className="rounded-[20px] border border-[#6C4CF1]/30 bg-gradient-to-r from-[#F3F0FF] to-[#EAFBF9] p-4 space-y-3"
        >
          <p className="flex items-center gap-1.5 text-sm font-semibold text-[#201C2B]">
            <Sparkles className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
            Friend game invites waiting
          </p>
          <div className="space-y-2">
            {pendingGameInvites.map((invite) => (
              <div
                key={invite.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white bg-white/90 px-4 py-3 shadow-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    initials={invite.hostInitials}
                    color={invite.hostColor}
                    photoUrl={invite.hostPhotoURL}
                    size="sm"
                    alt={invite.hostName}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-sm text-[#201C2B]">
                      {invite.hostName} invited you to {getGameDisplayTitle(invite.gameId)}
                    </p>
                    <p className="text-xs text-[#716D7D]">Connected friend match</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onDeclineGameInvite?.(invite)}
                    className="min-h-[38px] rounded-xl border border-[#DDD7EE] px-3 text-xs font-semibold text-[#524E5E] hover:bg-[#F8F7FC]"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    onClick={() => onAcceptGameInvite?.(invite)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#6C4CF1] px-3.5 text-xs font-semibold text-white hover:bg-[#5738DB]"
                  >
                    <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Accept &amp; play
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Connected Friends Lobby */}
      <section
        aria-label="Play with connected friends"
        data-testid="connected-friends-lobby"
        className="rounded-[22px] border border-[#E7E3F3] bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#201C2B] flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-[#2BAE7B]" aria-hidden="true" />
              Play with connected friends
            </h2>
            <p className="text-sm text-[#716D7D]">
              Multiplayer invites are unlocked exclusively for your accepted friends.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-xl bg-[#F3F0FF] px-3 py-1 text-xs font-semibold text-[#6C4CF1] tabular-nums">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            {connectedFriends.length} {connectedFriends.length === 1 ? 'friend' : 'friends'} ready
          </span>
        </div>

        {connectedFriends.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DDD7EE] bg-[#FAF9FE] p-6 text-center space-y-3">
            <p className="font-display text-base font-semibold text-[#201C2B]">
              Add friends first to unlock multiplayer games together
            </p>
            <p className="mx-auto max-w-md text-sm text-[#716D7D]">
              Once a friend request is accepted, you can challenge them to full-screen World Quiz,
              Draw &amp; Guess, or Two Truths &amp; a Lie.
            </p>
            <button
              type="button"
              onClick={onFindPlayers}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[14px] bg-[#6C4CF1] px-5 text-sm font-semibold text-white hover:bg-[#5738DB]"
            >
              <Users className="h-4 w-4" aria-hidden="true" />
              Find friends
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {connectedFriends.map((friend) => (
              <div
                key={friend.uid || friend.id}
                className="flex flex-col gap-3 rounded-2xl border border-[#ECE8F6] bg-[#FAF9FE] p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    <Avatar
                      initials={friend.initials}
                      color={friend.avatarColor}
                      photoUrl={friend.photoURL}
                      size="md"
                      alt={friend.name}
                    />
                    {friend.isOnline && (
                      <span
                        aria-label="Online"
                        className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[#FAF9FE] bg-[#2BAE7B]"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-sm font-semibold text-[#201C2B]">
                      {friend.name}
                    </p>
                    <p className="truncate text-xs text-[#716D7D]">
                      {friend.regionLabel} · {friend.isOnline ? 'Online now' : 'Connected friend'}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onInviteFriendToGame(friend, 'world-quiz')}
                    className="min-h-[36px] rounded-xl bg-[#6C4CF1] px-2 text-xs font-semibold text-white hover:bg-[#5738DB] whitespace-nowrap"
                  >
                    Quiz
                  </button>
                  <button
                    type="button"
                    onClick={() => onInviteFriendToGame(friend, 'draw-guess')}
                    className="min-h-[36px] rounded-xl bg-[#22C7B8] px-2 text-xs font-semibold text-[#112A27] hover:bg-[#1BB5A7] whitespace-nowrap"
                  >
                    Draw
                  </button>
                  <button
                    type="button"
                    onClick={() => onInviteFriendToGame(friend, 'two-truths')}
                    className="min-h-[36px] rounded-xl bg-[#FF6B70] px-2 text-xs font-semibold text-white hover:bg-[#F1585D] whitespace-nowrap"
                  >
                    Truths
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Game categories">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            aria-pressed={category === cat}
            className={`min-h-[40px] rounded-xl border px-4 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
              category === cat
                ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                : 'border-[#E7E3F3] bg-white text-[#201C2B] hover:bg-[#F3F0FF]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {visibleGames.map((game) => (
          <article
            key={game.id}
            className="flex flex-col overflow-hidden rounded-[20px] border border-[#E7E3F3] bg-white transition-transform duration-200 hover:-translate-y-0.5"
          >
            <img
              src={game.imageUrl}
              alt={game.title}
              referrerPolicy="no-referrer"
              className="aspect-[4/3] w-full object-cover bg-[#F3F0FF]"
            />
            <div className="flex flex-1 flex-col p-5">
              <p className="text-sm text-[#716D7D] tabular-nums">
                {game.category} · {game.duration} · {game.players}
              </p>
              <h2 className="mt-1 font-display text-xl font-semibold text-[#201C2B]">
                {game.title}
              </h2>
              <p className="mt-2 flex-1 text-[15px] leading-relaxed text-[#716D7D]">
                {game.description}
              </p>
              <p className="mt-3 text-sm font-medium text-[#2BAE7B]">
                Full-screen animated arena · {game.voiceNote}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#F1EEF8] pt-4">
                <button
                  type="button"
                  onClick={() => setPickerGameId(game.id)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[14px] bg-[#6C4CF1] px-3 py-2 text-sm font-semibold text-white hover:bg-[#5738DB] whitespace-nowrap"
                >
                  <Gamepad2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Play friend
                </button>
                <button
                  type="button"
                  onClick={() => onSelectGame(game.id)}
                  className="min-h-[44px] rounded-[14px] border border-[#DDD7EE] bg-white px-3 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] whitespace-nowrap"
                >
                  Solo warm-up
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Friend Picker Modal */}
      {pickerGameId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#201C2B]/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="friend-picker-title"
        >
          <div className="game-pop-in w-full max-w-md rounded-[24px] border border-[#E7E3F3] bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#6C4CF1]">Connected friends only</p>
                <h2
                  id="friend-picker-title"
                  className="font-display text-xl font-semibold text-[#201C2B]"
                >
                  Invite a friend to {pickerTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPickerGameId(null)}
                aria-label="Close friend picker"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#716D7D] hover:bg-[#F3F0FF]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {connectedFriends.length === 0 ? (
              <div className="rounded-2xl bg-[#F8F7FC] p-5 text-center space-y-3">
                <p className="text-sm font-medium text-[#201C2B]">
                  You need a connected friend to send a multiplayer invite.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      const target = pickerGameId;
                      setPickerGameId(null);
                      onSelectGame(target);
                    }}
                    className="min-h-[42px] rounded-xl border border-[#DDD7EE] px-4 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF]"
                  >
                    Solo warm-up
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerGameId(null);
                      onFindPlayers();
                    }}
                    className="min-h-[42px] rounded-xl bg-[#6C4CF1] px-4 text-sm font-semibold text-white hover:bg-[#5738DB]"
                  >
                    Find friends
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {connectedFriends.map((friend) => (
                  <button
                    key={friend.uid || friend.id}
                    type="button"
                    onClick={() => {
                      const chosen = pickerGameId;
                      setPickerGameId(null);
                      onInviteFriendToGame(friend, chosen);
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#ECE8F6] bg-[#FAF9FE] px-3.5 py-3 text-left transition-colors hover:border-[#6C4CF1]/50 hover:bg-[#F3F0FF]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar
                        initials={friend.initials}
                        color={friend.avatarColor}
                        photoUrl={friend.photoURL}
                        size="sm"
                        alt={friend.name}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-sm text-[#201C2B]">
                          {friend.name}
                        </p>
                        <p className="truncate text-xs text-[#716D7D]">
                          {friend.regionLabel} · {friend.isOnline ? 'Online' : 'Friend'}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#6C4CF1] px-3 py-1.5 text-xs font-semibold text-white">
                      <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Invite
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="border-t border-[#F1EEF8] pt-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const chosen = pickerGameId;
                  setPickerGameId(null);
                  onSelectGame(chosen);
                }}
                className="text-sm font-semibold text-[#6C4CF1] hover:underline"
              >
                Or try solo warm-up
              </button>
              <button
                type="button"
                onClick={() => setPickerGameId(null)}
                className="min-h-[38px] rounded-xl px-3 text-sm font-semibold text-[#716D7D] hover:bg-[#F8F7FC]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

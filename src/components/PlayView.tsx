import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Gamepad2,
  Grid2x2,
  HelpCircle,
  ShieldAlert,
  Smile,
  SmilePlus,
  Type,
  Users,
  X,
} from 'lucide-react';
import { GAME_CATALOG } from '../data/seedData';
import { GAME_ART_IMAGES, inferGameMascotKey } from '../data/gameArtImages';
import type { GameCatalogItem, GameId, Person, TwoTruthsItem, UserProfile } from '../types';
import { getGameDisplayTitle, type GameSessionRecord } from '../utils/gameSessionLogic';
import type { ImposterRoomRecord } from '../utils/groupImposterLogic';
import {
  joinImposterRoomByCode,
  subscribeToMyImposterRooms,
} from '../services/groupImposterService';
import { Avatar } from './Avatar';
import { WorldQuizGame } from './games/WorldQuizGame';
import { DrawGuessGame } from './games/DrawGuessGame';
import { TwoTruthsGame } from './games/TwoTruthsGame';
import { WordScrambleGame } from './games/WordScrambleGame';
import { EmojiDecodeGame } from './games/EmojiDecodeGame';
import { MemoryMatchGame } from './games/MemoryMatchGame';
import { WouldYouRatherGame } from './games/WouldYouRatherGame';
import { ImposterGame } from './games/ImposterGame';
import { GroupImposterRoom } from './games/GroupImposterRoom';
import { GameCartoonMascot } from './games/GameCartoonMascot';
import { EntertainmentHub } from './EntertainmentHub';

interface PlayViewProps {
  activeGame: GameId | null;
  profile: UserProfile;
  people: Person[];
  friendUids: string[];
  blockedIds: string[];
  twoTruthsItems: TwoTruthsItem[];
  activeGameSession?: GameSessionRecord | null;
  invitedGameSessions?: GameSessionRecord[];
  pendingGameInvites?: GameSessionRecord[];
  activeFriendOpponent?: Person | null;
  selfUid?: string;
  onSelectGame: (gameId: GameId | null) => void;
  onInviteFriendToGame: (person: Person, gameId: GameId) => void;
  onInviteFriendsToGame?: (persons: Person[], gameId: GameId) => void;
  onAcceptGameInvite?: (session: GameSessionRecord) => void;
  onDeclineGameInvite?: (session: GameSessionRecord) => void;
  onExitGameArena: () => void;
  onRematchGame?: () => void;
  onPlayGameSolo?: () => void;
  onQuizComplete: (badgeTitle: string, correctCount: number, total: number) => void;
  onDrawShared: (word: string) => void;
  onDrawGuessMatch?: (word: string) => void;
  onAddTwoTruths: (item: TwoTruthsItem) => void;
  onTwoTruthsGuess: (isCorrect: boolean) => void;
  onFindPlayers: () => void;
}

const CATEGORIES = ['All', 'Quiz', 'Word & Drawing', 'Party Games', 'Quick Games'] as const;

function renderGameArtwork(game: GameCatalogItem) {
  const mascotKey = inferGameMascotKey(game.id || game.title);
  const bundledArt = GAME_ART_IMAGES[mascotKey] || game.imageUrl;

  if (bundledArt) {
    return (
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#1D1634]">
        <img
          src={bundledArt}
          alt={game.title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/65 via-black/20 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-2 bottom-1.5 drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]"
        >
          <GameCartoonMascot gameKey={mascotKey} className="h-12 w-12" />
        </div>
      </div>
    );
  }

  let gradient = 'from-[#6C4CF1] via-[#8567F5] to-[#22C7B8]';
  let IconComponent = Gamepad2;
  let badgeLabel = '✨';

  if (game.id === 'word-scramble') {
    gradient = 'from-[#F59E0B] via-[#FFC857] to-[#FF6B70]';
    IconComponent = Type;
    badgeLabel = '🔤';
  } else if (game.id === 'emoji-decode') {
    gradient = 'from-[#6C4CF1] via-[#7E5FF5] to-[#22C7B8]';
    IconComponent = SmilePlus;
    badgeLabel = '🎬';
  } else if (game.id === 'memory-match') {
    gradient = 'from-[#0D9488] via-[#22C7B8] to-[#6C4CF1]';
    IconComponent = Grid2x2;
    badgeLabel = '🃏';
  } else if (game.id === 'would-you-rather') {
    gradient = 'from-[#FF6B70] via-[#FF8589] to-[#FFC857]';
    IconComponent = HelpCircle;
    badgeLabel = '⚖️';
  }

  return (
    <div
      className={`relative flex aspect-[4/3] w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br ${gradient} p-6 text-white`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-8 -right-8 h-32 w-32 rounded-full bg-white/20 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-10 -left-8 h-36 w-36 rounded-full bg-black/15 blur-2xl"
      />
      <div className="relative flex flex-col items-center gap-2">
        <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-white/30 bg-white/20 shadow-lg backdrop-blur-sm">
          <IconComponent className="h-8 w-8 text-white" aria-hidden="true" />
        </span>
        <span className="text-2xl drop-shadow-sm" aria-hidden="true">
          {badgeLabel}
        </span>
      </div>
      <span className="absolute top-3 left-3 rounded-xl bg-black/25 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-white backdrop-blur-xs">
        New
      </span>
    </div>
  );
}

export const PlayView: React.FC<PlayViewProps> = ({
  activeGame,
  profile,
  people,
  friendUids,
  blockedIds,
  twoTruthsItems,
  activeGameSession = null,
  invitedGameSessions = [],
  pendingGameInvites = [],
  activeFriendOpponent = null,
  selfUid,
  onSelectGame,
  onInviteFriendToGame,
  onInviteFriendsToGame,
  onAcceptGameInvite,
  onDeclineGameInvite,
  onExitGameArena,
  onRematchGame,
  onPlayGameSolo,
  onQuizComplete,
  onDrawShared,
  onDrawGuessMatch,
  onAddTwoTruths,
  onTwoTruthsGuess,
  onFindPlayers,
}) => {
  const [playSection, setPlaySection] = useState<'games' | 'fun'>('games');
  const [category, setCategory] = useState<string>('All');
  const [pickerGameId, setPickerGameId] = useState<GameId | null>(null);
  const [selectedModalFriendIds, setSelectedModalFriendIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [groupImposterOpen, setGroupImposterOpen] = useState(false);
  const [activeGroupRoomId, setActiveGroupRoomId] = useState<string | null>(null);
  const [myImposterRooms, setMyImposterRooms] = useState<ImposterRoomRecord[]>([]);
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);

  useEffect(() => {
    if (!selfUid) {
      setMyImposterRooms([]);
      return;
    }
    return subscribeToMyImposterRooms(selfUid, setMyImposterRooms);
  }, [selfUid]);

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

  const dispatchMultiInvite = (persons: Person[], gameId: GameId) => {
    if (persons.length === 0) return;
    if (onInviteFriendsToGame) {
      onInviteFriendsToGame(persons, gameId);
      return;
    }
    if (persons.length === 1) {
      onInviteFriendToGame(persons[0], gameId);
      return;
    }
    persons.forEach((p) => onInviteFriendToGame(p, gameId));
  };

  const toggleFriendInSet = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string,
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleOpenGroupRoom = async (room?: ImposterRoomRecord) => {
    if (!selfUid) return;
    if (!room) {
      setActiveGroupRoomId(null);
      setGroupImposterOpen(true);
      return;
    }
    if (!room.joinedUids.includes(selfUid)) {
      setJoiningRoomId(room.id);
      try {
        await joinImposterRoomByCode({
          roomCode: room.roomCode,
          player: {
            uid: selfUid,
            name: profile.displayName || 'Player',
            initials: profile.avatarInitials || 'PL',
            color: profile.avatarColor || '#6C4CF1',
            photoURL: profile.photoURL,
          },
        });
      } catch {
        setJoiningRoomId(null);
        return;
      }
      setJoiningRoomId(null);
    }
    setActiveGroupRoomId(room.id);
    setGroupImposterOpen(true);
  };

  if (groupImposterOpen && selfUid) {
    return (
      <GroupImposterRoom
        profile={profile}
        selfUid={selfUid}
        connectedFriends={connectedFriends}
        initialRoomId={activeGroupRoomId}
        onExit={() => {
          setGroupImposterOpen(false);
          setActiveGroupRoomId(null);
        }}
        onRoundComplete={(won) => {
          onQuizComplete(won ? 'Group Imposter Winner' : 'Group Sleuth', won ? 1 : 0, 1);
        }}
      />
    );
  }

  const effectiveActiveGame = activeGameSession?.gameId || activeGame;

  if (effectiveActiveGame === 'world-quiz') {
    return (
      <WorldQuizGame
        profile={profile}
        activeSession={activeGameSession}
        invitedSessions={invitedGameSessions}
        selfUid={selfUid}
        friendOpponent={activeFriendOpponent}
        onBack={onExitGameArena}
        onRematch={onRematchGame}
        onPlaySolo={onPlayGameSolo}
        onComplete={onQuizComplete}
      />
    );
  }

  if (effectiveActiveGame === 'draw-guess') {
    return (
      <DrawGuessGame
        profile={profile}
        activeSession={activeGameSession}
        invitedSessions={invitedGameSessions}
        selfUid={selfUid}
        friendOpponent={activeFriendOpponent}
        onBack={onExitGameArena}
        onRematch={onRematchGame}
        onPlaySolo={onPlayGameSolo}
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
        invitedSessions={invitedGameSessions}
        selfUid={selfUid}
        friendOpponent={activeFriendOpponent}
        onBack={onExitGameArena}
        onRematch={onRematchGame}
        onPlaySolo={onPlayGameSolo}
        onAddCustom={onAddTwoTruths}
        onGuessComplete={onTwoTruthsGuess}
      />
    );
  }

  if (effectiveActiveGame === 'word-scramble') {
    return (
      <WordScrambleGame
        profile={profile}
        activeSession={activeGameSession}
        invitedSessions={invitedGameSessions}
        selfUid={selfUid}
        friendOpponent={activeFriendOpponent}
        onBack={onExitGameArena}
        onRematch={onRematchGame}
        onPlaySolo={onPlayGameSolo}
        onComplete={onQuizComplete}
      />
    );
  }

  if (effectiveActiveGame === 'emoji-decode') {
    return (
      <EmojiDecodeGame
        profile={profile}
        activeSession={activeGameSession}
        invitedSessions={invitedGameSessions}
        selfUid={selfUid}
        friendOpponent={activeFriendOpponent}
        onBack={onExitGameArena}
        onRematch={onRematchGame}
        onPlaySolo={onPlayGameSolo}
        onComplete={onQuizComplete}
      />
    );
  }

  if (effectiveActiveGame === 'memory-match') {
    return (
      <MemoryMatchGame
        profile={profile}
        activeSession={activeGameSession}
        invitedSessions={invitedGameSessions}
        selfUid={selfUid}
        friendOpponent={activeFriendOpponent}
        onBack={onExitGameArena}
        onRematch={onRematchGame}
        onPlaySolo={onPlayGameSolo}
        onComplete={onQuizComplete}
      />
    );
  }

  if (effectiveActiveGame === 'would-you-rather') {
    return (
      <WouldYouRatherGame
        profile={profile}
        activeSession={activeGameSession}
        invitedSessions={invitedGameSessions}
        selfUid={selfUid}
        friendOpponent={activeFriendOpponent}
        onBack={onExitGameArena}
        onRematch={onRematchGame}
        onPlaySolo={onPlayGameSolo}
        onComplete={onQuizComplete}
      />
    );
  }

  if (effectiveActiveGame === 'imposter-game') {
    return (
      <ImposterGame
        profile={profile}
        activeSession={activeGameSession}
        invitedSessions={invitedGameSessions}
        selfUid={selfUid}
        friendOpponent={activeFriendOpponent}
        onBack={onExitGameArena}
        onRematch={onRematchGame}
        onPlaySolo={onPlayGameSolo}
        onComplete={onQuizComplete}
      />
    );
  }

  const visibleGames =
    category === 'All'
      ? GAME_CATALOG
      : GAME_CATALOG.filter((g) => g.category === category);

  const pickerTitle = pickerGameId ? getGameDisplayTitle(pickerGameId) : '';
  const selectedModalFriends = connectedFriends.filter((f) =>
    selectedModalFriendIds.has(f.uid || f.id),
  );
  const allModalSelected =
    connectedFriends.length > 0 && selectedModalFriends.length === connectedFriends.length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#201C2B] sm:text-[28px]">
            {playSection === 'games' ? 'Social icebreakers' : 'Fun Hub'}
          </h1>
          <p className="mt-1 text-[15px] text-[#716D7D]">
            {playSection === 'games'
              ? 'Select one or multiple friends for animated games — or jump in solo anytime.'
              : 'Spin the wheel, drop party sound effects, vibe to chill beats, and roll dice together.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-[14px] border border-[#E7E3F3] bg-white p-1">
            <button
              type="button"
              onClick={() => setPlaySection('games')}
              aria-pressed={playSection === 'games'}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                playSection === 'games'
                  ? 'bg-[#6C4CF1] text-white'
                  : 'text-[#524E5E] hover:bg-[#F3F0FF]'
              }`}
            >
              <Gamepad2 className="h-4 w-4" aria-hidden="true" />
              Games
            </button>
            <button
              type="button"
              onClick={() => setPlaySection('fun')}
              aria-pressed={playSection === 'fun'}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                playSection === 'fun'
                  ? 'bg-[#6C4CF1] text-white'
                  : 'text-[#524E5E] hover:bg-[#F3F0FF]'
              }`}
            >
              <Smile className="h-4 w-4" aria-hidden="true" />
              Fun Hub
            </button>
          </div>
          <button
            type="button"
            onClick={onFindPlayers}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[14px] border border-[#DDD7EE] bg-white px-4 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] whitespace-nowrap shrink-0"
          >
            <Users className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
            Find friends
          </button>
        </div>
      </header>

      {playSection === 'fun' ? (
        <EntertainmentHub userName={profile.displayName} />
      ) : (
        <>

      {/* Pending Friend Invites Banner */}
      {pendingGameInvites.length > 0 && (
        <section
          aria-label="Pending game invites"
          className="rounded-[20px] border border-[#6C4CF1]/30 bg-gradient-to-r from-[#F3F0FF] to-[#EAFBF9] p-4 space-y-3"
        >
          <p className="text-sm font-semibold text-[#201C2B]">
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

      {/* Live Group Imposter Rooms / Invites Banner */}
      {myImposterRooms.length > 0 && (
        <section
          aria-label="Group Imposter rooms"
          className="rounded-[20px] border border-[#FF6B70]/35 bg-gradient-to-r from-[#FFF0F0] to-[#F3F0FF] p-4 space-y-3"
        >
          <p className="text-sm font-semibold text-[#201C2B] flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[#D93D43]" aria-hidden="true" />
            Group Imposter rooms (3–8 players)
          </p>
          <div className="space-y-2">
            {myImposterRooms.map((room) => {
              const joined = Boolean(selfUid && room.joinedUids.includes(selfUid));
              return (
                <div
                  key={room.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white bg-white/90 px-4 py-3 shadow-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-sm text-[#201C2B]">
                      {room.hostName}&apos;s Imposter Room · Code{' '}
                      <span className="font-mono text-[#6C4CF1]">{room.roomCode}</span>
                    </p>
                    <p className="text-xs text-[#716D7D]">
                      {room.joinedUids.length}/{room.maxPlayers} players ·{' '}
                      {room.status === 'lobby' ? 'Waiting in lobby' : `Round ${room.roundNumber} live`}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={joiningRoomId === room.id}
                    onClick={() => void handleOpenGroupRoom(room)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#FF6B70] px-4 text-xs font-bold text-white hover:bg-[#F1585D] disabled:opacity-50"
                  >
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {joiningRoomId === room.id
                      ? 'Joining…'
                      : joined
                        ? 'Open room'
                        : 'Join room'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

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
            {renderGameArtwork(game)}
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
              {game.id === 'imposter-game' && selfUid ? (
                <div className="mt-4 space-y-2 border-t border-[#F1EEF8] pt-4">
                  <button
                    type="button"
                    onClick={() => void handleOpenGroupRoom()}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#FF6B70] px-3 py-2 text-sm font-bold text-white hover:bg-[#F1585D] whitespace-nowrap"
                  >
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Group Room (3–8 Friends)
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedModalFriendIds(new Set());
                        setPickerGameId(game.id);
                      }}
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[12px] bg-[#6C4CF1] px-3 py-2 text-xs font-semibold text-white hover:bg-[#5738DB] whitespace-nowrap"
                    >
                      <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      1v1 Duel
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectGame(game.id)}
                      className="min-h-[40px] rounded-[12px] border border-[#DDD7EE] bg-white px-3 py-2 text-xs font-semibold text-[#201C2B] hover:bg-[#F3F0FF] whitespace-nowrap"
                    >
                      Solo cases
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-2 gap-2 border-t border-[#F1EEF8] pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedModalFriendIds(new Set());
                      setPickerGameId(game.id);
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[14px] bg-[#6C4CF1] px-3 py-2 text-sm font-semibold text-white hover:bg-[#5738DB] whitespace-nowrap"
                  >
                    <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Invite friends
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectGame(game.id)}
                    className="min-h-[44px] rounded-[14px] border border-[#DDD7EE] bg-white px-3 py-2 text-sm font-semibold text-[#201C2B] hover:bg-[#F3F0FF] whitespace-nowrap"
                  >
                    Solo warm-up
                  </button>
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
        </>
      )}

      {/* Multi-Friend Picker Modal for a Chosen Game */}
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
                <p className="text-xs font-semibold text-[#6C4CF1]">Select one or more friends</p>
                <h2
                  id="friend-picker-title"
                  className="font-display text-xl font-semibold text-[#201C2B]"
                >
                  Invite friends to {pickerTitle}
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
                  You need a connected friend to send multiplayer invites.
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
              <>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#716D7D]">
                    {selectedModalFriends.length} selected
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedModalFriendIds(
                          allModalSelected
                            ? new Set()
                            : new Set(connectedFriends.map((f) => f.uid || f.id)),
                        )
                      }
                      className="font-semibold text-[#6C4CF1] hover:underline"
                    >
                      {allModalSelected ? 'Clear all' : 'Select all'}
                    </button>
                  </div>
                </div>

                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {connectedFriends.map((friend) => {
                    const key = friend.uid || friend.id;
                    const checked = selectedModalFriendIds.has(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() => toggleFriendInSet(setSelectedModalFriendIds, key)}
                        className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors ${
                          checked
                            ? 'border-[#6C4CF1] bg-[#F3F0FF]'
                            : 'border-[#ECE8F6] bg-[#FAF9FE] hover:border-[#6C4CF1]/40 hover:bg-[#F3F0FF]/60'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${
                              checked
                                ? 'border-[#6C4CF1] bg-[#6C4CF1] text-white'
                                : 'border-[#CFC8E6] bg-white text-transparent'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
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
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={selectedModalFriends.length === 0}
                  onClick={() => {
                    const chosenGame = pickerGameId;
                    const chosenFriends = [...selectedModalFriends];
                    setPickerGameId(null);
                    setSelectedModalFriendIds(new Set());
                    dispatchMultiInvite(chosenFriends, chosenGame);
                  }}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[#6C4CF1] px-4 text-sm font-bold text-white hover:bg-[#5738DB] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                  {selectedModalFriends.length === 0
                    ? 'Select friends to invite'
                    : `Invite selected (${selectedModalFriends.length})`}
                </button>
              </>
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

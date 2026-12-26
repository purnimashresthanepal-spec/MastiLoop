import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Eye,
  EyeOff,
  LogIn,
  MessageCircle,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
  Vote,
  X,
} from 'lucide-react';
import {
  IMPOSTER_WORD_CATEGORIES,
  type ImposterWordCategory,
} from '../../data/imposterWordPacks';
import type { Person, UserProfile } from '../../types';
import {
  IMPOSTER_ROOM_LIMITS,
  normalizeImposterRoomCode,
  tallyImposterVotes,
  type ImposterClueRecord,
  type ImposterPlayerRecord,
  type ImposterRoomMessage,
  type ImposterRoomRecord,
  type ImposterSecretCard,
  type ImposterVoteRecord,
} from '../../utils/groupImposterLogic';
import {
  advanceImposterPhase,
  createImposterRoom,
  inviteFriendsToImposterRoom,
  joinImposterRoomByCode,
  leaveImposterRoom,
  revealImposterResults,
  sendImposterRoomMessage,
  startImposterRound,
  submitImposterClue,
  submitImposterVote,
  subscribeToImposterClues,
  subscribeToImposterMessages,
  subscribeToImposterPlayers,
  subscribeToImposterRoom,
  subscribeToImposterSecret,
  subscribeToImposterVotes,
  updateImposterRoomSettings,
} from '../../services/groupImposterService';
import {
  playCardFlipSound,
  playGameWinSound,
  playQuizCorrectSound,
  playQuizWrongSound,
  playTapSound,
} from '../../utils/soundEffects';
import { Avatar } from '../Avatar';
import { AnimatedSuspectAvatar } from './AnimatedSuspectAvatar';
import { GameArenaShell } from './GameArenaShell';

interface GroupImposterRoomProps {
  profile: UserProfile;
  selfUid: string;
  connectedFriends: Person[];
  initialRoomId?: string | null;
  onExit: () => void;
  onRoundComplete?: (won: boolean) => void;
}

export const GroupImposterRoom: React.FC<GroupImposterRoomProps> = ({
  profile,
  selfUid,
  connectedFriends,
  initialRoomId = null,
  onExit,
  onRoundComplete,
}) => {
  const [roomId, setRoomId] = useState<string | null>(initialRoomId);
  const [room, setRoom] = useState<ImposterRoomRecord | null>(null);
  const [players, setPlayers] = useState<ImposterPlayerRecord[]>([]);
  const [secret, setSecret] = useState<ImposterSecretCard | null>(null);
  const [clues, setClues] = useState<ImposterClueRecord[]>([]);
  const [votes, setVotes] = useState<ImposterVoteRecord[]>([]);
  const [messages, setMessages] = useState<ImposterRoomMessage[]>([]);

  // Entry / create state
  const [createCategory, setCreateCategory] = useState<ImposterWordCategory>('All');
  const [createHintEnabled, setCreateHintEnabled] = useState(true);
  const [selectedInviteIds, setSelectedInviteIds] = useState<Set<string>>(() => new Set());
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // In-game state
  const [copiedCode, setCopiedCode] = useState(false);
  const [roleRevealed, setRoleRevealed] = useState(true);
  const [clueDraft, setClueDraft] = useState('');
  const [chatDraft, setChatDraft] = useState('');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [modalInviteIds, setModalInviteIds] = useState<Set<string>>(() => new Set());
  const lastCelebratedRoundRef = useRef<number>(0);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setRoomId(initialRoomId);
  }, [initialRoomId]);

  useEffect(() => {
    if (!roomId) {
      setRoom(null);
      setPlayers([]);
      setSecret(null);
      setClues([]);
      setVotes([]);
      setMessages([]);
      return;
    }
    const unsubRoom = subscribeToImposterRoom(roomId, setRoom);
    const unsubPlayers = subscribeToImposterPlayers(roomId, setPlayers);
    const unsubMsgs = subscribeToImposterMessages(roomId, setMessages);
    return () => {
      unsubRoom();
      unsubPlayers();
      unsubMsgs();
    };
  }, [roomId]);

  const roundNumber = room?.roundNumber ?? 0;

  useEffect(() => {
    if (!roomId || roundNumber <= 0) {
      setSecret(null);
      setClues([]);
      setVotes([]);
      return;
    }
    const unsubSecret = subscribeToImposterSecret(roomId, roundNumber, selfUid, setSecret);
    const unsubClues = subscribeToImposterClues(roomId, roundNumber, setClues);
    const unsubVotes = subscribeToImposterVotes(roomId, roundNumber, setVotes);
    return () => {
      unsubSecret();
      unsubClues();
      unsubVotes();
    };
  }, [roomId, roundNumber, selfUid]);

  // Reset per-round local inputs when round changes
  useEffect(() => {
    if (roundNumber > 0) {
      setClueDraft('');
      setRoleRevealed(true);
    }
  }, [roundNumber]);

  // Play reveal sound once per round
  useEffect(() => {
    if (room?.status === 'results' && room.roundNumber > 0 && lastCelebratedRoundRef.current !== room.roundNumber) {
      lastCelebratedRoundRef.current = room.roundNumber;
      const isImposter = room.revealImposterUid === selfUid;
      const didWin =
        (isImposter && room.revealWinner === 'imposter') ||
        (!isImposter && room.revealWinner === 'crew');
      if (didWin) {
        playGameWinSound();
      } else {
        playQuizWrongSound();
      }
      onRoundComplete?.(didWin);
    }
  }, [room?.status, room?.roundNumber, room?.revealImposterUid, room?.revealWinner, selfUid, onRoundComplete]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const selfPlayerDoc = players.find((p) => p.uid === selfUid);
  const selfHud = {
    name: profile.displayName || 'You',
    initials: profile.avatarInitials || 'YO',
    color: profile.avatarColor || '#6C4CF1',
    photoURL: profile.photoURL,
    score: selfPlayerDoc?.score ?? 0,
    label: 'You',
  };

  const isHost = Boolean(room && room.hostUid === selfUid);
  const myClue = clues.find((c) => c.uid === selfUid) || null;
  const myVote = votes.find((v) => v.voterUid === selfUid) || null;
  const playerMap = useMemo(() => {
    const map = new Map<string, ImposterPlayerRecord>();
    for (const p of players) map.set(p.uid, p);
    return map;
  }, [players]);

  const roomProfileInput = {
    uid: selfUid,
    name: profile.displayName || 'Player',
    initials: profile.avatarInitials || 'PL',
    color: profile.avatarColor || '#6C4CF1',
    photoURL: profile.photoURL,
  };

  const handleCreateRoom = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const created = await createImposterRoom({
        host: roomProfileInput,
        invitedUids: Array.from(selectedInviteIds),
        category: createCategory,
        imposterHintEnabled: createHintEnabled,
      });
      playCardFlipSound();
      setRoom(created);
      setRoomId(created.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = normalizeImposterRoomCode(joinCodeInput);
    if (cleaned.length !== 6) {
      setErrorMsg('Enter the 6-character room code shared by your friend.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const joined = await joinImposterRoomByCode({
        roomCode: cleaned,
        player: roomProfileInput,
      });
      playQuizCorrectSound();
      setRoom(joined);
      setRoomId(joined.id);
      setJoinCodeInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.roomCode);
    } catch {
      // Fallback ignored in restricted iframe
    }
    playTapSound();
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleLeaveAndExit = async () => {
    if (room && room.status === 'lobby' && !isHost) {
      await leaveImposterRoom({ room, uid: selfUid }).catch(() => {});
    }
    onExit();
  };

  const handleStartRound = async () => {
    if (!room) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await startImposterRound(room);
      playCardFlipSound();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start round.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitClue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !clueDraft.trim() || myClue) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await submitImposterClue({
        roomId: room.id,
        roundNumber: room.roundNumber,
        uid: selfUid,
        name: profile.displayName || 'Player',
        text: clueDraft,
      });
      playTapSound();
      setClueDraft('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send clue.');
    } finally {
      setBusy(false);
    }
  };

  const handleVote = async (targetUid: string) => {
    if (!room || myVote) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await submitImposterVote({
        roomId: room.id,
        roundNumber: room.roundNumber,
        voterUid: selfUid,
        targetUid,
      });
      playTapSound();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit vote.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !chatDraft.trim()) return;
    const text = chatDraft;
    setChatDraft('');
    try {
      await sendImposterRoomMessage({
        roomId: room.id,
        senderUid: selfUid,
        senderName: profile.displayName || 'Player',
        senderInitials: profile.avatarInitials || 'PL',
        senderColor: profile.avatarColor || '#6C4CF1',
        text,
      });
    } catch {
      setChatDraft(text);
    }
  };

  const handleRevealResults = async () => {
    if (!room) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await revealImposterResults(room);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not reveal results.');
    } finally {
      setBusy(false);
    }
  };

  const handleInviteMore = async () => {
    if (!room || modalInviteIds.size === 0) {
      setShowInviteModal(false);
      return;
    }
    setBusy(true);
    try {
      await inviteFriendsToImposterRoom({
        room,
        friendUids: Array.from(modalInviteIds),
      });
      playQuizCorrectSound();
      setShowInviteModal(false);
      setModalInviteIds(new Set());
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send invites.');
    } finally {
      setBusy(false);
    }
  };

  const subtitle = room
    ? `Room ${room.roomCode} · ${room.joinedUids.length}/${room.maxPlayers} players${room.roundNumber > 0 ? ` · Round ${room.roundNumber}` : ''}`
    : '3–8 friends · 1 secret imposter';

  // Entry screen: Create or Join
  if (!roomId || (!room && !busy && errorMsg)) {
    return (
      <GameArenaShell
        title="Group Imposter"
        subtitle={subtitle}
        accent="coral"
        selfPlayer={selfHud}
        onExit={onExit}
      >
        <div className="mx-auto w-full max-w-3xl space-y-5">
          {errorMsg && (
            <div className="rounded-2xl border border-[#FF6B70]/50 bg-[#FF6B70]/20 px-4 py-3 text-sm font-medium text-[#FFD0D2]">
              {errorMsg}
            </div>
          )}

          {/* Join by Code */}
          <form
            onSubmit={handleJoinByCode}
            className="rounded-[26px] border border-white/15 bg-white/[0.08] p-5 text-white backdrop-blur-xl sm:p-6 space-y-3"
          >
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              <LogIn className="h-5 w-5 text-[#5CE6D9]" aria-hidden="true" />
              Join a friend&apos;s room
            </h2>
            <p className="text-sm text-white/75">
              Enter the 6-character code your friend shared to jump straight in together.
            </p>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(normalizeImposterRoomCode(e.target.value))}
                placeholder="e.g. A7K9PX"
                maxLength={6}
                aria-label="Room code"
                className="min-h-[48px] flex-1 rounded-2xl border border-white/20 bg-black/25 px-4 font-mono text-lg font-bold uppercase tracking-[0.25em] text-white placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-white/45 focus:border-[#5CE6D9] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || joinCodeInput.length < 6}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#22C7B8] px-6 text-sm font-bold text-[#112A27] hover:bg-[#1BB5A7] disabled:opacity-45 cursor-pointer"
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                Join room
              </button>
            </div>
          </form>

          {/* Create Room */}
          <div className="rounded-[26px] border border-[#FF6B70]/35 bg-gradient-to-br from-[#2B1538]/90 via-[#1E1438]/90 to-[#141736]/90 p-5 text-white shadow-2xl backdrop-blur-xl sm:p-6 space-y-5">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FF6B70]/25 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#FFB2B5]">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                3–8 Players Live
              </span>
              <h2 className="mt-2 font-display text-2xl font-bold">Create a Group Room</h2>
              <p className="mt-1 text-sm text-white/75">
                Everyone gets the same secret word except 1 friend who is secretly the Imposter.
                Drop clues, discuss live, and vote them out!
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-white/65">
                Word category
              </p>
              <div className="flex flex-wrap gap-2">
                {IMPOSTER_WORD_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setCreateCategory(cat);
                    }}
                    className={`min-h-[38px] rounded-xl border px-3.5 text-xs font-bold transition-colors cursor-pointer ${
                      createCategory === cat
                        ? 'border-[#FF6B70] bg-[#FF6B70] text-white'
                        : 'border-white/15 bg-white/10 text-white/80 hover:bg-white/20'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-white/12 bg-black/20 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-white">Give Imposter a subtle hint</p>
                <p className="text-xs text-white/65">Makes rounds closer and funnier for 4–5 friends</p>
              </div>
              <input
                type="checkbox"
                checked={createHintEnabled}
                onChange={(e) => setCreateHintEnabled(e.target.checked)}
                className="h-5 w-5 accent-[#FF6B70]"
              />
            </label>

            {connectedFriends.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-white/65">
                  Invite friends right away ({selectedInviteIds.size} selected)
                </p>
                <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {connectedFriends.map((friend) => {
                    const key = friend.uid || friend.id;
                    const checked = selectedInviteIds.has(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setSelectedInviteIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(key)) next.delete(key);
                            else next.add(key);
                            return next;
                          });
                        }}
                        className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                          checked
                            ? 'border-[#5CE6D9] bg-[#22C7B8]/20'
                            : 'border-white/12 bg-white/[0.06] hover:bg-white/10'
                        }`}
                      >
                        <span
                          className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            checked
                              ? 'border-[#5CE6D9] bg-[#22C7B8] text-[#112A27]'
                              : 'border-white/35 bg-transparent text-transparent'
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
                        <span className="truncate text-sm font-semibold">{friend.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={handleCreateRoom}
              className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#FF6B70] px-6 text-base font-bold text-white shadow-lg hover:bg-[#F1585D] disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-5 w-5" aria-hidden="true" />
              {busy ? 'Creating room…' : 'Create Group Room'}
            </button>
          </div>
        </div>
      </GameArenaShell>
    );
  }

  if (!room) {
    return (
      <GameArenaShell
        title="Group Imposter"
        subtitle="Connecting to room…"
        accent="coral"
        selfPlayer={selfHud}
        onExit={onExit}
      >
        <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-[26px] border border-white/15 bg-white/[0.08] p-8 text-center text-white">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-[#FF6B70]" />
          <p className="mt-4 text-sm font-semibold">Joining your group room…</p>
        </div>
      </GameArenaShell>
    );
  }

  if (room.status === 'ended') {
    return (
      <GameArenaShell
        title="Group Imposter"
        subtitle={`Room ${room.roomCode} ended`}
        accent="coral"
        selfPlayer={selfHud}
        onExit={onExit}
      >
        <div className="mx-auto max-w-md rounded-[26px] border border-white/15 bg-white/[0.08] p-8 text-center text-white space-y-4">
          <h2 className="font-display text-2xl font-bold">Room closed</h2>
          <p className="text-sm text-white/75">The host ended this Group Imposter session.</p>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[46px] rounded-2xl bg-[#FF6B70] px-6 text-sm font-bold text-white hover:bg-[#F1585D]"
          >
            Back to Play
          </button>
        </div>
      </GameArenaShell>
    );
  }

  const joinedCount = room.joinedUids.length;
  const needMore = Math.max(0, IMPOSTER_ROOM_LIMITS.MIN_PLAYERS - joinedCount);
  const allCluesIn = joinedCount > 0 && clues.length >= joinedCount;
  const allVotesIn = joinedCount > 0 && votes.length >= joinedCount;
  const realImposter = room.revealImposterUid ? playerMap.get(room.revealImposterUid) : null;
  const ejectedPlayer =
    room.revealEjectedUid && room.revealEjectedUid !== 'none'
      ? playerMap.get(room.revealEjectedUid)
      : null;
  const voteBreakdown =
    room.status === 'results' && room.revealImposterUid
      ? tallyImposterVotes(votes, room.revealImposterUid)
      : null;

  return (
    <GameArenaShell
      title="Group Imposter"
      subtitle={subtitle}
      accent="coral"
      selfPlayer={selfHud}
      progressCurrent={
        room.status === 'lobby'
          ? 0
          : room.status === 'clues'
            ? 1
            : room.status === 'discussion'
              ? 2
              : room.status === 'voting'
                ? 3
                : 4
      }
      progressTotal={4}
      onExit={handleLeaveAndExit}
    >
      <div className="mx-auto w-full max-w-4xl space-y-4">
        {errorMsg && (
          <div className="rounded-2xl border border-[#FF6B70]/50 bg-[#FF6B70]/20 px-4 py-3 text-sm font-medium text-[#FFD0D2]">
            {errorMsg}
          </div>
        )}

        {/* LOBBY */}
        {room.status === 'lobby' && (
          <div className="space-y-4">
            <div className="rounded-[26px] border border-[#FF6B70]/35 bg-gradient-to-br from-[#2B1538]/90 via-[#1E1438]/90 to-[#141736]/90 p-5 text-white shadow-2xl sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#FF9A9E]">
                    Share this room code with friends
                  </p>
                  <div className="mt-1 flex items-center gap-3">
                    <span className="font-mono text-3xl font-extrabold tracking-[0.22em] text-white sm:text-4xl">
                      {room.roomCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="h-4 w-4 text-[#5BE3AB]" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" aria-hidden="true" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => {
                      setModalInviteIds(new Set());
                      setShowInviteModal(true);
                    }}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#22C7B8] px-4 text-sm font-bold text-[#112A27] hover:bg-[#1BB5A7] cursor-pointer"
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    Invite friends
                  </button>
                )}
              </div>
            </div>

            {/* Players Grid */}
            <section className="rounded-[24px] border border-white/15 bg-white/[0.07] p-5 text-white backdrop-blur-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold flex items-center gap-2">
                  <Users className="h-5 w-5 text-[#5CE6D9]" aria-hidden="true" />
                  Players ({joinedCount}/{room.maxPlayers})
                </h2>
                <span className="text-xs text-white/70">
                  {needMore > 0
                    ? `Waiting for ${needMore} more player${needMore === 1 ? '' : 's'} to start`
                    : 'Ready to start!'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {players.map((p) => (
                  <div
                    key={p.uid}
                    className="flex flex-col items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.08] p-3.5 text-center"
                  >
                    <div className="relative">
                      <Avatar
                        initials={p.initials}
                        color={p.color}
                        photoUrl={p.photoURL}
                        size="md"
                        alt={p.name}
                      />
                      {p.uid === room.hostUid && (
                        <span
                          title="Host"
                          className="absolute -right-1 -top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#FFC857] text-[#201C2B]"
                        >
                          <Crown className="h-3 w-3" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <div className="flex max-w-full items-center justify-center gap-1.5">
                      <AnimatedSuspectAvatar
                        seed={`${room.id}:${p.uid}`}
                        name={p.name}
                        color={p.color}
                        size="xs"
                        mood="neutral"
                      />
                      <p className="truncate text-sm font-bold">{p.name}</p>
                    </div>
                    <p className="text-[11px] text-white/60 tabular-nums">{p.score} pts</p>
                  </div>
                ))}
                {Array.from({ length: Math.max(0, 5 - players.length) }).map((_, i) => (
                  <div
                    key={`empty-${i}`}
                    className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-3.5 text-center text-xs text-white/40"
                  >
                    Open slot
                  </div>
                ))}
              </div>

              {isHost ? (
                <div className="space-y-3 border-t border-white/10 pt-4">
                  <div className="flex flex-wrap gap-1.5">
                    {IMPOSTER_WORD_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => updateImposterRoomSettings({ roomId: room.id, category: cat })}
                        className={`min-h-[34px] rounded-lg border px-3 text-xs font-bold cursor-pointer ${
                          room.category === cat
                            ? 'border-[#FF6B70] bg-[#FF6B70] text-white'
                            : 'border-white/15 bg-white/10 text-white/75 hover:bg-white/20'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-white/80">
                      <input
                        type="checkbox"
                        checked={room.imposterHintEnabled}
                        onChange={(e) =>
                          updateImposterRoomSettings({
                            roomId: room.id,
                            imposterHintEnabled: e.target.checked,
                          })
                        }
                        className="h-4 w-4 accent-[#FF6B70]"
                      />
                      Imposter gets a subtle hint
                    </label>
                    <button
                      type="button"
                      disabled={busy || joinedCount < IMPOSTER_ROOM_LIMITS.MIN_PLAYERS}
                      onClick={handleStartRound}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#FF6B70] px-6 text-sm font-bold text-white shadow-lg hover:bg-[#F1585D] disabled:opacity-45 cursor-pointer"
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      {needMore > 0
                        ? `Need ${needMore} more`
                        : 'Start Round'}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="border-t border-white/10 pt-3 text-center text-sm text-white/75">
                  Waiting for <span className="font-bold text-white">{room.hostName}</span> to start the round…
                </p>
              )}
            </section>
          </div>
        )}

        {/* SECRET ROLE CARD (shown during clues, discussion, voting) */}
        {(room.status === 'clues' || room.status === 'discussion' || room.status === 'voting') && (
          <section
            className={`game-pop-in rounded-[24px] border p-5 text-white shadow-xl backdrop-blur-xl ${
              roleRevealed
                ? secret?.role === 'imposter'
                  ? 'border-[#FF6B70] bg-gradient-to-br from-[#4D1724]/90 to-[#2B1538]/90'
                  : 'border-[#5CE6D9]/60 bg-gradient-to-br from-[#13383B]/90 to-[#1E1438]/90'
                : 'border-white/15 bg-white/[0.08]'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-white/70">
                  Your private card — keep it secret!
                </p>
                {roleRevealed ? (
                  secret ? (
                    secret.role === 'imposter' ? (
                      <div className="mt-1">
                        <p className="font-display text-2xl font-extrabold text-[#FF9A9E]">
                          YOU ARE THE IMPOSTER
                        </p>
                        <p className="mt-0.5 text-sm text-white/85">
                          Hint: <span className="font-semibold text-[#FFD982]">{secret.hint}</span>
                        </p>
                      </div>
                    ) : (
                      <div className="mt-1">
                        <p className="font-display text-2xl font-extrabold text-[#5CE6D9]">
                          Secret word: {secret.word}
                        </p>
                        <p className="mt-0.5 text-xs text-white/75">
                          Category: {secret.hint} · Give a clever clue without making it too obvious!
                        </p>
                      </div>
                    )
                  ) : (
                    <p className="mt-1 text-sm text-white/75">Dealing your secret card…</p>
                  )
                ) : (
                  <p className="mt-1 font-display text-lg font-bold text-white/70">
                    Card hidden (tap Eye to peek)
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setRoleRevealed((v) => !v);
                }}
                aria-label={roleRevealed ? 'Hide secret card' : 'Show secret card'}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                {roleRevealed ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </section>
        )}

        {/* PHASE: CLUES */}
        {room.status === 'clues' && (
          <section className="rounded-[24px] border border-white/15 bg-white/[0.07] p-5 text-white backdrop-blur-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold">
                Step 1 · Drop your 1-line clue ({clues.length}/{joinedCount})
              </h2>
              {isHost && (
                <button
                  type="button"
                  onClick={() => advanceImposterPhase({ roomId: room.id, nextStatus: 'discussion' })}
                  className={`min-h-[38px] rounded-xl px-4 text-xs font-bold cursor-pointer ${
                    allCluesIn
                      ? 'bg-[#22C7B8] text-[#112A27] hover:bg-[#1BB5A7]'
                      : 'border border-white/20 bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  Start discussion →
                </button>
              )}
            </div>

            {!myClue ? (
              <form onSubmit={handleSubmitClue} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={clueDraft}
                  onChange={(e) => setClueDraft(e.target.value)}
                  placeholder={
                    secret?.role === 'imposter'
                      ? 'Bluff a believable clue…'
                      : 'Write a short clue (don’t say the word!)…'
                  }
                  maxLength={IMPOSTER_ROOM_LIMITS.MAX_CLUE_LENGTH}
                  className="min-h-[46px] flex-1 rounded-xl border border-white/20 bg-black/25 px-4 text-sm text-white placeholder:text-white/45 focus:border-[#5CE6D9] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !clueDraft.trim()}
                  className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#FF6B70] px-5 text-sm font-bold text-white hover:bg-[#F1585D] disabled:opacity-45 cursor-pointer"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Submit clue
                </button>
              </form>
            ) : (
              <div className="rounded-xl border border-[#5BE3AB]/40 bg-[#2BAE7B]/20 px-4 py-2.5 text-sm font-semibold text-[#A7F3D0]">
                Your clue is locked: &ldquo;{myClue.text}&rdquo;
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {players.map((p) => {
                const c = clues.find((item) => item.uid === p.uid);
                return (
                  <div
                    key={p.uid}
                    className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 ${
                      c ? 'border-[#5CE6D9]/35 bg-white/[0.09]' : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <Avatar initials={p.initials} color={p.color} photoUrl={p.photoURL} size="sm" alt={p.name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <AnimatedSuspectAvatar
                          seed={`${room.id}:${p.uid}`}
                          name={p.name}
                          color={p.color}
                          size="xs"
                          mood={c ? 'cleared' : 'suspicious'}
                        />
                        <p className="truncate text-xs font-bold text-white/80">{p.name}</p>
                      </div>
                      <p className={`text-sm ${c ? 'font-semibold text-white' : 'text-white/45 italic'}`}>
                        {c ? `“${c.text}”` : 'Thinking of a clue…'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* PHASE: DISCUSSION */}
        {room.status === 'discussion' && (
          <div className="space-y-4">
            <section className="rounded-[24px] border border-white/15 bg-white/[0.07] p-5 text-white backdrop-blur-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold">
                  Step 2 · Compare clues &amp; spot the bluff
                </h2>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => advanceImposterPhase({ roomId: room.id, nextStatus: 'voting' })}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#FF6B70] px-4 text-xs font-bold text-white hover:bg-[#F1585D] cursor-pointer"
                  >
                    <Vote className="h-4 w-4" aria-hidden="true" />
                    Start voting →
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {players.map((p) => {
                  const c = clues.find((item) => item.uid === p.uid);
                  return (
                    <div
                      key={p.uid}
                      className="flex items-center gap-3 rounded-xl border border-white/12 bg-black/20 px-3 py-2.5"
                    >
                      <Avatar initials={p.initials} color={p.color} photoUrl={p.photoURL} size="sm" alt={p.name} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <AnimatedSuspectAvatar
                            seed={`${room.id}:${p.uid}`}
                            name={p.name}
                            color={p.color}
                            size="xs"
                            mood="suspicious"
                          />
                          <p className="truncate text-xs font-bold text-[#5CE6D9]">{p.name}</p>
                        </div>
                        <p className="text-sm font-medium text-white">
                          {c ? `“${c.text}”` : 'No clue submitted'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-[24px] border border-white/15 bg-white/[0.07] p-4 text-white backdrop-blur-xl space-y-3">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5CE6D9]">
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Live discussion chat
              </p>
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {messages.length === 0 ? (
                  <p className="py-4 text-center text-xs text-white/50">
                    Start arguing! Who sounds suspicious?
                  </p>
                ) : (
                  messages.map((m) => (
                    <div key={m.id} className="flex items-start gap-2 rounded-xl bg-black/20 px-3 py-2">
                      <Avatar initials={m.senderInitials} color={m.senderColor} size="sm" alt={m.senderName} />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#FFD982]">{m.senderName}</p>
                        <p className="text-sm text-white/90 break-words">{m.text}</p>
                      </div>
                    </div>
                  ))
                )}
                <div ref={chatEndRef} />
              </div>
              <form onSubmit={handleSendMessage} className="flex gap-2">
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="Say who seems sus…"
                  maxLength={IMPOSTER_ROOM_LIMITS.MAX_MESSAGE_LENGTH}
                  className="min-h-[42px] flex-1 rounded-xl border border-white/20 bg-black/25 px-3.5 text-sm text-white placeholder:text-white/45 focus:border-[#5CE6D9] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!chatDraft.trim()}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#6C4CF1] px-4 text-sm font-bold text-white hover:bg-[#5738DB] disabled:opacity-45 cursor-pointer"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            </section>
          </div>
        )}

        {/* PHASE: VOTING */}
        {room.status === 'voting' && (
          <section className="rounded-[24px] border border-white/15 bg-white/[0.07] p-5 text-white backdrop-blur-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold">
                  Step 3 · Vote out the Imposter ({votes.length}/{joinedCount})
                </h2>
                <p className="text-xs text-white/70">
                  {myVote ? 'Vote locked! Waiting for the rest of the group.' : 'Tap the friend you think is bluffing.'}
                </p>
              </div>
              {isHost && (
                <button
                  type="button"
                  disabled={busy || votes.length === 0}
                  onClick={handleRevealResults}
                  className={`min-h-[40px] rounded-xl px-4 text-xs font-bold cursor-pointer disabled:opacity-45 ${
                    allVotesIn
                      ? 'bg-[#FFC857] text-[#201C2B] hover:bg-[#F5BA3D]'
                      : 'border border-white/20 bg-white/10 text-white hover:bg-white/20'
                  }`}
                >
                  Reveal verdict
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
              {players
                .filter((p) => p.uid !== selfUid)
                .map((p) => {
                  const picked = myVote?.targetUid === p.uid;
                  const clue = clues.find((c) => c.uid === p.uid);
                  const liveVoteCount = votes.filter((v) => v.targetUid === p.uid).length;
                  return (
                    <button
                      key={p.uid}
                      type="button"
                      disabled={Boolean(myVote) || busy}
                      onClick={() => handleVote(p.uid)}
                      className={`flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all cursor-pointer disabled:cursor-default ${
                        picked
                          ? 'border-[#FF6B70] bg-[#FF6B70]/25 ring-2 ring-[#FF6B70]/50'
                          : 'border-white/15 bg-white/[0.08] hover:border-[#FF9A9E]'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <AnimatedSuspectAvatar
                            seed={`${room.id}:${p.uid}`}
                            name={p.name}
                            color={p.color}
                            size="sm"
                            mood={picked ? 'imposter' : 'suspicious'}
                          />
                          <span className="truncate text-sm font-bold">{p.name}</span>
                        </div>
                        {liveVoteCount > 0 && (
                          <span className="rounded-full bg-[#FF6B70] px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                            {liveVoteCount}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/75 line-clamp-2">
                        {clue ? `Clue: “${clue.text}”` : 'No clue'}
                      </p>
                      {picked && (
                        <span className="text-[11px] font-bold text-[#FFD0D2]">You voted here</span>
                      )}
                    </button>
                  );
                })}
            </div>

            {!myVote && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleVote('skip')}
                className="min-h-[40px] rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-semibold text-white/80 hover:bg-white/20 cursor-pointer"
              >
                Skip vote
              </button>
            )}
          </section>
        )}

        {/* PHASE: RESULTS */}
        {room.status === 'results' && (
          <section className="game-pop-in rounded-[28px] border border-white/15 bg-gradient-to-br from-[#2B1538]/95 via-[#1E1438]/95 to-[#142936]/95 p-6 text-center text-white shadow-2xl sm:p-8 space-y-5">
            <span
              className={`mx-auto inline-flex h-20 w-20 items-center justify-center rounded-3xl shadow-xl ${
                room.revealWinner === 'crew'
                  ? 'bg-gradient-to-br from-[#22C7B8] to-[#5BE3AB] text-[#112A27]'
                  : 'bg-gradient-to-br from-[#FF6B70] to-[#FFC857] text-[#201C2B]'
              }`}
            >
              <Trophy className="h-10 w-10" aria-hidden="true" />
            </span>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#FFD982]">
                Round {room.roundNumber} Verdict
              </p>
              <h2 className="mt-1 font-display text-3xl font-extrabold">
                {room.revealWinner === 'crew'
                  ? 'Crew Caught the Imposter!'
                  : 'The Imposter Escaped!'}
              </h2>
              <p className="mt-2 text-sm text-white/80">
                Secret word was{' '}
                <span className="font-bold text-[#5CE6D9]">{room.revealWord || '—'}</span>
                {room.revealCategory ? ` (${room.revealCategory})` : ''}
              </p>
            </div>

            {realImposter && (
              <div className="mx-auto inline-flex items-center gap-3 rounded-2xl border border-[#FF6B70]/50 bg-[#FF6B70]/20 px-4 py-3">
                <AnimatedSuspectAvatar
                  seed={`${room.id}:${realImposter.uid}`}
                  name={realImposter.name}
                  color={realImposter.color}
                  size="lg"
                  mood="imposter"
                />
                <div className="text-left">
                  <p className="text-[11px] font-bold uppercase text-[#FF9A9E]">Real Imposter</p>
                  <p className="font-display text-lg font-bold">{realImposter.name}</p>
                </div>
              </div>
            )}

            <p className="text-xs text-white/70">
              {voteBreakdown?.isTie
                ? 'Vote tied — nobody was ejected!'
                : ejectedPlayer
                  ? `${ejectedPlayer.name} got the most votes.`
                  : 'Skipped / no player ejected.'}
            </p>

            {/* Scoreboard */}
            <div className="mx-auto max-w-md space-y-2 text-left">
              <p className="text-xs font-bold uppercase tracking-wider text-white/60">
                Scoreboard
              </p>
              {players.map((p, idx) => (
                <div
                  key={p.uid}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.07] px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-5 text-xs font-bold text-[#FFD982] tabular-nums">
                      #{idx + 1}
                    </span>
                    <AnimatedSuspectAvatar
                      seed={`${room.id}:${p.uid}`}
                      name={p.name}
                      color={p.color}
                      size="xs"
                      mood={realImposter && p.uid === realImposter.uid ? 'imposter' : 'cleared'}
                    />
                    <span className="truncate text-sm font-bold">{p.name}</span>
                  </div>
                  <span className="text-sm font-extrabold text-[#5CE6D9] tabular-nums">
                    {p.score} pts
                  </span>
                </div>
              ))}
            </div>

            {isHost ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStartRound}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#FF6B70] px-6 text-sm font-bold text-white hover:bg-[#F1585D] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Next round (new imposter)
                </button>
                <button
                  type="button"
                  onClick={() => advanceImposterPhase({ roomId: room.id, nextStatus: 'ended' })}
                  className="min-h-[48px] rounded-2xl border border-white/20 bg-white/10 px-6 text-sm font-semibold text-white hover:bg-white/20 cursor-pointer"
                >
                  End room
                </button>
              </div>
            ) : (
              <p className="text-xs text-white/70">
                Waiting for {room.hostName} to start the next round…
              </p>
            )}
          </section>
        )}
      </div>

      {/* Host Invite Friends Modal */}
      {showInviteModal && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-[24px] border border-white/15 bg-[#20183B] p-5 text-white shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">Invite friends to room</h3>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/10"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {connectedFriends.filter((f) => !room.joinedUids.includes(f.uid || f.id)).length ===
              0 ? (
                <p className="py-4 text-center text-sm text-white/65">
                  All your connected friends are already here — or share code{' '}
                  <span className="font-mono font-bold text-[#5CE6D9]">{room.roomCode}</span>!
                </p>
              ) : (
                connectedFriends
                  .filter((f) => !room.joinedUids.includes(f.uid || f.id))
                  .map((friend) => {
                    const key = friend.uid || friend.id;
                    const checked = modalInviteIds.has(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setModalInviteIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(key)) next.delete(key);
                            else next.add(key);
                            return next;
                          });
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left cursor-pointer ${
                          checked
                            ? 'border-[#5CE6D9] bg-[#22C7B8]/20'
                            : 'border-white/15 bg-white/[0.06] hover:bg-white/10'
                        }`}
                      >
                        <Avatar
                          initials={friend.initials}
                          color={friend.avatarColor}
                          photoUrl={friend.photoURL}
                          size="sm"
                          alt={friend.name}
                        />
                        <span className="flex-1 truncate text-sm font-semibold">{friend.name}</span>
                        {room.invitedUids.includes(key) && (
                          <span className="text-[11px] font-semibold text-[#5CE6D9]">Invited</span>
                        )}
                      </button>
                    );
                  })
              )}
            </div>
            <button
              type="button"
              disabled={busy || modalInviteIds.size === 0}
              onClick={handleInviteMore}
              className="min-h-[44px] w-full rounded-xl bg-[#22C7B8] text-sm font-bold text-[#112A27] hover:bg-[#1BB5A7] disabled:opacity-45 cursor-pointer"
            >
              Send invite ({modalInviteIds.size})
            </button>
          </div>
        </div>
      )}
    </GameArenaShell>
  );
};

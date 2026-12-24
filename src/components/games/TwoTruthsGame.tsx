import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  PlusCircle,
  XCircle,
} from 'lucide-react';
import type { Person, TwoTruthsItem, UserProfile } from '../../types';
import { evaluateTwoTruthsGuess, validateTwoTruthsSubmission } from '../../utils/appLogic';
import { COMMUNITY_LIMITS } from '../../utils/communityLogic';
import {
  decodeGameEvent,
  encodeTwoTruthsPick,
  getComboMultiplier,
  type GameGuessRecord,
  type GameSessionRecord,
} from '../../utils/gameSessionLogic';
import {
  sendGameGuessInFirestore,
  subscribeToGameGuesses,
  updateTwoTruthsStateInFirestore,
} from '../../services/gameSessionService';
import {
  playCardFlipSound,
  playQuizCorrectSound,
  playQuizWrongSound,
} from '../../utils/soundEffects';
import { Avatar } from '../Avatar';
import { GameArenaShell } from './GameArenaShell';
import { MultiplayerLobbyOverlay } from './MultiplayerLobbyOverlay';
import { LiveVersusBar } from './LiveVersusBar';

interface TwoTruthsGameProps {
  items: TwoTruthsItem[];
  profile: UserProfile;
  activeSession?: GameSessionRecord | null;
  invitedSessions?: GameSessionRecord[];
  selfUid?: string;
  friendOpponent?: Person | null;
  onBack: () => void;
  onRematch?: () => void;
  onPlaySolo?: () => void;
  onAddCustom: (item: TwoTruthsItem) => void;
  onGuessComplete: (isCorrect: boolean) => void;
}

export const TwoTruthsGame: React.FC<TwoTruthsGameProps> = ({
  items,
  profile,
  activeSession = null,
  invitedSessions = [],
  selfUid,
  friendOpponent = null,
  onBack,
  onRematch,
  onPlaySolo,
  onAddCustom,
  onGuessComplete,
}) => {
  const [mode, setMode] = useState<'guess' | 'create'>('guess');
  const [roundIdx, setRoundIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [liveGuesses, setLiveGuesses] = useState<GameGuessRecord[]>([]);
  const lastLiveKeyRef = useRef<string | null>(null);
  const lastCardIdxRef = useRef<number | null>(null);

  const [stmt0, setStmt0] = useState('');
  const [stmt1, setStmt1] = useState('');
  const [stmt2, setStmt2] = useState('');
  const [lieIndex, setLieIndex] = useState<0 | 1 | 2 | null>(null);
  const [explanation, setExplanation] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const isLiveSession = Boolean(activeSession && selfUid);
  const isWaitingOrClosed = Boolean(
    isLiveSession && activeSession && activeSession.status !== 'active',
  );
  const isHost = activeSession && selfUid ? activeSession.hostUid === selfUid : true;
  const effectiveIdx = isLiveSession
    ? activeSession!.truthCardIndex % Math.max(1, items.length)
    : roundIdx % Math.max(1, items.length);

  // Reset local state when a live session becomes active
  useEffect(() => {
    if (!isLiveSession || !activeSession) {
      lastLiveKeyRef.current = null;
      lastCardIdxRef.current = null;
      return;
    }
    const key = `${activeSession.id}:${activeSession.status}`;
    if (activeSession.status === 'active' && lastLiveKeyRef.current !== key) {
      lastLiveKeyRef.current = key;
      lastCardIdxRef.current = activeSession.truthCardIndex;
      setSelectedIdx(null);
      setScore(0);
      setStreak(0);
      setMode('guess');
      setLiveGuesses([]);
    }
  }, [isLiveSession, activeSession?.id, activeSession?.status]);

  // Clear local selection whenever the friend advances to the next card
  useEffect(() => {
    if (!isLiveSession || !activeSession || activeSession.status !== 'active') return;
    if (
      lastCardIdxRef.current !== null &&
      lastCardIdxRef.current !== activeSession.truthCardIndex
    ) {
      setSelectedIdx(null);
    }
    lastCardIdxRef.current = activeSession.truthCardIndex;
  }, [isLiveSession, activeSession?.truthCardIndex, activeSession?.status]);

  useEffect(() => {
    if (!isLiveSession || !activeSession || activeSession.status !== 'active') return;
    return subscribeToGameGuesses(activeSession.id, setLiveGuesses);
  }, [isLiveSession, activeSession?.id, activeSession?.status]);

  const { opponentPickForCard, selfAnsweredCards, opponentAnsweredCards } = useMemo(() => {
    let oppPick: { pickIndex: number; isCorrect: boolean } | null = null;
    const selfCards = new Set<number>();
    const oppCards = new Set<number>();
    for (const g of liveGuesses) {
      const ev = decodeGameEvent(g.text);
      if (ev.kind !== 'tt_pick') continue;
      if (selfUid && g.senderUid === selfUid) {
        selfCards.add(ev.cardIndex);
      } else {
        oppCards.add(ev.cardIndex);
        if (ev.cardIndex === effectiveIdx) {
          oppPick = { pickIndex: ev.pickIndex, isCorrect: ev.isCorrect };
        }
      }
    }
    return {
      opponentPickForCard: oppPick,
      selfAnsweredCards: selfCards.size,
      opponentAnsweredCards: oppCards.size,
    };
  }, [liveGuesses, selfUid, effectiveIdx]);

  const currentItem = items[effectiveIdx];
  const evaluation =
    selectedIdx !== null ? evaluateTwoTruthsGuess(currentItem, selectedIdx) : null;

  const opponentHud = activeSession
    ? {
        name: isHost ? activeSession.guestName : activeSession.hostName,
        initials: isHost ? activeSession.guestInitials : activeSession.hostInitials,
        color: isHost ? activeSession.guestColor : activeSession.hostColor,
        photoURL: isHost ? activeSession.guestPhotoURL : activeSession.hostPhotoURL,
        score: isHost ? activeSession.guestScore : activeSession.hostScore,
      }
    : null;

  const selfHud = {
    name: profile.displayName || 'You',
    initials: profile.avatarInitials || 'YO',
    color: profile.avatarColor || '#6C4CF1',
    photoURL: profile.photoURL,
    score: isLiveSession
      ? Math.max(score, isHost ? activeSession!.hostScore : activeSession!.guestScore)
      : score,
    label: 'You',
  };

  const handleSelectStatement = (idx: number) => {
    if (selectedIdx !== null || isWaitingOrClosed) return;
    playCardFlipSound();
    setSelectedIdx(idx);
    const isCorrect = idx === currentItem.lieIndex;
    let nextScore = selfHud.score;
    if (isCorrect) {
      const nextStreak = streak + 1;
      const mult = getComboMultiplier(nextStreak);
      nextScore = selfHud.score + 120 * mult;
      setScore(nextScore);
      setStreak(nextStreak);
      playQuizCorrectSound();
    } else {
      setStreak(0);
      playQuizWrongSound();
    }
    onGuessComplete(isCorrect);

    if (isLiveSession && activeSession && selfUid && activeSession.status === 'active') {
      void sendGameGuessInFirestore({
        sessionId: activeSession.id,
        senderUid: selfUid,
        senderName: profile.displayName || 'You',
        text: encodeTwoTruthsPick(effectiveIdx, idx, isCorrect),
        matched: isCorrect,
      }).catch(() => {});
      void updateTwoTruthsStateInFirestore({
        sessionId: activeSession.id,
        ...(isHost ? { hostScore: nextScore } : { guestScore: nextScore }),
      }).catch(() => {});
    }
  };

  const handleNextRound = () => {
    playCardFlipSound();
    const nextIdx = (effectiveIdx + 1) % items.length;
    setRoundIdx(nextIdx);
    setSelectedIdx(null);

    if (isLiveSession && activeSession && activeSession.status === 'active') {
      lastCardIdxRef.current = nextIdx;
      void updateTwoTruthsStateInFirestore({
        sessionId: activeSession.id,
        truthCardIndex: nextIdx,
        roundIndex: activeSession.roundIndex + 1,
        turnUid:
          activeSession.turnUid === activeSession.hostUid
            ? activeSession.guestUid
            : activeSession.hostUid,
      }).catch(() => {});
    }
  };

  const handleCreateSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const check = validateTwoTruthsSubmission([stmt0, stmt1, stmt2], lieIndex);
    if (!check.valid || lieIndex === null) {
      setErrors(check.errors);
      return;
    }

    onAddCustom({
      id: `tt-custom-${Date.now()}`,
      authorId: 'self',
      authorName: profile.displayName,
      authorInitials: profile.avatarInitials,
      avatarColor: profile.avatarColor,
      regionLabel: profile.country,
      statements: [stmt0.trim(), stmt1.trim(), stmt2.trim()],
      lieIndex,
      explanation: explanation.trim() || `Nice try! Statement ${lieIndex + 1} was the playful lie.`,
    });

    setStmt0('');
    setStmt1('');
    setStmt2('');
    setLieIndex(null);
    setExplanation('');
    setErrors({});
    setMode('guess');
    setRoundIdx(0);
    setSelectedIdx(null);
  };

  const subtitle = isLiveSession
    ? `Live vs ${opponentHud?.name || 'Friend'}`
    : friendOpponent
      ? `Showdown with ${friendOpponent.name}`
      : 'Spot the playful lie';

  if (isWaitingOrClosed && activeSession && selfUid) {
    return (
      <GameArenaShell
        title="Two Truths & a Lie"
        subtitle={subtitle}
        accent="coral"
        selfPlayer={selfHud}
        opponentPlayer={opponentHud}
        progressCurrent={0}
        progressTotal={items.length}
        onExit={onBack}
      >
        <MultiplayerLobbyOverlay
          session={activeSession}
          selfUid={selfUid}
          invitedSessions={invitedSessions}
          onCancel={onBack}
          onRematch={onRematch}
          onPlaySolo={onPlaySolo}
        />
      </GameArenaShell>
    );
  }

  const opponentStatusText = opponentPickForCard
    ? selectedIdx !== null
      ? opponentPickForCard.isCorrect
        ? `Guessed #${opponentPickForCard.pickIndex + 1} — Spotted lie!`
        : `Guessed #${opponentPickForCard.pickIndex + 1}`
      : 'Picked their guess!'
    : 'Waiting for guess…';

  return (
    <GameArenaShell
      title="Two Truths & a Lie"
      subtitle={subtitle}
      accent="coral"
      selfPlayer={selfHud}
      opponentPlayer={opponentHud}
      streakCount={streak}
      multiplier={getComboMultiplier(streak)}
      progressCurrent={effectiveIdx + 1}
      progressTotal={items.length}
      onExit={onBack}
    >
      <div className="mx-auto w-full max-w-3xl space-y-5">
        {isLiveSession && opponentHud && (
          <LiveVersusBar
            selfName={selfHud.name}
            selfInitials={selfHud.initials}
            selfColor={selfHud.color}
            selfPhotoURL={selfHud.photoURL}
            selfScore={selfHud.score}
            selfProgress={selfAnsweredCards}
            opponentName={opponentHud.name}
            opponentInitials={opponentHud.initials}
            opponentColor={opponentHud.color}
            opponentPhotoURL={opponentHud.photoURL}
            opponentScore={opponentHud.score}
            opponentProgress={opponentAnsweredCards}
            totalSteps={items.length}
            accent="coral"
            opponentStatusText={opponentStatusText}
          />
        )}

        <div className="flex justify-center">
          <div className="inline-flex rounded-2xl border border-white/15 bg-white/10 p-1 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setMode('guess')}
              aria-pressed={mode === 'guess'}
              className={`min-h-[40px] rounded-xl px-5 text-sm font-semibold transition-colors ${
                mode === 'guess'
                  ? 'bg-[#FF6B70] text-white shadow-sm'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              Spot the lie
            </button>
            <button
              type="button"
              onClick={() => setMode('create')}
              aria-pressed={mode === 'create'}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-5 text-sm font-semibold transition-colors ${
                mode === 'create'
                  ? 'bg-[#FF6B70] text-white shadow-sm'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              Share yours
            </button>
          </div>
        </div>

        {mode === 'guess' ? (
          <article
            key={currentItem.id}
            className="game-flip-in rounded-[28px] border border-white/15 bg-white/[0.08] p-5 backdrop-blur-xl sm:p-8 space-y-6 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <Avatar
                  initials={currentItem.authorInitials}
                  color={currentItem.avatarColor}
                  size="lg"
                  alt={currentItem.authorName}
                />
                <div>
                  <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
                    {currentItem.authorName}’s three stories
                  </h2>
                  <p className="text-sm text-[#FF9A9E]">
                    {currentItem.regionLabel} · Pick the one playful lie
                  </p>
                </div>
              </div>
              <span className="rounded-xl border border-white/15 bg-white/10 px-3 py-1 text-sm font-bold text-white tabular-nums">
                {effectiveIdx + 1} / {items.length}
              </span>
            </div>

            <div className="space-y-3">
              {currentItem.statements.map((stmt, idx) => {
                const revealed = selectedIdx !== null;
                const isLie = idx === currentItem.lieIndex;
                const picked = idx === selectedIdx;

                let cardClasses =
                  'border-white/15 bg-white/[0.08] text-white hover:border-[#FF9A9E]/70 hover:bg-white/[0.15] hover:-translate-y-0.5';
                let numClasses = 'bg-white/15 text-white';

                if (revealed) {
                  if (isLie) {
                    cardClasses = 'game-flip-in border-[#FF6B70] bg-[#FF6B70]/28 text-white';
                    numClasses = 'bg-[#FF6B70] text-white';
                  } else {
                    cardClasses = 'game-flip-in border-[#2BAE7B] bg-[#2BAE7B]/25 text-white';
                    numClasses = 'bg-[#2BAE7B] text-white';
                  }
                }

                return (
                  <button
                    key={`${currentItem.id}-${idx}`}
                    type="button"
                    data-sound="custom"
                    disabled={revealed}
                    onClick={() => handleSelectStatement(idx)}
                    className={`flex min-h-[72px] w-full items-center gap-4 rounded-2xl border px-4 py-4 text-left text-[15px] leading-snug font-medium transition-all duration-200 ${cardClasses}`}
                  >
                    <span
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-display text-sm font-bold ${numClasses}`}
                    >
                      {idx + 1}
                    </span>
                    <span className="flex-1">{stmt}</span>
                    {revealed && isLiveSession && opponentHud && opponentPickForCard?.pickIndex === idx && (
                      <span className="shrink-0 rounded-lg bg-[#22C7B8]/25 px-2 py-1 text-[11px] font-bold text-[#5CE6D9]">
                        {opponentHud.name}&apos;s pick
                      </span>
                    )}
                    {revealed && isLie && (
                      <span className="game-pop-in inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#FF6B70] px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-white">
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        The lie
                      </span>
                    )}
                    {revealed && !isLie && (
                      <span className="game-pop-in inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#2BAE7B] px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-white">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {picked ? 'Truth (picked)' : 'Truth'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {evaluation && (
              <div className="game-pop-in rounded-2xl border border-white/15 bg-[#140F26]/75 p-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#FFD982]">
                    {evaluation.isCorrect
                      ? 'You spotted it!'
                      : 'Good guess — that one caught a few people!'}
                  </p>
                  <p className="text-sm leading-relaxed text-white/80">{evaluation.explanation}</p>
                </div>
                <button
                  type="button"
                  onClick={handleNextRound}
                  className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#FF6B70] px-6 py-2.5 text-[15px] font-bold text-white transition-transform hover:scale-[1.02] hover:bg-[#FF7F83] whitespace-nowrap"
                >
                  Next card
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </article>
        ) : (
          <form
            onSubmit={handleCreateSubmit}
            className="game-pop-in rounded-[28px] border border-white/15 bg-white/[0.08] p-5 backdrop-blur-xl sm:p-8 space-y-5 shadow-2xl"
          >
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                Write your own Two Truths and a Lie
              </h2>
              <p className="mt-1 text-sm text-white/70">
                Keep it friendly and fun. Mark which statement is the playful lie.
              </p>
            </div>

            {[
              { value: stmt0, set: setStmt0, idx: 0 as const },
              { value: stmt1, set: setStmt1, idx: 1 as const },
              { value: stmt2, set: setStmt2, idx: 2 as const },
            ].map((field) => (
              <div key={field.idx} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={`tt-stmt-${field.idx}`} className="text-sm font-semibold text-white">
                    Statement {field.idx + 1}
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-medium text-[#FF9A9E]">
                    <input
                      type="radio"
                      name="tt-lie"
                      checked={lieIndex === field.idx}
                      onChange={() => {
                        setLieIndex(field.idx);
                        setErrors((prev) => ({ ...prev, lieIndex: '' }));
                      }}
                      className="h-4 w-4 accent-[#FF6B70]"
                    />
                    <span>Mark as lie</span>
                  </label>
                </div>
                <input
                  id={`tt-stmt-${field.idx}`}
                  type="text"
                  maxLength={COMMUNITY_LIMITS.TWO_TRUTHS_STMT_MAX}
                  value={field.value}
                  onChange={(e) => {
                    field.set(e.target.value);
                    setErrors((prev) => ({ ...prev, [`statement${field.idx}`]: '' }));
                  }}
                  placeholder={`Write statement ${field.idx + 1}…`}
                  className="min-h-[46px] w-full rounded-xl border border-white/20 bg-white/10 px-4 text-[15px] text-white placeholder:text-white/45 focus:border-[#FF9A9E] focus:bg-white/15 focus:outline-none"
                />
                {errors[`statement${field.idx}`] && (
                  <p className="text-sm font-medium text-[#FF9A9E]" role="alert">
                    {errors[`statement${field.idx}`]}
                  </p>
                )}
              </div>
            ))}

            {errors.lieIndex && (
              <p className="text-sm font-medium text-[#FF9A9E]" role="alert">
                {errors.lieIndex}
              </p>
            )}

            <div>
              <label htmlFor="tt-explanation" className="mb-1.5 block text-sm font-semibold text-white">
                Reveal note (optional)
              </label>
              <input
                id="tt-explanation"
                type="text"
                maxLength={COMMUNITY_LIMITS.TWO_TRUTHS_EXPLANATION_MAX}
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Explain the funny story behind the lie"
                className="min-h-[46px] w-full rounded-xl border border-white/20 bg-white/10 px-4 text-[15px] text-white placeholder:text-white/45 focus:border-[#FF9A9E] focus:bg-white/15 focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setMode('guess')}
                className="min-h-[46px] rounded-xl border border-white/20 bg-white/10 px-5 py-2 text-sm font-semibold text-white hover:bg-white/20"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[46px] rounded-xl bg-[#FF6B70] px-6 py-2 text-sm font-bold text-white hover:bg-[#FF7F83]"
              >
                Post to circle
              </button>
            </div>
          </form>
        )}
      </div>
    </GameArenaShell>
  );
};

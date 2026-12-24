import React, { useEffect, useState } from 'react';
import { RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { MEMORY_MATCH_PAIRS } from '../../data/extraGamesData';
import type { Person, UserProfile } from '../../types';
import {
  determineMatchWinner,
  getComboMultiplier,
  shuffleWithSeed,
  type GameSessionRecord,
} from '../../utils/gameSessionLogic';
import { updateQuizProgressInFirestore } from '../../services/gameSessionService';
import {
  playCardFlipSound,
  playComboUpSound,
  playGameWinSound,
  playMatchFoundSound,
  playQuizWrongSound,
  playShuffleSound,
} from '../../utils/soundEffects';
import { GameArenaShell } from './GameArenaShell';
import { HeadToHeadVictoryCard } from './HeadToHeadVictoryCard';
import { LiveVersusBar } from './LiveVersusBar';
import { MultiplayerLobbyOverlay } from './MultiplayerLobbyOverlay';

interface MemoryMatchGameProps {
  profile?: UserProfile;
  activeSession?: GameSessionRecord | null;
  invitedSessions?: GameSessionRecord[];
  selfUid?: string;
  friendOpponent?: Person | null;
  onBack: () => void;
  onRematch?: () => void;
  onPlaySolo?: () => void;
  onComplete: (badgeTitle: string, correctCount: number, total: number) => void;
}

interface CardItem {
  cardId: string;
  pairId: string;
  emoji: string;
  label: string;
}

function buildShuffledDeck(seed?: string): CardItem[] {
  const cards: CardItem[] = MEMORY_MATCH_PAIRS.flatMap((pair) => [
    { cardId: `${pair.id}-a`, pairId: pair.id, emoji: pair.emoji, label: pair.label },
    { cardId: `${pair.id}-b`, pairId: pair.id, emoji: pair.emoji, label: pair.label },
  ]);
  if (seed) {
    return shuffleWithSeed(cards, seed);
  }
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = cards[i];
    cards[i] = cards[j];
    cards[j] = tmp;
  }
  return cards;
}

export const MemoryMatchGame: React.FC<MemoryMatchGameProps> = ({
  profile,
  activeSession = null,
  invitedSessions = [],
  selfUid,
  friendOpponent = null,
  onBack,
  onRematch,
  onPlaySolo,
  onComplete,
}) => {
  const [deck, setDeck] = useState<CardItem[]>(() => buildShuffledDeck(activeSession?.id));
  const [flippedIds, setFlippedIds] = useState<string[]>([]);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [finished, setFinished] = useState(false);

  const isLiveSession = Boolean(activeSession && selfUid);
  const isWaitingOrClosed = Boolean(
    isLiveSession && activeSession && activeSession.status !== 'active',
  );
  const isHost = activeSession && selfUid ? activeSession.hostUid === selfUid : true;

  const sessionStartKey = activeSession ? `${activeSession.id}:${activeSession.status}` : 'solo';
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') return;
    setDeck(buildShuffledDeck(activeSession.id));
    setFlippedIds([]);
    setMatchedPairIds([]);
    setMoves(0);
    setStreak(0);
    setBestStreak(0);
    setScore(0);
    setElapsedSec(0);
    setFinished(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionStartKey]);

  const opponentHud = activeSession
    ? {
        name: isHost ? activeSession.guestName : activeSession.hostName,
        initials: isHost ? activeSession.guestInitials : activeSession.hostInitials,
        color: isHost ? activeSession.guestColor : activeSession.hostColor,
        photoURL: isHost ? activeSession.guestPhotoURL : activeSession.hostPhotoURL,
        score: isHost ? activeSession.guestScore : activeSession.hostScore,
      }
    : friendOpponent
      ? {
          name: friendOpponent.name,
          initials: friendOpponent.initials,
          color: friendOpponent.avatarColor,
          photoURL: friendOpponent.photoURL,
          score: 0,
        }
      : null;

  const selfHud = {
    name: profile?.displayName || 'You',
    initials: profile?.avatarInitials || 'YO',
    color: profile?.avatarColor || '#6C4CF1',
    photoURL: profile?.photoURL,
    score: isLiveSession
      ? Math.max(score, isHost ? activeSession!.hostScore : activeSession!.guestScore)
      : score,
    label: 'You',
  };

  useEffect(() => {
    if (finished || isWaitingOrClosed) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [finished, isWaitingOrClosed]);

  const handleCardPress = (card: CardItem) => {
    if (finished) return;
    if (matchedPairIds.includes(card.pairId)) return;
    if (flippedIds.includes(card.cardId)) return;
    if (flippedIds.length >= 2) return;

    playCardFlipSound();
    const nextFlipped = [...flippedIds, card.cardId];
    setFlippedIds(nextFlipped);

    if (nextFlipped.length < 2) return;
    setMoves((m) => m + 1);

    const first = deck.find((c) => c.cardId === nextFlipped[0]);
    if (!first) return;

    if (first.pairId === card.pairId) {
      const nextMatched = [...matchedPairIds, card.pairId];
      const nextStreak = streak + 1;
      const points = 120 * getComboMultiplier(nextStreak);
      const nextScore = score + points;

      setMatchedPairIds(nextMatched);
      setStreak(nextStreak);
      setBestStreak((prev) => Math.max(prev, nextStreak));
      setScore(nextScore);
      setFlippedIds([]);
      if (nextStreak >= 2) {
        playComboUpSound();
      } else {
        playMatchFoundSound();
      }

      if (activeSession && selfUid) {
        void updateQuizProgressInFirestore({
          sessionId: activeSession.id,
          isHost,
          score: nextScore,
          progress: nextMatched.length,
          roundIndex: nextMatched.length,
        }).catch(() => {});
      }

      if (nextMatched.length === MEMORY_MATCH_PAIRS.length) {
        window.setTimeout(() => {
          setFinished(true);
          playGameWinSound();
          const badge = moves + 1 <= 10 ? 'Memory Master' : 'Sharp Pairer';
          onComplete(badge, MEMORY_MATCH_PAIRS.length, MEMORY_MATCH_PAIRS.length);
        }, 380);
      }
    } else {
      setStreak(0);
      playQuizWrongSound();
      window.setTimeout(() => {
        setFlippedIds([]);
      }, 650);
    }
  };

  const handleRestart = () => {
    playShuffleSound();
    setDeck(buildShuffledDeck());
    setFlippedIds([]);
    setMatchedPairIds([]);
    setMoves(0);
    setStreak(0);
    setBestStreak(0);
    setScore(0);
    setElapsedSec(0);
    setFinished(false);
  };

  const subtitle = isLiveSession
    ? `Live vs ${opponentHud?.name || 'Friend'}`
    : friendOpponent
      ? `Playing with ${friendOpponent.name}`
      : 'Find all 6 pairs';

  if (isWaitingOrClosed && activeSession && selfUid) {
    return (
      <GameArenaShell
        title="Memory Match"
        subtitle={
          activeSession.status === 'invited'
            ? `Waiting for ${opponentHud?.name || 'friend'}…`
            : 'Match lobby'
        }
        accent="aqua"
        selfPlayer={selfHud}
        opponentPlayer={opponentHud}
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

  if (finished) {
    const matchWinner =
      isLiveSession && activeSession
        ? determineMatchWinner({
            hostScore: isHost ? selfHud.score : activeSession.hostScore,
            guestScore: isHost ? activeSession.guestScore : selfHud.score,
            hostName: isHost ? selfHud.name : activeSession.hostName,
            guestName: isHost ? activeSession.guestName : selfHud.name,
          })
        : null;

    return (
      <GameArenaShell
        title="Memory Match"
        subtitle={subtitle}
        accent="aqua"
        selfPlayer={selfHud}
        opponentPlayer={isLiveSession ? opponentHud : null}
        streakCount={bestStreak}
        multiplier={getComboMultiplier(bestStreak)}
        progressCurrent={MEMORY_MATCH_PAIRS.length}
        progressTotal={MEMORY_MATCH_PAIRS.length}
        onExit={onBack}
      >
        <div className="game-pop-in mx-auto w-full max-w-xl rounded-[28px] border border-white/15 bg-white/[0.08] p-6 text-white backdrop-blur-xl sm:p-8 space-y-6 text-center">
          <span className="mx-auto inline-flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#22C7B8] to-[#6C4CF1] text-white shadow-xl">
            <Trophy className="h-10 w-10" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-[#5CE6D9]">
              {matchWinner ? matchWinner.headline : 'All pairs matched!'}
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold">
              {moves <= 10 ? 'Memory Master' : 'Sharp Pairer'}
            </h2>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
              <p className="text-xs text-white/60">Score</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#FFD982] tabular-nums">
                {selfHud.score}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
              <p className="text-xs text-white/60">Moves</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#5CE6D9] tabular-nums">
                {moves}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
              <p className="text-xs text-white/60">Time</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#FF9A9E] tabular-nums">
                {elapsedSec}s
              </p>
            </div>
          </div>

          {isLiveSession && activeSession && opponentHud && (
            <HeadToHeadVictoryCard
              selfName={selfHud.name}
              selfInitials={selfHud.initials}
              selfColor={selfHud.color}
              selfPhotoURL={selfHud.photoURL}
              selfScore={selfHud.score}
              opponentName={opponentHud.name}
              opponentInitials={opponentHud.initials}
              opponentColor={opponentHud.color}
              opponentPhotoURL={opponentHud.photoURL}
              opponentScore={opponentHud.score}
              opponentFinished={
                (isHost ? activeSession.guestProgress : activeSession.hostProgress) >=
                MEMORY_MATCH_PAIRS.length
              }
              extraNote="Both players played the exact same shuffled board."
            />
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={isLiveSession && onRematch ? onRematch : handleRestart}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#22C7B8] px-6 py-2.5 text-[15px] font-bold text-[#112A27] hover:bg-[#3AD8C9]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {isLiveSession && onRematch ? 'Rematch' : 'Play again'}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[48px] rounded-2xl border border-white/20 bg-white/10 px-6 py-2.5 text-[15px] font-semibold text-white hover:bg-white/20"
            >
              Back to Play
            </button>
          </div>
        </div>
      </GameArenaShell>
    );
  }

  return (
    <GameArenaShell
      title="Memory Match"
      subtitle={subtitle}
      accent="aqua"
      selfPlayer={selfHud}
      opponentPlayer={isLiveSession ? opponentHud : null}
      streakCount={streak}
      multiplier={getComboMultiplier(streak)}
      progressCurrent={matchedPairIds.length}
      progressTotal={MEMORY_MATCH_PAIRS.length}
      onExit={onBack}
    >
      <div className="mx-auto w-full max-w-2xl space-y-4">
        {isLiveSession && activeSession && opponentHud && (
          <LiveVersusBar
            selfName={selfHud.name}
            selfInitials={selfHud.initials}
            selfColor={selfHud.color}
            selfPhotoURL={selfHud.photoURL}
            selfScore={selfHud.score}
            selfProgress={matchedPairIds.length}
            opponentName={opponentHud.name}
            opponentInitials={opponentHud.initials}
            opponentColor={opponentHud.color}
            opponentPhotoURL={opponentHud.photoURL}
            opponentScore={opponentHud.score}
            opponentProgress={isHost ? activeSession.guestProgress : activeSession.hostProgress}
            totalSteps={MEMORY_MATCH_PAIRS.length}
            stepUnit="pairs"
            accent="aqua"
          />
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.07] px-4 py-2.5 text-sm font-semibold">
          <span className="text-[#5CE6D9] tabular-nums">
            Pairs: {matchedPairIds.length}/{MEMORY_MATCH_PAIRS.length}
          </span>
          <span className="text-white tabular-nums">Moves: {moves}</span>
          <span className="text-[#FFD982] tabular-nums">{elapsedSec}s</span>
        </div>

        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {deck.map((card) => {
            const isMatched = matchedPairIds.includes(card.pairId);
            const isRevealed = isMatched || flippedIds.includes(card.cardId);
            return (
              <button
                key={card.cardId}
                type="button"
                onClick={() => handleCardPress(card)}
                aria-label={isRevealed ? card.label : 'Hidden card'}
                className={`flex aspect-square flex-col items-center justify-center rounded-2xl border-2 transition-all duration-200 ${
                  isMatched
                    ? 'game-glow-burst border-[#22C7B8] bg-[#22C7B8]/25 scale-[0.98]'
                    : isRevealed
                      ? 'game-flip-in border-white/40 bg-white/15 scale-100'
                      : 'border-white/15 bg-gradient-to-br from-[#6C4CF1]/50 to-[#22C7B8]/35 hover:scale-[1.03] active:scale-95'
                }`}
              >
                {isRevealed ? (
                  <>
                    <span className="text-4xl sm:text-5xl">{card.emoji}</span>
                    <span className="mt-1 text-[11px] font-semibold text-white/80">
                      {card.label}
                    </span>
                  </>
                ) : (
                  <Sparkles className="h-7 w-7 text-white/70" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>

        {!isLiveSession && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-semibold text-white/85 hover:bg-white/20"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Shuffle new board
            </button>
          </div>
        )}
      </div>
    </GameArenaShell>
  );
};

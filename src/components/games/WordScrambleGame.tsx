import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Lightbulb,
  RotateCcw,
  Shuffle,
  Trophy,
  XCircle,
} from 'lucide-react';
import { WORD_SCRAMBLE_ROUNDS, scrambleWord } from '../../data/extraGamesData';
import type { Person, UserProfile } from '../../types';
import {
  computeQuizScoreDelta,
  determineMatchWinner,
  getComboMultiplier,
  type GameSessionRecord,
} from '../../utils/gameSessionLogic';
import { updateQuizProgressInFirestore } from '../../services/gameSessionService';
import {
  playComboUpSound,
  playGameWinSound,
  playPopSound,
  playQuizCorrectSound,
  playQuizWrongSound,
  playShuffleSound,
  playTapSound,
  playTimerTickSound,
} from '../../utils/soundEffects';
import { GameArenaShell } from './GameArenaShell';
import { HeadToHeadVictoryCard } from './HeadToHeadVictoryCard';
import { LiveVersusBar } from './LiveVersusBar';
import { MultiplayerLobbyOverlay } from './MultiplayerLobbyOverlay';

interface WordScrambleGameProps {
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

const TOTAL_SEC = 25;

export const WordScrambleGame: React.FC<WordScrambleGameProps> = ({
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
  const [index, setIndex] = useState(0);
  const [guess, setGuess] = useState('');
  const [hintShown, setHintShown] = useState(false);
  const [roundState, setRoundState] = useState<'playing' | 'correct' | 'missed'>('playing');
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [finished, setFinished] = useState(false);
  const [shake, setShake] = useState(false);
  const [floatingPopup, setFloatingPopup] = useState<{ id: number; text: string; tone: 'good' | 'miss' } | null>(null);
  const popupIdRef = useRef(0);

  const lastTickRef = useRef(TOTAL_SEC);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const isLiveSession = Boolean(activeSession && selfUid);
  const isWaitingOrClosed = Boolean(
    isLiveSession && activeSession && activeSession.status !== 'active',
  );
  const isHost = activeSession && selfUid ? activeSession.hostUid === selfUid : true;
  const currentRound = WORD_SCRAMBLE_ROUNDS[index];

  const sessionStartKey = activeSession ? `${activeSession.id}:${activeSession.status}` : 'solo';
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') return;
    setIndex(0);
    setGuess('');
    setHintShown(false);
    setRoundState('playing');
    setScore(0);
    setCorrectCount(0);
    setStreak(0);
    setBestStreak(0);
    setShuffleSeed(0);
    setFinished(false);
    setTimeLeft(TOTAL_SEC);
    lastTickRef.current = TOTAL_SEC;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionStartKey]);

  const scrambledLetters = useMemo(
    () => scrambleWord(currentRound.word, index + shuffleSeed).split(''),
    [currentRound.word, index, shuffleSeed],
  );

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
    setTimeLeft(TOTAL_SEC);
    lastTickRef.current = TOTAL_SEC;
    setGuess('');
    setHintShown(false);
    setRoundState('playing');
    setShake(false);
    if (!finished) {
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [index, finished]);

  useEffect(() => {
    if (finished || roundState !== 'playing' || isWaitingOrClosed) return;
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        const next = Math.max(0, Number((prev - 0.1).toFixed(1)));
        const secCeil = Math.ceil(next);
        if (secCeil <= 4 && secCeil > 0 && secCeil < lastTickRef.current) {
          lastTickRef.current = secCeil;
          playTimerTickSound();
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [finished, roundState, index, isWaitingOrClosed]);

  useEffect(() => {
    if (finished || roundState !== 'playing' || isWaitingOrClosed || timeLeft > 0) return;
    setRoundState('missed');
    setStreak(0);
    playQuizWrongSound();
    if (activeSession && selfUid) {
      void updateQuizProgressInFirestore({
        sessionId: activeSession.id,
        isHost,
        score,
        progress: index + 1,
        roundIndex: index + 1,
      }).catch(() => {});
    }
  }, [timeLeft, finished, roundState, activeSession, selfUid, isHost, score, index]);

  const handleSubmit = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (roundState !== 'playing') return;
    const cleaned = guess.trim().toUpperCase();
    if (!cleaned) return;

    if (cleaned === currentRound.word.toUpperCase()) {
      const delta = computeQuizScoreDelta({
        isCorrect: true,
        timeLeftSec: timeLeft,
        totalSec: TOTAL_SEC,
        currentStreak: streak,
      });
      const earned = hintShown ? Math.max(60, Math.round(delta.pointsEarned * 0.75)) : delta.pointsEarned;
      const nextScore = score + earned;
      setScore(nextScore);
      setCorrectCount((prev) => prev + 1);
      setStreak(delta.nextStreak);
      setBestStreak((prev) => Math.max(prev, delta.nextStreak));
      setRoundState('correct');
      popupIdRef.current += 1;
      setFloatingPopup({
        id: popupIdRef.current,
        text: delta.multiplier > 1 ? `+${earned} · ${delta.multiplier}×` : `+${earned}`,
        tone: 'good',
      });
      if (delta.nextStreak >= 2) {
        playComboUpSound();
      } else {
        playQuizCorrectSound();
      }

      if (activeSession && selfUid) {
        void updateQuizProgressInFirestore({
          sessionId: activeSession.id,
          isHost,
          score: nextScore,
          progress: index + 1,
          roundIndex: Math.min(WORD_SCRAMBLE_ROUNDS.length, index + 1),
        }).catch(() => {});
      }
    } else {
      setShake(true);
      playQuizWrongSound();
      window.setTimeout(() => setShake(false), 360);
    }
  };

  const handleSkip = () => {
    if (roundState !== 'playing') return;
    setRoundState('missed');
    setStreak(0);
    playTapSound();
    if (activeSession && selfUid) {
      void updateQuizProgressInFirestore({
        sessionId: activeSession.id,
        isHost,
        score,
        progress: index + 1,
        roundIndex: index + 1,
      }).catch(() => {});
    }
  };

  const handleNext = () => {
    if (index < WORD_SCRAMBLE_ROUNDS.length - 1) {
      setIndex((prev) => prev + 1);
    } else {
      setFinished(true);
      playGameWinSound();
      const badge =
        correctCount >= 6
          ? 'Word Wizard'
          : correctCount >= 4
            ? 'Quick Speller'
            : 'Letter Explorer';
      onComplete(badge, correctCount, WORD_SCRAMBLE_ROUNDS.length);
    }
  };

  const handleRestart = () => {
    setIndex(0);
    setGuess('');
    setHintShown(false);
    setRoundState('playing');
    setScore(0);
    setCorrectCount(0);
    setStreak(0);
    setBestStreak(0);
    setShuffleSeed(0);
    setFinished(false);
  };

  const subtitle = isLiveSession
    ? `Live vs ${opponentHud?.name || 'Friend'}`
    : friendOpponent
      ? `Playing with ${friendOpponent.name}`
      : 'Unscramble fast';

  if (isWaitingOrClosed && activeSession && selfUid) {
    return (
      <GameArenaShell
        title="Word Scramble"
        subtitle={
          activeSession.status === 'invited'
            ? `Waiting for ${opponentHud?.name || 'friend'}…`
            : 'Match lobby'
        }
        accent="purple"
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
        title="Word Scramble"
        subtitle={subtitle}
        accent="purple"
        selfPlayer={selfHud}
        opponentPlayer={isLiveSession ? opponentHud : null}
        streakCount={bestStreak}
        multiplier={getComboMultiplier(bestStreak)}
        progressCurrent={WORD_SCRAMBLE_ROUNDS.length}
        progressTotal={WORD_SCRAMBLE_ROUNDS.length}
        onExit={onBack}
      >
        <div className="game-pop-in mx-auto w-full max-w-xl rounded-[28px] border border-white/15 bg-white/[0.08] p-6 text-white backdrop-blur-xl sm:p-8 space-y-6 text-center">
          <span className="mx-auto inline-flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#FFC857] to-[#FF9D42] text-[#201C2B] shadow-xl">
            <Trophy className="h-10 w-10" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-[#FFD982]">
              {matchWinner ? matchWinner.headline : 'All words unscrambled!'}
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold">
              {correctCount >= 6
                ? 'Word Wizard'
                : correctCount >= 4
                  ? 'Quick Speller'
                  : 'Letter Explorer'}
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
              <p className="text-xs text-white/60">Solved</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#5CE6D9] tabular-nums">
                {correctCount}/{WORD_SCRAMBLE_ROUNDS.length}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
              <p className="text-xs text-white/60">Best streak</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#FF9A9E] tabular-nums">
                {bestStreak}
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
                WORD_SCRAMBLE_ROUNDS.length
              }
            />
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={isLiveSession && onRematch ? onRematch : handleRestart}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#FFC857] px-6 py-2.5 text-[15px] font-bold text-[#201C2B] hover:bg-[#FFD475]"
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
      title="Word Scramble"
      subtitle={subtitle}
      accent="purple"
      selfPlayer={selfHud}
      opponentPlayer={isLiveSession ? opponentHud : null}
      streakCount={streak}
      multiplier={getComboMultiplier(streak)}
      progressCurrent={index + (roundState !== 'playing' ? 1 : 0)}
      progressTotal={WORD_SCRAMBLE_ROUNDS.length}
      onExit={onBack}
    >
      <div className="mx-auto w-full max-w-2xl space-y-5">
        {isLiveSession && activeSession && opponentHud && (
          <LiveVersusBar
            selfName={selfHud.name}
            selfInitials={selfHud.initials}
            selfColor={selfHud.color}
            selfPhotoURL={selfHud.photoURL}
            selfScore={selfHud.score}
            selfProgress={index + (roundState !== 'playing' ? 1 : 0)}
            opponentName={opponentHud.name}
            opponentInitials={opponentHud.initials}
            opponentColor={opponentHud.color}
            opponentPhotoURL={opponentHud.photoURL}
            opponentScore={opponentHud.score}
            opponentProgress={isHost ? activeSession.guestProgress : activeSession.hostProgress}
            totalSteps={WORD_SCRAMBLE_ROUNDS.length}
            accent="purple"
          />
        )}
        <div
          key={currentRound.id}
          className="game-flip-in relative rounded-[26px] border border-white/15 bg-white/[0.08] p-5 backdrop-blur-xl sm:p-7 space-y-5"
        >
          {floatingPopup && (
            <span
              key={floatingPopup.id}
              aria-live="polite"
              className={`game-float-score pointer-events-none absolute left-1/2 top-10 z-20 rounded-xl px-3.5 py-1.5 font-display text-sm font-bold shadow-lg ${
                floatingPopup.tone === 'good'
                  ? 'bg-[#22C7B8] text-[#112A27]'
                  : 'bg-[#FF6B70] text-white'
              }`}
            >
              {floatingPopup.text}
            </span>
          )}
          <div className="flex items-center justify-between gap-3">
            <span className="rounded-xl bg-[#FFC857]/20 px-3 py-1 text-xs font-semibold text-[#FFD982]">
              {currentRound.category} · Round {index + 1}/{WORD_SCRAMBLE_ROUNDS.length}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-sm font-bold tabular-nums ${
                timeLeft <= 6 && roundState === 'playing'
                  ? 'game-timer-pulse bg-[#FF6B70]/25 text-[#FF9A9E]'
                  : 'bg-white/10 text-white'
              }`}
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              {Math.ceil(timeLeft)}s
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 py-4">
            {scrambledLetters.map((char, i) => (
              <button
                key={`${currentRound.id}-${shuffleSeed}-${i}`}
                type="button"
                disabled={roundState !== 'playing'}
                style={{ animationDelay: `${i * 45}ms` }}
                onClick={() => {
                  setGuess((prev) => (prev.length < currentRound.word.length ? prev + char : prev));
                  playPopSound();
                }}
                className="game-tile-bounce inline-flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl border border-white/25 bg-gradient-to-br from-[#6C4CF1]/80 to-[#4830B8]/90 font-display text-2xl font-bold text-white shadow-lg transition-transform hover:scale-105 active:scale-95 disabled:opacity-60"
              >
                {char}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={roundState !== 'playing'}
              onClick={() => {
                setShuffleSeed((s) => s + 1);
                playShuffleSound();
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-50"
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              Shuffle
            </button>
            <button
              type="button"
              disabled={roundState !== 'playing' || hintShown}
              onClick={() => {
                setHintShown(true);
                playTapSound();
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#FFC857]/40 bg-[#FFC857]/15 px-3 text-xs font-semibold text-[#FFD982] hover:bg-[#FFC857]/25 disabled:opacity-60"
            >
              <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
              {hintShown ? 'Hint shown' : 'Show hint'}
            </button>
          </div>

          {hintShown && (
            <p className="rounded-2xl border border-[#FFC857]/30 bg-[#FFC857]/10 px-4 py-2.5 text-center text-sm text-[#FFE7AE]">
              {currentRound.hint}
            </p>
          )}

          {roundState === 'playing' ? (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  ref={inputRef}
                  type="text"
                  value={guess}
                  onChange={(e) => setGuess(e.target.value.toUpperCase())}
                  maxLength={currentRound.word.length + 4}
                  placeholder={`Type ${currentRound.word.length}-letter word...`}
                  className={`min-h-[48px] flex-1 rounded-2xl border bg-[#140F26]/70 px-4 text-center font-display text-lg font-bold tracking-[0.2em] text-white placeholder:tracking-normal placeholder:font-normal placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#FFC857] ${
                    shake ? 'game-card-shake border-[#FF6B70]' : 'border-white/20'
                  }`}
                />
                <button
                  type="submit"
                  className="min-h-[48px] rounded-2xl bg-[#22C7B8] px-6 text-[15px] font-bold text-[#112A27] hover:bg-[#3AD8C9]"
                >
                  Check
                </button>
              </div>
              <div className="flex items-center justify-between text-xs text-white/60">
                <button
                  type="button"
                  onClick={() => setGuess('')}
                  className="hover:text-white"
                >
                  Clear input
                </button>
                <button
                  type="button"
                  onClick={handleSkip}
                  className="hover:text-white"
                >
                  Skip word
                </button>
              </div>
            </form>
          ) : (
            <div
              className={`rounded-2xl border p-4 text-center space-y-2 ${
                roundState === 'correct'
                  ? 'border-[#22C7B8]/40 bg-[#22C7B8]/15'
                  : 'border-[#FF6B70]/40 bg-[#FF6B70]/15'
              }`}
            >
              <div className="inline-flex items-center gap-2 font-display text-lg font-bold">
                {roundState === 'correct' ? (
                  <CheckCircle2 className="h-5 w-5 text-[#5CE6D9]" aria-hidden="true" />
                ) : (
                  <XCircle className="h-5 w-5 text-[#FF9A9E]" aria-hidden="true" />
                )}
                {roundState === 'correct'
                  ? `Spot on! ${currentRound.word}`
                  : `Answer: ${currentRound.word}`}
              </div>
              <p className="text-sm text-white/80">{currentRound.funNote}</p>
              <button
                type="button"
                onClick={handleNext}
                className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-5 text-sm font-bold text-[#201C2B] hover:bg-[#F3F0FF]"
              >
                {index < WORD_SCRAMBLE_ROUNDS.length - 1 ? 'Next word' : 'See results'}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </GameArenaShell>
  );
};

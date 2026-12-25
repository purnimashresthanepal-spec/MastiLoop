import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronRight,
  Clock,
  Flame,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
import { WORLD_QUIZ_QUESTIONS } from '../../data/seedData';
import type { Person, UserProfile } from '../../types';
import { scoreWorldQuiz } from '../../utils/appLogic';
import {
  GAME_SESSION_LIMITS,
  computeQuizScoreDelta,
  determineMatchWinner,
  getComboMultiplier,
  shuffleWithSeed,
  type GameSessionRecord,
} from '../../utils/gameSessionLogic';
import { updateQuizProgressInFirestore } from '../../services/gameSessionService';
import {
  playGameWinSound,
  playQuizCorrectSound,
  playQuizWrongSound,
  playTimerTickSound,
} from '../../utils/soundEffects';
import { GameArenaShell } from './GameArenaShell';
import { HeadToHeadVictoryCard } from './HeadToHeadVictoryCard';
import { LiveVersusBar } from './LiveVersusBar';
import { MultiplayerLobbyOverlay } from './MultiplayerLobbyOverlay';

interface WorldQuizGameProps {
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

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;
const TOTAL_SEC = GAME_SESSION_LIMITS.QUIZ_SECONDS_PER_QUESTION;
const QUESTIONS_PER_ROUND = 10;
const RING_RADIUS = 20;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const WorldQuizGame: React.FC<WorldQuizGameProps> = ({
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
  const [soloSeed, setSoloSeed] = useState<string>(() => `quiz-${Date.now()}-${Math.random()}`);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [timedOutIds, setTimedOutIds] = useState<Record<string, boolean>>({});
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState<number>(TOTAL_SEC);
  const [floatingPopup, setFloatingPopup] = useState<{
    id: number;
    text: string;
    tone: 'good' | 'miss';
  } | null>(null);
  const [shakeIdx, setShakeIdx] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);

  const popupCounterRef = useRef(0);
  const lastTickRef = useRef<number>(TOTAL_SEC);

  const isLiveSession = Boolean(activeSession && selfUid);
  const isWaitingOrClosed = Boolean(
    isLiveSession && activeSession && activeSession.status !== 'active',
  );
  const isHost = activeSession && selfUid ? activeSession.hostUid === selfUid : true;

  // Deterministic 10-question deck in multiplayer (same order for both friends); fresh random deck in solo
  const quizQuestions = useMemo(() => {
    const seed = isLiveSession && activeSession ? activeSession.id : soloSeed;
    return shuffleWithSeed(WORLD_QUIZ_QUESTIONS, seed).slice(0, QUESTIONS_PER_ROUND);
  }, [isLiveSession, activeSession?.id, soloSeed]);

  const currentQuestion = quizQuestions[Math.min(index, quizQuestions.length - 1)];
  const selectedOption = answers[currentQuestion.id];
  const isTimedOut = Boolean(timedOutIds[currentQuestion.id]);
  const hasAnswered = selectedOption !== undefined || isTimedOut;

  // Reset match state cleanly the exact moment a live invite becomes active
  const sessionStartKey = activeSession ? `${activeSession.id}:${activeSession.status}` : 'solo';
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') return;
    setIndex(0);
    setAnswers({});
    setTimedOutIds({});
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setFloatingPopup(null);
    setShakeIdx(null);
    setFinished(false);
    setTimeLeft(TOTAL_SEC);
    lastTickRef.current = TOTAL_SEC;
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
    setTimeLeft(TOTAL_SEC);
    lastTickRef.current = TOTAL_SEC;
    setShakeIdx(null);
  }, [index, finished]);

  useEffect(() => {
    if (finished || hasAnswered || isWaitingOrClosed) return;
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
  }, [finished, hasAnswered, index, isWaitingOrClosed]);

  useEffect(() => {
    if (finished || hasAnswered || isWaitingOrClosed || timeLeft > 0) return;
    setTimedOutIds((prev) => ({ ...prev, [currentQuestion.id]: true }));
    setStreak(0);
    playQuizWrongSound();
    popupCounterRef.current += 1;
    setFloatingPopup({ id: popupCounterRef.current, text: "Time's up!", tone: 'miss' });

    if (activeSession && selfUid) {
      void updateQuizProgressInFirestore({
        sessionId: activeSession.id,
        isHost,
        score,
        progress: index + 1,
        roundIndex: index + 1,
      }).catch(() => {});
    }
  }, [
    timeLeft,
    finished,
    hasAnswered,
    currentQuestion.id,
    activeSession,
    selfUid,
    isHost,
    score,
    index,
  ]);

  const handleSelect = (optionIdx: number) => {
    if (hasAnswered) return;
    const isCorrect = optionIdx === currentQuestion.correctIndex;
    const delta = computeQuizScoreDelta({
      isCorrect,
      timeLeftSec: timeLeft,
      totalSec: TOTAL_SEC,
      currentStreak: streak,
    });

    const nextScore = score + delta.pointsEarned;
    setScore(nextScore);
    setStreak(delta.nextStreak);
    setBestStreak((prev) => Math.max(prev, delta.nextStreak));
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optionIdx }));

    popupCounterRef.current += 1;
    if (isCorrect) {
      playQuizCorrectSound();
      const multLabel = delta.multiplier > 1 ? ` · ${delta.multiplier}×` : '';
      setFloatingPopup({
        id: popupCounterRef.current,
        text: `+${delta.pointsEarned}${multLabel}`,
        tone: 'good',
      });
    } else {
      playQuizWrongSound();
      setShakeIdx(optionIdx);
      setFloatingPopup({
        id: popupCounterRef.current,
        text: 'Streak reset',
        tone: 'miss',
      });
    }

    if (activeSession && selfUid) {
      void updateQuizProgressInFirestore({
        sessionId: activeSession.id,
        isHost,
        score: nextScore,
        progress: index + 1,
        roundIndex: Math.min(quizQuestions.length, index + 1),
      }).catch(() => {});
    }
  };

  const handleNext = () => {
    if (index < quizQuestions.length - 1) {
      setIndex((prev) => prev + 1);
    } else {
      const result = scoreWorldQuiz(quizQuestions, answers);
      setFinished(true);
      playGameWinSound();
      onComplete(result.badgeTitle, result.correctCount, result.total);
    }
  };

  const handleRestart = () => {
    setSoloSeed(`quiz-${Date.now()}-${Math.random()}`);
    setIndex(0);
    setAnswers({});
    setTimedOutIds({});
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setFloatingPopup(null);
    setShakeIdx(null);
    setFinished(false);
  };

  const timerPct = Math.max(0, Math.min(1, timeLeft / TOTAL_SEC));
  const ringOffset = RING_CIRCUMFERENCE * (1 - timerPct);
  const timerUrgent = !hasAnswered && timeLeft <= 5;
  const multiplier = getComboMultiplier(streak);
  const subtitle = isLiveSession
    ? `Live vs ${opponentHud?.name || 'Friend'}`
    : friendOpponent
      ? `Playing with ${friendOpponent.name}`
      : 'Full-screen warm-up';

  if (isWaitingOrClosed && activeSession && selfUid) {
    return (
      <GameArenaShell
        title="World Quiz"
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
    const result = scoreWorldQuiz(quizQuestions, answers);
    const accuracy = Math.round((result.correctCount / result.total) * 100);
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
        title="World Quiz"
        subtitle={subtitle}
        accent="purple"
        selfPlayer={selfHud}
        opponentPlayer={isLiveSession ? opponentHud : null}
        streakCount={bestStreak}
        multiplier={getComboMultiplier(bestStreak)}
        progressCurrent={quizQuestions.length}
        progressTotal={quizQuestions.length}
        onExit={onBack}
      >
        <div
          data-testid="quiz-victory-screen"
          className="game-pop-in mx-auto w-full max-w-2xl rounded-[28px] border border-white/15 bg-white/[0.08] p-6 text-white backdrop-blur-xl sm:p-8 space-y-6"
        >
          <div className="flex flex-col items-center text-center space-y-3">
            <span className="inline-flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#FFC857] to-[#FF9D42] text-[#201C2B] shadow-xl">
              <Trophy className="h-10 w-10" aria-hidden="true" />
            </span>
            <p className="text-sm font-semibold text-[#5CE6D9]">
              {matchWinner ? matchWinner.headline : 'Round complete'}
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
              {result.badgeTitle}
            </h2>
            <p className="max-w-md text-[15px] text-white/75">{result.summary}</p>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 text-center">
              <p className="text-xs font-medium text-white/60">Score</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#FFD982] tabular-nums">
                {selfHud.score}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 text-center">
              <p className="text-xs font-medium text-white/60">Accuracy</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#5CE6D9] tabular-nums">
                {accuracy}%
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 text-center">
              <p className="text-xs font-medium text-white/60">Best streak</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#FF9A9E] tabular-nums">
                {bestStreak}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#140F26]/60 p-4 space-y-2.5 max-h-52 overflow-y-auto">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-[#FFD982]">
              <Award className="h-4 w-4" aria-hidden="true" />
              Cultural highlights recap
            </p>
            {quizQuestions.map((q) => (
              <p key={q.id} className="text-sm leading-relaxed text-white/80">
                <span className="font-semibold text-white">{q.region}:</span> {q.fact}
              </p>
            ))}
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
                quizQuestions.length
              }
            />
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={isLiveSession && onRematch ? onRematch : handleRestart}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#22C7B8] px-6 py-2.5 text-[15px] font-bold text-[#112A27] transition-transform hover:scale-[1.02] hover:bg-[#3AD8C9]"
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

  const isCorrect = hasAnswered && selectedOption === currentQuestion.correctIndex;

  return (
    <GameArenaShell
      title="World Quiz"
      subtitle={subtitle}
      accent="purple"
      selfPlayer={selfHud}
      opponentPlayer={isLiveSession ? opponentHud : null}
      streakCount={streak}
      multiplier={multiplier}
      progressCurrent={index + (hasAnswered ? 1 : 0)}
      progressTotal={quizQuestions.length}
      onExit={onBack}
    >
      <div className="mx-auto w-full max-w-3xl space-y-5">
        {/* Live race track when synced with a friend */}
        {isLiveSession && activeSession && opponentHud && (
          <LiveVersusBar
            selfName={selfHud.name}
            selfInitials={selfHud.initials}
            selfColor={selfHud.color}
            selfPhotoURL={selfHud.photoURL}
            selfScore={selfHud.score}
            selfProgress={index + (hasAnswered ? 1 : 0)}
            opponentName={opponentHud.name}
            opponentInitials={opponentHud.initials}
            opponentColor={opponentHud.color}
            opponentPhotoURL={opponentHud.photoURL}
            opponentScore={opponentHud.score}
            opponentProgress={isHost ? activeSession.guestProgress : activeSession.hostProgress}
            totalSteps={quizQuestions.length}
            accent="purple"
          />
        )}

        {/* Question card */}
        <article
          key={currentQuestion.id}
          className="game-pop-in relative rounded-[28px] border border-white/15 bg-white/[0.08] p-5 backdrop-blur-xl sm:p-8 space-y-6 shadow-2xl"
        >
          {/* Floating score popup */}
          {floatingPopup && (
            <div
              key={floatingPopup.id}
              aria-live="polite"
              className={`game-float-score pointer-events-none absolute top-4 left-1/2 z-20 rounded-full px-4 py-1.5 font-display text-lg font-bold shadow-lg whitespace-nowrap ${
                floatingPopup.tone === 'good'
                  ? 'bg-[#2BAE7B] text-white'
                  : 'bg-[#FF6B70] text-white'
              }`}
            >
              {floatingPopup.text}
            </div>
          )}

          {/* Card Header: Question counter + SVG countdown ring */}
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5CE6D9]">
                Question {index + 1} of {quizQuestions.length} · {currentQuestion.region}
              </p>
              {streak >= 2 && (
                <p className="inline-flex items-center gap-1 text-xs font-semibold text-[#FFD982]">
                  <Flame className="h-3.5 w-3.5 text-[#FFC857]" aria-hidden="true" />
                  {streak} streak · {multiplier}× bonus active
                </p>
              )}
            </div>

            <div
              className={`relative flex h-13 w-13 shrink-0 items-center justify-center ${
                timerUrgent ? 'game-timer-pulse' : ''
              }`}
              aria-label={`${Math.ceil(timeLeft)} seconds left`}
            >
              <svg className="h-13 w-13 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
                <circle
                  cx="24"
                  cy="24"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="4"
                />
                <circle
                  cx="24"
                  cy="24"
                  r={RING_RADIUS}
                  fill="none"
                  stroke={timerUrgent ? '#FF6B70' : '#22C7B8'}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={ringOffset}
                  className="transition-[stroke-dashoffset] duration-100 linear"
                />
              </svg>
              <span
                className={`absolute font-display text-sm font-bold tabular-nums ${
                  timerUrgent ? 'text-[#FF9A9E]' : 'text-white'
                }`}
              >
                {Math.ceil(timeLeft)}
              </span>
            </div>
          </div>

          <h2 className="font-display text-2xl font-semibold leading-snug text-white sm:text-[30px]">
            {currentQuestion.prompt}
          </h2>

          {/* Answer Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {currentQuestion.options.map((option, optionIdx) => {
              const picked = selectedOption === optionIdx;
              const correctOption = optionIdx === currentQuestion.correctIndex;

              let classes =
                'border-white/15 bg-white/[0.08] text-white hover:border-[#5CE6D9]/60 hover:bg-white/[0.15] hover:-translate-y-0.5';
              let badgeClasses = 'bg-white/15 text-white';

              if (hasAnswered) {
                if (correctOption) {
                  classes = 'border-[#2BAE7B] bg-[#2BAE7B]/25 text-white scale-[1.01]';
                  badgeClasses = 'bg-[#2BAE7B] text-white';
                } else if (picked && !correctOption) {
                  classes = `border-[#FF6B70] bg-[#FF6B70]/25 text-white ${
                    shakeIdx === optionIdx ? 'game-card-shake' : ''
                  }`;
                  badgeClasses = 'bg-[#FF6B70] text-white';
                } else {
                  classes = 'border-white/10 bg-white/[0.04] text-white/45';
                  badgeClasses = 'bg-white/10 text-white/40';
                }
              }

              return (
                <button
                  key={option}
                  type="button"
                  data-sound="custom"
                  disabled={hasAnswered}
                  onClick={() => handleSelect(optionIdx)}
                  className={`flex min-h-[64px] w-full items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left text-[15px] font-medium transition-all duration-200 ${classes}`}
                >
                  <span
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-display text-sm font-bold ${badgeClasses}`}
                  >
                    {OPTION_LETTERS[optionIdx]}
                  </span>
                  <span className="flex-1 leading-snug">{option}</span>
                  {hasAnswered && correctOption && (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#5BE3AB]" aria-hidden="true" />
                  )}
                  {hasAnswered && picked && !correctOption && (
                    <XCircle className="h-5 w-5 shrink-0 text-[#FF9A9E]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          {hasAnswered && (
            <div className="game-pop-in rounded-2xl border border-white/15 bg-[#140F26]/75 p-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="flex items-center gap-1.5 text-sm font-bold text-[#FFD982]">
                  {isTimedOut ? (
                    <>
                      <Clock className="h-4 w-4 text-[#FF9A9E]" aria-hidden="true" />
                      Time ran out — here’s the cultural scoop
                    </>
                  ) : isCorrect ? (
                    'Spot on!'
                  ) : (
                    'Good try — now you know!'
                  )}
                </p>
                <p className="text-sm leading-relaxed text-white/80">{currentQuestion.fact}</p>
              </div>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#6C4CF1] px-6 py-2.5 text-[15px] font-bold text-white transition-transform hover:scale-[1.02] hover:bg-[#7B5EFF] whitespace-nowrap"
              >
                {index < quizQuestions.length - 1 ? 'Next question' : 'See results'}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </article>
      </div>
    </GameArenaShell>
  );
};

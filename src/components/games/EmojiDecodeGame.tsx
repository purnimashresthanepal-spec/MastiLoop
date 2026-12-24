import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ChevronRight, Clock, RotateCcw, Trophy, XCircle } from 'lucide-react';
import { EMOJI_DECODE_ROUNDS } from '../../data/extraGamesData';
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
  playQuizCorrectSound,
  playQuizWrongSound,
  playTimerTickSound,
} from '../../utils/soundEffects';
import { GameArenaShell } from './GameArenaShell';
import { HeadToHeadVictoryCard } from './HeadToHeadVictoryCard';
import { LiveVersusBar } from './LiveVersusBar';
import { MultiplayerLobbyOverlay } from './MultiplayerLobbyOverlay';

interface EmojiDecodeGameProps {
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

const TOTAL_SEC = 14;
const LETTERS = ['A', 'B', 'C', 'D'] as const;

export const EmojiDecodeGame: React.FC<EmojiDecodeGameProps> = ({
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
  const [selected, setSelected] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TOTAL_SEC);
  const [finished, setFinished] = useState(false);
  const [floatingPopup, setFloatingPopup] = useState<{ id: number; text: string; tone: 'good' | 'miss' } | null>(null);
  const popupIdRef = useRef(0);

  const lastTickRef = useRef(TOTAL_SEC);
  const isLiveSession = Boolean(activeSession && selfUid);
  const isWaitingOrClosed = Boolean(
    isLiveSession && activeSession && activeSession.status !== 'active',
  );
  const isHost = activeSession && selfUid ? activeSession.hostUid === selfUid : true;
  const currentRound = EMOJI_DECODE_ROUNDS[index];
  const answered = selected !== null || timedOut;

  const sessionStartKey = activeSession ? `${activeSession.id}:${activeSession.status}` : 'solo';
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') return;
    setIndex(0);
    setSelected(null);
    setTimedOut(false);
    setScore(0);
    setCorrectCount(0);
    setStreak(0);
    setBestStreak(0);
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
    setSelected(null);
    setTimedOut(false);
    setTimeLeft(TOTAL_SEC);
    lastTickRef.current = TOTAL_SEC;
  }, [index, finished]);

  useEffect(() => {
    if (finished || answered || isWaitingOrClosed) return;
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
  }, [finished, answered, index, isWaitingOrClosed]);

  useEffect(() => {
    if (finished || answered || isWaitingOrClosed || timeLeft > 0) return;
    setTimedOut(true);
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
  }, [timeLeft, finished, answered, activeSession, selfUid, isHost, score, index]);

  const handleChoose = (optionIdx: number) => {
    if (answered) return;
    const isCorrect = optionIdx === currentRound.correctIndex;
    const delta = computeQuizScoreDelta({
      isCorrect,
      timeLeftSec: timeLeft,
      totalSec: TOTAL_SEC,
      currentStreak: streak,
    });
    const nextScore = score + delta.pointsEarned;
    setSelected(optionIdx);
    setScore(nextScore);
    setStreak(delta.nextStreak);
    setBestStreak((prev) => Math.max(prev, delta.nextStreak));
    if (isCorrect) {
      setCorrectCount((prev) => prev + 1);
      popupIdRef.current += 1;
      setFloatingPopup({
        id: popupIdRef.current,
        text: delta.multiplier > 1 ? `+${delta.pointsEarned} · ${delta.multiplier}×` : `+${delta.pointsEarned}`,
        tone: 'good',
      });
      if (delta.nextStreak >= 2) {
        playComboUpSound();
      } else {
        playQuizCorrectSound();
      }
    } else {
      popupIdRef.current += 1;
      setFloatingPopup({ id: popupIdRef.current, text: 'Oops! Try next', tone: 'miss' });
      playQuizWrongSound();
    }

    if (activeSession && selfUid) {
      void updateQuizProgressInFirestore({
        sessionId: activeSession.id,
        isHost,
        score: nextScore,
        progress: index + 1,
        roundIndex: Math.min(EMOJI_DECODE_ROUNDS.length, index + 1),
      }).catch(() => {});
    }
  };

  const handleNext = () => {
    if (index < EMOJI_DECODE_ROUNDS.length - 1) {
      setIndex((prev) => prev + 1);
    } else {
      setFinished(true);
      playGameWinSound();
      const badge =
        correctCount >= 6
          ? 'Emoji Decoder'
          : correctCount >= 4
            ? 'Clue Catcher'
            : 'Emoji Explorer';
      onComplete(badge, correctCount, EMOJI_DECODE_ROUNDS.length);
    }
  };

  const handleRestart = () => {
    setIndex(0);
    setScore(0);
    setCorrectCount(0);
    setStreak(0);
    setBestStreak(0);
    setFinished(false);
  };

  const subtitle = isLiveSession
    ? `Live vs ${opponentHud?.name || 'Friend'}`
    : friendOpponent
      ? `Playing with ${friendOpponent.name}`
      : 'Fast emoji clues';

  if (isWaitingOrClosed && activeSession && selfUid) {
    return (
      <GameArenaShell
        title="Emoji Decode"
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
        title="Emoji Decode"
        subtitle={subtitle}
        accent="purple"
        selfPlayer={selfHud}
        opponentPlayer={isLiveSession ? opponentHud : null}
        streakCount={bestStreak}
        multiplier={getComboMultiplier(bestStreak)}
        progressCurrent={EMOJI_DECODE_ROUNDS.length}
        progressTotal={EMOJI_DECODE_ROUNDS.length}
        onExit={onBack}
      >
        <div className="game-pop-in mx-auto w-full max-w-xl rounded-[28px] border border-white/15 bg-white/[0.08] p-6 text-white backdrop-blur-xl sm:p-8 space-y-6 text-center">
          <span className="mx-auto inline-flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#6C4CF1] to-[#22C7B8] text-white shadow-xl">
            <Trophy className="h-10 w-10" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-[#5CE6D9]">
              {matchWinner ? matchWinner.headline : 'All emoji clues decoded!'}
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold">
              {correctCount >= 6
                ? 'Emoji Decoder'
                : correctCount >= 4
                  ? 'Clue Catcher'
                  : 'Emoji Explorer'}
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
              <p className="text-xs text-white/60">Correct</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#5CE6D9] tabular-nums">
                {correctCount}/{EMOJI_DECODE_ROUNDS.length}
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
                EMOJI_DECODE_ROUNDS.length
              }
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
      title="Emoji Decode"
      subtitle={subtitle}
      accent="purple"
      selfPlayer={selfHud}
      opponentPlayer={isLiveSession ? opponentHud : null}
      streakCount={streak}
      multiplier={getComboMultiplier(streak)}
      progressCurrent={index + (answered ? 1 : 0)}
      progressTotal={EMOJI_DECODE_ROUNDS.length}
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
            selfProgress={index + (answered ? 1 : 0)}
            opponentName={opponentHud.name}
            opponentInitials={opponentHud.initials}
            opponentColor={opponentHud.color}
            opponentPhotoURL={opponentHud.photoURL}
            opponentScore={opponentHud.score}
            opponentProgress={isHost ? activeSession.guestProgress : activeSession.hostProgress}
            totalSteps={EMOJI_DECODE_ROUNDS.length}
            accent="purple"
          />
        )}
        <div
          key={currentRound.id}
          className="game-flip-in relative rounded-[26px] border border-white/15 bg-white/[0.08] p-5 backdrop-blur-xl sm:p-7 space-y-6"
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
            <span className="rounded-xl bg-[#6C4CF1]/30 px-3 py-1 text-xs font-semibold text-[#D6CBFF]">
              {currentRound.category} · Clue {index + 1}/{EMOJI_DECODE_ROUNDS.length}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-sm font-bold tabular-nums ${
                timeLeft <= 4 && !answered
                  ? 'game-timer-pulse bg-[#FF6B70]/25 text-[#FF9A9E]'
                  : 'bg-white/10 text-white'
              }`}
            >
              <Clock className="h-4 w-4" aria-hidden="true" />
              {Math.ceil(timeLeft)}s
            </span>
          </div>

          <div className="rounded-3xl border border-white/10 bg-[#140F26]/65 py-8 px-4 text-center">
            <p className="game-emoji-float inline-block text-5xl tracking-[0.2em] sm:text-6xl" aria-label="Emoji clue">
              {currentRound.emojis}
            </p>
            <p className="mt-3 text-sm text-white/60">What do these emojis describe?</p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {currentRound.options.map((opt, idx) => {
              const isCorrectOpt = idx === currentRound.correctIndex;
              const isChosen = selected === idx;
              let btnClass =
                'border-white/15 bg-white/[0.07] text-white hover:border-[#22C7B8]/70 hover:bg-white/[0.14]';
              if (answered) {
                if (isCorrectOpt) {
                  btnClass = 'border-[#22C7B8] bg-[#22C7B8]/25 text-white';
                } else if (isChosen) {
                  btnClass = 'border-[#FF6B70] bg-[#FF6B70]/25 text-white';
                } else {
                  btnClass = 'border-white/10 bg-white/[0.04] text-white/50';
                }
              }
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={answered}
                  onClick={() => handleChoose(idx)}
                  className={`flex min-h-[56px] items-center gap-3 rounded-2xl border px-4 py-3 text-left text-[15px] font-semibold transition-all ${btnClass}`}
                >
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/15 text-xs font-bold">
                    {LETTERS[idx]}
                  </span>
                  <span className="flex-1">{opt}</span>
                  {answered && isCorrectOpt && (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#5CE6D9]" aria-hidden="true" />
                  )}
                  {answered && isChosen && !isCorrectOpt && (
                    <XCircle className="h-5 w-5 shrink-0 text-[#FF9A9E]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          {answered && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-[#140F26]/70 px-4 py-3">
              <p className="text-sm text-white/85 flex-1">
                {timedOut ? "Time's up! " : ''}
                {currentRound.note}
              </p>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[#22C7B8] px-4 text-sm font-bold text-[#112A27] hover:bg-[#3AD8C9]"
              >
                {index < EMOJI_DECODE_ROUNDS.length - 1 ? 'Next clue' : 'Finish'}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </GameArenaShell>
  );
};

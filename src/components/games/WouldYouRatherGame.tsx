import React, { useState } from 'react';
import { ChevronRight, Plus, RotateCcw, Trophy } from 'lucide-react';
import {
  INITIAL_WOULD_YOU_RATHER,
  type WouldYouRatherPrompt,
} from '../../data/extraGamesData';
import type { Person, UserProfile } from '../../types';
import {
  determineMatchWinner,
  type GameSessionRecord,
} from '../../utils/gameSessionLogic';
import { updateQuizProgressInFirestore } from '../../services/gameSessionService';
import {
  playChoicePickSound,
  playGameWinSound,
  playPopSound,
  playTapSound,
} from '../../utils/soundEffects';
import { GameArenaShell } from './GameArenaShell';

interface WouldYouRatherGameProps {
  profile?: UserProfile;
  activeSession?: GameSessionRecord | null;
  selfUid?: string;
  friendOpponent?: Person | null;
  onBack: () => void;
  onComplete: (badgeTitle: string, correctCount: number, total: number) => void;
}

export const WouldYouRatherGame: React.FC<WouldYouRatherGameProps> = ({
  profile,
  activeSession = null,
  selfUid,
  friendOpponent = null,
  onBack,
  onComplete,
}) => {
  const [prompts, setPrompts] = useState<WouldYouRatherPrompt[]>(INITIAL_WOULD_YOU_RATHER);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<'A' | 'B' | null>(null);
  const [score, setScore] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [customA, setCustomA] = useState('');
  const [customB, setCustomB] = useState('');

  const isLiveSession = Boolean(activeSession && selfUid);
  const isHost = activeSession && selfUid ? activeSession.hostUid === selfUid : true;
  const current = prompts[index];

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

  const handlePick = (side: 'A' | 'B') => {
    if (picked) return;
    playChoicePickSound();
    setPicked(side);
    const nextScore = score + 100;
    const nextCount = answeredCount + 1;
    setScore(nextScore);
    setAnsweredCount(nextCount);

    if (activeSession && selfUid) {
      void updateQuizProgressInFirestore({
        sessionId: activeSession.id,
        isHost,
        score: nextScore,
        progress: nextCount,
        roundIndex: index + 1,
      }).catch(() => {});
    }
  };

  const handleNext = () => {
    if (index < prompts.length - 1) {
      setPicked(null);
      setIndex((prev) => prev + 1);
    } else {
      setFinished(true);
      playGameWinSound();
      onComplete('Icebreaker Champ', answeredCount, prompts.length);
    }
  };

  const handleAddPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    const a = customA.trim();
    const b = customB.trim();
    if (!a || !b) return;
    const newItem: WouldYouRatherPrompt = {
      id: `wyr-custom-${Date.now()}`,
      category: 'Custom',
      optionA: a,
      emojiA: '✨',
      percentA: 50,
      optionB: b,
      emojiB: '🔥',
      authorName: profile?.displayName || 'You',
    };
    setPrompts((prev) => [...prev, newItem]);
    setCustomA('');
    setCustomB('');
    setShowAddForm(false);
    playPopSound();
  };

  const handleRestart = () => {
    setIndex(0);
    setPicked(null);
    setScore(0);
    setAnsweredCount(0);
    setFinished(false);
  };

  const subtitle = isLiveSession
    ? `Live vs ${opponentHud?.name || 'Friend'}`
    : friendOpponent
      ? `Playing with ${friendOpponent.name}`
      : 'Fun party dilemmas';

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
        title="Would You Rather"
        subtitle={subtitle}
        accent="coral"
        selfPlayer={selfHud}
        opponentPlayer={isLiveSession ? opponentHud : null}
        progressCurrent={prompts.length}
        progressTotal={prompts.length}
        onExit={onBack}
      >
        <div className="game-pop-in mx-auto w-full max-w-xl rounded-[28px] border border-white/15 bg-white/[0.08] p-6 text-white backdrop-blur-xl sm:p-8 space-y-6 text-center">
          <span className="mx-auto inline-flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#FF6B70] to-[#FFC857] text-[#201C2B] shadow-xl">
            <Trophy className="h-10 w-10" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-[#FF9A9E]">
              {matchWinner ? matchWinner.headline : 'All dilemmas answered!'}
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold">Icebreaker Champ</h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
              <p className="text-xs text-white/60">Score</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#FFD982] tabular-nums">
                {selfHud.score}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
              <p className="text-xs text-white/60">Picked</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#5CE6D9] tabular-nums">
                {answeredCount}/{prompts.length}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#FF6B70] px-6 py-2.5 text-[15px] font-bold text-white hover:bg-[#F1585D]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Play again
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

  const pctA = current.percentA;
  const pctB = 100 - current.percentA;

  return (
    <GameArenaShell
      title="Would You Rather"
      subtitle={subtitle}
      accent="coral"
      selfPlayer={selfHud}
      opponentPlayer={isLiveSession ? opponentHud : null}
      progressCurrent={index + (picked ? 1 : 0)}
      progressTotal={prompts.length}
      onExit={onBack}
    >
      <div className="mx-auto w-full max-w-2xl space-y-5">
        <div
          key={current.id}
          className="game-flip-in rounded-[26px] border border-white/15 bg-white/[0.08] p-5 backdrop-blur-xl sm:p-7 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-xl bg-[#FF6B70]/25 px-3 py-1 text-xs font-semibold text-[#FFB2B5]">
              {current.category} · {index + 1}/{prompts.length}
            </span>
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add your own
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddPrompt}
              className="rounded-2xl border border-white/15 bg-[#140F26]/70 p-4 space-y-2.5"
            >
              <input
                type="text"
                value={customA}
                onChange={(e) => setCustomA(e.target.value)}
                maxLength={80}
                placeholder="Option A (e.g. Fly like a bird)"
                className="min-h-[42px] w-full rounded-xl border border-white/20 bg-white/10 px-3 text-sm text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-[#FF6B70]"
              />
              <input
                type="text"
                value={customB}
                onChange={(e) => setCustomB(e.target.value)}
                maxLength={80}
                placeholder="Option B (e.g. Breathe underwater)"
                className="min-h-[42px] w-full rounded-xl border border-white/20 bg-white/10 px-3 text-sm text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-[#FF6B70]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="min-h-[36px] rounded-xl px-3 text-xs font-semibold text-white/70 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[36px] rounded-xl bg-[#FF6B70] px-4 text-xs font-bold text-white hover:bg-[#F1585D]"
                >
                  Add dilemma
                </button>
              </div>
            </form>
          )}

          <h2 className="text-center font-display text-2xl font-bold text-white">
            Would you rather...
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handlePick('A')}
              className={`relative overflow-hidden rounded-3xl border-2 p-5 text-left transition-all min-h-[140px] flex flex-col justify-between ${
                picked === 'A'
                  ? 'border-[#22C7B8] bg-[#22C7B8]/25'
                  : 'border-white/15 bg-white/[0.08] hover:border-[#FF6B70]/70 hover:bg-white/[0.14]'
              }`}
            >
              <span className="game-emoji-float inline-block text-4xl">{current.emojiA}</span>
              <p className="mt-3 font-display text-base font-bold leading-snug text-white">
                {current.optionA}
              </p>
              {picked && (
                <div className="mt-3 space-y-1">
                  <div className="h-2 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-[#22C7B8] transition-all duration-500"
                      style={{ width: `${pctA}%` }}
                    />
                  </div>
                  <p className="text-xs font-bold text-[#5CE6D9] tabular-nums">
                    {pctA}% picked this
                  </p>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => handlePick('B')}
              className={`relative overflow-hidden rounded-3xl border-2 p-5 text-left transition-all min-h-[140px] flex flex-col justify-between ${
                picked === 'B'
                  ? 'border-[#FFC857] bg-[#FFC857]/20'
                  : 'border-white/15 bg-white/[0.08] hover:border-[#FFC857]/70 hover:bg-white/[0.14]'
              }`}
            >
              <span className="game-emoji-float inline-block text-4xl">{current.emojiB}</span>
              <p className="mt-3 font-display text-base font-bold leading-snug text-white">
                {current.optionB}
              </p>
              {picked && (
                <div className="mt-3 space-y-1">
                  <div className="h-2 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full bg-[#FFC857] transition-all duration-500"
                      style={{ width: `${pctB}%` }}
                    />
                  </div>
                  <p className="text-xs font-bold text-[#FFD982] tabular-nums">
                    {pctB}% picked this
                  </p>
                </div>
              )}
            </button>
          </div>

          {picked && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-white px-6 text-[15px] font-bold text-[#201C2B] hover:bg-[#F3F0FF]"
              >
                {index < prompts.length - 1 ? 'Next dilemma' : 'See summary'}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </GameArenaShell>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Lock,
  MapPin,
  RotateCcw,
  Search,
  ShieldAlert,
  Trophy,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { IMPOSTER_CASES, type ImposterCase } from '../../data/imposterCasesData';
import { IMPOSTER_CLUE_IMAGES } from '../../data/imposterClueImages';
import type { Person, UserProfile } from '../../types';
import {
  decodeGameEvent,
  determineMatchWinner,
  encodeImposterVote,
  getComboMultiplier,
  shuffleWithSeed,
  type GameGuessRecord,
  type GameSessionRecord,
} from '../../utils/gameSessionLogic';
import {
  sendGameGuessInFirestore,
  subscribeToGameGuesses,
  updateQuizProgressInFirestore,
} from '../../services/gameSessionService';
import {
  playCardFlipSound,
  playGameWinSound,
  playQuizCorrectSound,
  playQuizWrongSound,
  playTapSound,
} from '../../utils/soundEffects';
import { AnimatedSuspectAvatar, type SuspectMood } from './AnimatedSuspectAvatar';
import { GameArenaShell } from './GameArenaShell';
import { HeadToHeadVictoryCard } from './HeadToHeadVictoryCard';
import { LiveVersusBar } from './LiveVersusBar';
import { MultiplayerLobbyOverlay } from './MultiplayerLobbyOverlay';

interface ClueImageFrameProps {
  src: string;
  alt: string;
  clueNumber: number;
  onZoom: () => void;
}

const ClueImageFrame: React.FC<ClueImageFrameProps> = ({
  src,
  alt,
  clueNumber,
  onZoom,
}) => {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setFailed(false);
  }, [src]);

  return (
    <button
      type="button"
      onClick={onZoom}
      aria-label={`Zoom in on Clue ${clueNumber} evidence photo`}
      className="group relative aspect-[4/3] w-full overflow-hidden bg-[#161029] cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5CE6D9]"
    >
      {!loaded && !failed && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-gradient-to-br from-[#2B2046] via-[#1E1734] to-[#172834]"
        />
      )}
      {failed ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-gradient-to-br from-[#2B1F42] to-[#151D30] px-4 text-center text-white/75">
          <KeyRound className="h-6 w-6 text-[#5CE6D9]" aria-hidden="true" />
          <span className="text-xs font-semibold">Clue {clueNumber} evidence</span>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          decoding="async"
          loading="eager"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover transition-all duration-300 group-hover:scale-[1.04] ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/70 via-black/25 to-transparent p-2.5">
        <span className="rounded-lg bg-black/65 px-2 py-0.5 text-[11px] font-bold text-[#FFD982] backdrop-blur-sm">
          Clue {clueNumber}
        </span>
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-black/60 text-white/90 backdrop-blur-sm transition-colors group-hover:bg-[#22C7B8]/80">
          <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </div>
      <span className="pointer-events-none absolute right-2 bottom-2 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white/85 backdrop-blur-sm">
        Tap to zoom
      </span>
    </button>
  );
};

interface ImposterGameProps {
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

const CASES_PER_MATCH = 3;

function computeDetectivePoints(cluesRevealed: number, currentStreak: number): number {
  const baseByClues =
    cluesRevealed <= 1 ? 400 : cluesRevealed === 2 ? 300 : cluesRevealed === 3 ? 225 : 150;
  return baseByClues * getComboMultiplier(currentStreak + 1);
}

export const ImposterGame: React.FC<ImposterGameProps> = ({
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
  const [soloSeed, setSoloSeed] = useState<string>(() => `solo-${Date.now()}-${Math.random()}`);
  const [caseIndex, setCaseIndex] = useState(0);
  const [cluesRevealed, setCluesRevealed] = useState(1);
  const [inspectedSuspectId, setInspectedSuspectId] = useState<string | null>(null);
  const [clearedIds, setClearedIds] = useState<string[]>([]);
  const [accusedByCase, setAccusedByCase] = useState<Record<string, string>>({});
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [liveGuesses, setLiveGuesses] = useState<GameGuessRecord[]>([]);
  const [zoomedClue, setZoomedClue] = useState<{
    index: number;
    image: string;
    text: string;
  } | null>(null);
  const lastLiveKeyRef = useRef<string | null>(null);

  const isLiveSession = Boolean(activeSession && selfUid);
  const isWaitingOrClosed = Boolean(
    isLiveSession && activeSession && activeSession.status !== 'active',
  );
  const isHost = activeSession && selfUid ? activeSession.hostUid === selfUid : true;

  const deckSeed = isLiveSession && activeSession ? activeSession.id : soloSeed;
  const matchCases: ImposterCase[] = useMemo(() => {
    const shuffled = shuffleWithSeed(IMPOSTER_CASES, deckSeed);
    return shuffled.slice(0, Math.min(CASES_PER_MATCH, shuffled.length));
  }, [deckSeed]);

  const currentCase = matchCases[Math.min(caseIndex, matchCases.length - 1)];
  const accusedId = currentCase ? accusedByCase[currentCase.id] ?? null : null;
  const hasAccused = accusedId !== null;
  const isCorrect = hasAccused && accusedId === currentCase.imposterId;

  // Reset match state whenever a live session transitions into active play
  useEffect(() => {
    if (!isLiveSession || !activeSession) {
      lastLiveKeyRef.current = null;
      return;
    }
    const key = `${activeSession.id}:${activeSession.status}`;
    if (activeSession.status === 'active' && lastLiveKeyRef.current !== key) {
      lastLiveKeyRef.current = key;
      setCaseIndex(0);
      setCluesRevealed(1);
      setInspectedSuspectId(null);
      setClearedIds([]);
      setAccusedByCase({});
      setScore(0);
      setStreak(0);
      setBestStreak(0);
      setCorrectCount(0);
      setFinished(false);
      setLiveGuesses([]);
      setZoomedClue(null);
    }
  }, [isLiveSession, activeSession?.id, activeSession?.status]);

  useEffect(() => {
    if (!zoomedClue) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomedClue(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [zoomedClue]);

  // Silently preload the current case's compressed clue images so unlocks feel instant
  useEffect(() => {
    if (!currentCase) return;
    const imgs = IMPOSTER_CLUE_IMAGES[currentCase.id];
    if (!imgs) return;
    imgs.forEach((url) => {
      const preloader = new Image();
      preloader.decoding = 'async';
      preloader.src = url;
    });
  }, [currentCase?.id]);

  useEffect(() => {
    if (!isLiveSession || !activeSession || activeSession.status !== 'active') return;
    return subscribeToGameGuesses(activeSession.id, setLiveGuesses);
  }, [isLiveSession, activeSession?.id, activeSession?.status]);

  // Decode opponent's accusation vote for the current case
  const opponentVoteForCase = useMemo(() => {
    if (!isLiveSession || !selfUid) return null;
    for (const g of liveGuesses) {
      if (g.senderUid === selfUid) continue;
      const ev = decodeGameEvent(g.text);
      if (ev.kind === 'imp_vote' && ev.roundIndex === caseIndex) {
        return { suspectId: ev.suspectId, isCorrect: ev.isCorrect };
      }
    }
    return null;
  }, [liveGuesses, isLiveSession, selfUid, caseIndex]);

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

  const opponentProgress = isLiveSession && activeSession
    ? isHost
      ? activeSession.guestProgress
      : activeSession.hostProgress
    : 0;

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

  const handleRevealNextClue = () => {
    if (cluesRevealed >= currentCase.clues.length || hasAccused) return;
    playCardFlipSound();
    setCluesRevealed((prev) => Math.min(currentCase.clues.length, prev + 1));
  };

  const handleToggleClear = (suspectId: string) => {
    if (hasAccused) return;
    playTapSound();
    setClearedIds((prev) =>
      prev.includes(suspectId) ? prev.filter((id) => id !== suspectId) : [...prev, suspectId],
    );
  };

  const handleAccuse = (suspectId: string) => {
    if (hasAccused || isWaitingOrClosed) return;
    const caught = suspectId === currentCase.imposterId;
    const pointsEarned = caught ? computeDetectivePoints(cluesRevealed, streak) : 0;
    const nextScore = score + pointsEarned;
    const nextStreak = caught ? streak + 1 : 0;
    const nextCorrect = correctCount + (caught ? 1 : 0);

    setAccusedByCase((prev) => ({ ...prev, [currentCase.id]: suspectId }));
    setScore(nextScore);
    setStreak(nextStreak);
    setBestStreak((prev) => Math.max(prev, nextStreak));
    setCorrectCount(nextCorrect);

    if (caught) {
      playQuizCorrectSound();
    } else {
      playQuizWrongSound();
    }

    if (isLiveSession && activeSession && selfUid && activeSession.status === 'active') {
      void sendGameGuessInFirestore({
        sessionId: activeSession.id,
        senderUid: selfUid,
        senderName: profile?.displayName || 'You',
        text: encodeImposterVote(caseIndex, suspectId, caught),
        matched: caught,
      }).catch(() => {});
      void updateQuizProgressInFirestore({
        sessionId: activeSession.id,
        isHost,
        score: nextScore,
        progress: caseIndex + 1,
        roundIndex: Math.min(matchCases.length, caseIndex + 1),
      }).catch(() => {});
    }
  };

  const handleNextCase = () => {
    if (caseIndex < matchCases.length - 1) {
      playCardFlipSound();
      setCaseIndex((prev) => prev + 1);
      setCluesRevealed(1);
      setInspectedSuspectId(null);
      setClearedIds([]);
      setZoomedClue(null);
    } else {
      setZoomedClue(null);
      setFinished(true);
      playGameWinSound();
      const badgeTitle =
        correctCount === matchCases.length
          ? 'Master Detective'
          : correctCount >= 2
            ? 'Sharp Sleuth'
            : 'Rookie Investigator';
      onComplete(badgeTitle, correctCount, matchCases.length);
    }
  };

  const handleRestart = () => {
    setSoloSeed(`solo-${Date.now()}-${Math.random()}`);
    setCaseIndex(0);
    setCluesRevealed(1);
    setInspectedSuspectId(null);
    setClearedIds([]);
    setAccusedByCase({});
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setCorrectCount(0);
    setFinished(false);
    setZoomedClue(null);
  };

  const subtitle = isLiveSession
    ? `Live detective duel vs ${opponentHud?.name || 'Friend'}`
    : friendOpponent
      ? `Mystery night with ${friendOpponent.name}`
      : 'Find the sneaky imposter';

  if (isWaitingOrClosed && activeSession && selfUid) {
    return (
      <GameArenaShell
        title="Imposter Mystery"
        subtitle={subtitle}
        accent="coral"
        selfPlayer={selfHud}
        opponentPlayer={opponentHud}
        progressCurrent={0}
        progressTotal={matchCases.length}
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
    const badgeTitle =
      correctCount === matchCases.length
        ? 'Master Detective'
        : correctCount >= 2
          ? 'Sharp Sleuth'
          : 'Rookie Investigator';
    const matchWinner =
      isLiveSession && activeSession
        ? determineMatchWinner({
            hostScore: isHost ? selfHud.score : activeSession.hostScore,
            guestScore: isHost ? activeSession.guestScore : selfHud.score,
            hostName: isHost ? selfHud.name : activeSession.hostName,
            guestName: isHost ? activeSession.guestName : selfHud.name,
          })
        : null;
    const opponentFinished = isLiveSession && opponentProgress >= matchCases.length;

    return (
      <GameArenaShell
        title="Imposter Mystery"
        subtitle={subtitle}
        accent="coral"
        selfPlayer={selfHud}
        opponentPlayer={isLiveSession ? opponentHud : null}
        streakCount={bestStreak}
        multiplier={getComboMultiplier(bestStreak)}
        progressCurrent={matchCases.length}
        progressTotal={matchCases.length}
        onExit={onBack}
      >
        <div
          data-testid="imposter-victory-screen"
          className="game-pop-in mx-auto w-full max-w-2xl rounded-[28px] border border-white/15 bg-white/[0.08] p-6 text-center text-white backdrop-blur-xl sm:p-8 space-y-6"
        >
          <span className="mx-auto inline-flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#FF6B70] to-[#FFC857] text-[#201C2B] shadow-xl">
            <Trophy className="h-10 w-10" aria-hidden="true" />
          </span>

          <div>
            <p className="text-sm font-semibold text-[#FF9A9E]">
              {isLiveSession && !opponentFinished
                ? `Waiting for ${opponentHud?.name || 'your friend'} to solve the final case…`
                : matchWinner
                  ? matchWinner.headline
                  : 'All cases closed!'}
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold">{badgeTitle}</h2>
            <p className="mt-1 text-sm text-white/75">
              You exposed {correctCount} out of {matchCases.length} imposters!
            </p>
          </div>

          {isLiveSession && opponentHud ? (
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
              opponentFinished={opponentFinished}
              extraNote={`Cases solved: ${correctCount}/${matchCases.length} · Best streak: ${bestStreak}`}
            />
          ) : (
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
                  {correctCount}/{matchCases.length}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5">
                <p className="text-xs text-white/60">Streak</p>
                <p className="mt-1 font-display text-2xl font-bold text-[#FF9A9E] tabular-nums">
                  {bestStreak}
                </p>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={isLiveSession && onRematch ? onRematch : handleRestart}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#FF6B70] px-6 py-2.5 text-[15px] font-bold text-white hover:bg-[#F1585D]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {isLiveSession && onRematch ? 'Rematch (new cases)' : 'New cases'}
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

  const realImposter = currentCase.suspects.find((s) => s.id === currentCase.imposterId);
  const potentialReward = computeDetectivePoints(cluesRevealed, streak);
  const opponentStatusText = opponentVoteForCase
    ? hasAccused
      ? opponentVoteForCase.isCorrect
        ? 'Caught the imposter!'
        : 'Missed this case!'
      : 'Locked accusation!'
    : 'Investigating clues…';

  return (
    <GameArenaShell
      title="Imposter Mystery"
      subtitle={subtitle}
      accent="coral"
      selfPlayer={selfHud}
      opponentPlayer={isLiveSession ? opponentHud : null}
      streakCount={streak}
      multiplier={getComboMultiplier(streak)}
      progressCurrent={caseIndex + (hasAccused ? 1 : 0)}
      progressTotal={matchCases.length}
      onExit={onBack}
    >
      <div className="mx-auto w-full max-w-4xl space-y-4">
        {isLiveSession && opponentHud && (
          <LiveVersusBar
            selfName={selfHud.name}
            selfInitials={selfHud.initials}
            selfColor={selfHud.color}
            selfPhotoURL={selfHud.photoURL}
            selfScore={selfHud.score}
            selfProgress={caseIndex + (hasAccused ? 1 : 0)}
            opponentName={opponentHud.name}
            opponentInitials={opponentHud.initials}
            opponentColor={opponentHud.color}
            opponentPhotoURL={opponentHud.photoURL}
            opponentScore={opponentHud.score}
            opponentProgress={opponentProgress}
            totalSteps={matchCases.length}
            accent="coral"
            opponentStatusText={opponentStatusText}
          />
        )}

        {/* Case Briefing Card */}
        <section
          key={currentCase.id}
          className="game-pop-in rounded-[26px] border border-[#FF6B70]/30 bg-gradient-to-br from-[#2B1538]/90 via-[#1E1438]/90 to-[#141736]/90 p-5 text-white shadow-2xl backdrop-blur-xl sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FF6B70]/25 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#FFB2B5]">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                Case {caseIndex + 1} of {matchCases.length}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/80">
                <MapPin className="h-3 w-3 text-[#5CE6D9]" aria-hidden="true" />
                {currentCase.location} · {currentCase.timeOfEvent}
              </span>
            </div>
            {!hasAccused && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FFC857]/20 px-3 py-1 text-xs font-bold text-[#FFD982] tabular-nums">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                Worth +{potentialReward} pts
              </span>
            )}
          </div>

          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight sm:text-[26px]">
              {currentCase.title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-white/80 sm:text-[15px]">
              {currentCase.incidentSummary}
            </p>
          </div>

          {/* Progressive Clue Board */}
          <div className="rounded-2xl border border-white/12 bg-black/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5CE6D9]">
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                Evidence clues ({cluesRevealed}/{currentCase.clues.length})
              </p>
              {!hasAccused && cluesRevealed < currentCase.clues.length && (
                <button
                  type="button"
                  onClick={handleRevealNextClue}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#5CE6D9]/40 bg-[#22C7B8]/20 px-3 text-xs font-bold text-[#5CE6D9] hover:bg-[#22C7B8]/30 cursor-pointer"
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  Unlock clue #{cluesRevealed + 1}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {currentCase.clues.map((clue, idx) => {
                const unlocked = hasAccused || idx < cluesRevealed;
                const clueImages = IMPOSTER_CLUE_IMAGES[currentCase.id];
                const clueImage = clueImages ? clueImages[idx] : undefined;
                const canUnlockNow = !unlocked && !hasAccused && idx === cluesRevealed;

                if (!unlocked) {
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!canUnlockNow}
                      onClick={canUnlockNow ? handleRevealNextClue : undefined}
                      className={`group flex flex-col overflow-hidden rounded-2xl border border-dashed text-left transition-all ${
                        canUnlockNow
                          ? 'border-[#5CE6D9]/45 bg-[#22C7B8]/[0.07] hover:bg-[#22C7B8]/[0.13] cursor-pointer'
                          : 'border-white/15 bg-white/[0.03] cursor-default'
                      }`}
                    >
                      <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-white/[0.05] to-black/30 px-4 text-center">
                        <span
                          className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl border ${
                            canUnlockNow
                              ? 'border-[#5CE6D9]/45 bg-[#22C7B8]/20 text-[#5CE6D9]'
                              : 'border-white/15 bg-white/[0.05] text-white/45'
                          }`}
                        >
                          <Lock className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <p className="text-xs font-bold uppercase tracking-wider text-white/75">
                          Evidence #{idx + 1} locked
                        </p>
                        <p className="max-w-[200px] text-[11px] leading-snug text-white/50">
                          {canUnlockNow
                            ? 'Tap to unlock & inspect this evidence photo'
                            : 'Unlock earlier clues first to view this photo'}
                        </p>
                      </div>
                      <div className="px-3.5 py-2.5 text-xs text-white/45">
                        <span className="font-bold text-[#FFD982]/70">Clue {idx + 1}: </span>
                        Fewer clues earn a higher bonus!
                      </div>
                    </button>
                  );
                }

                return (
                  <div
                    key={idx}
                    className="game-flip-in flex flex-col overflow-hidden rounded-2xl border border-[#5CE6D9]/30 bg-white/[0.08] transition-all"
                  >
                    {clueImage && (
                      <ClueImageFrame
                        src={clueImage}
                        alt={`Clue ${idx + 1} evidence photo for ${currentCase.title}`}
                        clueNumber={idx + 1}
                        onZoom={() => {
                          playTapSound();
                          setZoomedClue({ index: idx, image: clueImage, text: clue });
                        }}
                      />
                    )}
                    <div className="px-3.5 py-2.5 text-xs leading-relaxed text-white/90 sm:text-[13px]">
                      {!clueImage && (
                        <span className="font-bold text-[#FFD982]">Clue {idx + 1}: </span>
                      )}
                      {clue}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Suspects Grid */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h3 className="font-display text-base font-bold text-white">
              Suspects — tap to inspect, clear, or accuse
            </h3>
            <span className="text-xs text-white/65">
              5 suspects · 1 imposter
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {currentCase.suspects.map((suspect) => {
              const isCleared = clearedIds.includes(suspect.id);
              const isInspected = inspectedSuspectId === suspect.id;
              const isImposter = suspect.id === currentCase.imposterId;
              const wasAccused = accusedId === suspect.id;
              const oppPicked =
                hasAccused && opponentVoteForCase?.suspectId === suspect.id;

              let borderClass = 'border-white/15 bg-white/[0.07] hover:border-[#FF9A9E]/60';
              if (hasAccused) {
                if (isImposter) {
                  borderClass = 'border-[#FF6B70] bg-[#FF6B70]/25 ring-2 ring-[#FF6B70]/40';
                } else if (wasAccused && !isImposter) {
                  borderClass = 'border-[#FFC857] bg-[#FFC857]/15';
                } else {
                  borderClass = 'border-white/10 bg-white/[0.04] opacity-75';
                }
              } else if (isCleared) {
                borderClass = 'border-white/10 bg-white/[0.03] opacity-55';
              } else if (isInspected) {
                borderClass = 'border-[#5CE6D9] bg-[#22C7B8]/15';
              }

              return (
                <article
                  key={suspect.id}
                  className={`flex flex-col rounded-2xl border p-4 text-white transition-all ${borderClass}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setInspectedSuspectId((prev) =>
                        prev === suspect.id ? null : suspect.id,
                      );
                    }}
                    className="flex w-full items-center gap-3 text-left cursor-pointer"
                  >
                    <div className="relative shrink-0">
                      <AnimatedSuspectAvatar
                        seed={`${currentCase.id}:${suspect.id}`}
                        name={suspect.name}
                        color={suspect.avatarColor}
                        size="md"
                        mood={
                          (hasAccused
                            ? isImposter
                              ? 'imposter'
                              : wasAccused
                                ? 'wrong'
                                : 'cleared'
                            : isCleared
                              ? 'cleared'
                              : isInspected
                                ? 'suspicious'
                                : 'neutral') as SuspectMood
                        }
                      />
                      <span
                        aria-hidden="true"
                        className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#1B1333] text-xs shadow-sm"
                      >
                        {suspect.emoji}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4
                          className={`font-display text-base font-bold ${
                            isCleared && !hasAccused ? 'line-through text-white/60' : 'text-white'
                          }`}
                        >
                          {suspect.name}
                        </h4>
                        {hasAccused && isImposter && (
                          <span className="rounded-md bg-[#FF6B70] px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-white">
                            Imposter
                          </span>
                        )}
                        {oppPicked && opponentHud && (
                          <span className="rounded-md bg-[#22C7B8]/30 px-1.5 py-0.5 text-[10px] font-bold text-[#5CE6D9]">
                            {opponentHud.name}&apos;s vote
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#5CE6D9]">{suspect.role}</p>
                    </div>
                  </button>

                  <p className="mt-3 text-xs leading-relaxed text-white/80">
                    <span className="font-semibold text-white">Alibi:</span> &ldquo;{suspect.alibi}&rdquo;
                  </p>

                  {(isInspected || hasAccused) && (
                    <p className="mt-2 rounded-xl bg-black/25 px-2.5 py-2 text-[11px] leading-relaxed text-[#FFD982]">
                      <span className="font-bold">Suspicious note:</span> {suspect.suspiciousHint}
                    </p>
                  )}

                  {!hasAccused && (
                    <div className="mt-auto flex items-center gap-2 pt-3">
                      <button
                        type="button"
                        onClick={() => handleToggleClear(suspect.id)}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white/85 hover:bg-white/20 cursor-pointer"
                      >
                        {isCleared ? (
                          <>
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Restore
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                            Clear
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAccuse(suspect.id)}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#FF6B70] px-3 text-xs font-bold text-white hover:bg-[#F1585D] cursor-pointer"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        Accuse
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        {/* Verdict Banner */}
        {hasAccused && (
          <div className="game-pop-in flex flex-col gap-4 rounded-[24px] border border-white/15 bg-[#140F26]/85 p-5 text-white shadow-2xl sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              {realImposter && (
                <AnimatedSuspectAvatar
                  seed={`${currentCase.id}:${realImposter.id}`}
                  name={realImposter.name}
                  color={realImposter.avatarColor}
                  size="lg"
                  mood="imposter"
                />
              )}
              <div className="space-y-1.5">
                <p className="flex items-center gap-2 text-base font-bold">
                  {isCorrect ? (
                    <>
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-[#5BE3AB]" aria-hidden="true" />
                      <span className="text-[#5BE3AB]">
                        Case solved! It was {realImposter?.name} (+{computeDetectivePoints(cluesRevealed, Math.max(0, streak - 1))} pts)
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-5 w-5 shrink-0 text-[#FF9A9E]" aria-hidden="true" />
                      <span className="text-[#FF9A9E]">
                        Wrong suspect! The real imposter was {realImposter?.name}.
                      </span>
                    </>
                  )}
                </p>
                <p className="text-sm leading-relaxed text-white/80">
                  {currentCase.solutionSummary}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleNextCase}
              className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-[#FF6B70] px-6 text-[15px] font-bold text-white hover:bg-[#F1585D] cursor-pointer whitespace-nowrap"
            >
              {caseIndex < matchCases.length - 1 ? 'Next case' : 'See verdict'}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Evidence Lightbox */}
      {zoomedClue && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Clue ${zoomedClue.index + 1} evidence photo`}
          onClick={() => setZoomedClue(null)}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="game-pop-in relative w-full max-w-2xl overflow-hidden rounded-[24px] border border-white/20 bg-[#171129] text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#FFD982]">
                <KeyRound className="h-4 w-4 text-[#5CE6D9]" aria-hidden="true" />
                Clue {zoomedClue.index + 1} Evidence
              </span>
              <button
                type="button"
                onClick={() => setZoomedClue(null)}
                aria-label="Close evidence photo"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="bg-black/60">
              <img
                src={zoomedClue.image}
                alt={`Clue ${zoomedClue.index + 1} evidence photo`}
                className="max-h-[65vh] w-full object-contain"
              />
            </div>
            <p className="px-4 py-3.5 text-sm leading-relaxed text-white/90">
              {zoomedClue.text}
            </p>
          </div>
        </div>
      )}
    </GameArenaShell>
  );
};

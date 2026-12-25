import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Clock,
  Eraser,
  Paintbrush,
  RefreshCw,
  Send,
  Trash2,
  Undo2,
} from 'lucide-react';
import { DRAW_PROMPTS } from '../../data/seedData';
import type { Person, UserProfile } from '../../types';
import {
  GAME_SESSION_LIMITS,
  compactStrokeList,
  decodeDrawStroke,
  decodeGameEvent,
  encodeDrawRoundGuess,
  shuffleWithSeed,
  type DrawPoint,
  type DrawStroke,
  type GameGuessRecord,
  type GameSessionRecord,
} from '../../utils/gameSessionLogic';
import {
  sendGameGuessInFirestore,
  subscribeToGameGuesses,
  updateDrawStateInFirestore,
} from '../../services/gameSessionService';
import { playMatchFoundSound, playTapSound } from '../../utils/soundEffects';
import { GameArenaShell } from './GameArenaShell';
import { MultiplayerLobbyOverlay } from './MultiplayerLobbyOverlay';

interface DrawGuessGameProps {
  profile?: UserProfile;
  activeSession?: GameSessionRecord | null;
  invitedSessions?: GameSessionRecord[];
  selfUid?: string;
  friendOpponent?: Person | null;
  onBack: () => void;
  onRematch?: () => void;
  onPlaySolo?: () => void;
  onShareSuccess: (word: string) => void;
  onGuessMatch?: (word: string) => void;
}

const BRUSH_COLORS = [
  { name: 'Deep Ink', value: '#201C2B' },
  { name: 'Brand Purple', value: '#6C4CF1' },
  { name: 'Fresh Aqua', value: '#22C7B8' },
  { name: 'Play Coral', value: '#FF6B70' },
  { name: 'Sunshine', value: '#FFC857' },
  { name: 'Emerald', value: '#2BAE7B' },
  { name: 'Ocean Blue', value: '#3B82F6' },
  { name: 'Berry Pink', value: '#EC4899' },
] as const;

const BRUSH_SIZES = [4, 8, 14] as const;
const ROUND_SECONDS = GAME_SESSION_LIMITS.DRAW_SECONDS_PER_ROUND;

function maskWord(word: string): string {
  return word
    .split('')
    .map((ch) => (ch === ' ' ? '   ' : '_'))
    .join(' ');
}

export const DrawGuessGame: React.FC<DrawGuessGameProps> = ({
  profile,
  activeSession = null,
  invitedSessions = [],
  selfUid,
  friendOpponent = null,
  onBack,
  onRematch,
  onPlaySolo,
  onShareSuccess,
  onGuessMatch,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const activeStrokeRef = useRef<DrawStroke | null>(null);
  const lastSyncRef = useRef(0);
  const lastLiveKeyRef = useRef<string | null>(null);
  const celebratedRoundsRef = useRef<Set<string>>(new Set());

  const [soloDeckSeed] = useState<string>(() => `draw-${Date.now()}-${Math.random()}`);
  const [promptIndex, setPromptIndex] = useState(0);
  const [brushColor, setBrushColor] = useState<string>('#6C4CF1');
  const [brushSize, setBrushSize] = useState<number>(8);
  const [tool, setTool] = useState<'brush' | 'eraser'>('brush');
  const [localStrokes, setLocalStrokes] = useState<DrawStroke[]>([]);
  const [optimisticStrokes, setOptimisticStrokes] = useState<DrawStroke[] | null>(null);
  const [localGuesses, setLocalGuesses] = useState<
    { id: string; author: string; text: string; matched: boolean }[]
  >([]);
  const [liveGuesses, setLiveGuesses] = useState<GameGuessRecord[]>([]);
  const [customGuess, setCustomGuess] = useState('');
  const [roundShared, setRoundShared] = useState(false);
  const [matchBanner, setMatchBanner] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState<number>(ROUND_SECONDS);

  const isLiveSession = Boolean(activeSession && selfUid);
  const isWaitingOrClosed = Boolean(
    isLiveSession && activeSession && activeSession.status !== 'active',
  );
  const isHost = activeSession && selfUid ? activeSession.hostUid === selfUid : true;

  // Deterministic shuffled deck per live session (both players share identical words) or fresh random order in solo
  const promptDeck = useMemo(
    () => shuffleWithSeed(DRAW_PROMPTS, isLiveSession && activeSession ? activeSession.id : soloDeckSeed),
    [isLiveSession, activeSession?.id, soloDeckSeed],
  );

  const effectivePromptIndex = isLiveSession
    ? activeSession!.drawPromptIndex % promptDeck.length
    : promptIndex % promptDeck.length;
  const currentPrompt = promptDeck[effectivePromptIndex];
  const isDrawer = isLiveSession ? activeSession!.drawerUid === selfUid : true;
  const roundKey = isLiveSession && activeSession
    ? `${activeSession.id}:${activeSession.roundIndex}:${effectivePromptIndex}`
    : `local:${effectivePromptIndex}`;

  const serverStrokes: DrawStroke[] = useMemo(
    () =>
      isLiveSession && activeSession
        ? (activeSession.drawStrokes ?? [])
            .map(decodeDrawStroke)
            .filter((s): s is DrawStroke => s !== null)
        : [],
    [isLiveSession, activeSession?.drawStrokes],
  );

  // Merge optimistic strokes during live drawing so the drawer never sees strokes flicker away
  const strokesToRender: DrawStroke[] = isLiveSession
    ? optimisticStrokes ?? serverStrokes
    : localStrokes;

  useEffect(() => {
    if (!isLiveSession || !activeSession) {
      lastLiveKeyRef.current = null;
      return;
    }
    const key = `${activeSession.id}:${activeSession.status}`;
    if (activeSession.status === 'active' && lastLiveKeyRef.current !== key) {
      lastLiveKeyRef.current = key;
      celebratedRoundsRef.current.clear();
      setLocalStrokes([]);
      setOptimisticStrokes(null);
      setLiveGuesses([]);
      setMatchBanner(null);
      setScore(0);
      setStreak(0);
      setTimeLeft(ROUND_SECONDS);
    }
  }, [isLiveSession, activeSession?.id, activeSession?.status]);

  useEffect(() => {
    if (!isLiveSession || !activeSession || activeSession.status !== 'active') return;
    return subscribeToGameGuesses(activeSession.id, setLiveGuesses);
  }, [isLiveSession, activeSession?.id, activeSession?.status]);

  // Clear optimistic overlay once Firestore echoes back at least as many strokes (or an empty clear)
  useEffect(() => {
    if (!isLiveSession || optimisticStrokes === null) return;
    if (serverStrokes.length === optimisticStrokes.length) {
      setOptimisticStrokes(null);
    }
  }, [isLiveSession, serverStrokes, optimisticStrokes]);

  useEffect(() => {
    setTimeLeft(ROUND_SECONDS);
    setMatchBanner(null);
    setOptimisticStrokes(null);
    activeStrokeRef.current = null;
  }, [effectivePromptIndex, activeSession?.roundIndex]);

  useEffect(() => {
    if (matchBanner || isWaitingOrClosed) return;
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [effectivePromptIndex, matchBanner, isWaitingOrClosed]);

  // Trigger celebration on BOTH drawer and guesser devices when a matching guess arrives
  useEffect(() => {
    if (!isLiveSession || !activeSession || activeSession.status !== 'active') return;
    if (celebratedRoundsRef.current.has(roundKey)) return;
    const foundMatch = liveGuesses.some((g) => {
      if (!g.matched) return false;
      const ev = decodeGameEvent(g.text);
      if (ev.kind === 'draw_guess') {
        return ev.roundIndex === effectivePromptIndex;
      }
      return ev.kind === 'plain_guess';
    });
    if (foundMatch) {
      celebratedRoundsRef.current.add(roundKey);
      setMatchBanner(`MATCH! ${currentPrompt.word}`);
      setStreak((prev) => prev + 1);
      if (isDrawer) {
        setScore((prev) => prev + 50);
      }
      playMatchFoundSound();
      onGuessMatch?.(currentPrompt.word);
    }
  }, [
    isLiveSession,
    activeSession,
    liveGuesses,
    effectivePromptIndex,
    roundKey,
    currentPrompt.word,
    isDrawer,
    onGuessMatch,
  ]);

  const paintStrokes = useCallback((strokes: DrawStroke[], liveStroke: DrawStroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const drawOne = (stroke: DrawStroke) => {
      if (stroke.points.length === 0) return;
      const sx = canvas.width / 1000;
      const sy = canvas.height / 1000;
      const scaleWidth = Math.max(2, stroke.size * 1.6);

      if (stroke.points.length === 1) {
        ctx.fillStyle = stroke.color;
        ctx.beginPath();
        ctx.arc(stroke.points[0].x * sx, stroke.points[0].y * sy, scaleWidth / 2, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = scaleWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x * sx, stroke.points[0].y * sy);
      for (let i = 1; i < stroke.points.length; i += 1) {
        ctx.lineTo(stroke.points[i].x * sx, stroke.points[i].y * sy);
      }
      ctx.stroke();
    };

    for (const s of strokes) drawOne(s);
    if (liveStroke) drawOne(liveStroke);
  }, []);

  useEffect(() => {
    paintStrokes(strokesToRender, activeStrokeRef.current);
  }, [strokesToRender, paintStrokes]);

  const getNormalizedPoint = (event: React.PointerEvent<HTMLCanvasElement>): DrawPoint => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 1000;
    const ny = ((event.clientY - rect.top) / Math.max(1, rect.height)) * 1000;
    return {
      x: Math.max(0, Math.min(1000, Math.round(nx))),
      y: Math.max(0, Math.min(1000, Math.round(ny))),
    };
  };

  const syncStrokesToSession = (nextStrokes: DrawStroke[], force = false) => {
    if (!activeSession || !selfUid) return;
    const now = Date.now();
    if (!force && now - lastSyncRef.current < 600) return;
    lastSyncRef.current = now;
    void updateDrawStateInFirestore({
      sessionId: activeSession.id,
      drawStrokes: compactStrokeList(nextStrokes),
    }).catch(() => {});
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(event.pointerId);
    drawingRef.current = true;

    const pt = getNormalizedPoint(event);
    const activeColor = tool === 'eraser' ? '#FFFFFF' : brushColor;
    const activeSize = tool === 'eraser' ? Math.max(14, brushSize * 2) : brushSize;

    const stroke: DrawStroke = {
      color: activeColor,
      size: activeSize,
      points: [pt],
    };
    activeStrokeRef.current = stroke;
    paintStrokes(strokesToRender, stroke);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !activeStrokeRef.current) return;
    const pt = getNormalizedPoint(event);
    const pts = activeStrokeRef.current.points;
    const last = pts[pts.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 4) return;
    pts.push(pt);
    paintStrokes(strokesToRender, activeStrokeRef.current);
  };

  const handlePointerUp = () => {
    if (!drawingRef.current || !activeStrokeRef.current) return;
    drawingRef.current = false;
    const finishedStroke = activeStrokeRef.current;
    activeStrokeRef.current = null;

    const next = [...strokesToRender, finishedStroke].slice(-GAME_SESSION_LIMITS.MAX_STROKES);
    if (isLiveSession) {
      setOptimisticStrokes(next);
    } else {
      setLocalStrokes(next);
    }
    paintStrokes(next, null);
    syncStrokesToSession(next, true);
  };

  const handleUndo = () => {
    if (!isDrawer || strokesToRender.length === 0) return;
    playTapSound();
    const next = strokesToRender.slice(0, -1);
    if (isLiveSession) {
      setOptimisticStrokes(next);
    } else {
      setLocalStrokes(next);
    }
    paintStrokes(next, null);
    syncStrokesToSession(next, true);
  };

  const clearCanvas = () => {
    if (!isDrawer) return;
    playTapSound();
    setRoundShared(false);
    setMatchBanner(null);
    paintStrokes([], null);
    if (isLiveSession && activeSession) {
      setOptimisticStrokes([]);
      syncStrokesToSession([], true);
    } else {
      setLocalStrokes([]);
      setLocalGuesses([]);
    }
  };

  const nextPrompt = (swapTurn = false) => {
    playTapSound();
    const nextIdx = (effectivePromptIndex + 1) % promptDeck.length;
    setPromptIndex(nextIdx);
    setLocalStrokes([]);
    setOptimisticStrokes(null);
    setRoundShared(false);
    setMatchBanner(null);
    setTimeLeft(ROUND_SECONDS);
    if (!isLiveSession) {
      setLocalGuesses([]);
    }
    paintStrokes([], null);
    if (isLiveSession && activeSession) {
      const nextDrawer = swapTurn
        ? activeSession.drawerUid === activeSession.hostUid
          ? activeSession.guestUid
          : activeSession.hostUid
        : activeSession.drawerUid;
      void updateDrawStateInFirestore({
        sessionId: activeSession.id,
        drawPromptIndex: nextIdx,
        drawStrokes: [],
        drawerUid: nextDrawer,
        roundIndex: activeSession.roundIndex + 1,
      }).catch(() => {});
    }
  };

  const triggerMatchCelebration = (word: string, bonus = 150) => {
    setMatchBanner(`MATCH! ${word}`);
    setScore((prev) => prev + bonus);
    setStreak((prev) => prev + 1);
    playMatchFoundSound();
    onGuessMatch?.(word);
  };

  const handleShareDrawing = () => {
    setRoundShared(true);
    setScore((prev) => prev + 100);
    setLocalGuesses((prev) => [
      ...prev,
      {
        id: `share-${Date.now()}`,
        author: friendOpponent?.name || 'Circle',
        text: `Wait… is that a ${currentPrompt.word.toLowerCase()}?`,
        matched: true,
      },
    ]);
    setMatchBanner(`MATCH! ${currentPrompt.word}`);
    playMatchFoundSound();
    onShareSuccess(currentPrompt.word);
  };

  const handleGuessSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = customGuess.trim();
    if (!cleaned || isWaitingOrClosed) return;
    const isRealMatch = cleaned.toLowerCase().includes(currentPrompt.word.toLowerCase());
    const matched = isLiveSession
      ? !isDrawer && isRealMatch && !celebratedRoundsRef.current.has(roundKey)
      : isRealMatch;
    setCustomGuess('');

    if (isLiveSession && activeSession && selfUid) {
      void sendGameGuessInFirestore({
        sessionId: activeSession.id,
        senderUid: selfUid,
        senderName: profile?.displayName || 'You',
        text: encodeDrawRoundGuess(effectivePromptIndex, cleaned),
        matched,
      }).catch(() => {});
      if (matched) {
        celebratedRoundsRef.current.add(roundKey);
        const nextHost = isHost ? activeSession.hostScore + 150 : activeSession.hostScore + 50;
        const nextGuest = isHost ? activeSession.guestScore + 50 : activeSession.guestScore + 150;
        void updateDrawStateInFirestore({
          sessionId: activeSession.id,
          hostScore: nextHost,
          guestScore: nextGuest,
        }).catch(() => {});
        triggerMatchCelebration(currentPrompt.word, 150);
      }
      return;
    }

    setLocalGuesses((prev) => [
      ...prev,
      {
        id: `g-${Date.now()}`,
        author: 'You',
        text: cleaned,
        matched,
      },
    ]);
    if (matched) {
      triggerMatchCelebration(currentPrompt.word);
    }
  };

  const displayedGuesses = isLiveSession
    ? liveGuesses
        .map((g) => {
          const ev = decodeGameEvent(g.text);
          if (ev.kind === 'draw_guess') {
            if (ev.roundIndex !== effectivePromptIndex) return null;
            return { id: g.id, author: g.senderName, text: ev.text, matched: g.matched };
          }
          if (ev.kind === 'plain_guess') {
            return { id: g.id, author: g.senderName, text: ev.text, matched: g.matched };
          }
          return null;
        })
        .filter((g): g is { id: string; author: string; text: string; matched: boolean } => g !== null)
    : localGuesses;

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
    name: profile?.displayName || 'You',
    initials: profile?.avatarInitials || 'YO',
    color: profile?.avatarColor || '#6C4CF1',
    photoURL: profile?.photoURL,
    score: isLiveSession
      ? Math.max(score, isHost ? activeSession!.hostScore : activeSession!.guestScore)
      : score,
    label: 'You',
  };

  const subtitle = isLiveSession
    ? isDrawer
      ? `You are drawing · Live with ${opponentHud?.name || 'Friend'}`
      : `${opponentHud?.name || 'Friend'} is drawing · Guess the word!`
    : friendOpponent
      ? `Sketch studio with ${friendOpponent.name}`
      : 'High-DPI sketch studio';

  if (isWaitingOrClosed && activeSession && selfUid) {
    return (
      <GameArenaShell
        title="Draw & Guess"
        subtitle={subtitle}
        accent="aqua"
        selfPlayer={selfHud}
        opponentPlayer={opponentHud}
        progressCurrent={0}
        progressTotal={ROUND_SECONDS}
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

  return (
    <GameArenaShell
      title="Draw & Guess"
      subtitle={subtitle}
      accent="aqua"
      selfPlayer={selfHud}
      opponentPlayer={opponentHud}
      streakCount={streak}
      multiplier={streak >= 2 ? 2 : 1}
      progressCurrent={ROUND_SECONDS - timeLeft}
      progressTotal={ROUND_SECONDS}
      onExit={onBack}
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
        {/* Studio Canvas Column */}
        <section className="lg:col-span-8 flex flex-col gap-3 rounded-[26px] border border-white/15 bg-white/[0.08] p-4 backdrop-blur-xl sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5CE6D9]">
                {isDrawer ? 'Your secret prompt' : 'Guess the secret sketch'}
              </p>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-[26px]">
                {isDrawer ? currentPrompt.word : maskWord(currentPrompt.word)}
              </h2>
              {isDrawer && <p className="text-xs text-white/70">{currentPrompt.hint}</p>}
            </div>

            <div className="flex items-center gap-2">
              <span
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-bold tabular-nums ${
                  timeLeft <= 10
                    ? 'game-timer-pulse border-[#FF6B70]/60 bg-[#FF6B70]/25 text-[#FF9A9E]'
                    : 'border-white/15 bg-white/10 text-white'
                }`}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                {timeLeft}s
              </span>
              {isLiveSession && (
                <button
                  type="button"
                  onClick={() => nextPrompt(true)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-sm font-semibold text-white hover:bg-white/20"
                >
                  <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Swap turn</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => nextPrompt(false)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-sm font-semibold text-white hover:bg-white/20"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                New word
              </button>
            </div>
          </div>

          <div className="keep-light-surface relative overflow-hidden rounded-2xl border-2 border-white/20 bg-white shadow-inner">
            <canvas
              ref={canvasRef}
              width={1280}
              height={720}
              data-testid="draw-canvas"
              aria-label={`Drawing canvas for prompt ${isDrawer ? currentPrompt.word : 'mystery sketch'}`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className={`keep-light-surface aspect-[16/9] w-full touch-none bg-white ${
                isDrawer ? 'cursor-crosshair' : 'cursor-default'
              }`}
            />

            {matchBanner && (
              <div
                data-testid="draw-match-banner"
                className="game-pop-in pointer-events-none absolute inset-0 flex items-center justify-center bg-[#140F26]/55 backdrop-blur-[2px]"
              >
                <div className="rounded-3xl border-2 border-[#FFC857] bg-gradient-to-br from-[#2BAE7B] to-[#1A8D61] px-7 py-5 text-center shadow-2xl">
                  <p className="text-sm font-bold uppercase tracking-wider text-[#FFD982]">
                    Awesome sketch!
                  </p>
                  <p className="mt-1 font-display text-3xl font-extrabold text-white">
                    {matchBanner}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Drawing Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Brush color">
              {BRUSH_COLORS.map((color) => (
                <button
                  key={color.value}
                  type="button"
                  disabled={!isDrawer}
                  onClick={() => {
                    setTool('brush');
                    setBrushColor(color.value);
                  }}
                  aria-label={`Brush color ${color.name}`}
                  aria-pressed={tool === 'brush' && brushColor === color.value}
                  className={`h-8 w-8 rounded-lg transition-transform disabled:opacity-40 ${
                    tool === 'brush' && brushColor === color.value
                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#221A44] scale-110'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: color.value }}
                />
              ))}

              <div className="ml-1 flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 p-1">
                <button
                  type="button"
                  disabled={!isDrawer}
                  onClick={() => setTool('brush')}
                  aria-label="Brush tool"
                  aria-pressed={tool === 'brush'}
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${
                    tool === 'brush' ? 'bg-[#6C4CF1] text-white' : 'text-white/75'
                  }`}
                >
                  <Paintbrush className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={!isDrawer}
                  onClick={() => setTool('eraser')}
                  aria-label="Eraser tool"
                  aria-pressed={tool === 'eraser'}
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${
                    tool === 'eraser' ? 'bg-[#6C4CF1] text-white' : 'text-white/75'
                  }`}
                >
                  <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                {BRUSH_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    disabled={!isDrawer}
                    onClick={() => setBrushSize(sz)}
                    aria-label={`Brush size ${sz}`}
                    aria-pressed={brushSize === sz}
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${
                      brushSize === sz
                        ? 'border-[#5CE6D9] bg-[#5CE6D9]/20'
                        : 'border-white/15 bg-white/5'
                    }`}
                  >
                    <span
                      className="rounded-full bg-white"
                      style={{ width: Math.min(14, sz + 2), height: Math.min(14, sz + 2) }}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!isDrawer || strokesToRender.length === 0}
                onClick={handleUndo}
                aria-label="Undo last stroke"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-sm font-semibold text-white hover:bg-white/20 disabled:opacity-40"
              >
                <Undo2 className="h-4 w-4" aria-hidden="true" />
                Undo
              </button>
              <button
                type="button"
                disabled={!isDrawer}
                onClick={clearCanvas}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-sm font-semibold text-white hover:bg-white/20 disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Clear
              </button>
              {!isLiveSession && (
                <button
                  type="button"
                  disabled={strokesToRender.length === 0}
                  onClick={handleShareDrawing}
                  className="inline-flex h-10 items-center rounded-xl bg-[#22C7B8] px-4 text-sm font-bold text-[#112A27] hover:bg-[#3AD8C9] disabled:opacity-45"
                >
                  Share to circle
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Live Guessing Board */}
        <aside className="lg:col-span-4 flex flex-col rounded-[26px] border border-white/15 bg-white/[0.08] p-4 backdrop-blur-xl sm:p-5">
          <h3 className="font-display text-lg font-bold text-white">Guessing board</h3>
          <p className="mt-1 text-xs text-white/70">
            {isLiveSession
              ? 'Type hints or guesses — synced live with your friend!'
              : roundShared
                ? 'Your sketch is live with your circle!'
                : 'Sketch a clue, then share or type a matching guess.'}
          </p>

          <div className="mt-3 flex-1 space-y-2 overflow-y-auto min-h-[160px] max-h-[340px] pr-1">
            {displayedGuesses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.04] p-4 text-sm text-white/60">
                Guesses will pop up here live during the round.
              </div>
            ) : (
              displayedGuesses.map((g) => (
                <div
                  key={g.id}
                  className={`game-pop-in rounded-2xl px-3.5 py-2.5 text-sm ${
                    g.matched
                      ? 'border border-[#2BAE7B]/60 bg-[#2BAE7B]/25 text-white'
                      : 'border border-white/10 bg-white/[0.07] text-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{g.author}</span>
                    {g.matched && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#5BE3AB]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Match!
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-white/90">{g.text}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleGuessSubmit} className="mt-4 flex items-center gap-2">
            <label htmlFor="draw-guess-input" className="sr-only">
              Write a hint or guess
            </label>
            <input
              id="draw-guess-input"
              type="text"
              maxLength={GAME_SESSION_LIMITS.MAX_GUESSES_TEXT}
              value={customGuess}
              onChange={(e) => setCustomGuess(e.target.value)}
              placeholder={isDrawer ? 'Drop a friendly hint…' : 'Type your guess…'}
              className="min-h-[44px] flex-1 rounded-xl border border-white/20 bg-white/10 px-3.5 text-sm text-white placeholder:text-white/50 focus:border-[#5CE6D9] focus:bg-white/15 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send hint or guess"
              className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl bg-[#6C4CF1] text-white hover:bg-[#7B5EFF]"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </aside>
      </div>
    </GameArenaShell>
  );
};

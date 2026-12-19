import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Dices,
  Disc3,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  MAX_WHEEL_ITEMS,
  PARTY_SOUNDS,
  VIBE_TRACKS,
  WHEEL_DECKS,
  computeWheelTargetRotation,
  flipCoinResult,
  getDailyVibeFortune,
  parseCustomWheelEntry,
  rollDiceValues,
  type PartySoundId,
  type VibeTrackId,
  type WheelDeckId,
} from '../utils/entertainmentLogic';
import {
  playCoinFlipSound,
  playDiceRattleSound,
  playPartySound,
  playWheelTickSound,
  startVibeTrackLoop,
  type VibeLoopHandle,
} from '../utils/partyAudio';
import { playGameWinSound, triggerHaptic } from '../utils/soundEffects';
import { RealisticCoin, RealisticDie } from './fun/RealisticPartyPieces';
import { RealisticSpinWheel } from './fun/RealisticSpinWheel';

type FunSubTab = 'wheel' | 'soundboard' | 'lounge' | 'dice';

const CUSTOM_WHEEL_STORAGE_KEY = 'mastiloop_custom_wheel_items_v1';

interface EntertainmentHubProps {
  userName?: string;
}

function loadCustomWheelItems(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_WHEEL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string').slice(0, MAX_WHEEL_ITEMS)
      : [];
  } catch {
    return [];
  }
}

export const EntertainmentHub: React.FC<EntertainmentHubProps> = ({ userName = 'friend' }) => {
  const [subTab, setSubTab] = useState<FunSubTab>('wheel');

  // Spin Wheel state
  const [deckId, setDeckId] = useState<WheelDeckId>('dares');
  const [customItems, setCustomItems] = useState<string[]>(loadCustomWheelItems);
  const [newEntry, setNewEntry] = useState('');
  const [wheelRotation, setWheelRotation] = useState(0);
  const [flapperKickDeg, setFlapperKickDeg] = useState(0);
  const [lightPhase, setLightPhase] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [winnerText, setWinnerText] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const spinRafRef = useRef<number | null>(null);
  const flapperResetRef = useRef<number | null>(null);
  const lastPegIndexRef = useRef<number | null>(null);
  const lightTimerRef = useRef<number | null>(null);

  // Soundboard state
  const [activePadId, setActivePadId] = useState<PartySoundId | null>(null);
  const padResetRef = useRef<number | null>(null);

  // Vibe Lounge state
  const [playingTrackId, setPlayingTrackId] = useState<VibeTrackId | null>(null);
  const [loungeVolume, setLoungeVolume] = useState(0.55);
  const loopHandleRef = useRef<VibeLoopHandle | null>(null);

  // Dice & Coin state
  const [diceCount, setDiceCount] = useState<1 | 2>(2);
  const [diceValues, setDiceValues] = useState<number[]>([3, 5]);
  const [diceRolling, setDiceRolling] = useState(false);
  const [coinSide, setCoinSide] = useState<'Heads' | 'Tails'>('Heads');
  const [coinFlipping, setCoinFlipping] = useState(false);

  const activeDeck = WHEEL_DECKS.find((d) => d.id === deckId) ?? WHEEL_DECKS[0];
  const wheelItems = useMemo(() => {
    const merged = [...customItems, ...activeDeck.items];
    return merged.slice(0, MAX_WHEEL_ITEMS);
  }, [customItems, activeDeck]);

  const dateKey = new Date().toISOString().slice(0, 10);
  const dailyFortune = useMemo(
    () => getDailyVibeFortune(dateKey, userName),
    [dateKey, userName],
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_WHEEL_STORAGE_KEY, JSON.stringify(customItems));
    } catch {
      // Ignore storage errors
    }
  }, [customItems]);

  useEffect(() => {
    lightTimerRef.current = window.setInterval(() => {
      setLightPhase((prev) => (prev + 1) % 6);
    }, isSpinning ? 95 : 520);
    return () => {
      if (lightTimerRef.current !== null) {
        window.clearInterval(lightTimerRef.current);
        lightTimerRef.current = null;
      }
    };
  }, [isSpinning]);

  useEffect(() => {
    return () => {
      if (spinRafRef.current !== null) window.cancelAnimationFrame(spinRafRef.current);
      if (flapperResetRef.current !== null) window.clearTimeout(flapperResetRef.current);
      if (lightTimerRef.current !== null) window.clearInterval(lightTimerRef.current);
      if (padResetRef.current !== null) window.clearTimeout(padResetRef.current);
      loopHandleRef.current?.stop();
      loopHandleRef.current = null;
    };
  }, []);

  const handleCopy = (text: string, key: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedKey(key);
    triggerHaptic('light');
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  const handleSpinWheel = () => {
    if (isSpinning || wheelItems.length < 2) return;
    const count = wheelItems.length;
    const sliceDeg = 360 / count;
    const winnerIndex = Math.floor(Math.random() * count);
    const startRotation = wheelRotation;
    const targetRotation = computeWheelTargetRotation(
      startRotation,
      winnerIndex,
      count,
      5 + Math.floor(Math.random() * 2),
    );
    const totalDelta = targetRotation - startRotation;
    const durationMs = 4200;
    const startTime = performance.now();

    setWinnerText(null);
    setIsSpinning(true);
    triggerHaptic('medium');
    lastPegIndexRef.current = Math.floor(startRotation / sliceDeg);

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      // Smooth realistic wheel deceleration curve (fast launch -> long dramatic slow-down)
      const eased = 1 - Math.pow(1 - t, 4.2);
      const currentDeg = startRotation + totalDelta * eased;
      setWheelRotation(currentDeg);

      const pegIndex = Math.floor(currentDeg / sliceDeg);
      if (lastPegIndexRef.current !== null && pegIndex !== lastPegIndexRef.current) {
        lastPegIndexRef.current = pegIndex;
        const speedIntensity = Math.max(0.45, 1.15 - t * 0.65);
        playWheelTickSound(speedIntensity);
        setFlapperKickDeg(-24 * (0.65 + (1 - t) * 0.45));
        if (flapperResetRef.current !== null) window.clearTimeout(flapperResetRef.current);
        flapperResetRef.current = window.setTimeout(() => setFlapperKickDeg(0), 65);
      }

      if (t < 1) {
        spinRafRef.current = window.requestAnimationFrame(step);
      } else {
        spinRafRef.current = null;
        setWheelRotation(targetRotation);
        setFlapperKickDeg(0);
        setIsSpinning(false);
        setWinnerText(wheelItems[winnerIndex]);
        playGameWinSound();
      }
    };

    spinRafRef.current = window.requestAnimationFrame(step);
  };

  const handleAddCustomWheelItem = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = parseCustomWheelEntry(newEntry);
    if (!clean) return;
    setCustomItems((prev) => {
      if (prev.includes(clean)) return prev;
      return [clean, ...prev].slice(0, MAX_WHEEL_ITEMS);
    });
    setNewEntry('');
    triggerHaptic('light');
  };

  const handleTriggerSoundPad = (id: PartySoundId) => {
    playPartySound(id);
    setActivePadId(id);
    if (padResetRef.current !== null) window.clearTimeout(padResetRef.current);
    padResetRef.current = window.setTimeout(() => setActivePadId(null), 280);
  };

  const handleToggleTrack = (trackId: VibeTrackId) => {
    if (playingTrackId === trackId) {
      loopHandleRef.current?.stop();
      loopHandleRef.current = null;
      setPlayingTrackId(null);
      return;
    }
    loopHandleRef.current?.stop();
    loopHandleRef.current = startVibeTrackLoop(trackId, loungeVolume);
    setPlayingTrackId(trackId);
    triggerHaptic('light');
  };

  const handleVolumeChange = (next: number) => {
    setLoungeVolume(next);
    loopHandleRef.current?.setVolume(next);
  };

  const handleRollDice = () => {
    if (diceRolling) return;
    setDiceRolling(true);
    playDiceRattleSound(diceCount);
    window.setTimeout(() => {
      setDiceValues(rollDiceValues(diceCount));
      setDiceRolling(false);
    }, 560);
  };

  const handleFlipCoin = () => {
    if (coinFlipping) return;
    setCoinFlipping(true);
    playCoinFlipSound();
    window.setTimeout(() => {
      setCoinSide(flipCoinResult());
      setCoinFlipping(false);
    }, 760);
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation bar */}
      <div
        role="tablist"
        aria-label="Entertainment tools"
        className="flex flex-wrap gap-2 rounded-2xl border border-[#E7E3F3] bg-white p-1.5"
      >
        {(
          [
            { id: 'wheel', label: 'Spin Wheel', icon: Disc3 },
            { id: 'soundboard', label: 'Soundboard', icon: Zap },
            { id: 'lounge', label: 'Vibe Lounge', icon: Music2 },
            { id: 'dice', label: 'Dice & Fortune', icon: Dices },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(id)}
              className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#6C4CF1] text-white shadow-xs'
                  : 'text-[#524E5E] hover:bg-[#F3F0FF]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. SPIN THE WHEEL */}
      {subTab === 'wheel' && (
        <section className="grid grid-cols-1 gap-6 rounded-[24px] border border-[#E7E3F3] bg-white p-5 sm:p-6 lg:grid-cols-12 lg:items-center">
          <div className="flex flex-col items-center lg:col-span-6">
            <RealisticSpinWheel
              items={wheelItems}
              rotationDeg={wheelRotation}
              flapperKickDeg={flapperKickDeg}
              isSpinning={isSpinning}
              lightPhase={lightPhase}
              onSpinClick={handleSpinWheel}
            />

            <button
              type="button"
              onClick={handleSpinWheel}
              disabled={isSpinning}
              className="mt-5 inline-flex min-h-[48px] min-w-[200px] items-center justify-center gap-2 rounded-2xl bg-[#6C4CF1] px-6 text-sm font-bold text-white shadow-sm transition-transform active:scale-95 hover:bg-[#5738DB] disabled:opacity-60"
            >
              <Disc3
                className={`h-4 w-4 ${isSpinning ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {isSpinning ? 'Spinning…' : 'Spin the Wheel'}
            </button>

            {winnerText && (
              <div className="game-pop-in mt-4 w-full max-w-sm rounded-2xl border border-[#6C4CF1]/25 bg-[#F3F0FF] p-4 text-center space-y-2">
                <p className="text-xs font-semibold text-[#6C4CF1]">Result</p>
                <p className="font-display text-base font-bold text-[#201C2B]">{winnerText}</p>
                <button
                  type="button"
                  onClick={() => handleCopy(winnerText, 'wheel')}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-semibold text-[#4B3A99] hover:bg-[#EAE4FF]"
                >
                  {copiedKey === 'wheel' ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy for chat
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          <div className="space-y-5 lg:col-span-6">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#201C2B]">
                Spin the Wheel
              </h2>
              <p className="mt-1 text-sm text-[#716D7D]">
                Pick a deck for voice calls or add custom friend names and dares.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {WHEEL_DECKS.map((deck) => (
                <button
                  key={deck.id}
                  type="button"
                  onClick={() => {
                    setDeckId(deck.id);
                    setWinnerText(null);
                  }}
                  className={`rounded-2xl border p-3 text-left transition-colors ${
                    deckId === deck.id
                      ? 'border-[#6C4CF1] bg-[#F3F0FF]'
                      : 'border-[#E7E3F3] bg-[#FAF9FE] hover:bg-[#F3F0FF]/60'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#201C2B]">{deck.label}</p>
                  <p className="mt-0.5 text-xs text-[#716D7D] line-clamp-2">{deck.description}</p>
                </button>
              ))}
            </div>

            <form onSubmit={handleAddCustomWheelItem} className="flex gap-2">
              <input
                type="text"
                value={newEntry}
                onChange={(e) => setNewEntry(e.target.value)}
                maxLength={48}
                placeholder="Add custom dare or friend name…"
                className="min-h-[44px] flex-1 rounded-xl border border-[#DDD7EE] bg-[#F8F7FC] px-3.5 text-sm text-[#201C2B] placeholder:text-[#8E899B]"
              />
              <button
                type="submit"
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#201C2B] px-4 text-sm font-semibold text-white hover:bg-[#312B42]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add
              </button>
            </form>

            {customItems.length > 0 && (
              <div className="space-y-2 border-t border-[#F1EEF8] pt-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#524E5E]">
                    Your custom slices ({customItems.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => setCustomItems([])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#716D7D] hover:text-[#D93D43]"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Reset
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {customItems.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() =>
                        setCustomItems((prev) => prev.filter((x) => x !== item))
                      }
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-xl border border-[#E7E3F3] bg-[#FAF9FE] px-2.5 text-xs font-medium text-[#201C2B] hover:border-[#F5C5C7] hover:bg-[#FFF4F4]"
                    >
                      <span className="truncate max-w-[160px]">{item}</span>
                      <Trash2 className="h-3 w-3 text-[#8E899B]" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 2. PARTY SOUNDBOARD */}
      {subTab === 'soundboard' && (
        <section className="rounded-[24px] border border-[#E7E3F3] bg-white p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#201C2B]">
              Party Soundboard
            </h2>
            <p className="mt-1 text-sm text-[#716D7D]">
              Instant sound effects for jokes, reveals, and hype moments — works offline too.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {PARTY_SOUNDS.map((pad) => {
              const active = activePadId === pad.id;
              return (
                <button
                  key={pad.id}
                  type="button"
                  onClick={() => handleTriggerSoundPad(pad.id)}
                  className={`relative flex min-h-[96px] flex-col items-start justify-between overflow-hidden rounded-2xl border border-[#E7E3F3] bg-[#FAF9FE] p-4 text-left transition-all hover:bg-[#F3F0FF] active:scale-95 ${
                    active ? 'scale-[0.97] ring-2 ring-[#6C4CF1]' : 'hover:-translate-y-0.5'
                  }`}
                  style={active ? { borderColor: pad.accent } : undefined}
                >
                  <span
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm"
                    style={{ backgroundColor: pad.accent }}
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="mt-3">
                    <p className="text-sm font-bold text-[#201C2B]">{pad.label}</p>
                    <p className="text-xs font-medium text-[#524E5E]">{pad.hint}</p>
                  </div>
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-1"
                    style={{ backgroundColor: pad.accent, opacity: active ? 1 : 0.72 }}
                  />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 3. VIBE LOUNGE (Ambient Music Player) */}
      {subTab === 'lounge' && (
        <section className="rounded-[24px] border border-[#E7E3F3] bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#201C2B]">
                Vibe Lounge
              </h2>
              <p className="mt-1 text-sm text-[#716D7D]">
                Continuous chill loops you can play in the background while chatting or editing photos.
              </p>
            </div>
            <label className="flex items-center gap-2.5 text-xs font-semibold text-[#524E5E]">
              <Volume2 className="h-4 w-4 text-[#6C4CF1]" aria-hidden="true" />
              <input
                type="range"
                min="0.05"
                max="1"
                step="0.05"
                value={loungeVolume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                aria-label="Vibe Lounge volume"
                className="w-28 accent-[#6C4CF1]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {VIBE_TRACKS.map((track) => {
              const isPlaying = playingTrackId === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => handleToggleTrack(track.id)}
                  className={`flex items-center justify-between gap-4 rounded-2xl border p-4 text-left transition-colors ${
                    isPlaying
                      ? 'border-[#6C4CF1] bg-[#F3F0FF]'
                      : 'border-[#E7E3F3] bg-[#FAF9FE] hover:bg-[#F3F0FF]/60'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-sm ${track.gradient}`}
                    >
                      {isPlaying ? (
                        <Pause className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Play className="h-5 w-5" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-display text-base font-semibold text-[#201C2B]">
                        {track.title}
                      </p>
                      <p className="truncate text-xs text-[#716D7D]">
                        {track.mood} · {track.bpm} BPM
                      </p>
                    </div>
                  </div>
                  {isPlaying && (
                    <div className="flex h-6 items-end gap-1 pr-1" aria-hidden="true">
                      <span className="fun-eq-bar h-full w-1 rounded-full bg-[#6C4CF1]" />
                      <span
                        className="fun-eq-bar h-full w-1 rounded-full bg-[#22C7B8]"
                        style={{ animationDelay: '0.18s' }}
                      />
                      <span
                        className="fun-eq-bar h-full w-1 rounded-full bg-[#FF6B70]"
                        style={{ animationDelay: '0.36s' }}
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. DICE, COIN & DAILY VIBE FORTUNE */}
      {subTab === 'dice' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Dice & Coin Card */}
          <section className="space-y-5 rounded-[24px] border border-[#E7E3F3] bg-white p-5 sm:p-6 lg:col-span-7">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#201C2B]">
                Dice &amp; Coin Flip
              </h2>
              <p className="mt-1 text-sm text-[#716D7D]">
                Handy for Ludo warm-ups, turn order, and quick tiebreakers with friends.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-[#ECE8F6] bg-[#FAF9FE] p-5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDiceCount(1);
                      setDiceValues((prev) => [prev[0] ?? 1]);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      diceCount === 1
                        ? 'bg-[#6C4CF1] text-white'
                        : 'bg-white text-[#524E5E] border border-[#E7E3F3]'
                    }`}
                  >
                    1 die
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDiceCount(2);
                      setDiceValues((prev) => [prev[0] ?? 3, prev[1] ?? 5]);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                      diceCount === 2
                        ? 'bg-[#6C4CF1] text-white'
                        : 'bg-white text-[#524E5E] border border-[#E7E3F3]'
                    }`}
                  >
                    2 dice
                  </button>
                </div>

                <div className="flex min-h-[112px] items-center justify-center gap-4">
                  {diceValues.slice(0, diceCount).map((value, idx) => (
                    <RealisticDie
                      key={idx}
                      idSuffix={idx}
                      value={value}
                      rolling={diceRolling}
                    />
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleRollDice}
                  disabled={diceRolling}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#6C4CF1] px-4 text-sm font-semibold text-white hover:bg-[#5738DB] disabled:opacity-60"
                >
                  <Dices className="h-4 w-4" aria-hidden="true" />
                  Roll {diceCount === 1 ? 'Die' : 'Dice'} (Total:{' '}
                  {diceValues.slice(0, diceCount).reduce((a, b) => a + b, 0)})
                </button>
              </div>

              <div className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-[#ECE8F6] bg-[#FAF9FE] p-5">
                <p className="text-xs font-semibold text-[#524E5E]">Decision Coin · {coinSide}</p>
                <div className="flex min-h-[112px] items-center justify-center">
                  <RealisticCoin side={coinSide} flipping={coinFlipping} />
                </div>
                <button
                  type="button"
                  onClick={handleFlipCoin}
                  disabled={coinFlipping}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#201C2B] px-4 text-sm font-semibold text-white hover:bg-[#312B42] disabled:opacity-60"
                >
                  <Coins className="h-4 w-4" aria-hidden="true" />
                  Flip Coin
                </button>
              </div>
            </div>
          </section>

          {/* Daily Vibe Fortune Card */}
          <section className="flex flex-col justify-between gap-4 rounded-[24px] bg-gradient-to-br from-[#201C2B] via-[#2F2557] to-[#12373A] p-6 text-white lg:col-span-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-white/75">
                <span className="font-semibold">Today’s Vibe</span>
                <span className="tabular-nums">{dailyFortune.dateKey}</span>
              </div>
              <h3 className="font-display text-2xl font-bold tracking-tight">
                {dailyFortune.title}
              </h3>
              <p className="text-sm leading-relaxed text-white/85">{dailyFortune.message}</p>
            </div>

            <div className="space-y-3 border-t border-white/15 pt-4 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-white/85">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 rounded-full ring-1 ring-white/50"
                    style={{ backgroundColor: dailyFortune.luckyColorHex }}
                  />
                  Color: {dailyFortune.luckyColorName}
                </span>
                <span className="tabular-nums">Lucky #: {dailyFortune.luckyNumber}</span>
                <span className="tabular-nums">Vibe: {dailyFortune.energyScore}%</span>
              </div>
              <p className="text-white/90">
                Mini mission: <strong className="font-semibold">{dailyFortune.mission}</strong>
              </p>
              <button
                type="button"
                onClick={() =>
                  handleCopy(
                    `My MastiLoop vibe today: ${dailyFortune.title} (${dailyFortune.energyScore}%) — ${dailyFortune.message}`,
                    'fortune',
                  )
                }
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/15 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/25"
              >
                {copiedKey === 'fortune' ? (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Share today’s vibe
                  </>
                )}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

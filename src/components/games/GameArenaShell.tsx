import React, { useEffect, useState } from 'react';
import { Flame, Vibrate, Volume2, VolumeX, X } from 'lucide-react';
import {
  isHapticsEnabled,
  isSoundEffectsEnabled,
  playTapSound,
  setHapticsEnabled,
  setSoundEffectsEnabled,
  triggerHaptic,
} from '../../utils/soundEffects';
import { Avatar } from '../Avatar';
import {
  GAME_ART_IMAGES,
  GAME_FUN_TAGLINES,
  inferGameMascotKey,
  type GameMascotKey,
} from '../../data/gameArtImages';
import { GameCartoonMascot } from './GameCartoonMascot';

export interface ArenaPlayerHud {
  name: string;
  initials: string;
  color: string;
  photoURL?: string;
  score: number;
  label?: string;
}

interface GameArenaShellProps {
  title: string;
  subtitle?: string;
  accent?: 'purple' | 'aqua' | 'coral';
  gameKey?: GameMascotKey;
  selfPlayer: ArenaPlayerHud;
  opponentPlayer?: ArenaPlayerHud | null;
  streakCount?: number;
  multiplier?: number;
  progressCurrent?: number;
  progressTotal?: number;
  onExit: () => void;
  children: React.ReactNode;
}

export const GameArenaShell: React.FC<GameArenaShellProps> = ({
  title,
  subtitle,
  accent = 'purple',
  gameKey,
  selfPlayer,
  opponentPlayer,
  streakCount = 0,
  multiplier = 1,
  progressCurrent,
  progressTotal,
  onExit,
  children,
}) => {
  const mascotKey = gameKey ?? inferGameMascotKey(title);
  const mascotArt = GAME_ART_IMAGES[mascotKey];
  const mascotLine = GAME_FUN_TAGLINES[mascotKey];
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEffectsEnabled());
  const [hapticsOn, setHapticsOn] = useState<boolean>(() => isHapticsEnabled());

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onExit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onExit]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundEffectsEnabled(next);
    setSoundOn(next);
    if (next) playTapSound();
  };

  const toggleHaptics = () => {
    const next = !hapticsOn;
    setHapticsEnabled(next);
    setHapticsOn(next);
    if (next) triggerHaptic('medium');
  };

  const orbPrimary =
    accent === 'aqua'
      ? 'bg-[#22C7B8]/25'
      : accent === 'coral'
        ? 'bg-[#FF6B70]/25'
        : 'bg-[#6C4CF1]/30';
  const orbSecondary =
    accent === 'aqua'
      ? 'bg-[#6C4CF1]/25'
      : accent === 'coral'
        ? 'bg-[#FFC857]/20'
        : 'bg-[#22C7B8]/25';
  const accentText =
    accent === 'aqua'
      ? 'text-[#5CE6D9]'
      : accent === 'coral'
        ? 'text-[#FF9A9E]'
        : 'text-[#B9A7FF]';

  const progressPct =
    progressCurrent !== undefined && progressTotal && progressTotal > 0
      ? Math.max(0, Math.min(100, (progressCurrent / progressTotal) * 100))
      : null;

  return (
    <div
      data-testid="game-arena-shell"
      className="fixed inset-0 z-[70] flex h-dvh w-screen flex-col overflow-hidden bg-gradient-to-br from-[#19132E] via-[#221A44] to-[#112A30] text-white pb-[env(safe-area-inset-bottom)]"
    >
      {/* Ambient compositor-only drifting orbs */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className={`game-orb-drift absolute -top-24 -left-24 h-80 w-80 rounded-full blur-3xl ${orbPrimary}`}
        />
        <div
          className={`game-orb-drift-slow absolute -right-28 bottom-10 h-96 w-96 rounded-full blur-3xl ${orbSecondary}`}
        />
      </div>

      {/* Top perimeter HUD */}
      <header className="relative z-10 shrink-0 border-b border-white/10 bg-[#140F26]/70 backdrop-blur-md pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-5 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onExit}
              data-testid="game-arena-exit"
              aria-label="Exit game arena"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20 sm:px-3"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Exit</span>
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-base font-semibold leading-tight sm:text-lg">
                {title}
              </h1>
              {subtitle && (
                <p className={`truncate text-xs font-medium ${accentText}`}>{subtitle}</p>
              )}
            </div>
          </div>

          {/* Live Versus Scoreboard */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {streakCount >= 2 && (
              <div
                data-testid="arena-combo-badge"
                className="game-pop-in hidden items-center gap-1 rounded-xl border border-[#FFC857]/40 bg-[#FFC857]/15 px-2.5 py-1 text-xs font-bold text-[#FFD982] sm:inline-flex"
              >
                <Flame className="h-3.5 w-3.5 text-[#FFC857]" aria-hidden="true" />
                <span className="tabular-nums">{multiplier}×</span>
              </div>
            )}

            <div className="flex items-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 px-2 py-1 sm:gap-2.5 sm:px-3 sm:py-1.5">
              <div className="flex items-center gap-1.5">
                <Avatar
                  initials={selfPlayer.initials}
                  color={selfPlayer.color}
                  photoUrl={selfPlayer.photoURL}
                  size="sm"
                  alt={selfPlayer.name}
                />
                <div className="leading-none">
                  <p className="hidden text-[10px] font-medium text-white/70 sm:block">
                    {selfPlayer.label || 'You'}
                  </p>
                  <p
                    data-testid="arena-self-score"
                    className="font-display text-sm font-bold text-white tabular-nums sm:text-base"
                  >
                    {selfPlayer.score}
                  </p>
                </div>
              </div>

              {opponentPlayer && (
                <>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                    vs
                  </span>
                  <div className="flex items-center gap-1.5">
                    <div className="text-right leading-none">
                      <p className="hidden max-w-[72px] truncate text-[10px] font-medium text-white/70 sm:block">
                        {opponentPlayer.name}
                      </p>
                      <p
                        data-testid="arena-opponent-score"
                        className="font-display text-sm font-bold text-[#5CE6D9] tabular-nums sm:text-base"
                      >
                        {opponentPlayer.score}
                      </p>
                    </div>
                    <Avatar
                      initials={opponentPlayer.initials}
                      color={opponentPlayer.color}
                      photoUrl={opponentPlayer.photoURL}
                      size="sm"
                      alt={opponentPlayer.name}
                    />
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={toggleHaptics}
              aria-label={hapticsOn ? 'Disable haptic feedback' : 'Enable haptic feedback'}
              aria-pressed={hapticsOn}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20"
            >
              <Vibrate
                className={`h-4 w-4 ${hapticsOn ? 'text-white' : 'text-white/40'}`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundOn ? 'Mute game sounds' : 'Unmute game sounds'}
              aria-pressed={soundOn}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20"
            >
              {soundOn ? (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4 text-white/60" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {progressPct !== null && (
          <div className="h-1 w-full bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-[#6C4CF1] via-[#22C7B8] to-[#FFC857] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </header>

      {/* Main immersive game stage */}
      <main className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-4 sm:px-6 sm:py-5">
        {/* Compact animated mascot & entertainment banner for every game */}
        <div className="relative mx-auto mb-3 w-full max-w-5xl shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-[#1B1433]/80 shadow-lg sm:mb-4">
          <img
            src={mascotArt}
            alt=""
            aria-hidden="true"
            decoding="async"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#17112B]/95 via-[#1C1436]/75 to-[#17112B]/85"
          />
          <div className="relative flex items-center gap-3 px-3.5 py-2 sm:gap-4 sm:px-5 sm:py-2.5">
            <div className="shrink-0 drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]">
              <GameCartoonMascot gameKey={mascotKey} className="h-12 w-12 sm:h-14 sm:w-14" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-sm font-bold text-white sm:text-base">
                {title}
              </p>
              <p className="truncate text-xs text-white/80 sm:text-[13px]">
                {mascotLine}
              </p>
            </div>
          </div>
        </div>

        <div className="game-stage-in mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center">
          {children}
        </div>
      </main>
    </div>
  );
};

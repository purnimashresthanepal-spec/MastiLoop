import React from 'react';
import { Avatar } from '../Avatar';

interface LiveVersusBarProps {
  selfName: string;
  selfInitials: string;
  selfColor: string;
  selfPhotoURL?: string;
  selfScore: number;
  selfProgress: number;
  opponentName: string;
  opponentInitials: string;
  opponentColor: string;
  opponentPhotoURL?: string;
  opponentScore: number;
  opponentProgress: number;
  totalSteps: number;
  stepUnit?: string;
  accent?: 'purple' | 'aqua' | 'coral';
  opponentStatusText?: string | null;
}

/**
 * Compact live race track rendered inside multiplayer game rounds so both players
 * see each other's real-time progress, score lead, and round completion status.
 */
export const LiveVersusBar: React.FC<LiveVersusBarProps> = ({
  selfName,
  selfInitials,
  selfColor,
  selfPhotoURL,
  selfScore,
  selfProgress,
  opponentName,
  opponentInitials,
  opponentColor,
  opponentPhotoURL,
  opponentScore,
  opponentProgress,
  totalSteps,
  stepUnit = 'Q',
  accent = 'purple',
  opponentStatusText = null,
}) => {
  const safeTotal = Math.max(1, totalSteps);
  const selfPct = Math.max(3, Math.min(100, (selfProgress / safeTotal) * 100));
  const oppPct = Math.max(3, Math.min(100, (opponentProgress / safeTotal) * 100));

  const selfBarClass =
    accent === 'coral'
      ? 'from-[#FF6B70] to-[#FFC857]'
      : accent === 'aqua'
        ? 'from-[#6C4CF1] to-[#22C7B8]'
        : 'from-[#6C4CF1] to-[#FFC857]';

  const leadBadge =
    selfScore > opponentScore
      ? { label: 'Leading', className: 'bg-[#2BAE7B]/20 text-[#5BE3AB]' }
      : selfScore < opponentScore
        ? { label: 'Trailing', className: 'bg-[#FF6B70]/20 text-[#FF9A9E]' }
        : { label: 'Tied', className: 'bg-white/10 text-white/80' };

  return (
    <div
      data-testid="live-versus-bar"
      className="rounded-2xl border border-white/12 bg-white/[0.06] px-3.5 py-3 backdrop-blur-sm space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="inline-flex items-center gap-1.5 font-semibold text-white/90">
          <span className="h-2 w-2 rounded-full bg-[#2BAE7B] animate-pulse" aria-hidden="true" />
          Live match vs {opponentName}
        </div>
        <div className="flex items-center gap-2">
          {opponentStatusText && (
            <span className="rounded-full bg-[#22C7B8]/20 px-2.5 py-0.5 font-semibold text-[#5CE6D9]">
              {opponentStatusText}
            </span>
          )}
          <span className={`rounded-full px-2.5 py-0.5 font-bold ${leadBadge.className}`}>
            {leadBadge.label}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-2.5">
          <Avatar
            initials={selfInitials}
            color={selfColor}
            photoUrl={selfPhotoURL}
            size="sm"
            alt={selfName}
            className="!h-6 !w-6 shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="truncate text-white/85">You</span>
              <span className="shrink-0 tabular-nums text-[#FFD982]">
                {stepUnit === 'pairs'
                  ? `${selfProgress}/${safeTotal} pairs · ${selfScore}`
                  : `${Math.min(selfProgress, safeTotal)}/${safeTotal} · ${selfScore}`}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${selfBarClass} transition-all duration-300`}
                style={{ width: `${selfPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Avatar
            initials={opponentInitials}
            color={opponentColor}
            photoUrl={opponentPhotoURL}
            size="sm"
            alt={opponentName}
            className="!h-6 !w-6 shrink-0"
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="truncate text-[#5CE6D9]">
                {opponentName}
                {opponentProgress >= safeTotal ? ' · Finished!' : ''}
              </span>
              <span className="shrink-0 tabular-nums text-[#5CE6D9]">
                {stepUnit === 'pairs'
                  ? `${opponentProgress}/${safeTotal} pairs · ${opponentScore}`
                  : `${Math.min(opponentProgress, safeTotal)}/${safeTotal} · ${opponentScore}`}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#22C7B8] to-[#5CE6D9] transition-all duration-300"
                style={{ width: `${oppPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

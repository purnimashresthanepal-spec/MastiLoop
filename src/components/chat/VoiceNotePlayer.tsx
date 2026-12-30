import React, { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play } from 'lucide-react';

interface VoiceNotePlayerProps {
  src: string;
  durationLabel?: string;
  isSelf: boolean;
}

export function isPlayableVoiceNoteUrl(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return (
    trimmed.startsWith('https://res.cloudinary.com/') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:audio/')
  );
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export const VoiceNotePlayer: React.FC<VoiceNotePlayerProps> = ({
  src,
  durationLabel,
  isSelf,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [error, setError] = useState(false);

  const playable = isPlayableVoiceNoteUrl(src);

  useEffect(() => {
    setPlaying(false);
    setProgress(0);
    setCurrentSec(0);
    setError(false);
  }, [src]);

  if (!playable) {
    return (
      <p className="inline-flex items-center gap-2 font-medium opacity-85">
        <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Voice note · {durationLabel || 'unavailable'}</span>
      </p>
    );
  }

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      return;
    }
    setError(false);
    void el.play().catch(() => {
      setPlaying(false);
      setError(true);
    });
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = audioRef.current;
    const pct = Number(e.target.value);
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) return;
    el.currentTime = (pct / 100) * el.duration;
    setProgress(pct);
    setCurrentSec(el.currentTime);
  };

  const displayTime =
    playing || currentSec > 0
      ? formatSeconds(currentSec)
      : durationLabel || (durationSec > 0 ? formatSeconds(durationSec) : '0:00');

  return (
    <div className="flex min-w-[200px] max-w-[260px] items-center gap-2.5">
      <audio
        ref={audioRef}
        src={src?.trim() || undefined}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDurationSec(d);
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          setCurrentSec(el.currentTime);
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setProgress(Math.min(100, (el.currentTime / el.duration) * 100));
          }
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setCurrentSec(0);
        }}
        onError={() => {
          setPlaying(false);
          setError(true);
        }}
      />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
          isSelf
            ? 'bg-white/20 text-white hover:bg-white/30'
            : 'bg-[#6C4CF1] text-white hover:bg-[#5738DB]'
        }`}
      >
        {playing ? (
          <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
        ) : (
          <Play className="h-4 w-4 fill-current translate-x-[1px]" aria-hidden="true" />
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={Math.round(progress)}
          onChange={handleSeek}
          aria-label="Seek voice note"
          className={`h-1.5 w-full cursor-pointer appearance-none rounded-full ${
            isSelf
              ? 'bg-white/30 accent-white'
              : 'bg-[#DDD7EE] accent-[#6C4CF1]'
          }`}
        />
        <div
          className={`flex items-center justify-between text-[11px] font-medium tabular-nums ${
            isSelf ? 'text-white/85' : 'text-[#716D7D]'
          }`}
        >
          <span className="inline-flex items-center gap-1">
            <Mic className="h-3 w-3 shrink-0" aria-hidden="true" />
            {error ? 'Retry tap' : 'Voice'}
          </span>
          <span>{displayTime}</span>
        </div>
      </div>
    </div>
  );
};

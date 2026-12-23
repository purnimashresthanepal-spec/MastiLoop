import React, { useEffect, useMemo, useState } from 'react';
import {
  fetchSongLyrics,
  findLyricIndexForText,
  splitSongBadgeLabel,
  subscribeExternalTime,
  type SongLyricsOverlay,
  type SyncedLyricLine,
} from '../../utils/musicSearch';

interface LyricsOverlayProps {
  lyrics: SongLyricsOverlay;
  /** Optional song label (e.g. "Title — Artist") to enable live time-synced lyrics */
  musicLabel?: string | null;
  /** True while the associated video/reel/story/song is actively playing */
  isPlaying?: boolean;
  /** Optional fallback elapsed media time in seconds */
  mediaCurrentTime?: number;
  className?: string;
}

export const LyricsOverlay: React.FC<LyricsOverlayProps> = ({
  lyrics,
  musicLabel,
  isPlaying = false,
  mediaCurrentTime,
  className = '',
}) => {
  const [syncedLines, setSyncedLines] = useState<SyncedLyricLine[]>([]);
  const [plainLines, setPlainLines] = useState<string[]>([]);
  const [audioTimeSec, setAudioTimeSec] = useState(0);

  // Load cached/fetched synced timestamps when a song label is attached
  useEffect(() => {
    if (!musicLabel?.trim()) {
      setSyncedLines([]);
      setPlainLines([]);
      return;
    }
    const { title, artist } = splitSongBadgeLabel(musicLabel);
    if (!title) return;
    let cancelled = false;
    void fetchSongLyrics({ title, artist })
      .then((res) => {
        if (cancelled) return;
        if (res.found) {
          setSyncedLines(Array.isArray(res.syncedLines) ? res.syncedLines : []);
          setPlainLines(Array.isArray(res.lines) ? res.lines : []);
        } else {
          setSyncedLines([]);
          setPlainLines([]);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSyncedLines([]);
          setPlainLines([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [musicLabel]);

  // Listen to live song audio playback clock while active
  useEffect(() => {
    if (!isPlaying) {
      setAudioTimeSec(0);
      return;
    }
    return subscribeExternalTime((cur) => {
      setAudioTimeSec(cur);
    });
  }, [isPlaying]);

  const effectiveLines = useMemo(
    () => (syncedLines.length > 0 ? syncedLines.map((s) => s.text) : plainLines),
    [syncedLines, plainLines],
  );

  const anchorIdx = useMemo(
    () => findLyricIndexForText(effectiveLines, lyrics.text),
    [effectiveLines, lyrics.text],
  );

  // Advance displayed lyric line smoothly in sync with the playing song
  const displayedPair = useMemo<{ primary: string; secondary: string | null }>(() => {
    if (!isPlaying || anchorIdx < 0 || effectiveLines.length === 0) {
      const parts = (lyrics.text || '').split(/\r?\n/).filter(Boolean);
      return {
        primary: parts[0] || lyrics.text,
        secondary: parts.length > 1 ? parts.slice(1).join(' ') : null,
      };
    }

    const elapsedSec = audioTimeSec > 0.05 ? audioTimeSec : Math.max(0, mediaCurrentTime || 0);
    if (elapsedSec <= 0.05) {
      return {
        primary: effectiveLines[anchorIdx] || lyrics.text,
        secondary: effectiveLines[anchorIdx + 1] || null,
      };
    }

    let activeIdx = anchorIdx;
    if (syncedLines.length === effectiveLines.length && syncedLines[anchorIdx]) {
      const baseTime = syncedLines[anchorIdx].timeSec;
      for (let i = anchorIdx; i < syncedLines.length; i += 1) {
        const delta = Math.max(0, syncedLines[i].timeSec - baseTime);
        if (elapsedSec >= delta) {
          activeIdx = i;
        } else {
          break;
        }
      }
    } else {
      // Plain-lyrics fallback pacing (~3.2s per line)
      const advance = Math.floor(elapsedSec / 3.2);
      activeIdx = Math.min(effectiveLines.length - 1, anchorIdx + advance);
    }

    return {
      primary: effectiveLines[activeIdx] || lyrics.text,
      secondary: effectiveLines[activeIdx + 1] || null,
    };
  }, [isPlaying, anchorIdx, effectiveLines, syncedLines, audioTimeSec, mediaCurrentTime, lyrics.text]);

  if (!lyrics.text?.trim()) return null;

  const isPill = lyrics.style === 'pill';
  const isGlass = lyrics.style === 'glass';
  const isOutline = lyrics.style === 'outline';
  const transition = lyrics.transition || 'fade';
  const animClass = `lyr-anim-${transition}`;

  return (
    <div
      style={{
        left: `${lyrics.x * 100}%`,
        top: `${lyrics.y * 100}%`,
        transform: 'translate(-50%, -50%)',
        fontSize: `${lyrics.size}px`,
        ...(isGlass
          ? {
              backgroundColor: 'rgba(18, 13, 30, 0.58)',
              border: '1px solid rgba(255, 255, 255, 0.3)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
            }
          : isPill
            ? {
                backgroundColor: 'rgba(18, 13, 30, 0.9)',
              }
            : {}),
        ...(isOutline
          ? {
              WebkitTextStroke: '1.2px #120E1D',
              paintOrder: 'stroke fill',
            }
          : {
              textShadow: '0 2px 10px rgba(0,0,0,0.65)',
            }),
      }}
      className={`pointer-events-none absolute z-10 max-w-[86%] overflow-hidden text-center font-bold leading-snug text-white ${
        isGlass || isPill ? 'rounded-2xl px-3.5 py-2 shadow-lg' : 'px-2 py-0.5'
      } ${className}`}
    >
      <p key={`p-${transition}-${displayedPair.primary}`} className={`whitespace-pre-wrap ${animClass}`}>
        {displayedPair.primary}
      </p>
      {displayedPair.secondary && (
        <p
          key={`s-${displayedPair.secondary}`}
          style={{ fontSize: `${Math.max(11, Math.round(lyrics.size * 0.86))}px` }}
          className="mt-0.5 whitespace-pre-wrap font-semibold text-white/75 transition-opacity duration-300"
        >
          {displayedPair.secondary}
        </p>
      )}
    </div>
  );
};

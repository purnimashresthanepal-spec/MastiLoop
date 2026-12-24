import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Music2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { PHOTO_MUSIC_TRACKS } from '../../utils/photoEditorLogic';
import {
  getActiveAmbientMusicId,
  playAmbientMusic,
  setAmbientMusicVolume,
  stopAmbientMusic,
} from '../../utils/ambientMusicPlayer';
import {
  getActiveExternalSongUrl,
  getCachedSongPreview,
  playExternalSongPreview,
  resolveSongPreviewForLabel,
  setExternalSongVolume,
  stopExternalSongPreview,
  subscribeExternalPlayback,
  type ExternalSongTrack,
} from '../../utils/musicSearch';

interface PostMusicPillProps {
  label: string;
  autoPlay?: boolean;
  /** When defined (e.g. for videos/reels), strictly syncs song play/pause to the video state */
  externalPlaying?: boolean;
  /** Unified volume 0..1 scaled from the post's saved music mix & video player volume */
  volume?: number;
  /** When true, silences song playback to match unified mute state */
  muted?: boolean;
  /** When true, hides song title/artist details and shows only a tiny circular audio control (for photos) */
  compactHidden?: boolean;
  /** When true, renders no UI at all (used for videos so only the video's native sound button appears) */
  headless?: boolean;
  className?: string;
}

export const PostMusicPill: React.FC<PostMusicPillProps> = ({
  label,
  autoPlay = false,
  externalPlaying,
  volume = 0.85,
  muted = false,
  compactHidden = false,
  headless = false,
  className = '',
}) => {
  const builtInMatch = useMemo(
    () =>
      PHOTO_MUSIC_TRACKS.find(
        (t) => t.title.toLowerCase() === label.trim().toLowerCase(),
      ) || null,
    [label],
  );

  const [resolvedTrack, setResolvedTrack] = useState<ExternalSongTrack | null>(() =>
    builtInMatch ? null : getCachedSongPreview(label),
  );
  const resolvedTrackRef = useRef<ExternalSongTrack | null>(resolvedTrack);
  resolvedTrackRef.current = resolvedTrack;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [activeExtUrl, setActiveExtUrl] = useState<string | null>(() =>
    getActiveExternalSongUrl(),
  );
  const [localBuiltInPlaying, setLocalBuiltInPlaying] = useState(false);
  const [userMuted, setUserMuted] = useState(false);
  const userMutedRef = useRef(false);
  userMutedRef.current = userMuted;

  useEffect(() => {
    const cached = builtInMatch ? null : getCachedSongPreview(label);
    resolvedTrackRef.current = cached;
    setResolvedTrack(cached);
    setError(false);
    setUserMuted(false);
    setLocalBuiltInPlaying(
      Boolean(builtInMatch && getActiveAmbientMusicId() === builtInMatch.id),
    );
  }, [label, builtInMatch]);

  useEffect(() => {
    return subscribeExternalPlayback((url) => {
      setActiveExtUrl(url);
      if (url) {
        setLocalBuiltInPlaying(false);
      }
    });
  }, []);

  const isPlaying = builtInMatch
    ? localBuiltInPlaying && getActiveAmbientMusicId() === builtInMatch.id
    : Boolean(resolvedTrack && activeExtUrl === resolvedTrack.previewUrl);

  const stopThisTrack = () => {
    const currentResolved = resolvedTrackRef.current;
    if (builtInMatch) {
      if (getActiveAmbientMusicId() === builtInMatch.id) {
        stopAmbientMusic();
      }
      setLocalBuiltInPlaying(false);
    } else if (currentResolved && getActiveExternalSongUrl() === currentResolved.previewUrl) {
      stopExternalSongPreview();
    }
  };

  const startThisTrack = async (): Promise<boolean> => {
    const clampedVol = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.85));
    if (builtInMatch) {
      stopExternalSongPreview();
      const ok = playAmbientMusic(builtInMatch.id, clampedVol);
      setLocalBuiltInPlaying(ok);
      return ok;
    }

    const startExternal = (track: ExternalSongTrack) => {
      if (getActiveExternalSongUrl() === track.previewUrl) {
        setExternalSongVolume(clampedVol);
        return true;
      }
      stopAmbientMusic();
      setLocalBuiltInPlaying(false);
      return playExternalSongPreview(track.previewUrl, {
        loop: true,
        volume: clampedVol,
        onError: () => setError(true),
      });
    };

    const existing = resolvedTrackRef.current || getCachedSongPreview(label);
    if (existing) {
      resolvedTrackRef.current = existing;
      if (!resolvedTrack) setResolvedTrack(existing);
      return startExternal(existing);
    }

    setLoading(true);
    setError(false);
    try {
      const found = await resolveSongPreviewForLabel(label);
      if (!found) {
        setError(true);
        return false;
      }
      resolvedTrackRef.current = found;
      setResolvedTrack(found);
      return startExternal(found);
    } catch {
      setError(true);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();

    if (isPlaying) {
      setUserMuted(true);
      stopThisTrack();
      return;
    }

    setUserMuted(false);
    setError(false);
    await startThisTrack();
  };

  // Warm preview cache on mount so clicking Play/Unmute starts audio synchronously inside the user gesture
  useEffect(() => {
    if (builtInMatch || !label.trim()) return;
    if (getCachedSongPreview(label)) return;
    let cancelled = false;
    void resolveSongPreviewForLabel(label)
      .then((found) => {
        if (!cancelled && found) {
          resolvedTrackRef.current = found;
          setResolvedTrack(found);
        }
      })
      .catch(() => {
        // Ignore silent prefetch errors
      });
    return () => {
      cancelled = true;
    };
  }, [label, builtInMatch]);

  // Live volume adjustment while playing
  useEffect(() => {
    if (!isPlaying) return;
    const clampedVol = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.85));
    if (builtInMatch) {
      setAmbientMusicVolume(clampedVol);
    } else {
      setExternalSongVolume(clampedVol);
    }
  }, [volume, isPlaying, builtInMatch]);

  // Immediately stop background music if user minimizes the app or switches tabs
  useEffect(() => {
    const stopIfHidden = () => {
      if (document.hidden) {
        stopThisTrack();
      }
    };
    const forceStop = () => {
      stopThisTrack();
    };
    document.addEventListener('visibilitychange', stopIfHidden);
    window.addEventListener('pagehide', forceStop);
    document.addEventListener('freeze', forceStop);
    return () => {
      document.removeEventListener('visibilitychange', stopIfHidden);
      window.removeEventListener('pagehide', forceStop);
      document.removeEventListener('freeze', forceStop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [builtInMatch]);

  const effectiveSilent = muted || volume <= 0.001;

  // Strict sync for Video posts, Reels, and Video Stories
  useEffect(() => {
    if (externalPlaying === undefined) return;
    let cancelled = false;

    if (headless && !effectiveSilent && externalPlaying) {
      userMutedRef.current = false;
    }

    if (!externalPlaying || effectiveSilent || userMutedRef.current) {
      stopThisTrack();
      return;
    }

    const run = async () => {
      if (cancelled) return;
      await startThisTrack();
    };
    void run();

    return () => {
      cancelled = true;
      if (externalPlaying) {
        stopThisTrack();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalPlaying, effectiveSilent, label, builtInMatch, headless]);

  // Auto-play for Image posts & Photo Stories when visible
  useEffect(() => {
    if (externalPlaying !== undefined) return;
    if (!autoPlay || muted || volume <= 0.001) return;
    let cancelled = false;
    if (userMutedRef.current) return;
    const clampedVol = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.85));

    const run = async () => {
      if (cancelled) return;
      if (builtInMatch) {
        stopExternalSongPreview();
        const ok = playAmbientMusic(builtInMatch.id, clampedVol);
        if (!cancelled) setLocalBuiltInPlaying(ok);
        return;
      }
      const cached = getCachedSongPreview(label);
      if (cached) {
        resolvedTrackRef.current = cached;
        setResolvedTrack(cached);
        stopAmbientMusic();
        playExternalSongPreview(cached.previewUrl, {
          loop: true,
          volume: clampedVol,
          onError: () => setError(false),
        });
      } else {
        setLoading(true);
        try {
          const found = await resolveSongPreviewForLabel(label);
          if (cancelled) return;
          if (found) {
            resolvedTrackRef.current = found;
            setResolvedTrack(found);
            if (!userMutedRef.current) {
              stopAmbientMusic();
              playExternalSongPreview(found.previewUrl, {
                loop: true,
                volume: clampedVol,
                onError: () => setError(false),
              });
            }
          }
        } catch {
          // Ignore silent autoplay errors
        } finally {
          if (!cancelled) setLoading(false);
        }
      }
    };
    void run();

    return () => {
      cancelled = true;
      stopThisTrack();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, muted, label, builtInMatch, externalPlaying]);

  if (headless) {
    return null;
  }

  if (compactHidden) {
    return (
      <button
        type="button"
        onClick={(e) => void handleToggle(e)}
        aria-label={isPlaying ? 'Mute background song' : 'Play background song'}
        style={{
          backgroundColor: 'rgba(18, 13, 30, 0.72)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
        }}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/25 text-white shadow-lg transition-transform active:scale-95 ${className}`}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin text-white" aria-hidden="true" />
        ) : isPlaying ? (
          <Volume2 className="h-4 w-4 text-white" aria-hidden="true" />
        ) : (
          <VolumeX className="h-4 w-4 text-white/85" aria-hidden="true" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => void handleToggle(e)}
      aria-label={isPlaying ? `Pause ${label}` : `Play ${label}`}
      style={{
        backgroundColor: 'rgba(18, 13, 30, 0.78)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
      className={`inline-flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-full border border-white/25 py-1.5 pl-1.5 pr-3 text-left text-white shadow-lg transition-transform active:scale-95 ${className}`}
    >
      <span className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#6C4CF1]">
        {resolvedTrack?.artworkUrl ? (
          <img
            src={resolvedTrack.artworkUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <Music2 className="h-3.5 w-3.5 text-white" aria-hidden="true" />
        )}
        <span className="absolute inset-0 flex items-center justify-center bg-black/35">
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-white" aria-hidden="true" />
          ) : isPlaying ? (
            <Pause className="h-3.5 w-3.5 fill-white text-white" aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5 fill-white text-white translate-x-[0.5px]" aria-hidden="true" />
          )}
        </span>
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold leading-tight text-white">
          {label}
        </span>
        <span className="block text-[10px] leading-tight text-white/70">
          {error
            ? 'Tap to retry audio'
            : loading
              ? 'Loading preview…'
              : isPlaying
                ? 'Playing · Tap to pause'
                : 'Tap to play song'}
        </span>
      </span>

      {isPlaying && (
        <span className="flex h-3.5 items-end gap-[2px] shrink-0" aria-hidden="true">
          <span className="fun-eq-bar h-full w-[2.5px] rounded-full bg-[#22C7B8]" />
          <span
            className="fun-eq-bar h-full w-[2.5px] rounded-full bg-[#FFC857]"
            style={{ animationDelay: '0.2s' }}
          />
          <span
            className="fun-eq-bar h-full w-[2.5px] rounded-full bg-[#FF6B70]"
            style={{ animationDelay: '0.38s' }}
          />
        </span>
      )}
    </button>
  );
};

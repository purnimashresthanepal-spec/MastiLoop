import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Music2, Pause, Play } from 'lucide-react';
import { PHOTO_MUSIC_TRACKS } from '../../utils/photoEditorLogic';
import {
  getActiveAmbientMusicId,
  playAmbientMusic,
  stopAmbientMusic,
} from '../../utils/ambientMusicPlayer';
import {
  getActiveExternalSongUrl,
  getCachedSongPreview,
  playExternalSongPreview,
  resolveSongPreviewForLabel,
  stopExternalSongPreview,
  subscribeExternalPlayback,
  type ExternalSongTrack,
} from '../../utils/musicSearch';

interface PostMusicPillProps {
  label: string;
  autoPlay?: boolean;
  className?: string;
}

export const PostMusicPill: React.FC<PostMusicPillProps> = ({
  label,
  autoPlay = false,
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [activeExtUrl, setActiveExtUrl] = useState<string | null>(() =>
    getActiveExternalSongUrl(),
  );
  const [localBuiltInPlaying, setLocalBuiltInPlaying] = useState(false);

  useEffect(() => {
    setResolvedTrack(builtInMatch ? null : getCachedSongPreview(label));
    setError(false);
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

  const handleToggle = async (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();

    if (builtInMatch) {
      if (isPlaying) {
        stopAmbientMusic();
        setLocalBuiltInPlaying(false);
      } else {
        stopExternalSongPreview();
        const ok = playAmbientMusic(builtInMatch.id);
        setLocalBuiltInPlaying(ok);
      }
      return;
    }

    if (resolvedTrack) {
      if (activeExtUrl === resolvedTrack.previewUrl) {
        stopExternalSongPreview();
      } else {
        stopAmbientMusic();
        setLocalBuiltInPlaying(false);
        playExternalSongPreview(resolvedTrack.previewUrl, {
          loop: true,
          onError: () => setError(true),
        });
      }
      return;
    }

    setLoading(true);
    setError(false);
    try {
      const found = await resolveSongPreviewForLabel(label);
      if (!found) {
        setError(true);
        return;
      }
      setResolvedTrack(found);
      stopAmbientMusic();
      setLocalBuiltInPlaying(false);
      playExternalSongPreview(found.previewUrl, {
        loop: true,
        onError: () => setError(true),
      });
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!autoPlay) return;
    let cancelled = false;
    if (builtInMatch) {
      stopExternalSongPreview();
      const ok = playAmbientMusic(builtInMatch.id);
      if (!cancelled) setLocalBuiltInPlaying(ok);
      return () => {
        cancelled = true;
        stopAmbientMusic();
      };
    }

    const startExternal = (track: ExternalSongTrack) => {
      if (cancelled) return;
      stopAmbientMusic();
      playExternalSongPreview(track.previewUrl, { loop: true });
    };

    const cached = getCachedSongPreview(label);
    if (cached) {
      setResolvedTrack(cached);
      startExternal(cached);
    } else {
      setLoading(true);
      resolveSongPreviewForLabel(label)
        .then((found) => {
          if (cancelled) return;
          setLoading(false);
          if (found) {
            setResolvedTrack(found);
            startExternal(found);
          }
        })
        .catch(() => {
          if (!cancelled) setLoading(false);
        });
    }

    return () => {
      cancelled = true;
      stopExternalSongPreview();
    };
  }, [autoPlay, label, builtInMatch]);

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

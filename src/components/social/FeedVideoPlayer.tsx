import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import type { SongLyricsOverlay } from '../../utils/musicSearch';
import { LyricsOverlay } from './LyricsOverlay';
import { PostMusicPill } from './PostMusicPill';

interface FeedVideoPlayerProps {
  postId: string;
  src: string;
  fallbackSrc: string;
  poster?: string;
  ariaLabel: string;
  preload?: 'none' | 'metadata' | 'auto';
  musicLabel?: string | null;
  hideMusicDetails?: boolean;
  lyrics?: SongLyricsOverlay | null;
  /** Saved mix volume 0..100 for original video audio */
  videoVolume: number;
  /** Saved mix volume 0..100 for added song */
  musicVolume: number;
  isExternallyPlaying: boolean;
  /** True when this video post is the centered visible post in the feed viewport */
  autoPlayWhenVisible?: boolean;
  onPlayStateChange: (postId: string, playing: boolean) => void;
}

function formatClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export const FeedVideoPlayer: React.FC<FeedVideoPlayerProps> = ({
  postId,
  src,
  fallbackSrc,
  poster,
  ariaLabel,
  preload = 'metadata',
  musicLabel,
  hideMusicDetails = false,
  lyrics,
  videoVolume,
  musicVolume,
  isExternallyPlaying,
  autoPlayWhenVisible = false,
  onPlayStateChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastNonZeroMasterVolRef = useRef(1);
  const userPausedRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [masterMuted, setMasterMuted] = useState(false);
  const [masterVolume, setMasterVolume] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const hideTimerRef = useRef<number | null>(null);

  const hasOriginalAudio = videoVolume > 0;
  const hasAddedSong = Boolean(musicLabel && musicVolume > 0);
  const effectiveAudioAvailable = hasOriginalAudio || hasAddedSong;

  const effectiveVideoVolume =
    masterMuted || !hasOriginalAudio
      ? 0
      : Math.max(0, Math.min(1, (videoVolume / 100) * masterVolume));
  const effectiveMusicVolume =
    masterMuted || !hasAddedSong
      ? 0
      : Math.max(0, Math.min(1, (musicVolume / 100) * masterVolume));

  const isDisplayedMuted = !effectiveAudioAvailable || masterMuted || masterVolume <= 0.001;

  // Apply computed original video audio level to the <video> element without native controls overriding it
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = masterMuted || !hasOriginalAudio;
    el.volume = effectiveVideoVolume;
  }, [masterMuted, hasOriginalAudio, effectiveVideoVolume]);

  const tryStartPlayback = (el: HTMLVideoElement, allowMutedFallback: boolean) => {
    el.muted = masterMuted || !hasOriginalAudio;
    el.volume = effectiveVideoVolume;
    const promise = el.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch(() => {
        if (!allowMutedFallback) return;
        // Browser blocked unmuted autoplay before gesture: fall back to muted autoplay so video always plays
        el.muted = true;
        setMasterMuted(true);
        el.play().catch(() => {});
      });
    }
  };

  // Autoplay when video scrolls into center of screen; pause immediately when scrolled/swiped away
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    if (!autoPlayWhenVisible) {
      userPausedRef.current = false;
      if (!el.paused) {
        el.pause();
      }
      return;
    }

    if (userPausedRef.current || (typeof document !== 'undefined' && document.hidden)) {
      return;
    }

    if (el.paused || el.ended) {
      if (el.ended) el.currentTime = 0;
      tryStartPlayback(el, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlayWhenVisible]);

  // Pause cleanly if browser tab or mobile app goes to background, resume if still active in view
  useEffect(() => {
    const pauseNow = () => {
      const el = videoRef.current;
      if (el && !el.paused) el.pause();
    };
    const handleVisibility = () => {
      const el = videoRef.current;
      if (!el) return;
      if (document.hidden) {
        if (!el.paused) el.pause();
      } else if (autoPlayWhenVisible && !userPausedRef.current && el.paused) {
        tryStartPlayback(el, true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', pauseNow);
    document.addEventListener('freeze', pauseNow);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', pauseNow);
      document.removeEventListener('freeze', pauseNow);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlayWhenVisible, masterMuted, hasOriginalAudio, effectiveVideoVolume]);

  // If another feed video starts playing manually, pause this one cleanly
  useEffect(() => {
    if (!isExternallyPlaying && playing && !autoPlayWhenVisible) {
      videoRef.current?.pause();
    }
  }, [isExternallyPlaying, playing, autoPlayWhenVisible]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const revealControlsTemporarily = (currentlyPlaying: boolean) => {
    setShowControls(true);
    if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
    if (currentlyPlaying) {
      hideTimerRef.current = window.setTimeout(() => setShowControls(false), 2600);
    }
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused || el.ended) {
      userPausedRef.current = false;
      if (el.ended) el.currentTime = 0;
      tryStartPlayback(el, true);
      revealControlsTemporarily(true);
    } else {
      userPausedRef.current = true;
      el.pause();
      revealControlsTemporarily(false);
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!effectiveAudioAvailable) return;
    if (masterMuted || masterVolume <= 0.001) {
      const nextVol = Math.max(0.2, lastNonZeroMasterVolRef.current || 1);
      setMasterVolume(nextVol);
      setMasterMuted(false);
    } else {
      lastNonZeroMasterVolRef.current = masterVolume;
      setMasterMuted(true);
    }
    revealControlsTemporarily(playing);
  };

  const handleVolumeSlider = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const next = Math.max(0, Math.min(1, Number(e.target.value)));
    setMasterVolume(next);
    if (next <= 0.001) {
      setMasterMuted(true);
    } else {
      lastNonZeroMasterVolRef.current = next;
      setMasterMuted(false);
    }
    revealControlsTemporarily(playing);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el || !duration) return;
    const nextTime = Math.max(0, Math.min(duration, Number(e.target.value)));
    el.currentTime = nextTime;
    setCurrentTime(nextTime);
    revealControlsTemporarily(playing);
  };

  const handleFullscreen = (e: React.MouseEvent) => {
    e.stopPropagation();
    const node = containerRef.current;
    if (!node) return;
    if (document.fullscreenElement === node) {
      void document.exitFullscreen?.().catch(() => {});
    } else if (typeof node.requestFullscreen === 'function') {
      void node.requestFullscreen().catch(() => {});
    }
  };

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={() => revealControlsTemporarily(playing)}
      onMouseLeave={() => {
        if (playing) setShowControls(false);
      }}
      onClick={togglePlay}
      className="group relative cursor-pointer select-none bg-black overflow-hidden"
    >
      <video
        ref={videoRef}
        src={src?.trim() || undefined}
        poster={poster}
        playsInline
        loop
        preload={preload}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
          el.muted = masterMuted || !hasOriginalAudio;
          el.volume = effectiveVideoVolume;
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
        }}
        onPlay={() => {
          setPlaying(true);
          onPlayStateChange(postId, true);
          revealControlsTemporarily(true);
        }}
        onPause={() => {
          setPlaying(false);
          onPlayStateChange(postId, false);
          revealControlsTemporarily(false);
        }}
        onEnded={() => {
          setPlaying(false);
          onPlayStateChange(postId, false);
          revealControlsTemporarily(false);
        }}
        onError={(e) => {
          if (
            e.currentTarget.currentSrc !== fallbackSrc &&
            e.currentTarget.dataset.rawFallback !== '1'
          ) {
            e.currentTarget.dataset.rawFallback = '1';
            e.currentTarget.src = fallbackSrc;
          }
        }}
        aria-label={ariaLabel}
        className={`w-full bg-black object-contain ${isFullscreen ? 'h-full max-h-screen' : 'max-h-[640px]'}`}
      />

      {lyrics && (
        <LyricsOverlay
          lyrics={lyrics}
          musicLabel={musicLabel}
          isPlaying={playing && !masterMuted && hasAddedSong}
          mediaCurrentTime={currentTime}
        />
      )}

      {/* Song pill when shown; headless unified audio controller when song details are hidden */}
      {musicLabel &&
        (hideMusicDetails ? (
          <PostMusicPill
            label={musicLabel}
            externalPlaying={playing}
            muted={masterMuted || !hasAddedSong}
            volume={effectiveMusicVolume}
            headless
          />
        ) : (
          <div
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-none absolute top-3 left-3 right-3 z-20 flex justify-start"
          >
            <div className="pointer-events-auto">
              <PostMusicPill
                label={musicLabel}
                externalPlaying={playing}
                muted={masterMuted || !hasAddedSong}
                volume={effectiveMusicVolume}
              />
            </div>
          </div>
        ))}

      {/* Subtle center Play indicator when paused */}
      {!playing && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/55 text-white shadow-lg backdrop-blur-xs transition-transform group-hover:scale-105">
            <Play className="h-6 w-6 translate-x-0.5 fill-white" />
          </span>
        </div>
      )}

      {/* Single unified bottom video + music control bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pt-6 pb-2.5 transition-opacity duration-200 ${
          showControls || !playing ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-2.5 text-white">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
            aria-label={playing ? 'Pause video' : 'Play video'}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/15 focus:outline-none"
          >
            {playing ? (
              <Pause className="h-4 w-4 fill-white" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 translate-x-[0.5px] fill-white" aria-hidden="true" />
            )}
          </button>

          <span className="shrink-0 text-[11px] font-medium tabular-nums text-white/95">
            {formatClock(currentTime)} / {formatClock(duration)}
          </span>

          <div className="flex-1" />

          {/* Unified single sound button + volume slider controlling BOTH video audio and added song */}
          <div className="flex items-center gap-1.5">
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isDisplayedMuted ? 0 : masterVolume}
              onChange={handleVolumeSlider}
              aria-label="Master volume"
              disabled={!effectiveAudioAvailable}
              className="hidden sm:block h-1 w-16 cursor-pointer appearance-none rounded-full bg-white/35 accent-white disabled:opacity-40 focus:outline-none"
            />
            <button
              type="button"
              onClick={toggleMute}
              disabled={!effectiveAudioAvailable}
              aria-label={isDisplayedMuted ? 'Unmute audio' : 'Mute audio'}
              aria-pressed={isDisplayedMuted}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/15 disabled:opacity-45 focus:outline-none"
            >
              {isDisplayedMuted ? (
                <VolumeX className="h-4 w-4 text-white/90" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4 text-white" aria-hidden="true" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={handleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/15 focus:outline-none"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Clean slim scrub progress bar */}
        <div className="relative mt-1.5 flex h-3 items-center">
          <div className="pointer-events-none h-1 w-full overflow-hidden rounded-full bg-white/30">
            <div
              style={{ width: `${progressPct}%` }}
              className="keep-light-surface h-full rounded-full bg-white transition-[width] duration-100 ease-linear"
            />
          </div>
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.05}
            value={Math.min(currentTime, duration || 1)}
            onChange={handleSeek}
            aria-label="Seek video"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>
      </div>
    </div>
  );
};

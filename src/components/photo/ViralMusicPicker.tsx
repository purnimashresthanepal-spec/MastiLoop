import React, { useEffect, useState } from 'react';
import { Loader2, Music2, Pause, Play, Search, X } from 'lucide-react';
import {
  VIRAL_MUSIC_CATEGORIES,
  searchViralSongs,
  type ExternalSongTrack,
  type MusicCategoryId,
} from '../../utils/musicSearch';
import { PHOTO_MUSIC_TRACKS, type PhotoMusicId } from '../../utils/photoEditorLogic';

interface ViralMusicPickerProps {
  selectedMusicId: PhotoMusicId | null;
  selectedExternalSong: ExternalSongTrack | null;
  playingKey: string | null;
  onSelectBuiltIn: (musicId: PhotoMusicId | null) => void;
  onToggleBuiltInPreview: (musicId: PhotoMusicId) => void;
  onSelectExternal: (track: ExternalSongTrack | null) => void;
  onToggleExternalPreview: (track: ExternalSongTrack) => void;
  onClearAll: () => void;
}

export const ViralMusicPicker: React.FC<ViralMusicPickerProps> = ({
  selectedMusicId,
  selectedExternalSong,
  playingKey,
  onSelectBuiltIn,
  onToggleBuiltInPreview,
  onSelectExternal,
  onToggleExternalPreview,
  onClearAll,
}) => {
  const [category, setCategory] = useState<MusicCategoryId>('viral');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [results, setResults] = useState<ExternalSongTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBuiltInTab = category === 'builtin' && !activeQuery;

  useEffect(() => {
    if (isBuiltInTab) {
      setLoading(false);
      setError(null);
      return;
    }

    const cat = VIRAL_MUSIC_CATEGORIES.find((c) => c.id === category);
    const term = activeQuery || cat?.query || 'pop hits trending';
    const controller = new AbortController();

    setLoading(true);
    setError(null);

    searchViralSongs(term, controller.signal)
      .then((tracks) => {
        if (controller.signal.aborted) return;
        setResults(tracks);
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Unable to load songs.');
        setLoading(false);
      });

    return () => controller.abort();
  }, [category, activeQuery, isBuiltInTab]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) {
      setActiveQuery('');
      return;
    }
    setActiveQuery(trimmed);
  };

  const hasAnySelection = Boolean(selectedMusicId || selectedExternalSong);

  return (
    <div className="space-y-2.5">
      {/* Search bar like FB/TikTok */}
      <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/45"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              if (!e.target.value.trim()) setActiveQuery('');
            }}
            placeholder="Search viral, Nepali, Bollywood, movie songs…"
            aria-label="Search viral or movie songs"
            className="w-full rounded-xl border border-white/15 bg-white/10 py-2 pl-9 pr-8 text-xs text-white placeholder:text-white/45 focus:border-[#22C7B8] focus:outline-none"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setActiveQuery('');
              }}
              aria-label="Clear song search"
              className="absolute right-2 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white/75 hover:bg-white/25"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
        <button
          type="submit"
          className="shrink-0 rounded-xl bg-[#6C4CF1] px-3 py-2 text-xs font-semibold text-white hover:bg-[#5738DB]"
        >
          Search
        </button>
      </form>

      {/* Category chips */}
      <div className="flex flex-wrap items-center gap-1.5">
        {VIRAL_MUSIC_CATEGORIES.map((tab) => {
          const active = !activeQuery && category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveQuery('');
                setSearchInput('');
                setCategory(tab.id);
              }}
              className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#22C7B8] text-[#112A27]'
                  : 'bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Results list */}
      {isBuiltInTab ? (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {PHOTO_MUSIC_TRACKS.map((track) => {
            const selected = selectedMusicId === track.id && !selectedExternalSong;
            const playing = playingKey === track.id;
            return (
              <div
                key={track.id}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                  selected ? 'border-[#22C7B8] bg-[#22C7B8]/15' : 'border-white/10 bg-white/5'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectBuiltIn(selected ? null : track.id)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/75">
                    <Music2 className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">{track.title}</p>
                    <p className="truncate text-[11px] text-white/60">{track.mood}</p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleBuiltInPreview(track.id)}
                  aria-label={playing ? `Pause ${track.title}` : `Preview ${track.title}`}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
              </div>
            );
          })}
        </div>
      ) : loading ? (
        <div className="flex items-center justify-center gap-2 py-6 text-xs text-white/70">
          <Loader2 className="h-4 w-4 animate-spin text-[#22C7B8]" />
          Loading songs…
        </div>
      ) : error ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-4 text-center">
          <p className="text-xs text-[#FF9A9E]">{error}</p>
          <button
            type="button"
            onClick={() => setCategory('builtin')}
            className="rounded-lg bg-white/15 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/25"
          >
            Use built-in offline tracks
          </button>
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-center text-xs text-white/65">
          No songs found. Try another title, singer, or movie name.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {results.map((track) => {
            const selected = selectedExternalSong?.id === track.id;
            const playing = playingKey === track.id;
            return (
              <div
                key={track.id}
                className={`flex items-center justify-between gap-2.5 rounded-xl border p-2 transition-colors ${
                  selected
                    ? 'border-[#22C7B8] bg-[#22C7B8]/15'
                    : 'border-white/10 bg-white/5 hover:border-white/25'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectExternal(selected ? null : track)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                >
                  {track.artworkUrl ? (
                    <img
                      src={track.artworkUrl}
                      alt={track.title}
                      loading="lazy"
                      className="h-10 w-10 shrink-0 rounded-lg object-cover bg-white/10"
                    />
                  ) : (
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white/75">
                      <Music2 className="h-4 w-4" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-white">{track.title}</p>
                    <p className="truncate text-[11px] text-white/65">
                      {track.artist}
                      {track.album ? ` · ${track.album}` : ''}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleExternalPreview(track)}
                  aria-label={playing ? `Pause ${track.title}` : `Preview ${track.title}`}
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
                    playing
                      ? 'bg-[#22C7B8] text-[#112A27]'
                      : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {hasAnySelection && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <p className="truncate text-[11px] text-white/70">
            Selected:{' '}
            <span className="font-semibold text-[#5CE6D9]">
              {selectedExternalSong
                ? `${selectedExternalSong.title} — ${selectedExternalSong.artist}`
                : PHOTO_MUSIC_TRACKS.find((t) => t.id === selectedMusicId)?.title || ''}
            </span>
          </p>
          <button
            type="button"
            onClick={onClearAll}
            className="shrink-0 text-[11px] font-semibold text-[#FF9A9E] hover:underline"
          >
            Remove
          </button>
        </div>
      )}
    </div>
  );
};

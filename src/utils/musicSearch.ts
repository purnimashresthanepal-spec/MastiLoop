export interface ExternalSongTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  previewUrl: string;
  genre: string;
}

export type MusicCategoryId =
  | 'viral'
  | 'nepali'
  | 'bollywood'
  | 'movies'
  | 'reels'
  | 'builtin';

export interface MusicCategoryTab {
  id: MusicCategoryId;
  label: string;
  emoji: string;
  query: string;
}

export const VIRAL_MUSIC_CATEGORIES: MusicCategoryTab[] = [
  { id: 'viral', label: 'Viral', emoji: '🔥', query: 'pop hits trending 2025' },
  { id: 'nepali', label: 'Nepali', emoji: '🇳🇵', query: 'Sajjan Raj Vaidya' },
  { id: 'bollywood', label: 'Bollywood', emoji: '🎬', query: 'Arijit Singh bollywood' },
  { id: 'movies', label: 'Movie OST', emoji: '🍿', query: 'movie soundtrack theme' },
  { id: 'reels', label: 'Dance', emoji: '💃', query: 'Punjabi dance hits' },
  { id: 'builtin', label: 'Built-in', emoji: '🎹', query: '' },
];

interface ItunesSearchResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  previewUrl?: string;
  primaryGenreName?: string;
}

interface ItunesSearchResponse {
  results?: ItunesSearchResult[];
}

const PREVIEW_CACHE_STORAGE_KEY = 'mastiloop_song_previews_v1';
const MAX_PREVIEW_CACHE_ENTRIES = 60;

const searchCache = new Map<string, ExternalSongTrack[]>();
const previewByLabelCache = new Map<string, ExternalSongTrack>();
let cacheHydrated = false;
let activeAudioEl: HTMLAudioElement | null = null;
let activeExternalUrl: string | null = null;
const playbackListeners = new Set<(activeUrl: string | null) => void>();

function notifyPlaybackListeners(): void {
  for (const listener of playbackListeners) {
    try {
      listener(activeExternalUrl);
    } catch {
      // Ignore listener errors
    }
  }
}

export function subscribeExternalPlayback(
  listener: (activeUrl: string | null) => void,
): () => void {
  playbackListeners.add(listener);
  return () => {
    playbackListeners.delete(listener);
  };
}

export function getActiveExternalSongUrl(): string | null {
  return activeExternalUrl;
}

function hydratePreviewCache(): void {
  if (cacheHydrated) return;
  cacheHydrated = true;
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const raw = window.localStorage.getItem(PREVIEW_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, ExternalSongTrack>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const [key, value] of Object.entries(parsed)) {
      if (value && typeof value.previewUrl === 'string' && value.title) {
        previewByLabelCache.set(key, value);
      }
    }
  } catch {
    // Ignore storage read errors
  }
}

function persistPreviewCache(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const obj: Record<string, ExternalSongTrack> = {};
    const entries = Array.from(previewByLabelCache.entries()).slice(-MAX_PREVIEW_CACHE_ENTRIES);
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    window.localStorage.setItem(PREVIEW_CACHE_STORAGE_KEY, JSON.stringify(obj));
  } catch {
    // Ignore quota or storage errors
  }
}

export function cacheResolvedSongPreview(label: string, track: ExternalSongTrack): void {
  const key = label.trim().toLowerCase();
  if (!key || !track.previewUrl) return;
  hydratePreviewCache();
  previewByLabelCache.set(key, track);
  if (previewByLabelCache.size > MAX_PREVIEW_CACHE_ENTRIES) {
    const firstKey = previewByLabelCache.keys().next().value;
    if (firstKey) previewByLabelCache.delete(firstKey);
  }
  persistPreviewCache();
}

export function getCachedSongPreview(label: string): ExternalSongTrack | null {
  const key = label.trim().toLowerCase();
  if (!key) return null;
  hydratePreviewCache();
  return previewByLabelCache.get(key) || null;
}

export function extractMusicTagFromCaption(caption: string): {
  label: string | null;
  cleanCaption: string;
} {
  const text = (caption || '')
    .replace(/\s*\[\[thumb:https?:\/\/[^\s\]"'<>]+\]\]/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!text) return { label: null, cleanCaption: '' };

  const match = text.match(/(?:^|\s*[·|•\-–—]?\s*)♪\s*([^\n]+)$/);
  if (!match) {
    return { label: null, cleanCaption: text };
  }

  const label = match[1].trim();
  if (!label) {
    return { label: null, cleanCaption: text };
  }

  const prefix = text.slice(0, match.index).replace(/[\s·|•\-–—]+$/, '').trim();
  return {
    label,
    cleanCaption: prefix,
  };
}

export function formatSongBadgeLabel(title: string, artist?: string): string {
  const cleanTitle = title.trim();
  const cleanArtist = (artist || '').trim();
  if (!cleanTitle) return '';
  if (!cleanArtist) return cleanTitle.slice(0, 48);
  const combined = `${cleanTitle} — ${cleanArtist}`;
  return combined.length > 52 ? `${combined.slice(0, 49).trimEnd()}…` : combined;
}

export function normalizeItunesResults(payload: ItunesSearchResponse): ExternalSongTrack[] {
  const list = Array.isArray(payload?.results) ? payload.results : [];
  const seen = new Set<string>();
  const tracks: ExternalSongTrack[] = [];
  for (const item of list) {
    if (!item.previewUrl || !item.trackName || !item.trackId) continue;
    const id = `itunes-${item.trackId}`;
    if (seen.has(id)) continue;
    seen.add(id);
    tracks.push({
      id,
      title: item.trackName.trim(),
      artist: (item.artistName || 'Unknown artist').trim(),
      album: (item.collectionName || '').trim(),
      artworkUrl: (item.artworkUrl100 || item.artworkUrl60 || '').replace(/^http:/, 'https:'),
      previewUrl: item.previewUrl.replace(/^http:/, 'https:'),
      genre: (item.primaryGenreName || 'Music').trim(),
    });
  }
  return tracks;
}

export async function searchViralSongs(
  query: string,
  signal?: AbortSignal,
): Promise<ExternalSongTrack[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];
  const cacheKey = trimmed.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(
    trimmed,
  )}&media=music&entity=song&limit=14`;

  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error('Could not load songs right now.');
  }
  const data = (await res.json()) as ItunesSearchResponse;
  const tracks = normalizeItunesResults(data);
  if (tracks.length > 0) {
    searchCache.set(cacheKey, tracks);
  }
  return tracks;
}

export async function resolveSongPreviewForLabel(
  label: string,
  signal?: AbortSignal,
): Promise<ExternalSongTrack | null> {
  const cached = getCachedSongPreview(label);
  if (cached) return cached;

  const cleanQuery = label.replace(/—|…/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleanQuery) return null;

  const matches = await searchViralSongs(cleanQuery, signal);
  if (matches.length === 0) return null;
  const chosen = matches[0];
  cacheResolvedSongPreview(label, chosen);
  return chosen;
}

export function stopExternalSongPreview(): void {
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // Ignore audio teardown errors
    }
    activeAudioEl.onended = null;
    activeAudioEl.onerror = null;
    activeAudioEl = null;
  }
  if (activeExternalUrl !== null) {
    activeExternalUrl = null;
    notifyPlaybackListeners();
  }
}

export function playExternalSongPreview(
  previewUrl: string,
  callbacks?: { onEnded?: () => void; onError?: () => void; loop?: boolean },
): boolean {
  if (typeof window === 'undefined' || typeof Audio === 'undefined' || !previewUrl) {
    return false;
  }
  if (activeExternalUrl === previewUrl && activeAudioEl && !activeAudioEl.paused) {
    stopExternalSongPreview();
    return false;
  }
  stopExternalSongPreview();
  try {
    const audio = new Audio(previewUrl);
    audio.crossOrigin = 'anonymous';
    audio.volume = 0.85;
    audio.loop = Boolean(callbacks?.loop);
    audio.onended = () => {
      if (activeAudioEl === audio) {
        activeAudioEl = null;
        activeExternalUrl = null;
        notifyPlaybackListeners();
      }
      callbacks?.onEnded?.();
    };
    audio.onerror = () => {
      if (activeAudioEl === audio) {
        activeAudioEl = null;
        activeExternalUrl = null;
        notifyPlaybackListeners();
      }
      callbacks?.onError?.();
    };
    activeAudioEl = audio;
    activeExternalUrl = previewUrl;
    notifyPlaybackListeners();
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (activeAudioEl === audio) {
          activeAudioEl = null;
          activeExternalUrl = null;
          notifyPlaybackListeners();
        }
        callbacks?.onError?.();
      });
    }
    return true;
  } catch {
    return false;
  }
}

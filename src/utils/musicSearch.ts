export interface ExternalSongTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string;
  previewUrl: string;
  genre: string;
}

export type SongLyricsStyle = 'clean' | 'glass' | 'pill' | 'outline';

export type SongLyricsTransition = 'fade' | 'slide' | 'pop' | 'karaoke' | 'type' | 'wave';

export const LYRICS_TRANSITIONS: { id: SongLyricsTransition; label: string; code: string }[] = [
  { id: 'fade', label: 'Fade', code: 'f' },
  { id: 'slide', label: 'Slide', code: 's' },
  { id: 'pop', label: 'Pop', code: 'p' },
  { id: 'karaoke', label: 'Karaoke', code: 'k' },
  { id: 'type', label: 'Type', code: 't' },
  { id: 'wave', label: 'Zoom', code: 'w' },
];

export interface SongLyricsOverlay {
  text: string;
  /** Normalized 0..1 coordinates */
  x: number;
  y: number;
  /** Display font size in px (12..40) */
  size: number;
  style: SongLyricsStyle;
  /** Line-by-line transition animation synced with song playback */
  transition?: SongLyricsTransition;
}

export const HIDE_SONG_DETAILS_TOKEN = '[[nomusbadge]]';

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
const timeListeners = new Set<(currentTime: number, duration: number) => void>();
let timeTickerId: number | null = null;

function notifyPlaybackListeners(): void {
  for (const listener of playbackListeners) {
    try {
      listener(activeExternalUrl);
    } catch {
      // Ignore listener errors
    }
  }
}

function notifyTimeListeners(): void {
  const cur = activeAudioEl ? activeAudioEl.currentTime || 0 : 0;
  const dur =
    activeAudioEl && Number.isFinite(activeAudioEl.duration) ? activeAudioEl.duration : 0;
  for (const listener of timeListeners) {
    try {
      listener(cur, dur);
    } catch {
      // Ignore listener errors
    }
  }
}

function startTimeTicker(): void {
  if (typeof window === 'undefined' || timeTickerId !== null) return;
  timeTickerId = window.setInterval(() => {
    if (!activeAudioEl || activeAudioEl.paused) return;
    notifyTimeListeners();
  }, 150);
}

function stopTimeTicker(): void {
  if (timeTickerId !== null && typeof window !== 'undefined') {
    window.clearInterval(timeTickerId);
    timeTickerId = null;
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

export function subscribeExternalTime(
  listener: (currentTime: number, duration: number) => void,
): () => void {
  timeListeners.add(listener);
  return () => {
    timeListeners.delete(listener);
  };
}

export function getActiveExternalSongUrl(): string | null {
  return activeExternalUrl;
}

export function getActiveExternalSongTime(): number {
  return activeAudioEl ? activeAudioEl.currentTime || 0 : 0;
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

const STYLE_TO_CODE: Record<SongLyricsStyle, string> = {
  clean: 'c',
  glass: 'g',
  pill: 'p',
  outline: 'o',
};

const CODE_TO_STYLE: Record<string, SongLyricsStyle> = {
  c: 'clean',
  g: 'glass',
  p: 'pill',
  o: 'outline',
};

const TRANSITION_TO_CODE: Record<SongLyricsTransition, string> = {
  fade: 'f',
  slide: 's',
  pop: 'p',
  karaoke: 'k',
  type: 't',
  wave: 'w',
};

const CODE_TO_TRANSITION: Record<string, SongLyricsTransition> = {
  f: 'fade',
  s: 'slide',
  p: 'pop',
  k: 'karaoke',
  t: 'type',
  w: 'wave',
};

export function clampLyricsOverlay(lyrics: SongLyricsOverlay): SongLyricsOverlay {
  const cleanText = String(lyrics.text || '')
    .replace(/\]\]/g, '')
    .replace(/\r/g, '')
    .trim()
    .slice(0, 120);
  const x = Math.max(0.1, Math.min(0.9, Number.isFinite(lyrics.x) ? lyrics.x : 0.5));
  const y = Math.max(0.1, Math.min(0.9, Number.isFinite(lyrics.y) ? lyrics.y : 0.72));
  const size = Math.max(12, Math.min(40, Math.round(Number.isFinite(lyrics.size) ? lyrics.size : 18)));
  const style: SongLyricsStyle =
    lyrics.style in STYLE_TO_CODE ? lyrics.style : 'glass';
  const transition: SongLyricsTransition =
    lyrics.transition && lyrics.transition in TRANSITION_TO_CODE ? lyrics.transition : 'fade';
  return { text: cleanText, x, y, size, style, transition };
}

export function formatLyricsOverlayTag(lyrics: SongLyricsOverlay | null | undefined): string {
  if (!lyrics || !lyrics.text?.trim()) return '';
  const safe = clampLyricsOverlay(lyrics);
  if (!safe.text) return '';
  const xInt = Math.round(safe.x * 100);
  const yInt = Math.round(safe.y * 100);
  const code = STYLE_TO_CODE[safe.style] || 'g';
  const trCode = safe.transition && safe.transition !== 'fade' ? `,${TRANSITION_TO_CODE[safe.transition]}` : '';
  const compactText = safe.text.replace(/\n+/g, ' / ');
  return `[[lyr:${xInt},${yInt},${safe.size},${code}${trCode}|${compactText}]]`;
}

export function formatAudioMixTag(
  videoVolume?: number,
  musicVolume?: number,
): string {
  const safeVideo =
    videoVolume === undefined || !Number.isFinite(videoVolume)
      ? 100
      : Math.max(0, Math.min(100, Math.round(videoVolume)));
  const safeMusic =
    musicVolume === undefined || !Number.isFinite(musicVolume)
      ? 100
      : Math.max(0, Math.min(100, Math.round(musicVolume)));
  if (safeVideo === 100 && safeMusic === 100) return '';
  return `[[aud:${safeVideo},${safeMusic}]]`;
}

export function extractMusicMetaFromCaption(caption: string): {
  label: string | null;
  cleanCaption: string;
  hideDetails: boolean;
  lyrics: SongLyricsOverlay | null;
  videoVolume: number;
  musicVolume: number;
} {
  let working = (caption || '')
    .replace(/\s*\[\[thumb:https?:\/\/[^\s\]"'<>]+\]\]/gi, ' ');

  const hideDetails = /\[\[nomusbadge\]\]/i.test(working);
  working = working.replace(/\s*\[\[nomusbadge\]\]/gi, ' ');

  let lyrics: SongLyricsOverlay | null = null;
  const lyrMatch = working.match(
    /\[\[lyr:(\d{1,3}),(\d{1,3}),(\d{1,2}),([cgpo])(?:,([fspktw]))?\|([^\]]+)\]\]/i,
  );
  if (lyrMatch) {
    const x = Number(lyrMatch[1]) / 100;
    const y = Number(lyrMatch[2]) / 100;
    const size = Number(lyrMatch[3]);
    const style = CODE_TO_STYLE[lyrMatch[4].toLowerCase()] || 'glass';
    const transition: SongLyricsTransition = lyrMatch[5]
      ? CODE_TO_TRANSITION[lyrMatch[5].toLowerCase()] || 'fade'
      : 'fade';
    const text = lyrMatch[6].trim().replace(/\s*\/\s*/g, '\n');
    if (text) {
      lyrics = clampLyricsOverlay({ text, x, y, size, style, transition });
    }
    working = working.replace(lyrMatch[0], ' ');
  }

  let videoVolume = 100;
  let musicVolume = 100;
  const audMatch = working.match(/\[\[aud:(\d{1,3}),(\d{1,3})\]\]/i);
  if (audMatch) {
    videoVolume = Math.max(0, Math.min(100, Number(audMatch[1])));
    musicVolume = Math.max(0, Math.min(100, Number(audMatch[2])));
    working = working.replace(audMatch[0], ' ');
  }

  const text = working.replace(/\s{2,}/g, ' ').trim();
  if (!text) {
    return { label: null, cleanCaption: '', hideDetails, lyrics, videoVolume, musicVolume };
  }

  const match = text.match(/(?:^|\s*[·|•\-–—]?\s*)♪\s*([^\n]+)$/);
  if (!match) {
    return { label: null, cleanCaption: text, hideDetails, lyrics, videoVolume, musicVolume };
  }

  const label = match[1].trim();
  if (!label) {
    return { label: null, cleanCaption: text, hideDetails, lyrics, videoVolume, musicVolume };
  }

  const prefix = text.slice(0, match.index).replace(/[\s·|•\-–—]+$/, '').trim();
  return {
    label,
    cleanCaption: prefix,
    hideDetails,
    lyrics,
    videoVolume,
    musicVolume,
  };
}

export function extractMusicTagFromCaption(caption: string): {
  label: string | null;
  cleanCaption: string;
} {
  const { label, cleanCaption } = extractMusicMetaFromCaption(caption);
  return { label, cleanCaption };
}

export interface SyncedLyricLine {
  timeSec: number;
  text: string;
}

export interface LyricsFetchResult {
  found: boolean;
  trackName: string;
  artistName: string;
  lines: string[];
  syncedLines?: SyncedLyricLine[];
  hasSynced?: boolean;
  hookIndex?: number;
}

const lyricsCache = new Map<string, LyricsFetchResult>();

function normalizeTextTokens(raw: string): string[] {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

export function pickBestChorusIndex(lines: string[]): number {
  if (!Array.isArray(lines) || lines.length < 4) return 0;
  const freq = new Map<string, { count: number; firstIdx: number }>();
  for (let i = 0; i < lines.length; i += 1) {
    const norm = lines[i].toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
    if (norm.length < 6) continue;
    const prev = freq.get(norm) || { count: 0, firstIdx: i };
    prev.count += 1;
    freq.set(norm, prev);
  }
  let bestIdx = 0;
  let bestCount = 1;
  for (const { count, firstIdx } of freq.values()) {
    if (count > bestCount || (count === bestCount && firstIdx > 0 && bestIdx === 0)) {
      bestCount = count;
      bestIdx = firstIdx;
    }
  }
  return bestCount >= 2 ? bestIdx : Math.min(2, lines.length - 1);
}

export function findLyricIndexForText(lines: string[], targetText: string): number {
  if (!Array.isArray(lines) || lines.length === 0 || !targetText?.trim()) return -1;
  const firstLine = targetText.split(/\r?\n/)[0]?.trim() || '';
  const targetClean = firstLine.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  if (!targetClean) return -1;

  for (let i = 0; i < lines.length; i += 1) {
    const lineClean = lines[i].toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
    if (lineClean === targetClean || (targetClean.length >= 8 && lineClean.includes(targetClean))) {
      return i;
    }
  }
  const wanted = normalizeTextTokens(firstLine);
  if (wanted.length === 0) return -1;
  let bestIdx = -1;
  let bestRatio = 0.65;
  for (let i = 0; i < lines.length; i += 1) {
    const cand = new Set(normalizeTextTokens(lines[i]));
    let hits = 0;
    for (const w of wanted) {
      if (cand.has(w)) hits += 1;
    }
    const ratio = hits / wanted.length;
    if (ratio >= bestRatio) {
      bestRatio = ratio;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function parseClientSyncedLines(raw: string): SyncedLyricLine[] {
  const out: SyncedLyricLine[] = [];
  for (const row of raw.split(/\r?\n/)) {
    const m = row.match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.+)$/);
    if (!m) continue;
    const mins = Number(m[1]);
    const secs = Number(m[2]);
    const fracRaw = m[3] || '0';
    const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
    const timeSec = Math.round((mins * 60 + secs + frac) * 100) / 100;
    const text = m[4].trim();
    if (text && text.length >= 2 && !/^[♪♫\s\-–—.]+$/.test(text)) {
      out.push({ timeSec, text });
    }
  }
  return out.slice(0, 120);
}

function parseClientLrcLines(raw: string): string[] {
  const out: string[] = [];
  for (const row of raw.split(/\r?\n/)) {
    const m = row.match(/^\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]\s*(.+)$/);
    const line = (m ? m[1] : row).trim();
    if (line && line.length >= 2 && !/^\[.+\]$/.test(line)) {
      out.push(line);
    }
  }
  return out.slice(0, 120);
}

function scoreClientCandidate(
  item: { trackName?: string; artistName?: string; albumName?: string; syncedLyrics?: string },
  wantedTitle: string,
  wantedArtist: string,
): number {
  const titleTokens = normalizeTextTokens(wantedTitle);
  const candTitleTokens = new Set(normalizeTextTokens(item.trackName || ''));
  if (titleTokens.length === 0 || candTitleTokens.size === 0) return -1;
  let titleHits = 0;
  for (const t of titleTokens) {
    if (candTitleTokens.has(t)) titleHits += 1;
  }
  const titleScore = titleHits / titleTokens.length;
  if (titleScore < 0.5) return -1;

  let artistScore = 1;
  if (wantedArtist) {
    const primary = wantedArtist.split(/,|&|\band\b|\//i)[0]?.trim() || wantedArtist;
    const aTokens = normalizeTextTokens(primary);
    const candATokens = new Set(normalizeTextTokens(item.artistName || ''));
    let hits = 0;
    for (const t of aTokens) {
      if (candATokens.has(t)) hits += 1;
    }
    artistScore = aTokens.length > 0 ? hits / aTokens.length : 1;
    if (artistScore < 0.35 && titleScore < 1) return -1;
  }

  let score = titleScore * 55 + artistScore * 35;
  if (item.syncedLyrics?.trim()) score += 14;
  const hay = `${item.trackName || ''} ${item.albumName || ''}`.toLowerCase();
  const lw = wantedTitle.toLowerCase();
  for (const bad of ['karaoke', 'instrumental', 'cover', 'tribute', 'nightcore', 'sped up', 'slowed']) {
    if (hay.includes(bad) && !lw.includes(bad)) score -= 24;
  }
  return score;
}

export function splitSongBadgeLabel(label: string): { title: string; artist: string } {
  const parts = String(label || '').replace(/…/g, '').split(/\s+—\s+/);
  return {
    title: (parts[0] || '').trim(),
    artist: (parts[1] || '').trim(),
  };
}

export async function fetchSongLyrics(params: {
  title: string;
  artist?: string;
  signal?: AbortSignal;
}): Promise<LyricsFetchResult> {
  const title = params.title.trim();
  const artist = (params.artist || '').trim();
  if (!title) {
    return { found: false, trackName: '', artistName: artist, lines: [], syncedLines: [], hasSynced: false, hookIndex: 0 };
  }
  const cacheKey = `${title.toLowerCase()}__${artist.toLowerCase()}`;
  const cached = lyricsCache.get(cacheKey);
  if (cached) return cached;

  // Try server proxy first (avoids browser CORS issues and caches cleanly)
  try {
    const qs = new URLSearchParams({ title, ...(artist ? { artist } : {}) });
    const res = await fetch(`/api/lyrics?${qs.toString()}`, { signal: params.signal });
    if (res.ok) {
      const data = (await res.json()) as Partial<LyricsFetchResult>;
      if (data.found && Array.isArray(data.lines) && data.lines.length > 0) {
        const lines = data.lines.map((l) => String(l));
        const syncedLines = Array.isArray(data.syncedLines)
          ? data.syncedLines
              .filter((s) => s && typeof s.text === 'string' && Number.isFinite(s.timeSec))
              .map((s) => ({ timeSec: Number(s.timeSec), text: String(s.text) }))
          : [];
        const result: LyricsFetchResult = {
          found: true,
          trackName: String(data.trackName || title),
          artistName: String(data.artistName || artist),
          lines,
          syncedLines,
          hasSynced: syncedLines.length > 0,
          hookIndex:
            typeof data.hookIndex === 'number' && data.hookIndex >= 0 && data.hookIndex < lines.length
              ? data.hookIndex
              : pickBestChorusIndex(lines),
        };
        lyricsCache.set(cacheKey, result);
        return result;
      }
      if (data.found === false) {
        const empty: LyricsFetchResult = {
          found: false,
          trackName: title,
          artistName: artist,
          lines: [],
          syncedLines: [],
          hasSynced: false,
          hookIndex: 0,
        };
        lyricsCache.set(cacheKey, empty);
        return empty;
      }
    }
  } catch (err) {
    if (params.signal?.aborted) throw err;
  }

  // Fallback directly to LRCLIB search API with strict scoring
  try {
    const primaryArtist = artist.split(/,|&|\band\b|\//i)[0]?.trim() || artist;
    const q = [title, primaryArtist].filter(Boolean).join(' ');
    const fallbackRes = await fetch(
      `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
      { signal: params.signal },
    );
    if (fallbackRes.ok) {
      const items = (await fallbackRes.json()) as Array<{
        trackName?: string;
        artistName?: string;
        albumName?: string;
        syncedLyrics?: string;
        plainLyrics?: string;
      }>;
      if (Array.isArray(items)) {
        let best: LyricsFetchResult | null = null;
        let bestScore = 35;
        for (const item of items) {
          const score = scoreClientCandidate(item, title, artist);
          if (score <= bestScore) continue;
          const syncedLines = item.syncedLyrics ? parseClientSyncedLines(item.syncedLyrics) : [];
          const plainLines = item.plainLyrics ? parseClientLrcLines(item.plainLyrics) : [];
          const lines = syncedLines.length > 0 ? syncedLines.map((s) => s.text) : plainLines;
          if (lines.length > 0) {
            bestScore = score;
            best = {
              found: true,
              trackName: item.trackName || title,
              artistName: item.artistName || artist,
              lines,
              syncedLines,
              hasSynced: syncedLines.length > 0,
              hookIndex: pickBestChorusIndex(lines),
            };
          }
        }
        if (best) {
          lyricsCache.set(cacheKey, best);
          return best;
        }
      }
    }
  } catch (err) {
    if (params.signal?.aborted) throw err;
  }

  return { found: false, trackName: title, artistName: artist, lines: [], syncedLines: [], hasSynced: false, hookIndex: 0 };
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
  stopTimeTicker();
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // Ignore audio teardown errors
    }
    activeAudioEl.onended = null;
    activeAudioEl.onerror = null;
    activeAudioEl.ontimeupdate = null;
    activeAudioEl = null;
  }
  notifyTimeListeners();
  if (activeExternalUrl !== null) {
    activeExternalUrl = null;
    notifyPlaybackListeners();
  }
}

export function setExternalSongVolume(volume: number): void {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.85));
  if (activeAudioEl) {
    try {
      activeAudioEl.volume = clamped;
    } catch {
      // Ignore volume assignment errors on locked mobile elements
    }
  }
}

export function playExternalSongPreview(
  previewUrl: string,
  callbacks?: { onEnded?: () => void; onError?: () => void; loop?: boolean; volume?: number },
): boolean {
  if (typeof window === 'undefined' || typeof Audio === 'undefined' || !previewUrl) {
    return false;
  }
  const desiredVol =
    callbacks?.volume !== undefined && Number.isFinite(callbacks.volume)
      ? Math.max(0, Math.min(1, callbacks.volume))
      : 0.85;
  if (activeExternalUrl === previewUrl && activeAudioEl && !activeAudioEl.paused) {
    stopExternalSongPreview();
    return false;
  }
  stopExternalSongPreview();
  try {
    const audio = new Audio(previewUrl);
    audio.crossOrigin = 'anonymous';
    audio.volume = desiredVol;
    audio.loop = Boolean(callbacks?.loop);
    audio.ontimeupdate = () => {
      if (activeAudioEl === audio) {
        notifyTimeListeners();
      }
    };
    audio.onended = () => {
      if (activeAudioEl === audio) {
        stopTimeTicker();
        activeAudioEl = null;
        activeExternalUrl = null;
        notifyTimeListeners();
        notifyPlaybackListeners();
      }
      callbacks?.onEnded?.();
    };
    audio.onerror = () => {
      if (activeAudioEl === audio) {
        stopTimeTicker();
        activeAudioEl = null;
        activeExternalUrl = null;
        notifyTimeListeners();
        notifyPlaybackListeners();
      }
      callbacks?.onError?.();
    };
    activeAudioEl = audio;
    activeExternalUrl = previewUrl;
    startTimeTicker();
    notifyPlaybackListeners();
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (activeAudioEl === audio) {
          stopTimeTicker();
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

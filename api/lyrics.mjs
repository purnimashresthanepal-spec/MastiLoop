const LRCLIB_BASE = 'https://lrclib.net/api';

const PENALTY_TERMS = [
  'karaoke',
  'instrumental',
  'cover',
  'tribute',
  'nightcore',
  'sped up',
  'speed up',
  'slowed',
  'reverb',
  '8d',
  'piano',
  'acoustic',
  'orchestral',
  'lofi',
  'lo-fi',
  'live',
  'remix',
  'parody',
];

function cleanTrackQuery(raw) {
  return String(raw || '')
    .replace(/…/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+-\s+(single|ep|remix|remaster(?:ed)?|live|acoustic|edit|version).*$/i, '')
    .replace(/\b(feat\.?|ft\.?|official|video|audio|lyrics|remaster(?:ed)?)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function tokenOverlapScore(target, candidate) {
  const targetTokens = tokenize(target);
  const candTokens = new Set(tokenize(candidate));
  if (targetTokens.length === 0 || candTokens.size === 0) return 0;
  let hits = 0;
  for (const t of targetTokens) {
    if (candTokens.has(t)) hits += 1;
  }
  return hits / targetTokens.length;
}

function scoreLrcCandidate(record, wantedTitle, wantedArtist) {
  const candTitle = String(record?.trackName || '');
  const candArtist = String(record?.artistName || '');
  if (!candTitle) return -1;

  const titleScore = tokenOverlapScore(wantedTitle, candTitle);
  if (titleScore < 0.5) return -1;

  let artistScore = 1;
  if (wantedArtist) {
    // Split multi-artist names (e.g. "Pritam, Arijit Singh" or "The Chainsmokers & Daya")
    const primaryWanted = wantedArtist.split(/,|&|\band\b|\bx\b|\//i)[0]?.trim() || wantedArtist;
    artistScore = Math.max(
      tokenOverlapScore(wantedArtist, candArtist),
      tokenOverlapScore(primaryWanted, candArtist),
    );
    if (artistScore < 0.35 && titleScore < 1) return -1;
  }

  let score = titleScore * 55 + artistScore * 35;

  // Prefer exact title match
  if (cleanTrackQuery(candTitle).toLowerCase() === wantedTitle.toLowerCase()) {
    score += 18;
  }

  // Prefer timestamped synced lyrics so lines move with the song
  if (typeof record?.syncedLyrics === 'string' && record.syncedLyrics.trim()) {
    score += 14;
  }

  // Penalize unwanted covers/karaoke/sped-up versions unless requested in original title
  const lowerWanted = wantedTitle.toLowerCase();
  const lowerCand = `${candTitle} ${record?.albumName || ''}`.toLowerCase();
  for (const term of PENALTY_TERMS) {
    if (lowerCand.includes(term) && !lowerWanted.includes(term)) {
      score -= 24;
    }
  }

  return score;
}

function parseTimestampedLines(syncedLyrics) {
  if (typeof syncedLyrics !== 'string' || !syncedLyrics.trim()) return [];
  const out = [];
  for (const row of syncedLyrics.split(/\r?\n/)) {
    const match = row.match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.+)$/);
    if (!match) continue;
    const mins = Number(match[1]);
    const secs = Number(match[2]);
    const fracRaw = match[3] || '0';
    const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
    const timeSec = Math.round((mins * 60 + secs + frac) * 100) / 100;
    const text = match[4].trim();
    if (text && text.length >= 2 && !/^[♪♫\s\-–—.]+$/.test(text)) {
      out.push({ timeSec, text });
    }
  }
  return out;
}

function parsePlainLines(plainLyrics) {
  if (typeof plainLyrics !== 'string' || !plainLyrics.trim()) return [];
  return plainLyrics
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 2 && !/^\[.+\]$/.test(line));
}

function detectHookIndex(lines) {
  if (!Array.isArray(lines) || lines.length < 4) return 0;
  const freq = new Map();
  for (let i = 0; i < lines.length; i += 1) {
    const norm = lines[i].toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
    if (norm.length < 6) continue;
    const entry = freq.get(norm) || { count: 0, firstIdx: i };
    entry.count += 1;
    freq.set(norm, entry);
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

function normalizeLrcRecord(record) {
  if (!record || typeof record !== 'object') return null;
  const syncedLines = parseTimestampedLines(record.syncedLyrics);
  const plainLines = parsePlainLines(record.plainLyrics);
  const lines = syncedLines.length > 0 ? syncedLines.map((s) => s.text) : plainLines;
  if (lines.length === 0) return null;
  const slicedLines = lines.slice(0, 120);
  const slicedSynced = syncedLines.slice(0, 120);
  const hookIndex = detectHookIndex(slicedLines);
  return {
    trackName: String(record.trackName || '').trim(),
    artistName: String(record.artistName || '').trim(),
    lines: slicedLines,
    syncedLines: slicedSynced,
    hasSynced: slicedSynced.length > 0,
    hookIndex,
  };
}

const LYRICS_RATE_WINDOW_MS = 60_000;
const LYRICS_MAX_REQUESTS_PER_WINDOW = 30;
const lyricsRateBuckets = new Map();

function checkLyricsRateLimit(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  const rawIp =
    (typeof forwarded === 'string' ? forwarded.split(',')[0] : '') ||
    req.socket?.remoteAddress ||
    'unknown';
  const ip = String(rawIp).trim().slice(0, 64) || 'unknown';
  const now = Date.now();
  if (lyricsRateBuckets.size > 1000) {
    for (const [key, timestamps] of lyricsRateBuckets.entries()) {
      const alive = timestamps.filter((ts) => now - ts < LYRICS_RATE_WINDOW_MS);
      if (alive.length === 0) {
        lyricsRateBuckets.delete(key);
      } else if (alive.length !== timestamps.length) {
        lyricsRateBuckets.set(key, alive);
      }
    }
  }
  const existing = lyricsRateBuckets.get(ip) || [];
  const recent = existing.filter((ts) => now - ts < LYRICS_RATE_WINDOW_MS);
  if (recent.length >= LYRICS_MAX_REQUESTS_PER_WINDOW) {
    lyricsRateBuckets.set(ip, recent);
    return false;
  }
  recent.push(now);
  lyricsRateBuckets.set(ip, recent);
  return true;
}

export default async function handler(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!checkLyricsRateLimit(req)) {
    return res.status(429).json({ error: 'Too many lyrics requests. Please wait a moment.' });
  }

  const rawTitle = cleanTrackQuery(String(req.query?.title || '').slice(0, 160));
  const rawArtist = cleanTrackQuery(String(req.query?.artist || '').slice(0, 160));
  if (!rawTitle) {
    return res.status(400).json({ error: 'Song title is required.' });
  }

  const headers = {
    'User-Agent': 'MastiLoop/1.0 (https://mastiloop.app)',
    Accept: 'application/json',
  };

  try {
    // 1. Try exact lookup when artist is known
    if (rawArtist) {
      const exactUrl = `${LRCLIB_BASE}/get?track_name=${encodeURIComponent(rawTitle)}&artist_name=${encodeURIComponent(rawArtist)}`;
      const exactRes = await fetch(exactUrl, { headers, signal: AbortSignal.timeout(7000) });
      if (exactRes.ok) {
        const record = await exactRes.json();
        const normalized = normalizeLrcRecord(record);
        if (normalized && normalized.hasSynced) {
          res.setHeader('Cache-Control', 'public, max-age=86400');
          return res.status(200).json({ found: true, ...normalized });
        }
        // Keep plain exact match as fallback while checking search for a synced version
        if (normalized) {
          const searchQ = `${rawTitle} ${rawArtist}`;
          try {
            const sr = await fetch(`${LRCLIB_BASE}/search?q=${encodeURIComponent(searchQ)}`, {
              headers,
              signal: AbortSignal.timeout(6000),
            });
            if (sr.ok) {
              const list = await sr.json();
              if (Array.isArray(list)) {
                let bestSynced = null;
                let bestScore = 30;
                for (const item of list) {
                  const s = scoreLrcCandidate(item, rawTitle, rawArtist);
                  if (s > bestScore && typeof item?.syncedLyrics === 'string' && item.syncedLyrics.trim()) {
                    const norm = normalizeLrcRecord(item);
                    if (norm && norm.hasSynced) {
                      bestScore = s;
                      bestSynced = norm;
                    }
                  }
                }
                if (bestSynced) {
                  res.setHeader('Cache-Control', 'public, max-age=86400');
                  return res.status(200).json({ found: true, ...bestSynced });
                }
              }
            }
          } catch {
            // Fall through to exact plain lyrics
          }
          res.setHeader('Cache-Control', 'public, max-age=86400');
          return res.status(200).json({ found: true, ...normalized });
        }
      }
    }

    // 2. Scored fuzzy search (never blindly pick an unrelated song)
    const primaryArtist = rawArtist.split(/,|&|\band\b|\//i)[0]?.trim() || rawArtist;
    const queries = [
      [rawTitle, primaryArtist].filter(Boolean).join(' '),
      rawTitle,
    ].filter((v, idx, arr) => v && arr.indexOf(v) === idx);

    for (const q of queries) {
      const searchUrl = `${LRCLIB_BASE}/search?q=${encodeURIComponent(q)}`;
      const searchRes = await fetch(searchUrl, { headers, signal: AbortSignal.timeout(7000) });
      if (!searchRes.ok) continue;
      const list = await searchRes.json();
      if (!Array.isArray(list) || list.length === 0) continue;

      let bestRecord = null;
      let bestScore = 35;
      for (const item of list) {
        const s = scoreLrcCandidate(item, rawTitle, rawArtist);
        if (s > bestScore) {
          const norm = normalizeLrcRecord(item);
          if (norm) {
            bestScore = s;
            bestRecord = norm;
          }
        }
      }
      if (bestRecord) {
        res.setHeader('Cache-Control', 'public, max-age=86400');
        return res.status(200).json({ found: true, ...bestRecord });
      }
    }

    return res.status(200).json({
      found: false,
      trackName: rawTitle,
      artistName: rawArtist,
      lines: [],
      syncedLines: [],
      hasSynced: false,
      hookIndex: 0,
    });
  } catch {
    return res.status(502).json({
      found: false,
      error: 'Lyrics service temporarily unavailable.',
      lines: [],
      syncedLines: [],
      hasSynced: false,
      hookIndex: 0,
    });
  }
}

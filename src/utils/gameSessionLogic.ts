import type { GameId } from '../types';

export type GameSessionStatus = 'invited' | 'active' | 'ended' | 'declined';

export const GAME_SESSION_LIMITS = {
  SESSION_ID_MAX: 128,
  NAME_MAX: 28,
  INITIALS_MAX: 4,
  PHOTO_URL_MAX: 512,
  MAX_STROKES: 40,
  MAX_STROKE_CHARS: 280,
  MAX_GUESSES_TEXT: 120,
  STALE_INVITE_MS: 2 * 60 * 1000,
  STALE_SESSION_MS: 45 * 60 * 1000,
  QUIZ_SECONDS_PER_QUESTION: 15,
  DRAW_SECONDS_PER_ROUND: 50,
} as const;

export interface GameSessionRecord {
  id: string;
  gameId: GameId;
  hostUid: string;
  guestUid: string;
  participants: [string, string];
  status: GameSessionStatus;
  hostName: string;
  hostInitials: string;
  hostColor: string;
  hostPhotoURL?: string;
  guestName: string;
  guestInitials: string;
  guestColor: string;
  guestPhotoURL?: string;
  roundIndex: number;
  hostScore: number;
  guestScore: number;
  hostProgress: number;
  guestProgress: number;
  drawPromptIndex: number;
  drawerUid: string;
  drawStrokes: string[];
  truthCardIndex: number;
  turnUid: string;
  endedByUid?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface GameGuessRecord {
  id: string;
  sessionId: string;
  senderUid: string;
  senderName: string;
  text: string;
  matched: boolean;
  createdAtMs: number;
}

export interface DrawPoint {
  /** Normalized horizontal coordinate in range 0..1000 */
  x: number;
  /** Normalized vertical coordinate in range 0..1000 */
  y: number;
}

export interface DrawStroke {
  color: string;
  size: number;
  points: DrawPoint[];
}

export interface FriendGameEligibility {
  allowed: boolean;
  reason?: string;
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function canInviteFriendToGame(params: {
  personName: string;
  isFriend: boolean;
  isBlocked: boolean;
}): FriendGameEligibility {
  if (params.isBlocked) {
    return {
      allowed: false,
      reason: `Unblock ${params.personName} to play games together.`,
    };
  }
  if (!params.isFriend) {
    return {
      allowed: false,
      reason: `Add ${params.personName} as a friend first to play games together.`,
    };
  }
  return { allowed: true };
}

export const ALL_GAME_IDS: readonly GameId[] = [
  'world-quiz',
  'draw-guess',
  'two-truths',
  'word-scramble',
  'emoji-decode',
  'memory-match',
  'would-you-rather',
  'imposter-game',
] as const;

export function isValidGameId(value: unknown): value is GameId {
  return typeof value === 'string' && (ALL_GAME_IDS as readonly string[]).includes(value);
}

export function getGameDisplayTitle(gameId: GameId): string {
  switch (gameId) {
    case 'world-quiz':
      return 'World Quiz';
    case 'draw-guess':
      return 'Draw & Guess';
    case 'two-truths':
      return 'Two Truths & a Lie';
    case 'word-scramble':
      return 'Word Scramble';
    case 'emoji-decode':
      return 'Emoji Decode';
    case 'memory-match':
      return 'Memory Match';
    case 'would-you-rather':
      return 'Would You Rather';
    case 'imposter-game':
      return 'Imposter Mystery';
  }
}

export function getComboMultiplier(streak: number): number {
  if (streak >= 3) return 3;
  if (streak >= 2) return 2;
  return 1;
}

export function computeQuizScoreDelta(params: {
  isCorrect: boolean;
  timeLeftSec: number;
  totalSec: number;
  currentStreak: number;
}): {
  pointsEarned: number;
  speedBonus: number;
  multiplier: number;
  nextStreak: number;
} {
  if (!params.isCorrect) {
    return {
      pointsEarned: 0,
      speedBonus: 0,
      multiplier: 1,
      nextStreak: 0,
    };
  }

  const nextStreak = params.currentStreak + 1;
  const multiplier = getComboMultiplier(nextStreak);
  const clampedTotal = Math.max(1, params.totalSec);
  const ratio = Math.max(0, Math.min(1, params.timeLeftSec / clampedTotal));
  const speedBonus = Math.round(ratio * 50);
  const base = 100 + speedBonus;
  const pointsEarned = base * multiplier;

  return {
    pointsEarned,
    speedBonus,
    multiplier,
    nextStreak,
  };
}

export function determineMatchWinner(params: {
  hostScore: number;
  guestScore: number;
  hostName: string;
  guestName: string;
}): {
  outcome: 'host' | 'guest' | 'tie';
  headline: string;
  winnerName: string | null;
} {
  if (params.hostScore > params.guestScore) {
    return {
      outcome: 'host',
      headline: `${params.hostName} takes the crown!`,
      winnerName: params.hostName,
    };
  }
  if (params.guestScore > params.hostScore) {
    return {
      outcome: 'guest',
      headline: `${params.guestName} takes the crown!`,
      winnerName: params.guestName,
    };
  }
  return {
    outcome: 'tie',
    headline: 'Dead heat — rematch?',
    winnerName: null,
  };
}

function clampCoord(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(1000, Math.round(val)));
}

function clampBrushSize(size: number): number {
  if (!Number.isFinite(size)) return 6;
  return Math.max(2, Math.min(36, Math.round(size)));
}

/**
 * Downsamples a stroke's points evenly so the encoded string fits safely within
 * the Firestore rule per-stroke character limit.
 */
function downsamplePoints(points: DrawPoint[], maxPoints: number): DrawPoint[] {
  if (points.length <= maxPoints) return points;
  const out: DrawPoint[] = [points[0]];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 1; i < maxPoints - 1; i += 1) {
    out.push(points[Math.round(i * step)]);
  }
  out.push(points[points.length - 1]);
  return out;
}

export function encodeDrawStroke(stroke: DrawStroke): string {
  const color = HEX_COLOR_RE.test(stroke.color) ? stroke.color.toUpperCase() : '#6C4CF1';
  const size = clampBrushSize(stroke.size);
  const safePoints = stroke.points.length > 0 ? stroke.points : [{ x: 0, y: 0 }];

  const prefix = `${color}:${size}:`;
  const maxBodyLen = GAME_SESSION_LIMITS.MAX_STROKE_CHARS - prefix.length;

  let maxPts = Math.min(safePoints.length, 32);
  while (maxPts >= 2) {
    const sampled = downsamplePoints(safePoints, maxPts);
    const body = sampled.map((p) => `${clampCoord(p.x)},${clampCoord(p.y)}`).join(';');
    if (body.length <= maxBodyLen) {
      return `${prefix}${body}`;
    }
    maxPts -= 2;
  }

  const first = safePoints[0];
  return `${prefix}${clampCoord(first.x)},${clampCoord(first.y)}`;
}

export function decodeDrawStroke(encoded: string): DrawStroke | null {
  if (typeof encoded !== 'string') return null;
  const parts = encoded.split(':');
  if (parts.length !== 3) return null;
  const [color, rawSize, rawPoints] = parts;
  if (!HEX_COLOR_RE.test(color)) return null;
  const size = clampBrushSize(Number(rawSize));
  if (!rawPoints) return null;

  const points: DrawPoint[] = [];
  for (const pair of rawPoints.split(';')) {
    const [rx, ry] = pair.split(',');
    const x = Number(rx);
    const y = Number(ry);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    points.push({ x: clampCoord(x), y: clampCoord(y) });
  }

  if (points.length === 0) return null;
  return { color, size, points };
}

export function compactStrokeList(
  strokes: DrawStroke[],
  maxStrokes: number = GAME_SESSION_LIMITS.MAX_STROKES,
): string[] {
  const safeMax = Math.max(0, Math.min(GAME_SESSION_LIMITS.MAX_STROKES, maxStrokes));
  return strokes.slice(-safeMax).map(encodeDrawStroke);
}

export function isGameSessionStale(
  session: Pick<GameSessionRecord, 'status' | 'createdAtMs' | 'updatedAtMs'>,
  nowMs: number = Date.now(),
): boolean {
  if (session.status === 'ended' || session.status === 'declined') return true;
  if (session.status === 'invited') {
    return nowMs - session.createdAtMs > GAME_SESSION_LIMITS.STALE_INVITE_MS;
  }
  return nowMs - session.updatedAtMs > GAME_SESSION_LIMITS.STALE_SESSION_MS;
}

export function buildGameSessionId(gameId: GameId, hostUid: string, nowMs: number = Date.now()): string {
  const safeGame = gameId.replace(/[^a-z0-9-]/gi, '');
  const safeHost = hostUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'host';
  const rand = Math.random().toString(36).slice(2, 7);
  return `gs_${safeGame}_${safeHost}_${nowMs.toString(36)}_${rand}`.slice(
    0,
    GAME_SESSION_LIMITS.SESSION_ID_MAX,
  );
}

export function sanitizeGameDisplayName(name: string): string {
  const cleaned = name.trim().slice(0, GAME_SESSION_LIMITS.NAME_MAX);
  return cleaned || 'Friend';
}

export function sanitizeGameInitials(initials: string, fallbackName: string): string {
  const raw = (initials || fallbackName.slice(0, 2)).trim().toUpperCase();
  return raw.slice(0, GAME_SESSION_LIMITS.INITIALS_MAX) || 'FR';
}

export function sanitizeGameHexColor(color: string, fallback = '#6C4CF1'): string {
  return HEX_COLOR_RE.test(color) ? color : fallback;
}

/**
 * Deterministic PRNG (Mulberry32) hash for a string seed so both players
 * derive the exact same board order (e.g. Memory Match) with zero extra schema fields.
 */
function hashSeedString(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

export function shuffleWithSeed<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  let state = hashSeedString(seed);
  const nextRand = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export type DecodedGameEvent =
  | { kind: 'wyr_pick'; roundIndex: number; side: 'A' | 'B' }
  | { kind: 'tt_pick'; cardIndex: number; pickIndex: number; isCorrect: boolean }
  | { kind: 'draw_guess'; roundIndex: number; text: string }
  | { kind: 'imp_vote'; roundIndex: number; suspectId: string; isCorrect: boolean }
  | { kind: 'plain_guess'; text: string };

export function encodeWouldYouRatherPick(roundIndex: number, side: 'A' | 'B'): string {
  return `__WYR__:${Math.max(0, Math.round(roundIndex))}:${side}`;
}

export function encodeTwoTruthsPick(
  cardIndex: number,
  pickIndex: number,
  isCorrect: boolean,
): string {
  return `__TT__:${Math.max(0, Math.round(cardIndex))}:${Math.max(0, Math.round(pickIndex))}:${isCorrect ? 1 : 0}`;
}

export function encodeDrawRoundGuess(roundIndex: number, text: string): string {
  const prefix = `__DRW__:${Math.max(0, Math.round(roundIndex))}:`;
  const maxBody = Math.max(1, GAME_SESSION_LIMITS.MAX_GUESSES_TEXT - prefix.length);
  return `${prefix}${text.trim().slice(0, maxBody)}`;
}

export function encodeImposterVote(
  roundIndex: number,
  suspectId: string,
  isCorrect: boolean,
): string {
  const safeSuspect = suspectId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 's0';
  return `__IMP__:${Math.max(0, Math.round(roundIndex))}:${safeSuspect}:${isCorrect ? 1 : 0}`;
}

export function decodeGameEvent(rawText: string): DecodedGameEvent {
  if (typeof rawText !== 'string') {
    return { kind: 'plain_guess', text: '' };
  }

  const wyrMatch = /^__WYR__:(\d+):(A|B)$/.exec(rawText);
  if (wyrMatch) {
    return {
      kind: 'wyr_pick',
      roundIndex: Number(wyrMatch[1]),
      side: wyrMatch[2] as 'A' | 'B',
    };
  }

  const ttMatch = /^__TT__:(\d+):(\d+):([01])$/.exec(rawText);
  if (ttMatch) {
    return {
      kind: 'tt_pick',
      cardIndex: Number(ttMatch[1]),
      pickIndex: Number(ttMatch[2]),
      isCorrect: ttMatch[3] === '1',
    };
  }

  const drawMatch = /^__DRW__:(\d+):([\s\S]*)$/.exec(rawText);
  if (drawMatch) {
    return {
      kind: 'draw_guess',
      roundIndex: Number(drawMatch[1]),
      text: drawMatch[2].trim(),
    };
  }

  const impMatch = /^__IMP__:(\d+):([a-zA-Z0-9_-]+):([01])$/.exec(rawText);
  if (impMatch) {
    return {
      kind: 'imp_vote',
      roundIndex: Number(impMatch[1]),
      suspectId: impMatch[2],
      isCorrect: impMatch[3] === '1',
    };
  }

  return { kind: 'plain_guess', text: rawText };
}

/**
 * When a host invites multiple friends at once, pick whichever invited session
 * becomes active first so the host always lands in a live match with the first friend who accepts.
 */
export function pickPreferredActiveSession(
  sessions: readonly GameSessionRecord[],
  trackedInviteIds: readonly string[],
): GameSessionRecord | null {
  if (trackedInviteIds.length === 0) return null;
  const idSet = new Set(trackedInviteIds);
  const matchingActive = sessions
    .filter((s) => idSet.has(s.id) && s.status === 'active')
    .sort((a, b) => a.updatedAtMs - b.updatedAtMs);
  return matchingActive[0] ?? null;
}

/**
 * Helper to determine if all outgoing multi-invites were declined or ended.
 */
export function areAllTrackedInvitesClosed(
  sessions: readonly GameSessionRecord[],
  trackedInviteIds: readonly string[],
): boolean {
  if (trackedInviteIds.length === 0) return false;
  const byId = new Map(sessions.map((s) => [s.id, s]));
  let seenAny = false;
  for (const id of trackedInviteIds) {
    const s = byId.get(id);
    if (!s) continue;
    seenAny = true;
    if (s.status === 'invited' || s.status === 'active') {
      return false;
    }
  }
  return seenAny;
}


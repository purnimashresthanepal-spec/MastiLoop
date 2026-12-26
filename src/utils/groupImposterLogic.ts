import type { ImposterWordCategory } from '../data/imposterWordPacks';

export type ImposterRoomStatus =
  | 'lobby'
  | 'clues'
  | 'discussion'
  | 'voting'
  | 'results'
  | 'ended';

export type ImposterRoundWinner = 'crew' | 'imposter' | 'tie';

export interface ImposterRoomRecord {
  id: string;
  roomCode: string;
  hostUid: string;
  hostName: string;
  category: ImposterWordCategory;
  status: ImposterRoomStatus;
  roundNumber: number;
  maxPlayers: number;
  invitedUids: string[];
  joinedUids: string[];
  memberUids: string[];
  turnOrder: string[];
  turnIndex: number;
  imposterHintEnabled: boolean;
  revealWord?: string;
  revealCategory?: string;
  revealImposterUid?: string;
  revealWinner?: ImposterRoundWinner;
  revealEjectedUid?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ImposterPlayerRecord {
  uid: string;
  name: string;
  initials: string;
  color: string;
  photoURL?: string;
  score: number;
  wins: number;
  joinedAtMs: number;
  updatedAtMs: number;
}

export interface ImposterSecretCard {
  id: string;
  roundNumber: number;
  uid: string;
  role: 'crew' | 'imposter';
  word: string;
  hint: string;
}

export interface ImposterClueRecord {
  id: string;
  roundNumber: number;
  uid: string;
  name: string;
  text: string;
  createdAtMs: number;
}

export interface ImposterVoteRecord {
  id: string;
  roundNumber: number;
  voterUid: string;
  targetUid: string;
  createdAtMs: number;
}

export interface ImposterRoomMessage {
  id: string;
  senderUid: string;
  senderName: string;
  senderInitials: string;
  senderColor: string;
  text: string;
  createdAtMs: number;
}

export const IMPOSTER_ROOM_LIMITS = {
  MIN_PLAYERS: 3,
  MAX_PLAYERS: 8,
  MAX_INVITED: 16,
  MAX_CLUE_LENGTH: 60,
  MAX_MESSAGE_LENGTH: 240,
  CODE_LENGTH: 6,
  PHOTO_URL_MAX: 512,
  CREW_WIN_POINTS: 150,
  CORRECT_VOTE_BONUS: 100,
  IMPOSTER_WIN_POINTS: 300,
} as const;

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateImposterRoomCode(): string {
  const bytes = new Uint8Array(IMPOSTER_ROOM_LIMITS.CODE_LENGTH);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < IMPOSTER_ROOM_LIMITS.CODE_LENGTH; i += 1) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeImposterRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, IMPOSTER_ROOM_LIMITS.CODE_LENGTH);
}

export function buildImposterRoomId(roomCode: string): string {
  const code = normalizeImposterRoomCode(roomCode);
  return `imp_${code}`;
}

export function isValidImposterRoomCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}

export function shufflePlayers<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function sanitizeClueText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, IMPOSTER_ROOM_LIMITS.MAX_CLUE_LENGTH);
}

export function sanitizeRoomMessageText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, IMPOSTER_ROOM_LIMITS.MAX_MESSAGE_LENGTH);
}

export interface VoteTallyResult {
  counts: Record<string, number>;
  topTargetUid: string | null;
  ejectedUid: string;
  isTie: boolean;
  winner: ImposterRoundWinner;
  totalVotes: number;
}

export function tallyImposterVotes(
  votes: Pick<ImposterVoteRecord, 'targetUid'>[],
  imposterUid: string,
): VoteTallyResult {
  const counts: Record<string, number> = {};
  for (const vote of votes) {
    const target = vote.targetUid || 'skip';
    counts[target] = (counts[target] || 0) + 1;
  }

  let maxVotes = 0;
  let leaders: string[] = [];
  for (const [target, count] of Object.entries(counts)) {
    if (count > maxVotes) {
      maxVotes = count;
      leaders = [target];
    } else if (count === maxVotes) {
      leaders.push(target);
    }
  }

  const isTie = leaders.length !== 1;
  const topTargetUid = leaders.length === 1 ? leaders[0] : null;
  const ejectedUid = !isTie && topTargetUid && topTargetUid !== 'skip' ? topTargetUid : 'none';

  let winner: ImposterRoundWinner;
  if (ejectedUid === imposterUid) {
    winner = 'crew';
  } else if (isTie || ejectedUid === 'none') {
    winner = 'imposter';
  } else {
    winner = 'imposter';
  }

  return {
    counts,
    topTargetUid,
    ejectedUid,
    isTie,
    winner,
    totalVotes: votes.length,
  };
}

export function computeRoundPointDeltas(params: {
  joinedUids: string[];
  imposterUid: string;
  votes: Pick<ImposterVoteRecord, 'voterUid' | 'targetUid'>[];
  winner: ImposterRoundWinner;
}): Record<string, { scoreDelta: number; winDelta: number }> {
  const result: Record<string, { scoreDelta: number; winDelta: number }> = {};
  const votersWhoCaught = new Set(
    params.votes
      .filter((v) => v.targetUid === params.imposterUid)
      .map((v) => v.voterUid),
  );

  for (const uid of params.joinedUids) {
    if (uid === params.imposterUid) {
      const won = params.winner === 'imposter';
      result[uid] = {
        scoreDelta: won ? IMPOSTER_ROOM_LIMITS.IMPOSTER_WIN_POINTS : 0,
        winDelta: won ? 1 : 0,
      };
    } else {
      const crewWon = params.winner === 'crew';
      const votedRight = votersWhoCaught.has(uid);
      const scoreDelta =
        (crewWon ? IMPOSTER_ROOM_LIMITS.CREW_WIN_POINTS : 0) +
        (votedRight ? IMPOSTER_ROOM_LIMITS.CORRECT_VOTE_BONUS : 0);
      result[uid] = {
        scoreDelta,
        winDelta: crewWon ? 1 : 0,
      };
    }
  }
  return result;
}

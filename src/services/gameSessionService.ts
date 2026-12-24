import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { GameId } from '../types';
import {
  GAME_SESSION_LIMITS,
  buildGameSessionId,
  isValidGameId,
  sanitizeGameDisplayName,
  sanitizeGameHexColor,
  sanitizeGameInitials,
  type GameGuessRecord,
  type GameSessionRecord,
  type GameSessionStatus,
} from '../utils/gameSessionLogic';

function parseTimestampMs(raw: unknown): number {
  const ts = raw as { toMillis?: () => number } | undefined;
  return typeof ts?.toMillis === 'function' ? ts.toMillis() : Date.now();
}

function mapGameSessionDoc(id: string, raw: Record<string, unknown>): GameSessionRecord {
  const participantsRaw = Array.isArray(raw.participants) ? raw.participants : [];
  const hostUid = typeof raw.hostUid === 'string' ? raw.hostUid : '';
  const guestUid = typeof raw.guestUid === 'string' ? raw.guestUid : '';

  return {
    id,
    gameId: isValidGameId(raw.gameId) ? raw.gameId : 'world-quiz',
    hostUid,
    guestUid,
    participants: [
      typeof participantsRaw[0] === 'string' ? participantsRaw[0] : hostUid,
      typeof participantsRaw[1] === 'string' ? participantsRaw[1] : guestUid,
    ],
    status: (raw.status as GameSessionStatus) || 'invited',
    hostName: typeof raw.hostName === 'string' ? raw.hostName : 'Host',
    hostInitials: typeof raw.hostInitials === 'string' ? raw.hostInitials : 'HO',
    hostColor: typeof raw.hostColor === 'string' ? raw.hostColor : '#6C4CF1',
    hostPhotoURL: typeof raw.hostPhotoURL === 'string' ? raw.hostPhotoURL : undefined,
    guestName: typeof raw.guestName === 'string' ? raw.guestName : 'Friend',
    guestInitials: typeof raw.guestInitials === 'string' ? raw.guestInitials : 'FR',
    guestColor: typeof raw.guestColor === 'string' ? raw.guestColor : '#22C7B8',
    guestPhotoURL: typeof raw.guestPhotoURL === 'string' ? raw.guestPhotoURL : undefined,
    roundIndex: typeof raw.roundIndex === 'number' ? raw.roundIndex : 0,
    hostScore: typeof raw.hostScore === 'number' ? raw.hostScore : 0,
    guestScore: typeof raw.guestScore === 'number' ? raw.guestScore : 0,
    hostProgress: typeof raw.hostProgress === 'number' ? raw.hostProgress : 0,
    guestProgress: typeof raw.guestProgress === 'number' ? raw.guestProgress : 0,
    drawPromptIndex: typeof raw.drawPromptIndex === 'number' ? raw.drawPromptIndex : 0,
    drawerUid: typeof raw.drawerUid === 'string' ? raw.drawerUid : hostUid,
    drawStrokes: Array.isArray(raw.drawStrokes)
      ? raw.drawStrokes.filter((s): s is string => typeof s === 'string').slice(-GAME_SESSION_LIMITS.MAX_STROKES)
      : [],
    truthCardIndex: typeof raw.truthCardIndex === 'number' ? raw.truthCardIndex : 0,
    turnUid: typeof raw.turnUid === 'string' ? raw.turnUid : guestUid,
    endedByUid: typeof raw.endedByUid === 'string' ? raw.endedByUid : undefined,
    createdAtMs: parseTimestampMs(raw.createdAt),
    updatedAtMs: parseTimestampMs(raw.updatedAt),
  };
}

export async function createGameSessionInFirestore(params: {
  gameId: GameId;
  hostUid: string;
  hostName: string;
  hostInitials: string;
  hostColor: string;
  hostPhotoURL?: string;
  guestUid: string;
  guestName: string;
  guestInitials: string;
  guestColor: string;
  guestPhotoURL?: string;
}): Promise<GameSessionRecord> {
  const sessionId = buildGameSessionId(params.gameId, params.hostUid);
  const hostName = sanitizeGameDisplayName(params.hostName);
  const guestName = sanitizeGameDisplayName(params.guestName);
  const hostInitials = sanitizeGameInitials(params.hostInitials, hostName);
  const guestInitials = sanitizeGameInitials(params.guestInitials, guestName);
  const hostColor = sanitizeGameHexColor(params.hostColor, '#6C4CF1');
  const guestColor = sanitizeGameHexColor(params.guestColor, '#22C7B8');

  const payload: Record<string, unknown> = {
    id: sessionId,
    gameId: params.gameId,
    hostUid: params.hostUid,
    guestUid: params.guestUid,
    participants: [params.hostUid, params.guestUid],
    status: 'invited',
    hostName,
    hostInitials,
    hostColor,
    guestName,
    guestInitials,
    guestColor,
    roundIndex: 0,
    hostScore: 0,
    guestScore: 0,
    hostProgress: 0,
    guestProgress: 0,
    drawPromptIndex: 0,
    drawerUid: params.hostUid,
    drawStrokes: [],
    truthCardIndex: 0,
    turnUid: params.guestUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.hostPhotoURL) {
    payload.hostPhotoURL = params.hostPhotoURL.slice(0, GAME_SESSION_LIMITS.PHOTO_URL_MAX);
  }
  if (params.guestPhotoURL) {
    payload.guestPhotoURL = params.guestPhotoURL.slice(0, GAME_SESSION_LIMITS.PHOTO_URL_MAX);
  }

  try {
    await setDoc(doc(db, 'gameSessions', sessionId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `gameSessions/${sessionId}`);
  }

  const now = Date.now();
  return {
    id: sessionId,
    gameId: params.gameId,
    hostUid: params.hostUid,
    guestUid: params.guestUid,
    participants: [params.hostUid, params.guestUid],
    status: 'invited',
    hostName,
    hostInitials,
    hostColor,
    hostPhotoURL: params.hostPhotoURL,
    guestName,
    guestInitials,
    guestColor,
    guestPhotoURL: params.guestPhotoURL,
    roundIndex: 0,
    hostScore: 0,
    guestScore: 0,
    hostProgress: 0,
    guestProgress: 0,
    drawPromptIndex: 0,
    drawerUid: params.hostUid,
    drawStrokes: [],
    truthCardIndex: 0,
    turnUid: params.guestUid,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export function subscribeToUserGameSessions(
  uid: string,
  onUpdate: (sessions: GameSessionRecord[]) => void,
): () => void {
  const q = query(
    collection(db, 'gameSessions'),
    where('participants', 'array-contains', uid),
    limit(100),
  );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => mapGameSessionDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onUpdate(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'gameSessions');
      } catch {
        // Safely logged in handleFirestoreError
      }
    },
  );
}

export function subscribeToGameSession(
  sessionId: string,
  onUpdate: (session: GameSessionRecord | null) => void,
): () => void {
  return onSnapshot(
    doc(db, 'gameSessions', sessionId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(mapGameSessionDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `gameSessions/${sessionId}`);
      } catch {
        // Safely logged
      }
    },
  );
}

export async function acceptGameSessionInFirestore(sessionId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'gameSessions', sessionId), {
      status: 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `gameSessions/${sessionId}`);
  }
}

export async function declineGameSessionInFirestore(
  sessionId: string,
  uid: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'gameSessions', sessionId), {
      status: 'declined',
      endedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `gameSessions/${sessionId}`);
  }
}

export async function endGameSessionInFirestore(sessionId: string, uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'gameSessions', sessionId), {
      status: 'ended',
      endedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `gameSessions/${sessionId}`);
  }
}

export async function cancelUnusedInvitesInFirestore(
  sessionIds: string[],
  uid: string,
): Promise<void> {
  await Promise.allSettled(
    sessionIds.map((id) =>
      updateDoc(doc(db, 'gameSessions', id), {
        status: 'ended',
        endedByUid: uid,
        updatedAt: serverTimestamp(),
      }),
    ),
  );
}

export async function updateQuizProgressInFirestore(params: {
  sessionId: string;
  isHost: boolean;
  score: number;
  progress: number;
  roundIndex: number;
}): Promise<void> {
  const patch: Record<string, unknown> = params.isHost
    ? {
        hostScore: Math.max(0, Math.min(100000, Math.round(params.score))),
        hostProgress: Math.max(0, Math.min(100, Math.round(params.progress))),
        roundIndex: Math.max(0, Math.min(100, Math.round(params.roundIndex))),
        updatedAt: serverTimestamp(),
      }
    : {
        guestScore: Math.max(0, Math.min(100000, Math.round(params.score))),
        guestProgress: Math.max(0, Math.min(100, Math.round(params.progress))),
        roundIndex: Math.max(0, Math.min(100, Math.round(params.roundIndex))),
        updatedAt: serverTimestamp(),
      };

  try {
    await updateDoc(doc(db, 'gameSessions', params.sessionId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `gameSessions/${params.sessionId}`);
  }
}

export async function updateDrawStateInFirestore(params: {
  sessionId: string;
  drawStrokes?: string[];
  drawPromptIndex?: number;
  drawerUid?: string;
  hostScore?: number;
  guestScore?: number;
  roundIndex?: number;
}): Promise<void> {
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (params.drawStrokes !== undefined) {
    patch.drawStrokes = params.drawStrokes.slice(-GAME_SESSION_LIMITS.MAX_STROKES);
  }
  if (params.drawPromptIndex !== undefined) {
    patch.drawPromptIndex = Math.max(0, Math.min(100, Math.round(params.drawPromptIndex)));
  }
  if (params.drawerUid !== undefined) {
    patch.drawerUid = params.drawerUid;
  }
  if (params.hostScore !== undefined) {
    patch.hostScore = Math.max(0, Math.min(100000, Math.round(params.hostScore)));
  }
  if (params.guestScore !== undefined) {
    patch.guestScore = Math.max(0, Math.min(100000, Math.round(params.guestScore)));
  }
  if (params.roundIndex !== undefined) {
    patch.roundIndex = Math.max(0, Math.min(100, Math.round(params.roundIndex)));
  }

  try {
    await updateDoc(doc(db, 'gameSessions', params.sessionId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `gameSessions/${params.sessionId}`);
  }
}

export async function updateTwoTruthsStateInFirestore(params: {
  sessionId: string;
  truthCardIndex?: number;
  turnUid?: string;
  hostScore?: number;
  guestScore?: number;
  roundIndex?: number;
}): Promise<void> {
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (params.truthCardIndex !== undefined) {
    patch.truthCardIndex = Math.max(0, Math.min(100, Math.round(params.truthCardIndex)));
  }
  if (params.turnUid !== undefined) {
    patch.turnUid = params.turnUid;
  }
  if (params.hostScore !== undefined) {
    patch.hostScore = Math.max(0, Math.min(100000, Math.round(params.hostScore)));
  }
  if (params.guestScore !== undefined) {
    patch.guestScore = Math.max(0, Math.min(100000, Math.round(params.guestScore)));
  }
  if (params.roundIndex !== undefined) {
    patch.roundIndex = Math.max(0, Math.min(100, Math.round(params.roundIndex)));
  }

  try {
    await updateDoc(doc(db, 'gameSessions', params.sessionId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `gameSessions/${params.sessionId}`);
  }
}

export async function sendGameGuessInFirestore(params: {
  sessionId: string;
  senderUid: string;
  senderName: string;
  text: string;
  matched: boolean;
}): Promise<void> {
  const guessId = `gg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const cleanedText = params.text.trim().slice(0, GAME_SESSION_LIMITS.MAX_GUESSES_TEXT);
  if (!cleanedText) return;

  try {
    await setDoc(doc(db, 'gameSessions', params.sessionId, 'guesses', guessId), {
      id: guessId,
      sessionId: params.sessionId,
      senderUid: params.senderUid,
      senderName: sanitizeGameDisplayName(params.senderName),
      text: cleanedText,
      matched: Boolean(params.matched),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `gameSessions/${params.sessionId}/guesses/${guessId}`,
    );
  }
}

export function subscribeToGameGuesses(
  sessionId: string,
  onUpdate: (guesses: GameGuessRecord[]) => void,
): () => void {
  const q = query(
    collection(db, 'gameSessions', sessionId, 'guesses'),
    orderBy('createdAt', 'asc'),
    limit(60),
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: GameGuessRecord[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          sessionId: typeof raw.sessionId === 'string' ? raw.sessionId : sessionId,
          senderUid: typeof raw.senderUid === 'string' ? raw.senderUid : '',
          senderName: typeof raw.senderName === 'string' ? raw.senderName : 'Friend',
          text: typeof raw.text === 'string' ? raw.text : '',
          matched: Boolean(raw.matched),
          createdAtMs: parseTimestampMs(raw.createdAt),
        };
      });
      onUpdate(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, `gameSessions/${sessionId}/guesses`);
      } catch {
        // Safely logged
      }
    },
  );
}

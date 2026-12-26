import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  getWordsForCategory,
  type ImposterWordCategory,
} from '../data/imposterWordPacks';
import {
  buildImposterRoomId,
  computeRoundPointDeltas,
  generateImposterRoomCode,
  IMPOSTER_ROOM_LIMITS,
  isValidImposterRoomCode,
  normalizeImposterRoomCode,
  sanitizeClueText,
  sanitizeRoomMessageText,
  shufflePlayers,
  tallyImposterVotes,
  type ImposterClueRecord,
  type ImposterPlayerRecord,
  type ImposterRoomMessage,
  type ImposterRoomRecord,
  type ImposterRoomStatus,
  type ImposterRoundWinner,
  type ImposterSecretCard,
  type ImposterVoteRecord,
} from '../utils/groupImposterLogic';
import {
  sanitizeGameDisplayName,
  sanitizeGameHexColor,
  sanitizeGameInitials,
} from '../utils/gameSessionLogic';

function parseTsMs(raw: unknown): number {
  const ts = raw as { toMillis?: () => number } | undefined;
  return typeof ts?.toMillis === 'function' ? ts.toMillis() : Date.now();
}

function mapRoomDoc(id: string, raw: Record<string, unknown>): ImposterRoomRecord {
  const strList = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((item): item is string => typeof item === 'string') : [];
  return {
    id,
    roomCode: typeof raw.roomCode === 'string' ? raw.roomCode : '',
    hostUid: typeof raw.hostUid === 'string' ? raw.hostUid : '',
    hostName: typeof raw.hostName === 'string' ? raw.hostName : 'Host',
    category: (raw.category as ImposterWordCategory) || 'All',
    status: (raw.status as ImposterRoomStatus) || 'lobby',
    roundNumber: typeof raw.roundNumber === 'number' ? raw.roundNumber : 0,
    maxPlayers: typeof raw.maxPlayers === 'number' ? raw.maxPlayers : IMPOSTER_ROOM_LIMITS.MAX_PLAYERS,
    invitedUids: strList(raw.invitedUids),
    joinedUids: strList(raw.joinedUids),
    memberUids: strList(raw.memberUids),
    turnOrder: strList(raw.turnOrder),
    turnIndex: typeof raw.turnIndex === 'number' ? raw.turnIndex : 0,
    imposterHintEnabled: Boolean(raw.imposterHintEnabled),
    revealWord: typeof raw.revealWord === 'string' ? raw.revealWord : undefined,
    revealCategory: typeof raw.revealCategory === 'string' ? raw.revealCategory : undefined,
    revealImposterUid:
      typeof raw.revealImposterUid === 'string' ? raw.revealImposterUid : undefined,
    revealWinner:
      raw.revealWinner === 'crew' || raw.revealWinner === 'imposter' || raw.revealWinner === 'tie'
        ? (raw.revealWinner as ImposterRoundWinner)
        : undefined,
    revealEjectedUid: typeof raw.revealEjectedUid === 'string' ? raw.revealEjectedUid : undefined,
    createdAtMs: parseTsMs(raw.createdAt),
    updatedAtMs: parseTsMs(raw.updatedAt),
  };
}

function mapPlayerDoc(uid: string, raw: Record<string, unknown>): ImposterPlayerRecord {
  return {
    uid,
    name: typeof raw.name === 'string' ? raw.name : 'Player',
    initials: typeof raw.initials === 'string' ? raw.initials : 'PL',
    color: typeof raw.color === 'string' ? raw.color : '#6C4CF1',
    photoURL: typeof raw.photoURL === 'string' ? raw.photoURL : undefined,
    score: typeof raw.score === 'number' ? raw.score : 0,
    wins: typeof raw.wins === 'number' ? raw.wins : 0,
    joinedAtMs: parseTsMs(raw.joinedAt),
    updatedAtMs: parseTsMs(raw.updatedAt),
  };
}

export interface RoomHostProfileInput {
  uid: string;
  name: string;
  initials: string;
  color: string;
  photoURL?: string;
}

export async function createImposterRoom(params: {
  host: RoomHostProfileInput;
  invitedUids?: string[];
  category?: ImposterWordCategory;
  imposterHintEnabled?: boolean;
}): Promise<ImposterRoomRecord> {
  const hostName = sanitizeGameDisplayName(params.host.name);
  const hostInitials = sanitizeGameInitials(params.host.initials, hostName);
  const hostColor = sanitizeGameHexColor(params.host.color, '#6C4CF1');
  const invitedSet = new Set(
    (params.invitedUids || []).filter((uid) => uid && uid !== params.host.uid).slice(0, IMPOSTER_ROOM_LIMITS.MAX_INVITED),
  );
  const invitedUids = Array.from(invitedSet);
  const memberUids = Array.from(new Set([params.host.uid, ...invitedUids]));
  const category: ImposterWordCategory = params.category || 'All';
  const imposterHintEnabled = params.imposterHintEnabled ?? true;

  let roomCode = generateImposterRoomCode();
  let roomId = buildImposterRoomId(roomCode);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const snap = await getDoc(doc(db, 'imposterRooms', roomId));
      if (!snap.exists()) break;
      roomCode = generateImposterRoomCode();
      roomId = buildImposterRoomId(roomCode);
    } catch {
      break;
    }
  }

  const roomPayload = {
    id: roomId,
    roomCode,
    hostUid: params.host.uid,
    hostName,
    category,
    status: 'lobby' as ImposterRoomStatus,
    roundNumber: 0,
    maxPlayers: IMPOSTER_ROOM_LIMITS.MAX_PLAYERS,
    invitedUids,
    joinedUids: [params.host.uid],
    memberUids,
    turnOrder: [],
    turnIndex: 0,
    imposterHintEnabled,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const playerPayload: Record<string, unknown> = {
    uid: params.host.uid,
    name: hostName,
    initials: hostInitials,
    color: hostColor,
    score: 0,
    wins: 0,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.host.photoURL) {
    playerPayload.photoURL = params.host.photoURL.slice(0, IMPOSTER_ROOM_LIMITS.PHOTO_URL_MAX);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'imposterRooms', roomId), roomPayload);
    batch.set(doc(db, 'imposterRooms', roomId, 'players', params.host.uid), playerPayload);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `imposterRooms/${roomId}`);
  }

  const now = Date.now();
  return {
    id: roomId,
    roomCode,
    hostUid: params.host.uid,
    hostName,
    category,
    status: 'lobby',
    roundNumber: 0,
    maxPlayers: IMPOSTER_ROOM_LIMITS.MAX_PLAYERS,
    invitedUids,
    joinedUids: [params.host.uid],
    memberUids,
    turnOrder: [],
    turnIndex: 0,
    imposterHintEnabled,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export async function joinImposterRoomByCode(params: {
  roomCode: string;
  player: RoomHostProfileInput;
}): Promise<ImposterRoomRecord> {
  const code = normalizeImposterRoomCode(params.roomCode);
  if (!isValidImposterRoomCode(code)) {
    throw new Error('Please enter a valid 6-character room code.');
  }
  const roomId = buildImposterRoomId(code);
  const roomRef = doc(db, 'imposterRooms', roomId);
  const snap = await getDoc(roomRef);
  if (!snap.exists()) {
    throw new Error('Room not found. Check the 6-character code and try again.');
  }
  const room = mapRoomDoc(snap.id, snap.data() as Record<string, unknown>);
  if (room.status === 'ended') {
    throw new Error('This Imposter room has already ended.');
  }

  const alreadyJoined = room.joinedUids.includes(params.player.uid);
  if (!alreadyJoined) {
    if (room.status !== 'lobby') {
      throw new Error('This round already started. Ask the host to wait in the lobby.');
    }
    if (room.joinedUids.length >= room.maxPlayers) {
      throw new Error('This room is full (max 8 players).');
    }
    try {
      await updateDoc(roomRef, {
        joinedUids: arrayUnion(params.player.uid),
        memberUids: arrayUnion(params.player.uid),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `imposterRooms/${roomId}`);
    }
  }

  const name = sanitizeGameDisplayName(params.player.name);
  const initials = sanitizeGameInitials(params.player.initials, name);
  const color = sanitizeGameHexColor(params.player.color, '#22C7B8');
  const playerRef = doc(db, 'imposterRooms', roomId, 'players', params.player.uid);
  const existingPlayer = await getDoc(playerRef).catch(() => null);
  const playerPayload: Record<string, unknown> = {
    uid: params.player.uid,
    name,
    initials,
    color,
    updatedAt: serverTimestamp(),
  };
  if (params.player.photoURL) {
    playerPayload.photoURL = params.player.photoURL.slice(0, IMPOSTER_ROOM_LIMITS.PHOTO_URL_MAX);
  }

  try {
    if (existingPlayer?.exists()) {
      await updateDoc(playerRef, playerPayload);
    } else {
      await setDoc(playerRef, {
        ...playerPayload,
        score: 0,
        wins: 0,
        joinedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `imposterRooms/${roomId}/players/${params.player.uid}`);
  }

  return alreadyJoined
    ? room
    : {
        ...room,
        joinedUids: [...room.joinedUids, params.player.uid],
        memberUids: room.memberUids.includes(params.player.uid)
          ? room.memberUids
          : [...room.memberUids, params.player.uid],
      };
}

export async function leaveImposterRoom(params: {
  room: ImposterRoomRecord;
  uid: string;
}): Promise<void> {
  const roomRef = doc(db, 'imposterRooms', params.room.id);
  if (params.uid === params.room.hostUid) {
    try {
      await updateDoc(roomRef, {
        status: 'ended',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `imposterRooms/${params.room.id}`);
    }
    return;
  }

  try {
    if (params.room.status === 'lobby') {
      await updateDoc(roomRef, {
        joinedUids: arrayRemove(params.uid),
        updatedAt: serverTimestamp(),
      });
      await deleteDoc(doc(db, 'imposterRooms', params.room.id, 'players', params.uid)).catch(
        () => {},
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `imposterRooms/${params.room.id}`);
  }
}

export async function inviteFriendsToImposterRoom(params: {
  room: ImposterRoomRecord;
  friendUids: string[];
}): Promise<void> {
  const mergedInvited = Array.from(
    new Set([
      ...params.room.invitedUids,
      ...params.friendUids.filter((u) => u && u !== params.room.hostUid),
    ]),
  ).slice(0, IMPOSTER_ROOM_LIMITS.MAX_INVITED);
  const mergedMembers = Array.from(
    new Set([params.room.hostUid, ...params.room.joinedUids, ...mergedInvited]),
  ).slice(0, 24);
  try {
    await updateDoc(doc(db, 'imposterRooms', params.room.id), {
      invitedUids: mergedInvited,
      memberUids: mergedMembers,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `imposterRooms/${params.room.id}`);
  }
}

export async function updateImposterRoomSettings(params: {
  roomId: string;
  category?: ImposterWordCategory;
  imposterHintEnabled?: boolean;
}): Promise<void> {
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (params.category) patch.category = params.category;
  if (typeof params.imposterHintEnabled === 'boolean') {
    patch.imposterHintEnabled = params.imposterHintEnabled;
  }
  try {
    await updateDoc(doc(db, 'imposterRooms', params.roomId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `imposterRooms/${params.roomId}`);
  }
}

export async function startImposterRound(room: ImposterRoomRecord): Promise<void> {
  if (room.joinedUids.length < IMPOSTER_ROOM_LIMITS.MIN_PLAYERS) {
    throw new Error(
      `Need at least ${IMPOSTER_ROOM_LIMITS.MIN_PLAYERS} players to start a Group Imposter round.`,
    );
  }
  const nextRound = room.roundNumber + 1;
  const pool = getWordsForCategory(room.category);
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  const shuffledUids = shufflePlayers(room.joinedUids);
  const imposterUid = shuffledUids[Math.floor(Math.random() * shuffledUids.length)];

  try {
    const batch = writeBatch(db);
    // Deal private role cards to every joined player
    for (const uid of room.joinedUids) {
      const secretId = `${nextRound}_${uid}`;
      const isImposter = uid === imposterUid;
      batch.set(doc(db, 'imposterRooms', room.id, 'secrets', secretId), {
        id: secretId,
        roundNumber: nextRound,
        uid,
        role: isImposter ? 'imposter' : 'crew',
        word: isImposter ? '' : chosen.word,
        hint: isImposter
          ? room.imposterHintEnabled
            ? chosen.hint
            : 'No hint this round'
          : chosen.category,
        createdAt: serverTimestamp(),
      });
    }

    // Store host-only round metadata so page refresh still lets host reveal results
    const metaId = `${nextRound}`;
    batch.set(doc(db, 'imposterRooms', room.id, 'roundMeta', metaId), {
      id: metaId,
      roundNumber: nextRound,
      word: chosen.word,
      category: chosen.category,
      imposterUid,
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'imposterRooms', room.id), {
      status: 'clues',
      roundNumber: nextRound,
      turnOrder: shuffledUids,
      turnIndex: 0,
      revealWord: deleteField(),
      revealCategory: deleteField(),
      revealImposterUid: deleteField(),
      revealWinner: deleteField(),
      revealEjectedUid: deleteField(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `imposterRooms/${room.id}`);
  }
}

export async function advanceImposterPhase(params: {
  roomId: string;
  nextStatus: 'discussion' | 'voting' | 'lobby' | 'ended';
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'imposterRooms', params.roomId), {
      status: params.nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `imposterRooms/${params.roomId}`);
  }
}

export async function submitImposterClue(params: {
  roomId: string;
  roundNumber: number;
  uid: string;
  name: string;
  text: string;
}): Promise<void> {
  const cleaned = sanitizeClueText(params.text);
  if (!cleaned) {
    throw new Error('Write a short clue first.');
  }
  const clueId = `${params.roundNumber}_${params.uid}`;
  try {
    await setDoc(doc(db, 'imposterRooms', params.roomId, 'clues', clueId), {
      id: clueId,
      roundNumber: params.roundNumber,
      uid: params.uid,
      name: sanitizeGameDisplayName(params.name),
      text: cleaned,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `imposterRooms/${params.roomId}/clues/${clueId}`);
  }
}

export async function submitImposterVote(params: {
  roomId: string;
  roundNumber: number;
  voterUid: string;
  targetUid: string;
}): Promise<void> {
  const voteId = `${params.roundNumber}_${params.voterUid}`;
  try {
    await setDoc(doc(db, 'imposterRooms', params.roomId, 'votes', voteId), {
      id: voteId,
      roundNumber: params.roundNumber,
      voterUid: params.voterUid,
      targetUid: params.targetUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `imposterRooms/${params.roomId}/votes/${voteId}`);
  }
}

export async function revealImposterResults(room: ImposterRoomRecord): Promise<void> {
  const metaSnap = await getDoc(
    doc(db, 'imposterRooms', room.id, 'roundMeta', `${room.roundNumber}`),
  );
  if (!metaSnap.exists()) {
    throw new Error('Could not find round metadata to reveal results.');
  }
  const meta = metaSnap.data() as {
    word: string;
    category: string;
    imposterUid: string;
  };

  const votesSnap = await getDocs(
    query(
      collection(db, 'imposterRooms', room.id, 'votes'),
      where('roundNumber', '==', room.roundNumber),
    ),
  );
  const votes = votesSnap.docs.map((d) => {
    const raw = d.data() as Record<string, unknown>;
    return {
      voterUid: typeof raw.voterUid === 'string' ? raw.voterUid : '',
      targetUid: typeof raw.targetUid === 'string' ? raw.targetUid : 'skip',
    };
  });

  const tally = tallyImposterVotes(votes, meta.imposterUid);
  const deltas = computeRoundPointDeltas({
    joinedUids: room.joinedUids,
    imposterUid: meta.imposterUid,
    votes,
    winner: tally.winner,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'imposterRooms', room.id), {
      status: 'results',
      revealWord: meta.word.slice(0, 48),
      revealCategory: meta.category.slice(0, 32),
      revealImposterUid: meta.imposterUid,
      revealWinner: tally.winner,
      revealEjectedUid: tally.ejectedUid,
      updatedAt: serverTimestamp(),
    });
    for (const [uid, d] of Object.entries(deltas)) {
      if (d.scoreDelta > 0 || d.winDelta > 0) {
        batch.update(doc(db, 'imposterRooms', room.id, 'players', uid), {
          score: increment(d.scoreDelta),
          wins: increment(d.winDelta),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `imposterRooms/${room.id}`);
  }
}

export async function sendImposterRoomMessage(params: {
  roomId: string;
  senderUid: string;
  senderName: string;
  senderInitials: string;
  senderColor: string;
  text: string;
}): Promise<void> {
  const cleaned = sanitizeRoomMessageText(params.text);
  if (!cleaned) return;
  const msgId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const senderName = sanitizeGameDisplayName(params.senderName);
  try {
    await setDoc(doc(db, 'imposterRooms', params.roomId, 'messages', msgId), {
      id: msgId,
      senderUid: params.senderUid,
      senderName,
      senderInitials: sanitizeGameInitials(params.senderInitials, senderName),
      senderColor: sanitizeGameHexColor(params.senderColor, '#6C4CF1'),
      text: cleaned,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `imposterRooms/${params.roomId}/messages/${msgId}`,
    );
  }
}

export function subscribeToMyImposterRooms(
  uid: string,
  onRooms: (rooms: ImposterRoomRecord[]) => void,
): () => void {
  const q = query(
    collection(db, 'imposterRooms'),
    where('memberUids', 'array-contains', uid),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      const rooms = snap.docs
        .map((d) => mapRoomDoc(d.id, d.data() as Record<string, unknown>))
        .filter((r) => r.status !== 'ended')
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onRooms(rooms);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'imposterRooms');
    },
  );
}

export function subscribeToImposterRoom(
  roomId: string,
  onRoom: (room: ImposterRoomRecord | null) => void,
): () => void {
  return onSnapshot(
    doc(db, 'imposterRooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        onRoom(null);
        return;
      }
      onRoom(mapRoomDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `imposterRooms/${roomId}`);
    },
  );
}

export function subscribeToImposterPlayers(
  roomId: string,
  onPlayers: (players: ImposterPlayerRecord[]) => void,
): () => void {
  return onSnapshot(
    collection(db, 'imposterRooms', roomId, 'players'),
    (snap) => {
      const list = snap.docs
        .map((d) => mapPlayerDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.score - a.score || a.joinedAtMs - b.joinedAtMs);
      onPlayers(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `imposterRooms/${roomId}/players`);
    },
  );
}

export function subscribeToImposterSecret(
  roomId: string,
  roundNumber: number,
  uid: string,
  onSecret: (secret: ImposterSecretCard | null) => void,
): () => void {
  if (roundNumber <= 0) {
    onSecret(null);
    return () => {};
  }
  const secretId = `${roundNumber}_${uid}`;
  return onSnapshot(
    doc(db, 'imposterRooms', roomId, 'secrets', secretId),
    (snap) => {
      if (!snap.exists()) {
        onSecret(null);
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      onSecret({
        id: snap.id,
        roundNumber: typeof raw.roundNumber === 'number' ? raw.roundNumber : roundNumber,
        uid: typeof raw.uid === 'string' ? raw.uid : uid,
        role: raw.role === 'imposter' ? 'imposter' : 'crew',
        word: typeof raw.word === 'string' ? raw.word : '',
        hint: typeof raw.hint === 'string' ? raw.hint : '',
      });
    },
    () => {
      // Secret card may not be written yet during batch race — ignore transient error
      onSecret(null);
    },
  );
}

export function subscribeToImposterClues(
  roomId: string,
  roundNumber: number,
  onClues: (clues: ImposterClueRecord[]) => void,
): () => void {
  if (roundNumber <= 0) {
    onClues([]);
    return () => {};
  }
  const q = query(
    collection(db, 'imposterRooms', roomId, 'clues'),
    where('roundNumber', '==', roundNumber),
  );
  return onSnapshot(
    q,
    (snap) => {
      const clues = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            roundNumber: typeof raw.roundNumber === 'number' ? raw.roundNumber : roundNumber,
            uid: typeof raw.uid === 'string' ? raw.uid : '',
            name: typeof raw.name === 'string' ? raw.name : 'Player',
            text: typeof raw.text === 'string' ? raw.text : '',
            createdAtMs: parseTsMs(raw.createdAt),
          };
        })
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onClues(clues);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `imposterRooms/${roomId}/clues`);
    },
  );
}

export function subscribeToImposterVotes(
  roomId: string,
  roundNumber: number,
  onVotes: (votes: ImposterVoteRecord[]) => void,
): () => void {
  if (roundNumber <= 0) {
    onVotes([]);
    return () => {};
  }
  const q = query(
    collection(db, 'imposterRooms', roomId, 'votes'),
    where('roundNumber', '==', roundNumber),
  );
  return onSnapshot(
    q,
    (snap) => {
      const votes = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          roundNumber: typeof raw.roundNumber === 'number' ? raw.roundNumber : roundNumber,
          voterUid: typeof raw.voterUid === 'string' ? raw.voterUid : '',
          targetUid: typeof raw.targetUid === 'string' ? raw.targetUid : 'skip',
          createdAtMs: parseTsMs(raw.createdAt),
        };
      });
      onVotes(votes);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `imposterRooms/${roomId}/votes`);
    },
  );
}

export function subscribeToImposterMessages(
  roomId: string,
  onMessages: (messages: ImposterRoomMessage[]) => void,
): () => void {
  const q = query(
    collection(db, 'imposterRooms', roomId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          senderUid: typeof raw.senderUid === 'string' ? raw.senderUid : '',
          senderName: typeof raw.senderName === 'string' ? raw.senderName : 'Player',
          senderInitials: typeof raw.senderInitials === 'string' ? raw.senderInitials : 'PL',
          senderColor: typeof raw.senderColor === 'string' ? raw.senderColor : '#6C4CF1',
          text: typeof raw.text === 'string' ? raw.text : '',
          createdAtMs: parseTsMs(raw.createdAt),
        };
      });
      onMessages(msgs);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, `imposterRooms/${roomId}/messages`);
    },
  );
}

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { TwoTruthsItem, UserProfile } from '../types';
import {
  clampAvatarColor,
  clampField,
  COMMUNITY_LIMITS,
  getCommunityMembershipDocId,
  getDailyPollVoteDocId,
  isValidCommunityId,
  isValidPollOptionId,
  isValidRoomId,
  sanitizeCreateRoomInput,
  sanitizeTwoTruthsStatements,
  type CreateRoomInput,
  type FirestoreCommunityMembershipRecord,
  type FirestoreDailyNoteRecord,
  type FirestoreDailyPollVoteRecord,
  type FirestoreRoomMessageRecord,
  type FirestoreRoomRecord,
  type FirestoreSafetyReportRecord,
  type FirestoreTwoTruthsRecord,
} from '../utils/communityLogic';

function toMillis(ts: unknown): number {
  if (ts && typeof (ts as { toMillis?: unknown }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function subscribeToDailyPollVotes(
  onUpdate: (votes: FirestoreDailyPollVoteRecord[]) => void,
): () => void {
  const q = query(
    collection(db, 'dailyPollVotes'),
    where('topicId', '==', COMMUNITY_LIMITS.TOPIC_ID),
    limit(200),
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            topicId: String(data.topicId || COMMUNITY_LIMITS.TOPIC_ID),
            voterUid: String(data.voterUid || ''),
            optionId: String(data.optionId || ''),
            createdAtMs: toMillis(data.createdAt),
          };
        }),
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'dailyPollVotes');
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );
}

export async function castDailyPollVoteInFirestore(
  voterUid: string,
  optionId: string,
): Promise<void> {
  if (!isValidPollOptionId(optionId)) {
    throw new Error('Please choose a valid poll option.');
  }
  const voteId = getDailyPollVoteDocId(voterUid, COMMUNITY_LIMITS.TOPIC_ID);
  const path = `dailyPollVotes/${voteId}`;
  const ref = doc(db, 'dailyPollVotes', voteId);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        optionId,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: voteId,
        topicId: COMMUNITY_LIMITS.TOPIC_ID,
        voterUid,
        optionId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToDailyNotes(
  onUpdate: (notes: FirestoreDailyNoteRecord[]) => void,
): () => void {
  const q = query(
    collection(db, 'dailyNotes'),
    where('topicId', '==', COMMUNITY_LIMITS.TOPIC_ID),
    limit(100),
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            topicId: String(data.topicId || COMMUNITY_LIMITS.TOPIC_ID),
            authorUid: String(data.authorUid || ''),
            authorName: String(data.authorName || 'Member'),
            authorInitials: String(data.authorInitials || 'ML'),
            avatarColor: String(data.avatarColor || '#6C4CF1'),
            regionLabel: String(data.regionLabel || 'Worldwide'),
            text: String(data.text || ''),
            createdAtMs: toMillis(data.createdAt),
          };
        }),
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'dailyNotes');
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );
}

export async function postDailyNoteToFirestore(
  authorUid: string,
  profile: UserProfile,
  rawText: string,
): Promise<void> {
  const text = clampField(rawText, COMMUNITY_LIMITS.DAILY_NOTE_MAX);
  if (!text) return;

  const noteId = `dn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `dailyNotes/${noteId}`;

  try {
    await setDoc(doc(db, 'dailyNotes', noteId), {
      id: noteId,
      topicId: COMMUNITY_LIMITS.TOPIC_ID,
      authorUid,
      authorName: clampField(profile.displayName, COMMUNITY_LIMITS.NAME_MAX, 'Member'),
      authorInitials: clampField(profile.avatarInitials, COMMUNITY_LIMITS.INITIALS_MAX, 'ML'),
      avatarColor: clampAvatarColor(profile.avatarColor),
      regionLabel: clampField(profile.country, COMMUNITY_LIMITS.REGION_MAX, 'Worldwide'),
      text,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToCommunityMemberships(
  uid: string,
  onUpdate: (allMemberships: FirestoreCommunityMembershipRecord[], selfJoinedIds: string[]) => void,
): () => void {
  let allDocs: FirestoreCommunityMembershipRecord[] = [];
  let selfDocs: string[] = [];

  const emit = () => {
    onUpdate(allDocs, selfDocs);
  };

  const allQuery = query(
    collection(db, 'communityMemberships'),
    where('active', '==', true),
    limit(250),
  );
  const selfQuery = query(
    collection(db, 'communityMemberships'),
    where('uid', '==', uid),
    limit(20),
  );

  const unsubAll = onSnapshot(
    allQuery,
    (snap) => {
      allDocs = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          communityId: String(data.communityId || ''),
          uid: String(data.uid || ''),
          active: Boolean(data.active),
          createdAtMs: toMillis(data.createdAt),
        };
      });
      emit();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'communityMemberships');
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );

  const unsubSelf = onSnapshot(
    selfQuery,
    (snap) => {
      selfDocs = snap.docs
        .map((d) => String((d.data() as Record<string, unknown>).communityId || ''))
        .filter((id) => isValidCommunityId(id));
      emit();
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'communityMemberships');
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );

  return () => {
    unsubAll();
    unsubSelf();
  };
}

export async function setCommunityMembershipInFirestore(
  uid: string,
  communityId: string,
  join: boolean,
): Promise<void> {
  if (!isValidCommunityId(communityId)) {
    throw new Error('Selected community is unavailable.');
  }
  const docId = getCommunityMembershipDocId(communityId, uid);
  const path = `communityMemberships/${docId}`;
  const ref = doc(db, 'communityMemberships', docId);

  try {
    if (join) {
      await setDoc(ref, {
        id: docId,
        communityId,
        uid,
        active: true,
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, join ? OperationType.CREATE : OperationType.DELETE, path);
  }
}

export function subscribeToRooms(
  onUpdate: (rooms: FirestoreRoomRecord[]) => void,
): () => void {
  const q = query(collection(db, 'rooms'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const rawCategory = String(data.category || 'Hangout');
          const category = (COMMUNITY_LIMITS.ROOM_CATEGORIES as readonly string[]).includes(
            rawCategory,
          )
            ? (rawCategory as FirestoreRoomRecord['category'])
            : 'Hangout';
          return {
            id: d.id,
            title: String(data.title || 'Hangout room'),
            topic: String(data.topic || ''),
            description: String(data.description || data.topic || ''),
            category,
            language: String(data.language || 'English'),
            hostUid: String(data.hostUid || ''),
            hostName: String(data.hostName || 'Member'),
            hostInitials: String(data.hostInitials || 'ML'),
            hostColor: clampAvatarColor(String(data.hostColor || '#6C4CF1')),
            rules: Array.isArray(data.rules)
              ? data.rules.map((r) => String(r || '')).filter(Boolean).slice(0, COMMUNITY_LIMITS.ROOM_RULES_MAX)
              : [],
            createdAtMs: toMillis(data.createdAt),
          };
        }),
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'rooms');
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );
}

export async function createRoomInFirestore(
  hostUid: string,
  profile: UserProfile,
  rawInput: CreateRoomInput,
): Promise<FirestoreRoomRecord> {
  const clean = sanitizeCreateRoomInput(rawInput);
  if (!clean) {
    throw new Error('Room title needs at least 3 characters.');
  }
  const roomId = `room_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `rooms/${roomId}`;
  const hostName = clampField(profile.displayName, COMMUNITY_LIMITS.NAME_MAX, 'Member');
  const hostInitials = clampField(profile.avatarInitials, COMMUNITY_LIMITS.INITIALS_MAX, 'ML');
  const hostColor = clampAvatarColor(profile.avatarColor);

  try {
    await setDoc(doc(db, 'rooms', roomId), {
      id: roomId,
      title: clean.title,
      topic: clean.topic,
      description: clean.description,
      category: clean.category,
      language: clean.language,
      hostUid,
      hostName,
      hostInitials,
      hostColor,
      rules: clean.rules,
      createdAt: serverTimestamp(),
    });
    return {
      id: roomId,
      ...clean,
      hostUid,
      hostName,
      hostInitials,
      hostColor,
      createdAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteRoomInFirestore(roomId: string): Promise<void> {
  if (!COMMUNITY_LIMITS.CUSTOM_ROOM_ID_PATTERN.test(roomId)) {
    throw new Error('Built-in rooms cannot be deleted.');
  }
  const path = `rooms/${roomId}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToRoomMessages(
  roomId: string,
  onUpdate: (messages: FirestoreRoomMessageRecord[]) => void,
): () => void {
  if (!isValidRoomId(roomId)) {
    onUpdate([]);
    return () => {};
  }

  const q = query(
    collection(db, 'roomMessages'),
    where('roomId', '==', roomId),
    limit(100),
  );

  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            roomId: String(data.roomId || roomId),
            senderUid: String(data.senderUid || ''),
            senderName: String(data.senderName || 'Member'),
            senderInitials: String(data.senderInitials || 'ML'),
            avatarColor: String(data.avatarColor || '#6C4CF1'),
            text: String(data.text || ''),
            createdAtMs: toMillis(data.createdAt),
          };
        }),
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'roomMessages');
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );
}

export async function sendRoomMessageToFirestore(
  roomId: string,
  senderUid: string,
  profile: UserProfile,
  rawText: string,
): Promise<void> {
  if (!isValidRoomId(roomId)) {
    throw new Error('Selected hangout room is unavailable.');
  }
  const text = clampField(rawText, COMMUNITY_LIMITS.ROOM_MESSAGE_MAX);
  if (!text) return;

  const messageId = `rm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `roomMessages/${messageId}`;

  try {
    await setDoc(doc(db, 'roomMessages', messageId), {
      id: messageId,
      roomId,
      senderUid,
      senderName: clampField(profile.displayName, COMMUNITY_LIMITS.NAME_MAX, 'Member'),
      senderInitials: clampField(profile.avatarInitials, COMMUNITY_LIMITS.INITIALS_MAX, 'ML'),
      avatarColor: clampAvatarColor(profile.avatarColor),
      text,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToTwoTruthsCards(
  onUpdate: (cards: FirestoreTwoTruthsRecord[]) => void,
): () => void {
  const q = query(
    collection(db, 'twoTruths'),
    where('status', '==', 'published'),
    limit(100),
  );

  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const rawStatements = Array.isArray(data.statements) ? data.statements : [];
          const lieIdx =
            data.lieIndex === 0 || data.lieIndex === 1 || data.lieIndex === 2
              ? data.lieIndex
              : 0;
          return {
            id: d.id,
            status: 'published' as const,
            authorUid: String(data.authorUid || ''),
            authorName: String(data.authorName || 'Member'),
            authorInitials: String(data.authorInitials || 'ML'),
            avatarColor: String(data.avatarColor || '#6C4CF1'),
            regionLabel: String(data.regionLabel || 'Worldwide'),
            statements: [
              String(rawStatements[0] || ''),
              String(rawStatements[1] || ''),
              String(rawStatements[2] || ''),
            ],
            lieIndex: lieIdx,
            explanation: String(data.explanation || ''),
            createdAtMs: toMillis(data.createdAt),
          };
        }),
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'twoTruths');
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );
}

export async function publishTwoTruthsToFirestore(
  authorUid: string,
  profile: UserProfile,
  item: TwoTruthsItem,
): Promise<void> {
  const cleanStatements = sanitizeTwoTruthsStatements(item.statements);
  if (!cleanStatements) {
    throw new Error('Each statement needs at least 5 characters.');
  }
  const cardId = `tt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `twoTruths/${cardId}`;

  try {
    await setDoc(doc(db, 'twoTruths', cardId), {
      id: cardId,
      status: 'published',
      authorUid,
      authorName: clampField(profile.displayName, COMMUNITY_LIMITS.NAME_MAX, 'Member'),
      authorInitials: clampField(profile.avatarInitials, COMMUNITY_LIMITS.INITIALS_MAX, 'ML'),
      avatarColor: clampAvatarColor(profile.avatarColor),
      regionLabel: clampField(profile.country, COMMUNITY_LIMITS.REGION_MAX, 'Worldwide'),
      statements: cleanStatements,
      lieIndex: item.lieIndex,
      explanation: clampField(
        item.explanation,
        COMMUNITY_LIMITS.TWO_TRUTHS_EXPLANATION_MAX,
        `Statement ${item.lieIndex + 1} was the playful lie.`,
      ),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToSafetyReports(
  reporterUid: string,
  onUpdate: (reports: FirestoreSafetyReportRecord[]) => void,
): () => void {
  const q = query(
    collection(db, 'safetyReports'),
    where('reporterUid', '==', reporterUid),
    limit(50),
  );

  return onSnapshot(
    q,
    (snap) => {
      onUpdate(
        snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          const targetType =
            data.targetType === 'room' || data.targetType === 'message' || data.targetType === 'post'
              ? data.targetType
              : 'person';
          return {
            id: d.id,
            reporterUid: String(data.reporterUid || reporterUid),
            targetType,
            targetId: String(data.targetId || ''),
            targetName: String(data.targetName || 'Unknown'),
            reason: String(data.reason || ''),
            details: String(data.details || ''),
            status: 'submitted' as const,
            createdAtMs: toMillis(data.createdAt),
          };
        }),
      );
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'safetyReports');
      } catch {
        // Logged via handleFirestoreError
      }
    },
  );
}

export async function submitSafetyReportToFirestore(params: {
  reporterUid: string;
  targetType: 'person' | 'room' | 'message' | 'post';
  targetId?: string;
  targetName: string;
  reason: string;
  details: string;
}): Promise<void> {
  const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `safetyReports/${reportId}`;

  try {
    await setDoc(doc(db, 'safetyReports', reportId), {
      id: reportId,
      reporterUid: params.reporterUid,
      targetType: params.targetType,
      targetId: clampField(params.targetId, COMMUNITY_LIMITS.ID_MAX, ''),
      targetName: clampField(params.targetName, COMMUNITY_LIMITS.REPORT_TARGET_NAME_MAX, 'Member'),
      reason: clampField(params.reason, COMMUNITY_LIMITS.REPORT_REASON_MAX, 'Safety concern'),
      details: clampField(params.details, COMMUNITY_LIMITS.REPORT_DETAILS_MAX, ''),
      status: 'submitted',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

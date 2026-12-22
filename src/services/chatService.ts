import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { deleteStorageObjectByPathOrUrl } from './storageMediaService';
import { sendServerWebPush } from './pushService';
import type { UserProfile } from '../types';
import {
  buildParticipantMetadataForThread,
  CHAT_LIMITS,
  clampChatText,
  encodeCallLogMessage,
  formatCallLogSummary,
  formatChatPreviewText,
  getDirectThreadId,
  type CallLogMode,
  type CallLogStatus,
  type FirestoreDirectMessageDoc,
  type FirestoreDirectThreadDoc,
} from '../utils/chatLogic';

function timestampToMs(ts: unknown): number {
  if (ts && typeof (ts as { toMillis?: unknown }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export function subscribeToDirectThreads(
  uid: string,
  onUpdate: (threads: FirestoreDirectThreadDoc[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  const q = query(
    collection(db, 'directThreads'),
    where('participants', 'array-contains', uid),
    limit(40),
  );

  return onSnapshot(
    q,
    (snap) => {
      const threads: FirestoreDirectThreadDoc[] = snap.docs.map((docSnap) => {
        const raw = docSnap.data() as Record<string, unknown>;
        return {
          id: docSnap.id,
          uidA: String(raw.uidA || ''),
          uidB: String(raw.uidB || ''),
          participants: Array.isArray(raw.participants)
            ? ([String(raw.participants[0] || ''), String(raw.participants[1] || '')] as [
                string,
                string,
              ])
            : ([String(raw.uidA || ''), String(raw.uidB || '')] as [string, string]),
          status: raw.status === 'request' ? 'request' : 'active',
          requestedByUid: String(raw.requestedByUid || ''),
          uidAName: String(raw.uidAName || 'Member'),
          uidAInitials: String(raw.uidAInitials || 'ML'),
          uidAColor: String(raw.uidAColor || '#6C4CF1'),
          uidAPhotoURL: typeof raw.uidAPhotoURL === 'string' ? raw.uidAPhotoURL : undefined,
          uidARegion: String(raw.uidARegion || 'Worldwide'),
          uidALanguage: String(raw.uidALanguage || 'English'),
          uidBName: String(raw.uidBName || 'Member'),
          uidBInitials: String(raw.uidBInitials || 'ML'),
          uidBColor: String(raw.uidBColor || '#22C7B8'),
          uidBPhotoURL: typeof raw.uidBPhotoURL === 'string' ? raw.uidBPhotoURL : undefined,
          uidBRegion: String(raw.uidBRegion || 'Worldwide'),
          uidBLanguage: String(raw.uidBLanguage || 'English'),
          lastMessageText: String(raw.lastMessageText || ''),
          lastMessageSenderUid: String(raw.lastMessageSenderUid || ''),
          lastMessageAtMs: timestampToMs(raw.lastMessageAt),
          unreadForA: typeof raw.unreadForA === 'number' ? raw.unreadForA : 0,
          unreadForB: typeof raw.unreadForB === 'number' ? raw.unreadForB : 0,
          lastReadAtAMs:
            raw.lastReadAtA &&
            typeof (raw.lastReadAtA as { toMillis?: unknown }).toMillis === 'function'
              ? (raw.lastReadAtA as { toMillis: () => number }).toMillis()
              : undefined,
          lastReadAtBMs:
            raw.lastReadAtB &&
            typeof (raw.lastReadAtB as { toMillis?: unknown }).toMillis === 'function'
              ? (raw.lastReadAtB as { toMillis: () => number }).toMillis()
              : undefined,
        };
      });
      onUpdate(threads);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'directThreads');
      } catch (wrapped) {
        onError?.(wrapped);
      }
    },
  );
}

export function subscribeToThreadMessages(
  threadId: string,
  onUpdate: (messages: FirestoreDirectMessageDoc[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  const path = `directThreads/${threadId}/messages`;
  const q = query(
    collection(db, 'directThreads', threadId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100),
  );

  return onSnapshot(
    q,
    (snap) => {
      const messages: FirestoreDirectMessageDoc[] = snap.docs.map((docSnap) => {
        const raw = docSnap.data() as Record<string, unknown>;
        return {
          id: docSnap.id,
          threadId: String(raw.threadId || threadId),
          senderUid: String(raw.senderUid || ''),
          targetUid: String(raw.targetUid || ''),
          text: String(raw.text || ''),
          isVoiceNote: Boolean(raw.isVoiceNote),
          voiceDuration: typeof raw.voiceDuration === 'string' ? raw.voiceDuration : undefined,
          mediaType:
            raw.mediaType === 'image' || raw.mediaType === 'video' ? raw.mediaType : undefined,
          mediaUrl: typeof raw.mediaUrl === 'string' && raw.mediaUrl ? raw.mediaUrl : undefined,
          isDeletedForEveryone: Boolean(raw.isDeletedForEveryone),
          deletedAtMs:
            raw.deletedAt && typeof (raw.deletedAt as { toMillis?: unknown }).toMillis === 'function'
              ? (raw.deletedAt as { toMillis: () => number }).toMillis()
              : undefined,
          originalLanguage:
            typeof raw.originalLanguage === 'string' ? raw.originalLanguage : undefined,
          reaction: typeof raw.reaction === 'string' ? raw.reaction : undefined,
          editedAtMs:
            raw.editedAt && typeof (raw.editedAt as { toMillis?: unknown }).toMillis === 'function'
              ? (raw.editedAt as { toMillis: () => number }).toMillis()
              : undefined,
          deletedForUids: Array.isArray(raw.deletedForUids)
            ? raw.deletedForUids.map((u) => String(u || '')).filter(Boolean)
            : undefined,
          createdAtMs: timestampToMs(raw.createdAt),
        };
      });
      onUpdate(messages);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    },
  );
}

export async function sendDirectMessageToFirestore(params: {
  selfUid: string;
  selfProfile: UserProfile;
  peer: {
    uid: string;
    name: string;
    initials?: string;
    avatarColor?: string;
    photoURL?: string;
    regionLabel?: string;
    language?: string;
  };
  text: string;
  isVoiceNote?: boolean;
  voiceDuration?: string;
  mediaType?: 'image' | 'video';
  mediaUrl?: string;
  areFriends: boolean;
}): Promise<string> {
  const {
    selfUid,
    selfProfile,
    peer,
    isVoiceNote = false,
    voiceDuration,
    mediaType,
    mediaUrl,
    areFriends,
  } = params;
  const fallbackLabel = mediaType === 'video' ? 'Video' : mediaType === 'image' ? 'Photo' : '';
  const cleanText = clampChatText(params.text || fallbackLabel);
  if (!cleanText) {
    throw new Error('Write a message before sending.');
  }
  if (!peer.uid || peer.uid === selfUid) {
    throw new Error('Select another member to message.');
  }

  const threadId = getDirectThreadId(selfUid, peer.uid);
  const threadRef = doc(db, 'directThreads', threadId);
  const messageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const msgRef = doc(db, 'directThreads', threadId, 'messages', messageId);

  const safeDuration =
    typeof voiceDuration === 'string' && voiceDuration.trim()
      ? voiceDuration.trim().slice(0, 16)
      : '0:01';
  const previewText = isVoiceNote
    ? `Voice note (${safeDuration})`
    : mediaType === 'video'
      ? 'Sent a video'
      : mediaType === 'image'
        ? 'Sent a photo'
        : formatChatPreviewText(cleanText);

  const messagePayload: Record<string, unknown> = {
    id: messageId,
    threadId,
    senderUid: selfUid,
    targetUid: peer.uid,
    text: cleanText,
    isVoiceNote: Boolean(isVoiceNote),
    createdAt: serverTimestamp(),
  };

  if (isVoiceNote) {
    messagePayload.voiceDuration = safeDuration;
  }
  if (mediaType && mediaUrl) {
    messagePayload.mediaType = mediaType;
    messagePayload.mediaUrl = mediaUrl.slice(0, CHAT_LIMITS.PHOTO_URL_MAX);
  }
  const sourceLang = (selfProfile.language || '').trim().slice(0, CHAT_LIMITS.LANGUAGE_MAX);
  if (sourceLang) {
    messagePayload.originalLanguage = sourceLang;
  }

  try {
    const existingSnap = await getDoc(threadRef);
    const batch = writeBatch(db);

    if (!existingSnap.exists()) {
      let confirmedFriend = areFriends;
      if (!confirmedFriend) {
        const friendshipSnap = await getDoc(doc(db, 'friendships', threadId));
        confirmedFriend = friendshipSnap.exists();
      }

      if (!confirmedFriend) {
        const peerUserSnap = await getDoc(doc(db, 'users', peer.uid));
        if (!peerUserSnap.exists()) {
          throw new Error('This member profile is not available right now.');
        }
        const peerPref = peerUserSnap.data()?.messageRequests;
        if (peerPref === 'friends') {
          throw new Error(
            `${peer.name} only accepts messages from friends. Send a friend request first.`,
          );
        }
      }

      const meta = buildParticipantMetadataForThread({
        selfUid,
        selfProfile,
        peer,
      });

      const threadPayload: Record<string, unknown> = {
        id: meta.threadId,
        uidA: meta.uidA,
        uidB: meta.uidB,
        participants: meta.participants,
        status: confirmedFriend ? 'active' : 'request',
        requestedByUid: selfUid,
        uidAName: meta.uidAName,
        uidAInitials: meta.uidAInitials,
        uidAColor: meta.uidAColor,
        uidARegion: meta.uidARegion,
        uidALanguage: meta.uidALanguage,
        uidBName: meta.uidBName,
        uidBInitials: meta.uidBInitials,
        uidBColor: meta.uidBColor,
        uidBRegion: meta.uidBRegion,
        uidBLanguage: meta.uidBLanguage,
        lastMessageText: previewText,
        lastMessageSenderUid: selfUid,
        lastMessageAt: serverTimestamp(),
        unreadForA: selfUid === meta.uidA ? 0 : 1,
        unreadForB: selfUid === meta.uidB ? 0 : 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (meta.uidAPhotoURL) threadPayload.uidAPhotoURL = meta.uidAPhotoURL;
      if (meta.uidBPhotoURL) threadPayload.uidBPhotoURL = meta.uidBPhotoURL;

      batch.set(threadRef, threadPayload);
      batch.set(msgRef, messagePayload);
    } else {
      const data = existingSnap.data() as Record<string, unknown>;
      const uidA = String(data.uidA || (selfUid < peer.uid ? selfUid : peer.uid));
      const requestedByUid = String(data.requestedByUid || selfUid);
      const currentStatus = data.status === 'request' ? 'request' : 'active';
      const nextStatus =
        currentStatus === 'active' || selfUid !== requestedByUid || areFriends
          ? 'active'
          : 'request';
      const currentUnreadA = typeof data.unreadForA === 'number' ? data.unreadForA : 0;
      const currentUnreadB = typeof data.unreadForB === 'number' ? data.unreadForB : 0;

      batch.update(threadRef, {
        status: nextStatus,
        lastMessageText: previewText,
        lastMessageSenderUid: selfUid,
        lastMessageAt: serverTimestamp(),
        unreadForA: selfUid === uidA ? 0 : Math.min(10000, currentUnreadA + 1),
        unreadForB: selfUid === uidA ? Math.min(10000, currentUnreadB + 1) : 0,
        updatedAt: serverTimestamp(),
      });
      batch.set(msgRef, messagePayload);
    }

    await batch.commit();
    void sendServerWebPush(peer.uid, {
      type: 'chat-message',
      conversationId: threadId,
      senderName: selfProfile.displayName || 'New message',
      senderPhotoURL: selfProfile.photoURL,
      text: isVoiceNote || mediaType ? '' : previewText,
      isVoiceNote,
      mediaType,
    });
    return threadId;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('only accepts messages from friends') ||
        error.message.includes('not available right now'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `directThreads/${threadId}/messages/${messageId}`);
  }
}

export async function markDirectThreadReadInFirestore(
  threadId: string,
  selfUid: string,
  uidA: string,
): Promise<void> {
  const path = `directThreads/${threadId}`;
  try {
    const patch =
      selfUid === uidA
        ? { unreadForA: 0, lastReadAtA: serverTimestamp(), updatedAt: serverTimestamp() }
        : { unreadForB: 0, lastReadAtB: serverTimestamp(), updatedAt: serverTimestamp() };
    await updateDoc(doc(db, 'directThreads', threadId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function acceptDirectThreadRequestInFirestore(threadId: string): Promise<void> {
  const path = `directThreads/${threadId}`;
  try {
    await updateDoc(doc(db, 'directThreads', threadId), {
      status: 'active',
      unreadForA: 0,
      unreadForB: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ignoreDirectThreadRequestInFirestore(threadId: string): Promise<void> {
  const path = `directThreads/${threadId}`;
  try {
    await deleteDoc(doc(db, 'directThreads', threadId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reactToDirectMessageInFirestore(
  threadId: string,
  messageId: string,
  emoji: string,
): Promise<void> {
  const path = `directThreads/${threadId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'directThreads', threadId, 'messages', messageId), {
      reaction: emoji.slice(0, CHAT_LIMITS.REACTION_MAX),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function editDirectMessageInFirestore(
  threadId: string,
  messageId: string,
  nextText: string,
  selfUid?: string,
): Promise<void> {
  const cleanText = clampChatText(nextText);
  if (!cleanText) {
    throw new Error('Message cannot be empty.');
  }
  const path = `directThreads/${threadId}/messages/${messageId}`;
  try {
    if (selfUid) {
      const [threadSnap, msgSnap] = await Promise.all([
        getDoc(doc(db, 'directThreads', threadId)),
        getDoc(doc(db, 'directThreads', threadId, 'messages', messageId)),
      ]);
      if (threadSnap.exists() && msgSnap.exists()) {
        const tData = threadSnap.data() as Record<string, unknown>;
        const mData = msgSnap.data() as Record<string, unknown>;
        const createdMs = timestampToMs(mData.createdAt);
        const peerReadRaw = selfUid === tData.uidA ? tData.lastReadAtB : tData.lastReadAtA;
        const peerReadMs =
          peerReadRaw && typeof (peerReadRaw as { toMillis?: unknown }).toMillis === 'function'
            ? (peerReadRaw as { toMillis: () => number }).toMillis()
            : 0;
        if (peerReadMs > 0 && createdMs <= peerReadMs) {
          throw new Error('This message has already been seen and can no longer be edited.');
        }
      }
    }
    await updateDoc(doc(db, 'directThreads', threadId, 'messages', messageId), {
      text: cleanText,
      editedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('already been seen')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMessageForEveryoneInFirestore(
  threadId: string,
  messageId: string,
  mediaUrlToDelete?: string,
): Promise<void> {
  const path = `directThreads/${threadId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'directThreads', threadId, 'messages', messageId), {
      isDeletedForEveryone: true,
      deletedAt: serverTimestamp(),
      text: '[deleted]',
      reaction: '',
      mediaUrl: '',
      voiceDuration: '',
    });
    if (mediaUrlToDelete) {
      void deleteStorageObjectByPathOrUrl(mediaUrlToDelete);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMessageForMeInFirestore(
  threadId: string,
  messageId: string,
  selfUid: string,
): Promise<void> {
  const path = `directThreads/${threadId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'directThreads', threadId, 'messages', messageId), {
      deletedForUids: arrayUnion(selfUid),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Logs a missed, declined, or completed direct audio/video call card inside the
 * shared chat thread so BOTH participants see the exact call status & duration.
 * Uses a deterministic message ID (`msg_call_<callId>`) to prevent duplicates.
 */
export async function logDirectCallEventInFirestore(params: {
  callId: string;
  selfUid: string;
  selfProfile: UserProfile;
  peer: {
    uid: string;
    name: string;
    initials?: string;
    avatarColor?: string;
    photoURL?: string;
    regionLabel?: string;
    language?: string;
  };
  mode: CallLogMode;
  status: CallLogStatus;
  durationSec?: number;
  endedAtMs?: number;
}): Promise<void> {
  const { callId, selfUid, selfProfile, peer, mode, status, durationSec = 0, endedAtMs = Date.now() } = params;
  const safeCallId = (callId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
  if (!safeCallId || !selfUid || !peer.uid || peer.uid === selfUid) return;

  const threadId = getDirectThreadId(selfUid, peer.uid);
  const messageId = `msg_call_${safeCallId}`;
  const threadRef = doc(db, 'directThreads', threadId);
  const msgRef = doc(db, 'directThreads', threadId, 'messages', messageId);

  const encodedText = encodeCallLogMessage({ mode, status, durationSec, endedAtMs });
  const summary = formatCallLogSummary({ mode, status, durationSec, endedAtMs });

  try {
    const [existingMsgSnap, existingThreadSnap] = await Promise.all([
      getDoc(msgRef).catch(() => null),
      getDoc(threadRef).catch(() => null),
    ]);
    if (existingMsgSnap?.exists()) {
      return;
    }

    const batch = writeBatch(db);
    const messagePayload: Record<string, unknown> = {
      id: messageId,
      threadId,
      senderUid: selfUid,
      targetUid: peer.uid,
      text: encodedText,
      isVoiceNote: false,
      createdAt: serverTimestamp(),
    };

    const isMissed = status === 'missed' || status === 'declined';

    if (!existingThreadSnap?.exists()) {
      const meta = buildParticipantMetadataForThread({
        selfUid,
        selfProfile,
        peer,
      });
      const threadPayload: Record<string, unknown> = {
        id: meta.threadId,
        uidA: meta.uidA,
        uidB: meta.uidB,
        participants: meta.participants,
        status: 'active',
        requestedByUid: selfUid,
        uidAName: meta.uidAName,
        uidAInitials: meta.uidAInitials,
        uidAColor: meta.uidAColor,
        uidARegion: meta.uidARegion,
        uidALanguage: meta.uidALanguage,
        uidBName: meta.uidBName,
        uidBInitials: meta.uidBInitials,
        uidBColor: meta.uidBColor,
        uidBRegion: meta.uidBRegion,
        uidBLanguage: meta.uidBLanguage,
        lastMessageText: summary,
        lastMessageSenderUid: selfUid,
        lastMessageAt: serverTimestamp(),
        unreadForA: isMissed && selfUid !== meta.uidA ? 1 : 0,
        unreadForB: isMissed && selfUid !== meta.uidB ? 1 : 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (meta.uidAPhotoURL) threadPayload.uidAPhotoURL = meta.uidAPhotoURL;
      if (meta.uidBPhotoURL) threadPayload.uidBPhotoURL = meta.uidBPhotoURL;
      batch.set(threadRef, threadPayload);
      batch.set(msgRef, messagePayload);
    } else {
      const data = existingThreadSnap.data() as Record<string, unknown>;
      const uidA = String(data.uidA || (selfUid < peer.uid ? selfUid : peer.uid));
      const currentUnreadA = typeof data.unreadForA === 'number' ? data.unreadForA : 0;
      const currentUnreadB = typeof data.unreadForB === 'number' ? data.unreadForB : 0;
      batch.update(threadRef, {
        lastMessageText: summary,
        lastMessageSenderUid: selfUid,
        lastMessageAt: serverTimestamp(),
        unreadForA: isMissed && selfUid !== uidA ? Math.min(10000, currentUnreadA + 1) : currentUnreadA,
        unreadForB: isMissed && selfUid === uidA ? Math.min(10000, currentUnreadB + 1) : currentUnreadB,
        updatedAt: serverTimestamp(),
      });
      batch.set(msgRef, messagePayload);
    }

    await batch.commit();

    if (isMissed) {
      void sendServerWebPush(peer.uid, {
        type: 'chat-message',
        conversationId: threadId,
        senderName: selfProfile.displayName || 'MastiLoop',
        senderPhotoURL: selfProfile.photoURL,
        text: summary,
      });
    }
  } catch {
    // Call log recording is best-effort and must never crash ending a call
  }
}
